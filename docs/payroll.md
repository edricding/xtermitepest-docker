# 管理员工资管理（Payroll）

管理员后台的 **Finance → Payroll / 财务管理 → 工资管理**（`#payroll`）管理员工工资和实际支付。工资是独立账本：不写入日常经营 `expenses`，不写入客户收款/退款 `payments`，不改发票、库存或客户余额。页面只登记实际支付，不连接银行，也不发起转账。

本开发分支从 `74adfc4d72662c958e0bcfc0abaf685ca3d8dfef` 开始。范围、迁移、接口和测试见下文；本阶段不做自动计税、养老金、法定薪资规则、工资单 PDF、真实银行付款、利润统计或财务 Dashboard。

## 已确认的业务规则

正式开发前已一次性确认以下规则：

1. **周期自定义。** 每条普通工资由管理员填写开始日期和结束日期，长度不固定，例如 5 日至 31 日。同一员工状态为 `unpaid` 或 `paid` 的普通工资周期按首尾日期均包含的口径禁止相等或重叠，包括部分重叠和相接后再重叠；首尾相接但不重叠（如 11 月 30 日结束、12 月 1 日开始）允许。已作废、已冲销记录不占用周期。
2. **独立单日奖金。** 可以新增类型为 `bonus` 的单独奖金记录，开始日必须等于结束日，只能有一个奖金项目。它按员工在该日与另一条有效单独奖金去重，但允许与该员工的普通工资周期或其他工资组成重叠。普通工资也可以另填可选奖金项目。
3. **计薪方式。** 每条普通工资的基本工资二选一：固定金额，或工时 × 时薪。所有组成项目的金额由管理员手工填写，不自动推断加班倍率、税率、养老金或法定扣款。
4. **组成项目。** 普通工资必须有且仅有一个基本工资项目；可选加班费、奖金、佣金、补贴、其他收入调整和扣款，每个项目种类最多一行。扣款在应付合计中减去，不能使应付工资小于等于零。单独奖金只有奖金行。
5. **费用归属。** 工资费用按工资周期归属，统一取周期结束日作为 `attribution_date`。实际工资现金按实际支付日期 `payment_date` 统计。这两个口径分别由两个只读视图提供。
6. **支付与凭证。** 确认支付只支持全额支付，实付等于当时已确认的应付。支付日期必填且不能晚于阿德莱德今天；支付方式为现金或银行转账，交易参考号可选，付款凭证可选一张。付款凭证按文件实际内容校验，按付款日期的年和月及工资记录 ID 存入私有归档。
7. **更正。** 未支付工资可直接编辑或带原因作废。已支付记录永久锁定，不能编辑、作废、再次确认支付或直接删除；更正走关联负数冲销，之后允许按原周期重新录入正确工资，原实际支付及凭证继续保留。
8. **领取人。** 复用现有 `users` 的管理员和普通员工账号，不建立重复员工档案。管理员本人可以作为工资领取人，并可由同一管理员录入和确认；仍只有管理员能访问工资功能。

## 计薪、精度和舍入

- 金额全部是 AUD 整数澳分（cents），用十进制定点解析，不经过二进制浮点。每个非零组合项必须大于零，最多两位小数，单项和应付合计最多 `9,999,999,999` 分（AUD 99,999,999.99）。可选金额为 `0` 视为未填写该项目。扣款输入非负金额并保存为负的工资明细金额。
- 固定金额基本工资直接使用确认的金额。工时制最多四位整数和两位小数（大于 0、最大 9999.99 小时），时薪最多两位小数且大于 0，最大 AUD 99,999,999.99。
- 工时制基本工资以 `Decimal` 计算：`amount_cents = ROUND_HALF_UP(hours × rate_cents)`。即先把精确的小时数乘整数时薪澳分，再四舍五入到最近整数澳分，恰好 0.5 分向上。例如 `2.50 × 20.05 = 50.125` 澳元，基本工资记 `50.13`；`1.33 × 20.05 = 26.6665` 澳元，记 `26.67`。
- 前端实时预览使用整数和 `BigInt` 做同样的澳分计算；提交时只发送员工的输入字段，不发送前端合计，后端每次独立重算、校验并保存整数澳分。编辑未支付工资时也重算并替换其明细。
- 应付合计等于基本工资、加班费、奖金、佣金、补贴、其他收入调整之和减去扣款。不得为负或零，也不得超过上限。没有部分支付、税额、养老金、GST、收费扣款或工资单生成。

## 员工、快照与周期约束

