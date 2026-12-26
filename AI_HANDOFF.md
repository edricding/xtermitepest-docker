# X Termite 接手指南

生产版本 0116b8c 已部署，官网留言验证配置见 docs/api.md，SMTP 自助配置见 [账号与邮件](docs/accounts.md)，上线版本以 /version.txt 为准。请先阅读[发布记录](docs/development-progress.md)和[生产待办](docs/TODO.md)，不要重复初始化数据库。

给 DeepSeek、Codex 和下一位开发者。基线为 feature/customers 的 2420659。它是开发进度的参照点，不代表已上线版本。后续以实际 HEAD 和 [开发进度](docs/development-progress.md) 为准。

## 可直接复制给接手 AI

> 你接手 X Termite 除虫公司的中英文官网和业务后台。请在 feature/customers 读取 AGENTS.md、AI_HANDOFF.md 和 docs/development-progress.md。先报告当前目录、分支、短 SHA、未提交变更、与任务有关的前后端入口和验收标准。若拿不到代码或终端，明确说明，不能编造测试结果。只做我本次指定的任务，待办清单不代表授权。先沿一条现有业务流程读代码，再小步修改和测试。不要接触生产、推送 main、合并分支或使用真实客户数据。完成后记录改动和未验证项，更新文档，按本指南提交并核对远端，给下一个 AI 留出可复查的证据。
>
> 本次任务由我另行指定。尚未指定时，只做只读检查。

## 开始工作

