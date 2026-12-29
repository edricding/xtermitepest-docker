# 本地开发和上线

每次发布前更新根目录 RELEASE_TITLE，正式版可仅写版本号（如 v1.8.0，对应 docs/releases/v1.8.0.md），也可写版本号和阶段，例如 v1.4.0 Stable（可选 Alpha、Beta、Stable）。在 docs/releases/v1.4.0-stable.md 这样的对应文件中写明功能变化、使用方法和注意事项，文件名中的阶段用小写。发布流程将正文用作 Release notes，Alpha 和 Beta 标为预发布。新增功能升次版本，修复升修订号，重大升级升主版本。保留 deploy-<SHA> 标签和镜像命名。


公司、银行和官网模块以[设置与上线核对](settings.md)为准。浏览器设置仅用于旧版迁移盘点。

## 本地

Windows 重启后启动 Docker Desktop，选择 Linux 容器。项目根目录运行 `pwsh -File dev.ps1 up`，等待数据库健康检查、迁移和本地账号初始化。访问 http://localhost:8080/login.html ，使用 admin@example.invalid 和 dev.env 的 DEV_PASSWORD。使用 localhost，以便浏览器接受 Secure Cookie。初始密码只在首次创建时使用。

数据在 E:/_temp_for_codex/xtermitepest。mysql 保存本地 MySQL 数据，uploads 和 exports 预留给后续文件接口，dev.env 存放随机开发密码。不要清理整个目录。修改源码后重新运行 up。查看日志用 `pwsh -File dev.ps1 logs`，停止用 `pwsh -File dev.ps1 down`。不在本地使用线上密码或生产备份。

`compose.dev.yml` 的 `scheduler` 服务使用同一 API 镜像，默认每 300 秒运行 `python notifications.py watch --interval 300` 做站内通知的逾期、低库存和待跟进补偿，不新增依赖或端口。`dev.ps1 up` 会启动它；首次检查在间隔之后。手动立即检查可在项目根目录运行 `docker exec xtdev-api-1 python notifications.py check`，或通过 Compose 的同一 `--env-file` 执行 `exec -T api python notifications.py check`。输出只有计数或锁占用跳过；详见[站内通知](notifications.md)。

## 测试与发布

PR 运行 .github/workflows/release.yml 的 test。检查脚本、构建镜像、启动临时 MySQL、运行两次迁移，使用 backend/dev.py 测试账号和会话，再运行 backend/notifications_test.py 的五类通知/权限/幂等测试，检查登录页及匿名拦截。测试账号只写入临时数据库。main 通过后发布 deploy-加完整提交哈希的 images.tar.gz。公开仓库禁止上传任何用户文件、环境配置或密钥。严格限制 main 写权限。

悉尼 VM 上 /etc/cron.d/xt-release 每三分钟执行 /opt/xt/server/deploy.sh。核对 main、标签及 GitHub 提供的 SHA256，加载镜像，迁移后只重建 api 和 web。可能短暂中断。生产项目名 server，持久卷 server_data。生产配置使用 images.yml、xt.conf 和服务器上的 .env。宿主机脚本及配置更新需单独通过 IAP 审核安装。旧 docker-compose.yml 用于原版本回退与备份，不能直接用它启动新版本。

检查 GitHub Actions、Releases、官网 /version.txt 和 /login.html，确认 /api/directory 未登录返回 401。异常时在 VM 查看 /var/log/xt-deploy.log、.current、.previous、.paused 和 docker ps。若没有新版本，已有容器不会重启。

## 回滚与迁移

在 /opt/xt/server 运行 `sudo bash deploy.sh rollback` 回到上一版并暂停自动更新。新版本启动或健康检查失败时脚本也会暂停并尝试恢复。核实版本、修复原因并确认 main 已安全后，执行 `sudo mv .paused .paused-resolved` 再运行 `sudo bash deploy.sh`。保留当前、上一版和最初的本机构建镜像。检查磁盘用 docker system df，不要清理数据库卷。通知迁移只增列/索引，应用回滚保留通知与版本列；若回退到不含 `notifications.py` 的旧 API 镜像，应暂时停用宿主机新增的通知 cron 行，恢复后再启用。

