import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { isMockMode } from '../services/http'
import {
  decodePostShare, encodePostShare, fetchConversations, fetchThread, postMessage,
  type ConversationRow, type ServerMessage,
} from '../services/api/message.api'
import { startPoller, shouldBackOff, quietDelay, type Poller } from '../utils/poller'
import { ApiError } from '../services/http'
import { appStorage } from '../utils/testerSession'
import type { ChatMessage } from '../utils/chatStore'

/*============================================================================*\
  useLiveChat — [launch-run-4 H4] แชทผ่าน backend จริง + polling (ไม่มี websocket / dependency เพิ่ม)
  ────────────────────────────────────────────────────────────────────────────
  ห้องแชทที่เปิดอยู่: ดึงข้อความใหม่ทุก THREAD_POLL_MS ด้วย ?after=<id ล่าสุด> (คำขอเล็ก ส่วนใหญ่ได้ [])
  รายการแชท + ตัวเลขยังไม่อ่าน: GET /messages ทุก LIST_POLL_MS
  หยุดเมื่อแท็บซ่อน/ออฟไลน์ เริ่มทันทีเมื่อกลับมา · 429/5xx → ถอยเวลาแบบ exponential (utils/poller.ts)
  ข้อความที่ส่งแสดงทันที (optimistic, id ชั่วคราว) แล้วแทนด้วยของจริงจาก backend · กันซ้ำด้วย id
  "ยังไม่อ่าน" = ข้อความล่าสุดของห้องมาจากเพื่อน และใหม่กว่าครั้งล่าสุดที่เราเปิดห้องนั้น
  (backend ไม่มี read receipt — เก็บเวลาที่เปิดอ่านล่าสุดในเครื่อง แยกตามบัญชี)
\*============================================================================*/

/** 3 วิ (โจทย์ 3-5 วิ) — 4 วิวัดจริงได้ ~4.9 วิ เฉียดเกณฑ์ "เห็นภายใน 6 วิ" จึงลดเหลือ 3 */
export const THREAD_POLL_MS = 3_000
export const LIST_POLL_MS = 20_000
const LIST_MAX_BACKOFF_MS = 120_000
/** [launch-run-11 L3] ห้องที่เงียบ: ไม่มีข้อความใหม่ 10 รอบติด (~30 วิ) → ดึงทุก 5 วิ (ยังอยู่ในเกณฑ์ "เห็นภายใน 6 วิ")
    มีข้อความใหม่/เราส่ง/กลับมาที่แท็บ → กลับไป 3 วิทันที */
export const THREAD_QUIET_STEPS: Array<[number, number]> = [[10, 5_000]]
/** [launch-run-11 L3] รายการแชทไม่เปลี่ยน 3 รอบติด (~1 นาที) → 40 วิ · 9 รอบ (~5 นาที) → 60 วิ · เปลี่ยนเมื่อไร กลับ 20 วิ */
export const LIST_QUIET_STEPS: Array<[number, number]> = [[3, 40_000], [9, 60_000]]

/** ช่วงดึงรายการแชท: ล้ม (429/5xx) = ถอยแบบ exponential · เงียบ = ยืดตาม LIST_QUIET_STEPS */
export function listPollDelay(failures: number, quiet: number): number {
  if (failures > 0) return Math.min(LIST_POLL_MS * 2 ** failures, LIST_MAX_BACKOFF_MS)
  return quietDelay(LIST_POLL_MS, quiet, LIST_QUIET_STEPS)
}

export interface LiveChatMessage extends ChatMessage {
  /** กำลังส่ง (optimistic) */
  pending?: boolean
  /** ส่งไม่สำเร็จ */
  failed?: boolean
}

export function toChatMessage(m: ServerMessage, myId: string): LiveChatMessage {
  const postId = decodePostShare(m.content)
  return {
    id: m.id,
    from: m.senderId === myId ? 'me' : m.senderId,
    ...(postId ? { postId } : { text: m.content }),
    createdAt: m.createdAt,
  }
}

/** รวมข้อความใหม่เข้ากับของเดิม — ไม่ซ้ำ id เรียงตามเวลา (เท่ากันคงลำดับเดิม) */
export function mergeMessages(prev: LiveChatMessage[], incoming: LiveChatMessage[]): LiveChatMessage[] {
  if (incoming.length === 0) return prev
  const byId = new Map(prev.map((m) => [m.id, m]))
  let changed = false
  for (const m of incoming) {
    const old = byId.get(m.id)
    if (!old || old.pending || old.failed || old.text !== m.text) { byId.set(m.id, m); changed = true }
  }
  if (!changed) return prev
  return [...byId.values()]
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (a.m.createdAt === b.m.createdAt ? a.i - b.i : a.m.createdAt < b.m.createdAt ? -1 : 1))
    .map(({ m }) => m)
}

/* ── เวลาที่เปิดอ่านแต่ละห้องล่าสุด (ต่อบัญชี) ─────────────────────────────── */
type SeenMap = Record<string, string>
const seenListeners = new Set<() => void>()
const seenKey = (uid: string) => `bloom.chat.seen.${uid || 'guest'}`
let seenCache: { uid: string; map: SeenMap } = { uid: '', map: {} }

function readSeen(uid: string): SeenMap {
  if (seenCache.uid !== uid) {
    let map: SeenMap
    try { map = JSON.parse(appStorage.getItem(seenKey(uid)) ?? '{}') as SeenMap } catch { map = {} }
    seenCache = { uid, map }
  }
  return seenCache.map
}

