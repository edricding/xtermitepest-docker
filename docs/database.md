# 后台数据字典与迁移清单

## 管理员操作日志（2026-12-19）

`0025_audit_logs.sql` 新建只追加 `audit_logs`：自增 `id`、UTC `occurred_at`、操作者快照（`actor_id` 可空、姓名、员工编号、角色及额外头像 `actor_avatar`）、`module/action`、`entity_type/entity_id/entity_label`、英文 `summary` 与额外中文 `summary_zh`、可空 JSON `before_data/after_data`、可空 `reason`、请求 `correlation_id`。操作者/业务对象均不设外键，账号删除、商品归档或以后删业务对象不会级联丢历史。JSON 只存白名单安全字段（金额整数澳分、备注仅存在/变更布尔、银行仅末 4 位、SMTP 凭据仅更新标记），不存凭据、令牌、文件、签名、完整银行账号或请求原文。

索引：`(occurred_at,id)`、`(actor_id,occurred_at)`、`(module,action,occurred_at)`、`(entity_type,entity_id,occurred_at)` 及 `correlation_id`。`occurred_at` 由数据库 `UTC_TIMESTAMP()` 生成，显示/日期筛选按 Adelaide 本地时区处理。记录使用业务同一连接与事务，失败随业务回滚；日志表不使用级联或触发器，不改既有业务表、金额、库存、归档或历史迁移。旧库应用 `0025` 仅增加空表；删除该迁移记录重跑只执行这一条 `CREATE TABLE`，应用回滚可保留日志表。结构以 `backend/migrations/0025_audit_logs.sql` 为准，事件与 API 见[操作日志](audit-logs.md)。

## 客户重复建档（2026-12-19）

`0020_customer_duplicate_columns.sql` 给 `customers` 增加可空 `phone_normalized VARCHAR(32)`、`email_normalized VARCHAR(254)`；原始 `phone/email` 仍是展示值，不覆盖。`0021_customer_duplicate_backfill.sql` 单条 CTE `UPDATE` 回填旧行：邮箱 `NULLIF(LOWER(TRIM(email)),'')`，电话 Python/SQL 同规则的澳大利亚 E.164 等价值（国家码 `+61/0061`、本地手机/固定电话及 `+61 (0)`，13/1300/1800），其他 `+` 国际号或 8–15 位纯数字保守保留，无效/过短为 NULL。`0022_customer_duplicate_indexes.sql` 只加普通索引 `ix_customers_phone_normalized(phone_normalized)`、`ix_customers_email_normalized(email_normalized)`，明确不唯一，允许确认后的共用标识。

`0023_customer_duplicate_challenges.sql` 新增 `customer_duplicate_challenges`：`token_hash BINARY(32) PRIMARY KEY`（不存明文令牌）、`actor_id`（用户外键）、`action ENUM('create','edit')`、`target_id`（编辑目标客户，可空；客户外键）、`phone_normalized/email_normalized`（可空）、`match_digest CHAR(64)`（整组匹配快照摘要）、`input_digest CHAR(64)`（原始 trim 后电话/邮箱摘要）、`created_at/expires_at/used_at`。短期 15 分钟、一次使用，仅由受保护检测/冲突写入，确认事务消费。

`0024_customer_duplicate_confirmations.sql` 新增只追加审计 `customer_duplicate_confirmations`：`id`、`customer_id`（新/编辑客户）、`action`、`actor_id`、`reason VARCHAR(500)`、`matched_customer_ids JSON`（匹配客户 ID 数组）、`confirmed_at`。供下阶段接入操作日志，不存令牌或多余个人信息；不删改已有客户关联。旧库需备份后先执行 `0020` 至 `0024` 再切新应用；回滚应用保留新列/表。规则与回滚详见[客户重复建档](customer-duplicates.md)。

## 客户留言（2026-12-19）

0019_enquiries.sql 新增 enquiries。id 为 UUID，记录称呼、电话、邮箱、地址、留言、创建时间、处理时间与处理人 ID，customer_id 关联 customers.id。delivery 为 pending、accepted 或 failed。通知 payload 只含 enquiryId。时间为 UTC。

