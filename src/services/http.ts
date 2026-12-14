import { appStorage, isTesterSession } from '../utils/testerSession'
import { serverWake } from './serverWake'
import { th } from '../i18n/th'
import { en } from '../i18n/en'
/*============================================================================*\
  http.ts — [ไฟล์ใหม่] ตัวห่อ fetch กลางของทั้งแอป
  ────────────────────────────────────────────────────────────────────────────
  โปรเจกต์เดิมไม่มี fetch แม้แต่จุดเดียว — ข้อมูลทุกอย่างอยู่ในหน่วยความจำล้วน
  ไฟล์นี้คือ "รอยต่อ" ที่ทำให้วันที่ backend พร้อม เปลี่ยนแค่ค่า env ตัวเดียว
  โดยไม่ต้องแตะคอมโพเนนต์สักตัว

  หน้าที่ของไฟล์นี้ 4 อย่าง:
    1. ต่อ base URL จาก .env ให้อัตโนมัติ
    2. แนบ token ให้ทุกคำขอ
    3. แปลง error ของ HTTP เป็น ApiError ที่มีโครงสร้างเดียวกันเสมอ
       (คอมโพเนนต์จะได้ไม่ต้องเดาว่า error หน้าตาแบบไหน)
    4. ตั้ง timeout — คำขอที่ค้างไม่มีวันจบ แย่กว่าคำขอที่ล้มเหลวเร็ว

  ตั้งค่าใน .env:
    VITE_API_BASE_URL=https://api.bloom.me
    VITE_API_MODE=mock     # mock = ใช้ข้อมูลจำลอง, live = ยิง API จริง
\*============================================================================*/

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'
export const API_MODE: 'mock' | 'live' = (import.meta.env.VITE_API_MODE as 'mock' | 'live') ?? 'mock'

/** ใช้ข้อมูลจำลองอยู่หรือไม่ — บัญชีทดสอบ (tester@bloom.me) ใช้ข้อมูลจำลองใน sessionStorage เสมอ
 *  แม้ตั้ง VITE_API_MODE=live ไว้ ไม่มีคำขอไหนของผู้ทดสอบไปถึง database จริง (ดู utils/testerSession.ts)
 *  ตัดสินทุกครั้งที่เรียก ห้าม cache ไว้ใน const เพราะสถานะ tester เปลี่ยนตอนล็อกอิน/ออกจากระบบ */
export function isMockMode(): boolean {
  return API_MODE === 'mock' || isTesterSession()
}

const TIMEOUT_MS = 15_000
const TOKEN_KEY = 'bloom:auth-token'

export class ApiError extends Error {
  constructor(
    public status: number,
    /** ข้อความที่แสดงต่อผู้ใช้ได้เลย — เป็นภาษาไทยเสมอ ไม่ใช่ error ดิบจากเซิร์ฟเวอร์ */
    public userMessage: string,
    public detail?: unknown,
  ) {
    super(userMessage)
    this.name = 'ApiError'
  }

  /** รหัส error ของ backend (body รูปแบบ { error: { code } } จาก error.middleware.ts) เช่น INSUFFICIENT_COINS */
  get code(): string | undefined {
    const code = (this.detail as { error?: { code?: unknown } } | undefined)?.error?.code
    return typeof code === 'string' ? code : undefined
  }
}

export function getAuthToken(): string | null {
  try { return appStorage.getItem(TOKEN_KEY) } catch { return null }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) appStorage.setItem(TOKEN_KEY, token)
    else appStorage.removeItem(TOKEN_KEY)
  } catch { /* โหมดส่วนตัวเขียนไม่ได้ — ปล่อยผ่าน */ }
}

/** ภาษาที่ผู้ใช้เลือก (LanguageContext เก็บผ่าน appStorage คีย์ "bloom:language") — http.ts อยู่นอก React
 *  จึงอ่านจาก storage ตรงๆ ตอนสร้างข้อความ error */
