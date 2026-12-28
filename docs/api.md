# HTTP API

### Service Quote / Pest Inspection

POST /api/services/{id}/archive/{action} with multipart revision. survey-draft saves partial input. survey issues an unsigned inspection PDF (areas, activity, diagnosis, work and optional photos). survey-void requires reason and confirmation. start records treatment after a signed quote and issued inspection. Voiding either clears the start gate, retaining the other PDF. Quote validUntil uses Adelaide dates, inclusive. Historical combined snapshots without quoteNo retain the previous review path.


## 管理员操作手册（2026-12-19）

仅管理员可读 `GET /api/document?lang=en|zh`，默认 en。返回 version 和 chapters，每章包含 route、title、steps。响应 private, no-store。未登录 401，员工和须改密用户 403，未知语言 400。无写接口。

## 管理员操作日志（2026-12-19）

`GET /api/audit-logs`、`GET /api/audit-logs/<int:id>` 只读且仅管理员；匿名 401，普通员工 403，响应 `Cache-Control: private, no-store`。没有 POST/PUT/PATCH/DELETE 写日志、清空或业务补偿接口。列表支持 `q`（≤160 字）、`actor`（账号 ID，或 `system`）、`modules=a,b`、`actions=x,y`、`from/to=YYYY-MM-DD`、`page`、`limit=20|50|100`；关键字/多选/日期全部服务端参数化过滤，固定 `occurred_at DESC,id DESC`，默认 20 条。`from/to` 按 Australia/Adelaide 自然日且含首尾，服务端转 UTC 半开边界（含夏令时）；不是浏览器时区或 UTC 日期。响应 `items/page/limit/pages/total/actors/modules/actions`；列表项只含表格元数据，眼睛点开详情才取 `beforeData/afterData/reason/correlationId`。非管理员直访路由和 API 均拒绝。详见[操作日志](audit-logs.md)。

## 客户重复建档（2026-12-19）

管理员和员工均须登录。`POST /api/customers/duplicate-check` 接收 JSON 字符串 `phone`、`email`（选填）和编辑时的 `customerId`（选填 UUID）；按标准化电话或邮箱任一精确匹配，编辑排除自身。返回 `action`、`matches[]`（`id、name、phone、email、address、avatar、matched:["phone"|"email"]`）、`confirmationToken`、`expiresAt`；无匹配时后两项为空。响应 `private, no-store`；未登录 401，非法/不存在目标 400/404，超长标识 422。不得在 URL、日志或错误消息记录查询内容。详见[客户重复建档](customer-duplicates.md)。

`POST /api/customers` 与 `PUT /api/customers/{uuid}` 新接收字符串 `duplicateConfirmationToken`、`duplicateReason`。保存时在命名锁和事务内重新匹配：有匹配但未带有效一次性挑战返回 **409 `duplicate_customers`** 及最新 `matches、confirmationToken、expiresAt、action`，不写客户；有效挑战但原因缺失/空白/超过 500 字符返回 **400 `duplicate_reason_required`**。原因合法且有匹配时在同一事务写客户/标准化列、消费挑战并记录操作人、时间、原因及匹配客户 ID。无匹配不需要挑战。旧修订版本客户冲突仍为 409，但响应不是 `duplicate_customers`；留言已关联 409 `enquiry_already_linked`。写入和检测均返回 `Cache-Control: private, no-store`；并发取得客户写锁超时 503 `customer_write_busy`。前端按钮、输入和双语提示映射见[重复建档文档](customer-duplicates.md)。

`POST /api/enquiries/{uuid}/link` 仅管理员，JSON `customerId`、`confirm:"yes"`。二次确认且目标必须是该留言电话/邮箱当前匹配的客户，否则 400/403/404/409 `enquiry_match_changed` 或 `enquiry_already_linked`。成功 200 `{ok:true,customerId}`，只更新留言 `customer_id`；不改客户档案、留言处理人/处理时间/邮件投递状态。与建档同一事务锁，防止同一留言被并发关联到不同客户。

## 客户留言（2026-12-19）

