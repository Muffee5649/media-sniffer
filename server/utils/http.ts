import type { H3Event } from 'h3'
import { NoteError } from './core'

export const MAX_BODY = 200 * 1024

/** 统一把异常转成 { error } 响应，保持与旧接口一致 */
export function fail(event: H3Event, error: unknown): { error: string } {
  const message = error instanceof Error ? error.message : '服务内部错误'
  const status = error instanceof NoteError ? 400 : 500
  if (status === 500) console.error(error)
  setResponseStatus(event, status)
  return { error: message }
}

export async function readJsonBody<T>(event: H3Event): Promise<T> {
  const length = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (length > MAX_BODY) throw new NoteError('请求内容过大')

  try {
    const body = await readBody<T>(event)
    return (body ?? {}) as T
  } catch (error) {
    if (error instanceof NoteError) throw error
    throw new NoteError('请求体不是合法的 JSON')
  }
}
