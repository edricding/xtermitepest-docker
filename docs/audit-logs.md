# 管理员操作日志（Audit logs）

开发分支 `feature/customers`，起点 `7a3254d840850be674d6198ec5f77a76521451eb`。本次只新增审计能力，没有部署、合并 main、创建 Release 或修改 `RELEASE_TITLE`。数据库新增迁移 `0025_audit_logs.sql`；页面入口为管理员侧栏 **Audit logs / 操作日志**，路由 `#audit-logs`。日志只读，不提供修改、删除、清空或写入 API。

## 表与索引

`audit_logs` 独立于账号和业务表，不建外键，因此账号删除、商品归档或业务对象以后被删除都不会级联删日志。

| 列 | 用途 |
| --- | --- |
| `id BIGINT UNSIGNED AUTO_INCREMENT` | 稳定详情 ID，同一秒的事件以它倒序 |
| `occurred_at DATETIME` | 服务端 `UTC_TIMESTAMP()`；接口带 `Z`，页面按 Australia/Adelaide 显示 |
| `actor_id`、`actor_name`、`actor_employee_number`、`actor_role`、`actor_avatar` | 操作者快照；真实登录账号从服务端会话 `identity()` 取得，不由请求体提供。`actor_id` 为普通值，不因账号改名、删除或头像变化改写旧日志 |
| `module`、`action` | 稳定的英文机器键，用于多选筛选和双语显示 |
| `entity_type`、`entity_id`、`entity_label` | 业务对象类型、编号、易读名称；账号、商品、客户被删除后仍保留 |
| `summary`、`summary_zh` | 英文和中文操作摘要；后者是额外列，保证中文列表与弹窗可直接显示服务端生成的摘要 |
| `before_data`、`after_data` JSON | 白名单字段的修改前/后安全快照；只含实际变化，新增只有 after，删除只有 before |
| `reason` | 操作者明确填写的原因，如重复建档确认、支出/工资作废、冲销、收退款备注；普通操作可为空 |
| `correlation_id CHAR(36)` | 每次 HTTP 请求由服务端生成 UUID；同一次操作产生的多条日志共享它，便于串联发票与自动出库等 |

索引：`(occurred_at,id)` 支持默认倒序和分页；`(actor_id,occurred_at)` 支持员工历史；`(module,action,occurred_at)` 支持模块/动作组合；`(entity_type,entity_id,occurred_at)` 支持对象历史；`correlation_id` 支持关联追踪。没有全文索引或宽表冗余索引。迁移只有一个 `CREATE TABLE` 语句，不改历史迁移。旧库升级只增加空表；应用回滚可保留此表。

`backend/audit.py` 是公共记录和查询模块。`init_app(app)` 在请求进入时设置请求关联 ID，请求结束清理。`record(cur, actor_id, ...)` 永远用 `actor_id` 回查数据库里的账号快照。`actor_id=None` 只用于明确的系统事件：`actor_name='System'`、`actor_role='system'`、员工编号为空，不伪造客户或员工账号。客户现场签署是真实员工触发、写入审批记录的请求，所以操作者仍是该登录员工；after 中另记 `signer_name` 和 `signer_role='customer'`，明确实际签署人，不创建客户账号。

## 只读 API

`GET /api/audit-logs` 与 `GET /api/audit-logs/<int:id>` 都先调用 `identity(cur)`，只允许 `admin`。匿名返回 401，普通员工直访 API 返回 403；响应使用 `Cache-Control: private, no-store`。不存在写方法，测试确认 `POST /api/audit-logs` 和 `DELETE /api/audit-logs/1` 为 405。

列表参数（全部可选，服务端执行，不接收 SQL、排序表达式或任意列名）：

