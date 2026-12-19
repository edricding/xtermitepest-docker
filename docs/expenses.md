# 日常经营支出

本模块只管理管理员录入的日常经营支出。它不计算工资、利润、GST 或折旧，不处理收款、退款、部分付款，也不把库存采购入库、工资或退款自动生成支出。采购成本仍由[发票与库存](invoice-inventory.md)核算，支出与发票/支付是独立记录，后续统计不能把同一笔采购成本重复扣减。

## 页面、角色与范围

管理员后台的 **Finance → Expenses / 财务管理 → 支出** 是支出页面，路由为 `#expenses`。普通员工看不到这个一级菜单和子页面；直接输入 hash 显示 403 页面。所有支出列表、详情、创建、修改、作废、汇总及凭证接口都在服务端先执行 `identity()`，再要求 `role == 'admin'`；未登录为 401，普通员工（包括两个不同员工账号）为 403。员工的隐藏菜单不是授权边界。

页面使用 Boron 卡片、表格、Bootstrap 模态框、Select2 和 flatpickr。支持：

- 新增、查看详情、修改和带原因作废。作废弹窗是第二次确认，作废后行仍保留，显示作废徽标、原因、作废人和时间；不再提供编辑或作废按钮。
- 关键词、类别、支付/记录状态、员工和发生日期区间筛选，清空筛选，每页 10 条的上一页/下一页/页码。筛选和翻页都由后端执行，修改任一筛选回到第一页。
- 总额、已付、未付三个汇总卡片。汇总与列表使用同一组服务端筛选条件，但始终统计**完整匹配结果**，不只当前页，且始终排除作废记录。日期范围只按 `incurred`（发生日期）的日历日期包含两端筛选，不按支付日期或创建时间。
- 状态筛选取值：`all`（全部，包含作废历史）、`unpaid`（有效且未支付）、`paid`（有效且已支付）、`voided`（仅作废）。选择 `voided` 时列表可查历史，但三个金额指标都为零，因为作废不计入。未传状态等同 `all`。
- 列表按 `incurred DESC, id DESC` 稳定倒序，分页大小固定 10，不信任前端传来的排序、汇总或分页大小。关键词在备注、关联员工姓名、服务编号、凭证显示名和支出 ID 中查找。显示日期用阿德莱德时区语义，创建/修改/作废时间为 UTC 入库时刻并转换为阿德莱德本地时间显示。

## 金额、日期与关联规则

- 类别使用稳定编码：`fuel` 汽油、`travel` 差旅、`advertising` 广告宣传、`office` 办公、`repairs` 维修、`insurance` 保险、`other` 其他。中英文只做显示；请求只接受这些编码，不接受中文或英文标签。未知的旧库类别按原编码只读展示。
- `amount` 是以字符串提交的 AUD 十进制数，最多两位小数，必须严格大于零，最大 `99,999,999.99`。后端用 `Decimal` 解析为整数 `amount_cents`，范围为 `1` 至 `9,999,999,999`；零、负数、三位小数、科学计数法、空值、超过上限都返回 400。前端同样的边界只用于及时提示，服务端为准。
- `incurred` 必填，合法 `YYYY-MM-DD` 日历日期。`paid` 可空，空即未支付；只要存在合法实际支付日期即为已支付。没有部分支付状态，也不从发票或库存记录推断支付，不推断 GST、折旧、工资或利润。
- `employeeId` 可选，必须是存在的管理员或员工账号（包括停用后仍保留哈希的历史员工）；`serviceId` 可选，必须是存在的服务单。不存在的关联 ID 返回 400，不插入/修改记录。页面用账号目录与服务列表提供可选值。
- `notes` 可选，服务端去首尾空白后最多 2000 个字符。

## 表、审计字段与迁移

复用既有 `expenses` 表，不新建账本。保留原字段 `id、category、employee_id、service_id、amount_cents、incurred、paid、receipt、notes`；旧表及旧行不删除。旧 `receipt` 文本保留但不当作新附件路径，新附件使用下面的明确字段。

迁移 `0011_expense_management.sql` 是单条 `ALTER TABLE`，只做加法：