Windows 本机仓库在 E:/Project/GIT/xtermitepest-docker。其他环境使用当前检出的仓库根目录。网页聊天若只能看到 GitHub 默认分支，需要明确切到 [开发分支](https://github.com/edricding/xtermitepest-docker/tree/feature/customers)。普通网页聊天无法直接操作本机 Docker。

~~~powershell
git status -sb
git branch --show-current
git log -1 --oneline
git rev-parse HEAD
git ls-remote origin refs/heads/feature/customers
~~~

记下起始 SHA，复查时用它做比较。若当前在 main、远端已变化或工作区有别人的改动，先搞清差异，不要重置、清空、强推或覆盖。先读相关函数和短日志，无需通读整个仓库、上传聊天历史或粘贴压缩库。文档和代码冲突时标出差异。业务决定以用户最新确认和[权限表](docs/permissions.md)为准，数据库以实际迁移为准。

## 一张订单怎样流转

1. 先建客户，姓名、电话、地址必填。预约默认用客户地址，可为本单修改。新单可首次指派，已有订单只有管理员能改派，签署后的预约锁定。后续服务另建订单关联前单，验收时不预定下一次日期。
2. 预约占用阿德莱德当地的半天，12 点起算下午。官网仅本月和下月。后台可以回看历史、向后 12 个月。其他人的占用只给员工看日期和时段。
3. 技术员填初检、事前照片、方案、报价、收费方式。库存行锁定售价，报价不减库存。客户签署后才可开票和验收。初检和发票保存原始快照及逐行明细，单价用整数澳分，行号从 1 开始。保留所有版本。
4. 开票即扣耗材，确认收款不再扣。已开发票不能编辑。超过 payBy 且仍 open 时显示逾期，管理员人工处理。禁止恢复旧的 24 小时自动作废方案。含耗材的作废单由管理员用下拉框明确选择是否回补。作废不自动退款，重新开票可能再次扣料。详见[开票和库存](docs/invoice-inventory.md)。
5. 验收保存结果和事后照片。最终专业报告尚缺模板。初检和发票已有单页 PDF，文件本地开发走目录，生产目标是私有 GCS，MySQL 存对象定位信息。二维码令牌持有人可读对应 PDF，作废发票撤销扫码访问。不要记录令牌或公开桶。见[服务归档](docs/service-archive.md)。

## 按任务找代码

| 任务 | 先看哪里 |
|---|---|
| 业务页面与弹窗 | frontend/public/dashboard/js/portal.js，按路由、函数名或接口字符串搜索。沿用 Boron、原有表单和中英文 tr()。不要改 vendor。 |
| 账号和订单 | backend/xtapi.py 的 identity、directory、services、save_service、check_write 和 check_file_access。再读 [API](docs/api.md)。 |
| 客户重复建档/留言关联 | `backend/customer_duplicates.py`、`xtapi.py` 的 `/api/customers/duplicate-check`、`save_customer`、`link_enquiry`；迁移 `0020` 至 `0024`、`frontend/public/dashboard/js/customer-duplicates.js` 与 portal 客户表单。规则、确认令牌、并发、审计和回滚见 [客户重复建档](docs/customer-duplicates.md)。 |
| 管理员操作日志 | `backend/audit.py`（白名单投影、事务记录、只读查询）、迁移 `0025_audit_logs.sql`、`frontend/public/dashboard/js/audit-logs.js`、portal 的 `audit-logs` 路由和仅管理员导航。各写函数在业务提交前调用 `audit.record`；事件覆盖、脱敏/外部副作用边界、未记录项和新业务接入步骤见 [操作日志](docs/audit-logs.md)。 |
| 签名和文件 | 同目录 inspection.js、documents.js 对应 backend/archive.py 和 xtapi.py 的 save_archive。 |
| 金额和库存 | dashboard/js/billing.js、inventory.js 对应 backend/billing.py 和 /api/ledger。后端核价、锁行、复核版本，不能信任前端金额。 |
| 官网和设置 | backend/site_config.py、frontend/public/assets/js 下 site.js、schedule.js、calendar.js。详见[设置](docs/settings.md)。 |
| 日常支出 | backend/expenses.py、xtapi.py 的 `/api/expenses` 路由、dashboard/js/expenses.js；独立迁移 0011/0012、私有凭证和只读财务视图见 [日常经营支出](docs/expenses.md)。仅管理员，不把库存/工资/退款自动记为支出。 |
| 工资管理 | backend/payroll.py、xtapi.py 的 `/api/payroll` 路由、dashboard/js/payroll.js；迁移 0014 至 0018、私有凭证、费用/现金两只读视图及已确认规则见 [管理员工资](docs/payroll.md)。仅管理员，独立账本，不改 expenses/payments/发票/库存；实际支付只登记，不调用银行。 |
| 财务概览和报表 | backend/reports.py、`/api/finance/summary` 与 `/api/finance/details`、dashboard/js/finance-reports.js、dashboard/css/portal.css；只读经营利润/现金流口径见 [财务报表](docs/financial-reports.md)，页面、Boron/ApexCharts 来源和 URL/API 映射见 [财务前端](docs/finance-frontend.md)。仅管理员，只使用后端整数澳分，不改财务算法或写账本。 |
| 表结构和发布 | backend/schema.sql、backend/migrations、backend/migrate.py、compose.dev.yml、.github/workflows/release.yml。见[数据库](docs/database.md)和[运维](docs/operations.md)。 |

客户列表、查重、建档和预约派单仅限管理员。员工只看本人负责的服务、发票及附件，可开实收为零的待付款发票。确认收款、作废、改派、管理库存、查看采购成本、管理系统设置仅管理员可操作。本人改密可用。对所有接口按当前会话做权限检查，包括用已知 ID 直接打开详情和文件。导航隐藏只管显示。公开接口只返回允许公开的字段。

## 本地验证

- Docker Desktop 使用 Linux 容器。在仓库根目录运行 pwsh -File dev.ps1 up，修改源码后重新构建。浏览器访问 http://localhost:8080/login.html 。测试身份及配置位置见运维文档。不要输出 dev.env 或上传到其他 AI。E:/_temp_for_codex/xtermitepest 是持久开发数据，不能清空。
- 按改动运行 node --check frontend/public/dashboard/js/portal.js 等检查。浏览器实测中英文、空数据、错误提示、刷新后持久化。使用管理员和两名员工验证本人、他人、未登录场景。区分真实接口与模拟响应。
- V1.0 前端冒烟在 `frontend/tests/v1-smoke.cjs`，凭据、隔离地址和 Playwright 模块路径只由环境变量提供，不含密码或真实数据依赖；六尺寸矩阵、员工 403 和手机侧栏可重复执行。范围、夹具缺失归档的显式例外和未验证项见 [V1.0 前端验收](docs/v1.0-frontend-acceptance.md)。
- 完整测试以 release.yml 的 test 作业为准。只在全新隔离 MySQL 和临时文件目录运行 CI 模式的 backend/dev.py，它会写入测试数据。不能指向日常开发库或生产库。PR 会触发测试，普通开发分支推送不等于 CI 已通过。不要为跑测试擅自发布。工资追加 `payroll_test.py`（CI 环境、管理员会话加真实 API/数据库）并用临时 `XT_ARCHIVE_DIR`，绝不接生产归档或日常数据库。
- 客户重复检测回归为 `customer_duplicates_test.py`（CI 模式，真实隔离 API/MySQL，含并发与清理）。改客户 API、标准化、确认令牌、留言关联或迁移 `0020` 至 `0024` 时同时运行；旧库回填还须按运维文档在独立临时库演练。
- 管理员操作日志回归为 `backend/audit_test.py`（CI 模式，真实隔离 API/MySQL）：权限、字段/嵌套白名单、事务回滚、无变化和重放抑制、删除账号后的历史快照、服务端筛选分页与 Adelaide DST。改任何重要写入口、`audit.py` 白名单或迁移 `0025` 时同时运行；新增写入必须同步审计和测试，禁止把 secrets、私有文件或完整银行账号写进日志。
- 新迁移查最大编号后递增。每个 SQL 文件仅一条可重试语句，不能改已执行文件。空库和升级库都要验证，迁移跑两次，检查旧数据无重复、失败事务无残留。应用回滚不会撤销表结构。

## 已实现的站内通知

站内通知已在开发分支实现，详见[站内通知](docs/notifications.md)。铃铛现为数据库驱动的五类通知，通知页面、已读/解除、幂等事件键、管理员/技术员收件范围和 `notifications.py check` 定时补偿均已接入；原 Dashboard 的 Follow-ups 列表保留不变。上线前仍需同步宿主机 cron 并在真实 VM 验收，不能把开发分支结果当作生产已启用。

其余工作见 [待办](docs/TODO.md)。涉及退款、部分收款、库存冲销、签名原件、云权限、生产数据迁移时，先列出影响和测试方案，交由用户确认。不要把未验证的云端行为写成已上线。

## 提交前自查，适用于 DeepSeek、Codex 和其他接手者

按本次改动选相关项。以下来自通知审查 319c623 → b8f7062，复现和修复见 [通知文档](docs/notifications.md)。每项写明实际结果，未运行的测试说明原因。

| 涉及的改动 | 提交前如何验证 |
|---|---|
| 定时任务、金额或库存 | 除了重复跑同一个任务，再用两个独立数据库连接交错操作。让任务先选出候选，再由另一会话完成收款、补货或建立后续单，随后让任务继续。检查锁后读取的是最新状态，无误报、重复流水或意外写入。参考 backend/notifications_test.py 的 paid_during_scan。 |
| 权限和详情链接 | 用甲乙两个账号。甲先打开并读过提醒，管理员改派给乙，甲不刷新直接点旧链接及访问附件。验证服务端拒绝、页面不展示旧缓存。乙收到新任务后立即点击，应能看到新单。 |
| 异步刷新与筛选 | 在第二页设筛选，另一会话新增或处理记录。等待轮询或切回标签，检查角标、列表、页码和筛选一致。模拟慢请求后快速重置、取消全部选项、切走再返回，旧响应不能覆盖新状态。 |
| 后台表单和弹窗 | 对照现有同类页面，复用 Boron、Select2 和日期控件。验证插件选择、重置、键盘操作、离页销毁和再次进入。检查中英文、桌面及 390px 窄屏，不能只检查 HTML 类名。 |
| 部署或计划任务 | 对照 server/deploy.sh 的实际工作目录、项目名、Compose 文件、版本变量和容器名。区分本机、CI、生产。列出需人工同步的宿主机文件及回滚动作。未获授权只做本地验证。 |

### 减少重复审查

- 开工只读当前进度、相关规则和代码入口。交接用提交范围和文件路径定位，避免复制完整源码、长日志或聊天记录。
- 交付附简短对照表，每行写需求、对应测试名或复现操作、实际结果、未覆盖风险。标明真实数据库、模拟接口和生产验证的区别。修复过的缺陷尽量保留自动化回归用例。
- 复查时先检查上述证据和改动范围。优先独立复验权限、资金、库存与数据迁移，再补测未覆盖项。若模型工具提供用量，分别记录开发和审查的输入、输出及缓存用量；无统计写未知，不按行数估算节省比例。

## 交给下一位复查

每项工作单独提交。更新 docs/development-progress.md、docs/TODO.md 及相关规则、API、权限、迁移和恢复说明。先 git diff --check，再逐个 git add 本次文件，git diff --cached --stat 和 git diff --cached --check。公开仓库不得提交密码、账号资料、真实票据、签名、二维码令牌、日志和本机导出物。确认仍在开发分支后推送 git push origin feature/customers。核对 git rev-parse HEAD 与 git ls-remote origin refs/heads/feature/customers 一致。无权限时保留本地提交并如实说明。

交付时用下列格式，方便 Codex 在新对话中直接复查。

~~~text
任务和已确认规则
分支、起始 SHA、结束 SHA、远端是否一致
修改的文件、API 和表，是否需要迁移
已运行的命令、实际结果、测试角色及是否用了模拟数据
未测试项、已知风险、回滚方法、待用户决定的问题
~~~

复查者先看 git diff --stat 起始SHA..结束SHA，再按权限、事务、重复提交、历史兼容、双语页面逐项复验。不要直接相信上一个 AI 的通过声明，也不要因交接而自动上线。

每次审核先逐项检查 [返工与发布清单](docs/review-checklist.md)，记录需求对应证据及未验证项。