| 参数 | 规则 |
| --- | --- |
| `q` | 最多 160 字符的普通文本；在操作者快照、模块/动作键、对象标签/编号、双语摘要、原因及已白名单化的 JSON 文本中做参数化 `LOCATE` |
| `actor` | 操作者 ID 精确值；`system` 专指系统事件。筛选用历史快照 ID，不依赖账号当前是否启用或存在 |
| `modules`、`actions` | 英文逗号分隔的多选值；服务端分别生成参数化 `IN (...) `，模块和动作各自是 OR 组，两组之间 AND |
| `from`、`to` | `YYYY-MM-DD`，按 Australia/Adelaide 当地自然日；两端日期均包含，起止倒置/非法日期 400。服务端用 `zoneinfo` 将当地日界转成 UTC 半开区间 `[from 00:00, to 次日 00:00)`，不依赖浏览器时区 |
| `page` | 从 1 开始；超过末页时返回末页，非法值 400 |
| `limit` | 只接受 `20`、`50`、`100`，缺省 20；其他值 400 |

列表固定 `ORDER BY occurred_at DESC,id DESC`。响应含 `items`（仅表格元数据，不含 before/after）、`page/limit/pages/total`，以及服务端从实际日志去重得到的 `actors/modules/actions` 选项。`actors` 取每个 `actor_id` 最新快照，因此已删除员工仍能筛选。这里的分页查询是 `COUNT(*)` 加 `LIMIT/OFFSET`，不会把全部日志或所有 before/after 一次送到浏览器。

详情响应在列表字段外包含 `beforeData`、`afterData`、`reason`、`correlationId`。页面点击眼睛后才请求该条详情。Boron 弹窗显示操作时间（Adelaide）、操作人姓名/员工编号/操作时角色、模块/动作、对象类型/编号、原因、关联编号及变更表 `Field | Before | After`。金额按整数澳分用 AUD 格式显示；空的一侧为 `—`。对当前管理员实际可访问的对象提供“Open target / 打开对象”：客户档案、留言、订单详情、发票详情（按关联的 service_id 与发票编号）、商品（仅未归档）、账号列表（目标已删除时不链接）、设置对应分区；支出/工资跳到各自管理员列表（没有单条 hash 详情路由）。已删除账号/归档商品不显示死链接，但仍可在日志弹窗阅读完整历史；链接只指向现有前端管理员路由，不新增绕过权限的详情 API。

前端 `dashboard/js/audit-logs.js` 只读，复用现有 Boron、Select2 多选、Flatpickr 日期范围、Expense 表格/分页和 `editor` Modal。筛选条件同步到 `#audit-logs?...`，刷新/返回可恢复。序号与 `AbortController` 防止迟到响应覆盖新筛选；离页销毁 picker、监听、请求及弹窗。桌面用固定列宽表格，在更窄容器内只让表格自己的 `.table-responsive` 横向滚动；手机为卡片、单列筛选和可滚动弹窗。`portal.js` 仅管理员渲染侧栏入口，路由守卫对员工显示无权访问。

## 白名单与脱敏

采用正向白名单，不先保存整个对象再删除敏感键。`audit.SCHEMAS` 按模块列出唯一允许复制的字段；`_project` 递归处理嵌套字典和白名单数组（如报价明细、工资组成），未知键、额外嵌套键直接丢弃。`record` 插入前再做一次投影，调用者误传密码、令牌、整行对象或未声明的嵌套都写不进 `before_data/after_data`。只存稳定的安全键和必要值，不存原始请求 body、表单、Authorization、Cookie、session、哈希、临时密码、SMTP 应用密码、加密 transport、reCAPTCHA 密钥/令牌、私有对象键、签名 URL、签名图片、base64、PDF 内容或原始附件。

明确规则：

