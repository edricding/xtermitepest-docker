<p align="center">
  <img src="frontend/public/assets/images/icons/favicon.svg" alt="X Termite &amp; Pest Control" width="88" height="88">
  &nbsp;&nbsp;
  <img src="frontend/public/assets/images/animations/intro-pickup.svg" alt="X Termite 除虫服务皮卡" height="88">
  &nbsp;&nbsp;
  <img src="frontend/public/dashboard/images/bug-loop-04b500a.gif" alt="X Termite" width="88" height="88">
  &nbsp;&nbsp;
  <img src="design/brand/images/pwa-liquid.webp" alt="XTERMITE PWA 加载动画" width="88" height="88">
</p>

# X Termite & Pest Control

[English](README.md) · **简体中文**

X Termite & Pest Control 面向阿德莱德的家庭和商户提供除虫服务。访客可以在中英文官网了解服务、查看上门时间并咨询报价。后台用于管理客户档案、服务记录和后续跟进。

登录、账号、客户、预约、初检与发票快照、库存、财务和设置均使用 MySQL，上传文件使用私有归档。启动 Docker Desktop 后，在项目根目录运行 `pwsh -File dev.ps1 up`，即可使用带合成测试数据的本地栈，打开[本地登录页](http://localhost:8080/login.html)。

## XTERMITE 外勤版 · v1.11.1

**服务报价单**与**现场勘测**可按任意顺序完成。客户签署报价且勘测报告已出具后，点**开始施工**。开票自动带入折扣及原因。旧版已签合并单沿用原流程。

[v1.11.1 发布说明](docs/releases/v1.11.1.md) · [除虫报告插件协作](docs/api.md#claude-code-report-change-log)

管理员在**服务记录 → …** 可改期、锁定、解冻或取消符合条件的订单。打开最终报告，选择**作废报告**后可重新上传或生成。旧分享链接失效，原件仍可从作废记录中下载。

验收后可从服务详情直达服务报价单、发票和最终报告。在 Documents 中点击 View PDF，可缩放阅读或下载原件。新生成的最终报告将照片单独放在附加页。

在 iPhone Safari 打开 [XTERMITE](https://db.xtermitepest.com.au/field/)，轻点分享，选择添加到主屏幕。外勤版使用英文。员工可查看自己的任务、排班、服务记录和发票。管理员可点顶部双向箭头切换至 Admin，管理客户、预约、库存、报告和发票。

切换时保留当前页面，液态玻璃 X 立即淡入。等待期间每轮停留约 1 秒，加载完成后淡出。完成验收后，可从服务详情或服务文档打开一般除虫报告，自动带入已有记录和照片，签发前请核实现场用药和施工内容。在 Documents 中可查看原件、打印或保存 PDF、分享七天有效链接或发送邮件附件。

## 后台操作流程

1. **预约上门**。新客户先填写姓名、电话和地址。预约时选择客户、技术人员、虫害类型和上门时间。服务地址默认沿用客户地址，可单独修改。跟进单需关联前序订单，方便查看历次服务。
   新建或编辑客户时自动按标准化电话或邮箱检查重复。潜在重复会在当前表单内显示供核对；家庭成员或同事共用联系方式时仍可填写简短原因并二次确认后建立独立档案。管理员也可以把客户留言关联到已有匹配客户，而不会覆盖已有资料。
2. **初检与报价**。在委派任务中打开订单，填写检查结果、处理方案、付款方式和报价明细，上传处理前照片。客户可在手机上签名。签署后初检报告锁定，随后可以开票和验收。
3. **开具发票**。系统带入已签署的报价明细，开票前可增删项目、调整数量和费用。发票保留开具时的公司信息，只有银行转账才显示收款账户。
4. **验收与跟进**。填写处理结果，上传处理后照片。可以完结订单，也可以记录后续计划，再单独预约下一次服务。专业终检报告尚未开放导出。

### 发票与库存

- 每单最多一张有效发票。新编号如 `INV-20261215-0001`，按阿德莱德当地开票日期和当日流水号生成。开具后明细锁定，可在发票详情中确认收款或作废。重开使用新编号，旧票保留可查。
- 开票时即扣减耗材库存，待付款发票也一样。确认收款不会再次扣减，作废会回补库存，但不会自动退款。库存统计可查看采购批次、加权平均成本、出入库流水及商品毛利。
- 在服务记录的「文档」中可查看归档的已签署初检报告和已开具发票。浏览器在签署或开票时生成 PDF，内容较长时自动增加页面高度，私有归档保存原件。发票和报告二维码通过服务端签发的令牌访问；作废发票会撤销其扫码访问。待付款发票超过截止日期后仅显示逾期，不会自动作废。

### 工作台与设置

- 最近服务、待跟进和发票各自分页，每页最多 10 条。工作台默认显示待付款和已逾期发票。发票管理、服务记录、委派任务的状态筛选默认全选。
- 预约日历按阿德莱德当地时间排期，12 点前占用上午，12 点起占用下午。后台可回看至最早一笔服务所在月份，最远可查看 12 个月后。官网仅显示本月和下月。
- 设置页可管理官网模块、公司资料、付款期限和银行账户，默认付款期限为七天。账号管理支持维护员工资料及启停账号。
- 管理员可使用 Finance 下的日常经营支出、工资、收退款，以及只读的财务概览和财务报表。工资、支出、客户收付款和库存流水分别记账并保留各自的来源记录。

## 数据保存与项目结构

全部业务记录使用 MySQL。照片、已签署报告、发票 PDF、私有收付款与支出凭证使用私有归档：本地开发可使用目录，生产使用私有对象存储。不要把客户文件或环境配置提交到仓库。

[architecture](docs/architecture.md) · [operations](docs/operations.md) · [database](docs/database.md) · [api](docs/api.md) · [permissions](docs/permissions.md) · [business-rules](docs/business-rules.md) · [客户重复建档](docs/customer-duplicates.md) · [development-progress](docs/development-progress.md) · [TODO](docs/TODO.md) · [V1.0 前端验收](docs/v1.0-frontend-acceptance.md)
