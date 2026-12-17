# 当前进度

已上线登录、退出、MySQL 会话与账号管理。生产使用悉尼 xt-web、Docker、Nginx 和 MySQL。GitHub Actions 首次通过的版本为 5639aee。生产每 3 分钟检查公开 Release。

Customers 已在开发分支接入 MySQL，旧浏览器客户资料保留在原位置，未自动导入。

开发分支已接入订单、派单、改期、跟进链、验收文字和公开档期。沿用现有 services、final_reviews、sequences，无新增迁移。旧浏览器订单保留，不导入。

开发分支已接入初检、签名、单页 PDF、事前及事后照片。见 [服务归档](service-archive.md)。迁移 0002 新增归档指针。生产配置使用私有 GCS，本地 Docker 使用文件目录。尚未部署和实测真实桶。库存和发票已接入 MySQL 与同一归档服务，见 [发票与库存](invoice-inventory.md)。公司、银行和官网设置已接入 MySQL，见[设置与上线核对](settings.md)。私有桶已有数据库备份和静态资源归档。

Windows 本机已安装 Docker Desktop 与 WSL。2026-12-17 已通过容器重建、MySQL 持久化、迁移、上传和导出目录读写验证。Edge 在 http://localhost:8080/login.html 登录成功，退出后会话失效。参见 operations.md 和 TODO.md。

开发分支已接入新签初检报告和新开发票的二维码。Poppler 渲染与 ZXing 解码测试、临时 MySQL 匿名读取及作废测试通过。未上线，真实 GCS 与外网手机扫码待验证。详见 [服务归档](service-archive.md)。

开发分支已限制员工订单、账单、库存及附件范围，改派、收款、作废限管理员。初检和发票同事务写逐行明细，迁移 0005、0006 补历史数据。见 [权限](permissions.md)、[数据表](database.md) 与 [部署](operations.md)。未部署生产。

新增 [AI 交接指南](../AI_HANDOFF.md)，包含分支核对、业务流程、隔离测试和复查清单。已修正旧版逾期规则。

开发分支已接入站内系统通知，见[站内通知](notifications.md)。登录后台的铃铛改为 Boron 通知菜单，显示未读角标、最近 5 条及全部已读；新增 Notifications 页面，支持本人范围的服务端分页、关键词、类型多选、已读/未读、待处理/已解除/信息通知、阿德莱德接收日期范围和行内操作。五类事件包括新订单指派、初检已签署、需要跟进、发票逾期、库存不足；管理员和员工都只读自己的副本。迁移 0007 至 0009 只增列和索引，复用 notifications 表并保留旧行，未修改已执行迁移。

通知与业务同一事务写入，按事件版本和用户唯一键去重；已读与解除分开，逾期提醒本身不执行收款、作废、回补或计价。逾期、待处理与低库存补偿使用轻量 `notifications.py check` 和 MySQL 咨询锁，开发 Compose 自带 scheduler，生产仅提供 `server/xt-cron` 每 5 分钟配置，需上线时人工同步。库存新增/编辑弹窗增加可选消耗品预警数量，通知可定位到对应库存商品。2026-12-17 已在独立临时 MySQL/上传目录的本地 Docker 环境通过空库迁移两次、模拟旧库 `0006` 升至 `0009` 且保留旧行、原有 `dev.py`、`notifications_test.py` 及 Headless Edge 桌面/390px 中英文验收；未部署生产，真实 VM cron、实体手机和生产库待上线验收。

复查 acf86ab 至 319c623 的通知改动后，已修复收款并发误报、过期通知跳转、筛选与刷新、生产 cron 项目定位。独立 MySQL 升级和回归、Edge 模拟通知页面验证通过。详见[通知复查](notifications.md)。未上线，未改生产数据。
