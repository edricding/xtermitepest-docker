# 财务概览与财务报表前端

起点 `fdbe7d8`。本阶段只接管理员后台 Finance 的两个只读页面，不改财务算法、数据库、权限、收付款、支出、工资、库存或发票后端。后端口径见[财务概览和利润分析](financial-reports.md)，任务范围见[前端任务书](finance-frontend-task.md)。

## 页面、导航和状态

- Finance 子导航顺序为 Financial overview / 财务概览、Financial reports / 财务报表、Payments & refunds / 收款与退款、Expenses / 支出、Payroll / 工资管理。原有三页功能和路由保留。仅管理员可见；普通员工直接打开两个新路由显示既有 403 页，页面不请求财务 API；服务端仍对两端点单独校验管理员。
- 概览路由 `#finance-overview`，默认本月至服务器 `asOf` 今天；预设本月、上月、本年、自定义。本月/上月/本年只把 `preset` 保存在 hash，刷新时按服务器最新 `asOf` 重算；自定义把 `preset=custom&from=YYYY-MM-DD&to=YYYY-MM-DD` 保存在 hash。页面显示实际起止日期、AUD、Australia/Adelaide 和服务器 asOf；未来日期不能选，自定义最多 60 个自然月。
- 报表路由 `#finance-reports`，成功加载后 hash 保存 `preset、from、to、explore、[metric、month、category、page]、back`。`explore` 是“月度报表”下拉的指标；`metric` 出现时才打开来源流水明细；`month=YYYY-MM` 保持原日期范围并限定月份；仅 `metric=expenses` 接受 `category`；`page` 为服务端页码，`back` 只接受 `#finance-overview...` 内部返回路径。URL 不包含金额，页面不把敏感金额写入 localStorage、日志或公开文件。
- 概览卡片、月度图、月按钮和构成项目跳到报表；报表合计、月度数字、图表点及费用类别也可下钻。明细可关闭，关闭后保留日期和当前 `explore`。刷新恢复全部查询状态，浏览器后退返回来源概览及其日期。

## 页面设计与 Boron 来源

沿用现有 X Termite Boron 后台的页面标题、卡片、边框阴影、间距、栅格、表格、Select2、Flatpickr、Tabler Icons、分页和橙色主题，没有引入第二套 UI 或外部 CDN。设计要求来自 `frontend-design` 和 `design-taste-frontend`：先明确财务分析的主要任务，使用一个清晰的阅读顺序，保留经营利润为视觉重点，其他信息按用途分组，不把全部指标做成同权卡片；同时以用户明确的 Boron 模板要求为准，不使用落地页式营销 hero、装饰动画或虚构数据。

实际研究并参考的 Boron 模版文件（本机 `Admin/dist`）：

| 参考 | 本项目复用 |
| --- | --- |
| `index.html`、`assets/js/pages/dashboard-sales.js` | Overview 区块的卡头、标题、浅橙 tint 指标面板、核心数值加辅助统计的层级；主利润区只突出 Operating profit，其他指标不作同权堆叠。 |
| `charts-apex-mixed.html`、`chart-apex-mixed.js`、`chart-apex-column.js` | 概览月度图：净收入/经营成本为柱、经营利润为折线，保留负值、零轴、图例和提示；现金图：实际收款为正、各流出为负的组合柱，用于比较收付方向。 |
| `charts-apex-pie.html`、`chart-apex-pie.js` | 概览日常经营费用环形图，仅消费 `expenseCategories`；带金额列表作为可键盘操作的图例。分类为空时不创建图、不假设占比。 |
| `charts-apex-bar.html`、`chart-apex-bar.js`、`charts-apex-column.html` | 报表的分类横向柱图；月报采用的区域图配置参考 `charts-apex-area.html`、`chart-apex-area.js` 的渐变、平滑线、marker 和 tooltip 组织。 |
| `apps-invoices.html` | 汇总区、汇总数字下的表格、响应式表格、左对齐眼睛入口、分页与紧凑操作区；没有复制它的示例客户、金额或按钮。 |
| `charts-apex-line.html`、`charts-apex-radialbar.html`、`charts-apex-sparklines.html` 及对应 `chart-apex-*.js`、`chart-apex-line.js` | 已查看作为选型参考；未使用径向仪表盘和迷你图，因为利润率可能为负或 null，且没有可靠的上期比较基线；避免为装饰加入无业务含义的指标。 |

