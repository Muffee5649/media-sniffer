# 项目结构说明

media-sniffer 是一个基于 Nuxt 4 的小红书笔记图片提取工具，前端提供预览与下载界面，后端（Nitro）负责解析笔记页、代理 CDN 资源并打包下载，另有 CLI 复用同一套解析核心。

## 目录树

```
media-sniffer/
├── app/                              # 前端（Nuxt 4 app 目录）
│   ├── app.vue                       # 站点入口：路由出口 + 全局 Toast
│   ├── pages/
│   │   └── xhs.vue                   # 小红书图片提取页面：解析、选择、下载
│   ├── api/
│   │   └── note.ts                   # 前端请求封装：parse / 代理地址 / ZIP
│   ├── components/
│   │   ├── AppHeader.vue             # 顶栏（主题切换等）
│   │   ├── ParsePanel.vue            # 链接/文案输入与解析按钮
│   │   ├── NoteResult.vue            # 结果区：全选、统计、下载按钮
│   │   ├── ImageCard.vue             # 单张图片卡片
│   │   ├── ImageLightbox.vue         # 图片灯箱预览（左右切换）
│   │   └── ToastHost.vue             # 全局提示容器
│   ├── composables/
│   │   ├── useTheme.ts               # 深色模式
│   │   └── useToast.ts               # 全局 Toast 状态
│   ├── types/
│   │   └── note.ts                   # NoteMeta / NoteImage 类型
│   └── assets/css/
│       └── styles.css                # 全局样式
│
├── server/                           # 后端（Nitro 服务端）
│   ├── api/
│   │   ├── parse.post.ts             # POST /api/parse    解析笔记元信息与图片列表
│   │   ├── image.get.ts              # GET  /api/image    图片代理 / 附件下载
│   │   └── download.post.ts          # POST /api/download 打包 ZIP（含实况视频）
│   └── utils/
│       ├── core.ts                   # 解析核心：短链、__INITIAL_STATE__、fileId 拼原图
│       ├── binary.ts                 # 二进制拉取：UA/Referer、白名单、HEIC 转码
│       ├── http.ts                   # 统一错误响应、请求体大小校验
│       └── zip.ts                    # 零依赖 ZIP 写入（store 模式）
│
├── public/                           # 静态资源
├── cli.ts                            # CLI 入口，复用 server/utils/core.ts
├── nuxt.config.ts                    # Nuxt / Nitro 配置
├── tsconfig.json                     # TypeScript 配置
├── package.json
├── README.md
└── docs/
    ├── project-structure.md          # 本文档
    └── cdn-source-image-flow.md      # CDN 原图获取原理
```

## 分层说明

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 页面层 | `app/pages` | 交互与状态：输入、选择、预览、触发下载 |
| 组件层 | `app/components` | 可复用 UI 块，不直接请求接口 |
| 前端接口层 | `app/api/note.ts` | 唯一与后端交互的地方：`/api/parse`、`/api/image`、`/api/download` |
| 服务端入口层 | `server/api` | 参数校验与响应交付，不写解析细节 |
| 服务端能力层 | `server/utils` | 解析内核、二进制拉取、错误处理、ZIP 写入 |
| CLI | `cli.ts` | 复用解析内核，接收链接后直接落盘 |

## 关键约束

- `server/utils/core.ts` 是唯一的解析内核，`server/api/*` 与 `cli.ts` 都只做"入口 + 交付"。
- `server/utils/binary.ts` 是唯一的"字节流获取 + 安全白名单"层，代理接口和 ZIP 打包都复用它。
- `app/api/note.ts` 是前端唯一的接口封装层，页面组件不直接写 `fetch`。

## 相关文档

- [从 CDN 获取源文件的原理](./cdn-source-image-flow.md)