| 字段 | 含义 |
| --- | --- |
| `created_by`、`updated_by`、`voided_by` | 操作账号 ID，外键到 `users(id)`；旧行未知时为空，不伪造操作人。 |
| `created_at`、`updated_at`、`voided_at` | UTC `DATETIME`；旧行保持空，新行由服务器写入。 |
| `version` | `INT UNSIGNED NOT NULL DEFAULT 1`，每次成功修改/作废递增；旧行作为版本 1，用于并发锁。 |
| `void_reason` | 作废原因，最多 500 字符；仅作废时写入。 |
| `request_key`、`request_hash` | 新建幂等键（浏览器生成的 UUID）和请求指纹；与 `created_by` 唯一组合。同一键同内容重放返回原记录，不改写；同键不同内容返回 409。 |
| `attachment_key`、`attachment_name`、`attachment_mime`、`attachment_size`、`attachment_sha256` | 私有对象键、清洗后的原文件名（仅展示/下载名）、检测出的 MIME、字节大小与校验值。对象键不返回给 API 客户端。 |

迁移同时加入发生日期+ID、类别、支付日期、作废时间的查询索引，以及请求键/附件键唯一约束。迁移 `0012_expense_finance_view.sql` 创建 `expense_finance_read` 视图，给后续财务统计一个只读契约；它不存数据、不是第二个账本，只覆盖日常经营支出，不包含工资。工资已独立由[管理员工资](payroll.md)及工资费用/现金视图提供；利润和跨模块财务页面仍未实现。

## HTTP 接口

所有接口成功和失败响应都带 `Cache-Control: private, no-store`；不要记录凭证字节、附件内容或用户会话。JSON 写入仍遵循项目现有 `payload()` 字符串字段约定。

| 方法和路径 | 输入与行为 |
| --- | --- |
| `GET /api/expenses` | 查询参数 `q`、`from`、`to`、`category`、`status`、`employee`、`page`。`page` 默认 1，正整数。返回 `items、page、pages、total、limit`、`totals` 和 `scope`；无效日期、反向区间、未知类别/状态、非法页码返回 400。超过末页返回空数组但保留完整结果的总计。 |
| `GET /api/expenses/{id}` | 管理员查看单条，包括员工名、服务编号、创建/修改/作废人姓名、版本、作废原因和凭证元数据。不存在 404。 |
| `POST /api/expenses` | `multipart/form-data`：`requestId`、`category`、`amount`、`incurred`、可空 `paid`、可空 `employeeId/serviceId`、`notes`、可选 `receipt` 文件。创建成功 201 并返回记录；重放同键同内容 200 返回原记录，不重复创建；同键不同内容 409。 |
| `PUT /api/expenses/{id}` | `multipart/form-data`，同一组字段加 `version`；可附带新 `receipt`，或用 `removeReceipt=1` 移除当前凭证（两者同时提交 400）。锁行确认未作废且版本匹配后更新为 `version+1` 并返回记录；旧版本、已作废都返回 409，不覆盖。 |
| `POST /api/expenses/{id}/void` | JSON `version`、非空 `reason`。锁行确认版本且尚未作废，永久写 `voided_at/voided_by/void_reason`、递增版本。成功 204；重复或旧版本 409；不存在 404。没有物理删除或恢复接口。 |
| `GET /api/expenses/{id}/attachment` | 管理员会话专用，无公开令牌。默认 `Content-Disposition: inline` 供预览；`?download=1` 改为 `attachment`。`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`。不存在的凭证 404，存储不可用/校验失败 503。 |

默认响应记录包含 `id`（字符串）、`category、amountCents、incurred、paid、status、notes、employeeId、employeeName、serviceId、serviceCode、attachment{name,mime,size,url,downloadUrl}、createdBy{id,name}、createdAt、updatedBy、updatedAt、voidedBy、voidedAt、voidReason、version`。`status` 为派生的 `unpaid|paid|voided`；`attachment.url` 是受会话保护的 API 地址，不是公共地址。API 响应不会包含 `attachment_key` 或存储目录。

创建请求若与已提交请求使用同一幂等键和同一规范化字段/文件摘要，会返回既有 200；同键但内容不同返回 409，避免悄悄覆盖或重复入账。修改和作废以 `version` 做乐观锁；后端 `SELECT ... FOR UPDATE` 锁行后比较版本，两个窗口同时编辑只有一个能成功。创建和作废还有唯一约束/行状态兜底，不能依赖按钮禁用。

