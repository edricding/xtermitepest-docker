# 当前进度

新报价按折后总额授权，额外工作须另行报价并事先获批。旧快照保留原签署条款。

开发分支（未发布）：官网、后台、PWA、邮件和新生成的 PDF 统一使用新版静态 X。矢量源在 frontend/public/assets/images/brand/。保持加载资源和历史归档不变。

开发分支（未发布）：单工作进程、3 个线程。报价归档、签署、验收、开票和终报共用一个处理位，最多再等一笔 1.5 秒，繁忙返回 503 document_busy。仅客户、服务、账务列表遇网关错误重读一次。保持签名、发票和终报写入不自动重放。

v2.0.3：服务记录状态筛选与列表显示一致。电脑端和 PWA 可分别选择已锁定、已取消，解冻后按原业务阶段筛选。

v2.0.2：电脑端服务记录同步锁定、取消状态和行底色。PWA 更多菜单去掉底色，箭头对齐订单主体。

PWA 服务记录和客户历史卡片右上角优先显示 Cancelled（浅红底）或 On hold（浅黄底），解冻后恢复流程状态。

v2.0.1：已签报价详情沿用发票顶部操作栏，订单号直达服务，返回按钮跟随入口，打印、分享和邮件集中在顶部，两端保留导航，打印和分享使用归档原件。WebKit 模拟慢网终报签发出现一次 400 empty，确认未签发后重试成功。本版在线签发改为先组装完整 multipart 字节，避免单独传输 Blob，保留旧接口。

PWA 通用加载条使用往返动画，遵循减少动态效果设置。WebKit 六帧回归通过，启动、切换工作区和独立 PDF 加载保持原样。

PWA 验收后，创建终报按钮位于开票操作下方，上传或在线签发后移入文件区。

### 开发中 · 客户订单历史和手机验收

客户历史分开显示金额与现场记录，虫害程度按需展示。PWA 编辑弹窗随可视区域缩放，仅表单内部滚动。待 iPhone 真机复查中文键盘。

### v2.0.0 · 精简服务流程

电脑端客户档案按钮恢复圆形，更新前端缓存版本。电脑端服务详情按状态显示主要操作。订单和报价操作合并，文档按行查看，报价明细可展开。

PWA 订单详情统一右上角菜单。报价、发票和终报各保留一行，点击查看原件或明细。

基线 v1.11.3 为 27f6776，开发分支 feature/v2.0.0。预约后创建服务报价单并请客户签署。施工后在最终验收中填写虫害问题、处理区域、处理结果和订单状态。虫害程度和施工前后照片选填。验收后可开票和出具最终除虫报告。历史勘测 PDF 仍可在服务文档中查看。

### v1.11.3 · 预约、开票与终报恢复

取消后允许重新安排 Follow-up / Return visit，保留历史并恢复通知。迁移 0035、0036 必须按顺序执行。预约、改期统一检查 Adelaide 时钟切换，手机保留非整五分钟。开票撞号保留表单并要求再次确认。终报使用 JSON 草稿，兼容旧客户端，网络异常先回读，避免重复签发。

### v1.11.2 · 预约、施工与报价

桌面记录菜单移到文档之后。预约和改期共用时间控件，桌面上减下增，外勤版滚轮按 5 分钟选择。开工前收起施工区，编号与技师放在摘要中。弹窗固定背景并适配可视高度。小加载使用品牌动画、进度条与操作提示，启动和切换工作区保持原样。

新报价 PDF 的 GST 说明紧随总价栏右对齐，长文案自动换行并与总价一起分页。

报价核对 ABN、报价编号、有效期、客户邮箱、GST、报价依据、额外费用事前确认、公司页脚。新报价快照记录 GST 文案，公司未填写时采用现有发票未收 GST 的说明。未新增税费计算，历史归档不重写。

### v1.11.1 报价与勘测分开

0034 新增 site_visits，不回填历史文件。报价和勘测并行，分别归档。桌面和 PWA 服务报告右上角的 … 菜单按状态显示报价和勘测作废操作。双条件满足后记录开始施工时间，再验收、开票。公司可设置报价有效天数和 GST 说明。旧版合并单继续原流程。

隔离测试从 v1.11.0 升级到 0034，核对两份已签报价及一份发票的 SHA-256，旧单仍可验收。Chrome 桌面与 WebKit 手机模拟完成两种顺序、签名、开工、验收、折扣开票、最终报告上传和分步签发。并行开票遇到一次 409，重新打开同一订单后成功。未测 iPhone 真机。


## v1.11.0

[发布说明](releases/v1.11.0.md)。最终报告上传允许静态页面定位，保留严格解析与安全检查。0032 记录最终报告作废，0033 记录订单操作。PWA 报告弹窗拦截应用内返回。跨文档手势及原始问题文件仍待实测。

## v1.10.0

[发布说明](releases/v1.10.0.md)。包含再次上门、报价作废与重签、验收后开票、最终报告上传、文档分发、照片附加页和外勤阅读器。迁移 0031 新增 quote_voids。PDF.js 4.10.38 随站点提供，保留 Apache 许可证。隔离数据覆盖桌面和移动布局。WebKit 一次签发 400，查库只有草稿，重新打开后签发成功，根因未定。遇到异常先核对归档，勿直接重发。

- 开发分支：外部除虫报告插件日志接口与 [Claude 交接包](claude/CLAUDE-PROMPT.md)。迁移 0029/0030，默认无授权。

- 开发分支：一般除虫报告出具后显示服务摘要，分享、邮件在报告内操作，右上角用橙色加载文字。

## v1.7.3 Stable 已上线 · 官网高清开场

生产核验 5cfa56b，Actions 51106881998 成功。两域版本一致，中英文首页、开场脚本和 SVG 与 Git 文件逐字节一致。后台登录页 200，匿名目录接口 401。沿用部署前自动备份校验，未另查桶内对象。

中英文首页改用透明 SVG。货厢标识和 Montserrat 字形以路径随车身一起移动，街景两侧渐隐，前后轮拱改为平滑圆弧。桌面及手机宽度在 Chrome、Firefox、Edge 和 WebKit 验证，未测 Safari 真机。后台操作不变。

## v1.7.2 Stable 已上线 · 预约中新增客户和虫害多选

生产核验 2c1eb2d，Actions 51073251752 成功，两域版本一致。登录后台实测新增客户入口、返回预约和虫害复选，未写入数据。本地 Chrome、Edge、Firefox、WebKit 通过 1440 和 390 宽度回归，未测真机 Safari。发布走自动备份流程，未单独查阅 GCS 记录。

中英文官网开场使用 intro-pickup.webp，90 帧无损动画，保留减少动态效果及跳过逻辑。

虫害类型使用与发票筛选一致的复选菜单，无搜索输入，其他虫害仍需填写。菜单以整个选择框定位，间距 11px，复用官网滚动条。

管理员在客户下拉菜单的搜索框下点新增客户，复用客户建档、查重及审计。保存并选用仅创建客户，取消预约不会删除客户。保留手填服务地址，跟进订单不开放换客。无需迁移。

## v1.7.1 Stable 已上线