- 账号新建只记姓名/工作邮箱/角色/员工编号/启用状态/头像和密码设置方式；密码事件只记布尔标记（密码已变更、须改密、会话已撤销），不存任何密码、哈希或临时密码。登录/退出只记成功事件与快照，失败登录不写成功日志。
- 客户自由文本备注只转换成长度无关的 `notes_recorded`、`notes_changed` 标记，不复制原文。客户重要字段仍包括姓名、电话、邮箱、地址、头像；金额不适用。修改字段按实际值比较，备注从非空改为另一个非空时用 `notes_changed=true` 表达变化但不泄露内容。
- 银行设置只记账户名称、BSB 和账号末 4 位；若完整账号发生变化，即使末 4 位相同也只额外记 `bank_account_changed=true`，绝不保存完整号码。SMTP 设置只记发件名、Reply-To、内部收件人、主机、端口、用户名、发件地址等可见配置；密码或认证材料变化只记 `smtp_credentials_updated=true`，文案为“SMTP 凭据已更新”，不存加密串。
- 凭据、应用密钥、验证码、session/cookie、令牌、私有文件 URL、签名图片、PDF/附件内容、完整银行卡号和请求原文不在任何字段白名单里。`notes_recorded` 等布尔值不是凭据内容。
- 工资备注、支出备注、报价的客户备注也不复制原文；只记是否存在/是否变化。明确填写并用于审计的原因（重复确认、作废、冲销、收退款备注）进入独立 `reason` 列，按操作者输入保存。
- 摘要由服务端内部模板生成；即使客户名称等标签包含特殊字符，前端仍以转义后的文本插入，不把数据拼成 HTML 或 SQL。

新增金额字段时，白名单键必须以 `_cents` 结尾存整数澳分，前端用现有 AUD 格式化。显示用的日期/状态等枚举在 `audit-logs.js` 提供中英文；未知新键回退为键名，仍需补文档和翻译才能交付。

## 事务、失败与关联

写操作沿用原连接和原事务：业务写入后、`commit()` 前调用 `audit.record(cur, ...)`。插入失败抛出异常，路由/模块随原连接回滚，不会出现“业务成功但没有审计”或“业务回滚但留下成功日志”。`GET` 和管理员审计查询本身不写日志。`record` 对同时提供的 before/after 取并集后仅保留不相等字段；没有实际差异的更新返回 `None`，不插入空修改。请求参数校验失败、版本冲突、库存不足、重复请求或其他业务异常在审计前失败时也不会写日志。

幂等先于记录：支出/工资新建重放返回旧记录且 `created=False`，手工收款/退款按 `requestId` 和请求哈希识别重放，重复成功不追加日志；库存变动、发票、收退款仍沿用原先只执行一次的业务路径。审计不修改业务提交顺序、库存/收款/归档规则。

同一请求中的所有事件自动共享 `correlation_id`。例如开票的 `invoices.created`、每条自动 `inventory.stock_issued`（after 带对应发票 ID/编号、订单/服务编号和售价/收入）、开票时初始收款事件共享关联 ID 和操作人；作废回补的 `stock_returned` 或 `stock_consumed` 与 `invoices.voided` 关联。库存自动出库仍由原 `billing.move` 业务逻辑决定，审计只是同事务追加，不参与扣料计算、不重试、不会重复出库。

外部副作用不能随数据库回滚：

- 新建默认密码账号会先写账号和审计，再调用 SMTP；实际测试让发送抛错时，账号与草稿日志一起回滚，邮件和账号都未成功。邮件一旦被 SMTP 接受后才发生数据库异常，无法“撤回已发邮件”，但业务/日志事务仍按数据库结果为准，不重发。
- SMTP 自助设置和测试邮件接口会先验证/投递测试邮件，再写配置和审计。若之后数据库或审计失败，配置回滚，已投递的外部测试邮件无法撤销；不假装外部操作已回滚，不自动重发。测试邮件接口本身不写审计，因为它不改变持久业务数据。
- 发票 PDF/二维码先写入私有归档，再开启最终数据库事务。审计失败会回滚发票、支付、库存及日志，但已写的外部归档对象不会删除；沿用原归档孤立对象处理方式，不重试上传/外部操作。
- 官网公开留言先提交留言、通知和 System 审计，再投递内部邮件。后续投递失败只更新留言 delivery 状态，不会删除已存在留言或成功创建日志，也不把外部投递失败伪装成业务回滚。

## 操作者、对象与权限

`actor_id`、姓名、员工编号、角色、头像均来自服务端 `identity()`/数据库快照，不信任前端传入的 actor、role 或请求头。账号删除清除密码并释放邮箱，但日志中的操作者和目标账号旧快照仍可读，仍可按旧 `actor` ID 筛选。商品删除是原业务中的归档核销，日志保留被删商品重要字段及之前的流水。对象不设外键导致的历史丢失不会发生。