backend/schema.sql 只初始化空库。新变更在 backend/migrations 新增按序编号、单条、可重试的 SQL。已执行文件禁止修改。migrate.py 以数据库锁防并发，记录 SHA256。迁移失败时检查部分执行的 DDL，先修复再重试。应用回滚不回滚数据库，采用先扩展后清理的兼容变更。高风险操作前独立备份。

server/xt-cron 每日检查距成功备份是否满 14 天，上传压缩 SQL 到私有桶 backups/。恢复演练须在独立临时 MySQL 8.4 环境中解压导入，核对表数、迁移记录、关键关联和抽样行数。不要覆盖生产。证书每天检查两次。

## 站内通知上线与定时检查

仓库 `server/xt-cron` 新增一行每 5 分钟在现有 `api` 容器执行 `python notifications.py check` 的生产配置，输出追加到 `/var/log/xt-notifications.log`。自动发布只更新镜像，不安装宿主机 cron；上线时按现有 IAP/人工配置流程单独核对并同步该文件，检查路径、时区、日志轮转和权限。API 镜像已包含通知模块，不需要修改 `server/images.yml`、开放新端口或增加生产容器。未获上线授权前不要部署，也不要直接操作生产服务器。

发布顺序为备份后运行新增迁移 `0007` 至 `0009`，再配套切换 API 和前端。迁移器在同一发布流程中记录 SHA256，重复执行跳过；不要改已执行迁移。上线后用授权管理员与员工检查铃铛、通知页、中英文和手机宽度，再用 `cd /opt/xt/server && XT_VERSION="$(cat .current)" docker-compose -p server -f images.yml exec -T api python notifications.py check` 核对可重复执行、无自动发票/库存变化。定时任务用 MySQL 咨询锁和唯一事件键处理重启、多个执行者与重复通知；它不依赖浏览器打开。详细验收、故障排查和回滚见[站内通知](notifications.md)。

订单归档见 [服务归档说明](service-archive.md)，包含 0002 迁移、存储配置和部署验收。

[发票与库存](invoice-inventory.md) 记录开票事务、权限、作废选择、迁移和归档。

## 0005 和 0006 上线

先备份并暂停写入，执行 python migrate.py 后同步切换 API 和前端。核对每个父记录的 JSON 数组长度与明细数，金额核对初检 quote_cents 和发票 total_cents 加 discount_cents。出现差异先检查原始快照与商品关联。回滚保留明细表，若旧版恢复写入，重新升级需手动重跑两条补缺 SQL，迁移器会跳过已登记的版本。不要在业务库运行 dev.py 的 CI 测试。

2026-12-17 的站内通知迁移为 `0007`、`0008`、`0009`；它们与 `0005/0006` 明细迁移独立，空库和升级库都需按空库/旧库迁移步骤核对。

## 错误页面和 Nginx 配置

仓库 `server/local.conf` 和 `server/xt.conf` 已加入 403/404/500 静态页面及 API 上游不可用时的 JSON 503 处理，API 自身 4xx/5xx、登录跳转、PDF 扫码路径保持透传。错误页面、预览链接、隔离 500 模拟、部署/回滚注意事项见[错误页面](error-pages.md)。生产 `xt.conf` 位于宿主机 `/opt/xt/server`，自动部署不会更新该文件；上线或回滚时需人工同步并重载 web。不要在正常开发服务或生产停 API 做故障演练。

## 账号邮件与首次改密

