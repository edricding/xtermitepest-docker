# 服务归档与部署交接

## 发票排版

生成 PDF 时仅截取 .bill，排除管理员收退款面板。html2canvas 绘制数字时使用比例字宽，截取副本须关闭等宽数字和金额、编号的自定义字距。检查金额、Reference 和页脚编号，避免数字 1 后出现多余空白。已归档 PDF 不自动覆盖。

## 文件位置

在私有桶的 services 下按阿德莱德上门日期和订单编号查找。改期后订单号不变，以实际预约日期为准。开发环境对应 E:/_temp_for_codex/xtermitepest/uploads。示例使用虚构编号。

```text
services/2026/12/17/XT00120261217001/
  photos/before/<UTC时间-随机批号>/01.jpeg
  photos/after/<UTC时间-随机批号>/01.jpeg
  initial-inspection/<UTC时间-随机批号>/
    signature.png
    XT00120261217001-signed.pdf
```

每批单独保存。照片保留原文件及元数据，路径不含客户资料或原文件名。旧批次与重试残留可能同时存在，以 MySQL 指针为准。不要对 services 套用备份清理策略。

管理员日常支出凭证复用同一私有归档服务，但不放入 `services/`，也不生成扫码令牌：

```text
expenses/2026/11/123/<32位随机十六进制>.png
```

年月取自发生日期，`123` 是支出自增 ID，扩展名为检测出的真实类型。只通过管理员会话的 `/api/expenses/{id}/attachment` 读取，不开放公开路由；对象键不写进响应。归档/替换失败、旧对象未引用等边界见[日常经营支出](expenses.md)。

## 接口与数据库

前端见 dashboard/js 的 portal.js、inspection.js、documents.js，后端见 xtapi.py 和 archive.py。POST /api/services/{uuid}/archive/{action} 使用 multipart/form-data，必填 revision。仅管理员和指派技术员可写。单次请求最多 64 MiB，初检和最终验收均可省略 photos，每批 0 至 20 张照片，空批次表示当前阶段不附照片，每张最多 20 MiB、5000 万像素。

1. inspection 接收 report JSON 和 photos。服务器从预约读取客户、技术员和地点，按分计算报价，保存 inspections 快照及事前照片，状态变为 unsigned。修改预约、改派或重新报价前须先作废当前报价。
2. approve 接收 name、consent、signature PNG 和 page JPEG。浏览器渲染含照片、报价和签名的长图，Pillow 转成单页 PDF。签名和 PDF 都上传成功后，在同一事务登记 approvals、documents 并锁单为 inspected。旧 PUT approve 已禁用。PDF 文字不可搜索。画面采用设备时间，数据库记录服务器 UTC 入库时间。
3. summary 接收 result、stage、plan 和事后 photos。须有已签署的 PDF。创建后续预约后禁止修改前单验收。
4. 迁移 0002_service_media.sql 新增 service_media，按 service_id 指向当前 inspection_id、document_id 和版本。photos.phase 为 before 或 after，历史版本加 old-。documents.checksum 保存 PDF 二进制 SHA-256。GET /api/services 返回报告和私有链接。GET /api/services/{uuid}/files/{文件ID或signature} 需登录，按订单和数据库记录读取。Documents 和打印按钮打开同一份签署 PDF。新归档文件支持扫码，发票已接入，见 [发票与库存](invoice-inventory.md)。

## 上线前必做

- 自动部署只更新镜像。先将 server/images.yml、server/xt.conf 的变更与 VM 的 /opt/xt/server 实际配置核对，保留环境文件、证书和挂载。旧构建入口另见 docker-compose.yml。验证并重载 Nginx，核对上传上限和超时。备份后按 operations.md 执行迁移和发布。
- 生产 API 使用 XT_ARCHIVE_BUCKET，值与 backup.sh 的私有桶一致。生产不得设置 XT_ARCHIVE_DIR，它优先于桶。使用 VM 服务账号默认凭据，检查元数据服务、访问范围及桶对象新增和读取权限。不要上传密钥或开放匿名访问。禁止自动导入旧 IndexedDB 和测试资料。
- 用授权测试订单验证初检、签署、验收，换设备查看照片与 Documents。核对三个目录、PDF 页数、照片、签名和 SHA-256。退出后访问应返回 401。回滚保留扩展表和对象。
- GCS 和 MySQL 不能共享事务。先校验，再上传，最后锁订单复核版本并提交。409 或中断时刷新确认后再试。部分上传或并发失败可能留下孤立对象。对照 photos.object_key、approvals.signature_object、documents.object_key 核查，禁止按日期直接删除。SQL 备份不包含文件。
- 当前依赖受信任员工浏览器提交签名与报告画面，未独立核验画面与数据库逐项相符或客户身份。正式对外前评估服务端渲染和验签。旧订单缺失的 PDF 须人工核对，不补造签名。

## 测试