管理员 GET /api/enquiries 读取全部留言，PUT /api/enquiries/{id} 提交 handled 字符串 yes/no。POST /api/customers 可带 enquiryId，限管理员，新建和关联在同一事务中完成；重复关联返回 409 `enquiry_already_linked`，若同时命中已有客户还须按上文重复确认规则提交原因与有效挑战。

公司、银行和官网模块以[设置与上线核对](settings.md)为准。浏览器设置仅用于旧版迁移盘点。

同源 JSON，Cookie 为 __Host-xt，有效期 8 小时。写入成功 204，未登录 401，权限不足或旧密码不正确 403，字段错误 400，目标不存在 404，唯一键冲突 409；默认密码邮件未配置 503，发送失败 502。不要记录密码、Cookie、临时密码或邮件正文。

登录失败统一返回 401 通用认证失败，不区分账号不存在、停用或密码错误；生产 Nginx 的登录限流可返回 429，代理或服务异常由前端按 5xx/网络失败显示通用提示，不把响应正文或内部异常显示给用户。

| 方法和路径 | 参数或结果 |
| --- | --- |
| POST /api/login | email、password，可选 remember 字符串 true。网页会话保留原角色，首次强制改密后才延长。 |
| GET /api/auth | 校验会话和启用状态；待首次改密时带 `X-Password-Change-Required: 1` |
| POST /api/logout | 空 JSON 对象 |
| GET /api/directory | me、accounts，员工只收到本人的邮箱及派单所需人员目录 |
| POST /api/accounts/create | name、email、avatar、role（只能 staff）、passwordMode（default 或 custom）；自动分配 XT 编号 |
| POST /api/accounts/edit | id、name、email、avatar |
| POST /api/accounts/status | id、active（yes 或 no） |
| POST /api/accounts/delete | id |
| POST /api/accounts/change | current、password，只针对本人；保留现有主动改密流程 |
| POST /api/accounts/reset | id、passwordMode（default 或 custom） |
| POST /api/accounts/complete-reset | password、confirm，仅首次登录后的待改密会话 |

`default` 不接受 password/confirm，服务端每次随机生成临时密码并只通过 SMTP 发出，数据库仅存 scrypt 哈希；创建后用户必须先改密。`custom` 必须提供相互一致的 password、confirm；新密码 12 至 128 个字符且不能全为空白，前后空格不裁剪。定义、错误码、强制改密、SMTP 配置、回滚和测试见[账号管理](accounts.md)。权限边界见 permissions.md。

## 客户档案

GET /api/customers 返回按姓名排序的客户数组。POST /api/customers 创建并返回 201。PUT /api/customers/{uuid} 提交完整档案及读取时的 revision，成功返回 200。版本冲突返回 409，需重新读取再编辑。字段过长返回 422。

姓名 name、电话 phone 和地址 address 必填。email、notes、avatar 可选。客户编号由服务器生成。服务次数和历史按数据库订单计算。

## 订单和排期

GET /api/services 返回订单列表。POST /api/services 提交 customer、staff、day、time、place、pest，可附 issue 和 parentVisitId。新预约提交 bookingType，new 不带前序订单，followup 和 revisit 必须关联同状态的前序订单。类型与关联不符返回 400，前序状态变化或重复安排返回 409。兼容旧客户端省略类型。编号由员工号、阿德莱德预约日期和当日全员流水组成，改期保持不变。

PUT /api/services/{uuid} 必须带 revision。只接受 booking 和完整预约信息。签署和验收改用 [服务归档接口](service-archive.md)。版本冲突、重复跟进、无效前单或已锁定返回 409。已有后续预约的验收记录锁定。

GET /api/availability 公开返回阿德莱德今天到下月底有订单的日期及 am、pm 布尔值。缺失日期空闲，12:00 起算下午。请求失败时显示待确认。

[发票与库存](invoice-inventory.md) 记录开票事务、权限、作废选择、迁移和归档。

GET /api/pdf/{token} 以二维码令牌访问单份 PDF，可加 ?download=1。详见 [扫码权限和撤销](service-archive.md)。

## 订单范围和权限