服务端先校验后写入：请求内容、字段、关联和凭证格式都在写入前验证；事务内再锁/核对版本和唯一键。写操作异常会回滚，不会留下金额、状态或凭证元数据半更新。列表查询使用同一事务快照生成列表和汇总，避免一个请求内两段读取不一致。

## 私有凭证

- 只接受一张可选凭证：检测到真实内容为 JPEG、PNG、WEBP 或 PDF。通过 Pillow 格式白名单、验证图片完整性和像素上限（4000 万像素）；通过 `pypdf==7.4.1` 严格解析非加密 PDF、页数 1 至 100，并拒绝 JavaScript/JS、`OpenAction`、附加动作 `AA`、Launch/GoToR/GoToE/SubmitForm/ImportData、RichMedia、EmbeddedFile/EmbeddedFiles、XFA、AcroForm、Movie/Sound/Rendition 等主动内容、嵌入附件和表单。文件名扩展名必须和检测出的真实类型一致（`.jpg/.jpeg`、`.png`、`.webp`、`.pdf`）；忽略客户端声明的 MIME 作为信任来源。
- 单文件最大 10 MiB，HTTP multipart 请求上限 12 MiB；超限返回 413，伪造类型、损坏或主动 PDF 返回 400。文件内容在写入数据库前读取验证，失败不产生支出或附件记录。
- 对象键由服务器生成：`expenses/YYYY/MM/{expenseId}/{32位随机hex}.{检测扩展名}`。`YYYY/MM` 取自发生日期 `incurred`；原文件名只保存用于显示/下载，不能控制路径。目录不暴露在 Nginx 静态根；没有 `/uploads/expenses/...`、公共桶或公开令牌。
- 复用现有私有存储：本地由 `XT_ARCHIVE_DIR` 指向的 uploads 目录保存，生产由现有私有 GCS 桶保存，使用同一服务和凭据，不新增桶、端口或 Nginx 公开路由。读取通过 `archive.get_private(key, 'expenses/')`，只接受服务器登记的 key，校验 SHA-256 后才返回字节；只能通过管理员会话的 `/api/expenses/{id}/attachment` 取得。普通员工猜 ID、匿名访问和静态路径直链都不能读取凭证（实测验分别为 403、401 和 404）。
- 删除/替换凭证和存储故障的边界：失败的上传事务回滚，旧数据库指针保留；替换或移除成功后会留下未被当前记录引用的旧对象，数据库提交失败也可能留下孤立对象（与现有服务归档相同的对象存储/数据库非原子边界）。当前没有自动对象删除/清理，运维对账必须按 `expenses.attachment_key` 引用集合检查，禁止按目录整批删除。数据库是当前凭证的权威指针。
- `archive.py` 的 `get()` 仍只允许 `services/`，新增 `get_private()` 仅由支出附件路由调用；不影响既有服务照片、签名、PDF 或扫码路径。

## 给后续财务统计的只读契约

以下是已经提供的只读数据契约，不是利润表实现：

- 有效支出从 `expense_finance_read` 视图或 `expenses WHERE voided_at IS NULL` 读取。视图列：`expense_id、category、amount_cents、incurred、paid、payment_status、employee_id、service_id、created_by、created_at、updated_by、updated_at、version`。`payment_status` 是 `paid`（`paid` 非空）或 `unpaid`（`paid` 为空）；作废行在视图中不可见。需要审计/作废历史时读基表并使用 `voided_at、voided_by、void_reason、version`，但任何收入费用汇总都必须排除 `voided_at IS NOT NULL`。
- 统计期间以 `incurred` 为准；若需要现金流视角则单独按 `paid` 日期汇总，不能把两者混为一谈。`amount_cents` 是唯一金额权威，正整数澳分；不使用浮点，不重新从页面文本计算。类别使用第一节的稳定编码。
- 商品/服务收入、发票累计收款、已售商品成本继续以发票、支付及库存流水为准，见[发票与库存](invoice-inventory.md)。后续统计加上支出时只减一次有效经营支出；库存采购入库、工资、退款不得再由本模块自动补记。工资由独立的[管理员工资](payroll.md)记录，不属于本视图；退货/退款、GST、折旧、分摊和利润公式仍需单独需求与实现，不能在查询视图时假定存在。
- 如需对账/导出测试 SQL，可用与筛选完全相同的条件汇总，例如：

