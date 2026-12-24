# 账号管理、临时密码与首次改密

账号新建和重置默认由服务端生成随机临时密码，发送到账号邮箱。用户用临时密码登录后，必须先设置自己的新密码，才能使用后台。管理员界面不显示、API 不返回、数据库不保存明文临时密码，也不会把它写入日志或镜像。

## 界面与密码规则

- 新建账号沿用头像、姓名、邮箱，并增加 Boron Select2 角色下拉框。默认选中 Staff，也可选 Administrator。仅管理员可创建账号，接口只接受 staff 和 admin。管理员可删除其他管理员或员工，不能删除自己。删除会注销会话、释放邮箱并保留历史关联。编辑账号沿用原资料修改，不改角色或密码。
- 新建和重置默认不勾选“使用自定义密码 / Use a custom password”，也不显示、不提交密码输入框。页面明确说明临时密码会发送到账号邮箱，用户首次登录必须改密。
- 勾选自定义密码后才展开新密码和确认密码。两个输入框各带 Boron 眼睛按钮，可独立显示或隐藏；取消勾选立即清空、禁用并隐藏输入框，同时清除相关校验错误、重新遮住已经显示的值、不提交任何密码字段。关闭后重新打开恢复默认未勾选状态。
- 自定义密码长度 12 至 128 个字符，不能全部为空白；不自动 trim，前后空格属于密码本身。两次输入必须一致，不一致时在确认密码下方显示 `Passwords do not match.` / `两次输入的密码不一致。`。前端和后端执行同一规则，后端始终要求 `confirm`。
- 重置弹窗在操作前显示目标账号的姓名和邮箱。新建、编辑、重置、删除和本人改密仍使用原来的 Boron 模态框；保存、取消、关闭重开、Select2 和键盘操作均沿用 Dashboard 组件。
- 邮件服务未配置时显示“The email service is not configured. Ask an administrator to set up mail before using the default password.” / “邮件服务尚未配置，请管理员先完成邮件设置再使用默认密码。”；发送失败显示“The temporary password email could not be sent. Please try again.” / “临时密码邮件发送失败，请稍后重试。”。失败时保留已填写的姓名、邮箱、密码和模式，不关闭弹窗，提交按钮恢复可用。
- 操作成功使用后台统一 toast 提示。默认模式说明“临时密码已发送到邮箱”；自定义模式不发送邮件；仅管理员能创建账号和重置他人密码，普通员工只保留本人修改密码流程。

## 服务端与数据库

迁移 `0010_user_password_reset.sql` 给 `users` 增加 `must_change_password BOOLEAN NOT NULL DEFAULT FALSE`，只执行一次 `ALTER TABLE`。旧账号默认无需改密，未修改既有迁移和业务历史。

每次默认创建或默认重置调用 `secrets.token_urlsafe(24)` 生成新的 32 字符临时密码。只把 `scrypt:32768:8:1` 哈希写入 `users.password_hash`，同时将 `must_change_password` 设为真；发送成功后才提交事务。自定义密码直接保存 scrypt 哈希、标志为假，不发邮件。

默认创建先校验邮箱、角色和模式，生成密码和哈希并占员工编号，事务内插入账号并调用 SMTP，最后提交。若邮件未配置、发送失败或插入异常，账号、员工编号流水和会话等全部回滚。重置在事务内更换哈希、设置标志并删除目标旧会话，邮件成功才提交；失败时旧哈希、旧会话和标志保持原样。SMTP 是外部副作用：极少见的“SMTP 已接收但随后数据库提交失败”仍可能让收件人收到一个不可用密码；此时账号不会被半更新，管理员重新重置即可，临时密码不会因此变成有效凭据。

新增受保护接口和登录行为：

| 接口或状态 | 行为 |
| --- | --- |
| `POST /api/login` | 成功仍为 204。需要首次改密时响应头带 `X-Password-Change-Required: 1`，正常登录不带。密码错误、停用、账号不存在仍统一 401 通用失败。 |
| `GET /api/auth` | 有效会话返回 204；需要改密时也带同一响应头，供登录页刷新后恢复弹窗，Nginx 的登录拦截 / Dashboard 跳转保持原样。 |
| 待改密会话访问其他受保护的账号、客户、业务、设置、通知等 API | 403 JSON `{"error":"password_change_required"}`，不会创建业务数据或返回数据。该检查在服务端 `identity()` 完成，不依赖前端隐藏。公开预约空档、站点配置、登录/退出和随机令牌 PDF 等原本无需会话的路径保持其公开或持码范围。 |
| `POST /api/accounts/complete-reset` | 仅待改密的有效会话可调用；JSON 为 `password`、`confirm`，校验长度和一致性。成功后保存新哈希、清除标志并删除该账号全部旧会话，仅为当前浏览器创建新的 8 小时会话，返回 204。旧令牌再次使用为 401。正常账号调用返回 409，未登录 401。 |
| `POST /api/accounts/change` | 本人主动改密沿用原流程：必须提供正确 `current` 和有效新 `password`，成功后清除标志并撤销全部会话；待改密会话不能绕过首次改密直接调用。 |

