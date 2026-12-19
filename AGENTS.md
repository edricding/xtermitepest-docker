# X Termite 开发入口

每次发布前更新根目录 RELEASE_TITLE，单行格式为 v主版本.次版本.修订号 · 中文功能描述。新增功能升次版本，修复升修订号，重大升级升主版本。保留 deploy-<SHA> 标签和镜像命名。


首次接手或更换 AI 时先读 [AI_HANDOFF.md](AI_HANDOFF.md)，记录起始提交和验证结果。提交前按该指南的“提交前自查”逐项核对相关风险，交付时附精简的验收证据。

先运行 `git status -sb`，阅读 docs/development-progress.md。按任务查阅相关文件，避免整仓扫描、整页浏览器快照和完整日志。保留正在进行的工作，用户追加要求时继续跟踪未完成项。

- 业务规则见 docs/business-rules.md，数据字典见 docs/database.md，具体字段以 backend/schema.sql 和 backend/migrations 为准。
- 客户建档/编辑先按标准化电话或邮箱检测重复；确认必须由服务端重新匹配并绑定操作人、原始输入和本次匹配结果，允许填写原因后继续，不得改成姓名/地址匹配或唯一索引。留言关联限管理员且不覆盖客户、不改变处理状态。详见[客户重复建档](docs/customer-duplicates.md)。
- API 与权限见 docs/api.md 和 docs/permissions.md。登录与账户已有真实数据，业务演示数据禁止用于生产业务。服务端必须验证身份及操作权限。
- 前端入口见 docs/architecture.md。保持 Boron 组件和中英文同步。样式、脚本和图片各自归档。修改视觉设计时遵循用户的设计技能要求。
- 开发、测试、部署、回滚见 docs/operations.md。只用本地测试账号。不要提交凭据、客户资料、数据库文件、照片、备份或浏览器导出数据。
- main 推送会自动上线。先在分支开发，按用户授权发布。日常验证优先用 Git、Actions 状态和 HTTPS，不需要打开 Cloud Shell。涉及服务器脚本、证书或 Compose 配置时单独核对生产环境。
- 每次交付更新相关接口、迁移说明、进度与 TODO。说明测试范围和未验证项。

- 每次完成开发，记录业务逻辑、数据关联、部署配置、故障恢复和测试范围，更新进度及 TODO，提交并推送当前开发分支到 GitHub，核对远端提交。未经上线授权不合并或推送 main。涉及归档先读 docs/service-archive.md。