export function markChatSeen(uid: string, friendId: string, atIso: string) {
  const map = readSeen(uid)
  if ((map[friendId] ?? '') >= atIso) return
  seenCache = { uid, map: { ...map, [friendId]: atIso } }
  try { appStorage.setItem(seenKey(uid), JSON.stringify(seenCache.map)) } catch { /* เต็ม/ปิด — ใช้ได้รอบนี้ */ }
  seenListeners.forEach((l) => l())
}

export function useChatSeen(uid: string): SeenMap {
  return useSyncExternalStore(
    (l) => { seenListeners.add(l); return () => { seenListeners.delete(l) } },
    () => readSeen(uid),
  )
}

export function isUnread(row: ConversationRow, seen: SeenMap): boolean {
  return row.lastMessage.senderId === row.friend.id && row.lastMessage.createdAt > (seen[row.friend.id] ?? '')
}

/* ── ห้องแชทที่เปิดอยู่ ──────────────────────────────────────────────────── */
const NO_MESSAGES: LiveChatMessage[] = []
export function useLiveThread(myId: string, friendId: string, enabled: boolean) {
  // state ผูกกับห้อง (key) — สลับห้องแล้วข้อความห้องเก่าไม่ค้าง โดยไม่ต้อง setState ล้างใน effect
  const key = `${myId}|${friendId}`
  const [state, setState] = useState<{ key: string; messages: LiveChatMessage[]; loaded: boolean }>({ key, messages: [], loaded: false })
  const current = state.key === key ? state : { key, messages: NO_MESSAGES, loaded: false }
  const setMessages = useCallback((update: (prev: LiveChatMessage[]) => LiveChatMessage[], loaded?: boolean) => {
    setState((prev) => {
      const base = prev.key === key ? prev : { key, messages: [], loaded: false }
      const messages = update(base.messages)
      const nextLoaded = loaded ?? base.loaded
      return messages === base.messages && nextLoaded === base.loaded && base === prev ? prev : { key, messages, loaded: nextLoaded }
    })
  }, [key])
  const lastIdRef = useRef<string | null>(null)
  const pollerRef = useRef<Poller | null>(null)

  useEffect(() => {
    if (!enabled || !myId || !friendId) return
    lastIdRef.current = null
    let alive = true
    const poller = startPoller({
      intervalMs: THREAD_POLL_MS,
      quietSteps: THREAD_QUIET_STEPS,
      run: async () => {
        let rows: ServerMessage[]
        try {
          rows = await fetchThread(friendId, lastIdRef.current ?? undefined)
        } catch (e) {
          // ข้อความที่ใช้เป็น cursor หายไป (404) → โหลดใหม่ทั้งห้อง
          if (e instanceof ApiError && e.status === 404 && lastIdRef.current) {
            lastIdRef.current = null
            rows = await fetchThread(friendId)
          } else throw e
        }
        if (!alive) return
        if (rows.length > 0) lastIdRef.current = rows[rows.length - 1].id
        setMessages((prev) => mergeMessages(prev, rows.map((r) => toChatMessage(r, myId))), true)
        return rows.length > 0
      },
    })
    pollerRef.current = poller
    return () => { alive = false; poller.stop(); pollerRef.current = null }
  }, [enabled, myId, friendId, setMessages])

  const send = useCallback(async (content: { text?: string; postId?: string }) => {
    const body = content.postId ? encodePostShare(content.postId) : (content.text ?? '').trim()
    if (!body) return
    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setMessages((prev) => [...prev, { id: tempId, from: 'me', ...content, createdAt: new Date().toISOString(), pending: true }])
    try {
      const saved = await postMessage(friendId, body)
      setMessages((prev) => mergeMessages(prev.filter((m) => m.id !== tempId), [toChatMessage(saved, myId)]))
      pollerRef.current?.now()
    } catch (e) {
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)))
      throw e
    }
  }, [friendId, myId, setMessages])

  return { messages: current.messages, loaded: current.loaded, send }
}

/* ── รายการแชท + ตัวเลขยังไม่อ่าน ────────────────────────────────────────── */
export function useConversations(myId: string) {
  const live = !isMockMode()
  const failures = useRef(0)
  const quiet = useRef(0)
  const lastSig = useRef<string | null>(null)
  const query = useQuery({
    queryKey: ['conversations', myId],
    queryFn: async () => {
      try {
        const rows = await fetchConversations()
        failures.current = 0
        // [launch-run-11] รายการเหมือนรอบก่อน (ห้องเดิม ข้อความล่าสุดเดิม) = เงียบ → ยืดช่วงดึง
        const sig = rows === null ? 'null' : rows.map((r) => `${r.friend.id}:${r.lastMessage.id}`).join('|')
        quiet.current = sig === lastSig.current ? quiet.current + 1 : 0
        lastSig.current = sig
        return rows
      } catch (e) {
        if (shouldBackOff(e)) failures.current += 1
        throw e
      }
    },
    enabled: live && !!myId,
    retry: false,
    staleTime: 5_000,
    refetchIntervalInBackground: false, // แท็บซ่อน = ไม่ดึง
    refetchInterval: () => listPollDelay(failures.current, quiet.current),
  })
  /** null = backend ยังไม่มี GET /messages */
  return { rows: query.data ?? null, supported: query.data !== null, refetch: query.refetch }
}

export function useChatUnread(myId: string) {
  const { rows } = useConversations(myId)
  const seen = useChatSeen(myId)
  const unread = useMemo(() => (rows ?? []).filter((r) => isUnread(r, seen)), [rows, seen])
  return { unreadRows: unread, unreadCount: unread.length, rows }
}
