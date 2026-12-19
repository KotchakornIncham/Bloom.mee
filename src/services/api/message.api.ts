import { http, ApiError } from '../http'

/*============================================================================*\
  message.api.ts — [launch-run-4 H4] แชทส่วนตัวผ่าน backend จริง (โหมด live)
  ────────────────────────────────────────────────────────────────────────────
  เดิมแชททั้งหมดเก็บใน localStorage ของเครื่องผู้ส่ง (utils/chatStore.ts) ไม่เคยส่งถึง backend
  อีกฝ่ายจึงไม่มีวันเห็นข้อความ (รีเฟรชก็ไม่เห็น) — ไฟล์นี้เรียก endpoint ที่ backend มีอยู่แล้ว:
    POST /messages/:friendUserId {content}      ส่งข้อความ (ต้องติดตามกันทั้งสองฝ่าย ไม่บล็อก)
    GET  /messages/:friendUserId[?after=<id>]   ห้องแชท / เฉพาะข้อความใหม่กว่า id นั้น (ใช้ polling)
    GET  /messages                              รายการห้องแชท + ข้อความล่าสุด (เพิ่มใน backend รอบ 4)
  โหมด mock/ผู้ทดสอบยังใช้ chatStore ในเครื่องเหมือนเดิม
\*============================================================================*/

export interface ServerMessage {
  id: string
  content: string
  senderId: string
  receiverId: string
  createdAt: string
}

export interface ConversationRow {
  friend: { id: string; username: string; avatarUrl: string | null }
  lastMessage: ServerMessage
}

/** โพสต์ที่แชร์ในแชท — backend เก็บแค่ข้อความ จึงเข้ารหัสเป็นข้อความรูปแบบนี้ */
const POST_SHARE = /^\[\[post:([A-Za-z0-9-]{1,64})\]\]$/

export function encodePostShare(postId: string): string {
  return `[[post:${postId}]]`
}

export function decodePostShare(content: string): string | null {
  return POST_SHARE.exec(content.trim())?.[1] ?? null
}

export async function fetchThread(friendId: string, after?: string): Promise<ServerMessage[]> {
  const q = after ? `?after=${encodeURIComponent(after)}` : ''
  return http.get<ServerMessage[]>(`/messages/${encodeURIComponent(friendId)}${q}`)
}

export async function postMessage(friendId: string, content: string): Promise<ServerMessage> {
  return http.post<ServerMessage>(`/messages/${encodeURIComponent(friendId)}`, { content })
}

/** null = backend ยังไม่มี GET /messages (deploy หน้าเว็บก่อน backend) — ผู้เรียกใช้ทางสำรอง */
export async function fetchConversations(): Promise<ConversationRow[] | null> {
  try {
    return await http.get<ConversationRow[]>('/messages')
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}