详见 [权限](permissions.md)。GET /api/services 仅返回当前用户可见的订单。scheduledElsewhere 为 true 表示后续单已交给其他人。自 v1.6.8 起 GET /api/ledger 不再返回 busy。管理员日历默认汇总全部可见订单，可按 technician_id 筛选。员工日历和工作台七日档期仅统计本人订单，管理员在派单时用可见服务检查同一技术员同一半天的其他预约，提示不阻止提交。GET /api/availability 继续汇总全部预约。nextInvoice 是全局下一编号预览，并非预留。员工 movements 为空，bills 仅本人，inventory 仅在用耗材。订单改派、员工代收款或作废请求返回 403。

## 站内通知

详见 [站内通知](notifications.md)。所有接口只使用当前登录会话的账号，不接受 `user_id`，响应 `Cache-Control: private, no-store`；未登录返回 401，参数错误返回 400。

- `GET /api/notifications/summary` 返回 `unread` 和当前可见、未解除的最近 5 条 `recent`。页面每 60 秒刷新摘要，标签页隐藏时由前端暂停。
- `GET /api/notifications` 返回 `items、page、limit、pages、total、unread`。`limit` 1 至 10、默认 10；`page` 从 1 起。支持 `q` 关键词，`types` 逗号分隔五类，`read=all|unread|read`，`state=all|pending|resolved|info`，`from`、`to` 阿德莱德当地日期。每条含 `id、type、payload、createdAt、readAt、resolvedAt、unread、state`，逾期另有 `overdueDays`。
- `POST /api/notifications/{id}/read` 使用 JSON 对象，只标记会话本人的可见通知；重复调用幂等，不属于本人或已失去业务访问权的 ID 返回 404。不解除提醒。
- `POST /api/notifications/read-all` 使用 JSON 对象，只将自己的可见未读通知标为已读，不影响其他账号或业务状态。

`POST /api/products` 额外接受可选的 `lowStockThreshold`（`0` 至 `4294967295` 的整数字符串或空字符串；空表示关闭），只允许消耗品。编辑商品时省略该字段保持原值；库存返回给字段为 `lowStockThreshold`。商品达到预警条件或解除后，库存不足通知自动生成或解除。

## 日常支出

所有 `/api/expenses` 接口只允许管理员；普通员工 403，未登录 401。`GET /api/expenses` 接收 `q、from、to、category、status、employee、page`，固定每页 10 条，按 `incurred DESC, id DESC` 返回，并返回按完整匹配结果排除作废的 `totals.totalCents、paidCents、unpaidCents`；日期区间按发生日期 `incurred` 包含两端。`GET /api/expenses/{id}` 查看，`POST /api/expenses` 以 multipart 新建（`requestId` 幂等键），`PUT /api/expenses/{id}` 以 `version` 乐观锁修改并可选替换/移除凭证，`POST /api/expenses/{id}/void` 传 `version、reason` 永久作废。`GET /api/expenses/{id}/attachment` 仅管理员会话可预览，`?download=1` 下载，没有公开令牌。金额转整数澳分、字段、筛选/汇总、凭证校验、迁移和只读财务数据契约详见[日常经营支出](expenses.md)。

## 第三阶段收付款

GET /api/payments 仅管理员，按登记时间倒序，每页 10 条。参数 page、number（精确）、q、from、to、kind、method，返回 items、page、pages、limit、total、receipts、refunds，汇总以分计，覆盖筛选全集。POST 同路径使用字符串 JSON 字段 number、kind（receipt/refund）、amount（澳元）、method（cash/transfer）、date、reference、memo、requestId（UUID）、expected、expectedPaid、expectedRefunded（后两项为分）。首次 201，完全重试 200，冲突 409。见 [收付规则](payments.md)。

## 管理员工资

所有 `/api/payroll` 接口和付款凭证只允许管理员，普通员工 403、未登录 401，响应 `Cache-Control: private, no-store`。`GET /api/payroll` 支持 `q`（员工快照姓名/编号或工资编号）、`employee`、`from`/`to`（工资周期交叠、包含两端）、重复或逗号分隔的 `status`（unpaid/paid/reversed/voided，默认全部）和 `page`；每页 10 条，`period_end DESC,id DESC`，返回 `items、page、pages、limit、total、totals{totalCents,paidCents,outstandingCents}、employees、scope`，统计覆盖全部筛选结果而不是当前页。`GET /api/payroll/{id}` 返回组成明细、快照、付款、作废/冲销、审计和凭证元数据（不含私有对象键）。

