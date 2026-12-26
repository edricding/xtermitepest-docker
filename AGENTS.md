# X Termite 开发入口

每次功能、权限、操作步骤或状态规则变更，同一提交同步更新 backend/handbook.json 的中文和英文、入口和排错提示。核对 /api/document 管理员权限及章节链接，手册版本由发布流程取 RELEASE_TITLE，不单独手填。

每次发布前更新根目录 RELEASE_TITLE，标题只写版本号和阶段，例如 v1.4.0 Stable（可选 Alpha、Beta、Stable）。在 docs/releases/v1.4.0-stable.md 这样的对应文件中写明功能变化、使用方法和注意事项，文件名中的阶段用小写。发布流程将正文用作 Release notes，Alpha 和 Beta 标为预发布。新增功能升次版本，修复升修订号，重大升级升主版本。保留 deploy-<SHA> 标签和镜像命名。


首次接手或更换 AI 时先读 [AI_HANDOFF.md](AI_HANDOFF.md)，记录起始提交和验证结果。提交前按该指南的“提交前自查”逐项核对相关风险，交付时附精简的验收证据。

先运行 `git status -sb`，阅读 docs/development-progress.md。按任务查阅相关文件，避免整仓扫描、整页浏览器快照和完整日志。保留正在进行的工作，用户追加要求时继续跟踪未完成项。

- 业务规则见 docs/business-rules.md，数据字典见 docs/database.md，具体字段以 backend/schema.sql 和 backend/migrations 为准。
- 客户建档/编辑先按标准化电话或邮箱检测重复；确认必须由服务端重新匹配并绑定操作人、原始输入和本次匹配结果，允许填写原因后继续，不得改成姓名/地址匹配或唯一索引。留言关联限管理员且不覆盖客户、不改变处理状态。详见[客户重复建档](docs/customer-duplicates.md)。
- 任何新增或修改重要业务写入时，必须同步评估并接入管理员[操作日志](docs/audit-logs.md)：在同一个数据库连接/事务中、业务写入后且提交前调用 `audit.record(cur, actor_id, ...)`，使用真实服务端操作者（仅真正自动业务用 `None`/System），字段只加到 `backend/audit.py` 的正向白名单。禁止记录密码/哈希/临时密码、SMTP 应用密码/加密凭据、API/reCAPTCHA 密钥或令牌、session/cookie/token、私有文件链接、签名图片/base64、PDF/原始请求 body；银行只存末 4 位，SMTP 密码只存“凭据已更新”，客户/工资/支出等不必要备注不复制原文。审计失败不得吞异常，关键写入必须一起回滚；幂等重放和无实际变化不追加成功日志；外部 SMTP/归档不能回滚时不得重发或伪装成功。日志 API 只读且仅管理员，新增事件/字段要同步双语 UI、白名单测试、迁移（如需要）、文档与 CI，未接入的重要写入必须在审计文档中说明原因，不能静默遗漏。
- API 与权限见 docs/api.md 和 docs/permissions.md。登录与账户已有真实数据，业务演示数据禁止用于生产业务。服务端必须验证身份及操作权限。
- 前端入口见 docs/architecture.md。保持 Boron 组件和中英文同步。样式、脚本和图片各自归档。修改视觉设计时遵循用户的设计技能要求。
- 开发、测试、部署、回滚见 docs/operations.md。只用本地测试账号。不要提交凭据、客户资料、数据库文件、照片、备份或浏览器导出数据。
- main 推送会自动上线。先在分支开发，按用户授权发布。日常验证优先用 Git、Actions 状态和 HTTPS，不需要打开 Cloud Shell。涉及服务器脚本、证书或 Compose 配置时单独核对生产环境。
- 每次交付更新相关接口、迁移说明、进度与 TODO。说明测试范围和未验证项。

- 每次完成开发，记录业务逻辑、数据关联、部署配置、故障恢复和测试范围，更新进度及 TODO，提交并推送当前开发分支到 GitHub，核对远端提交。未经上线授权不合并或推送 main。涉及归档先读 docs/service-archive.md。

## 浏览器验证
每次后台或官网界面、交互变更都要验证 Chrome、Safari、Firefox 和 Edge，重点检查 Chrome 和 Safari 的桌面及手机布局。记录浏览器、测试范围和结果。Windows 下可补测 Playwright WebKit，但须单列 Safari 真机或远程实测结果，缺少环境时明确写明未验证。

## 逐项验收

每次交付前按用户编号、截图及后续补充逐条核对实现和测试结果，明确列出未验证项。发布前比较开发分支、候选版本和当前生产提交，逐项确认没有漏发或混入未授权改动。发布后核对线上版本、资源及对应行为，区分本地验证和生产验证。

每次审核先逐项检查 [返工与发布清单](docs/review-checklist.md)，记录需求对应证据及未验证项。