公司、银行和官网模块以[设置与上线核对](settings.md)为准。浏览器设置仅用于旧版迁移盘点。

基础表见 schema.sql，新增表及 schema_migrations 由迁移流程管理。已接入范围见 development-progress.md，结构以 backend/schema.sql 和增量迁移为准。下文为业务映射和后续设计参考。

## 站内通知（开发分支）

详见[站内通知](notifications.md)。复用已有 `notifications` 表，保留 `id、user_id、event_key、payload、created_at、read_at` 和 `UNIQUE(user_id,event_key)`。迁移 `0007_notifications_inbox.sql` 增加 `kind VARCHAR(40) NULL`（五类事件键之一）、`subject_id VARCHAR(64) NULL`（订单/发票/商品 ID，不是带级联删除的外键）、`resolved_at DATETIME NULL`，以及收件箱、待处理、业务对象三个查询索引。旧表已有未知行保持 `kind=NULL` 不删除，新接口忽略。

`read_at` 表示已读，`resolved_at` 表示待处理提醒解除；解除时同时补写未设置的 `read_at`。`payload` 是结构化显示内容，不存敏感凭据或文件。迁移 `0008_service_notification_versions.sql` 给 `services` 增加 `assignment_version、followup_version`（无符号非空，默认 0），由新代码在真实改派或新一轮跟进时递增以生成新事件键。迁移 `0009_product_low_stock.sql` 给 `products` 增加 `low_stock_threshold INT UNSIGNED NULL`（消耗品可空预警阈值，0 有效，NULL 关闭）和 `low_stock_version`（轮次）。这些列不参与库存价值和成本计算。事件写入与业务在同一事务；查询只返回当前会话自己的可见行。

## 账号密码状态

迁移 `0010_user_password_reset.sql` 给 `users` 增加 `must_change_password BOOLEAN NOT NULL DEFAULT FALSE`；只有服务端随机生成并邮件发送临时密码的新建或重置账号设为真，完成本人改密或自定义重置后清除。`password_hash` 仍只存 scrypt 哈希；临时密码、SMTP 凭据、邮件正文不写入任何表，也不记录日志。权限、邮件失败回滚、部署和回滚注意见[账号管理](accounts.md)。

## 日常经营支出

复用既有 `expenses` 表做加法迁移 `0011_expense_management.sql`，不改旧字段、不重复记账本。新列保留 `created_by、updated_by、created_at、updated_at、version、voided_at、voided_by、void_reason、request_key、request_hash` 及私有凭证元数据 `attachment_key、attachment_name、attachment_mime、attachment_size、attachment_sha256`；`amount_cents` 是正整数澳分，`incurred` 必填 DATE，`paid` 为空表示未支付。旧行保留，版本默认 1，审计操作人/时间/附件保持空，不伪造历史。迁移 `0012_expense_finance_view.sql` 的只读 `expense_finance_read` 视图排除作废记录并派生 `payment_status`，供后续财务统计读取，不等于利润计算。字段、角色、日期口径、附件路径、只读契约和回滚见[日常经营支出](expenses.md)。

## 发票逾期

按阿德莱德日期超过 payBy 且状态为 open 时显示逾期。管理员手工处理，禁止自动作废、回补或退款。详见[发票与库存](invoice-inventory.md)和[站内通知](notifications.md)。

- [x] 站内通知提醒启用中的管理员，包含发票号、订单号、客户、实际未收金额、到期日和按读取日计算的逾期天数。事件键为发票 ID，每人一条，读取或重复检查不解除、不重复；部分付款按 `total_cents - paid_cents`，确认收款或作废时解除。

## 数据源