客户电子签署的操作者为触发签署的真实登录员工；after 中的实际签署人姓名来自原签署流程，身份标为 `customer`，不把签署姓名做成可登录账号。官网匿名留言/联系表单没有员工账号，明确记 System 事件。没有用员工身份冒充客户操作。

## 已覆盖的实际写入

只列出当前代码真实存在的操作；没有为了凑事件新建业务接口。

| 模块键 | 动作键与覆盖 |
| --- | --- |
| `accounts` / 账号管理 | `logged_in`、`logged_out`、`created`、`updated`、`enabled`、`disabled`、`deleted`、`password_reset`（管理员重置）、`password_changed`（本人修改/首次强制改密）。覆盖 `/api/login`、`/api/logout`、`/api/accounts/<action>`。新建/编辑员工、启停、删除、重置和本人改密均在原事务内。角色是新建员工时固有属性（只能 Staff），当前没有给现有账号改角色的接口，因此没有虚构“改角色”动作；新建/编辑 after 仍记录角色/角色信息。 |
| `customers` / 客户管理 | `created`、`updated`。覆盖 `POST/PUT /api/customers`。普通员工真实会话建档/编辑记其身份。重复确认后成功创建/编辑的日志在 after 记 `duplicate_confirmed`、`matched_customer_ids`，在 `reason` 记原因；从留言新建还在 after 记 `source_enquiry_id`。原 `customer_duplicate_confirmations` 专用审计表保留。只有确认但未改变客户字段的编辑不产生普通修改日志，确认本身仍由专用确认表记录。当前无客户删除接口。 |
| `enquiries` / 客户留言 | `received`（公开留言，System）、`handled`、`reopened`（留言处理/重开，仅实际状态变化）、`customer_created`（从留言新建客户并关联，同事务另有 `customers.created`）、`customer_linked`（关联已有匹配客户）。覆盖公开 `POST /api/contact` 成功入库、`PUT /api/enquiries/{id}`、`POST /api/enquiries/{id}/link` 和带 `enquiryId` 的客户新建。 |
| `services` / 服务记录 | `created`（新预约）、`follow_up_created`（带前序订单的后续单，after 含前序编号）、`reassigned`、`rescheduled`、`updated`（其它实际字段变化，含未签署报告失效/阶段），以及初检/签署/验收：`inspection_saved`、`inspection_signed`、`review_saved`。覆盖 `POST/PUT /api/services` 和 `POST /api/services/{id}/archive/{action}`。初检 before/after 仅安全诊断、方案、付款方式、报价及行明细（报价/单价转分、数量、商品 ID）；照片只记数量/是否替换，不含图片。签署 after 只记实际签署人/身份/时间/阶段，不含签名图片或同意长文。 |
| `invoices` / 发票 | `created`、`payment_received`、`payment_refunded`、`voided`。覆盖开票、确认收款/补齐余款、手工收退款登记及作废。after 记发票号/ID、服务 ID/编号、客户显示名、开票/到期日期、状态、总额/已收/已退/折扣、付款方式、交易日期、是否回补等；开票时实收大于 0 另记 `payment_received`。收退款 `reason` 为原备注；作废明确记录 `restocked`。没有发票编辑接口，原发票不可改，只能作废重开。 |
| `inventory` / 库存 | 商品 `created`、`updated`、`deleted`（原业务归档删除，含删除前数量/成本/售价等）；库存流水 `stock_received`、`stock_issued`、`stock_returned`、`stock_consumed`、`stock_written_off`（删除商品核销），以及保留的通用 `stock_adjusted` 回退。`billing.move` 每次真实库存变动写 after 数量变动/余额、成本、库存价值变动、单位成本，销售行另记售价/收入；关联发票时带发票/订单信息。`stock_received` 反映实际入库及加权成本变化，修改采购成本没有独立改价接口，由补货入库产生；销售价修改在商品 `updated` 中体现。 |
| `expenses` / 支出 | `created`、`updated`、`voided`。覆盖新增/编辑/作废；关键字段为类别、金额、发生/支付日期、员工/关联订单、状态、凭证存在/替换标记，备注不复制；作废/编辑字段与凭证变更只在真实变化时记录。新建重放不追加。 |
| `payroll` / 工资 | `created`、`updated`、`voided`、`paid`、`reversed`。覆盖新建/编辑、作废、确认支付、冲销及生成的负数调整额；after 记编号、员工快照、周期、应付/已付、状态、安全组成明细（类型/金额/工时/时薪）、付款日期/方式、是否填参考号/有凭证，不记参考号原文或凭证内容。当前工资调整的真实接口是已付记录的冲销，不存在另外的任意调账接口。新建重放不追加。 |
| `settings` / 设置 | `homepage_updated`（官网模块开关，entity_label 为模块键）、`company_updated`（公司名称/ABN/电话/邮箱/开票期限）、`bank_updated`（银行安全字段末 4 位）、`email_updated`（邮箱/可见 SMTP 配置及凭据更新标记）。覆盖 `PUT /api/settings/<section>` 的 home/company/bank/email，均与配置写入同事务。 |

