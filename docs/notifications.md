# 站内通知

站内通知保存到 MySQL 的 `notifications` 表。右上角铃铛和左侧 Notifications 页面使用同一套接口与权限，不依赖邮件、短信、系统推送或 WebSocket。

## 架构与文件

- `backend/notifications.py`：五类事件写入、待处理解除、本人收件箱查询、逾期/待跟进/低库存幂等检查和 `check` / `watch` 命令。
- `backend/xtapi.py`：在创建订单、改派、签署、验收和创建后续订单的原有事务中调用通知逻辑，并注册通知接口。
- `backend/billing.py`：每次库存变动及商品预警配置变更后重新判断低库存；确认收款或作废后解除逾期提醒。库存金额、成本、支付和作废逻辑不变。
- `frontend/public/dashboard/js/notifications.js`：Boron 铃铛菜单、通知页面、筛选、分页、相对时间、已读操作和低库存商品定位。
- `frontend/public/dashboard/js/inventory.js`：消耗品的新增/编辑表单增加可选预警数量，并支持 `#inventory/item/{商品ID}` 只显示指定商品。
- `backend/notifications_test.py`：仅 `XT_ENV=ci` 可运行的隔离集成测试。

通知的 `payload` 只包含显示所需的结构化字段：订单编号、客户姓名、预约日期时间、虫害类型、签署时间、报价/未收金额、到期日、后续计划摘要、商品名称、品牌、剩余数量、单位和预警数量。不得加入电话、地址、备注、银行账号、签名图片、PDF 内容、二维码令牌或完整客户档案。前端使用 `tr()` 和当前 `?lang=` 生成中英文，不把某一语言的标题固化进数据库。

## 五类通知

所有类型都只发给启用中且可登录的账号。服务类通知在读取时再次检查当前账号是否管理员或该订单当前技术员；收件人始终由登录会话确定，接口不接受 `user_id`。

| 类型 | 触发与接收人 | 跳转 | 待处理与解除 |
| --- | --- | --- | --- |
| `service.assigned` 新订单指派 | 新订单创建后，被指派技术员；管理员改派给不同技术人员后，新技术员。管理员给自己派单也会收到一条未读通知。 | `#visits/detail/{订单ID}` | 信息通知，无待处理状态；已读只记 `read_at`。技术员失去该订单后旧通知删除。 |
| `inspection.signed` 初检报告已签署 | 签名、签名图和 PDF 成功保存的事务中，发给当前负责技术员及所有启用中管理员；同一账号兼任两种身份只保留一条。 | `#visits/inspection/{订单ID}` | 信息通知。PDF/签名/对象上传失败不产生；重复提交不会新增。技术员失去订单后旧通知删除。 |
| `followup.required` 需要跟进 | 验收结果为 `followup` 或 `revisit` 时，发给所有启用中管理员和当前技术员；重复保存只更新现有待处理通知内容。 | `#visits/detail/{订单ID}` | 待处理。验收改为 `closed`（Completed）或建立后续订单后解除；原单再次进入需跟进会开启新轮次，后续订单的提醒使用新订单事件。 |
| `invoice.overdue` 发票逾期 | 定时检查在阿德莱德当地日期晚于 `payBy`、发票仍为 `open` 且未收金额大于零时，发给所有启用中管理员。 | `#invoices/detail/{订单ID}/{发票号}` | 待处理。管理员确认收款或作废发票的同一事务解除；定时检查也会清理已不满足条件的待处理副本。普通员工没有此类通知。 |
| `stock.low` 库存不足 | 消耗品预警数量非空且 `quantity <= low_stock_threshold` 时，发给所有启用中管理员。每次库存变动和预警配置修改都重新判断。 | `#inventory/item/{商品ID}` | 待处理。补货、作废回补后高于阈值、修改阈值后不再满足、关闭预警或归档商品时解除；再次跌破阈值开启新轮次。普通员工没有此类通知。 |

### 事件键与幂等

去重沿用 `UNIQUE(user_id, event_key)`。每个收件人各自一行，同一事件发给管理员和技术员时不是共享一条已读状态。