仅在私人设备上勾选“保持登录”。使用期间自动续期，连续 365 天未使用后需重新登录。未勾选时会话有效期为 8 小时。退出登录或清除网站 Cookie 后需要重新登录。 仅保存邮箱用于预填，不保存密码。旧版预填不自动勾选。

On a private device, select Remember me to stay signed in. The session renews during use and expires after 365 days of inactivity. Otherwise it lasts eight hours. Signing out or clearing site cookies requires a new login.

登录页在收到需要改密的响应头后弹出原生 `<dialog>` 重设密码窗口；刷新登录页或直接访问 `/dashboard/` 时，服务端 403 会让客户端转到带 `change=required` 的登录页，登录页再用有效待改密会话恢复弹窗。窗口不能通过 Escape 关闭，只能完成改密或退出登录。校验失败在对应字段下方显示，成功后弹窗提示密码已更新，倒数 3 秒后按当前语言进入后台首页。原临时密码随即失效，使用新密码登录不再出现弹窗。直接访问后台只会短暂加载无业务数据的静态壳，所有数据请求仍被服务端拒绝。

管理员创建/重置请求：

```json
{"name":"Staff Name","email":"staff@example.com","avatar":"default","role":"staff","passwordMode":"default"}
```

```json
{"passwordMode":"custom","password":"a password with spaces","confirm":"a password with spaces"}
```

重置提交 `id` 和相同二选一的 `passwordMode`；`custom` 需 `password`、`confirm`，`default` 不带这两个字段且带了会被拒绝。旧开发脚本中的直接创建/重置调用已更新为显式 `custom` 和确认值；旧前端缓存若不带 `passwordMode` 会得到 400，部署后应刷新页面。普通登录、账号编辑、删除、启停、本人改密及通知接口的既有参数没有变。

## SMTP 邮件配置

邮件模块使用 Python 标准库 `smtplib`，无需新增服务或依赖。默认密码模式需要以下服务端环境变量；缺失、值无效或凭据不完整时返回 503 JSON `{"error":"mail_not_configured"}`，不会退回假 SMTP、固定密码或其他默认地址。发送失败返回 502 JSON `{"error":"mail_delivery_failed"}`。仅自定义密码模式在没有邮件配置时也能创建、重置。

| 变量 | 说明 |
| --- | --- |
| `XT_SMTP_HOST` | 必填，SMTP 主机名。 |
| `XT_SMTP_FROM` | 必填，发送邮箱地址，须为服务商允许的发信身份并已配置合适的 SPF/DKIM 等域名验证。 |
| `XT_PUBLIC_ORIGIN` | 必填，登录链接来源，与归档功能共用；生产须为 HTTPS 域，只有 localhost / 127.0.0.1 可用 HTTP。 |
| `XT_SMTP_PORT` | 可选，默认 587；465 通常配 `ssl`。只接受 1 至 65535。 |
| `XT_SMTP_SECURITY` | 可选，`starttls`（默认）或 `ssl`；`none` 仅允许本地测试收件服务（localhost、127.0.0.1 或 ::1），生产不要用明文 SMTP。 |
| `XT_SMTP_USERNAME`、`XT_SMTP_PASSWORD` | 可选；必须同时设置或同时为空。通常用服务商 SMTP 账号与应用专用密码，不要复用登录密码。 |
| `XT_SMTP_TIMEOUT` | 可选，SMTP 连接/操作超时秒数，默认 10，允许 1 至 60。 |

`compose.dev.yml`、`server/images.yml` 和旧 `server/docker-compose.yml` 已把上述可选值传入 api 容器；开发栈默认留空，使用默认密码前在未提交的本地 env 配置测试发件信息。生产变量属于宿主机 `/opt/xt/server/.env`，由人工通过现有 IAP 审核维护；仓库和开发 env 不写任何生产 SMTP 凭据。配置后应实际创建或重置一个测试账号，确认收到中英文邮件、链接指向正确域名，再交付用户。不要在日志或工单粘贴邮件正文、SMTP 密码和临时密码。

邮件同时含纯文本和 HTML，主题区分新建和重置，以英文分别标明 Account 和 Temporary password，附登录链接和改密要求。邮件只发往本次创建邮箱或目标账号当前数据库邮箱；模板对姓名和字段做 HTML 转义，不包含数据库哈希、内部路径或跟踪像素。哈希与邮件发送均不记录日志。

## 部署、回滚和测试

上线前按既有流程备份数据库，先执行 `python migrate.py` 应用 `0010`，再切换包含新前端、API 和登录页的镜像，最后配置宿主机 SMTP 环境变量并重启 api。CI 顺序为现有 `dev.py`、`accounts_test.py`、`notifications_test.py`。本次自动发布仍不会安装或更新宿主机 `.env`、`images.yml` 或 Nginx 配置。

