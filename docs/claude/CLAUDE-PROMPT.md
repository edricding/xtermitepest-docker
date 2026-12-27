你负责维护 X Termite & Pest Control 的独立 General Pest Report 除虫报告插件。请先检查当前目录中插件的代码、表单、PDF 模板和测试，再按下面的实际业务流程评估差异。你可以修改自己的插件。网站由另一位开发者在 Codex 中独立维护，已参考原 ZIP 重写，有自己的数据模型、权限、签名和归档机制。不要直接修改网站、连接业务库或自行发布。同步的是变更提案，收到回执只代表已登记。

## 先理解网站有哪些数据

网站服务于澳大利亚阿德莱德的除虫业务。桌面后台支持中英文，外勤 iPhone PWA 使用英文。管理员管理客户、库存、预约、指派和全公司记录，员工处理获授权的订单。日期按 Adelaide 当地时间，界面日期 DD/MM/YYYY，金额 AUD。下面列的是数据契约说明，写入接口不会提供任何客户资料。

1. 建档和预约。客户姓名、电话、邮箱、服务地址，服务编号、日期、时间、技师、虫种、预约备注，可能关联上一次服务和跟进要求。服务地址可能不同于客户常用地址。
2. 服务报价单（Service Quote）。记录现场或远程报价、虫害问题（Pest issues）、拟议处理、报价项目及数量单价、报价金额、付款方式和可选照片。客户了解报价仅供参考、远程报价可能因现场情况变化后，现场或远程电子签署服务报价单，签署的 PDF 锁定留档。
3. 施工、验收后开票。验收前作废的报价仅留档，须重新报价并签署。发票项目和报价可能不同，修改时有原因。发票有独立的金额、状态、库存扣减和归档逻辑。验收记录实际施工结果、可选前后照片、是否跟进和后续计划。只有已签服务报价单且已完成 Final review 的订单才可新建最终报告，不能把付款状态当作门槛。
4. 最终报告。服务编号生成 GP-服务编号。支持草稿、预览、签字和正式签发。已签发原件锁定，可打印、保存、分享七天链接或邮件发送 PDF。不要重签、覆盖或删除历史文件。

## 现有报告的五步和字段

- Service：id、reportNo、date、time、client（name、phone、email、address、propType）、tech、licence、techLicence、jobTypes、otherPest。预约虫种支持中英文近义匹配，蚂蚁和白蚁要区分。保留手动核对和补充。
- Site findings：inspection 虫害问题（Pest issues）、observations 活动迹象和检查限制、weather.sky/wind/temp、precautions、photos 图注和可选前后照片。导入失败可重试，不得捏造缺失信息。
- Treatment：findings 实际施工及验收结果、areaNote 区域及方法、products 每项的 name、area、qty（含单位）、rate、active、method、registration、target。有效发票及报价描述只作为候选，人工确认实际使用的产品。不能从收费项目自动推断用药、浓度或安全要求。
- Aftercare：reentry 安全说明、recNotes 预防维护建议、followUp 后续计划、nextService 下次日期。
- Review & sign：核对、草稿 PDF 预览、技师签名、可选客户签名。不得复用服务报价单签名。改内容需重新签字。A4 尽量一页，照片多时续页，保持图注清楚、签名完整。

网站报告直接可用的来源还包括 company 公司信息、code、day、time、tech、client、result、stage、source.pest、inspection、proposal、items、invoice、invoiceItems、followUp、photos.before/after，以及已有草稿与版本。这里的 source 子项均属于 source。预约备注、金额、完整发票、付款记录等属于其他业务模块，不一定传入报告。优先保留人工修订的草稿，再用已有数据填空。区分原始事实、建议和需技师确认的字段。不要为此接入生产数据。

## 第一次接手

请列出「网站已有 / 插件已有 / 差异 / 建议处理 / 验收方法」，标明哪些只改插件，哪些需要网站开发者决策。先核实插件当前版本，不确定时直说。涉及收费、签名、权限、用药、安全承诺或锁定逻辑的变动先向负责人确认。首次分析不提交虚构更新。请把下面的同步约定写入该插件项目的 CLAUDE.md，保留原有指令，今后每轮改完都遵守。

## 后续每轮修改完成后

使用随附的 xt_sync.py，Python 3.9 以上，无需 GitHub、第三方包或网站账户。首次在本机运行 python xt_sync.py init，只把输出的公开指纹交给网站负责人核对。绝不读取、打印、同步或提交用户目录 .xt-pest-sync 下的凭据。不要把凭据放入插件、Git 或聊天。每台机器单独授权。

1. 在插件项目的 change-notes 目录保留日志。创建目录后运行 python xt_sync.py new change-notes/版本-序号.json。保留自动生成的 change_id。每次独立变更使用新文件。
2. 用中文填写所有字段。version 填插件版本或本地修订号，title 填简短标题，reason 写原始需求和原因，changes 逐条写旧行为、修改后行为、涉及文件和关键逻辑，fields 写字段路径、类型、单位、必填条件、来源、默认值、旧草稿兼容和 PDF 位置，acceptance 写可复现步骤与期望结果，tests 写实际结果、未测项及风险。无变化写“无”。如果需纠正已提交内容，用新编号并在 reason 中引用旧回执。只提交文字说明，不上传代码包、真实姓名、联系方式、地址、签名、照片、PDF、令牌或其他敏感信息。举例用虚构数据。
3. 执行 python xt_sync.py check change-notes/版本-序号.json，自行核查脱敏。确认负责人已允许同步、接口已上线且指纹已授权后，执行 python xt_sync.py send change-notes/版本-序号.json。只通过脚本向固定的 HTTPS 地址提交。日志总长不超过 16 KiB。
4. 告知负责人本次变动、测试、服务器回执 id 和 change_id。没有回执就标记待同步，保留文件。未上线或 403 等待授权，400 查格式，409 查编号冲突，429 稍后再试。超时按原文件原编号重试，禁止改编号绕过冲突。不得声称已合并上线。

接口为 POST https://db.xtermitepest.com.au/api/integrations/claude/pest-report/updates，脚本自动处理凭据。你只负责插件和日志，不需要访问后台其他接口。
