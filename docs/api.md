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

## 客户档案

GET /api/customers 返回按姓名排序的客户数组。POST /api/customers 创建并返回 201。PUT /api/customers/{uuid} 提交完整档案及读取时的 revision，成功返回 200。版本冲突返回 409，需重新读取再编辑。字段过长返回 422。

姓名 name、电话 phone 和地址 address 必填。email、notes、avatar 可选。客户编号由服务器生成。服务次数和服务历史仍取自本机订单。