- 新建工资只能选启用的管理员或普通员工账号；编辑已有记录时如果员工不变，即使该账号随后停用或删除，仍可保留原快照并修改草稿。把员工改成另一人时，新的员工必须启用。停用、改名、删除不删除工资历史，也不影响对已有义务确认支付或查看凭证。
- 每条记录保存 `employee_id` 和确认时的 `employee_no`、`employee_name` 快照。员工后来改名或停用，列表、搜索、详情、原付款和导出接口仍显示快照姓名和编号。编辑未支付记录且员工不变，不覆盖原快照；改到另一个员工才取新员工当前姓名和编号。重新录入是一条新记录，会取当时的新快照。
- 普通工资有效状态为 `unpaid`、`paid`。新增或修改时先锁员工行，再检查同一员工是否存在周期交叠的有效普通工资；并发新建/编辑不能同时插入两条重叠普通工资。已冲销和已作废不参与交叠判断，因此更正后可重录同一周期。
- 单独奖金只允许 `period_start = period_end`，与同一员工的有效单独奖金按该日唯一，但不同 `kind` 的普通工资不阻止它，反之亦然。单独奖金的 `bonus` 金额必须大于零，不接受基本工资、工时、时薪、加班费、佣金、补贴、扣款或其他收入字段。

## 编号、状态和更正历史

- 服务器按创建时的阿德莱德年月生成唯一编号 `PAY-YYYYMM-NNNN`。`payroll-YYYYMM` 序列行在同一个事务中递增，四位数不足时左侧补零，超过 9999 时位数自然增长。编号创建后不变。
- `unpaid`：新建的草稿；可编辑、作废、确认支付，计入有效汇总的未支付金额。
- `paid`：已确认实际支付并锁定所有计薪、支付、凭证字段；计入有效汇总的已支付金额。唯一正常去向为冲销。
- `voided`：仅未支付可作废，原因必填（最多 500 字符），记录作废人、时间、原因，永久保留但不再计入汇总、不再占用周期，不能再改或付款。
- `reversed`：仅已支付可冲销，原因必填。原记录的状态、实付金额、支付时间、方式、参考号、凭证和原确认人保持不变；同时写入唯一 `payroll_adjustments` 行，金额为原应付的相反数，并记录原因、操作人和时间。原记录不能再冲销、改、作废或再付款。
- 冲销不反向修改原支付或客户收退款。重录是一条新的普通工资/奖金，不是恢复原记录；可被编辑或确认支付，也可留为未支付。原已冲销的实付仍在实际现金流视图，新记录若又确认实际付款则是另一次真实现金流出；工资费用视图则用原正数加负数冲销抵消原记录。
- 每次编辑、作废、确认支付、冲销都要求 `version` 并递增；两个窗口基于同一版本并发修改或并发确认支付只有一方成功，另一方 409。数据库行锁、当前状态、员工行锁和唯一约束共同防重复。新建另用 `(created_by, request_key)` 幂等：同一管理员同一 `requestId` 和完全相同内容的重试返回已有记录 200；同键不同内容 409。
- 草稿的修改/作废使用版本和操作人/时间审计，不保存每次草稿内容的历史副本。已支付记录没有原地修改路径；冲销、原付款和重新录入均保留。

## 数据表与迁移

迁移是下一组编号，均为单条可重试 SQL；不修改旧迁移或旧表数据。空库升级和重复执行均允许，旧库的 `expenses`、`payments`、发票和库存原样保留。

| 迁移 | 内容 |
| --- | --- |
| `0014_payroll_records.sql` | 新建 `payroll_records` 工资主表。 |
| `0015_payroll_items.sql` | 新建 `payroll_items` 组成明细表，`UNIQUE(parent_id, kind)` 限制每种项目最多一行。 |
| `0016_payroll_adjustments.sql` | 新建 `payroll_adjustments` 冲销调整表，`payroll_id` 主键使原记录最多冲销一次。 |
| `0017_payroll_cost_view.sql` | 只读视图 `payroll_cost_read`：按周期归属的工资费用。 |
| `0018_payroll_cashflow_view.sql` | 只读视图 `payroll_cashflow_read`：按实际支付日的工资现金。 |

### `payroll_records`

主键 `id`；唯一 `number`；`kind`（`salary`/`bonus`）；`employee_id` 外键到 `users`；快照 `employee_no`、`employee_name`；`period_start`、`period_end`；整数 `payable_cents`、`paid_cents`；`status`；`notes`。支付信息为 `payment_date`、`paid_at`、`paid_by`、`payment_method`、`payment_reference`。私有凭证元数据为 `voucher_key`（唯一）、`voucher_name`、`voucher_mime`、`voucher_size`、`voucher_sha256`，只在支付成功后存在。审计字段为 `created_by`、`updated_by`、`created_at`、`updated_at`、`version`、`voided_at/by/reason`、`reversed_at/by/reason`。新建幂等为 `request_key`、`request_hash` 和 `(created_by, request_key)` 唯一键。业务时间戳存 UTC DATETIME，接口返回带 `Z` 的 UTC 时间；业务日期是阿德莱德当地 DATE。已删除员工也不会级联删除历史行。