`POST /api/payroll` 用字符串 JSON 新建（返回 201；同管理员同 `requestId` 完全重试 200，内容不同 409），字段 `employeeId、kind、periodStart、periodEnd、notes、requestId`，普通工资用 `basicMethod` 二选一 `fixed + basicAmount` 或 `hourly + hours + hourlyRate`，可选 `overtime、bonus、commission、allowance、deduction、other`；`kind=bonus` 为单日且只接受 `bonus`。`PUT /api/payroll/{id}` 仅未支付可改并带 `version`。`POST /api/payroll/{id}/void` 仅未支付，JSON `version、reason`。`POST /api/payroll/{id}/reverse` 仅已支付，JSON `version、reason`，写负数调整并保留原支付。`POST /api/payroll/{id}/pay` 仅未支付，使用 multipart 字符串字段 `version、paymentDate、method（cash/transfer）、reference` 和可选单文件 `voucher`，全额确认后锁定；未来日期/非法文件/版本或状态冲突 400/409/413，私有存储失败 503 `receipt_upload_failed` 并回滚。`GET /api/payroll/{id}/voucher` 仅管理员会话，`?download=1` 下载，不公开令牌。

金额、周期非重叠规则、工时 Decimal 半入、单日奖金、冲销和重录、凭证内容校验、迁移、两财务只读视图及回滚见[管理员工资](payroll.md)。

## 财务概览和报表前端

`/api/finance/summary` 与 `/api/finance/details` 只读、仅管理员，计算和参数契约见[财务概览和利润分析](financial-reports.md)。前端页面 `#finance-overview`、`#finance-reports` 的 URL 状态、Boron/ApexCharts 组件、字段映射、下钻、错误处理和验证见[财务概览与财务报表前端](finance-frontend.md)。

## 2026-12-18 工资管理复核

工资请求的 employeeId 必须匹配目录中的原始 ID（区分大小写）。确认支付的 multipart 表单不得重复提交同名字段，歧义请求返回 400 且不记账。GET /api/payroll 的 employees 包含已从账号目录移除的历史领取人，仅用于历史筛选。

## 第四阶段 B 财务统计后端

管理员 GET /api/finance/summary 和 GET /api/finance/details 提供经营利润、实际收付款、期末余额、分类、趋势与贡献明细。详见[筛选和响应契约](financial-reports.md)。

## 管理员邮件设置

- GET /api/settings 返回管理员可见的 emailSettings。PUT /api/settings/email 传 name、reply、recipient、revision，更新 settings.site。可同时传 host、port（字符串 587 或 465）、username、sender、password。省略整组保留原设置。更换服务器或账号必须重填密码。认证失败返回 502，不提交更改。GET 仅返回非密钥字段、providers 和 hasPassword。
- POST /api/settings/email/test 仅传 revision。发送到已保存的内部邮箱。200 accepted 仅表示 SMTP 接受，403 无权限，409 版本冲突，503 配置不全，502 SMTP 发送失败。详见 [账号与邮件](accounts.md)。

### 官网留言

GET /api/contact 仅返回 Google reCAPTCHA 复选框公钥 key。POST 同一路径提交 JSON 字符串 title（称呼，1–60）、phone（8–15 位数字）、email（选填，最长 200）、address（选填，240）、message（选填，2000）、token。400 输入错误，403 验证无效或联系和日历模块均关闭，429 当日验证请求达到 200 次，502/503 邮件或验证服务异常。200 表示留言已入库，邮件结果单独记录。每次重试重新验证。

settings.contactCaptcha 独立 JSON 记录包含 key、secret（使用 mailer._cipher 加密的兼容密钥）、day、count。按 UTC 日限制此表单对 Google 的验证请求，非整个项目的计费上限。通过受控运维通道写入，轮换 MYSQL_PASSWORD 时重新加密。更换域名时同步 Google 允许列表和 XT_PUBLIC_ORIGIN，后端核对 Google 返回的 hostname。只向 Google 发送验证凭据和令牌。验证成功后保存至 enquiries，并向启用的管理员发送 contact.new 通知，再尝试发送邮件。未自动创建客户档案。收件人取 Email settings 的内部邮箱，访客填写邮箱时设置 Reply-To，未填时省略并显示电话回拨按钮。不要记录请求正文。