对应的路由、业务函数、状态机、重放、库存和外部归档规则保持原文档约定，见 [API](api.md)、[权限](permissions.md)、[账号与邮件](accounts.md)、[发票和库存](invoice-inventory.md)、[收付款](payments.md)、[支出](expenses.md)、[工资](payroll.md)、[设置](settings.md)、[客户重复建档](customer-duplicates.md)。

## 明确未记入审计的写入及原因

- 通知表的生成、去重、解除、单条/全部已读和定时补偿不单独写操作日志。这些是派生的提醒状态，不是财务/客户/库存业务事实；其来源业务写入已记录。后台定时修改通知没有可归属的真实员工操作者，审计不把它伪装成人工操作，也不因系统噪声改写业务。
- `/api/settings/email/test` 的测试邮件只验证外部投递，不更改持久配置；不记成功审计，避免把外部邮件回执当业务状态。
- 客户重复检测生成/过期/消费一次性挑战不是业务记录变更，不写通用日志；原专用挑战表保存防重放状态。成功的重复确认在建档/编辑事务中写原因与匹配 ID；如编辑没有实际字段变化，则通用修改日志抑制，专用 `customer_duplicate_confirmations` 仍可追溯。
- 公开留言的验证码计数/限流、读取公开设置、页面访问、搜索、导出、打印、下载 PDF/二维码、查看附件、登录失败、鉴权检查等不是成功业务写入，不记成功日志。
- 站内帮助/演示或通知派生字段、现有 `updated_at/version` 等自动修订号更新不单独记事件；只比较业务白名单字段，无实际业务变化不写修改日志。
- 归档读取、单张照片上传本身已有业务快照；初检/验收保存会记录照片数量或替换，不记文件键/URL/图像内容。发票外部 PDF 上传/二维码保存服务于同一 `invoices.created`，不另记文件内容。外部对象存储与 SMTP 操作不能被数据库回滚，故不把其尝试包装成可回滚成功记录。
- 当前不存在客户删除、现有账号角色修改、商品手工库存调整 API、发票内容编辑、任意工资调账等操作，不虚构覆盖。今后新增这类真实写入必须按下一节接入并补测试/文档。

## 新业务如何接入

1. 先在 `backend/audit.py` 的 `SCHEMAS[module]` 增加所需安全字段，或为新模块申报完整白名单；同步更新 `MODULES`、前端模块/动作/字段翻译和本文事件表。禁止把 ORM 整行、JSON 快照、表单、附件对象直接当快照传入。
2. 在真实写函数中取得服务端已认证 `actor` ID（现有 `identity(cur)`/模块传入的 `actor`）；只有真正无登录人的自动业务才传 `None`。不要从请求体、查询串或前端显示名取操作者。
3. 在同一 `cur`/连接、业务变更已执行后且提交前调用：

   ```python
   audit.record(cur, actor_id, 'module', 'action', 'entity_type', entity_id,
                entity_label, 'English summary', '中文摘要',
                before=safe_before, after=safe_after, reason=explicit_reason)
   ```

   新增传 after；删除传 before；修改可传两侧，`record` 会只留实际变化；纯凭据/账号活动事件可以两侧都为 `None`，仍要传安全摘要。不要捕获并吞掉审计异常，否则无法保证业务回滚。