### `payroll_items`

`(parent_id, line_no)` 为主键，`parent_id` 外键关联对应工资主表；`kind` 为 `basic`、`overtime`、`bonus`、`commission`、`allowance`、`deduction`、`other` 之一；`amount_cents` 是有符号贡献（扣款为负）；`hours DECIMAL(8,2)` 和 `rate_cents` 只对工时制基本工资有值。基本工资以外的金额是固定输入金额。`UNIQUE(parent_id, kind)` 保证每个种类唯一。

### `payroll_adjustments`

`payroll_id` 主键且外键到 `payroll_records`；`amount_cents` 为原工资应付的负数；`reason`、`actor`、`created_at`。它不是第二条工资，也不改原支付或凭证，仅被费用视图作为负数调整读取。

### 只读财务视图

`payroll_cost_read`：字段 `entry_key`、`entry_type`（`payroll`/`reversal`）、`payroll_id`、`number`、`kind`、员工快照、`period_start`、`period_end`、`attribution_date`、有符号 `amount_cents`、`record_status`。普通/单独奖金的未作废原记录（含后来已冲销的原记录）取正 `payable_cents`，每条冲销取负 `amount_cents`，因此被冲销记录的一对贡献在同一 `attribution_date` 相加为零；作废和从未支付不会凭空变成费用。后续按工资周期归属汇总时，对匹配 `attribution_date` 的 `SUM(amount_cents)` 只减一次；未支付但按权责发生已归属的工资也在这里，不能再加一次。冲销归属仍在原工资周期结束日。

`payroll_cashflow_read`：字段 `payroll_id`、`number`、`kind`、员工快照、`period_start`、`period_end`、`cash_date`（即实际 `payment_date`）、`method`、`reference_no`、`amount_cents`、`recorded_at`、`actor`。只含 `paid_at` 非空、实付大于零且状态为 `paid` 或 `reversed` 的记录；`amount_cents` 是该记录实际实付，保留后来被冲销的原付款。冲销调整不是现金事件，不出现在这里；若重录记录以后又实际支付，另按那次支付日期计一次。因此不能把 `payroll_cost_read` 与 `payroll_cashflow_read` 相加或重复相减。

两个视图不存数据、不是第二账本。页面统计卡不是直接读现金视图：`totalCents = paidCents + outstandingCents`，只汇总当前筛选结果中状态为 `paid` 或 `unpaid` 的有效记录；`paidCents` 是这些有效已支付记录的实付，`outstandingCents` 是这些有效未支付记录的应付；`voided`、`reversed` 和冲销本身不计入卡片。当前筛选若只选 `reversed` 或 `voided`，三张卡片按口径为零，记录仍可在表格查看。被冲销的原实际付款仍在 `payroll_cashflow_read`，所以页面 `Paid` 卡可能小于实际工资现金流出。

## HTTP API

所有 `/api/payroll` 及凭证接口在服务端校验登录和 `role=admin`；未登录 401，普通员工和其他非管理员 403。响应带 `Cache-Control: private, no-store`。JSON 写入字段均为字符串，金额为澳元文本、`version` 为版本字符串；新建 `requestId` 为 UUID。错误 400 字段/关联/日期无效，404 不存在或没有凭证，409 状态/版本/周期冲突或幂等键内容不同，413 付款凭证超过大小，503 `{"error":"receipt_upload_failed"}` 私有存储失败且事务回滚。响应不返回私有对象键。