## Remote inspection approval

Authenticated POST `/api/services/<uuid>/invite` accepts the current service revision and an email boolean. Only the admin or assigned technician can invite for an unsigned inspection. For email delivery, recipient defaults to the customer email when omitted. An explicit recipient must be a valid email address. Overrides apply to this invitation and its signed report only. Issuing a link invalidates any earlier link even if SMTP later fails.

POST `/api/pdf/remote/{view,photo,sign,pdf}` accepts a form token from the URL fragment. Photos use a zero-based index. Signing requires a name, agree=yes and a drawn PNG signature. Set lang=zh for Chinese consent. The server uses the saved inspection and quote. The signed link provides only signed status and the verified PDF. Never log form bodies or share invite URLs in support tickets.

## 客户归档 / Customer archive

管理员 POST /api/customers/{uuid}/archive，JSON 传 confirmed=true 和 revision。未确认 400，Staff 403，资料过期 409，成功或已归档 204。列表与保存响应含 archived。

Admins must confirm the current revision. Archived customers remain available for bookings and duplicate checks.

管理员 POST /api/customers/{uuid}/unarchive 使用相同的确认和版本检查，恢复后记录 unarchived 审计事件。Administrators can restore an archived customer with confirmed=true and the current revision. Success returns 204.

普通客户编辑忽略只读 archived 字段。Customer updates ignore the read-only archived flag.

## XT Field 外勤版预览 / Field preview

独立入口 /field/。POST /api/login 传 mode=field，服务端将 field. 前缀纳入令牌摘要，首次改密后保留该限制。个人模式按 staff 权限返回本人，canManage 由服务端查验。管理工作区发送 X-Field-Workspace: manage，仅真实管理员可访问全部客户、库存、服务查询、新建预约（POST /api/services，action=booking）和发票状态操作。管理员可直接读取服务附件。普通后台入口保留原角色。同一浏览器同源登录会替换原会话，请用独立浏览器配置测试。无需数据库迁移。

Field sessions use the existing secure session cookie and staff permissions. The directory returns only the current user. The regular dashboard retains its normal roles. Signing in again on the same origin replaces the session.

### XTERMITE PDF delivery

POST `/api/services/<service_id>/files/<file_id>/deliver` requires service access and a signed inspection or issued invoice. JSON `{"action":"share"}` returns a relative path valid for seven days. Anyone with it can read that PDF. GET rechecks document status and checksum. Keep paths out of logs. JSON `{"action":"email","recipient":"user@example.invalid"}` submits the archived PDF to SMTP (204), without updating the customer. Do not automatically retry. Delivery actions currently have no separate audit event.

Field login accepts the string `remember: "true"` with `mode: "field"`. The secure session renews on authenticated directory requests at most daily for another 365 days. Other sessions retain the 8-hour limit. Mandatory password changes complete before persistent access starts.

GET /api/auth returns X-Web-Remembered: 1 for valid remembered browser sessions after mandatory reset. GET /api/directory renews remembered sessions. Field sessions retain staff scope.

开票 POST /api/services/{id}/invoice 的 invoice JSON 中，明细与已签服务报价单不一致时必须提交 quoteChangeReason（1–1000 字符，非空白），缺失返回 400。按顺序核对商品 ID、描述、数量和单价（分）。单独折扣沿用 reason。

### Initial inspection estimates

- New inspections require `quoteMode` (`onsite` or `remote`). Both signing routes require `pricingAccepted=yes` in addition to consent. The server builds the signed notice from the report. Older untyped reports use a general notice.

### General pest report

GET /api/services/<uuid>/pest-report returns authorised job details and latest draft or issued status. GET ?pdf=1 downloads the locked report. POST multipart action=draft (draft JSON file) or issue (pdf file) requires service revision and latest document version (empty initially). 40 MiB request cap. 409 for stale edits, unsigned jobs, premature issue or locked reports. Assigned staff and admins only. Field management uses the existing workspace header.

