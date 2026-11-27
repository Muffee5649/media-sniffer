# 从 CDN 获取源文件的原理

本文记录 media-sniffer 如何从笔记页面拿到无水印、全分辨率的 CDN 原图，以及如何稳定地把字节流交付给浏览器 / CLI。

## 整体链路

```
分享文案 / 短链
   → extractShareUrl        从文案里提取链接
   → resolveShareUrl        手动跟随 xhslink 短链重定向
   → fetchNote              抓取笔记页 HTML
   → parseInitialState      解析内联 window.__INITIAL_STATE__
   → extractImages          取 fileId 并拼 CDN 原图地址
   → 服务端代理 / 直接 fetch 拉取二进制
   → 浏览器预览、单张下载、ZIP 打包 / CLI 落盘
```

解析逻辑集中在 `server/utils/core.ts`，Web 服务端接口与 CLI 共用这一份核心，避免两套实现产生分歧。

## 涉及的目录结构

只列出与本原理相关的服务端文件：

```
server/
├── api/                          # 入口层：只负责参数校验与响应交付
│   ├── parse.post.ts             # 链接 → 笔记元信息 + 图片地址列表
│   ├── image.get.ts              # 单图代理 / 附件下载
│   └── download.post.ts          # 多图 + 实况视频打包 ZIP
└── utils/
    ├── core.ts                   # ★ 解析内核：短链 → __INITIAL_STATE__ → fileId 拼原图
    ├── binary.ts                 # ★ 字节流层：UA/Referer、域名白名单、HEIC 转 JPEG
    ├── http.ts                   # 错误响应与请求体校验
    └── zip.ts                    # ZIP 写入（打包交付）
```

**与链路的对应关系**

| 链路阶段 | 文件 |
| --- | --- |
| 提取链接、跟随短链 | `server/utils/core.ts` |
| 抓页面、解析 `__INITIAL_STATE__` | `server/utils/core.ts` |
| 由 `fileId` 拼 CDN 原图 | `server/utils/core.ts` |
| 拉取二进制、HEIC 转码、白名单 | `server/utils/binary.ts` |
| 代理交付 / 附件下载 | `server/api/image.get.ts` |
| 批量打包 | `server/api/download.post.ts` + `server/utils/zip.ts` |

> 完整项目目录结构见 [项目结构说明](./project-structure.md)。

## 一、核心思路：不用签名 URL，用 fileId 拼原始地址

页面 `__INITIAL_STATE__` 的 `imageList[].infoList` 会给出带签名的 H5 图片地址（`imageScene: H5_DTL` / `H5_PRV`）。项目取 `item.fileId` 拼原图地址，并**优先复用签名地址的域名**，推导失败才退回固定域名：

```ts
const FALLBACK_IMAGE_ORIGIN = 'https://sns-img-qc.xhscdn.com'

function resolveOriginalUrl(fileId, signedUrl) {
  const fallbackUrl = `${FALLBACK_IMAGE_ORIGIN}/${fileId}`
  if (!signedUrl) return { url: fallbackUrl }
  try {
    const { hostname, origin } = new URL(toHttps(signedUrl))
    if (hostname.endsWith('.xhscdn.com')) {
      return { url: `${origin}/${fileId}`, fallbackUrl }
    }
  } catch {
    // 签名地址异常，走固定域名
  }
  return { url: fallbackUrl }
}
```

原理：

- `fileId` 本质是 CDN 上的**对象 Key**，`infoList` 里的 URL 只是 CDN 图片处理服务对外的"变体地址"。
- 用 `{域名}/{fileId}` 访问拿到的是**原始上传件**：全分辨率、无水印。
- 域名从签名地址的 `origin` 推导，平台更换 CDN 子域时无需改代码；`sns-img-qc.xhscdn.com` 仅作为兜底常量。
- 签名 URL 本身通常带缩放/水印参数且会过期，不适合作为下载源。

