# 公司、收款和官网设置

迁移 0004 在 settings 表创建 name=site 的 JSON 配置，已有记录不覆盖。首次启动使用官网公开资料、7 天付款期限、六个模块全部开启。银行信息为空。不要从旧浏览器自动导入或把收款资料放进镜像、日志和仓库。

## 接口与权限

- GET /api/site 只返回 company 和 modules。中英文官网打开、切回页面以及前台每 30 秒检查一次，更新公司名称、电话、短信、邮箱、模块及导航。首次接口不可用时保留静态页面，品牌图不随文本调整。
- GET /api/settings 需登录，只有管理员返回 bank。PUT /api/settings/company、bank、home 仅限管理员。请求均为 JSON 字符串字段，带最新 revision。服务端锁行核对，成功返回新配置，409 时刷新后核对再提交。
- company 接收 name、11 位 abn、phone、email 和 terms（0 到 365 天，保存为 invoiceTerms）。bank 接收 bankName、6 位 bsb 和 5 到 12 位 bankNumber，保留前导零。home 每次提交 module 和 active（yes 或 no），支持 top、services、availability、why-us、agents、contact。关闭日历只影响官网展示。
- 初检保存时从数据库取公司信息。开票弹窗请求 GET /api/services/<uuid>/invoice-settings，仅限管理员或该单技术员，要求已签署，无论首选现金还是转账，都返回已配置的收款账户。现金开票未配置账户时提示联系公司获取转账信息，首选转账仍须配置账户。提交发票增加 settingsRevision，服务端在归档前和写入事务内核对版本、开票方及转账账号。任何设置变化都可能导致 409，重新开窗核对。已开票据及已签报告保留原快照与归档。

## 发布与验证

先备份，运行迁移，再配套更新 API 和前端。管理员核对公开公司资料、付款期限和模块，在收款设置填写并复核银行资料，否则无法开转账发票。刷新旧标签页。用两台设备核对官网和新发票，抽查历史 PDF。回滚时恢复匹配的前后端镜像，保留数据库配置，暂停旧版开票直至核对收款信息。

本地 Docker 临时表验证权限、版本冲突、官网字段、现金与转账开票及账号篡改拦截。Edge 验证设置页和中英文官网，联系方式使用模拟公开响应。未在生产环境验证。

## 操作日志

home 模块开关、company 公司/开票、bank 银行、email 邮箱/SMTP 的修改接入[管理员操作日志](audit-logs.md) `settings` 模块，保存前后仅安全白名单字段与实际变化。公司名称/ABN/电话/邮箱/期限可记；银行仅名称、BSB、账号末 4 位，若完整账号变化另记 `bank_account_changed=true`，不保存完整账号；SMTP 只记可见连接/发件信息，密码或认证材料变化只记 `smtp_credentials_updated=true`，绝不保存 Fernet `transport` 密文。相同配置再次 PUT 虽更新 revision 但不追加业务修改日志。配置验证/测试邮件是外部副作用，若随后数据库/审计失败，配置回滚但已投递测试邮件无法收回，不自动重发、不假装外部成功；无持久变化的测试邮件接口不单独写审计。