账号默认密码已改为服务端随机临时密码，通过 SMTP 发到账号邮箱；用户首次登录必须先设置新密码，服务端会拒绝待改密会话的其他受保护 API。使用此功能前须在宿主机未提交的 `.env` 配置真实 `XT_SMTP_HOST`、`XT_SMTP_FROM` 等变量，并同步更新后的 `server/images.yml` 到生产配置位置；仓库内的 compose 文件已传入这些可选变量，未配置时默认密码模式会明确报错而不会回退到固定密码。变量、权限、迁移 `0010`、回滚限制和隔离测试见[账号管理](accounts.md)。本次自动部署只更新镜像，不安装宿主机 SMTP 配置；未授权前不要部署或发送真实邮件。

## 日常经营支出

支出模块的迁移是 `0011_expense_management.sql`（旧 `expenses` 表加法列/索引/外键）和 `0012_expense_finance_view.sql`（只读 `expense_finance_read` 视图）；先备份并应用迁移，再切换 API/前端镜像。新 API 镜像 pin `pypdf==7.4.1` 并复制 `expenses.py`、`expenses_test.py`，不新增服务、环境变量、端口或公开 Nginx 路由。凭证写现有私有归档的 `expenses/YYYY/MM/{支出ID}/` 前缀，生产仍使用 GCS 私有桶，不能设置 `XT_ARCHIVE_DIR`；本地开发用 uploads 目录。上线和回滚要保留对象并核对当前 `expenses.attachment_key` 引用，不能把它挂到公开 web 根或整批删除；对象删除/孤立对象清理未自动实现。详见[日常经营支出](expenses.md)，CI 在账号测试后运行 `expenses_test.py`，再保留通知回归。

## 管理员工资上线

工资迁移为 `0014_payroll_records.sql`、`0015_payroll_items.sql`、`0016_payroll_adjustments.sql`、`0017_payroll_cost_view.sql`、`0018_payroll_cashflow_view.sql`；先备份并运行迁移、核对新表和两视图，再配套切换 API/前端镜像。它们是新增独立表和视图，不修改 `expenses`、`payments`、发票、库存或 `users`。API 镜像新增复制 `payroll.py`、`payroll_test.py`，继续使用现有 Flask/PyMySQL、Pillow、pypdf（pypdf==7.4.1）与私有归档，不新增服务、依赖、环境变量、端口或 Nginx 路由；Nginx 现有 `/api/` 客户端上限 64 MiB，Flask 付款请求上限 12 MiB、单文件上限 10 MiB。

工资凭证写既有私有归档的 `payroll/YYYY/MM/{工资ID}/` 前缀，年月取实际付款日期，生产使用 GCS 私有桶，不能设置 `XT_ARCHIVE_DIR`；本地开发用 uploads 目录。上线/回滚保留对象并核对 `payroll_records.voucher_key` 引用，不能挂到公开 web 根或整批删除；存储失败回滚已有测试，但对象删除、归档提交成功后数据库提交失败的孤立对象自动对账未实现。应用回滚保留新表；确需去结构先备份并按视图、调整、明细、主表顺序清理，`sequences` 的工资序列可保留，不能让旧应用读到公开工资数据。CI 在 `expenses_test.py` 后运行 `payroll_test.py`，再保留 `notifications_test.py` 和原账号/支出回归；详见[管理员工资](payroll.md)。

## 客户重复建档上线

迁移 `0020_customer_duplicate_columns.sql` 至 `0024_customer_duplicate_confirmations.sql` 只给 `customers` 加标准化可空列和普通索引，回填旧客户，并新增挑战表、确认审计表；不改既有客户 ID、原始电话/邮箱、订单/发票/报告外键，也不建立唯一索引。先备份并停止客户写入，执行 `python migrate.py` 核对原始行未变、标准化结果合理、两个索引非唯一，再配套切换 API 和新 web（`portal.js`、`customer-duplicates.js`、`portal.css` 的缓存版本同步更新）。旧前端不提交确认令牌，遇到重复只能在旧流程报错，因此 API 与前端应同时切换。回滚应用会保留新增只增列/表，旧代码忽略它们；如需回退结构须另行备份并确认保留审计，不在自动回滚中删表。隔离 CI 顺序在账号测试之后新增 `customer_duplicates_test.py`。完整规则、失败处理和验证见[客户重复建档](customer-duplicates.md)。

