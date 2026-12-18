# 财务概览和利润分析

开发分支第四阶段 B。接口仅管理员可读，供内部经营分析。金额单位为整数澳分，日期为 Australia/Adelaide 当地自然日。查看[脱敏合成示例](finance-example.json)和 backend/reports_test.py。示例只供测试，不作为页面数据。尚无 CSV、PDF 或银行对账接口。

## 调用

- GET /api/finance/summary?from=2024-11-01&to=2024-12-31 返回 totals、months、expenseCategories 和 eventCount。省略两个日期默认本月 1 日至今天。自定义范围包含首尾，必须成对传 YYYY-MM-DD，不允许未来日期，最多覆盖 60 个自然月。本年取 1 月 1 日至今天。asOf 为服务器当地今天，from 和 to 才是统计起止日。
- months 按月升序，每项有 month（YYYY-MM）、from、to、totals，首尾月裁剪到用户选择范围，空月补零。expenseCategories 为日常费用分类数组，字段 category 和 amountCents。不把工资和耗材塞进该数组。eventCount 是期间事件数，不含期末余额，也不是发票张数。期间没有交易仍可能有历史未收款。
- GET /api/finance/details 使用与 summary **相同的 from、to**，另传 metric、page（从 1 开始）、version（推荐传 summary.version）。点击某个月加 month=YYYY-MM，点击费用分类用 metric=expenses&category=fuel。metric 支持下表全部金额字段，不支持 marginBps。每页 10 条，按日期、来源类型、来源 ID 倒序。total 是非零贡献条数，totalCents 是整个筛选的带符号合计。以返回的 page、pages、limit 为准。
- items 每行有 date、source、sourceId（字符串）和 contributionCents（对该指标的有符号贡献）。例如经营利润下，发票为正、耗材出库为负、回补为正。invoice/void/balance 使用发票 ID，receipt/refund 使用交易 ID，均含 invoiceNumber、serviceId，交易另有 method。issue/reverse/receive 使用库存流水 ID，含 productId、productCategory 及可空的发票号、服务 ID。expense/expensePayment 用支出 ID 和 category。payroll/reversal/payrollPayment 用工资 ID 和 payrollNumber。来源 ID 可能在不同来源中重复。无员工姓名、银行账号、票据链接或签名。
- 每次查询使用 MySQL 同一可重复读快照。version 是该范围数据指纹，不能用于认证。带旧 version 查明细返回 409，刷新汇总后再打开，勿把新明细与旧卡片并列。401 未登录，403 禁止访问，400 参数不合法（含重复字段），422 金额超出 JS 安全整数范围。成功响应 private, no-store。失败不显示零值。

## 指标口径

| 字段 | 业务口径 |
| --- | --- |
| invoiced | 开票日确认的折后票面金额，包含后来作废的原始开票 |
| refunds / refundAdjustments | 实际退款 / 当日冲减收入的退款。旧票作废后才退款只影响现金 |
| voidAdjustments | 作废当地日按票面减去截至当天已经冲减的退款。作废与退款不重复扣减 |
| netRevenue | invoiced − refundAdjustments − voidAdjustments |
| materials | 按库存流水实际发生日，issue 的出库成本减 reverse 的原成本。consumed 不再扣一次。不是库存售价 |
| grossProfit | netRevenue − materials |
| expenses | 有效经营支出按 incurred 计入，作废排除，见 expense_finance_read |
| payroll | payroll_cost_read 按周期结束日计入含未付工资，冲销负数在原周期对抵，不重复加工资明细 |
| operatingCosts | expenses + payroll |
| operatingProfit | grossProfit − operatingCosts |
| marginBps | 经营利润率，100 个基点等于 1%，半入到 1 个基点。净收入非正或结果超精度时为 null，显示 — |
| receipts / netReceipts | 实际到账 / 到账减实际退款。含部分收款，历史无 business_date 时用 UTC 登记时间换算 |
| expensePayments / payrollPayments | 有效支出实际付款 / 工资实际付款。工资冲销不假定现金退回 |
| recordedCashChange | netReceipts − expensePayments − payrollPayments。只表示已记录收付差额，不是银行余额 |
| purchases | 按 receive 的入库日期统计采购金额，含耗材、设备、固定资产。无付款日期，不计入现金变动，不再从利润扣除 |
| outstanding / overdue | 截至 to 当天结束，含以前月份所有未作废票的票面减累计收款。逾期为截止日超过 due_at 的未收部分。退款不会重开欠款。月值取每个窗口末日，不能相加 |

库存与作废以 UTC 事件转当地日期，不用固定时差。退款按实际交易日期，作废按系统时间。允许补录，因此补录历史交易可能更新对应历史月份。已确认的跨月冲减适用于发票退款和作废，工资更正和日常支出按各自账本原规则。已确认收入不等于已到账，净现金统计始终标记 includesPurchasePayments=false。未计入未录入费用、税费、折旧和库存归档损失，不应标为税后净利。

## 两个月的验收样例（澳元）

| 项目 | 2024-11 | 2024-12 | 合计或期末 |
| --- | ---: | ---: | ---: |
| 票面 | 380 | 50 | 430 |
| 退款冲减 | 0 | 130 | 130 |
| 作废冲减 | 0 | 150 | 150 |
| 净收入 | 380 | -230 | 150 |
| 耗材成本 | 60 | -35 | 25 |
| 日常费用 | 12 | 3 | 15 |
| 工资费用 | 50 | 0 | 50 |
| 经营利润 | 258 | -198 | 60 |
| 经营利润率 | 67.89% | — | 40% |
| 实收 | 200 | 20 | 220 |
| 期末未收 | 180 | 60 | 60 |
| 已记录现金净变动 | 200 | -182 | 18 |
| 采购 | 300 | 0 | 300 |

A 票 100，付清后次月退 30。B 票 200，收 100，次月退 100 再作废只冲余下 100，回补耗材成本 40。C 票 50 作废不回补，耗材成本 5 保留。D 票 80，次月收 20。12 笔汽油合计 12，第二页 2 笔。12 月工资现金支付 60，含已冲销但实际支付过的 10。

仅在隔离 CI 数据库执行现有流水线测试。reports_test.py 用合成数据及可回滚事务验证所有金额和逐月明细，也验证退清作废、历史作废后补退款、跨日和权限。设置 XT_REPORT_SAMPLE=1 可在测试容器 /tmp/financial-example.json 生成示例。应用环境禁用测试数据。不要向公开仓库写入真实报表。

管理员前端的页面、URL 状态、Boron/ApexCharts 组件、接口字段映射和实测记录见[财务概览与财务报表前端](finance-frontend.md)。