[Actions 51006480897](https://github.com/edricding/xtermitepest-docker/actions/runs/51006480897) 通过。官网、后台与 IP 版本均为 fd0553f2d70bdb8e9736d391188572324b26a16b。登录页 200，匿名账号目录 401。按部署脚本成功切换确认发布前自动备份及回读校验通过，未独立读取备份或操作生产账号。

生产工号已独立调整，终端确认 XT000、XT001、下一号 XT002。保留特殊头像的前后端校验通过，本地 Chrome、Edge、Firefox 和 Playwright WebKit 以 390 和 1440 宽度验证头像组件，Safari 未实测。无新增迁移。

## v1.7.0 Stable 已交付

[Actions 51002438428](https://github.com/edricding/xtermitepest-docker/actions/runs/51002438428) 通过。官网、后台和旧 IP 均返回 f67946ed9fa8dbb379c01bec171d460c95b2e49d。中英文官网、登录页均为 200，后台根路径 302，匿名账号目录和手册均为 401。旧测试二维码预览及下载均为 404。未使用生产账号登录。

2026-12-22 已按 v1.6.4 空业务基准完成一次性交付清理。按最新确认只保留一名指定管理员，保留密码、正式设置、数据库结构与备份。清理前数据库备份已回读校验。Cloud Shell 返回 XT_COMMITTED 和 XT_HANDOVER_READY，账号从 5 个减至 1 个，业务、测试审计、会话与编号已清空，三个归档前缀的 28 个测试对象清理后复查为零。SQL 备份不包含对象文件。后续数据按正式数据处理，禁止重复运行旧交付脚本。

初检及最终验收允许零张照片。已保存照片加载失败仍阻止提交。独立 MySQL 测试覆盖带图、无图初检、签字 PDF 归档及验收。Chrome、Edge、Firefox、Playwright WebKit 上传组件空提交测试通过，未实测 Safari。无数据库迁移。

## v1.6.10 Stable 已上线

[Actions 50854155751](https://github.com/edricding/xtermitepest-docker/actions/runs/50854155751) 通过。官网与后台版本均为 6120beb4a13f25944b6a26f6943951890a06018e。根据自动部署成功切换确认已通过发布前 SQL、gzip、GCS 回读比对，未单独读取备份或恢复演练。线上四浏览器环境复测中英文官网插图与列表通过，后台入口 302、登录页 200、匿名目录和手册 401。原 IP 二维码预览和下载均为 200，PDF 字节一致。未增删生产账号，未清理数据，数据基准仍为 v1.6.4 Stable。

管理员可创建两种角色并删除其他管理员。默认 Staff，禁止自删，删除后撤销会话。见 docs/accounts.md。无新增迁移。独立 MySQL 账号集成测试通过。Chrome、Edge、Firefox、Playwright WebKit 核对角色选择、自删入口隐藏和中英文官网两种宽度的插图及服务列表。WebKit 使用本地 HTTPS 请求转发，Safari 未实测。

- [x] 域名已切换，官网、后台登录入口、HTTPS 和旧 IP 二维码预览及下载通过公网验证，见 docs/operations.md。
- [ ] 跟踪 IP 和域名证书首次自动续签及重载，复测旧二维码。

- 中英文官网白蚁检查列表移除购房前白蚁检查，保留年度检查和现场照片。

中英文官网 Who we help 使用 illustrations/property.svg 和 commercial.svg，去除旧照片网格、灰度和外链。商铺盾牌内外轮廓按同一中轴重绘，对勾居中。Chrome、Edge、Firefox、WebKit 检查了桌面与手机折叠切换，未实测 Safari。官网插图不涉及业务权限。

## v1.6.9 Stable 已上线

[Actions 50784696317](https://github.com/edricding/xtermitepest-docker/actions/runs/50784696317) 测试及 Release 成功。生产 /version.txt 连续两次返回 3f9f60b29d474b26773c68b6075898da36d26dab。官网、登录页、公开设置和档期返回 200，匿名后台 302，账号目录和手册 401。生产自动部署须先通过 SQL 结构检查、GCS 上传回读比对及 gzip 校验才会激活版本。本次依据成功切换确认通过，未独立读取备份对象或做恢复演练。未操作生产业务数据。

发布前回归通过。Chrome、Edge、Firefox 和 Playwright WebKit 使用模拟数据测试日历、语言与图标、付款控件、客户档案、对账、两种首选方式的开票图像和跟进日期。未实测 Safari。无新增迁移。删档数据基准仍为 v1.6.4 Stable。

- 客户发票同时展示 Cash 与 Bank transfer，Preferred 标出初检首选方式。已配置账户时现金开票同样校验并保存收款账户快照。分笔收款仍按实际方式登记，旧 PDF 不变。

- 后续预约日期选择器按前序订单的客户标记历史服务，排除待初检和正在编辑的订单。同日合并，历史日期用浅黄 #ffea9b，前序日期加深色描边并在图例右侧显示。仅作提示，不改变预约校验。

- 后台发票详情与客户 PDF 分开。顶部显示原开票金额，剩余应收按原金额减累计收款，作废显示横线。仅管理员可查退款和净收款。查看原件直接打开 invoicePdf，缺失时不按当前状态重建。仅开票时调用 invoiceSheet 生成客户版。

- 客户档案按上门时间和状态展示服务记录，编号直达详情。突出跟进计划，分列处理前后照片，手机按字段纵向阅读。保留原权限。

- 初检付款菜单跟随字段定位。新建和编辑初检仅接受现金与银行转账，保留历史付款方式的显示。

- 语言菜单按当前 URL 切换语言，保留详情、日历日期和 URL 参数。未保存的表单不会保留。Chrome、Edge、Firefox、WebKit 已验证详情和日历切换，未测真机 Safari。
- 后台预加载 58 KB 图标子集，未收录的类沿用完整字体。新增图标后用安装了 fontTools 和 Brotli 的 Python 运行 python frontend/tests/build-icons.py，并一并提交生成的 CSS 和字体。
- 管理员新建订单指派给自己也收到一次未读通知，普通编辑不重复通知。无需迁移，不补发历史通知。

从 9e864a5 修复发票 PDF 字距和后台收退款面板误入归档。Chrome、Firefox、Edge、Playwright WebKit 各生成 1 项和 35 项模拟发票，使用本地 Docker 归档函数加测试二维码，Poppler 核对 8 份 PDF 均为单页。未验证 Safari 真机，不涉及接口和迁移。

从 fcf1735 开始。管理员 Availability 默认全员概览，人员切换保留日期，上午和下午按同一批订单计算圆点与明细。员工和 Dashboard 使用个人数据，官网不变。通知菜单图标与文字垂直居中。无迁移。Chrome、Firefox、Edge、WebKit 模拟订单验证 1440 和 390 像素宽度，覆盖同一时段多人、人员切换与员工隔离。Safari 真机待验。

## v1.6.8 Stable 已上线

[Actions 50735937455](https://github.com/edricding/xtermitepest-docker/actions/runs/50735937455) 测试与发布通过。生产 /version.txt 连续返回 be8f637f41a7babc3a859380e3e501cc7932f839。官网、登录、公开档期 200，匿名后台 302，账号目录和手册接口 401。自动发布脚本要求生产数据库备份上传、回读比对和 gzip 校验通过后才切换，本次未单独读取主机日志或备份文件。未清理测试数据。独立 Docker/MySQL 测试库通过 dev.py CI 业务检查。

从 c9781b6 开始，见[功能与操作说明](releases/v1.6.8-stable.md)。无新增迁移，保留 v1.6.4 数据基准。每 60 秒及切回页面同步数据，按当前服务与视图比较，避免重复加载。使用本地模拟数据在 Chrome、Edge、Firefox、Playwright WebKit 验证任务、派单、菜单、改密和照片刷新。Safari 真机尚未验证。

## v1.6.7 Stable 已上线

[Actions 50646319903](https://github.com/edricding/xtermitepest-docker/actions/runs/50646319903) 通过，生产版本两次返回 822369d7494a63a1f8921ead52c0d99ad9158d38。官网和双语预约截图 200，匿名后台 302，匿名服务接口 401。标签交互在本地模拟数据验证，未在生产创建订单。

[多选与虫害类型](releases/v1.6.7-stable.md)。预约继续使用 pest 文本，多个名称用「 · 」连接，自定义名排在最后。旧单未修改选项时保留原文。复选菜单与 Select2 多选共用标签样式，前者仍以复选框为准。

## v1.6.6 Stable 已上线

[Actions 50639306797](https://github.com/edricding/xtermitepest-docker/actions/runs/50639306797) 通过。生产版本两次返回 c4c5205fbfe4d23abe1aab84a75a1c471b5d7cf0。官网与两张预约截图返回 200，匿名后台 302，匿名手册接口 401。自动部署要求备份回读比对和压缩校验通过后才能切换，未单独读取主机日志或备份对象名。

[手册入口、筛选按钮及预约虫害类型](releases/v1.6.6-stable.md)。保留原 pest 文本字段，其他虫害输入框仅用于表单，不另存字段。发布不改变 v1.6.4 Stable 删档测试数据基准。

## v1.6.5 Stable

[首页设置清单](releases/v1.6.5-stable.md)。本地模拟测试覆盖双语、390px 宽度、入口联动和保存冲突恢复。

## v1.6.4 Stable 已上线

[Actions 50626467226](https://github.com/edricding/xtermitepest-docker/actions/runs/50626467226) 通过。生产 version.txt 两次返回 bb7fb1dc776d33e9c2767b0a729aa66972e0a599。按自动部署脚本，切换前须完成数据库备份、回读比对和压缩校验。本次未单独读取主机日志或备份对象名。官网、登录页和两张中英文示例图返回 200，匿名访问后台返回 302，手册接口返回 401。未修改生产账号密码。

[改密页和图文手册发布说明](releases/v1.6.4-stable.md)。管理员与员工共用 #personal，个人改密和管理员重置其他账号密码仍是不同操作。

22 章中英文正文仍由管理员接口提供。新增章节或调整顺序时同步检查 dashboard/js/handbook.js 的分组、步骤标题、示例和配图索引。截图仅用本地模拟数据，按 assets/images/guide/{模块}-{en,zh}.png 保存，禁止使用真实客户或收款资料。运行 node frontend/tests/handbook.cjs，检查手机目录、章节跳转和图片放大。

## v1.6.3 Stable

[导航分组和留言开关](releases/v1.6.3-stable.md)。本地 Chrome 模拟两种角色和中英文官网开关往返，后端 dev.py 覆盖关闭后的接口拒绝。

## v1.6.1 Stable 已上线

[Actions 50585896250](https://github.com/edricding/xtermitepest-docker/actions/runs/50585896250) 通过。生产 version.txt 两次返回 71cc25c054d1a32dd07403b057b5671a3e8b8d71。按部署脚本，激活前必须通过数据库备份回读校验，本次未单独读取主机日志和备份对象名。线上四个 HTML、共享 CSS 和 JS、五个 SVG 与发布提交逐字节一致。官网和登录页 200，匿名后台 302，匿名目录接口 401。

[错误页改版说明](releases/v1.6.1-stable.md)。本地 Chrome 预览覆盖模拟员工访问受限页面、四个独立页面和手机布局。后台和独立页同步更新资源缓存版本。沿用 v1.6.0 自动备份、回读校验和激活失败回退流程，无新增迁移。

## v1.6.0 Stable 已上线

生产由 0d54900 切换至 67fd5e37cabb13ffc7960a277fbd778f860dd0b2。[Actions 50582681747](https://github.com/edricding/xtermitepest-docker/actions/runs/50582681747) 通过。安装前用户提供了预检备份 Verified 记录，重试安装已返回 XT_DEPLOY_READY。新脚本要求再次完成备份回读才能激活，本次未直接读取主机日志中的第二份对象名。无新增迁移。两次核对生产 version.txt 与发布提交一致。官网、双语登录页和可预约时间接口均为 200，匿名后台 302，目录、客户和服务接口匿名均为 401。双角色业务验证见本地测试记录，生产未登录操作。后续常规发布由 main 自动触发，不必重复安装脚本。

## v1.6.0 部署脚本预检

生产数据库预检备份已通过云端回读校验。首次安装未返回完成标记，改为先解析完整远程命令块，隔离备份进程的标准输入，安装后复核脚本摘要，重复运行已安装版本直接返回 XT_DEPLOY_READY。

## v1.6.0 Stable 发布准备

基于 76743d3，权限变化见 docs/permissions.md。上一版 v1.5.1 的镜像归档已下载并核对 GitHub SHA256。生产数据库备份校验通过后再推送 main。

## 员工导航、预约权限和提交反馈

基于 0d54900。员工无账号、客户和预约入口，客户查重及预约写接口只允许管理员，服务接口仅带本人订单联系人。当前任务按未验收筛选，服务记录保留全部本人订单。个人设置复用改密表单。异步提交使用 button-busy.js，保留页面原有加载遮罩。无数据库迁移。隔离 MySQL 的 dev、账号、查重、支出、工资、通知、报表及审计测试通过，Chrome 双角色验证导航及员工 403。改密模拟延迟失败，重复提交只发出一次请求，失败后可重试。dev.py 的临时附件目录退出后清除，浏览器复看测试订单时附件可能返回 503（本地日志 FileNotFoundError），权限与附件读取在临时目录有效期间由集成测试验证。

## v1.5.1 Stable

从 8ce5ef7 开始。登录页顶栏选择器限定为直接子元素，改密弹窗外层透明，成功图标居中。账号提交按钮复用 Boron 加载图标。Chrome 模拟接口测试中英文改密倒计时和跳转，检查桌面弹窗截图，独立测试提交等待及失败恢复。无数据库迁移。

## v1.5.0 Stable 发布准备

起点 c2df184。英文邮件的账号标签统一为 Account。新建账号与重置密码共用的表单去除复选框额外缩进和负边距，给确认密码框预留 8px。Chrome 用实际弹窗模板和 Boron 样式、模拟头像区及数据，在 360 和 1366px 下分别验证两种表单，左边缘误差 0px。无数据库迁移，发布前下载 v1.4.0 镜像并比对 GitHub SHA256 一致。


## 登录与账号邮件

从 908d59e 开始。账号和测试邮件统一使用英文，留言保留原文。登录页可记住邮箱，首次改密撤销旧会话并签发新会话，成功提示 3 秒后进入后台。见 [账号管理](accounts.md)。隔离 MySQL、SMTP 测试收件箱和 accounts_test.py 通过。Chrome 模拟 API 验证英文桌面和中文手机宽度的改密、跳转、记住邮箱、失败登录和取消记忆。未发送外部邮件，未部署。

## GitHub 发布格式调整

从 089c285 开始，已更新线上 v1.4.0 Stable 的标题和正文，回读确认正文与 docs/releases/v1.4.0-stable.md 一致，保留部署标签和镜像附件。开发分支更新发布工作流，模拟 gh 的六项本地检查通过，覆盖三个发布阶段、空正文、旧标题和重复发布。下次合并主分支前需准备新版本号和对应说明。本次未重新部署。

## v1.4.0 生产发布确认（2026-12-19 UTC）

生产 main 与 Release 标签对应 d5b42deb3b98f98ac675b500c3a5ec65943db3ae。Actions 50456166279 的 test、release 均通过。上个版本 53637a2。发布前 06:45:30 完成 MySQL 一致性转储、压缩测试、GCS 回读比对和主机脚本备份，未执行恢复演练。迁移至 0025，客户电话与邮箱回填和运行时规则差异为零。公网版本匹配，登录页和留言配置 200，匿名访问手册、日志、留言管理和目录 API 均 401。22 章手册版本 v1.4.0。

主机文件 SHA-256 比对一致，仅新增一条监控 cron。06:51 手工检查成功，06:55:01 自动采样成功，活动异常与待发队列均为空。空批次投递测试通过。未在生产触发真实故障或发送测试邮件。隔离库以模拟验证码和邮件服务验证留言写入、管理员通知及系统审计。文档回填仅推开发分支，勿用同一版本号再次触发 main 发布。

## v1.4.0 发布前验证（2026-12-19）

从 7105f76 汇总发布。Chrome 隔离库测试启用 XT_CI_KEEP_FILES=1，保留模拟归档至测试结束。扩展 frontend/tests/v1-smoke.cjs，覆盖留言、日志、手册管理员访问及员工 403。1366×768 和 390×844 共 143 项通过。另验中英文官网表单高度与提交限制、双语手册搜索跳转、监控通知、日志详情、留言处理、建档及重复关联。两条测试留言只关联一个客户。未发送真实客户邮件。生产发布前已对旧版 25 张表执行 mysqldump、gzip 校验及私有桶上传回读比对。主机监控部署步骤见 docs/notifications.md。

## 管理员操作手册（2026-12-19）

从 `6a0b427` 在 feature/customers 增加管理员手册。backend/handbook.json 每章 steps 第一对为标题，后续为操作段落，顺序为中文、英文。每次功能变更在同一提交更新两种语言，新增功能核对目录分组、链接和搜索。CI 取 RELEASE_TITLE 首字段生成镜像内 handbook.version，校验一致性。未注入版本的本地构建显示开发版。

验证记录：隔离 MySQL 两次迁移、七组后端测试、Node 双语章节和搜索模拟、JS 语法通过。模拟发布镜像读出 v1.4.0，未更改 RELEASE_TITLE。未做浏览器视觉验收或生产部署。

## 2026-12-19 主机监控

起点 `fcef7a7c1490bfae8987a74ad4320e8a2812d765`，分支 `feature/customers`。主机采样，API 事务投递管理员通知，沿用现有表，无新增 HTTP 接口。详见 [部署和回滚](notifications.md)。隔离 MySQL 运行两遍迁移与七组回归，Linux 模拟测试覆盖阈值、离线重放、监控间断和备份时效，断网容器模拟上传失败、恢复及未到期跳过。CI 增加脚本语法及主机测试。未部署，未进行真实 VM 故障演练或浏览器验收。

## 2026-12-19 客户查重和操作日志复核

从干净且与远端一致的 `feature/customers` 分支 `dd41abf6b87385187d3157231cd75ce21edaa5f8` 开始，复核 `733483a..dd41abf`。修复邮箱重音误匹配、标准化后超长、非 ASCII 电话数字、日志日期上限、详情重试和关闭后的响应覆盖。审计字段新增启动检查。没有新增迁移、接口或事件，沿用现有 CI。

隔离 MySQL 8.4 临时库从 schema 执行至 0025，再执行一次迁移。accounts、customer_duplicates、expenses、payroll、notifications、reports、audit 七组串行通过，审计测试主动注入的写入异常用于验证回滚。Python 编译、非 vendor JS 语法、Node 模拟弹窗重试及迟到响应、git diff --check 通过。未复跑真实浏览器与 v1-smoke，旧样例归档 503 仍待独立验证。未合并或发布。

## 管理员操作日志 Audit logs（2026-12-19）

起点 `7a3254d840850be674d6198ec5f77a76521451eb`，分支 `feature/customers`，开工干净并与远端一致。按本次用户要求不改根目录 `RELEASE_TITLE`（仍为 `v1.4.0 · 客户重复建档检测与留言关联`），未合并 main、未部署、未推送发布标签或创建 Release。新增迁移 `0025_audit_logs.sql`、公共 `backend/audit.py`、`backend/audit_test.py`、独立只读页面 `frontend/public/dashboard/js/audit-logs.js`，并把记录接入账号、客户（含重复确认）、留言、服务/初检/签署/验收、发票/收退款/作废、库存/自动出库回补、支出、工资、全部设置实际写入口。AGENTS 已要求以后每条重要业务写入先评估并接入审计；表、字段白名单、事件、未覆盖原因、接入步骤及外部副作用边界见[操作日志](audit-logs.md)。

`audit_logs` 不设业务/账号外键，保存 UTC 时间、操作者姓名/员工编号/角色/头像快照、模块/动作、对象类型/编号/标签、英中摘要、白名单 JSON before/after、可选原因和请求 correlation；普通索引覆盖时间倒序、员工、模块/动作、对象及关联 ID。`audit.record` 用真实登录 `actor` ID 回查账号快照，只有明确自动事件用 System；客户签署操作者仍是触发员工，after 另记实际签署人和 `customer` 身份。字段采用正向白名单递归投影，未知键直接丢弃，不是先写整个对象再删除敏感键；备注只记存在/变化布尔，密码事件只记布尔/目标元数据，银行只记末 4 位，SMTP 凭据只记“更新”，敏感嵌套、图片/PDF/URL/令牌/哈希/请求原文被排除。更新同时提供两侧时只保存实际变化；幂等重放和无变化更新不追加。所有事件与原业务同连接同事务，审计插入失败连同业务回滚；外部 SMTP/归档已产生且不可回滚时明确记录边界，不重发或假装成功。同请求事件共享服务端 correlation，测试验证发票 `created` 与自动 `stock_issued` 的操作者、关联 ID 和发票 ID 对应。

API `GET /api/audit-logs`、`GET /api/audit-logs/<id>` 只读且仅管理员，匿名 401、普通员工 403，响应 private/no-store，无修改/删除/清空或业务写接口。服务端参数化关键字、员工快照 ID、模块多选、动作多选、日期范围和默认 `occurred_at DESC,id DESC`；`limit` 仅 20/50/100，默认 20，真实 `COUNT + LIMIT/OFFSET`，不加载全量到浏览器。`from/to` 将 Adelaide 当地自然日转换 UTC 半开区间，`zoneinfo` 正确处理夏令时。前端为管理员专属侧栏 **Audit logs / 操作日志**、Boron/Select2 多选/Flatpickr/原有表格分页与 `editor` 弹窗；眼睛才取详情并显示操作时间、真实操作人、模块/动作、对象、原因、关联号和 `Field | Before | After` 表，金额为 AUD，备注/银行卡脱敏。筛选同步 URL、序号+AbortController 防迟到覆盖，离页销毁控件与请求；桌面固定列宽，窄容器表格内部滚动，手机卡片和单列筛选。

最终验证：在全新一次性 Docker MySQL 8.4、临时归档目录重建 API/web，`migrate.py` 连续两次成功，第二轮无新迁移；按 release.yml 顺序 `dev.py`、`accounts_test.py`、`customer_duplicates_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py`、`audit_test.py` 全部退出 0。最终 329 条隔离日志覆盖九模块：accounts 74、customers 23、enquiries 9、services 58、invoices 32、inventory 24、expenses 43、payroll 60、settings 6；已产生所有实际动作（商品通用 `stock_adjusted` 仅保留回退，当前无手工调整接口）。新审计测试验证权限、白名单/嵌套脱敏、审计插入失败业务回滚、SMTP 失败账号与草稿日志共同回滚、无变化/重放抑制、删除员工后旧快照/筛选、多模块/动作、20/50/100 分页与倒序、Adelaide DST 日界、发票/库存关联，并扫描所有已保存 before/after 无黑名单键或本轮测试密码、客户备注、完整银行号。

另在带数据的临时库移除 0025 记录并删审计表后重跑迁移，只应用 `0025`，既有 8 个账号、4 个客户计数未变、审计表为空且 `actor_avatar` 列存在；再次迁移无操作，旧库升级路径通过。Edge（playwright-core 1.55）真实登录+隔离 API：英文/中文 1440 桌面和 390px 手机通过管理员侧栏/路由、关键词/员工/模块/动作多选/日期/清空、翻页与 20/50/100、眼睛详情字段与脱敏、中英字段摘要、无横向溢出；详情“打开对象”实测从客户更新日志进入客户档案、从发票收款日志进入发票详情。临时创建的真实 Staff 账号没有 Audit logs 导航，直访 `#audit-logs` 无权，列表/详情 API 均 403，匿名 API 401；验证后删除临时账号。未调用生产、真实客户、真实 SMTP/GCS，未验证其他浏览器/真机或生产旧库；本次为开发分支提交，不等同上线。

## 客户重复建档检测与留言关联（2026-12-19）

起点 `733483a6ba0c36f0174f3c97bd7ff0c16e719a7b`（`Keep enquiry textareas full width with a three-line minimum`），开工工作区干净并与远端一致。`RELEASE_TITLE` 按新增功能升至 `v1.4.0 · 客户重复建档检测与留言关联`，未发布。新增 `customer_duplicates.py`、五个加法迁移 `0020` 至 `0024`、`customer_duplicates_test.py`、前端 `customer-duplicates.js` 及客户 Modal 接线；未改生产、权限原则、既有客户/订单/发票/报告关联或历史迁移，未合并 main。完整设计与接口见[客户重复建档](customer-duplicates.md)，上线步骤见[运维](operations.md)。

业务规则：原始电话/邮箱保留供展示，标准化列只用于查询。邮箱 trim + 小写、空值为 NULL；电话忽略空格、括号、点、连字符，澳大利亚手机 `0433…/+61…/0061…` 归一为 `+61433123456`，固定电话 `(08)…/+61…` 归一为 `+61871234567`，并兼容 13/1300/1800；无效短值不参与、非澳国际号码保守归一，不新增拒绝输入的限制。手机或邮箱任一相同即匹配，多个匹配全返回并标注电话/邮箱命中；姓名、地址不参与，编辑排除自身。普通索引不是唯一索引。旧数据由 SQL 回填（`0021` 单个 CTE UPDATE），Python 与 SQL 对手机/邮箱同规则。

后端重复检测 `POST /api/customers/duplicate-check` 需要登录，返回匹配客户原始字段与 15 分钟一次性挑战。客户创建/编辑在 `xt-customer-write` MySQL 命名锁内开启事务、重新查询并校验挑战：绑定操作人、动作、编辑目标、原始 trim 后电话/邮箱、标准化值与整组匹配摘要；有匹配但无有效挑战 409 `duplicate_customers` 并带最新匹配和新挑战，有效挑战缺/空白/超长原因 400，重放、他人、过期、仅改格式或新匹配均拒绝。合法原因最多 500 字，同事务写客户/标准化值、标记挑战已用并追加 `customer_duplicate_confirmations`（客户、动作、操作人、原因、时间、匹配 ID JSON）。普通员工和管理员均可确认建档；未登录401，无自动永久绕过。`POST /api/enquiries/{id}/link` 仅管理员，`confirm:"yes"` 且目标必须为当前匹配，同锁事务和留言行锁，只改 `enquiries.customer_id`，不改客户资料、handled/time/by 或 delivery，重复及并发关联失败返回409。新增表只存令牌 SHA-256，不存明文；响应 private,no-store，参数化 SQL。

前端所有写客户入口仍经 `persistCustomer`：Customers 新增、Dashboard 快捷新增、客户留言一键预填和编辑。客户 Modal 内电话/邮箱约 400ms debounce，序号+AbortController 防旧响应覆盖，输入变化立即移除旧警告/原因/确认；警告展示匹配头像、原始名称/电话/邮箱/地址、电话匹配/邮箱匹配标签和带眼睛的查看链接（新标签）。普通/留言新建显示 Create anyway、编辑显示 Save anyway，需原因二次确认后才提交绑定的一次性令牌；主保存按钮在检测中/未确认匹配时禁用，服务端409更新列表并要求再次确认。留言每个匹配另有 Link existing customer → 确认关联；成功后留言行眼睛可进入客户档案，不改变处理状态。开发中隔离测试抓到并修复两处问题：编辑排除自身最初因 SQL OR/AND 优先级错误被自身命中；前端 `change` 在点击警告时重画区域导致首次点击链接/按钮被吞，现仅在实际标识值变化时重排、保留可点击性。

2026-12-19 在全新一次性 Docker MySQL 8.4（临时归档目录）执行两次 `migrate.py`，`0001` 至 `0024` 各一次；`dev.py`、`accounts_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py`、新 `customer_duplicates_test.py` 全部 PASS。新测试覆盖标准化、匿名/两员工/管理员、手机/邮箱/两个不同客户命中、空邮箱、编辑排除自身、无令牌/原因/重放/过期/他人及仅改格式拒绝、确认后审计、确认后新增匹配再确认、并发未确认创建和两枚有效挑战创建仅一条、留言匹配/非匹配/已关联拒绝、客户与处理/投递状态不变、两管理员并发关联仅一个成功、新建留言客户同事务及清理。旧库到 `0019` 的独立临时库插入 6 条合成旧客户再执行 `0020` 至 `0024`，原始字段逐项不变，Python 与 SQL 标准化一致，普通索引非唯一，新审计表空；未在生产库尝试。

Edge 159 / playwright-core 1.55：管理员真实登录+真实隔离 API，英文 1366 桌面通过约 375ms debounce、警告详情/头像/眼睛新标签打开、空白原因错误、确认新建并保留所选头像、Dashboard 两不同匹配、编辑排除自身和 Save anyway、Cancel 不新增、修改手机清除旧确认并按新匹配确认、迟到旧响应不覆盖新响应、检测网络失败可重试或交服务端；中文 390/375 通过两匹配警告无横向溢出、仍然新建/仍然保存/确认并保存、编辑取消；中文留言预填立即检测、Link existing customer 二次确认后关联、页面跳转和客户/处理/投递状态不变，以及仍然新建填写原因后将新客户与留言同事务关联。最终从工作树重建 API/web 镜像的新库按 CI 顺序复跑迁移两次及 `dev.py`、`accounts_test.py`、`customer_duplicates_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py` 全部 PASS。既有通用 `v1-smoke.cjs` 另跑 344 项，仅 3 个 `dev.py` 合成旧服务引用已删除测试临时归档时本既有归档层返回 503，非本功能接口或前端回归；未把它记为全绿。真实 GCS、生产旧库/备份恢复、真实客户数据和其他浏览器/真机未验证，不把开发分支验证当作生产上线。

## 留言框尺寸（起点 f902e10）

官网留言框宽度跟随容器，仅允许纵向调整，最小高度为三行加内边距及边框。Edge 测试容器宽 260px 和 500px 时宽度均匹配。无接口或数据变化。

每次发布前更新根目录 RELEASE_TITLE，标题只写版本号和阶段，例如 v1.4.0 Stable（可选 Alpha、Beta、Stable）。在 docs/releases/v1.4.0-stable.md 这样的对应文件中写明功能变化、使用方法和注意事项，文件名中的阶段用小写。发布流程将正文用作 Release notes，Alpha 和 Beta 标为预发布。新增功能升次版本，修复升修订号，重大升级升主版本。保留 deploy-<SHA> 标签和镜像命名。


## 客户留言（2026-12-19）

起点 53637a2。官网和日历留言先提交数据库及管理员通知，再投递内部邮件。已读不代表已处理。建档带入留言作为备注，缺少地址时补齐后保存。隔离 MySQL 已验证 0019、邮件失败、越权、处理与撤销、重复建档和通知状态。Node 模拟验证列表转义与预填。上线前备份，部署时运行迁移，回滚保留新表。历史邮件不会自动导入。

## 后台滚动条（起点 b4cb60a）

后台页面复用官网 scrollbar.js 和 scrollbar.css，弹窗打开和打印时隐藏背景轨道。嵌套区域用 dashboard/css/scrollbars.css 统一纵横滚动条，保留 Bootstrap、Select2 和触屏滚动行为。Firefox 使用细滚动条配色，高对比度模式跟随系统。Edge 隔离页面加载实际 Boron 和项目 CSS，侧栏、弹窗、文本框纵向及表格横向均滚动 45px，滑块为 #f2a33c。未改接口和数据。

## 官网滚动条（起点 cada19e）

八个公开 HTML 入口共用 assets/css/scrollbar.css 和 assets/js/scrollbar.js。主页面、留言弹窗、留言文本框及首次改密窗口各自计算滚动位置。仅增强显示和拖动，保留浏览器滚动容器和键盘操作。无数据库、后台或服务器配置变更。

## 留言弹窗滚动条（2026-12-19，起点 d7583a9）

联系区和日历共用自定义滚动条。固定顶部标签及关闭按钮，滚动区保留浏览器触控、滚轮和键盘行为。ResizeObserver 负责表单校验、Google 验证组件和窗口尺寸变化后的滑块同步。无 API 或数据库变化。Node 检查通过，模拟测试覆盖拖动、比例、滚轮和自动隐藏。

## 日历留言（2026-12-19，起点 219782e）

日历和联系区共用官网标题与留言弹窗。按所选公历日期和页面语言生成可编辑的询问，按日期暂存草稿，仅限当前页面，发送成功后清空。不创建预约。称呼和电话必填，邮箱选填，未提供时官方模板改为电话回拨，验证要求不变。无需迁移。

## 官网留言（2026-12-19，起点 74d3f07）

中英文联系区打开留言弹窗，日历短信入口不变。复用官方邮件模板、内部收件箱和 SMTP。验证配置独立于 site，避免进入设置或发票响应。无需迁移。隔离测试覆盖必填、错误主机、无效验证、收件地址固定和 HTML 转义。实测 Google 图片挑战挂载于 body，不能用 showModal 遮住挑战。使用固定定位弹窗和 inert 禁用背景。生产 0116b8c 已通过 [CI](https://github.com/edricding/xtermitepest-docker/actions/runs/50336020066)。线上实测图片题、验证码通过后启用按钮、提交一次测试留言并收到 SMTP 接受回执。未检查收件箱。回滚到 dc9e535 可恢复短信入口，保留配置。

## 邮件设置（2026-12-18）

V1.1.0 基础版 60ce53c 已通过 [CI](https://github.com/edricding/xtermitepest-docker/actions/runs/50281692065) 并核对生产版本。Gmail 认证通过，官方模板测试邮件已获 SMTP 接受，未核对收件箱。未重置真实账号。服务器保留受限的 pre-mail 环境备份。

dc9e535 已通过 [完整测试和发布](https://github.com/edricding/xtermitepest-docker/actions/runs/50300236609)，生产 version.txt 一致。匿名读取设置和发送测试邮件均返回 401，官网只返回 company 和 modules。隔离 MySQL 账号测试通过。未更改生产邮箱凭据。

该版本支持管理员自助切换 SMTP，沿用 settings.site，无需迁移。保存时验证登录，发件别名需另发测试邮件确认。权限、加密、恢复和回滚见 [账号与邮件](accounts.md)。域名邮箱暂缓。

## V1.0.0 生产发布（2026-12-18 UTC）

生产版本为 `c4dc45efdf43162ca00e8f7cbb1f7ac01af4913e`，上一版本为 `65fb369`。[GitHub Actions](https://github.com/edricding/xtermitepest-docker/actions/runs/50254786580) 测试及镜像发布成功。官网和后台业务模块已上线，本文下方早期的未部署描述保留作历史记录。

- 先暂停自动更新，在 VM 的 /opt/xt/pre-v1-<UTC时间>/ 保存原配置、版本标记和 SQL 压缩包。备份时间为 08:12:25 UTC。私有桶 backups/pre-v1/ 下的独立副本与本地逐字节一致。临时验证库恢复成功，原有两条账号记录，订单和发票均为空。验证库已清理。配置备份含敏感环境文件，只保留在受限目录。
- 核对四个文件的 SHA-256，更新 images.yml、xt.conf、deploy.sh 和 xt-cron。通过 Nginx 检查后应用 0002 至 0018，只替换 api、web，保留 MySQL 容器及卷。确认 18 条迁移、两个账号、三个视图和站点配置。自动发布已恢复，.previous 指向上一版。回退前核查新增数据和待改密账号，镜像回退不会还原数据库。
- cron 处于活动状态，已安装每五分钟的通知检查，手动执行成功。API 容器读取 GCS 备份并核对 SHA-256。外部 HTTPS 验证中英文官网、登录、公开设置和日历返回 200，匿名后台重定向至登录页，受保护的业务接口返回 401，无效 PDF 令牌和缺失页面返回 404。
- SMTP 未配置，临时密码邮件不可用。未代用户登录、修改银行资料、创建生产单据或上传测试照片。下一步按 TODO 完成实际业务验收。生产部署继续以 deploy-完整哈希的 GitHub Release 为准，v1.0.0 仅为 Git 标签，不要用无镜像的普通 Release 覆盖 latest。

## 早期开发记录

已上线登录、退出、MySQL 会话与账号管理。生产使用悉尼 xt-web、Docker、Nginx 和 MySQL。GitHub Actions 首次通过的版本为 5639aee。生产每 3 分钟检查公开 Release。

Customers 已在开发分支接入 MySQL，旧浏览器客户资料保留在原位置，未自动导入。

开发分支已接入订单、派单、改期、跟进链、验收文字和公开档期。沿用现有 services、final_reviews、sequences，无新增迁移。旧浏览器订单保留，不导入。

开发分支已接入初检、签名、单页 PDF、事前及事后照片。见 [服务归档](service-archive.md)。迁移 0002 新增归档指针。生产配置使用私有 GCS，本地 Docker 使用文件目录。尚未部署和实测真实桶。库存和发票已接入 MySQL 与同一归档服务，见 [发票与库存](invoice-inventory.md)。公司、银行和官网设置已接入 MySQL，见[设置与上线核对](settings.md)。私有桶已有数据库备份和静态资源归档。

Windows 本机已安装 Docker Desktop 与 WSL。2026-12-17 已通过容器重建、MySQL 持久化、迁移、上传和导出目录读写验证。Edge 在 http://localhost:8080/login.html 登录成功，退出后会话失效。参见 operations.md 和 TODO.md。

开发分支已接入新签初检报告和新开发票的二维码。Poppler 渲染与 ZXing 解码测试、临时 MySQL 匿名读取及作废测试通过。未上线，真实 GCS 与外网手机扫码待验证。详见 [服务归档](service-archive.md)。

开发分支已限制员工订单、账单、库存及附件范围，改派、收款、作废限管理员。初检和发票同事务写逐行明细，迁移 0005、0006 补历史数据。见 [权限](permissions.md)、[数据表](database.md) 与 [部署](operations.md)。未部署生产。

新增 [AI 交接指南](../AI_HANDOFF.md)，包含分支核对、业务流程、隔离测试和复查清单。已修正旧版逾期规则。

开发分支已接入站内系统通知，见[站内通知](notifications.md)。登录后台的铃铛改为 Boron 通知菜单，显示未读角标、最近 5 条及全部已读；新增 Notifications 页面，支持本人范围的服务端分页、关键词、类型多选、已读/未读、待处理/已解除/信息通知、阿德莱德接收日期范围和行内操作。五类事件包括新订单指派、初检已签署、需要跟进、发票逾期、库存不足；管理员和员工都只读自己的副本。迁移 0007 至 0009 只增列和索引，复用 notifications 表并保留旧行，未修改已执行迁移。

通知与业务同一事务写入，按事件版本和用户唯一键去重；已读与解除分开，逾期提醒本身不执行收款、作废、回补或计价。逾期、待处理与低库存补偿使用轻量 `notifications.py check` 和 MySQL 咨询锁，开发 Compose 自带 scheduler，生产仅提供 `server/xt-cron` 每 5 分钟配置，需上线时人工同步。库存新增/编辑弹窗增加可选消耗品预警数量，通知可定位到对应库存商品。2026-12-17 已在独立临时 MySQL/上传目录的本地 Docker 环境通过空库迁移两次、模拟旧库 `0006` 升至 `0009` 且保留旧行、原有 `dev.py`、`notifications_test.py` 及 Headless Edge 桌面/390px 中英文验收；未部署生产，真实 VM cron、实体手机和生产库待上线验收。

复查 acf86ab 至 319c623 的通知改动后，已修复收款并发误报、过期通知跳转、筛选与刷新、生产 cron 项目定位。独立 MySQL 升级和回归、Edge 模拟通知页面验证通过。详见[通知复查](notifications.md)。未上线，未改生产数据。

登录失败已改为登录表单内提示，移除了浏览器 alert 和旧的本地预览提示。401、429、网络异常和 5xx 分别显示中英文通用提示；保留邮箱输入、清除旧错误、提交期间禁用重复提交，登录限流和会话机制未改。已用隔离栈和 Edge 验证真实 401、模拟 429/500/断网及桌面/390px 布局。

已新增独立的 403、404、500 和 Coming Soon 静态品牌页面，支持中英文和桌面/390px 布局；Dashboard 未知 hash/无效嵌套路由显示 404 内容，员工访问管理员库存/设置页面显示 403 内容并保留原 hash。Nginx 在本地和生产配置中为真实 HTML 错误设置 403/404/500 状态页，API/PDF 失败的 Nginx 代理由 JSON 503 返回，不替换 Flask 的 401/403/404/500，也不改变未登录后台跳转登录页。详见[错误页面](error-pages.md)。

账号管理已接入服务端随机临时密码、SMTP 邮件、首次登录强制改密及 Boron 账号表单。新建/重置默认不显示密码，邮件发出后提交事务，数据库仅保存 scrypt 哈希并设置 `must_change_password`；用户用临时密码登录会弹出重设窗口，改密前受保护 API 在服务端返回 `password_change_required`。自定义密码前后端校验 12 至 128 字符、非全空白和二次一致；角色只允许 Staff，普通员工只保留本人改密。迁移 `0010` 增加该标志，CI 新增 `accounts_test.py`。已用隔离 MySQL、本地测试 SMTP 收件器和 Edge 完成桌面/390px 中英文验收，详见[账号管理](accounts.md)。未接真实发件邮箱、未部署生产。

## 2026-12-18 账号与错误页复核

开发分支已拒绝复用临时密码，限制明文 SMTP 仅用于回环地址。生产 Nginx 登录限流返回 429。后台单独处理 401 时需显式保留 403、404、500 错误页映射，避免覆盖上级配置。

临时 MySQL 账号和通知测试通过。Edge 模拟接口验证了中英文登录提示、首次改密提示，本地 Nginx 验证了缺页、预告页和上游不可用。未部署，发布前需配置并实测 SMTP，未配置时默认发信流程会回滚。

## 2026-12-18 日常经营支出（Expenses）

管理员后台新增 Finance → Expenses / 财务管理 → 支出（`#expenses`），支持新增、查看、修改、带原因永久作废、服务端筛选/分页 10 条和完整匹配结果汇总（排除作废，按发生日期口径）。普通员工无菜单，SPA 路径显示 403，所有支出接口、汇总和凭证接口服务端仅允许管理员。

复用现有 `expenses` 表，迁移 `0011` 加审计/版本/幂等/软作废和私有凭证元数据，`0012` 增加只读 `expense_finance_read` 视图；不改旧迁移。金额以 `Decimal` 解析、整数澳分保存且必须为正；支付日期空即未付，不推断部分付款/GST/折旧/工资/利润。可选单张凭证支持经 Pillow 验证的 JPEG/PNG/WebP 和经 `pypdf` 严格检查且拒绝主动内容的 PDF，随机对象键存现有私有存储的 `expenses/年/月/支出ID/`；不暴露公开路由。写入使用版本锁、创建幂等键和作废状态检查，冲突 409；上传失败回滚。详见[日常经营支出](expenses.md)。

2026-12-18 已在隔离 MySQL/临时上传目录回归：新库 `0001` 至 `0012` 两次、`0010` 带旧合成支出的升级保留行；`expenses_test.py` 覆盖金额/日期/关联、汇总、并发编辑/作废/重放、图片/PDF/伪造/主动内容/超限/存储失败、权限、分页筛选、独立 SQL/视图对账及库存/发票/支付账本不变；Edge 中英文桌面和 390px 覆盖空态、表单及日期控件、错误/409、刷新、筛选清空/翻页、私有预览下载和员工直访 403。真实 GCS、生产部署/回滚和其他浏览器未测，未见真实客户数据或线上令牌。

## 2026-12-18 支出管理复核

从 73bb354 复查 b87ce8f。补强支出凭证及日期校验，统一列表状态圆点，避免异步保存关闭后来打开的弹窗。使用临时 MySQL 8.4 和本地临时归档，迁移运行两次，dev.py、账号、支出、通知集成测试均通过。Node 验证中英文表格渲染、作废操作限制和日期边界。本轮未复测真实浏览器慢上传、旧库升级和 GCS。无需额外迁移，回退本轮应用可用 b87ce8f。

## 2026-12-18 第三阶段收退款管理

起点 8e8e253。开发分支增加管理员 Finance 下的收退款流水、发票详情分次登记与确认。收齐时解除逾期提醒。退款不自动调整库存，净收款未归零禁止作废。业务方已确认三项规则，开票及快捷收齐也仅允许现金或银行转账，参见 [收付规则和后续工资接口](payments.md)。

一次性 MySQL 8.4 和本地 Docker 镜像执行 migrate.py 两次、dev.py、accounts_test.py、expenses_test.py 和 notifications_test.py。dev.py 用合成发票核对权限、部分收款、余额冲突、重试、超额退款、清账后作废、库存及 11 条跨页对账。Edge 使用真实本地 API 测试英文桌面和中文手机宽度下的流水、退款确认和历史跳转。没有真实资金流转、云端部署或生产旧账对账。

## 2026-12-18 第四阶段 A 管理员工资（Payroll）

起点 `74adfc4d72662c958e0bcfc0abaf685ca3d8dfef`。管理员 Finance 新增 Payroll / 工资管理，与 Payments & refunds、Expenses 并列；普通员工无菜单，`#payroll` 和全部工资/凭证 API 服务端拒绝。开发前一次性确认：自定义周期且有效工资不重叠；可单独加不占工资周期的单日奖金；固定金额或工时 × 时薪；支持基本工资、加班费、奖金、佣金、补贴、扣款、其他收入调整；费用按周期结束日归属；已付锁定，负数冲销后重录；支付方式、可选参考号和单张私有凭证；管理员可领薪并自行确认。

新增迁移 `0014` 至 `0018`：独立 `payroll_records`、`payroll_items`、`payroll_adjustments` 及只读 `payroll_cost_read`、`payroll_cashflow_read`。后端 `payroll.py` 用员工行锁/周期交叠检查、状态与版本检查、创建幂等键、单笔冲销唯一和 `Decimal` 半入重算；实付按付款日存现金流，冲销不删除原支付，工资费用与原记录负数调整相抵。私有凭证复用严格图片/PDF 验证和归档，对象键为 `payroll/YYYY/MM/{工资ID}/随机文件`。不写入 expenses、客户 payments、发票、库存或通知，不调用银行。

前端 `payroll.js` 增加中英文 Boron 工资列表、汇总卡、搜索/员工/周期/多状态筛选、清空与服务端分页；固定/工时实时预览只作显示，提交字段由后端重算。Modal 可选择员工、周期、计薪和各组成；确认支付二次展示并记录实付日、方式、参考号和可选凭证；详情显示快照、组成、审计和私有预览下载；已冲销/作废可重新录入为新草稿。状态沿用彩色圆点文字，操作使用左对齐 Tabler 图标，移动宽度采用卡片布局。

2026-12-18 在一次性隔离 MySQL 8.4、临时上传目录和本地 Docker API 实测：最终全新栈按 CI 顺序运行两次 `migrate.py`（`0001` 至 `0018`）、`dev.py`、`accounts_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py` 全部通过；另把带现有数据的 `0013` 库降回旧结构后重跑迁移，12 张旧表校验和全部保持不变、`0014` 至 `0018` 只执行一次、工资三表为空、两视图可读。`payroll_test.py` 覆盖两名员工/两个月多种自定义周期、固定与工时 `2.50×20.05=50.13`、`1.33×20.05=26.67`、全部组成、重叠/重复拒绝和单日奖金、两窗口并发编辑与并发确认只有一方成功、并发重叠新建只有一条写入、同一 requestId 并发重试只有一条记录、重复支付 409、已付无痕改删拒绝、负数冲销/重录、PNG/PDF/伪造/主动内容/超限/存储失败回滚、改名停用快照、23 条跨月分页/搜索/多状态/汇总独立 SQL 与两视图对账、匿名/两员工/伪造 employeeId/猜 ID/直链凭证拒绝，以及 expenses、payments、发票、商品、库存流水和账本不变。真实 Edge 桌面英文覆盖空态、加载/错误重试、筛选/翻页、实时预览、新建/编辑、支付双击只发一个请求、私有凭证取回、已付锁定、冲销与预填重录、刷新持久化；中文 390px 覆盖列表卡片、单日奖金弹窗滚动、新建和详情。未测真实 GCS、生产部署/回滚、真实银行、自动报税/养老金、工资单 PDF、利润统计或财务 Dashboard。

## 2026-12-18 工资管理复核

复查 74adfc4 至 935a7a3，修复已删除员工历史筛选与草稿选择、停用员工重录入口、状态多选清空和详情一致性。补测账号删除、非规范员工 ID、重复付款字段。无新增迁移。隔离 Docker MySQL 8.4 运行 migrate.py 两次及 dev.py、accounts_test.py、expenses_test.py、payroll_test.py、notifications_test.py 均通过。Edge 通过本地 API 复核英文 1366px 和中文 390px 的历史筛选、原员工选中及状态复位。未重新演练生产旧库升级、真实 GCS 或生产部署。

## 第四阶段 B 财务统计后端

起点 718c68f。已确认开票日计收入、退款与作废在发生时冲减，采购金额单列，未记录采购付款不扣现金。后端和 CI 已完成，见[财务报表](financial-reports.md)和[前端任务](finance-frontend-task.md)。本地新建 Docker 镜像和一次性 MySQL 8.4，迁移运行两遍，dev.py、账号、支出、工资、通知及 reports_test.py 均通过。跨月样例已逐项对账，含两个普通员工和匿名拒绝、夏令时、逾期余额、数据版本变化、跨页合计。没有部署、连接真实账本或进行生产规模压测。发布仅需现有 0018 完整环境和新 API 镜像，回退应用前同步下线依赖报表的前端。

## 2026-12-18 第四阶段 B 财务概览与报表前端

起点 `fdbe7d8`。只开发管理员 Finance 的 Financial overview / 财务概览（`#finance-overview`）与 Financial reports / 财务报表（`#finance-reports`）及既有只读 API 联调，不改后端计算、数据库、权限或写业务。Finance 子导航现为概览、报表、收款与退款、支出、工资；原三页保留。普通员工无菜单，直访显示 403 且不发财务请求；匿名被拒。详见[财务前端](finance-frontend.md)。

概览按“日期与实际范围 → 利润主区和期末应收 → 月度混合图与费用分类环形图 → 收入成本构成与独立现金区”的层级设计。混合图使用净收入、经营成本和经营利润，保留负值与零轴；环图只读 expenseCategories；现金区显示实际收款、退款、净收款、日常支出付款、工资实际支付、已记录净现金变动，明确未含库存采购付款，采购额独立展示。每项金额和后端构成入口可点击到报表。

报表显示后端期间合计、指标选择后的月度区域图/后端月度表、费用分类横条，并从卡片、月度点或类别进入带版本校验的有符号来源流水；支持服务端每页 10 条及页码。URL 保存日期、探索指标、明细指标/月份/类别/页码和内部返回路径，刷新和浏览器后退可恢复；无敏感金额缓存。慢请求序号防覆盖，明细 409 关闭旧表并刷新汇总，400/401/403/422/网络与图表组件失败均有独立状态与重试。

复用本机 Boron 的 Overview 卡头/指标层级、Mixed/Column/Bar/Area/Pie 示例配置、发票表格与分页布局，并保持现有 Orange/Boron/Tabler/Select2/Flatpickr。仅复制 MIT ApexCharts 3.51.0 原文件到现有 vendor，按路由动态加载，离页销毁图表和日期控件；未复制整套商业模板、不改 vendor、不用 CDN。两个设计技能用于层级、留白、数字排版、减少装饰和响应式自查。

2026-12-18 最终隔离栈（Docker MySQL 8.4，现有 `0018`，无新迁移）两次 `migrate.py`，按 CI 顺序 `dev.py`、`accounts_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py` 全部通过。以可回滚合成的 reports 样例在隔离库真实联调：合计 `$150/$25/$125/$65/$60`、利润率 `40%`、未收/逾期各 `$60`、净现金变动 `$18`、采购 `$300`、12 月经营利润 `-$198` 与 null 利润率、28 条明细 3 页、fuel 12 条第二页 2 条及合计 `$12` 全部与独立 API/任务书一致。Edge 实际验证预设/自定义与 60 月限制、跨年空月、空态、刷新/后退、卡片/混合图/环图/月点/月表下钻、错误重试、真实 409 后刷新、权限、Apex 资源失败局部重试、中英文 1440/1024/390、无横向溢出/重复图表/普通交互控制台错误；极长金额用浏览器拦截的模拟 summary 响应做显示压力测试，不是生产或真实大额账本。未测生产规模/部署、其他浏览器、真实屏幕阅读器、真实云端；未加导出。

## 财务前端复核（2026-12-18）

从 `fdbe7d8` 复核到 `010f916`。概览的打开报表入口沿用已加载的起止日期和返回路径。自定义日期选完两端才切换预设，取消选择恢复原范围。打开流水时定位到明细区，过期请求解析失败不再覆盖新结果。ApexCharts 异步渲染失败时保留金额和重试入口。金额按整数澳分拆分显示，避免大额除以 100 时丢分，空值不显示为零。

本地临时 MySQL 8.4 两次迁移，dev、accounts、expenses、payroll、notifications、reports 集成测试通过。Edge 中英文桌面和 390px 使用真实登录和财务接口，其他启动请求 services、ledger 使用空夹具。验证跨月经营利润 $60.00、三张概览图、日期传递和后退、燃油 $12.00 的两页 10+2 条、页面宽度和最大安全整数格式。另模拟明细 409 验证关闭旧明细并刷新。未连接生产。

## 2026-12-18 V1.0 上线前前端质量检查

起点 `6c4068486e3eee85815f42fa741680df8c5cca55`，工作区干净，与远端一致。只做前端质量门禁与必要修复，未改后端、权限、财务算法、库结构或迁移，未合并/推送 main、未部署或连接真实云。完整范围、问题分级、证据与生产前事项见 [V1.0 前端验收报告](v1.0-frontend-acceptance.md)。

实际修复：库存商品详情一级标题误称服务详情，现为 Inventory item / 库存商品；给 Select2 内联与展开搜索输入补本地化 aria-label；`portal.js` 缓存 key 更新为 `finance-reports-2`。英文/中文 README 的浏览器存储、IndexedDB、占位二维码和待开发归档旧说明改为当前 MySQL、私有归档与令牌行为。新增不硬编码密码的 [V1.0 前端冒烟脚本](../frontend/tests/v1-smoke.cjs)，覆盖公开页、管理员六尺寸中英文、种子详情、员工 403 和手机侧栏。

2026-12-18 在全新一次性 Docker MySQL 8.4 与临时归档目录：两次 `migrate.py`，`dev.py`、`accounts_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py` 全部 PASS；Edge 159 / playwright-core 1.55 下初版管理员 28 路由×6 尺寸×2 语言 336 次页面检查无溢出、重复 DOM id、未处理前端异常或原生 dialog；修复后仓库冒烟 283 项 PASS（本地合成夹具缺失归档响应按显式选项单独排除），另有 72 次官网/错误页矩阵。真实浏览器写入通过账号创建/启停/改密/重置/退出、客户编辑、预约改期与 Availability 联动、连续后续单历史、初检库存与自定义行、上传照片、鼠标及 CDP 触摸签名、开票、验收、文档真实 PDF、通知已读跳转、设置同步官网、支出新增/付款/作废、工资新增/支付/冲销和财务下钻。

未消除风险：测试夹具的临时归档已删除但引用尚存，旧种子文件 GET 会由后端抛 FileNotFoundError 返回 500，已作为后端事项交 Codex；新上传的实际归档文件正常。未测真实 GCS、生产、SMTP 真邮件、其他浏览器引擎、物理手机/屏幕阅读器及生产规模；具体剩余项、生产检查和建议见验收报告。报告区分真实接口、模拟 SMTP/错误路径与本地合成数据，不把此记录当作生产验收。

## V1.0 复核与上线准备（2026-12-18）

复核 `6c40684..ee22445` 的两个提交，保留库存详情标题、Select2 搜索框名称和 README 修订。修复隔离测试服务文件早于浏览器测试清理的问题，取消文件错误豁免。服务文件和扫码 PDF 的读取失败返回 503，日志仅记录异常类。其他员工访问仍受原服务归属限制，令牌失效仍返回 404。未改业务表或财务计算。

MySQL 8.4 临时库中验证 main 同版 schema + 0001，插入虚构管理员后升级到 0018，再跑迁移无新增记录，原账号仍在。升级前 mysqldump 导入独立空库后验证 20 张表、1 条迁移记录和该管理员。仅为合成数据演练。部署脚本在迁移失败时写 .paused，隔离模拟确认没有触发启动或写 .current，第二次执行跳过。VM 必须手动同步脚本。

测试结果见 [前端验收](v1.0-frontend-acceptance.md)，发布前步骤见 [运维文档](operations.md)。未接触真实 VM、GCS 或 SMTP，未合并 main。

## 开发分支 · 初检远程签署

从 41d7328 开始。保留现场签署，新增复制链接、邮件邀请和中英文手机签署。隔离环境验证链接轮换、过期、签名归档、重复提交与签后 PDF。Chrome、Firefox、Edge 和 WebKit 已覆盖 390 与 1440 像素视口。邮件模拟投递，本地文件归档。尚未发布。
远程签署的邮件弹窗支持预填、手动填写和临时修改收件邮箱。客户档案保持原值。四组浏览器已覆盖有邮箱和无邮箱两种情况，后端使用模拟邮件核对邀请及已签报告收件人。

## v1.7.4 Stable 发布准备

包含远程签署、可编辑收件邮箱及精简弹窗。修复登录清理会话与邀请鉴权之间的锁冲突。隔离库并发执行 5 次登录及 20 次邀请通过。发布使用原主机备份回读校验和镜像回退流程。

## v1.7.4 Stable 已上线

GitHub Actions 51357866170 测试和发布成功。官网及后台 version.txt 均返回 876476b40d6a27b8191f425b4bde6173ecd95d38。官网、后台登录页、签署页面和 JS/CSS 返回 200，未登录后台返回 302，无效签署链接返回 404。沿用主机发布前备份校验，未独立读取私有桶备份日志。未向真实客户发信或签署。

## 客户归档 / Customer archive

从 1d8809a 开发。Customers 默认只显示未归档客户，双确认，状态多选，归档置底。迁移 0028 在 API 更新前执行，旧版可忽略新列，回退保留数据。Chrome、Edge、Firefox、WebKit 本地验证 1366 和 390 布局、归档、筛选及关联订单、发票、预约。未测 Safari 真机。

Customers hides archived profiles by default. Apply migration 0028 before deploying the API. Keep the column on rollback.

## 远程签署 / Remote signing
远程报告和签名弹窗禁用文字选择，姓名框保留编辑。仅前端变更，无迁移。Chrome、Edge、Firefox、WebKit 在 390 和 1440 宽度通过手写、清除重签、提交及 PDF 重开测试。未测 iPhone 真机。

The remote report and signature dialog suppress text selection except in the name field. No API or database changes.

## v1.7.5 Stable 发布准备

客户归档与远程签署防误选。隔离目录比对 876476b，未包含 Staff 手机端开发。Chrome、Edge、Firefox 和 WebKit 已通过中英文、桌面与手机宽度回归及已签 PDF 重开。Safari 真机待验证。主机备份校验后执行 0028，回退保留新增列。

## v1.7.5 Stable 已上线

GitHub Actions 51536535268 通过。修复整份客户资料回传的兼容问题和审计测试变量冲突。官网、后台 version.txt 均为 f15afa5a4794ee35d066100079bcbf50f4d4d11e。官网、登录、签署页 200，签署 CSS 和 JS 已更新。匿名后台 302，客户接口 401。沿用主机自动备份回读校验，未独立读取私有桶日志。未操作生产客户数据。

## XT Field 外勤版预览

仅开发分支。/field/ 提供登录、首次改密、清单、主屏图标和离线启动提示。进入 /dashboard/?field=1 后按服务端会话选择外勤界面。工作台、任务、日历、记录、发票、通知与个人设置共用业务接口。通知卡片点开订单，已读操作独立。日历标题与今天同一行，年月在翻页箭头中间，上午状态靠右上。仅启动入口有服务工作线程，不写入业务缓存。上线需可信 HTTPS，前后端同步更新。回退前撤销 field 会话或等待它们全部过期，旧 API 无法识别降权会话。

本机隔离测试通过 Chrome、Firefox、Edge、WebKit 的中英文界面、通知操作、日历、初检及签名弹窗、两种角色隔离、登出和桌面管理员菜单。未在真机安装或测试现场完成全流程。

Field preview only. Release both components together on HTTPS. Before rolling back to an API without Field restrictions, revoke Field sessions or wait for them to expire. No business data is stored by the service worker.

### XT Field 移动端布局复核
桌面导航仅在普通后台创建。外勤空列表置顶，报价与照片分隔 14px，筛选重置靠右，单页通知隐藏分页。Chrome、Firefox、Edge、WebKit 通过刷新 DOM、间距、模拟多页翻页和桌面导航回归。未测 iPhone 真机。
XT Field 任务、记录和发票日期选择器跟随界面语言。Chrome、Edge、Firefox、WebKit 双语选取与重置通过。
XT Field 中英文日期范围、日期弹窗、时间提示和标准虫害名称跟随界面语言。保留自定义内容和客户文件。四浏览器通过通知日期范围、任务、记录、发票筛选回归，未测真机。

### Field 预览版（未发布）

任务、记录和发票的筛选条件需确认后应用。登录默认 8 小时，可勾选保持登录，按 365 天滚动续期。启动时官网 X 在屏幕中心描边约 1.6 秒，与会话检查并行，进入主页前完成一次描边，开启减少动态效果时显示静态轮廓，检查会话后再进入首页或登录页。外勤发票页打印占左半行，分享和邮件平分右半行。分享面板显示客户和订单号，核对后复制链接，密码由设备管理。应用内预览 PDF，支持分享和发送附件。分享链接 7 天有效，作废后停止访问。局域网测试使用隔离 SMTP，真机需复核独立窗口、系统缩放及 PDF 打印。

## v1.8.0 · XTERMITE

外勤版入口 https://db.xtermitepest.com.au/field/ 。后台下载按钮打开中英文 iPhone 安装教程。图标来自官网 favicon，启动描边从左上角尖端向右。生产环境沿用后台域名和 HTTPS，不使用局域网证书或测试邮箱。外勤账号按本人范围访问，管理员也一样。网页后台与外勤版共用域名，同一浏览器内重新登录会替换当前会话。

## v1.8.1

外勤启动采用尖角玻璃 X，96 帧循环，首屏与后台共用时间轴。静态封面用于减少动态效果和资源加载失败。启动时补偿独立窗口状态栏高度。无数据库迁移。

## v1.8.2 XTERMITE

启动时显示橙白霓虹 X。检查登录状态和加载任务共用一个启动画面，减少切换时的停顿和位置跳动。为常用 iPhone 尺寸提供竖屏启动图。开启减少动态效果后显示静态 X。

后台下载图标打开安装教程。点「复制」获取安装地址，点文字链接在新标签页打开，原页面保持不变。

The orange and white neon X stays in place while XTERMITE checks your session and loads your tasks. The app includes portrait launch images for common iPhone sizes. Reduce Motion shows a still X.

In the dashboard installation guide, choose Copy to copy the installation URL. Select the link to open it in a new tab without leaving your current page.

## v1.8.3 XTERMITE

首页和月历增加圆点下方留白，上午和下午的状态点水平对齐。任务、日历、记录和发票页共用相同的标题高度。

Home and Calendar now leave more space below the two aligned availability dots. Tasks, Calendar, Records and Invoices share the same title position.

## Web login

仅在私人设备上勾选“保持登录”。使用期间自动续期，连续 365 天未使用后需重新登录。未勾选时会话有效期为 8 小时。退出登录或清除网站 Cookie 后需要重新登录。

On a private device, select Remember me to stay signed in. The session renews during use and expires after 365 days of inactivity. Otherwise it lasts eight hours. Signing out or clearing site cookies requires a new login.

## v1.8.4 外勤启动与首页

首页不生成后台标题。首次启动与语言切换共用固定定位的 X，进度条和文字独立排版。启动入口预加载霓虹动图，开启减少动态效果时只使用静态图。

The field home screen omits the dashboard heading. Startup and language changes use the same fixed X position. The launcher preloads the animation unless Reduce Motion is enabled.

## 外勤管理预览 / Field management preview

外勤版仅使用英文。管理员点双向箭头选择 Admin 进入客户、库存、记录、报告和发票管理，选 Staff 回到个人工作区。快捷操作为 New customer 和 Book service。终检展示结果，不生成额外 PDF。

The English-only field app gives administrators a separate company workspace for customers, inventory, service records, reports and invoice status changes. Staff retain personal access only.

The workspace switcher offers Staff and Admin. Quick actions open New customer and Book service. New product remains under Inventory.

## 外勤客户卡片 / Field customer cards

管理员首页复用员工问候区。Clients 和 Stock 移除返回链接，新增按钮下方留出 14px。客户卡片右上角显示归档按钮或归档标签，管理员可取消归档。

Admin and Staff share the home greeting. Clients and Stock use the tab bar for navigation. Archived profiles offer Edit and Unarchive.

外勤日历的状态标签与上午、下午分别同行靠右。Staff calendar badges align with their respective morning and afternoon rows.

外勤初检报告的已签署状态与返回按钮同行靠右。The signed inspection status sits opposite the back button in the field app.

外勤开票弹窗的两个按钮同排，提示居下。The field invoice dialog shows the stock notice below both actions.

外勤库存页分列库存量与单价，保留入库按钮，编辑和删除移入更多菜单。Low stock filters the field inventory by zero quantity or the configured alert threshold. Desktop inventory is unchanged.

外勤管理首页按今日任务、跟进和未付款发票筛选。客户页区分在用和归档客户，支持拨号和直接预约。Field Admin adds filtered activity counts. Clients separates active and archived profiles and supports calling and preselected bookings.

外勤版 Records 和 Invoices 保留原版作为默认布局。两页可独立切换预览，刷新恢复原版。Field list previews share search and filters with the original layouts. Reloading restores the originals.

外勤记录与发票采用新版列表，移除切换按钮。Records and Invoices now use the new field layouts. The Documents button opens the service files.

PWA 的 Documents 页面按服务列出初检报告和发票，暂无文档时可直接进入服务详情。The PWA Documents page lists inspection reports and invoices for each service. When no files are available, tap Open service to view service details.

### v1.8.5
PWA 管理员客户档案复用服务记录及灰色 Documents 入口。桌面档案仍用原布局。Chrome、Edge、Firefox、WebKit 验证工作区、档案、库存、记录、文件、发票及日历。另用本地 Field 会话验证员工权限、建档、入库、派单、签署、完工、收款和跟进。发布沿用部署前备份及上一镜像回退，无迁移。
Field profiles now show contact actions and visit history. Browser tests covered both workspaces and desktop profile isolation. Local API tests covered booking through payment and follow-up. Physical iOS testing remains pending.

### Field workspace preference (development)
v1.8.5 已核对生产版本 ece312c。后续开发版按当前设备和账号保存管理员上次打开的工作区，启动和登录均先核对服务端权限。Staff 无切换入口。无迁移，不保存凭据或业务内容。
Chrome, Edge, Firefox and WebKit passed local workspace switching, relaunch, logout, account isolation and Staff fallback from a direct Admin URL. No change to desktop routing or the production release.

### v1.8.6
PWA 启动与业务加载使用 X-dark-2 的黑色矢量标志，白底，启动淡出 320 ms。ReactDrops Liquid Glass Logo 浅色模式、深度 2.9，白底逐帧导出，49 帧按 7 × 7 排列。iOS 启动图覆盖 12 种规格。Chrome、Firefox、Edge、WebKit 验证登录、模拟独立窗口居中、淡出、业务遮罩、工作区恢复、员工权限、客户档案和 PDF 预览。未测真机 Safari。
The Field launcher shares a white liquid glass X with busy states. The animation uses a local WebP sprite with an SVG fallback. No new runtime dependencies, API or schema changes. Deployment verifies a pre-release database backup before switching images. Roll back to the previous image pair if needed.

### Field workspace transitions (development)
v1.8.6 已上线。后续开发版在选中另一工作区时同步挂载加载层，淡入 190 ms，再通过标签页临时时间戳衔接新页面的动画。无权限、数据库及桌面端流程变更。
Chrome, Edge, Firefox and WebKit verified immediate feedback, continued playback under a simulated 950 ms navigation delay, workspace recall and staff isolation.

### Field startup (development)
启动和工作区加载循环播放液态玻璃 X。仅缓存公开启动资源，未缓存 API、会话和后台数据。离线启动需此前成功安装新版 Service Worker。Chrome、Edge、Firefox、WebKit 本地验证断网冷启动、循环、单句错误提示、恢复联网及工作区切换。
The launcher retries the session check for up to ten seconds. Update the service worker cache name and public asset list with launcher changes. No schema changes.

开票修改报价需内部说明，保存在发票快照，不改客户 PDF 和签署报告。无迁移。Chrome、Edge、Firefox、WebKit 验证英文 PWA 及中文桌面端，另验证本地原价与改价开票、空白拒绝、付款及跟进。 Invoice edits require an internal reason when lines differ from the signed quote.

### Initial inspection estimates

- 初检必选报价方式。现场和链接签署均需确认定价说明，远程报价另提示现场费用可能变动。已签报告保留原记录。

### General pest report

一般除虫报告已接入桌面及英文 PWA。初检签字后可保存草稿，最终验收后出具 PDF。客户资料、公司与技术员来自服务单关联记录，执照号手填。使用本地 jsPDF 4.2.1 和原插件标识，无数据库迁移。回退代码时保留 pest 文档及私有对象。测试覆盖桌面和手机宽度、跨端草稿、权限、签名、照片和出具锁定。

一般除虫报告改用 A4 自适应排版。首页优先保留照片、签名和下次服务日期，续页标注报告编号。Chrome、Edge、Firefox、WebKit 本地生成测试覆盖 0、1、2、3、4、8、10 张照片。无接口或数据库变动，已归档 PDF 保持原样。

电脑端一般除虫报告编辑器按工作区和窗口宽度启用独立布局。左侧显示客户与五步导航，顶部显示草稿状态，核对页并排签名。原有 PWA 布局、PDF、API 和存储不变。

v1.8.7 涵盖报价确认、开票变更原因、最终除虫报告及外勤加载体验。详见 [版本说明](releases/v1.8.7.md)。

一般除虫报告沿用后台黑色顶栏、暖白背景和白卡片。预约虫种匹配服务类型，初检与实际施工分栏，带入验收、计划和照片。报价项目仅供对照，模板手动选择。

v1.9.0 工作区在当前页面重新鉴权和加载数据，启动与切换共用动画，每轮保留末帧约一秒。见 [发布说明](releases/v1.9.0.md)。

电脑端完成验收后开放一般除虫报告，已签发原件支持打印、分享和邮件附件。

PWA 与电脑端统一在验收后开放一般除虫报告。外勤 Documents 单列已出具的 PDF，支持预览和打开报告。

一般除虫报告改为自研五步编辑器和 A4 排版。两端共用后台加载动画、内容滚动条与固定操作栏。完成验收后才能打开，发票或报价项目只作为用药候选。

## v1.9.1 · 一般除虫报告

本地隔离数据覆盖桌面和外勤的客户、库存、派单、初检签署、验收、开票、收款、跟进以及报告草稿、签发、原件下载和递送入口。Chrome、Edge、Firefox、WebKit 已回归。一次 WebKit 模拟慢网签发返回 400，同单重试和三张无拦截新单通过，未确定根因。邮件附件用模拟 SMTP 验证。

官网中英文账号入口根据网页会话显示登录图标或头像。正常会话及保持登录均直达后台。

一般除虫报告的技术员和客户签名按实际绘制区域定位，扣除边框，保留连续笔画。

## v1.9.2 · 插件协作与已出具报告

[发布说明](releases/v1.9.2.md)。桌面与外勤使用隔离数据验证建档、库存、预约、初检签署、验收、开票、收款、跟进及报告预览、签发、原件读取。邮件界面使用模拟响应。新增迁移 0029、0030，仅添加投稿授权和更新日志表。

预约增加再次上门。电脑端和外勤版按验收结果分别筛选前序订单，切换时清除旧关联，返回新订单恢复草稿。对齐其他虫害输入框。

### Service Quote 折扣（开发分支）

固定澳元折扣和客户可见原因随报价快照保存。现场签署、远程签署及 PDF 使用折后金额，开票从原始明细和已签折扣计算一次。旧报价按零折扣处理，已归档文件不变。

## v2.0.4

公司与技师执照快照、现场刷卡、官网服务排序。发布时核对 0037/0038、Lee 唯一匹配、历史文件校验及两站版本。

## v2.0.5

皮卡共用车身位移。ReactDrops Liquid Glass Logo 在浏览器预渲染，PWA 用 7×7 帧图，保留静态回退。待真机复核 iOS 主屏图标更新。

客户电话选填。没有电话时，服务详情中的致电按钮不可用。补填号码后即可拨打。

## v2.0.6

员工可从订单的 … 菜单改期、锁定或取消分配给自己的订单。每次操作都需填写原因并确认。只有管理员可解冻订单。白底橙黑加载动画按场景区分尺寸。电话选填，缺号时禁用等宽致电按钮。待真机复核启动画面。

## v2.0.7 · 订单详情操作人

仅详情显示操作人。解冻后恢复原改期人，缺少姓名时保留短标签。列表不变。

## v2.0.7 · 加载动画与详情标签

ReactDrops 使用原色 X，tileColor 和 background 均为 #ffffff，loop 开启。保留两档尺寸，启动、进度条、终报和 README 同步更新。订单详情两枚标签共用排版，保留状态配色。待 iPhone 真机复核。

## v2.0.7 · 报价签署

现场和远程签署共用客户及订单信息栏，付款方式在左，地址占右侧两列，报价有效期随编号显示。客户电话取出具时快照，旧单缺失字段显示 —。勾选确认与签名弹窗使用服务端折后授权条款，已签文件不变。

## v2.0.8 · 签署页执照

现场、分享和邮件签署页顶部显示出具时的公司执照，订单栏保留技师执照。修正联系方式中间点，删除 GST 下方重复执照。未修改已签 PDF。 报价明细末尾显示折后总价，README 单独采用大图标动画。

## v2.0.9 · Invoice PDF

新发票仅在公司邮箱下显示公司执照，移除顶部执照栏。报价单和归档原件不变。 README 动画留出玻璃展开空间，应用加载尺寸不变。

## v2.0.10 · Invoice details

电脑端和 PWA 的内部发票详情不再显示公司及技师执照号。客户 PDF 仍在公司邮箱下方显示公司执照号，历史文件保持原样。

## v3.0.0 · Signed quote

签署后可直接开票及出终报，服务结果独立可选。见 [版本对照](version-history/feature-matrix.md)。