## V1.0 发布前检查

- 浏览器回归只用独立、可销毁的本地 Compose 项目和空的 XT_DATA。先运行两遍 migrate.py，再在 api 容器执行 `docker compose exec -T -e XT_ENV=ci -e XT_CI_KEEP_FILES=1 -e DEV_PASSWORD api python dev.py`（沿用该隔离栈的项目名与 Compose 文件参数）。必须把 XT_ARCHIVE_DIR 挂到独立目录。运行 dev.py、notifications_test.py、expenses_test.py 和 payroll_test.py 时均传入同样的两个 CI 环境变量，让浏览器与 API 读取同一批测试归档。默认测试仍自动清理临时文件。运行其余集成测试后，按 [验收记录](v1.0-frontend-acceptance.md) 运行浏览器检查。测试完成后移除隔离栈和专属测试数据。
- 发布前先暂停自动拉取，核对 .current、磁盘、宿主配置及现有数据库迁移校验值。14 天备份任务可能跳过执行，需要单独生成并验证发布前备份，恢复演练使用独立空库。同步审核后的 deploy.sh、images.yml、xt.conf 和通知定时任务。镜像发布不会替换 VM 上的脚本。
- migrate.py 非零退出会写 .paused，保持当前镜像和版本标记。MySQL DDL 可能部分提交。核对 schema_migrations、实际表结构与备份，排除故障后再按回滚章节恢复。不要直接删除标记反复重试，也不要将镜像回退视为数据库恢复。

## v1.6.0 发布前自动备份

主机需一次性安装新版 server/deploy.sh。手动用 bash /opt/xt/server/deploy.sh verify-backup 验证主机具备上传和读取权限，检查 Verified 行。已有 14 天定时任务保持独立，发布备份不更新 .last。每次切到新版本前检查旧镜像可用，持有备份锁，导出 xt，核对 gzip、users 和 services 建表语句及导出结束标记。上传到私有桶 backups/pre-release/YYYY/MM/DD/ 后下载，逐字节比较并再次测试 gzip，记录 SHA256。回读校验不替代定期恢复演练。

若备份失败，检查 .pre-release-failed、磁盘、MySQL 和 GCS 权限。迁移失败保持旧容器。启动或 HTTPS 健康检查失败时尝试恢复旧镜像并复查，失败日志含 CRITICAL。以上失败均暂停自动发布。排查并核对 .current 与实际容器，确认可恢复后才移除 .paused。自动回退只更换应用，禁止自动覆盖数据库。迁移必须兼容旧代码。本版无新迁移。运行 bash server/deploy_test.sh 验证六种模拟场景。
## 正式域名切换

2026-12-21 主机返回 XT_DOMAINS_READY。公网验收结果如下。

- Chrome、Edge、Firefox 和 Playwright WebKit 在 1440 与 390 像素宽度均能打开中英文官网和后台登录页。未用 Safari 真机。www 跳转根域并保留路径和查询参数。后台未登录访问受保护接口返回 401。
- 根域、www、db 和原 IP 均通过 TLS 1.3 证书链及主机名校验。此次域名证书到期日为 2027-03-21，独立 IP 证书为 2026-12-26（UTC）。续签后重新核对线上证书到期时间，尤其注意短期 IP 证书。
- 用一张切换前的二维码匿名访问原 IP，预览和下载均直接返回 200 application/pdf，分别为 inline 和 attachment，文件内容逐字节一致。无效令牌返回 404。未测试登录后的操作、实际留言提交或新开单据。

### 切换与回退

Cloud Shell 运行经审核的固定提交 server/install-domains.sh。仅用于已有 IP 证书、Docker Compose、IAP、主机定时续签和发布前校验备份的悉尼 VM。脚本核对 DNS，并在现有 reCAPTCHA 网站密钥的允许域名中追加根域名，保留已有项。若未开放留言需先核实密钥。