| 方法和路径 | 行为 |
| --- | --- |
| `GET /api/payroll` | 管理员列表。`q` 搜索员工快照姓名、快照编号或工资编号（包含匹配）；`employee` 按员工账号 ID；`from`/`to` 是工资周期交叠筛选，闭区间且包含两端；`status` 可重复或逗号分隔，允许 `unpaid、paid、reversed、voided`，不传或为空返回全部。`page` 从 1 起，每页最多 10 条并钳制到最后页。按 `period_end DESC, id DESC` 稳定排序。返回 `items、page、pages、total、limit、totals{totalCents,paidCents,outstandingCents}、employees、scope`；汇总和计数都覆盖全部匹配记录，不是当前页。 |
| `GET /api/payroll/{id}` | 返回单条完整记录、组成项目、审计/付款/冲销信息和凭证元数据，不含对象键。 |
| `POST /api/payroll` | 新建未支付工资或单独奖金，返回 201；幂等重试返回 200 和已有记录。字段：`employeeId、kind、periodStart、periodEnd、notes、requestId`。`kind=salary` 时基本工资二选一：`basicMethod=fixed` 配 `basicAmount`，或 `basicMethod=hourly` 配 `hours、hourlyRate`；可选的 `overtime、bonus、commission、allowance、deduction、other` 为金额文本。`kind=bonus` 只接受 `bonus`，其他计薪字段留空。 |
| `PUT /api/payroll/{id}` | 仅 `unpaid` 可编辑。提交同新建成份字段加当前 `version`；后端重算。版本过期、已支付/已作废/已冲销或与其他有效周期冲突返回 409。 |
| `POST /api/payroll/{id}/void` | 仅 `unpaid` 可作废。JSON `version、reason`。返回已作废记录；重复/已支付/已冲销冲突 409。 |
| `POST /api/payroll/{id}/pay` | 仅 `unpaid` 可确认全额支付。`multipart/form-data`：`version、paymentDate、method`（`cash`/`transfer`）、可选 `reference`（最多 160 字符）、可选一个字段名为 `voucher` 的文件。多文件、未知文件字段、未来/非法日期、非法方式、已支付或版本冲突等按上表返回。成功返回已支付记录，写入 `paidAt`、`paidBy`、实际日期、方式、参考号、凭证元数据并锁定。 |
| `POST /api/payroll/{id}/reverse` | 仅 `paid` 可冲销。JSON `version、reason`。写入负数调整并把原记录置为 `reversed`，保留原支付字段；返回新版本和 `reversal{amountCents,reason,by,at}`。不自动重录。 |
| `GET /api/payroll/{id}/voucher` | 仅管理员会话，可加 `?download=1`。返回私有归档中的原始字节（PNG/JPEG/WebP/PDF），带 `private, no-store`、`nosniff`、防嵌入和 noindex；没有公开令牌或静态路径。未付/无凭证/不存在 404，校验失败或归档不可用 503。 |

### 付款凭证

只接受单张经现有 `expenses.read_receipt` 相同严格校验的 JPEG、PNG、WebP 或 PDF：文件最多 10 MiB，图片最大 40,000,000 像素，PDF 最多 100 页且拒绝主动内容/附件等不安全内容；上传请求最大 12 MiB。验证通过后以随机 UUID 文件名和真实扩展名写入现有私有存储，对象键为 `payroll/YYYY/MM/{工资ID}/{随机值}.{ext}`，年月取实际支付日期。数据库只保存元数据、SHA-256 和私有键；读取时校验 SHA-256。上传失败不会进入已支付状态，原版本不变；归档对象不会挂到公开 web 根目录。

## 去重与非侵入

- 工资只有在 `payroll_records` 中记一次；`expenses` 不因创建工资或确认支付新增行，`payments` 不因工资新增客户收退款行，发票 `paid_cents/status`、退款授权、库存/成本流水和通知都不由工资接口改写。没有数据库触发器或后台任务把工资复制到其他账本。
- 工资创建幂等键、员工+周期应用锁/查询、已支付状态和版本行锁、每记录一次冲销、单日奖金唯一以及金额锁共同防止重复。页面重复点击在请求期间禁用按钮；后端并发和重复请求仍独立拒绝。
- 费用视图对每条已冲销原记录只保留一正一负；实际现金视图只按实际付款记录一次，不把冲销当现金。后续财务统计应选择工资费用视图或现金流视图的含义，不能两张视图相加，也不能同时再减 `expenses` 中任何工资（支出模块不会自动生成工资）。

## 权限、隐私和页面