```sql
SELECT category, COUNT(*) AS entries, SUM(amount_cents) AS total_cents,
       SUM(CASE WHEN paid IS NOT NULL THEN amount_cents ELSE 0 END) AS paid_cents
FROM expense_finance_read
WHERE incurred >= '2026-01-01' AND incurred <= '2026-12-31'
GROUP BY category ORDER BY category;
```

页面 API 的 `totals` 与该 SQL 对相同 `from/to/category/employee/status` 的完整有效集合对账；`paid_cents + unpaid_cents = total_cents`。作废行单独查询时总额为零，不计入任何上述聚合。

## 部署、回滚和验证

1. 备份数据库和私有归档桶/目录。先跑迁移 `0011_expense_management.sql`、`0012_expense_finance_view.sql`，再切换包含新 API、`expenses.js`、`portal.js` 样式和登录/管理前端的镜像。新后端镜像多装一个纯 Python pin `pypdf==7.4.1` 并复制 `expenses.py`、`expenses_test.py`；没有新服务、环境变量或 Nginx 路由。CI 顺序在 `accounts_test.py` 后运行 `expenses_test.py`，再运行原通知回归。
2. 上线前按[运维](operations.md)确认生产使用私有 GCS，不设置 `XT_ARCHIVE_DIR`；服务账号需要有同一桶 `expenses/` 前缀对象的新增、读取权限。确认 `/api/` Nginx 代理仍要求登录且不把 uploads 目录挂进 web；现有本地 `server/local.conf` 和 `server/xt.conf` 无需为本模块加公开路径。同步并重载已有配置后，用授权管理员和普通员工检查菜单、附件、筛选和直链。
3. 只回滚应用镜像到旧版时，新增列/视图是加法结构，旧代码可继续读取旧 `expenses` 表但不提供本模块功能；不要删表、删旧字段或删除附件对象。若要彻底撤销本模块架构，应先停写、备份并核对所有引用，再单独 `DROP VIEW expense_finance_read` 并移除新增列/约束/索引；这是手工、需审批的破坏性步骤，不是自动回滚脚本，当前未执行。
4. 2026-12-18 在一次性隔离 MySQL/上传目录验证：全新空库按顺序 `0001` 至 `0012` 应用两次（第二次跳过），`0010` 旧库带一条合成 legacy 支出的升级保留原 id/category/amount/paid，版本默认 1、创建人/附件为空且未伪造时间。`backend/expenses_test.py` 通过：金额/日期/关联校验、100.10+20.25 汇总与支付状态变化、作废历史、重复创建及并发幂等、并发编辑 409、并发作废唯一成功、私有 PNG/JPEG/PDF、类型伪造、主动 PDF、超限、归档失败回滚、分页/全部筛选/清空/边界、独立 SQL 与视图对账、员工和匿名权限；并确认库存/发票/支付账本未因支出写入改变。Edge 实测英文/中文桌面及 390px 页面、空态、表单错误、重复操作/409、刷新持久化、筛选翻页/清空、键盘日期控件和私有预览下载；测试票据全部为临时合成文件。
5. 未做真实 GCS 外部上传/下载、真实生产数据、生产部署或生产回滚。真实桶权限、私有前缀和 PDF 浏览器各端预览须在上线时用授权测试数据验收；支出无需邮件配置。

## 2026-12-18 支出管理复核

发生日期、支付日期和日期筛选统一限制在 1000-01-01 至 9999-12-31。新增及修改仅接受一个 receipt 文件，多文件或其他文件字段返回 400。图片须通过结构校验和像素解码，PDF 的间接引用名称也按禁用列表检查。

## 操作日志

支出新增、编辑、作废在各自原事务写[管理员操作日志](audit-logs.md)：after/before 仅类别、金额分、日期、状态、员工/订单快照、备注存在/变化布尔、凭证存在/替换，不含备注原文、凭证名称/内容/私有链接。新建幂等重放返回旧记录不追加，未变化不记；作废原因进入独立 reason。审计错误随支出事务回滚，不改变金额或视图。
