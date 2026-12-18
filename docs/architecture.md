# 项目结构

浏览器 → Nginx → Flask / Gunicorn → MySQL 8.4。Nginx 对 /dashboard 执行 auth_request。数据库没有映射主机端口。

| 位置 | 用途 |
| --- | --- |
| frontend/public | 英文、中文官网和登录页 |
| assets/js/login.js、schedule.js | 登录请求与本地日历数据，路径相对 public |
| dashboard/js/portal.js | 路由、账号目录、弹窗、客户和订单 |
| dashboard/js/inventory.js、billing.js | 库存、发票与状态 |
| dashboard/js/inspection.js、documents.js | 初检、签字与 PDF 预览 |
| backend/xtapi.py | 登录、会话、账号授权 |
| backend/schema.sql、migrate.py | 空库初始化与增量迁移 |
| server | 本地与线上 Nginx、备份、发布 |
| backend/template/email | 官方邮件模板、内嵌图片与预约预览 |

数据库、演示数据和云端归档的边界见 development-progress.md。