- Finance 导航最终为 Payments & refunds、Expenses、Payroll；只有管理员看到。直接打开 `#payroll` 对普通员工显示 403，未登录跳转登录，未知路由仍 404。`GET/PUT/POST` 工资接口、搜索员工、创建、修改、作废、确认支付、冲销及凭证读取全部在服务端重复校验管理员，不信任隐藏导航或传入 `employeeId`；普通员工/另一员工猜测工资 ID 和直接访问凭证均 403。
- 页面提供英文和中文，桌面和 390px 移动宽度。筛选有搜索、员工 Select2、工资周期日期区间、支付状态多选（默认全部选中）和清空；状态为 Dashboard 同款彩色圆点加文字；操作按钮为左侧对齐的 Tabler 图标。创建/编辑为 Boron Modal、可搜索 Select2 员工和 flatpickr 日期，实时显示组成和应付预览。
- 列表显示编号、员工快照姓名/编号、周期/类型、应付、实付、状态、实际支付日期和操作。未支付有查看/编辑/确认支付/作废；已支付有查看/冲销；已冲销或已作废有查看/重新录入。重新录入预填为新草稿，不改变原记录。
- 确认支付二次确认显示员工、周期和应付金额，字段有实际支付日期、方式、参考号和可选凭证。详情显示组成项目的工时/时薪/金额、审计、实际支付信息和私有凭证预览/下载；冲销/作废显示原因、人和时间。工资数据、附件只由管理员 API 返回，不进员工目录、通知负载或公开归档。

## 上线、回滚与验证

- 不新增容器、端口、环境变量或 Python 依赖；API 镜像复制 `payroll.py`、`payroll_test.py`，继续使用已有 Flask、PyMySQL、Pillow、pypdf 和私有归档。CI 顺序在 `expenses_test.py` 后运行 `payroll_test.py`，再保留 `notifications_test.py` 回归。生产部署前先备份，再运行 `0014` 至 `0018` 并切换 API/前端；只上线开发分支前不要部署主线或生产。
- 应用回滚保留新表和私有对象。旧 API/前端镜像不识别 `#payroll` 和 `/api/payroll`，原客户收退款、支出、发票/库存继续可用；需要彻底移除结构时先确认没有仍需保留的工资数据并备份，然后按 `payroll_cashflow_read`、`payroll_cost_read`、`payroll_adjustments`、`payroll_items`、`payroll_records` 的顺序删除视图/表；`sequences` 中 `payroll-YYYYMM` 行可保留，不影响旧应用。不能删除仍被引用的 `payroll/` 私有对象，也不能把私有桶或本地 uploads 公开。归档提交成功但数据库最终提交失败时可能留下无数据库引用的私有对象，清理/对账未自动实现。
- `backend/payroll_test.py` 只在 `XT_ENV=ci` 的隔离 MySQL/临时归档运行；覆盖固定和工时计薪、Decimal 半入、全部组成、自定义周期、重叠/重复、独立单日奖金、编辑/作废/支付版本和并发、并发重叠新建、同一 requestId 并发重试、重复支付、已付锁定、负数冲销/同周期重录、PNG/PDF 真实内容校验/拒绝主动内容/超限/存储失败回滚、员工改名/停用快照、23 条跨月分页筛选/汇总与独立 SQL 和两视图对账、管理员/两员工/匿名权限、以及 `expenses`、`payments`、发票、商品、库存流水和账本不变。
- 2026-12-18 已在一次性 Docker MySQL 8.4 和本机 Edge 检查英文桌面及中文 390px：空态、加载、网络错误/重试、搜索/员工/周期/多状态/清空/翻页、实时工时预览、新建/编辑、支付二次确认和双击只发一个请求、图片凭证私有读取、已付锁定、冲销、预填重新录入、刷新持久化和窄屏弹窗滚动。同一批隔离验证还降回带现有数据的 `0013` 结构后升级，12 张旧表校验和保持不变、`0014` 至 `0018` 只执行一次；另一全新栈按 CI 顺序回归账号、支出、工资和通知测试均通过。真实 GCS、生产部署/回滚、真实资金和银行功能未测，不能把本机验收当作生产验收。

相关文档：[日常经营支出](expenses.md)、[第三阶段收付款](payments.md)、[权限](permissions.md)、[数据库](database.md)、[上线和回滚](operations.md)。

## 2026-12-18 工资管理复核

历史员工筛选合并在册账号和工资快照。编辑原草稿时保留原姓名和编号。新增、换人、冲销后重录只能选择启用中的员工，重录按当前目录显示姓名。清空状态多选即恢复全选。详情的总额和组成项使用同一数据库快照。

后续报表注意区分周期相交的列表筛选与按周期结束日归属的费用。不能把跨月工资在两个月的列表汇总相加。冲销冲减费用，不代表实际退回资金，支付现金流保留原支付记录。

## 操作日志

工资新建、编辑、作废、确认支付、冲销接入[管理员操作日志](audit-logs.md)，同事务写安全快照/差异（编号、员工快照、周期、应付/已付、状态、组成分项、付款日期/方式、参考号存在与凭证存在布尔、冲销调整额）；不含备注原文、付款参考号内容、凭证文件或 URL。新建幂等重放和未变化编辑不追加，审计失败工资与调整一起回滚，不改变原工资、费用或现金流视图。