- 指派：`service.assigned:{serviceID}:{assignment_version}`。`services.assignment_version` 创建时为 1，只有在管理员真正把技术员改成另一个人时递增。改普通备注、改期或重复提交同一版本不会新增；A → B → A 会使用新的版本和通知 ID。`service.assigned` 的变更也在同一事务内删除原技术员与该订单相关的全部服务通知。
- 签署：`inspection.signed:{inspectionID}`。每次初检版本有独立 ID，同一版本只有一份签署。通知在签名数据、`approvals`、`documents`、`service_media` 和订单阶段写入之后才插入；任何数据库失败一起回滚，上传阶段失败不会进入通知事务。
- 跟进：`followup.required:{serviceID}:{followup_version}`。有任意未解除副本时视为同一轮次，只更新未解除副本的 payload，保留 `read_at`，并为后来新增的管理员或新指派技术员补上同一轮次副本。没有任何未解除副本时，下一次进入需跟进递增 `followup_version`。创建后续订单时在同一事务解除前单提醒。
- 逾期：`invoice.overdue:{invoiceID}`。每张发票每个管理员最多一行，不因重复检查新增。未收金额按数据库当前 `total_cents - paid_cents` 计算，已部分收款的发票显示实际剩余额；逾期天数在读取时按阿德莱德日期计算，不固化过期天数。
- 低库存：`stock.low:{productID}:{low_stock_version}`。第一次进入低库存或解除后再次进入时递增版本；低库存期间继续出库、修改其他商品资料不会新增。每次变动会刷新待处理通知中的剩余数量和预警阈值。

逾期、低库存、跟进首次接入时，定时检查可对“现在仍满足条件但还没有提醒”的事项做一次幂等初始化。不会为历史已完成订单补发指派或签署通知，也不会对已付款、已作废发票或已不低的库存补发。

## 已读、待处理与权限

- `read_at` 只表示收件人看过；`resolved_at` 表示业务提醒已经解除。标记已读不修改发票、库存、订单、验收或库存预警状态，也不设置 `resolved_at`。
- 解除会写 `resolved_at`，并把尚未设置的 `read_at` 设为同一 UTC 时间：已经解除的历史通知保留但不计入未读提醒。未读数量统计当前用户、当前可见、`read_at IS NULL AND resolved_at IS NULL` 的行。
- 铃铛摘要只返回当前可见且未解除的最近 5 条和未读总数。已解除历史只在 Notifications 页面展示。状态为 `pending`（待处理）、`resolved`（已解除）或 `info`（信息通知）；`read` 独立由 `read_at` 决定。
- 普通员工只能看到当前仍指派给自己的订单类通知；不能看到管理员专属的逾期和低库存通知。管理员也只查询自己的 `user_id` 行，不能通过通知接口读取另一管理员的副本。
- 技术员被改派时，其该订单的 `service.assigned`、`inspection.signed`、`followup.required` 行被删除，旧通知 ID 再标记已读返回 404。接口仍会在每次读取、搜索、计数、标记已读时通过 `EXISTS services` 复核当前负责关系；旧前端缓存不会获得服务端资料。
- 停用、改密或删除账号会按既有逻辑撤销会话并阻止登录。通知查询不使用前端提交的收件人，不返回银行账户、签名、PDF 或扫码令牌。

## 数据库变更

已有 `notifications` 表继续使用 `id`、`user_id`、`event_key`、`payload`、`created_at`、`read_at` 和 `UNIQUE(user_id,event_key)`。新增迁移均为单条可重试的 `ALTER TABLE`，未改任何已执行迁移或 `backend/schema.sql`：

| 迁移 | 变更 | 用途 |
| --- | --- | --- |
| `0007_notifications_inbox.sql` | `notifications.kind VARCHAR(40) NULL`、`subject_id VARCHAR(64) NULL`、`resolved_at DATETIME NULL`；索引 `idx_notifications_inbox(user_id,created_at,id)`、`idx_notifications_pending(user_id,resolved_at,read_at)`、`idx_notifications_subject(kind,subject_id,resolved_at)` | 类型、业务对象、解除时间及收件箱/分页/待处理查询。旧表若已有未知行，`kind` 保持 NULL 并保留不删，新接口忽略它们。 |
| `0008_service_notification_versions.sql` | `services.assignment_version INT UNSIGNED NOT NULL DEFAULT 0`、`followup_version INT UNSIGNED NOT NULL DEFAULT 0` | 区分改派回原人的新轮次和跟进的新轮次。 |
| `0009_product_low_stock.sql` | `products.low_stock_threshold INT UNSIGNED NULL`、`low_stock_version INT UNSIGNED NOT NULL DEFAULT 0` | 可空预警阈值（0 有效，NULL 关闭）和低库存轮次。 |

`low_stock_threshold` 只允许消耗品；后端拒绝设备/固定资产的非空阈值。`PRODUCTS` 查询返回 `lowStockThreshold` 给管理员界面，员工库存接口的字段仍未变，不暴露阈值或成本。

## 事务与定时检查