## 二、缩略图与预览：CDN 的 imageView2 即时处理

原图可能是 HEIC，浏览器无法直接显示；列表页也不需要全尺寸。因此在原图地址后拼接图片处理参数（七牛风格）：

```ts
thumbUrl:   `${originalUrl}?imageView2/2/w/720/format/jpg`
displayUrl: `${originalUrl}?imageView2/2/w/1440/format/jpg`
```

含义：宽度 720 / 1440，输出 JPEG。**只有下载原图时才不带这些参数**，从而始终保留原始画质。

## 三、为什么需要服务端代理

浏览器直连 `xhscdn.com` 会遇到两个问题：跨域无法读取、CDN 防盗链校验 `Referer` / `User-Agent`。因此前端预览图统一走本地代理：

- 前端包装地址：`/api/image?url=...&fallback=...`
- 服务端 `server/api/image.get.ts` 调用 `fetchBinary`，携带移动端 UA 与 `Referer: https://www.xiaohongshu.com/` 请求上游，再把二进制原样返回，并设置 `cache-control: max-age=3600`。
- `download=1` 时追加 `content-disposition: attachment`，并用实际 `content-type` 修正文件扩展名，避免原图格式与文件名不一致。

### HEIC 兜底

原图若为 HEIC / HEIF，`fetchBinary` 会再请求一次带 `?imageView2/2/format/jpg` 的地址，借助 CDN 转码拿到 JPEG。CLI 中的 `downloadOne` 是同一逻辑的本地版本。

### 固定域名兜底

原图域名优先从签名地址的 `origin` 推导，`fallbackUrl` 则保存用固定域名 `https://sns-img-qc.xhscdn.com/{fileId}` 拼出的地址。当推导出的地址失效（404 / 403）时，`fetchBinary` 按 `[target, fallback]` 顺序退回固定域名重试。若签名地址缺失或不属于 `*.xhscdn.com`，`url` 直接使用固定域名。

## 四、三种下载路径

1. **单张直下**：前端拼接 `/api/image?...&download=1&name=...` 后通过 `a.click()` 保存，逐个下载并加 350ms 间隔，避免多文件下载被浏览器拦截。
2. **ZIP 打包**：`server/api/download.post.ts` 用 4 个并发 worker 拉取图片与实况视频，再用自实现的 store 模式 ZIP 写入器（`server/utils/zip.ts`）打包，零第三方依赖。
3. **CLI**：`cli.ts` 直接 `fetch` 到本地目录，按 `image_01.jpg` / `image_01_live.mp4` 命名。

## 五、安全与边界

- 仅允许 `https` 且 `hostname` 以 `.xhscdn.com` 结尾的地址，避免被当作任意 URL 代理（SSRF）。
- 单次最多下载 60 张。
- 上游请求 30 秒超时。
- 可选 `XHS_COOKIE`，用于需要登录才能查看全文的笔记。
- 请求体上限 200KB，并要求是合法 JSON。

## 六、一句话总结

项目的"原图"能力来自 `fileId` → `{CDN 域名}/{fileId}` 这条规则（域名优先从签名地址推导，`sns-img-qc.xhscdn.com` 兜底）；能稳定拿到字节流，是因为所有 CDN 请求都放在服务端、携带伪造的 UA / Referer 走代理，并配合 HEIC 自动转码。

## 链接索引

| 关注点 | 位置 |
| --- | --- |
| 解析核心 / 图片地址构造 | `server/utils/core.ts` |
| 二进制拉取 / 白名单 / HEIC 转码 | `server/utils/binary.ts` |
| 图片代理接口 | `server/api/image.get.ts` |
| ZIP 打包接口 | `server/api/download.post.ts` |
| ZIP 写入实现 | `server/utils/zip.ts` |
| 前端请求封装 | `app/api/note.ts` |
| 页面交互 | `app/pages/xhs.vue` |
| CLI 入口 | `cli.ts` |