保留 IP 站点与证书，旧 /api/pdf/ 链接不跳转。另用 Certbot webroot 签发根域、www 和 db 的证书，沿用 /etc/cron.d/xt 中每日两次的续期与重载。官网 https://xtermitepest.com.au 提供公开接口与新 PDF，www 跳转根域。登录链接从官网转到 db 子域，https://db.xtermitepest.com.au/ 进入受保护后台。XT_PUBLIC_ORIGIN 使用官网域名，保持 reCAPTCHA 主机校验一致。

脚本通过 verify-backup 后锁定部署，保留 /opt/xt/server/.before-domains.* 下的原始 .env 与 xt.conf。仅重建当前镜像的 api/web。激活失败回退这两个配置并重建，证书和验证码域名增补不会删除。主机 xt.conf 含新增虚拟主机，勿直接用仓库 IP 基础模板覆盖。上线后验证两个入口、登录、留言、旧二维码和新单据。不要提交密钥、备份或扫码令牌。

## v1.7.4 初检链接

沿用官网 /api/pdf/ 代理和私有归档。迁移 0026、0027 增加邀请表及联系邮箱摘要。切回旧应用时保留新表，旧应用无法处理远程邀请。上线后核对官网 /sign.html、无效邀请请求、后台登录保护与版本提交号。不要用真实客户记录做签署测试。

## v1.9.2

沿用发布前备份与回读校验。0029 和 0030 只新增 report_writers 和 report_updates，应用回退保留新表。上线后检查未登录查询为 401、未授权投稿为 403。实际设备按 [日志接口](api.md#claude-code-report-change-log) 独立授权，切勿索取本机凭据。

### v1.11.0 回退注意事项

0032 和 0033 只新增表，保留历史原件。旧版本不识别订单锁定、取消和最终报告作废。上线后若已有此类写入，先暂停业务写入及远程签署，保留两表和新增归档，优先向前修复。切勿直接恢复旧数据库覆盖新订单或开放旧应用写入。

### v1.11.1 升级和回退

发布脚本先校验旧镜像，备份数据库至私有桶并回读比对，再运行 0034。该迁移只新增 site_visits，不改历史快照和 PDF。旧快照没有 quoteNo，继续使用合并单验收。升级后如已产生独立报价、勘测或施工记录，旧版不能识别新的验收条件和折扣。先暂停写入和远程签署，保留新表与归档，优先向前修复。禁止直接用旧备份覆盖新订单。

### v1.11.2

无需新迁移。沿用发布前导出、私有桶回读与逐字节校验。保留 v1.11.1 镜像和历史签署原件。若最终报告签发返回 400，先刷新并检查归档，仅在确认仍为草稿时重试。记录响应错误类别，不记录客户内容。

## v1.11.3 取消后重新预约

发布前执行 verify-backup，核对私有桶回读和归档摘要。自动部署再次校验备份，依次执行 0035、0036。前者保留 parent_id，改用 (parent_id, active_slot) 唯一索引，后者释放已取消子单的名额。比对原订单字段、签字、文档、发票及归档摘要。每个父单最多一个有效后续预约。

若需回退，暂停预约及相关写入并保留当前快照。旧应用无法正确识别已释放的名额。已有多次取消时保留新索引与全部关联，优先向前修复。仅在独立库恢复备份并核对新旧记录及文件引用，不直接恢复旧唯一索引、不删除历史子单，也不拿旧库覆盖新增业务。

## v2.0.0 精简验收

沿用 0036。验收信息写入 site_visits.snapshot.review，保留旧勘测、作废历史和原件。升级前执行 verify-backup，回读后比对服务、签署、文档、发票及勘测记录摘要和 PDF 校验值。新旧浏览器需刷新，旧勘测与单独开工接口返回 410。

回退时先暂停写入并备份当前数据。v1.11.3 不识别新验收字段，不能直接用旧版编辑 v2 订单。优先向前修复，在隔离库核实新记录兼容性后再恢复写入。不得用历史备份覆盖后续订单。
