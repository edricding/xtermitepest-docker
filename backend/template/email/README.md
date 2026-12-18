# 官方邮件模板

直接打开 [preview.html](preview.html) 查看预约确认示例。预览内嵌图片，不依赖网站或后台。

[template.html](template.html) 使用内联 CSS 和 `{{字段名}}` 占位符。新用途可复制 [booking.example.json](booking.example.json)，只修改文案和链接。页眉、插画、联系方式与页脚共用。预览为静态样稿，修改 JSON 不会自动更新预览。

## 后端接入

- 发送前用模板引擎替换所有字段，对正文和属性值做 HTML 转义。按钮链接仅使用可信的 HTTPS 或 mailto 地址。
- 将 title 用作邮件主题，preheader 用作收件箱摘要。邮件主题需由发送程序单独设置。
- 两张 PNG 随邮件内嵌发送。images/xt-mark.png 对应 Content-ID `<xt-mark>`，images/xt-visit.png 对应 `<xt-visit>`。
- mailer.py 用此模板发送账号创建、密码重置和测试邮件。图片以 CID 内嵌。运行时补充 origin、host、phone、contact。预约仍只提供预览。