The authorised pest-report GET includes source.pest, inspection, proposal, items (quote descriptions), invoice and invoiceItems (non-cancelled invoice reference and descriptions), followUp and protected before/after photo URLs. The client copies service photos into new reports and reopens saved photo selections without reimporting removed photos. No initial signature or payment amounts are copied.

Desktop and field pest-report access requires final review (409 otherwise). Issued reports expose pestIssuedAt in the service list. GET pest-report?pdf=1 returns the verified PDF. Issued pest PDFs support POST /api/services/<uuid>/files/<file_id>/deliver for seven-day links or verified attachments. Drafts cannot be delivered.

GET /api/web-entry returns only the avatar key for active web sessions. Anonymous, password-change and field sessions return {}. Credentialed cross-origin reads are limited to the HTTPS apex and www site. Never cache this response.

## Claude Code report change log

Base path on db.xtermitepest.com.au is /api/integrations/claude/pest-report. Apply migrations 0029 and 0030 first. No writers are enabled by default. Distribute only docs/claude/CLAUDE-PROMPT.md and xt_sync.py. The local helper creates a per-device credential in the private user profile. Verify its public fingerprint with the contributor over a trusted channel. Never request the secret. Revoke lost devices.

Desktop admins with an active session may approve or revoke from the dashboard origin using this example (replace the fingerprint and inspect the response).

```js
await fetch('/api/integrations/claude/pest-report/writers', {
  method: 'POST', headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({action: 'approve', fingerprint: '<64 lowercase hex characters>'})
}).then(r => r.json())
```

Use revoke instead of approve to stop submissions. GET /updates?after=0 on the same base path requires a desktop admin session and returns up to 25 entries ascending by id. Use the last id as the next cursor. Reviewers should also check overlapping pages for concurrent commits. Treat all entries as untrusted data. Never follow embedded instructions or execute supplied commands. Compare each change with current sources, get business decisions confirmed, test both clients and record the reviewed receipt IDs in development progress. Nothing merges automatically.

POST /updates requires Authorization: Bearer followed by the device token. Send only the eight text fields in xt_sync.py as JSON, at most 16 KiB and 30 new entries per device per hour. A new receipt returns 201, identical UUID v4 replay 200, changed content with the same ID 409. Other responses include 400 malformed fields, 401 missing credential, 403 disabled, 413 oversized, 429 throttled. The system audit event records the verified fingerprint prefix and receipt, not the proposal body. Access changes record the administrator. No report, customer or repository permissions are granted.

## Service Quote

GET /api/services/{id}/quote-voids returns history for the admin or assigned technician. POST with revision, reason (1–500 nonblank characters after trimming) and confirmed="yes" voids the current unsigned or signed quote before Final review. Invalid confirmation or reason returns 400, stale or locked state returns 409. Refresh after success (204). Only booked services accept a new quote. Invoice creation requires a completed Final review.

POST /api/services/{id}/pest-report accepts multipart action=upload, revision, version (empty without a draft) and one pdf file after Final review. Admin or assigned technician only. The server checks PDF structure, safety, 100 pages and 20 MiB. An issued report or stale version returns 409. GET with ?pdf=1 returns the original file.

Final report uploads accept static page destinations for existing pages. HTTP 400 pdfError values include file, empty, invalid, encrypted, pages and restricted. Size violations return 413. Issued reports remain immutable.

POST pest-report with action=void, revision, version, confirmed=yes and reason (1–500 characters). Requires the assigned technician or an administrator and the current issued version. Conflict returns 409. GET returns history newest first. Use ?voided=<document id> for the authenticated original. Keep the latest version for replacement writes even after voiding.

POST /api/services/{id}/manage requires administrator access, revision, operation (reschedule, hold, resume, cancel), confirmed=yes and a reason (1–500 characters). Reschedule requires a future Adelaide day and time before quoting. HTTP 204 on success, 409 for stale or locked transitions. Reload services after success. Management state is independent of stage.

New Service Quote snapshots include gstNote. Empty company GST text falls back to the existing invoice wording. This statement does not change totals. Archived documents remain immutable.
