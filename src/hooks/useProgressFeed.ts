import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getRecentProgressEvents, type ProgressEvent } from '../services/api/activity.api'
import { queryKeys } from '../services/queryKeys'

/** รอบ poll ปกติ — ไม่ poll ตอนแท็บถูกซ่อน แต่ดึงทันทีเมื่อกลับมาที่แท็บ/เน็ตกลับมา (ใกล้เคียงเรียลไทม์)
 *  [launch-run-2 งาน C] 15 → 30 วิ: เป็นคำขอที่ซ้ำมากที่สุด (≈ ครึ่งหนึ่งของคำขอทั้งหมดตอนเปิดหน้าค้าง)
 *  ข่าวเพื่อนเป็นแค่ toast — ช้าลงสูงสุด 15 วิ ไม่กระทบการใช้งาน (ปรับได้ — ดู DECISIONS-2) */
export const PROGRESS_FEED_POLL_MS = 30_000
/** ไม่มีข่าวใหม่ติดกันหลายรอบ (เช่น ยังไม่มีเพื่อน/เพื่อนไม่ได้เล่น) → ห่างขึ้นเป็นรอบละ 60 วิ
 *  มีข่าวใหม่หรือกลับมาที่แท็บเมื่อไรกลับไปรอบปกติทันที */
export const PROGRESS_FEED_IDLE_POLL_MS = 60_000
export const IDLE_AFTER_EMPTY_POLLS = 4
/** คิวยาวสุด — เพื่อนเยอะมากๆ ไม่ต้องไล่โชว์ข่าวเก่าค้างเป็นนาที */
const MAX_QUEUE = 10

/**
 * poll GET /api/activity/recent แล้วคืน toast ที่ควรแสดง "ทีละอัน" (current) — จบแล้วเรียก dismiss
 * ตัวถัดไปในคิวจะเด้งขึ้นมาต่อ (ข่าวเพื่อนเป็น toast ชั่วคราวเท่านั้น ไม่เก็บลงแผงแจ้งเตือน 🔔)
 * เก็บ createdAt ล่าสุดเป็น cursor (since) — รอบแรกไม่ส่ง since ให้ backend ย้อนดูแค่ไม่กี่นาที
 * ITEM_UNLOCKED ที่มอบให้เรา → รีเฟรชกระเป๋า/ข้อมูลผู้ใช้ทันที (ร้านค้า/ของตกแต่งเห็นของใหม่เลย)
 * รอบถัดไปตั้งด้วย setTimeout หลังรอบก่อนจบ (ไม่ซ้อนกัน) — ว่างหลายรอบติดกันจะห่างขึ้นเป็น 60 วิ
 */
export function useProgressFeed(enabled: boolean, myUserId: string | null) {
  const queryClient = useQueryClient()
  const [queue, setQueue] = useState<ProgressEvent[]>([])
  const sinceRef = useRef<string | null>(null)
  const seenRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let inFlight = false
    let emptyPolls = 0
    let timer: number | undefined

    /** คืน true ถ้ามีข่าวใหม่ที่ยังไม่เคยเห็น */
    const handleEvents = (events: ProgressEvent[]): boolean => {
      if (events.length === 0) return false
      if (typeof events[0].createdAt === 'string') sinceRef.current = events[0].createdAt // ใหม่สุดอยู่ตัวแรก
      // ITEM_UNLOCKED ของคนอื่น (ไม่ได้มอบให้เรา) ไม่แจ้ง
      const relevant = events.filter((e) => e.type !== 'ITEM_UNLOCKED' || !e.payload?.recipientId || e.payload.recipientId === myUserId)
      const fresh = relevant.filter((e) => !seenRef.current.has(e.id)).reverse() // แสดงเก่า→ใหม่
      if (fresh.length === 0) return false
      fresh.forEach((e) => seenRef.current.add(e.id))
      setQueue((q) => [...q, ...fresh].slice(-MAX_QUEUE))
      if (fresh.some((e) => e.type === 'ITEM_UNLOCKED')) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.inventory })
        void queryClient.invalidateQueries({ queryKey: queryKeys.me })
      }
      return true
    }

    const schedule = () => {
      window.clearTimeout(timer)
      if (cancelled) return
      timer = window.setTimeout(pollNow, emptyPolls >= IDLE_AFTER_EMPTY_POLLS ? PROGRESS_FEED_IDLE_POLL_MS : PROGRESS_FEED_POLL_MS)
    }

    const poll = async () => {
      if (inFlight) return // รอบที่วิ่งอยู่จะตั้งรอบถัดไปเอง
      if (document.visibilityState === 'hidden') { schedule(); return }
      inFlight = true
      try {
        // ตัดรายการที่ข้อมูลเสีย (ไม่ใช่ object / ไม่มี id) ทิ้ง — กิจกรรมเดียวต้องไม่ทำให้ทั้งฟีดพัง
        const raw = await getRecentProgressEvents(sinceRef.current)
        const events = (Array.isArray(raw) ? raw : []).filter((e) => !!e && typeof e === 'object' && typeof e.id === 'string')
        if (cancelled) return
        emptyPolls = handleEvents(events) ? 0 : emptyPolls + 1
      } catch {
        /* เน็ตหลุด/เซิร์ฟเวอร์ล่ม — ข้ามรอบนี้ ไม่รบกวนผู้ใช้ */
      } finally {
        inFlight = false
        schedule()
      }
    }

    function pollNow() { void poll() }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      emptyPolls = 0
      pollNow()
    }

    pollNow()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', pollNow)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', pollNow)
    }
  }, [enabled, myUserId, queryClient])

  const dismiss = useCallback((id: string) => setQueue((q) => q.filter((e) => e.id !== id)), [])

  return { current: queue[0] ?? null, dismiss }
}