指派、改派、签署、验收、创建后续订单、开票出库、补货、作废回补、收款/作废和编辑预警数量都通过现有请求把通知写入放在原业务事务中，业务和通知一起提交或回滚。对象存储上传仍发生在数据库事务外，上传失败不会进入通知事务。

逾期与初始化补偿不依赖浏览器。`backend/notifications.py` 提供：

```text
python notifications.py check
python notifications.py watch --interval 300
```

- `check` 运行一轮：先检查逾期，再检查低库存，再检查待跟进；每个领域单独事务。使用 MySQL `GET_LOCK('xt-notifications', 0)` 获取会话级咨询锁，拿不到时打印 skipped 并正常退出。连接中断或进程重启时 MySQL 自动释放锁；唯一事件键保证重复或并发时不会多插通知。
- `watch` 是轻量循环，先休眠再检查，默认间隔 300 秒；可设 `XT_NOTIFICATIONS_INTERVAL`。单次异常打印类型和错误后继续下一轮，不依赖常驻内存状态。
- 开发/CI 的 `compose.dev.yml` 增加同 API 镜像的 `scheduler` 服务，运行 `watch`。CI 将间隔设为 3600 秒避免与确定性集成测试争抢；测试直接运行 `check` 并并发启动两个子进程验证锁与去重。`dev.ps1 up` 会一并启动它，首次检查在休眠后发生。
- 生产不在 API 进程里再起线程，也不新增容器或外部服务。仓库的 `server/xt-cron` 新增每 5 分钟由宿主机 cron 在现有 api 容器执行 `python notifications.py check` 的一行，日志追加到 `/var/log/xt-notifications.log`。该宿主机 cron 文件需要随发布单独审核安装，见 [运维](operations.md)。
- 业务操作会在响应成功后主动刷新铃铛摘要；进入后台时获取一次，之后复用原有每 60 秒的前端刷新和 `visibilitychange`，标签页隐藏时暂停。摘要请求失败只在铃铛内提示并重试，不阻塞 Dashboard；轮询不使用全屏 Bug Loading 遮罩。通知页面自身的筛选/翻页请求只更新结果区域。

逾期检查只创建、刷新或解除 `invoice.overdue` 通知。它不调用发票状态修改、库存流水、支付或文档逻辑，不自动作废、不回补库存、不退款，也不改已有收款记录。

## HTTP API

所有接口同源 JSON，使用现有 `__Host-xt` 会话；写入成功 204，未登录 401，参数错误 400。通知查询和标记只针对会话账号自己的收件箱。响应带 `Cache-Control: private, no-store`。

### `GET /api/notifications/summary`

返回 `{"unread": 数字, "recent": [通知...]}`。`recent` 最多 5 条当前可见且未解除的通知，按 `created_at DESC, id DESC` 排序；已读但未解除的信息通知仍会出现在最近摘要里，只是不计未读。铃铛据此显示数量角标、`99+` 和菜单。

### `GET /api/notifications`

查询参数：

- `page` 从 1 开始，`limit` 为 1 至 10，默认 10；超过或无权限/非法参数返回 400。请求页码超过末页时服务端夹到最后一页。
- `q`：最长 100 字符，忽略大小写搜索类型键及 payload 中的订单号、客户名、发票号、商品名/品牌、虫害、计划和到期日。
- `types`：逗号分隔的五种类型键，可多选；省略为全部。未知类型返回 400。
- `read`：`all`（默认）、`unread`、`read`。
- `state`：`all`（默认）、`pending`、`resolved`、`info`。`info` 指未解除的指派/签署信息通知；跟进即便属于服务事件仍按待处理分类。
- `from`、`to`：阿德莱德当地日期的闭区间，`YYYY-MM-DD`；非法或 from 晚于 to 返回 400。

返回 `items`、`page`、`limit`、`pages`、`total`、`unread`。每条通知包含 `id`、`type`、`payload`、`createdAt`、`readAt`、`resolvedAt`、`unread`、`state`；逾期通知另有按当前阿德莱德日期计算的 `overdueDays`。时间戳为 UTC ISO 8601（以 Z 结尾），前端按阿德莱德/中文或英文格式显示。

### `POST /api/notifications/{id}/read`

JSON 对象（通常 `{}`）。将当前会话自己的可见通知标记为已读，重复调用幂等。不属于自己、已失去业务访问权、已删除或不存在的 ID 返回 404，不泄露另一方是否存在。不会解除提醒。

### `POST /api/notifications/read-all`

JSON 对象 `{}`。将当前账号当前可见且未读/未解除的通知全部标记为已读；只更新自己的行，不影响其他用户，不修改任何业务表。铃铛和页面共用此能力；角标只由服务端返回的未读计数决定。

