# media-sniffer · 笔记图片提取

粘贴小红书分享链接或整段分享文案，自动解析笔记中的全部图片与实况视频，支持网页预览、单张下载、ZIP 打包以及命令行批量下载。

> 由作者独立开发，仅用于个人学习与技术交流，请尊重原作者版权。

## 功能特性

- 支持短链（`xhslink.com` / `xhslink.cn`）、笔记链接和整段分享文案，自动提取其中的链接
- 解析笔记标题、作者、描述与全部图片，优先使用去水印的 CDN 原图
- 支持实况图对应的视频（mp4）一并下载
- Web 端支持图片灯箱预览、全选 / 多选、直接下载与 ZIP 打包下载
- HEIC / HEIF 原图自动转换为 JPEG，避免无法直接查看
- 服务端代理图片请求，绕过跨域与防盗链限制
- 深色模式、移动端适配
- 提供 CLI，可在本地批量下载原图

## 技术栈

- [Nuxt 4](https://nuxt.com/) + Vue 3 + TypeScript
- Nitro 服务端接口（解析、图片代理、ZIP 打包）
- 零第三方解析依赖，直接读取页面内联的 `window.__INITIAL_STATE__`

## 快速开始

要求 Node.js `^20.19.0` 或 `>=22.12.0`。

```bash
# 安装依赖
npm install

# 启动开发服务器（默认 http://localhost:3000，自动跳转到 /xhs）
npm run dev

# 类型检查
npm run typecheck

# 生产构建与预览
npm run build
npm run preview
```

## 命令行用法

除网页外，也可以直接在终端批量下载笔记原图：

```bash
npm run cli -- <链接或分享文案> [选项]
```

| 选项 | 说明 |
| --- | --- |
| `--out <目录>` | 图片保存目录，默认 `./downloads` |
| `--json` | 额外输出笔记元信息 JSON |
| `--dry-run` | 只解析链接和图片地址，不下载 |
| `--cookie <cookie>` | 浏览器登录后的 Cookie，也可用环境变量 `XHS_COOKIE` |

示例：

```bash
npm run cli -- "https://xhslink.cn/o/550Lng3OQV4"
npm run cli -- "分享文案 https://www.xiaohongshu.com/discovery/item/xxx?xsec_token=..." --out ./pics
```

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `XHS_COOKIE` | 可选。部分笔记需要登录才能访问，配置浏览器中的 Cookie 后即可解析 |

## 目录结构

```
app/
├── app.vue                 # 站点入口：路由出口 + 全局提示
├── pages/xhs.vue           # 小红书图片提取页面
├── api/note.ts             # 前端请求封装（解析 / 打包 / 下载地址）
├── components/             # 顶栏、解析面板、结果网格、灯箱、提示等
├── composables/            # 主题与全局 Toast
├── types/note.ts           # 笔记与图片类型定义
└── assets/css/styles.css   # 全局样式
server/
├── api/parse.post.ts       # 解析笔记接口
├── api/image.get.ts        # 图片代理 / 直接下载接口
├── api/download.post.ts    # 图片 + 实况视频打包为 ZIP
└── utils/                  # 解析核心、HTTP、二进制抓取、ZIP 构建
cli.ts                      # 命令行入口，复用解析核心
```

## 接口说明

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/parse` | 传入 `{ text }`，返回笔记元信息与图片列表 |
| `GET` | `/api/image?url=...` | 代理图片请求，`download=1&name=...` 时以附件下载 |
| `POST` | `/api/download` | 传入选中的图片 / 实况视频地址，返回 ZIP 压缩包 |

## 免责声明

本项目由作者独立开发，仅用于个人学习与技术交流。请勿用于任何商业用途或大规模抓取。