4. 检查幂等/重放分支：仅在第一次真正写入的路径记录；无变化更新直接不调用或让两侧相等返回 `None`。多步业务共享请求关联 ID，不额外生成假请求。列表/查询/导出不写日志。
5. 外部调用保持在无法回滚的位置按现有规则处理，不在审计失败后重发邮件/上传；如先有外部副作用，文档说明数据库回滚与外部补救边界。
6. 在真实隔离 MySQL 加 API 测试：权限、敏感键/嵌套白名单、失败回滚、并发/重放不重复、无变化不记、对象/账号删除仍可读及分页/时区不回归。把新测试放进 `backend/Dockerfile`、`.dockerignore` 和 `.github/workflows/release.yml` 的 CI 顺序。`AGENTS.md` 已把审计列为新增重要写入的必查项。

## 验收与边界

- 离线语法：`python -m py_compile backend/audit.py backend/xtapi.py backend/billing.py backend/finance.py backend/expenses.py backend/payroll.py backend/audit_test.py`、`node --check frontend/public/dashboard/js/audit-logs.js` 和 `portal.js` 通过。
- `backend/audit_test.py` 在 `XT_ENV=ci` 的全新一次性 MySQL 8.4、真实隔离 API 上通过：管理员/匿名/员工权限；白名单和嵌套数组/字典脱敏；真实日志中敏感键、客户备注、完整银行账号、测试密码不出现；审计写入抛错时客户修改回滚；账号邮件发送失败时账号和草稿日志回滚；无变化更新不新增；删除员工后按旧 ID 筛选和原快照详情；多模块/多动作/关键词；20/50/100 服务端分页及默认倒序；Adelaide DST 起止边界；开票 `created` 与自动 `stock_issued` 同 correlation、同操作者、同发票 ID。
- 真实 Edge + playwright-core 通过英文/中文桌面、390px 手机中文页面、真实登录和真实隔离 API：管理员侧栏与路由；关键词、员工、模块多选、动作多选、日期范围、清空；20/50/100 和翻页；眼睛打开 Boron 详情的 `Field | Before | After` 及权限内对象跳转链接；备注只出现“已更新”标记、银行只出现末 4 位；中文菜单/字段/摘要；窄屏不溢出；临时真实 Staff 账号无入口、直接路由无权、API 403，匿名 API 401。验证后删除临时账号。
- 完整现有回归仍按 CI 顺序运行，包括 `dev.py`、`accounts_test.py`、`customer_duplicates_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py` 和本审计测试；最终结果记录在 [开发进度](development-progress.md)。
- 未验证/不在范围：生产数据库迁移、生产账号或真实客户数据、真实 SMTP/GCS 回滚、其他浏览器/真机。未运行或未部署生产，不能把隔离结果当作已上线。回滚应用可保留新审计表；若必须回退到不认识它的旧应用，先备份并确认旧应用不读写该表，不删历史日志。

## 2026-12-19 复核

启动时递归检查字段名，阻止常见敏感字段进入白名单。该检查不能识别自由文本中的秘密，新增字段仍需审查实际值和来源。日期筛选拒绝 9999-12-31，避免计算次日时溢出。详情重试复用当前弹窗，关闭时废弃未完成请求。

## 客户归档 / Customer archive

customers.archived 与客户状态同事务写入，仅记录 archived 变化。重复提交不重复记账。

The archive action logs the flag change once. A failed audit write rolls back the archive.

### General pest report

services.pest_draft 和 services.pest_issued 与 documents 同事务写入，记录操作者和订单号，不复制报告、照片、签名、文件路径或链接。