function currentLanguage(): 'th' | 'en' {
  try {
    return JSON.parse(appStorage.getItem('bloom:language') ?? '"th"') === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}

/** แปลงรหัสสถานะเป็นข้อความที่ผู้ใช้อ่านรู้เรื่อง และบอกว่าทำอะไรต่อได้ (ตามภาษาที่เลือก) */
export function messageForStatus(status: number): string {
  const dict = currentLanguage() === 'en' ? en : th
  if (status === 0) return dict['http.offline']
  if (status === 401) return dict['http.401']
  if (status === 403) return dict['http.403']
  if (status === 404) return dict['http.404']
  if (status === 408) return dict['http.408']
  if (status === 429) return dict['http.429']
  if (status >= 500) return dict['http.5xx']
  return dict['http.other']
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** ข้ามการแนบ token (ใช้กับ /auth/login, /auth/register) */
  skipAuth?: boolean
}

/** หน่วงก่อนลองใหม่แต่ละครั้ง (เพิ่มขึ้นเรื่อยๆ) — ลองใหม่สูงสุด 3 ครั้ง รวมกับ timeout 15 วิ/ครั้ง
 *  ครอบคลุมเวลาที่ Render free tier ใช้ตื่น (~30-60 วิ) */
export const RETRY_DELAYS_MS = [1_000, 3_000, 6_000] as const

/** ลองใหม่ได้ไหม: GET ลองได้เมื่อเชื่อมต่อไม่ได้/timeout/เกตเวย์ล้ม (0, 408, 502, 503, 504)
 *  คำขอที่เปลี่ยนข้อมูล (POST/PATCH/PUT/DELETE) ลองใหม่เฉพาะ 502/503 ซึ่งหมายถึงคำขอยังไม่ถูกประมวลผล
 *  (เกตเวย์ตอบแทนเพราะแอปยังไม่ตื่น หรือ backend ตอบ 503 DATABASE_UNAVAILABLE ที่ rollback แล้ว)
 *  ไม่ลองใหม่เมื่อ timeout/เน็ตหลุด เพราะคำขออาจไปถึงแล้ว — กันซื้อของ/รับรางวัลซ้ำ */
export function isRetryable(method: string, status: number): boolean {
  const m = method.toUpperCase()
  if (m === 'GET' || m === 'HEAD') return [0, 408, 502, 503, 504].includes(status)
  return status === 502 || status === 503
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, MOCK_DELAY_ENABLED ? ms : 0))

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'
  let retried = false
  for (let attempt = 0; ; attempt += 1) {
    try {
      const result = await requestOnce<T>(path, options)
      if (retried) serverWake.retryFinished(true)
      else serverWake.succeeded()
      return result
    } catch (error) {
      const retryable = error instanceof ApiError && isRetryable(method, error.status)
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) {
        if (retried) serverWake.retryFinished(!retryable)
        throw error
      }
      if (!retried) {
        retried = true
        serverWake.retryStarted()
      }
      await sleep(RETRY_DELAYS_MS[attempt])
    }
  }
}

/** เซิร์ฟเวอร์เคยตอบแล้วในแท็บนี้หรือยัง — ก่อนตอบครั้งแรกอาจกำลังตื่นจาก cold start
 *  (Render ถือคำขอไว้จนแอปบูตเสร็จ ~30-60 วิ) จึงให้เวลานานกว่าปกติ และแสดงแถบ "กำลังปลุก"
 *  ถ้าเกิน SLOW_NOTICE_MS — สำคัญกับ POST /auth/login ที่มักเป็นคำขอแรกและลองใหม่เองไม่ได้ */
let serverAnswered = false
const COLD_START_TIMEOUT_MS = 60_000
const SLOW_NOTICE_MS = 4_000

/** สำหรับเทสต์เท่านั้น */
export function __resetServerAnsweredForTests() {
  serverAnswered = false
}

async function requestOnce<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuth, headers, ...rest } = options
  const controller = new AbortController()
  const coldStart = !serverAnswered
  const timeoutId = window.setTimeout(() => controller.abort(), coldStart ? COLD_START_TIMEOUT_MS : TIMEOUT_MS)
  let slowNoticeShown = false
  const slowTimer = coldStart
    ? window.setTimeout(() => {
        slowNoticeShown = true
        serverWake.retryStarted()
      }, SLOW_NOTICE_MS)
    : undefined
  let answered = false

  const token = skipAuth ? null : getAuthToken()

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    // เกตเวย์ตอบ 502/503/504 แทนแอป = แอปยังไม่ตื่น; สถานะอื่นแปลว่าแอปตอบแล้ว
    answered = ![502, 503, 504].includes(response.status)
    if (answered) serverAnswered = true

    if (!response.ok) {
      let detail: unknown
      try { detail = await response.json() } catch { /* body ไม่ใช่ JSON */ }
      // 401 = token ตายแล้ว ลบทิ้งทันที ไม่ต้องรอให้ผู้ใช้เจอ error ซ้ำอีกรอบ — เฉพาะเมื่อ token ปัจจุบัน
      // ยังเป็นตัวที่ส่งไป (คำขอเก่าที่ตอบช้าหลังสลับบัญชีต้องไม่ลบ token ของบัญชีใหม่)
      if (response.status === 401 && token && getAuthToken() === token) setAuthToken(null)
      throw new ApiError(response.status, messageForStatus(response.status), detail)
    }

    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, messageForStatus(408))
    }
    throw new ApiError(0, messageForStatus(0), error)
  } finally {
    window.clearTimeout(timeoutId)
    if (slowTimer !== undefined) window.clearTimeout(slowTimer)
    if (slowNoticeShown) serverWake.retryFinished(answered)
  }
}

export const http = {
  get:  <T>(path: string, o?: RequestOptions) => request<T>(path, { ...o, method: 'GET' }),
  post: <T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'POST', body }),
  patch:<T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'PATCH', body }),
  put:  <T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'PUT', body }),
  del:  <T>(path: string, o?: RequestOptions) => request<T>(path, { ...o, method: 'DELETE' }),
}

// ตอนรัน vitest (MODE=test) ไม่หน่วงจริง — เดิมเทสต์ที่เรียก mock หลายครั้ง (stepSettlement, testerSession)
// ใช้เวลาจริงหลายวินาทีจนเฉียด timeout 5 วิตอนเครื่องช้า แล้วล้มเป็นพักๆ ยังคืน Promise ผ่าน setTimeout(0)
// เพื่อให้ลำดับ async เหมือนเดิม
const MOCK_DELAY_ENABLED = import.meta.env.MODE !== 'test'
/** หน่วงเวลาจำลอง network ในโหมด mock เพื่อให้เห็น loading state ตอนพัฒนา */
export const mockDelay = (ms = 220) => new Promise<void>((resolve) => setTimeout(resolve, MOCK_DELAY_ENABLED ? ms : 0))