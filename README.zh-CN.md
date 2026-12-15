<p align="center">
  <img src="frontend/public/assets/images/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/images/intro-van.gif" alt="X Termite 除虫服务车" height="88">
  &nbsp;&nbsp;
  <img src="frontend/public/dashboard/images/bug-loop-04b500a.gif" alt="X Termite" width="88" height="88">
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

## 后台操作流程

1. **预约上门**。新客户先填写姓名、电话和地址。预约时选择客户、技术人员、虫害类型和上门时间。服务地址默认沿用客户地址，可单独修改。跟进单需关联前序订单，方便查看历次服务。
2. **初检与报价**。在委派任务中打开订单，填写检查结果、处理方案、付款方式和报价明细，上传处理前照片。客户可在手机上签名。签署后初检报告锁定，随后可以开票和验收。
3. **开具发票**。系统带入已签署的报价明细，开票前可增删项目、调整数量和费用。发票保留开具时的公司信息，只有银行转账才显示收款账户。
4. **验收与跟进**。填写处理结果，上传处理后照片。可以完结订单，也可以记录后续计划，再单独预约下一次服务。专业终检报告尚未开放导出。

### 发票与库存

- 每单最多一张有效发票。新编号如 `INV-20261215-0001`，按阿德莱德当地开票日期和当日流水号生成。开具后明细锁定，可在发票详情中确认收款或作废。重开使用新编号，旧票保留可查。
- 开票时即扣减耗材库存，待付款发票也一样。确认收款不会再次扣减，作废会回补库存，但不会自动退款。库存统计可查看采购批次、加权平均成本、出入库流水及商品毛利。
- 在服务记录的「文档」中可查看初检报告和发票。浏览器按需生成单页 PDF，内容较长时自动增加页面高度。目前二维码为占位图，待付款发票超过截止日期后仅显示逾期。服务器归档、满 24 小时自动作废和管理员通知留待后端开发。

### 工作台与设置

- 最近服务、待跟进和发票各自分页，每页最多 10 条。工作台默认显示待付款和已逾期发票。发票管理、服务记录、委派任务的状态筛选默认全选。
- 预约日历按阿德莱德当地时间排期，12 点前占用上午，12 点起占用下午。后台可回看至最早一笔服务所在月份，最远可查看 12 个月后。官网仅显示本月和下月。
- 设置页可管理官网模块、公司资料、付款期限和银行账户，默认付款期限为七天。账号管理支持维护员工资料及启停账号。

## 数据保存与项目结构

请在同一浏览器配置下，用相同的协议、主机名和端口打开官网与后台。修改会同步到其他同源标签页，换浏览器或设备后数据不互通。清除网站数据会删除本地记录和照片。

| 位置 | 内容 |
| --- | --- |
| `frontend/public/` | 中英文官网、登录页和共用资源 |
| `frontend/public/assets/` | 官网资源按 `css/`、`js/`、`images/`、`fonts/` 分类 |
| `frontend/public/dashboard/` | `index.html` · `css/` · `js/` · `images/` · `fonts/` · Boron、Bootstrap 5 后台及 Select2、Flatpickr、Dropzone 组件 |
| `frontend/public/assets/js/schedule.js` | 官网与后台共用的排期逻辑 |
| `localStorage` | `xt.office.v1` 保存账号、客户、服务记录、发票和库存，`xt.availability.v1` 保存排期与显示设置 |
| `IndexedDB` | `xt.servicePhotos` 保存服务照片 |
| [`template/email/`](template/email/README.md) | 独立邮件模板、预览及预约示例数据 |
| `design/` | 品牌源文件和导出素材，位于网站目录之外 |
| `server/nginx/default.conf` | 静态服务器配置 |
| `backend/` | 后续接口开发说明 |

Docker 镜像只提供静态前端。正式使用客户信息前，需要接入服务端身份验证、权限控制和共享存储。

[后台数据字典、关联图与迁移清单](docs/database.md)
