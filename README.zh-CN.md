<p align="center">
  <img src="frontend/public/assets/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/intro-van.gif" alt="X Termite 除虫服务车" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/bug-logo/bug-loop-04b500a.gif" alt="X Termite" width="88" height="88">
</p>

# X Termite & Pest Control

[English](README.md) · **简体中文**

X Termite & Pest Control 面向阿德莱德的家庭和商户提供除虫服务。访客可以在中英文官网了解服务、查看上门时间并咨询报价。后台用于管理客户档案、服务记录和后续跟进。

**当前版本仅供本地演示，请使用模拟数据。** 登录页不验证身份，角色分组只用于展示。任何能打开后台的人都能使用全部功能。

## 本地运行

在项目根目录使用 Python 3 启动静态服务器。

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory frontend/public
```

也可以使用 Docker 和 Nginx，两种启动方式任选一种。

```sh
docker build -t xtermitepest-docker .
docker run --rm -p 127.0.0.1:8080:80 xtermitepest-docker
```

| 页面 | 中文 | English |
| --- | --- | --- |
| 官网 | [首页](http://127.0.0.1:8080/zh.html) | [Home](http://127.0.0.1:8080/) |
| 登录 | [登录页](http://127.0.0.1:8080/login-zh.html) | [Log in](http://127.0.0.1:8080/login.html) |
| 后台 | [工作台](http://127.0.0.1:8080/dashboard/?lang=zh) | [Dashboard](http://127.0.0.1:8080/dashboard/) |

登录时无需填写邮箱和密码，直接点击「登录」即可进入工作台。在终端按 Ctrl+C 可停止服务。

## 后台功能

- **账号管理**支持创建和编辑账号、设置角色及启停状态。员工编号示例为 `XT001`。
- **客户管理**列出客户联系方式。点击操作栏的眼睛图标，进入客户档案，查看备注和服务历史，或录入新服务。
- **服务记录**包括上门时间、地点、指派员工、虫害问题、解决方案、最终结果和跟进计划。处理前、处理后的照片分开保存。编号 `XT00120261214001` 由 XT、员工号 001、服务日期和当天流水号组成。未指派时员工号用 000，编辑后保留原编号。
- **委派任务**可按技术人员筛选。打开工单后，初检时填写检查结果、处理方案、报价和收费方式，上传处理前照片。验收时记录结果并上传处理后照片，必要时填写后续安排和日期。除虫报告暂不支持导出。
- **发票管理**汇总已登记的发票。保存现场初检后，每张服务单可开一张发票，发票编号为 INV- 加服务编号，支持打印或另存为 PDF。在设置中的公司与开票、银行支付页面中维护公司资料和账户。已开票据保留开票时的资料。仅银行转账发票使用收款账户，其他方式按初检记录显示。当前模板未收取 GST。按客户、付款状态或开票日期筛选时，统计同步更新。待收金额包含逾期款项，不含作废发票，金额以澳元计。
- **预约日历**按阿德莱德当地时间自动排期，12 点前占用上午，12 点起占用下午。选择日期可查看当天服务和详情。改期后，原时段没有其他服务时自动释放。后台最远可查看 12 个月后，官网只显示本月和下月。
- **设置 → 首页设置** 控制中英文官网的六个模块。停用日历不会删除预约。公司与开票页面可设置默认付款期限，初始值为 7 天。

## 数据保存与项目结构

请在同一浏览器配置下，用相同的协议、主机名和端口打开官网与后台。修改会同步到其他同源标签页，换浏览器或设备后数据不互通。清除网站数据会删除本地记录和照片。

| 位置 | 内容 |
| --- | --- |
| `frontend/public/` | 中英文官网、登录页和共用资源 |
| `frontend/public/dashboard/` | Boron、Bootstrap 5 后台及 Select2、Flatpickr、Dropzone 组件 |
| `frontend/public/data/schedule.js` | 官网与后台共用的排期逻辑 |
| `localStorage` | `xt.office.v1` 保存账号、客户和服务记录，`xt.availability.v1` 保存排期与显示设置 |
| `IndexedDB` | `xt.servicePhotos` 保存服务照片 |
| `design/` | 品牌源文件和导出素材，位于网站目录之外 |
| `server/nginx/default.conf` | 静态服务器配置 |
| `backend/` | 后续接口开发说明 |

Docker 镜像只提供静态前端。正式使用客户信息前，需要接入服务端身份验证、权限控制和共享存储。

[后台数据字典、关联图与迁移清单](docs/database.md)
