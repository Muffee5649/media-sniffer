export interface NoteImage {
  /** 原图地址（无平台水印、全分辨率；可能是 HEIC） */
  url: string
  /** 缩略图地址（原图缩放并转 JPEG） */
  thumbUrl?: string
  /** 预览地址（原图缩放并转 JPEG） */
  displayUrl?: string
  /** 原图不可用时的兜底地址（固定 CDN 域名拼接） */
  fallbackUrl?: string
  /** 实况图对应的视频地址（mp4） */
  livePhotoUrl?: string
  width?: number
  height?: number
  livePhoto?: boolean
}

export interface NoteMeta {
  noteId: string
  title: string
  desc: string
  author: string
  type: string
  images: NoteImage[]
  sourceUrl: string
}
