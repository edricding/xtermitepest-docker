# 服务归档与部署交接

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

## 接口与数据库

前端见 dashboard/js 的 portal.js、inspection.js、documents.js，后端见 xtapi.py 和 archive.py。POST /api/services/{uuid}/archive/{action} 使用 multipart/form-data，必填 revision。仅管理员和指派技术员可写。单次请求最多 64 MiB，每批 1 至 20 张照片，每张最多 20 MiB、5000 万像素。

1. inspection 接收 report JSON 和 photos。服务器从预约读取客户、技术员和地点，按分计算报价，保存 inspections 快照及事前照片，状态变为 unsigned。重新保存预约会撤下未签署草稿，须重新初检。
2. approve 接收 name、consent、signature PNG 和 page JPEG。浏览器渲染含照片、报价和签名的长图，Pillow 转成单页 PDF。签名和 PDF 都上传成功后，在同一事务登记 approvals、documents 并锁单为 inspected。旧 PUT approve 已禁用。PDF 文字不可搜索。画面采用设备时间，数据库记录服务器 UTC 入库时间。
3. summary 接收 result、stage、plan 和事后 photos。须有已签署的 PDF。创建后续预约后禁止修改前单验收。
4. 迁移 0002_service_media.sql 新增 service_media，按 service_id 指向当前 inspection_id、document_id 和版本。photos.phase 为 before 或 after，历史版本加 old-。documents.checksum 保存 PDF 二进制 SHA-256。GET /api/services 返回报告和私有链接。GET /api/services/{uuid}/files/{文件ID或signature} 需登录，按订单和数据库记录读取。Documents 和打印按钮打开同一份签署 PDF。二维码仍为占位，发票已接入，见 [发票与库存](invoice-inventory.md)。

## 上线前必做

- 自动部署只更新镜像。先将 server/images.yml、server/xt.conf 的变更与 VM 的 /opt/xt/server 实际配置核对，保留环境文件、证书和挂载。旧构建入口另见 docker-compose.yml。验证并重载 Nginx，核对上传上限和超时。备份后按 operations.md 执行迁移和发布。
- 生产 API 使用 XT_ARCHIVE_BUCKET，值与 backup.sh 的私有桶一致。生产不得设置 XT_ARCHIVE_DIR，它优先于桶。使用 VM 服务账号默认凭据，检查元数据服务、访问范围及桶对象新增和读取权限。不要上传密钥或开放匿名访问。禁止自动导入旧 IndexedDB 和测试资料。
- 用授权测试订单验证初检、签署、验收，换设备查看照片与 Documents。核对三个目录、PDF 页数、照片、签名和 SHA-256。退出后访问应返回 401。回滚保留扩展表和对象。
- GCS 和 MySQL 不能共享事务。先校验，再上传，最后锁订单复核版本并提交。409 或中断时刷新确认后再试。部分上传或并发失败可能留下孤立对象。对照 photos.object_key、approvals.signature_object、documents.object_key 核查，禁止按日期直接删除。SQL 备份不包含文件。
- 当前依赖受信任员工浏览器提交签名与报告画面，未独立核验画面与数据库逐项相符或客户身份。正式对外前评估服务端渲染和验签。旧订单缺失的 PDF 须人工核对，不补造签名。

## 测试

dev.ps1 up 重建本地环境。backend/dev.py 的 CI 模式只用于隔离空库。测试覆盖初检报价、上传故障重试、重复签署、匿名访问、签名和 PDF 调阅、验收及多次跟进。手机宽度 Edge 使用模拟响应检查 22 行长报告画面。尚未在生产桶或真机验收。
