import {
  NoteError,
  extractNoteId,
  extractShareUrl,
  fetchNote,
  resolveShareUrl,
} from '../utils/core'
import { fail, readJsonBody } from '../utils/http'

interface ParseBody {
  text?: string
}

export default defineEventHandler(async (event) => {
  const cookie = process.env.XHS_COOKIE
  try {
    const body = await readJsonBody<ParseBody>(event)
    const text = typeof body.text === 'string' ? body.text : ''
    if (!text.trim()) throw new NoteError('请先粘贴分享链接')

    const shareUrl = extractShareUrl(text)
    if (!shareUrl) throw new NoteError('没有找到笔记链接，请检查粘贴内容')

    const noteUrl = await resolveShareUrl(shareUrl, cookie)
    const noteId = extractNoteId(noteUrl)
    return await fetchNote(noteUrl, noteId, cookie)
  } catch (error) {
    return fail(event, error)
  }
})
