# 错误页面与 Coming Soon

403、404、500 和 Coming Soon 是独立的静态品牌页面，不调用后端接口。页面复用官网 Logo、Montserrat/Source Han 字体、橙色与深海军蓝配色、现有 `inspect.svg`、`monitor.svg`、`treat.svg`、`intro-van.svg` 插画及项目按钮样式；没有引入第三方图片、虚假倒计时、上线日期或邮件订阅。Coming Soon 只供独立预览，没有替换官网或 Dashboard 的正常入口。

## 文件与语言

- `frontend/public/403.html`、`404.html`、`500.html`、`coming-soon.html`：静态页面，英文默认。
- 同一页面加 `?lang=zh` 即显示简体中文，`<html lang>`、标题、正文、按钮、返回链接和语言切换链接一起切换。
- `frontend/public/assets/css/errors.css`：自包含的响应式样式、字体声明、橙色主题、深色插画区域，支持桌面、平板和 390px 手机；遵循 `prefers-reduced-motion`。
- `frontend/public/assets/js/error-pages.js`：静态页语言切换、返回上一页、返回首页和重试按钮；页面不调用任何 API，所以前端脚本禁用或后端不可用时仍能显示基础内容。

Dashboard 在 `portal.js` 的 `portalErrorPage()` 中使用相同的 `.error-page` 组件和样式显示内嵌的 403/404，仍保留已登录用户的顶栏和侧栏。

## 路由与状态码

| 情况 | 实际行为 |
| --- | --- |
| 官网真实不存在的 URL | Nginx `error_page 404 /404.html` 内部处理并保留 HTTP 404，深层路径也能加载绝对路径的 `/assets/...`。 |
| 官网产生 Nginx 500/502/503/504 | `error_page 500 502 503 504 /500.html` 返回静态 500 页面及对应状态；不输出 traceback、SQL、内部路径或环境变量。 |
| 直接预览 `403.html`、`404.html`、`500.html`、`coming-soon.html` | 作为正常静态文件返回 200，仅用于预览；真实错误请求仍保持原始 4xx/5xx。 |
| Dashboard 未知顶层 hash | 保持原 hash，在后台内容区显示 404；hash 不会发往服务器，整个文档仍为 200。 |
| Dashboard 已知页面但嵌套参数不支持 | 在后台内容区显示 404，例如 `#settings/not-a-section`、`#visits/detail/`。 |
| 普通员工访问 `#inventory`、`#inventory/...`、`#settings...` | 保持原 hash，在后台内容区显示 403，不展示库存或设置内容，不改写为首页。 |
| 未登录访问 `/dashboard/` | 保持原逻辑，Nginx `auth_request` 返回 401 后 302 到登录页。 |
| API 401/403/404/500 | 由 Flask 原样返回，不使用 HTML 错误页替换；`/api/` 不清除登录、会话或较细的权限状态。 |
| `/api/` 或 `/api/pdf/` 后端连接失败（Nginx 生成的 5xx） | 命名 location `@api_unavailable` 返回 HTTP 503、`application/json`、`{"error":"service_unavailable"}`，不返回品牌 HTML。 |
| 有效 PDF 扫码 | `/api/pdf/` 仍直接代理 Flask，路由、令牌检查、下载参数和响应头未改。 |

`validDashboardRoute()` 允许现有页面及嵌套路由：home/notifications/accounts；customers/{id?}；tasks/{pending|detail/id}；visits/{pending|detail/id|documents/id|inspection/id|pdf/id/type/invoiceNo?}；invoices/detail/id/invoiceNo?；calendar/YYYY-MM-DD/id?；inventory/{manage|stats|item/id}；settings/{home|company|bank}。路由校验在权限判断之后，员工访问管理员页面统一显示 403，管理员输入不存在的嵌套路径显示 404。原有 Dashboard 的页面数据和操作逻辑没有重写。

## Nginx 配置与部署

`server/local.conf` 和 `server/xt.conf` 已同步，均设置：

```nginx
error_page 403 /403.html;
error_page 404 /404.html;
error_page 500 502 503 504 /500.html;
```

`/api/`、`/api/pdf/` 及生产 `/api/login` 的 location 保持 `proxy_intercept_errors off`；仅对 Nginx 与上游建连失败的 5xx 使用 `error_page ... = @api_unavailable` 返回 JSON 503。后端自己返回的 4xx/5xx 原样透传。Nginx 内置 `/check` 认证子请求仍只用于 `/dashboard` 的登录拦截，未改登录跳转。

自动部署只替换镜像，`server/local.conf` 随本地开发使用；生产 `server/xt.conf` 是宿主机 `/opt/xt/server/xt.conf` 的配置，需要按既有 IAP/人工审核流程同步并重载 web 容器。不要在生产直接测试 500。上线后可用 `nginx -t`（在 web 容器内）检查语法，并通过授权账号核对静态 404、员工访问管理员 hash、未登录跳转、API JSON 状态和有效 PDF 链接。

回滚应用镜像同时恢复匹配的 Nginx 配置；静态错误页是前端镜像的一部分，旧前端可忽略它们。若只回滚前端而保留新 Nginx 配置，404 会指向旧镜像中不存在的 `/404.html`，因此发布/回滚时前端与 Nginx 配置必须一起核对。API 的 JSON 503 仅影响后端不可用时的响应形状，不改变业务数据。

## 本地预览与验证

隔离栈使用 18080 端口；日常本地栈使用 8080。直接预览：

- `http://localhost:8080/403.html`、`http://localhost:8080/403.html?lang=zh`
- `http://localhost:8080/404.html`、`http://localhost:8080/404.html?lang=zh`
- `http://localhost:8080/500.html`、`http://localhost:8080/500.html?lang=zh`
- `http://localhost:8080/coming-soon.html`、`http://localhost:8080/coming-soon.html?lang=zh`

真实的 404 可用不含敏感数据的任意缺失地址（例如 `/missing-page`）查看；在隔离环境中临时添加仅测试用的 Nginx location `return 500`，请求后确认返回 HTTP 500 且内容来自 500 页面。再停止隔离 API，确认 `/api/auth`、`/api/notifications`、`/api/pdf/*` 返回 JSON 503、`/500.html` 仍为 200，随后重启 API。不得在共享开发库或生产用停服务方式验证。

2026-12-17 本地隔离栈已验证：4 个静态页面的中英文和 1440/390 宽度、图片/字体加载、无横向溢出、无表单/倒计时/订阅、真实深层缺失 URL HTTP 404 与绝对资源、语言切换、返回首页/返回登录/返回上一页/重试按钮；Dashboard 未知 hash 与无效嵌套路径显示 404，员工访问管理员 hash 显示 403，原有有效路由仍可打开；Nginx 临时 500 路由返回带品牌的 500，停止隔离 API 时 API/PDF 返回 JSON 503 且静态 500 页面仍可用。未操作生产服务器。
