# 公司、收款和官网设置

迁移 0004 在 settings 表创建 name=site 的 JSON 配置，已有记录不覆盖。首次启动使用官网公开资料、7 天付款期限、六个模块全部开启。银行信息为空。不要从旧浏览器自动导入或把收款资料放进镜像、日志和仓库。

## 接口与权限

- GET /api/site 只返回 company 和 modules。中英文官网打开、切回页面以及前台每 30 秒检查一次，更新公司名称、电话、短信、邮箱、模块及导航。首次接口不可用时保留静态页面，品牌图不随文本调整。
- GET /api/settings 需登录，只有管理员返回 bank。PUT /api/settings/company、bank、home 仅限管理员。请求均为 JSON 字符串字段，带最新 revision。服务端锁行核对，成功返回新配置，409 时刷新后核对再提交。
- company 接收 name、11 位 abn、phone、email 和 terms（0 到 365 天，保存为 invoiceTerms）。bank 接收 bankName、6 位 bsb 和 5 到 12 位 bankNumber，保留前导零。home 每次提交 module 和 active（yes 或 no），支持 top、services、availability、why-us、agents、contact。关闭日历只影响官网展示。
- 初检保存时从数据库取公司信息。开票弹窗请求 GET /api/services/<uuid>/invoice-settings，仅限管理员或该单技术员，要求已签署，仅转账返回银行资料。提交发票增加 settingsRevision，服务端在归档前和写入事务内核对版本、开票方及转账账号。任何设置变化都可能导致 409，重新开窗核对。已开票据及已签报告保留原快照与归档。

## 发布与验证

先备份，运行迁移，再配套更新 API 和前端。管理员核对公开公司资料、付款期限和模块，在收款设置填写并复核银行资料，否则无法开转账发票。刷新旧标签页。用两台设备核对官网和新发票，抽查历史 PDF。回滚时恢复匹配的前后端镜像，保留数据库配置，暂停旧版开票直至核对收款信息。

本地 Docker 临时表验证权限、版本冲突、官网字段、现金与转账开票及账号篡改拦截。Edge 验证设置页和中英文官网，联系方式使用模拟公开响应。未在生产环境验证。