只从本地模版复制了公开 MIT 许可的 ApexCharts **3.51.0** 原文件到现有 vendor 目录，未修改内容，也未上传整套 Boron 模版：

- `frontend/public/dashboard/js/vendor/boron/apexcharts.min.js`，与模版源文件 SHA-256 一致。
- `frontend/public/dashboard/css/vendor/boron/apexcharts.min.css`，与模版源文件 SHA-256 一致。
- 通过 `npm view apexcharts@3.51.0 license version` 确认 `MIT`；`vendor` 文件保持原样。
- ApexCharts 只在进入两个财务页面时由 `finance-reports.js` 动态插入；其他 Dashboard 路由不加载脚本。离页、重绘、刷新和后退时销毁旧图表实例、取消日期控件和页面级事件监听；再次进入不会累积 SVG 或重复绑定。

### 信息层级

概览从上到下为：页标题与打开报表入口 → 日期工具区（预设、Flatpickr 自定义范围、刷新、实际范围/AUD/时区/asOf）→ “Operating performance”利润主区与 “Closing receivables”期末余额区 → 月度收入成本利润混合图与费用分类环图 → 收入成本构成入口与独立的已记录现金区。

- 首行突出净收入、毛利、经营利润及利润率、期末未收及其中逾期。未收和逾期是截止日余额，文案明确二者不彼此相加、不相加现金。
- 费用分类只取 `expenseCategories`；`materials`、`payroll` 在独立构成项目及图表中，绝不混入日常费用环图。
- 现金区只列实际收款、退款、净收款、日常支出付款、工资实际支付、已记录现金净变动；采购入库是独立框，明确写“Recorded net cash change excludes inventory purchase payments / 已记录现金净变动未含库存采购付款”，并解释采购没有付款日期。没有称为银行余额、净利润或可支配资金。
- 报表页上方为后端期间合计分组，之后是月度指标探索器和费用分类；点击金额或图表进入“Ledger detail”来源流水，流水只显示后端 `items`、`totalCents` 和有符号贡献，不推算合计。

## 接口映射

只调用既有只读端点，响应 `Cache-Control: private, no-store`，不添加导出、写接口或财务缓存。