回滚到不含本功能的旧 API 时，新增列是加法结构、旧代码可继续启动，但旧代码**不会执行首次改密限制**。因此若已经发出待改密账号，不能直接回退到旧 API：先用新版管理员将这些账号改为自定义密码或停用，确认没有仍启用且 `must_change_password=1` 的账号，或保留强制改密 API 只回退其他部分。旧前端可忽略额外字段；新前端配旧 API 不能完成强制改密，应用镜像与前端/配置要继续成对核对。上线与回滚都不应在生产用真实客户数据或停 API 做演练。

隔离测试命令（示例项目名 `server`，由 CI 注入随机 `DEV_PASSWORD`）：

```text
docker compose exec -T -e XT_ENV=ci -e DEV_PASSWORD api python accounts_test.py
```

`accounts_test.py` 在进程内启动仅监听回环地址的 SMTP 收件器，验证默认创建/重置的随机密码、邮件、scrypt 哈希和标志，验证缺失配置 503 与连接失败 502 都回滚、非法角色被拒绝、管理员创建与删除、禁止自删、前后端密码规则中的后端边界、待改密会话被所有受保护接口拒绝、完成改密后清除标志并撤销旧会话、旧自定义密码/会话在重置后失效、员工不能管理其他账号、旧本人改密流程和重复创建不产生第二账号。它不会连接外部邮箱，不打印密码或邮件正文。浏览器验收另行用隔离栈和本地临时 SMTP 收件器覆盖：Select2、默认/自定义切换、眼睛按钮、取消后清空和重新遮罩、中英文和 390px 可滚动布局、服务器错误保留表单、真实临时邮件首次登录、不能绕过弹窗、改密后使用新密码，以及管理员和员工界面边界。

2026-12-17 已在独立临时 MySQL（`0009` 升 `0010`）、上传目录和本地测试 SMTP 收件器的隔离栈完成上述后端与 Edge 桌面/390px 浏览器验收；未连接真实外部邮箱、未部署生产，生产 SMTP 凭据、真实邮件送达与 SPF/DKIM 需上线时用授权环境验证。

首次改密时，提交原临时密码会返回 400 temporary_password_reused。会话仍受限，须另设新密码。

## 邮件设置与模板

管理员从 Settings → Email settings 进入。GET /api/settings 为管理员返回 emailSettings，PUT /api/settings/email 使用现有 revision 更新 name、reply、recipient，保存在 settings.site JSON。首次使用服务器 XT_SMTP_* 作为默认值。管理员可选择 SMTP 服务器、端口、登录账号、应用密码和发件邮箱。configured 只表示配置可读取。员工、开票和官网接口不返回内部收件地址。修改收件地址不会替换官网联系方式。

POST /api/settings/email/test 仅管理员可调用，提交已保存的 revision，只发送到内部收件地址。成功表示 SMTP 已接受，不代表到达收件箱。测试邮件不包含密码。账号邮件只发给对应账号。HTML 使用 backend/template/email/template.html 和两张内嵌 PNG，保留纯文本。预约、发票和通知未启用自动邮件。

测试 Gmail 使用 smtp.gmail.com、587、starttls，用户名和发件人使用同一授权邮箱。应用专用密码只在 VM 的受限 .env 输入，不放进 Git、命令历史、日志或网页。更新后须重建 API 容器，重载依赖它的 web，核对测试邮件与回复地址。回退前保留原 .env。域名邮件另行安排。

### 管理员切换 SMTP

先在服务商处开通邮箱，授权 SMTP 密码登录和发件地址。仅支持 mailer.PROVIDERS 中的主机，587 强制 STARTTLS，465 使用 TLS。服务商如强制 OAuth，当前密码模式无法使用。保存前先验证 TLS 和认证，失败保留原设置。保存后所有进程下次发送直接读取新配置，无需重启。更换主机或账号须重填密码。保存后发送测试邮件确认发件别名和实际送达。此处不代办域名、DNS 或邮箱开通。

settings.site.emailSettings.transport 存放 Fernet 密文，包含连接参数与凭据。密钥从部署环境 MYSQL_PASSWORD 经 HKDF 独立派生。数据库备份不含环境密钥，需单独保管原环境配置。轮换数据库密码或异机恢复后如无法解密，管理员须重新填写整组凭据。回滚到旧镜像会改用服务器环境默认值，先核对旧凭据是否仍有效。禁止将原始设置对象、请求体或密文写入日志和接口响应。

## 操作日志

登录/退出、员工新建/编辑、启停、删除、本人改密和管理员重置、邮箱可见配置变更都接入[管理员操作日志](audit-logs.md)。密码事件只保存已变更/须改密/会话撤销等布尔标记与目标账号快照，不保存密码、哈希、临时密码、SMTP transport 密文或邮件正文；SMTP 密码变更为 `smtp_credentials_updated=true`，仅有末 4 位银行等安全字段可进入设置审计。默认密码邮件发送抛错时账号与草稿日志共同回滚；已投递的 SMTP 外部邮件无法撤回，不重发、不伪装日志成功。

## 管理员工号调整

已完成一次性调整，保留内部 ID 和历史快照，确认编号 XT000、XT001，下一号 XT002。脚本已移除，不再执行。编辑时系统允许已使用野猪头像的管理员保留该头像。非内置管理员改为其他头像后不能自行改回。新建账号仍不提供此选项。