dev.ps1 up 重建本地环境。backend/dev.py 的 CI 模式只用于隔离空库。测试覆盖初检报价、上传故障重试、重复签署、匿名访问、签名和 PDF 调阅、验收及多次跟进。手机宽度 Edge 使用模拟响应检查 22 行长报告画面。尚未在生产桶或真机验收。

## 扫码查看和下载

- 适用于本版本新签署的初检报告和新开具的发票。未签草稿无公开链接。旧 PDF 保持原件，不追溯开放，也不替换其中的旧占位图。
- 浏览器按实际打印布局计算 qrBox，提交像素坐标和边长。服务器用 secrets.token_urlsafe(24) 生成独立随机令牌，将二维码嵌入长图再转成单页 PDF，写入私有归档。另存同名 .pdf.qr.png，供员工登录后的文件详情显示。二维码图片也含访问凭证，必须与 PDF 一同保护、备份和对账。
- documents.token_hash 使用现有唯一索引保存 SHA-256，无新增迁移。只有提交归档事务后链接才生效。GET /api/pdf/{token} 返回原始 PDF，追加 ?download=1 强制下载。服务器检查文件摘要、类型和状态。未签、作废、无效或已撤销链接返回 404。发票付款不影响原件。作废后重开使用独立令牌。内部文件路径及二维码 PNG 仍需登录。
- 拿到二维码或链接即可读取该文件，无需登录、默认不设截止日期。不要在日志、工单、Git 或第三方分析系统记录链接。泄露时按文档 ID 将 token_hash 置空可停用该码，不要删除原件。下载到用户设备上的副本无法收回。
- 上线前在 VM 同步 server/images.yml、server/xt.conf（旧入口另核对 docker-compose.yml），确认 API 容器设置 XT_PUBLIC_ORIGIN 为外部可访问的 HTTPS 站点根地址，默认 https://34.151.115.207。不要拼接请求 Host。关闭 /api/pdf/ 访问日志，检查反向代理和监控是否脱敏。重建 API、重载 Nginx，并刷新后台静态资源，旧客户端不发送 qrBox 会无法归档。
- 本机 compose.dev.yml 默认 http://localhost:8080，仅供同机测试，手机不能通过自身 localhost 访问电脑。将来启用域名时，先保留旧 IP 的 HTTPS 证书和访问路由，再切换新文件的 XT_PUBLIC_ORIGIN。修改配置不会改变已经打印的二维码。
- 生产验收时用授权测试订单，手机退出登录后分别扫描两份文件，检查内联查看、下载和原件一致性，再核对发票作废后原码不可用。测试令牌不要写进交接文档。

## 操作日志

初检/签署/验收和开票/作废相关操作写[管理员操作日志](audit-logs.md)，只记安全业务字段、照片数量/替换标记、实际签署人姓名与 `customer` 身份，不记签名图片、同意长文、PDF/base64、二维码、私有对象键、令牌或签名 URL。外部归档上传发生在最终发票数据库事务前；审计/业务事务失败可回滚数据库记录，但已上传的孤立外部对象不会被撤销，不重试上传或假装外部操作回滚。

## 初检远程签署

管理员或指派技术员在未签初检报告上复制链接或发送邮件。每次操作替换旧链接，签署期限为 7 天。持链接即可签署，不核验客户身份。先核对收件人，单独发送。改动预约或更新初检后，需重新分享。现场签字仍可用。

客户签署后，服务器按初检快照生成带签名、同意内容、时间和二维码的 PDF，写入原私有归档。原链接长期可查看该文件。后台沿用初检签署通知。若签署时邮箱仍匹配，系统尝试发送已签链接。邮件失败不会撤销签名。先查看报告状态，再决定是否重发邀请。

### General pest report

一般除虫报告复用 documents，kind=pest，按服务单递增 revision。私有 services/年/月/日/服务号/general-pest/ 下存草稿 JSON（含照片签名）与出具的 PDF，校验 SHA-256。恢复时同时还原数据库和对应对象版本，不删除旧草稿。上传后事务失败可能有孤立对象，按数据库指针恢复。签发原件可通过七天签名链接分享或作为邮件附件发送，旧报告首次递送时生成独立签名密钥，不改变原初检、发票或库存。

新编辑器沿用草稿和锁定文件接口，重开已出具报告直接读取存档。新 PDF 使用 jsPDF 封装浏览器绘制的页面，支持中英文，正文不可全文搜索。

## 服务报价单作废

验收前，管理员或指派技师填写原因并勾选确认后可作废。已签 PDF 保留原文件，待签报价生成未签作废 PDF。通过作废历史查看操作人、时间、原因及文件。旧签署链接失效，重新出具后必须重新签署。完成验收后锁定报价，方可开票。既有发票不变。

验收后，上传最终报告与在线出具共用同一条服务的 pest 文档。上传不要求在线草稿，保留原 PDF 字节和校验值，归档后不可替换。已有草稿保留历史，停止编辑。断网时先检查 Documents，确认尚未归档再重试。
