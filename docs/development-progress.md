# 当前进度

已上线登录、退出、MySQL 会话与账号管理。生产使用悉尼 xt-web、Docker、Nginx 和 MySQL。GitHub Actions 首次通过的版本为 5639aee。生产每 3 分钟检查公开 Release。

Customers 已在开发分支接入 MySQL，旧浏览器客户资料保留在原位置，未自动导入。

开发分支已接入订单、派单、改期、跟进链、验收文字和公开档期。沿用现有 services、final_reviews、sequences，无新增迁移。旧浏览器订单保留，不导入。

签名后同步锁单状态，签名图、初检报告、库存、发票及设置仍依赖浏览器数据。表已建，不代表已接入。照片仍在 IndexedDB。私有桶已有数据库备份和静态资源归档。

Windows 本机已安装 Docker Desktop 与 WSL。2026-12-17 已通过容器重建、MySQL 持久化、迁移、上传和导出目录读写验证。Edge 在 http://localhost:8080/login.html 登录成功，退出后会话失效。参见 operations.md 和 TODO.md。