| 页面位置 | API / 字段 | 说明 |
| --- | --- | --- |
| 日期和刷新、整个概览 | `GET /api/finance/summary?from&to` | 默认不带日期由后端给本月和 asOf；预设/自定义传成对日期。`totals` 供首行、构成入口、现金六项和采购；`months[].totals` 供混合图、现金柱图、月按钮；`expenseCategories` 仅费用分类环图；`eventCount` 用于无交易提示，不当发票数。 |
| 概览 Operating profit / Net revenue / Gross profit | `metric=operatingProfit / netRevenue / grossProfit` | 卡片跳转报表，无 `month` 时后端给整段有符号来源。`marginBps` 只以 `/100` 显示百分比，null 显示 `—`，无明细入口。 |
| 概览趋势图/月按钮 | `netRevenue、operatingCosts、operatingProfit`；点击某月带 `month=YYYY-MM` | 柱/折线数据取 `months[].totals`；图和数据点的 `dataPointIndex` 映射到月份，不重新计算利润。 |
| 概览费用分类环图/列表 | `metric=expenses&category=<category>` | 仅点击 `expenseCategories[].category`；标签来自现有日常支出分类翻译，未知编码原样显示。不向环图添加工资或耗材。 |
| 概览收入成本构成 | `invoiced、refundAdjustments、voidAdjustments、materials、expenses、payroll` | 六行入口分别用后端 totals；说明中“减去”是文字口径，页面不自行运算。 |
| 概览实际现金与采购 | `receipts、refunds、netReceipts、expensePayments、payrollPayments、recordedCashChange、purchases` | 六项现金直接显示后端 totals；采购单独显示和提示。现金柱图把 `refunds/expensePayments/payrollPayments` 的已确认正数仅在图上取反画为流出方向，标签和明细仍使用后端原值；不把 `purchases` 放入柱图或净变动。 |
| 报表期间合计 | `summary.totals.<metric>` | 按后端字段分组显示全部金额指标；除利润率外都可点击查看整段明细。月度“View detail”和总数入口也传原日期。 |
| 报表月度探索器 | `summary.months[].totals[explore]`、`summary.totals[explore]` | 选择器只列可下钻的金额指标，默认 `operatingProfit`；区域图、月度表和“Reported total”均读后端。点击月图点/月数字加 `month`，点总计不加月。 |
| 报表费用分类柱图/列表 | `expenseCategories[].amountCents` → `metric=expenses&category=<code>` | 仍然只使用 `expenseCategories`，标签和金额均来自汇总。 |
| 来源流水与分页 | `GET /api/finance/details?from=<summary.from>&to=<summary.to>&metric&page&version=<summary.version>[&month][&category]` | 使用 summary 的原始 from/to/version，不替换成月的首尾。合计、条数、页码、`pages`、`limit`、`items[].date/source/sourceId/contributionCents` 全取响应；显示正负贡献，不自行加减。分页请求保留 version，按服务端返回页。 |
| 眼睛图标 | 仅当行同时有 `invoiceNumber` 与 `serviceId` 时生成现有 `invoiceLink` | `/api/finance/details` 不返回员工姓名、银行账号、票据链接或签名；支出、工资、无关联发票等来源行没有安全详页时只显示 `—`，不发假链接。 |

### 响应与竞态

- 概览/报表各用递增请求序号区分慢响应；快速切换日期或重复刷新时旧响应不能覆盖新结果或重复画图。图表异步加载前检查页面 token、请求序号和重绘序号。
- 明细只使用自己打开时的 summary version。明细返回 409 时立即移除旧表、关闭旧明细、移除 URL 的明细参数，显示“数据已变化”提示并用新请求重载汇总；重载期间不把旧明细和新卡片混用。手动刷新时也先清空旧明细，等待旧版本明细的响应作废。
- 401 跳转登录；403 显示仅管理员提示；400、422 和网络错误分别显示对应原因和重试按钮，失败后不保留旧金额或旧图表。字段缺失/空数据用 `—`/空态/零值区分；无交易但历史未收仍显示余额。
- 图表脚本加载或渲染失败时，概览金额和报表表格仍可用，图位置显示局部错误与“Retry chart”；重试清理 fallback 后重新创建，不重复图。
- 校验失败的自定义区间只显示日期字段下方错误，不发起请求；选择未来日期受 Flatpickr 最大日期限制，范围校验仍阻止超过 60 个自然月或起止颠倒。

## 可访问性、响应式和双语

- 所有控件有可见标签或 aria-label；日期预设是 `aria-pressed` 按钮，图表旁有等价的月度/分类/现金数字入口，故不依赖 SVG 才能获得数据。左对齐眼睛链接有标题和 aria-label；分页有当前页与上一页/下一页标签。
- 英文为默认，所有新增可见文案与提示用 `tr(en,zh)`；月份、日期和金额使用现有 `lang` 与整数澳分格式，不按浏览器时区改财务日期。
- 桌面采用 8/4 主次栅格；小于 XL 时堆叠，390px 时日期预设两列、卡片单列、数据表沿用现有 `data-label` 堆叠样式，图表容器与卡片宽度随视口缩放。大额（数字格式化长度超过 16）进入 `finance-overview-long` 布局：重新平衡利润面板、缩小数值字体并让数字保持单行，避免金额在数字中间断行；分类极长时隐藏柱图数值轴而保留下方精确金额列表。
- `prefers-reduced-motion` 下以及普通页面都不使用 Apex 入场动画；仅在悬停/点击时由原生链接和 Bootstrap 控件给出反馈，减少无关装饰。