## 上线、回滚与排查

1. 先按 [运维](operations.md) 备份数据库；本次无新容器、端口、依赖或存储桶。用正常发布流程构建镜像并执行迁移，确认 `schema_migrations` 已登记 `0007`、`0008`、`0009`。随后发布匹配的 API 和前端；旧缓存页面刷新后才会使用新铃铛脚本。
2. 自动部署只重建镜像，不会改宿主机 cron。将仓库的 `server/xt-cron` 变更按现有 IAP/人工配置流程同步到 VM 的 cron 位置，核对每 5 分钟命令、路径、日志权限。不要直接在生产试写测试数据。先用只读方式或授权测试账号验证。
3. 在授权检查中运行 `cd /opt/xt/server && XT_VERSION="$(cat .current)" docker-compose -p server -f images.yml exec -T api python notifications.py check`，输出计数或锁占用跳过；确认没有修改发票状态或库存。开发环境可 `docker exec xtdev-api-1 python notifications.py check`；CI/本地隔离栈通过 `docker compose exec -T api python notifications.py check`。
4. 回滚应用时沿用现有 `deploy.sh rollback`，不删除新增列和通知行；旧版代码不读写这些列，数据库保持向后兼容。若回滚到不含 `notifications.py` 的旧镜像，先停用宿主机新增的 cron 行，否则日志会出现找不到模块；恢复新镜像后再启用。回滚期间不会产生新的指派/签署通知，逾期、低库存和待跟进的补偿由新版本恢复后的幂等检查补齐。
5. 排查无提醒时查看本文类型条件、确认 cron/开发 scheduler 在运行、手跑 `check` 是否 skipped。日志在开发 `docker compose logs scheduler`、生产 `/var/log/xt-notifications.log`；不记录 payload、密码或 Cookie。若迁移报错，遵守迁移器规则检查 DDL 和 `schema_migrations`，不要改已执行迁移文件。

## 测试

2026-12-17 在独立临时 MySQL、临时上传目录、随机开发凭据的本地 Docker 栈验证（未使用 `E:/_temp_for_codex/xtermitepest` 的持久开发库，未访问生产）：

- 空库迁移 `0001` 至 `0009` 成功，第二次运行不重复执行；另外在独立的 MySQL 8.4 中模拟只执行到 `0006` 的旧库并植入旧通知、订单和库存行，新迁移只应用 `0007` 至 `0009`，第二次跳过；旧行数量/内容、库存数量和成本保持，新列默认值与索引核对通过，升级库运行 `notifications.py check` 返回三个零计数。原有 `backend/dev.py` 回归通过，登录页 200、未登录后台 302。
- `backend/notifications_test.py` 通过：一个管理员及第二个隔离测试管理员/无权限管理员夹具、员工 A/B/C，覆盖指派/备注不改派/改派/派回/自派单通知一次/员工创建给他人/回滚，签署及归档失败/重复提交/同账号双重身份去重，跟进编辑/已读不解除/关闭/重开新轮次/后续订单解除并再提醒，部分付款逾期并发检查/重复检查/已读不解除/确认收款及作废解除/已付及已作废不产生/库存及支付不变，低库存 12→9→7/回补/再次跌破/阈值修改/0/关闭/归档，已读隔离与持久化，服务端分页/搜索/组合筛选，401/404/停用会话/管理员收件箱隔离。
- 使用本地 Headless Edge（Playwright core）在隔离栈验证真实界面：键盘开关铃铛、最多 5 条、点击已读并跳转、通知页服务端翻页、组合筛选与日期范围、已读刷新后保留、全部已读、中英文、390px 移动端不横向溢出、库存新增/编辑阈值字段、消耗品专属显示、低库存通知定位商品、空收件箱/空筛选状态；控制台无新增错误。

未在真实生产 VM、真实 GCS、实体手机或已安装的生产 cron 上验证；本轮只改仓库部署配置和文档，没有操作生产服务器。正式应用回滚、生产旧库升级和真实定时器跨日运行仍按上线清单核对。

## 从 acf86ab 至 319c623 的复查与后续修复

