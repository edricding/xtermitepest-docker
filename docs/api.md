# HTTP API

同源 JSON，Cookie 为 __Host-xt，有效期 8 小时。写入成功 204，未登录 401，权限不足或旧密码不正确 403，字段错误 400，目标不存在 404，唯一键冲突 409。不要记录密码或 Cookie。

| 方法和路径 | 参数或结果 |
| --- | --- |
| POST /api/login | email、password |
| GET /api/auth | 校验会话和启用状态 |
| POST /api/logout | 空 JSON 对象 |
| GET /api/directory | me、accounts，员工只收到本人的邮箱及派单所需人员目录 |
| POST /api/accounts/create | name、email、avatar、password，自动分配 XT 编号 |
| POST /api/accounts/edit | id、name、email、avatar |
| POST /api/accounts/status | id、active（yes 或 no） |
| POST /api/accounts/delete | id |
| POST /api/accounts/change | current、password，只针对本人 |
| POST /api/accounts/reset | id、password |

新密码 12 至 128 个字符。权限边界见 permissions.md。