## 验证记录（2026-12-18）

- `backend/reports_test.py`：在一次性 Docker MySQL 8.4 上通过，验证权限、月界、退款/作废/退款后作废、实际现金、材料回补、工资冲销现金保留、全部指标下钻、分页和旧 version 409。
- 以同一隔离库中的**合成** `reports_test.seed` 数据（不是页面假数据，也不在生产库）进行真实本地 API 联调：2024-11 至 12 月净收入 `$150.00`、材料 `$25.00`、毛利 `$125.00`、经营费用 `$65.00`、经营利润 `$60.00`、利润率 `40%`、期末未收和逾期各 `$60.00`、已记录净现金变化 `$18.00`、采购 `$300.00`；12 月经营利润 `-$198.00`、利润率 `—`；运营指标 28 条、3 页；费用类别 fuel 12 条、第二页 2 条、合计 `$12.00`。合成发票在临时库加载账本所缺的 snapshot 由测试夹具补齐，不进入仓库或生产。
- Edge 实际页面测试（不截图代替交互）：默认本月按 asOf、预设、自定义 60 月限制、空态/零值、跨年空月、刷新恢复、浏览器后退、图表与卡片/表格下钻、URL 参数与返回路径；现金/来源标志与采购提示；快速切换慢响应、真实后端 version 变化 409 后关闭旧明细并刷新汇总、网络/400/403/422 重试、ApexCharts 资源失败重试、真实本地 API 的付款面板和明细分页。
- 权限：管理员、普通员工 A/B、匿名均实测；两个员工直访两路由显示 403 且不发起 `/api/finance` 请求；匿名 API 401，过期管理员刷新 401 跳转登录。
- 视觉：英文和中文在 1440px、390px 检查，另测 1024px 缩放；无页面级横向溢出，图表随视口调整、无重复 canvas/SVG 或重复绑定，普通交互无控制台错误。大额 `$1,234,567,890,123.45` 使用**浏览器拦截后的模拟 summary 响应**做显示压力测试，验证 1440/390 不溢出且不截断；不是后端真实大额账本或生产数据。
- 修改的 JS 执行 `node --check`；回归命令为隔离 Compose 内 `dev.py`、`accounts_test.py`、`expenses_test.py`、`payroll_test.py`、`notifications_test.py`、`reports_test.py`；无数据库迁移。本机其他浏览器、真实屏幕阅读器、真实生产数据、云端/生产部署和导出未测；无导出接口，未添加假导出按钮。

## 发布与回退

本次是前端静态文件变更，无 API、表结构、环境变量或依赖清单变更。发布随现有 API/前端镜像流程，仅需在 `fdbe7d8` 之后构建新 web 镜像；实际部署未经授权。回退到 `fdbe7d8` 的应用版本即可恢复原 Finance 三页和路由，新静态文件/供应商文件留存不影响旧应用；无需回退数据库。不得把本机测试夹具或截图上传到生产或公开仓库，也不要在真实账本使用测试数据。

## 财务前端复核（2026-12-18）

从 `fdbe7d8` 复核到 `010f916`。概览的打开报表入口沿用已加载的起止日期和返回路径。自定义日期选完两端才切换预设，取消选择恢复原范围。打开流水时定位到明细区，过期请求解析失败不再覆盖新结果。ApexCharts 异步渲染失败时保留金额和重试入口。金额按整数澳分拆分显示，避免大额除以 100 时丢分，空值不显示为零。

本地临时 MySQL 8.4 两次迁移，dev、accounts、expenses、payroll、notifications、reports 集成测试通过。Edge 中英文桌面和 390px 使用真实登录和财务接口，其他启动请求 services、ledger 使用空夹具。验证跨月经营利润 $60.00、三张概览图、日期传递和后退、燃油 $12.00 的两页 10+2 条、页面宽度和最大安全整数格式。另模拟明细 409 验证关闭旧明细并刷新。未连接生产。
