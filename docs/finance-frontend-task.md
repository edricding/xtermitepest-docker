第四阶段 B｜财务概览与报表前端

只做管理员后台 Finance 的 Financial overview（财务概览）和 Financial reports（财务报表）以及接口联调。财务统计后端已完成。在 E:/Project/GIT/xtermitepest-docker 使用 feature/customers，先运行 git status -sb、git rev-parse HEAD、git ls-remote origin refs/heads/feature/customers。核对包含财务报表后端和 docs/financial-reports.md，记录实际起始 SHA，保留其他人的工作，不回退。

先读 AGENTS.md、AI_HANDOFF.md、docs/development-progress.md、docs/financial-reports.md、docs/finance-example.json、docs/permissions.md、docs/operations.md，再查 backend/reports.py、backend/reports_test.py 和后台 portal.js、expenses.js、finance.js、payroll.js。不要复制报表算法到前端，不改数据库、工资、权限、收付、库存或发票。缺字段记录给 Codex，不能编造数字。

必须使用 Boron 模版原有 UI 和图表插件

1. 先读取并应用 frontend-design 和 design-taste-frontend 两个技能，遵循项目写作规则。打开 C:/Users/DZH/Downloads/高级管理后台HTML Bootstrap模板 - Boron/Admin/dist，实际查看 index.html 的 Overview、统计卡片、环图和表格，以及 charts-apex-mixed.html、charts-apex-pie.html、charts-apex-bar.html、apps-invoices.html。核对 assets/js/pages/chart-apex-*.js、assets/vendor/apexcharts 下的实际资源。交付时列出复用了哪些 Boron 页面和组件。
2. 必须沿用 Boron 的卡片、标题、阴影、间距、栅格、表格、下拉、Select2、Flatpickr、Tabler Icons 和分页。保持 X Termite 现有橙色主题。图表使用 Boron 的 ApexCharts 插件和对应示例配置，复用项目现有资源，缺失时先核对公开仓库的分发许可，不能确认时报告缺口。不要上传整套商业模版，不修改 vendor，不用外部 CDN 或手画图表替代插件。只在所需页面加载，切换路由和重绘时销毁旧图表、事件监听和日期控件。
3. Finance 子导航按概览、报表、收款与退款、日常支出、工资排列。管理员可见，员工不发起报表请求，直接访问显示项目 403 页。保留原三页所有功能。英文默认，中文同步。使用现有样式和目录规范。

页面与交互

- 概览顶部放本月、上月、本年、自定义日期区间，显示实际范围、AUD 和阿德莱德时区。默认本月至今天，按服务器 asOf 计算，不能选未来或超过 60 个自然月。提供刷新按钮。
- 第一行突出净收入、毛利、经营利润及利润率、期末未收及其中逾期。下方用 Boron 混合图展示月度净收入、成本及经营利润，保留负值和零轴。单月也要有清晰的数值和月份。用环图或横条图展示日常支出分类，只取 expenseCategories。分类空时用空状态，不虚构占比。提供耗材、日常费用、工资、开票金额、退款冲减和作废冲减的明细入口。
- 现金单独展示实际收款、退款、净收款、日常支出付款、工资实际支付、已记录现金净变动。采购入库独立列出。明确提示“现金净变动未含库存采购付款”，不称银行余额、净利润或可支配资金。
- 报表页按月份显示后端 totals 和 months，支持按指标、月份及日常费用类别下钻。点击概览卡片、图表和表格数字时保留日期、指标、月份、页码及返回路径，刷新可恢复。流水表显示日期、来源、业务编号和对当前指标的有符号贡献，左对齐眼睛图标仅用于实际可跳转的原始记录。先核对项目路由和 ID，不能跳错票或错误员工。支持服务端每页 10 条、上一页下一页和页码。没有导出接口，不添加假导出按钮。

接口约定

- GET /api/finance/summary?from=2024-11-01&to=2024-12-31。金额使用服务端整数澳分，显示两位小数。marginBps 除以 100 显示百分比，null 显示 —。期末未收和逾期用后端截止日余额，不相加。字段定义和公式以 docs/financial-reports.md 为准。
- GET /api/finance/details 传原始 from、to、metric、page 和 summary.version，点月份加 month=YYYY-MM，不替换原日期范围。仅 metric=expenses 可以加 category。合计取 totalCents，行取 contributionCents。不要自己推算正负。利润率无明细。409 时关闭旧明细并刷新汇总，提示数据已变化，不能混用新旧结果。
- 防止筛选竞态，慢请求不得覆盖新结果。加载复用已有局部遮罩，组件失败可重试。区分 401、403、400、409、422 和网络错误。空数据、缺失值、零值和负数必须区分。不要缓存敏感金额到 localStorage、日志或公开文件。

验收与交付

1. 真实本地 API 联调，测试库使用隔离的 Docker MySQL。docs/finance-example.json 是从合成测试生成的接口样例，仅可在隔离测试使用，不要在页面或运行时引用。reports_test.py 会回滚样例，普通开发库不会自动出现这些数字。用隔离测试复现该用例并核对 2024-11 至 12 月净收入 $150、耗材 $25、毛利 $125、经营费用 $65、经营利润 $60、利润率 40%、期末未收及逾期各 $60、已记录现金净变动 $18、采购额 $300。12 月经营利润 -$198、利润率 —。验证燃油 12 条第二页 2 条、总金额 $12 不变。
2. 验证快速切换筛选、版本变化、失败重试、空态、跨年、时区、刷新及浏览器后退。英文和中文都测桌面和 390px，验证图表缩放、长金额、键盘操作、无页面横向溢出、无重复图表和控制台报错。管理员、普通员工、未登录均测试。不能只做静态截图。
3. 对修改的 JS 执行 node --check，保留并运行相关回归。按项目要求更新 docs/development-progress.md、docs/TODO.md 和前端接口映射文档。git diff --check，逐文件检查并提交，git push origin feature/customers，核对远端 SHA。不得强推、合并 main、发布、连接生产或操作真实云资源。不提交任何密钥、客户或工资资料。
4. 汇报起止 SHA、文件、Boron 组件及插件来源、测试命令和结果、真实联调和模拟测试的区别、未测项及风险。完成后停止，等待 Codex 审核。
