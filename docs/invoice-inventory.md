# 发票、库存和归档

## 当前规则

- 签署初检后才可开票。报价不预扣库存。开票时无论待付款、部分收款或已付款，都立即扣减耗材。设备和固定资产不能选作耗材。手输服务费不产生库存流水。
- 原报价商品沿用签署时的名称和售价。新增商品使用当前售价。库存行可改数量或删除，手工行可改描述和价格。服务器按分重算，折扣按各行累计金额比例分摊，最后一行消除舍入差异。同一商品合并出库。
- products.stock_value 是总成本（分），补货加采购金额，出库成本按总成本乘出库数量除原数量四舍五入，清空时带走全部成本。stock_movements 保存操作人、技术员、服务号、发票号、数量、余额、成本和销售金额。
- 逾期以阿德莱德当天超过 payBy 且状态 open 为准，只显示 overdue，并由定时检查给管理员生成一条站内提醒（见[站内通知](notifications.md)）。没有 24 小时自动作废、自动回补或自动退款。列表点处理，详情可确认收齐余款或人工作废。付款只增加差额支付记录。已读通知不代表已收款，确认收款或作废后才解除提醒。
- 含库存行时，作废弹窗的 Select2 必须明确选择回补库存或不回补库存，整张票统一处理。全部未使用才选回补。回补按原出库成本和数量做 reverse；不回补做 consumed 零数量流水，保留消耗成本。两种都冲减商品净销售额。无库存行直接作废。invoice_voids 记录选择、时间和操作人。已收款须先退清并登记才允许作废，见[收付款](payments.md)。作废后可重新开票，原编号与原始 PDF 保留。重开再次开列库存商品会再次出库，已用耗材如需更正重开，应先核对实物及累计出库数。
- 经营支出是独立的管理员费用账本，见[日常经营支出](expenses.md)。库存采购入库、发票、支付或退款不会自动生成支出；支出也不会反写库存、发票或支付。后续收入费用统计需要同时使用两边的只读数据时，应避免把已计入销售成本的采购再扣一次。

## 实现与权限

- backend/billing.py 处理商品、金额和流水。xtapi.py 注册接口。前端位于 dashboard/js 的 portal.js、inventory.js、billing.js 和 documents.js。
- GET /api/ledger 返回 inventory、movements 和 bills，按[权限](permissions.md)过滤。旧浏览器的演示库存和发票不导入。POST /api/products 仅管理员，op 为 new、receive、edit 或 archive。更改现有商品带 id、revision。删除为归档并核销余额，保留流水。
- POST /api/services/{uuid}/invoice 限指派技术员与管理员，员工只能开实收为零且总额大于零的待付款发票。multipart 字段 revision、settingsRevision、qrBox、invoice JSON 和 page JPEG，最大请求 24 MiB。服务端先核对已签报告、价格、数量和可用库存，再生成单页 PDF 并上传。事务中重新检查订单和库存，按商品编号锁行，写发票、支付、出库及文档。active_service 唯一约束限制每单一张有效发票。编号 INV-YYYYMMDD-0001 以阿德莱德当天为准，浏览器预览，数据库 sequences 核准。冲突返回 409，刷新后重新开票。
- POST /api/invoices/status 仅管理员，传 number、expected、state、expectedPaid 和 expectedRefunded（累计分，缺省为零）。paid 补齐余款，cancelled 要求 restock 为 yes 或 no。锁行检查预期状态，重复变更不会重复入账。数据库保留开具快照，页面叠加当前支付与作废状态。

## 归档和上线

先阅读 [服务归档](service-archive.md)。执行迁移 0002 和 0003_invoice_voids.sql。私有桶或本机 uploads 下按实际预约日期查找，例如

```text
services/2026/12/17/XT00120261217001/invoices/INV-20261217-0001/<文档ID>.pdf
```

invoices.snapshot.invoicePdf 指向 /api/services/{uuid}/files/{文档ID}，documents.kind 为 invoice。查看文档与打印读取开具时的原件，后续付款、作废不重写文件。状态请以后台为准。文件上传失败不会扣库存。上传后数据库冲突可能遗留无引用对象，须核对 documents.object_key 后人工处理。

本机使用临时 MySQL 表和临时文件测试，Edge 使用模拟接口验证长发票画面及作废选择。上线前核对 VM 容器配置、私有桶写入和读取、跨设备状态、签名与原件。服务器按[设置](settings.md)核对开票资料，PDF 画面仍由客户端生成，后续需增加服务端渲染。

## 操作日志

商品新建/编辑/删除、每次真实入库/出库/退回/耗用/删除核销，以及发票开具、收款、退款、作废接入[管理员操作日志](audit-logs.md)。库存日志由原 `billing.move` 同事务追加，不改扣料/加权成本/编号规则；after 记安全金额分、数量、余额、成本/价值变化、销售价/收入和相关发票/订单编号。一次开票的 `invoices.created` 与自动 `inventory.stock_issued`（可能多条）共享服务端 correlation 和真实操作者，可按关联号追到订单、发票；作废 `invoices.voided` 与 `stock_returned` 或 `stock_consumed` 同理。日志不复制发票完整快照、银行、对象键、PDF/二维码或签名 URL；审计失败回滚数据库，已上传外部归档的孤立对象仍由原人工核对流程处理，不重复上传。