| 浏览器位置 | 内容 | 处理方式 |
|---|---|---|
| localStorage / xt.office.v1 | invoiceTerms 默认付款天数（默认 7，范围 0 至 365）、company 公司资料、bank 收款设置及 accounts、customers、visits 三个数组，发票和报告字段在 visits 内 | 按浏览器配置、协议、域名和端口分别盘点 |
| localStorage / xt.availability.v1 | visible 控制日历，modules 保存 top、services、why-us、agents、contact 各自的布尔值，默认全部显示 | 保存为 site_settings.show_availability 和 homepage_modules(module_key, enabled)，旧手动档期不导入 |
| IndexedDB / xt.servicePhotos / sets | 键为 visits.photoSet，值含 before 和 after 两个文件数组 | 导出原文件、顺序和清单，单独校验 |
| sessionStorage / xt.taskStaff | 技术人员筛选值 | 界面偏好，不是身份凭据 |
| 页面参数及运行状态 | lang、搜索、日期、状态、所选日期、菜单 | 无需迁移。首页统计、委派任务、待跟进和档期均实时查询 |

## 表与关系建议

~~~mermaid
erDiagram
  accounts ||--o{ services : assigned_to
  accounts o|--o| customers : optional_login
  customers ||--o{ services : books
  services ||--o| inspections : inspection
  services ||--o| reviews : acceptance
  services ||--o{ service_photos : documents
  services ||--o{ followups : requires
  services ||--o| invoices : billed
  invoices ||--|{ invoice_items : contains
  invoices ||--o{ payments : receives
  company_profiles ||--o{ invoices : issues
~~~

业务主键建议用 UUID。导入时保存来源和旧 id 映射，禁止用姓名、手机号或数组下标建立关联。各表补 created_at、updated_at，业务变更记录操作账号、版本和变更时间。旧记录没有的操作人和时间保持未知。下列字段均为当前前端名称，除明确说明可空、条件必填或历史例外外，按所属阶段必填。

### 账号与客户

- accounts 保存 id、name、email、role（admin、staff、customer）、active（yes、no）、employeeNo。邮箱忽略大小写唯一，至少保留一个启用的管理员。员工号存文本 001，显示 XT001，管理员也分配编号。客户账号可无工号，历史已分配编号不得重用。认证凭据、角色授权、登录日志待后端实现。
- customers 保存 id、name、phone、address、email（可空）、notes（可空）。电话按文本存储，保留前导零。客户档案目前独立于登录账号，未来可用可空唯一 account_id 关联，不能靠邮箱自动绑定。
- 禁用账号、修改客户或归档时保留历史订单、发票和照片。外键限制级联删除。

### 服务与排期

| 目标表 | 来源 visits | 规则 |
|---|---|---|
| services | id、code、customer、staff | customer → customers.id，staff → accounts.id。新增须选启用的管理员或员工。历史缺失关联进入待核对列表 |
| services | day、time、place、pest、issue | 上门日期、时间、实际地址、虫害类型必填，issue 为可选备注，旧记录可能仅有 issue。place 默认取客户地址，可改，不随档案更新 |
| services | stage、done | booked 待初检，inspected 待验收，closed 已完结，followup 待跟进，revisit 再次上门。done 为历史兼容字段，不能仅凭 no 判断待跟进。旧数据无 stage 时 yes 对应 closed，no 对应 followup，保留原值供复核 |
| inspections | diagnosis、work、quote、payment | 初检报告、处理方案、报价、拟收款方式 cash/card/transfer/other。报价转澳分。拟收款方式不能作为收款凭证 |
| reviews | result、stage | 验收报告与结果。表单 resolution 写入 stage，无独立 resolution 列。初检后才能验收 |
| followups | plan | followup 或 revisit 时必填后续安排。旧 due 仅供归档，不参与排期和校验。下次上门时间取关联后单的 day、time。 |
| service_photos | photoSet → sets.before、sets.after | 每个阶段至少一张。每张存 service_id、阶段、顺序、私有对象键、原名、MIME、大小、校验值。JPEG、PNG、WebP、AVIF，当前单张上限 20 MB。文件访问需鉴权 |

- code 唯一且创建后不随改期或改派改变。XT + 初始员工号三位 + 服务日 YYYYMMDD + 全公司当日三位流水。旧单可能为 000。服务端用日期计数器和事务分配，明确超过 999 的规则后再扩位。
- day 和 time 是 Australia/Adelaide 本地日期与时间，保存时考虑夏令时。12:00 前占上午，12:00 起占下午。同一时段允许多单，任一单占用即不可约。时间缺失时未占用的半天为待确认。改期重算新旧两天。验收不占用新时段，后续订单预约后才占用。
- 官网仅当月和下月，后台可前看 12 个月，首页隐藏不删除数据。对外接口只返回日期和半天状态。建议索引 (day,time)、(staff,day)、(customer,day)、(stage,day)，跨表时将跟进索引放在 followups。

### 发票与收款

客户签署初检报告后才能开票。历史已开票订单仍可查看。服务与发票是一对多关系，每单最多一张未作废发票。当前有效发票保存在服务记录中，作废快照保存在 voidInvoices，lastVoid 记录最近作废编号。新发票按实际开票操作当天的阿德莱德日期编号，格式 INV-YYYYMMDD-0001，逐日从 0001 递增，作废号不复用，旧号保持不变。正式后端应在事务内按日分配流水号，对发票编号建唯一约束，对未作废发票的 service_id 建部分唯一索引。重开保留前序发票关联，库存流水引用具体 invoice_id。开票、确认付款、作废分别记录操作时间和操作人，并确保重复请求只生效一次。服务报价与开票金额分开保存。

| 来源 | 目标及校验 |
|---|---|
| invoiceNo、issuedOn、payBy | 发票编号、开票日、付款截止日。开票日不晚于当地今天，截止日不早于开票日，默认七天 |
| billTo、jobLocation | 付款方、上门地址快照，默认客户姓名和服务单 place。三份地址独立保存 |
| invoiceItems[] | invoice_items 按数组顺序保存行号、description、qty（正整数）、unit（澳元单价，入库转分）。每张发票至少一项，合计为各行金额之和减整单折扣。旧单的同名顶层字段作为首行导入 |
| discount、reason | 非负折扣，不能超过小计。有折扣必须填写原因 |
| cents、received、paidCents | 合计澳分、实收澳元输入、实收澳分。旧版只有 cents 时已付款按全额推算，其余待核对。不能虚构付款日期或支付渠道 |
| paymentState | open、paid、cancelled。open 且 payBy 早于今天显示 overdue。逾期为计算值。作废不计入实收和待收 |
| invoicePayment | 开票时从初检 payment 复制，cash、card、other 仅显示付款方式。旧数据优先采用订单方式，无方式但有完整账户时按历史转账处理 |
| bankName、bsb、bankNumber | 管理员在 bank 中维护。仅 transfer 开票时保存账户快照，后续设置变更不覆盖历史发票。后端须校验管理员权限，静态版仅区分入口。收款户名、六位 BSB、账号均按文本保存，保留前导零。限制访问，禁止写进公开仓库或日志 |
| company → visits.issuer | name、abn、phone、email 必填，ABN 为 11 位文本。新发票保存开票资料快照，旧票缺少快照时使用原模板公司资料。 |
| 模板固定值 | company_profiles 保存公司名、ABN、电话、邮箱、转账说明、GST 说明和品牌资源版本。开票时复制快照。当前模板未收取 GST |

金额使用整数澳分，数量乘单价得小计，合计为小计减折扣，未付为合计减实收。实收不能超过合计。当前只有累计实收，未来 payments 按次保存 invoice_id、金额、收款时间、实付方式、参考号、经手人及退款记录。部分付款按实收累计。已付款作废须另行处理退款并留痕。正式开票后保存不可变快照、PDF 版本、文件校验值和更正记录。发票日期与服务日期、客户默认地址与实际地址、报价与实收均不能混用。

## 迁移验收

1. 分来源备份 JSON 和 IndexedDB 原文件，记录数量、校验值和导出时间。区分示例、测试及真实订单，按来源加旧 id 幂等导入。
2. 先导入公司设置、账号、客户，再导入工单、报告、跟进、照片、发票、明细和收款。逐一检查重复编号、失联外键、空电话地址、未知服务时间、缺失照片和旧发票空字段。禁止以默认值伪造历史事实。
3. 核对按客户和技术人员分组的工单数、照片数量与可读性、每日时段、待跟进数、发票数、已收及未收澳分。验证改期、多单共享半天、部分付款、逾期、作废和历史发票重印。
4. 验证并发编号、越权访问、恢复备份和回滚。完成验收前保留原始副本，正式切换后停止旧端写入。

## 员工与客户头像

accounts.avatar 和 customers.avatar 分别保存头像键，默认值为 `default`。可选值还有 `male-young`、`male-middle`、`male-senior`、`female-young`、`female-middle`、`female-senior`。旧记录缺失或值无效时显示默认头像。服务记录和发票列表通过客户关联读取当前头像，无需复制图片或头像键。

`boar`（野猪）仅供内置管理员 Alex Li（accounts.id 为 `admin`）选择，其他账号和客户不可选。`boarAvatarInitialized` 仅用于本地一次性迁移，不入库。

## 订单跟进关系

visits.parentVisitId 对应 services 表的可空自引用外键 parent_visit_id，指向直接前单。新订单和旧数据默认无前单。订单类型由关联推导。每个非空前单编号唯一，按客户和前单建立复合外键，禁止跨客户、循环关联及删除有后单的记录。以阿德莱德时间检查后单晚于前单。创建时在事务内锁定前单并复查状态为 followup 或 revisit 且尚无后单。保留前单报告和结果，待办只统计没有后单的待跟进记录。历史通过递归遍历关联读取，各次服务独立保存派单、报告、照片和发票。

## 库存和报价

本地 xt.office.v1 新增 inventory、movements。金额为澳元分，数量按包装单位计整数。旧订单无库存关联，不追溯扣减。

| 目标表 | 本地字段与关系 |
|---|---|
| inventory_products | inventory[].id 主键，name 与可选 brand 组合在未归档商品中唯一，notes 为选填内部描述备注（不进入报价与发票），type 为 consumable、equipment 或 asset，unit 包装单位，price 售价，cost 最近采购单价，qty 结存数量，value 库存成本，archived 软删除 |
| inventory_movements | movements[] 按发生顺序倒序，数据库增加流水主键。at 为 UTC 时间，type 为 receive、adjust、issue、reverse 或 archive。itemId 关联商品，name、brand、unit 为快照，delta 为带符号数量，balance 为变动后数量，amount 为本次成本绝对值 |
| 流水归属 | actorId、actor 为操作账号及姓名，静态版使用当前模拟管理员。staffId、staff 为订单技术人员及姓名。visitId、code、invoice 保存订单外键及编号快照，非订单变动可空。上线后操作人从服务端会话读取 |
| quote_items、invoice_items | visits.quoteItems 和 invoiceItems 均按顺序保存 description、qty、unit（此处为澳元单价）、可空 stockId 商品外键。人工项目不动库存。仅耗材可选，保存报价时锁定价格快照，不预占库存 |

采购按实际金额增加库存价值。管理表数量只读。新增商品和加号补货各记一笔 receive，管理表以 value / qty 展示平均成本单价，零库存显示横线，cost 仅作为下次采购默认值，出库按移动加权平均成本计算。历史 adjust 流水保留。开票时按商品聚合并扣库存，确认收款不重复扣减。已开票明细锁定，作废时按剩余出库成本冲回数量与金额。作废状态不可撤销，重新开票时重新校验和扣减。删除商品核销余量，保留流水，退货时恢复归档商品。统计按全期列示采购、净耗用、净调整和库存价值，不含人工、折旧或税费。

数据库实现须在同一事务内校验发票版本、锁定涉及的库存行、校验可用量及价格快照、写入发票与不可变流水，按发票版本和商品建立幂等键。约束结存及价值非负。静态版仅在同一浏览器保存，不支持多设备并发。

## 初检与签署

visits.inspectionReport 对应 inspection_reports，按服务关联，revision 为版本标识。保存 created、company、customer、technician、code、day、time、place、pest、diagnosis、work、payment 和 items 的快照。items 来源于报价明细，按澳元分计算总额。事前照片由当前服务的 photoSet.before 读取，正式版须关联不可变附件版本。

approval 为空表示待签，签署时记录 name、at（UTC）、consent（签署当时的同意文字及金额）、image（PNG）。同版本最多一份签署记录。签署后禁止覆盖报告。未签时重新保存初检替换草稿，改动预约核心信息需要重新生成。新开票、验收要求已签署，旧发票保留访问权限。签名不触发库存变动。

本地原型没有身份认证或防篡改存储。正式上线需在服务端校验权限和版本、保存报告及签署证据、保护签名和现场照片、记录审计事件。跨设备签署须单独实现受限访问。

首次开票从已签署的 inspectionReport.items、customer、place 复制明细、付款方和地址。发票明细允许独立增删改，编辑已有发票沿用其自身数据。库存行改名、改价保留 stockId，按发票实际数量出库，不回写签署快照。

库存流水新增 saleUnit（该商品发票折前销售单价，分）与 revenue（折后销售额变动，分）。仅改价或折扣时记 reprice，数量和库存成本不动。旧流水未记录的售价不推算。按有效发票行金额比例累计分摊折扣，避免尾差。商品毛利为关联商品折后净销售额减去出库成本净额，毛利率分母为商品净销售额。开票和收款按全票统计，排除作废票。采购、库存及已售成本分别统计，不重复扣除采购支出。

## 后续财务统计规划（尚未实现）

日常经营支出已由[日常经营支出](expenses.md)实现，提供有效支出金额、发生日期、可空支付日期及类别的 `expense_finance_read` 只读视图；库存统计仍只核算商品毛利。管理员工资已独立由[管理员工资](payroll.md)实现，提供 `payroll_cost_read` 和 `payroll_cashflow_read`，不写入 expenses/payments。退款已由[第三阶段收付款](payments.md)的客户收退款流水处理。GST、折旧、利润表及跨模块汇总页面尚未实现。后续财务模块若汇总商品及服务收入、实收款、已售商品成本、经营费用和工资费用，必须按相同期间排除作废支出，不把发票商品收入再叠加库存销售额，不把已计入销售成本的采购支出重复扣除，也不把采购入库、工资或退款自动补记为支出，工资费用与工资现金视图不能彼此相加。

## 服务文档归档与扫码查看（后端待实现）

新签初检和新开发票均在服务端归档，扫码凭证使用 documents.token_hash，详情见 [服务归档](service-archive.md)。

- 客户电子签署初检报告时，服务端应校验报告版本并锁定当时的客户资料、订单、检查结果、照片、处理方案、报价明细、同意条款、签名及签署时间。签署后禁止覆盖。签署成功自动生成含报价和签名的初检 PDF。未签署的草稿不作为已出具文件。
- 开具发票成功后自动归档发票 PDF，保存开票时的公司、客户、收款信息及费用明细。更正或作废保留原版本。终检专业报告后续接入同一流程。
- 建议服务文档表关联服务订单及来源记录，保存文档类型、来源版本、出具时间、生成状态、存储对象键、文件校验值和失败原因。按来源、类型和版本去重。业务保存与生成任务一起提交，失败可重试，不重复签署、开票或扣库存。
- 测试环境写入项目内独立的非公开目录并排除 Git，正式环境使用私有对象存储。先分配稳定的文档访问地址，再把对应二维码嵌入 PDF。扫码通过可撤销的随机令牌验证后读取该版本，避免直接暴露订单编号或使用会过期的对象存储地址作为二维码。
- Documents 按订单列出已出具文件，眼睛按钮在新标签页打开归档原件。员工访问需校验权限。扫码、在线查看和下载指向同一版本，不能按最新业务数据临时重建历史文件。

- PDF 版式要求：初检报告与发票均按完整内容生成单页，短文档保留 A4，长文档按内容增加页面高度。后端归档、Documents 预览和打印下载使用同一版式，验收时检查页数、照片、签名及底部金额是否完整。

订单归档见 [服务归档说明](service-archive.md)，包含 0002 迁移、存储配置和部署验收。

[发票与库存](invoice-inventory.md) 记录开票事务、权限、作废选择、迁移和归档。

## 初检和发票的逐行明细

inspection_items.parent_id 对应 inspections.id（每次保存的新版本），invoice_items.parent_id 对应 invoices.id（包括已作废发票）。两者均按原始顺序从 1 编号，与父单组成主键。product_id 来自 stockId，手工服务费为空。description 保留当时描述，qty 是数量，unit_cents 是未折扣单价，按澳分保存。统计净收入需另扣折扣并排除作废票，采购成本以库存流水为准。初检报价不计入营收。

保存时同一事务写父记录、明细及关联业务。0005 和 0006 从 items 和 invoiceItems 数组按缺失行回填，不改已有行，不触发出库、收款或归档。快照仍用于历史展示。

## 第三阶段收付款

0013 扩展 payments，沿用 invoice_id 与 actor 外键。收退款分类及历史日期处理见 [收付规则](payments.md)。

## 管理员工资 Payroll

工资独立建账，不改 `expenses`、`payments`、发票、库存或 `users` 结构。迁移 `0014_payroll_records.sql` 新建 `payroll_records`：自增 ID、唯一工资编号、`kind`（`salary`/`bonus`）、`employee_id` 外键及 `employee_no/employee_name` 快照、周期起止 DATE、整数澳分 `payable_cents/paid_cents`、`status`（`unpaid/paid/reversed/voided`）、备注、实际支付日期/时间/操作人/方式/参考号、私有凭证键/名称/MIME/大小/SHA-256、创建/更新审计、`version`、新建幂等键/哈希，以及作废和冲销操作人/时间/原因。状态为 unpaid/paid 的普通工资周期按员工禁止交叠，独立单日奖金按员工和日期去重；已作废/已冲销释放周期。

`0015_payroll_items.sql` 新建 `payroll_items`，以 `(parent_id,line_no)` 为主键、`UNIQUE(parent_id,kind)` 限制每类组成最多一行；`amount_cents` 为有符号贡献，扣款为负，工时制基本工资还保存 `hours DECIMAL(8,2)` 与 `rate_cents`。`0016_payroll_adjustments.sql` 新建 `payroll_adjustments`，`payroll_id` 主键保证每条已付记录最多冲销一次，保存原应付的负数、原因、操作人和时间，不替换原付款。

`0017_payroll_cost_view.sql` 创建只读 `payroll_cost_read`：未作废原记录取正数，冲销取负数，`attribution_date` 统一为原工资 `period_end`，金额相加后冲销对净额为零；含未付工资的权责发生费用，不包含已作废工资。`0018_payroll_cashflow_view.sql` 创建只读 `payroll_cashflow_read`：只取实际确认支付且实付大于零的 paid/reversed 原记录，按实际 `payment_date`（`cash_date`）列现金，冲销调整不是现金事件；已冲销原付款仍保留。两视图不存数据，不能彼此相加，详见[管理员工资](payroll.md)。

## 第四阶段 B 财务统计后端

直接读取 invoices、payments、stock_movements、products、expense_finance_read、payroll_cost_read、payroll_cashflow_read。沿用 0018 及以前的迁移，无新表。不能从当前支付状态推算历史欠款。详见[口径](financial-reports.md)。

### inspection_links (0026)

One row per inspection revision stores the signing token hash, UTC expiry, recipient and completion flag. Only the current inspection is accessible. Remote completion grants read-only access to the archived signed PDF after expiry.
Migration 0027 stores a hash of the registered email at invitation time. A later profile email change suppresses the signed report email even when a temporary recipient was used.

## 客户归档 / Customer archive

0028 新增 customers.archived，默认 false。历史客户不变，不改任何关联外键。

The archive flag defaults to false. Service and invoice links stay intact.
