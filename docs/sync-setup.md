# 在两台设备间接着学

电脑上圈过的课本、手机上刚做完的题，都可以通过你自己的网盘或存储桶同步。知隅沿用了 [Obsidian 的 Remotely Save](https://github.com/remotely-save/remotely-save) 支持多种存储服务的思路。请给知隅单独留一个空文件夹或私有桶，和笔记库分开放。

在本地独立模式打开 **设置 → 同步 → WebDAV / S3**。先选存储类型，再选服务。两台设备要指向同一个目录或桶，凭据分别在本机填写。

| 你已有的服务 | 在知隅里选择 | 需要准备 |
| --- | --- | --- |
| 坚果云 | WebDAV → 坚果云 | 账号和应用密码，目录由知隅创建 |
| Nextcloud | WebDAV → Nextcloud | 文件设置里的 WebDAV 地址、用户名和应用密码 |
| 群晖 NAS 或其他 WebDAV | WebDAV → 自定义 | 已建好并有读写权限的 HTTPS 文件夹地址、用户名和密码 |
| Cloudflare R2 | S3 → Cloudflare R2 | 账户 ID、桶名、Access Key ID 和 Secret Access Key |
| 其他 S3 兼容服务 | S3 → 自定义 | 完整的 HTTPS 桶地址、签名区域和一对访问密钥 |

**检查读写并保存** 会用临时文件验证写入、读取、列出和删除权限。通过检查后，点 **立即同步** 才会双向合并所有空间的原文件、学习记录和删除操作。第一次连接前，可以分别给两端做一份[离线归档](v0.3-study-guide.md#transfer)。平时在电脑上学完点一次同步，拿起手机后再点一次，就能接着学。

## 获取 WebDAV 地址和密码

**坚果云**　到「账户信息 → 安全选项 → 第三方应用管理」[为知隅创建应用密码](https://help.jianguoyun.com/?p=2064)。选中坚果云后，存储地址固定为 `https://dav.jianguoyun.com/dav/VeraFolio`。如果目录单次列出达到 750 项，知隅会停止同步，以免漏掉记录。此时可用离线归档转移资料。

**Nextcloud**　打开「文件 → 文件设置」，复制 [WebDAV 地址](https://docs.nextcloud.com/server/latest/user_manual/en/files/access_webdav.html)，在「个人设置 → 安全」生成应用密码。粘贴完整地址，保留安装子目录和用户 ID。知隅会在该账号下创建 `VeraFolio` 文件夹。

**群晖 NAS**　在 [WebDAV Server](https://kb.synology.com/en-sg/DSM/tutorial/How_to_access_files_on_Synology_NAS_with_WebDAV) 中启用 HTTPS，确认端口和证书，然后为同步账号分配专用共享目录的读写权限。默认 HTTPS 端口是 `5006`，自定义端口以 NAS 设置为准。

<details>
<summary>对照一组示例地址</summary>

| 服务 | 在知隅里填入 | 实际使用的目录 |
| --- | --- | --- |
| Nextcloud | `https://cloud.example.com/school/remote.php/dav/files/student/` | `https://cloud.example.com/school/remote.php/dav/files/student/VeraFolio` |
| 群晖 NAS | `https://nas.example.com:5006/study/VeraFolio` | 共享目录 `study` 下已建好的 `VeraFolio` |
| 自建 WebDAV | `https://dav.example.com/study/` | 已建好的 `study` |

把示例域名、端口、用户名和共享目录换成自己的。使用可直接访问文件的 WebDAV 地址，分享链接和网页登录地址无法完成读写检查。

</details>

## 连接 Cloudflare R2 或其他 S3

在 [R2 控制台创建一个私有桶](https://developers.cloudflare.com/r2/buckets/create-buckets/)，从账户页复制 Account ID。为这个桶[创建对象读写令牌](https://developers.cloudflare.com/r2/api/tokens/)，权限选 `Object Read & Write`，范围只选这个桶。把生成的 Access Key ID 和 Secret Access Key 分别填入知隅。令牌值本身无法用作这两项密钥。

R2 预设会生成 `https://<账户ID>.r2.cloudflarestorage.com/<桶名>`，并固定使用[签名区域 `auto`](https://developers.cloudflare.com/r2/api/s3/api/)。有地域限制的桶请选择「S3 → 自定义」，在控制台给出的专属端点后加上桶名，区域仍填 `auto`。

其他 S3 服务请使用厂商提供的桶地址和签名区域。地址要指向桶根目录，例如 `https://s3.example.com/verafolio-study`。密钥需要能列出、读取、上传和删除该桶中的对象。

<details>
<summary>从网页连接时如何配置跨域访问</summary>

Windows 和 Android 客户端直连存储服务。用浏览器时，存储端需要允许知隅网页所在的来源访问。坚果云在本机 Vite 开发网页有专用转发，其他服务仍然直连。

在 R2 的「Settings → CORS Policy」添加[跨域规则](https://developers.cloudflare.com/r2/buckets/cors/)。将示例中的 `https://study.example.com` 换成知隅网页的实际来源，包含协议、域名和非默认端口，去掉路径和末尾斜杠。本机开发时可以是 `http://localhost:5173`。

```json
[
  {
    "AllowedOrigins": ["https://study.example.com"],
    "AllowedMethods": ["GET", "PUT", "DELETE"],
    "AllowedHeaders": ["Authorization", "x-amz-date", "x-amz-content-sha256"]
  }
]
```

自建 WebDAV 的服务器或反向代理需要响应 `OPTIONS` 预检，允许 `MKCOL`、`PROPFIND`、`PUT`、`GET`、`DELETE` 以及 `Authorization` 和 `Depth` 请求头。若托管服务不支持配置跨域访问，可使用客户端。

</details>

## 想换服务时

切换服务或修改目标地址会清空表单中的凭据。新目标通过检查并保存后才会替换旧配置。「移除本机同步配置」只断开这台设备的连接，云端文件仍在原处。要停用原来的访问权限，可以在服务商后台撤销对应的应用密码或密钥。

只想转移几个空间，可以使用[离线归档](v0.3-study-guide.md#transfer)。已经自建知隅服务的用户也可以通过[同步中心](development.md#hub)合并本地记录。
