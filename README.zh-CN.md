<p align="center">
  <img src="frontend/public/assets/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88">
</p>

# X Termite & Pest Control

[English](README.md) · **简体中文**

这是 X Termite & Pest Control 的中英文官网，面向阿德莱德的住宅和商业客户。访客可以了解白蚁检查、白蚁诱杀与监测、常见虫害防治等服务，通过电话、短信、邮件或微信咨询报价。

网站使用 HTML、CSS 和 JavaScript 编写，由 Nginx 提供静态文件服务。中英文页面均适配电脑和手机，切换语言后会保留当前浏览的栏目。

## 在本地运行

安装并启动 Docker 后，在项目根目录运行以下命令。

```sh
docker build -t xtermitepest-docker .
docker run --rm -p 127.0.0.1:8080:80 xtermitepest-docker
```

在浏览器中打开[中文首页](http://127.0.0.1:8080/zh.html)或[英文首页](http://127.0.0.1:8080/)。按 Ctrl+C 停止服务。

## 更新网站

| 文件 | 用途 |
| --- | --- |
| [frontend/public/index.html](frontend/public/index.html) | 英文页面内容及联系方式 |
| [frontend/public/zh.html](frontend/public/zh.html) | 简体中文页面内容及联系方式 |
| [frontend/public/assets/css/style.css](frontend/public/assets/css/style.css) | 两个版本共用的布局、字体和响应式样式 |
| [frontend/public/assets/js/language.js](frontend/public/assets/js/language.js) | 切换语言并定位到对应栏目 |
| [design/brand/](design/brand/) | 可编辑的 Illustrator 和 SVG 标志文件 |
| [frontend/public/assets/](frontend/public/assets/) | 样式、脚本、字体与许可、图片、图标及动画 |
| [frontend/public/data/](frontend/public/data/) | 排期配置。上线前请关闭模拟模式并填入真实排期 |
| [backend/](backend/) | 后端规划。登录页目前仅做本地校验 |
| [server/nginx/](server/nginx/) | Nginx 站点配置 |
| [design/exports/](design/exports/) | 非部署用的品牌导出文件 |
| [Dockerfile](Dockerfile) | 将 `frontend/public/` 目录中的文件复制到 Nginx 镜像 |

修改栏目时，请保持中英文页面对应的栏目 ID 一致。中文字体经过精简，新增文案后请检查新用到的汉字能否正常显示。修改完成后，重新构建镜像并启动容器即可预览。