- 定时扫描先查候选，再锁定业务行。MySQL 默认可重复读会保留旧快照，等待锁期间已收款的发票可能被误报。仅检查任务逐事务使用 READ COMMITTED，锁定后再读最新状态。库存和跟进的未解除记录也使用锁定读。业务事务、金额及出入库规则不变。
- 生产 cron 显式选择 server 项目、images.yml 和 .current 指定的版本，同 deploy.sh 保持一致。手工检查会写通知，须在授权环境执行。不要使用旧版默认 Compose 文件。
- 列表可见时随铃铛每 60 秒刷新当前筛选页。阅读和处理状态用后台共用 Select2。重置时取消延迟搜索，切走时销毁日期控件。已读通知再次打开也先调用幂等 read 核对归属，失效时停止跳转。打开业务页面前刷新所需数据，避免刚派发的订单打不开。若用户中途切页，不强制跳回。
- 测试覆盖空库、带旧通知的 0006 升级到 0009、重复迁移、dev.py、notifications_test.py。新增两连接交错测试，在候选扫描后、行锁前通过独立会话收款，核对没有新逾期通知。超出可转换范围的日期返回 400。
- 本地 Edge 在英文 1420px 和中文 390px 下用模拟通知响应检查 99+、5 条摘要、10 条分页、筛选、重置、翻页刷新和失效通知。数据库测试使用独立 MySQL 8.4。生产定时器和真机仍待验证。

## 与管理操作日志的分工

通知是派生的提醒，不另写入[管理员操作日志](audit-logs.md)：生成、去重/解除、单条或全部已读以及 `notifications.py check` 补偿均不假装是人工业务操作。导致通知的原始重要写入（如开票/自动出库、收款、作废、指派、签署、客户/支出/工资修改）由业务本身记录真实操作者；管理员不能把通知已读当作业务已处理。以后若新增直接修改通知模板/规则等持久业务配置，应另行接入并审计，当前不存在此接口。

## 主机告警（v1.4.0 已安装）

生产已安装 root 所有的 backup.sh 和 monitor.py（750），/etc/cron.d/xt 为 644，保留原有任务。部署新镜像不会自动替换主机文件。排查时比较 .monitor.json 的 checked 与当前 UTC 时间，不要把脚本手动运行成功当作定时执行证据。

`server/xt-cron` 每 5 分钟以 root 运行 `server/monitor.py`，主机使用 Python 3、curl、docker-compose，无需云密钥或开放端口。通过 `images.yml` 和 `.current` 执行 `python notifications.py monitor`，仅从标准输入接收本机事件，不提供 HTTP 写入口。沿用 notifications 表、铃铛、通知列表、筛选和已读接口。仅活动管理员接收，员工查询时也受角色限制。没有邮件和短信。

| 事件 | 判定和恢复 |
| --- | --- |
| ops.server | 通过本机 443 验证现有 IP 证书和站点，login.html 应为 200，匿名 /api/directory 应为 401（经过数据库会话检查）。单项失败重试一次，两项都正常才解除。换域名时同步修改 ORIGIN 和 curl 连接映射。 |
| ops.disk | 根分区已用至少 85% 告警，低于 80% 解除。仅监控根分区，独立数据盘需另配。 |
| ops.backup | 每日检查是否满 14 天。备份失败留下 .backup-failed，成功上传后原子更新 .last 并清除失败标记。没有有效时间、未来时间或超过 15 天未成功也告警。仅证明上传命令成功，不保证可恢复。 |
| ops.recovered | 恢复时解决并标已读旧告警，另发一次未读恢复通知。超过 15 分钟未采样，恢复运行时标明监控中断，不据此判定网站故障。 |

同一故障使用稳定的事件编号，每名管理员只收一次，持续故障保留已读状态。主机目录下 .monitor.json 保存未恢复及待补发事件，.monitor-lock 防重入。API、数据库或 Docker 断开时保留记录，恢复后重放并按事件编号去重。不要覆盖这些运行文件。根盘已满、主机停机或 cron 停止期间不能保证记录与实时通知。公网 DNS、防火墙和外部访问需独立探测。

### 上线及回滚

1. 先备份现有主机脚本与 cron。部署包含 monitor 子命令的 API 和对应前端，确认 .current 和 images.yml 指向运行版本。发布镜像不会同步主机文件。
2. 核对 /opt/xt/server 的脚本、.last、.env、.current 和镜像配置，仅 root 可写。同步 monitor.py 与 backup.sh，保留原有运行数据。检查 curl、Python 3、磁盘挂载和 root 的 GCS 上传权限。
3. 手动执行 python3 /opt/xt/server/monitor.py，核对退出状态、.monitor.json 和后台通知。合并 xt-cron 的任务至现有 /etc/cron.d 配置，避免重复。观察两轮，检查系统 cron 日志。不要在生产填满磁盘或停库测试。
4. 回退旧镜像之前先停用监控任务，恢复原脚本和计划，保留待投递状态。离线测试运行 python3 server/monitor_test.py 和隔离库 notifications_test.py。
