import { http, isMockMode, ApiError, mockDelay, setAuthToken, getAuthToken } from '../http'
import { getDb, updateDb, resetDb, switchActiveAccount } from '../mock/mockDb'
import { DEFAULT_USER_DATA, type UserData, type MbtiType, type Gender } from '../../types'
import { computeBmi, computeBodyType } from '../../utils/bmi'
import { hashPasswordMock, verifyPasswordMock, generateMockResetToken } from '../../utils/mockAuth'
import { toProfilePatchBody, toUserData } from './adapters'
import {
  TESTER_ACCOUNT_ID, TESTER_SEED_FRIEND_ID, TESTER_EMAIL, TESTER_PASSWORD, TESTER_USERNAME, TESTER_REGISTER_DEFAULTS,
  endTesterSession, isTesterCredentials, isTesterSession, startTesterSession,
} from '../../utils/testerSession'

/** อายุของโทเคนกู้รหัสผ่านจำลอง — ของจริง backend มักตั้ง 15-60 นาที */
const RESET_TOKEN_TTL_MS = 30 * 60_000

/*============================================================================*\
  user.api.ts — [ไฟล์ใหม่] ทุกคำขอที่เกี่ยวกับผู้ใช้
  ────────────────────────────────────────────────────────────────────────────
  ทุกฟังก์ชันในไฟล์นี้มีโครงเดียวกันหมด:
      if (isMockMode()) { ...ทำกับข้อมูลจำลอง... }
      return http.xxx(...)      ← ของจริง
  ทำให้ตอนสลับไป live รู้ทันทีว่าต้องเช็คอะไรบ้าง และไม่มี logic ซ่อนอยู่ที่อื่น
\*============================================================================*/

export interface LoginPayload { username: string; password: string }
export interface RegisterPayload {
  email: string; username: string; password: string
  birthDate: string; gender: Gender; height: number; weight: number
}

/** ข้อมูลร่างกายตั้งต้นของบัญชีทดสอบ (ตรงกับค่าที่กรอกไว้ในหน้าสมัคร) */
function testerBodySeed(): Partial<UserData> {
  const height = Number(TESTER_REGISTER_DEFAULTS.height)
  const weight = Number(TESTER_REGISTER_DEFAULTS.weight)
  const bmi = computeBmi(height, weight)
  return {
    birthDate: TESTER_REGISTER_DEFAULTS.birthDate, gender: TESTER_REGISTER_DEFAULTS.gender,
    height, weight, bmi, bodyType: computeBodyType(bmi),
  }
}

/** เข้า tester session — ทำงานกับ mockDb ใน sessionStorage ล้วนๆ ไม่ยิง API และไม่แตะบัญชีจริง
 *  fresh = เริ่มใหม่หมด (กดสมัคร) / ไม่ fresh = เล่นต่อจากที่ค้างไว้ในแท็บนี้ (กดเข้าสู่ระบบ) */
async function enterTesterSession(seed: Partial<UserData>, fresh: boolean): Promise<UserData> {
  startTesterSession() // ต้องมาก่อนทุกอย่าง — appStorage/isMockMode จะสลับไป sessionStorage/mock ทันที
  await mockDelay()
  if (fresh) resetDb()
  const passwordHash = await hashPasswordMock(TESTER_PASSWORD)
  setAuthToken('tester-token')
  const db = updateDb((d) => {
    const hasAccount = d.accounts.some((a) => a.id === TESTER_ACCOUNT_ID)
    if (!hasAccount) {
      d.accounts.push({ id: TESTER_ACCOUNT_ID, email: TESTER_EMAIL, username: TESTER_USERNAME, passwordHash, createdAt: new Date().toISOString() })
    }
    // บัญชีทดสอบใหม่เริ่มแบบยังไม่มี MBTI เสมอ (ค่ากลางของบัญชีใหม่คือ INFP) → ต้องผ่านหน้าเลือก MBTI ก่อน
    switchActiveAccount(d, TESTER_ACCOUNT_ID, hasAccount ? {} : { email: TESTER_EMAIL, username: TESTER_USERNAME, mbtiType: null, ...testerBodySeed(), ...seed })
    if (!hasAccount) d.following = [TESTER_SEED_FRIEND_ID]
  })
  return db.user
}

/** ปุ่ม "ลองเล่นแบบทดลอง" ในหน้า Login — เข้าโหมดทดลองโดยไม่ต้องกรอกอะไร
 *  ใช้ tester session เดิม: ข้อมูลจำลองใน sessionStorage ของแท็บนี้เท่านั้น ไม่ยิง API ไม่ว่า
 *  VITE_API_MODE จะเป็นอะไร ไม่มีบัญชีร่วมบน backend และไม่มีรหัสผ่าน/token จริงใน bundle */
export async function startDemo(): Promise<UserData> {
  return enterTesterSession({}, false)
}

export async function login(payload: LoginPayload): Promise<UserData> {
  if (isTesterCredentials(payload.username, payload.password)) return enterTesterSession({}, false)
  endTesterSession() // บัญชีจริงล็อกอินในแท็บที่เคยเป็น tester → ล้างข้อมูลทดสอบ กลับไปใช้ localStorage
  if (isMockMode()) {
    await mockDelay()
    // ช่องแรกของหน้า Login รับได้ทั้งชื่อผู้ใช้และอีเมล
    const usernameLower = payload.username.trim().toLowerCase()
    const account = getDb().accounts.find((a) => a.username.trim().toLowerCase() === usernameLower || a.email === usernameLower)
    // [ตามที่ระบุ] ข้อความ error เดียวกันไม่ว่าจะพิมพ์ username ผิดหรือรหัสผ่านผิด — มาตรฐาน
    // ความปลอดภัยจริงเพื่อไม่บอกผู้โจมตีว่า "username นี้มีอยู่ในระบบ" ผ่าน error message
    // ที่ต่างกัน (backend จริงต้องทำแบบเดียวกันนี้)
    const invalidCredentialsError = new ApiError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง')
    if (!account) throw invalidCredentialsError
    const passwordOk = await verifyPasswordMock(payload.password, account.passwordHash)
    if (!passwordOk) throw invalidCredentialsError

    setAuthToken('mock-token')
    // [แก้บั๊กรอบนี้] เดิมเขียนทับแค่ d.user แต่ d.questLogs/moodEntries/inventory/posts/activity
    // ทั้งก้อนยังเป็นของบัญชีที่ล็อกอินอยู่ก่อนหน้าเสมอ (เซฟไฟล์เดียวใช้ร่วมกันทุกบัญชี) —
    // switchActiveAccount() เซฟข้อมูลบัญชีเดิมออกและโหลดข้อมูลของบัญชีนี้เข้ามาแทนแบบแยกจริง
    const db = updateDb((d) => {
      switchActiveAccount(d, account.id, { username: account.username, email: account.email })
    })
    return db.user
  }
  const res = await http.post<{ token: string; user: Record<string, unknown> }>('/auth/login', payload, { skipAuth: true })
  clearCachedMe()
  setAuthToken(res.token)
  return toUserData(res.user)
}

export async function register(payload: RegisterPayload): Promise<UserData> {
  if (isTesterCredentials(payload.email, payload.password)) {
    const bmi = payload.height > 0 && payload.weight > 0 ? computeBmi(payload.height, payload.weight) : null
    return enterTesterSession({
      username: payload.username || TESTER_USERNAME, birthDate: payload.birthDate || null, gender: payload.gender,
      height: payload.height, weight: payload.weight, bmi, bodyType: bmi ? computeBodyType(bmi) : null,
    }, true)
  }
  endTesterSession()
  if (isMockMode()) {
    await mockDelay()
    const emailLower = payload.email.trim().toLowerCase()
    // [ตามที่ระบุ — ข้อ 1] กันสมัครซ้ำ เทียบแบบ case-insensitive ("A@x.com" ถือว่าซ้ำกับ
    // "a@x.com") ก่อนสร้างบัญชีใหม่ทับไปเรื่อยๆ แบบเดิม
    const emailTaken = getDb().accounts.some((a) => a.email === emailLower)
    if (emailTaken) {
      throw new ApiError(409, 'อีเมลนี้มีผู้ใช้งานแล้ว ลองเข้าสู่ระบบหรือกู้รหัสผ่านแทน')
    }
    const passwordHash = await hashPasswordMock(payload.password)
    setAuthToken('mock-token')
    // [แก้บั๊กรอบนี้] เดิม fallback height/weight เป็น d.user.height/weight ของบัญชีก่อนหน้า
    // (เศษบั๊กเดียวกัน — บัญชีใหม่เห็นส่วนสูง/น้ำหนักของคนก่อน) ตอนนี้บัญชีใหม่ไม่เคยมี d.user
    // เดิมให้ fallback แล้ว (switchActiveAccount สร้างโปรไฟล์ใหม่จริง) จึง fallback ไปที่ค่า
    // เริ่มต้นกลางแทน
    const height = payload.height > 0 ? payload.height : DEFAULT_USER_DATA.height
    const weight = payload.weight > 0 ? payload.weight : DEFAULT_USER_DATA.weight
    // [แก้ตามที่ระบุ — เอาตาม backend] เดิม bmi/bodyType ไม่เคยถูกคำนวณที่ไหนเลย ยังเป็น
    // null ค้างเสมอ (ProfilePage คำนวณ bmi เองแบบ client-only แยกต่างหาก ไม่เคยเขียนกลับ
    // เข้า userData) จำลองพฤติกรรมที่ backend จริงควรทำ (คำนวณตอนบันทึก height/weight)
    const bmi = height && weight ? computeBmi(height, weight) : null
    const db = updateDb((d) => {
      const accountId = `acct-${Date.now()}`
      d.accounts.push({
        id: accountId,
        email: emailLower,
        username: payload.username,
        passwordHash,
        createdAt: new Date().toISOString(),
      })
      // [แก้บั๊กรอบนี้] เดิมเขียนทับแค่ d.user แต่ d.questLogs/moodEntries/inventory/posts/activity
      // ทั้งก้อนยังเป็นของบัญชีก่อนหน้าเสมอ — switchActiveAccount() สร้างโปรไฟล์เกมใหม่ทั้งชุด
      // (questLogs ว่าง ฯลฯ) ให้บัญชีที่เพิ่งสมัครจริงๆ แทนการสืบทอดของบัญชีเดิม
      switchActiveAccount(d, accountId, {
        email: payload.email,
        username: payload.username,
        birthDate: payload.birthDate || null,
        gender: payload.gender,
        height,
        weight,
        bmi,
        bodyType: bmi ? computeBodyType(bmi) : null,
      })
    })
    return db.user
  }
  // birthDate ว่างต้องไม่ส่ง (backend ไม่รับ '')
  const { birthDate, ...rest } = payload
  const res = await http.post<{ token: string; user: Record<string, unknown> }>(
    '/auth/register', { ...rest, ...(birthDate ? { birthDate } : {}) }, { skipAuth: true },
  )
  clearCachedMe()
  setAuthToken(res.token)
  return toUserData(res.user)
}

export async function logout(): Promise<void> {
  clearCachedMe()
  if (isTesterSession()) { setAuthToken(null); endTesterSession(); return } // ข้อมูลทดสอบของแท็บนี้ทิ้งทั้งหมด
  if (isMockMode()) { setAuthToken(null); return }
  // เดิมล้าง token ก่อนยิง คำขอจึงไปโดยไม่มี Authorization ได้ 401 และ session ฝั่ง backend ไม่ถูก
  // เพิกถอน (token เดิมยังใช้ได้) → จำ token ไว้ ล้างในเครื่องทันที (UI ออกจากระบบทันที และ login
  // บัญชีใหม่ระหว่างรอจะไม่ถูกลบ token ทิ้ง) แล้วส่ง token เดิมไปแบบระบุ header เอง
  const token = getAuthToken()
  setAuthToken(null)
  if (!token) return
  try {
    await http.post<void>('/auth/logout', undefined, { skipAuth: true, headers: { Authorization: `Bearer ${token}` } })
  } catch { /* ออฟไลน์/หมดอายุ — ออกจากระบบในเครื่องแล้ว */ }
}

/*============================================================================*\
  [เพิ่มรอบนี้ — ข้อ 2] flow "ลืมรหัสผ่าน" แบบเต็ม จำลองฝั่ง mock ทั้งหมด
\*============================================================================*/

export interface RequestPasswordResetResult {
  /** [เฉพาะ dev/เดโมเท่านั้น] token จริงที่ backend จะฝังไว้ในลิงก์อีเมล — ระบบจริงต้อง "ไม่มีทาง"
   *  ส่งค่านี้กลับมาให้ฝั่ง client เห็นเด็ดขาด (ต้องอยู่ในอีเมลที่ส่งออกไปเท่านั้น) ที่ต้องคืนมา
   *  ตรงนี้เพราะโปรเจกต์นี้ยังไม่มีระบบส่งอีเมลจริง ใช้แทนที่ "หน้าจำลองอีเมล" ชั่วคราวสำหรับ
   *  เทสระหว่างพัฒนาเท่านั้น — เป็น null เสมอถ้าไม่พบอีเมลนี้ในระบบ (แต่ข้อความที่โชว์ผู้ใช้ต้อง
   *  เหมือนกันทั้ง 2 กรณีเสมอ ดู ForgotPassword.tsx) ลบ field นี้ทิ้งทันทีที่ต่อระบบส่งอีเมลจริง */
  devToken: string | null
}

export async function requestPasswordReset(email: string): Promise<RequestPasswordResetResult> {
  if (isMockMode()) {
    await mockDelay()
    const emailLower = email.trim().toLowerCase()
    const account = getDb().accounts.find((a) => a.email === emailLower)
    if (!account) return { devToken: null }

    const token = generateMockResetToken()
    updateDb((d) => {
      // ลบโทเคนเก่าของอีเมลเดียวกันทิ้งก่อน กันมีหลายลิงก์ใช้ได้พร้อมกัน
      d.passwordResetTokens = d.passwordResetTokens.filter((t) => t.email !== emailLower)
      d.passwordResetTokens.push({ token, email: emailLower, expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString() })
    })
    return { devToken: token }
  }
  // ของจริง: backend คืนแค่ 200 เสมอไม่ว่าจะเจออีเมลหรือไม่ (กันเปิดเผยว่าอีเมลไหนมีในระบบ)
  // backend ตอบ 200 เหมือนกันเสมอไม่ว่าอีเมลจะมีในระบบหรือไม่ ลิงก์จริงส่งไปทางอีเมลเท่านั้น
  await http.post<void>('/auth/request-password-reset', { email }, { skipAuth: true })
  return { devToken: null }
}

export async function resetPassword(payload: { token: string; newPassword: string }): Promise<void> {
  if (isMockMode()) {
    await mockDelay()
    const db = getDb()
    const entry = db.passwordResetTokens.find((t) => t.token === payload.token)
    if (!entry) throw new ApiError(400, 'ลิงก์กู้รหัสผ่านนี้ไม่ถูกต้องหรือถูกใช้ไปแล้ว')
    if (new Date(entry.expiresAt).getTime() < Date.now()) {
      throw new ApiError(400, 'ลิงก์กู้รหัสผ่านนี้หมดอายุแล้ว กรุณาขอลิงก์ใหม่')
    }
    const passwordHash = await hashPasswordMock(payload.newPassword)
    updateDb((d) => {
      const account = d.accounts.find((a) => a.email === entry.email)
      if (account) account.passwordHash = passwordHash
      // [ตามที่ระบุ — ข้อ 2e] invalidate token ทันทีหลังใช้สำเร็จ กันใช้ลิงก์เดิมซ้ำ
      d.passwordResetTokens = d.passwordResetTokens.filter((t) => t.token !== payload.token)
    })
    return
  }
  await http.post<void>('/auth/reset-password', payload, { skipAuth: true })
}

export async function changePassword(payload: { currentPassword: string; newPassword: string }): Promise<void> {
  if (isMockMode()) {
    await mockDelay()
    const db = getDb()
    const account = db.accounts.find((a) => a.email === db.user.email.trim().toLowerCase())
    if (!account) throw new ApiError(404, 'ไม่พบบัญชีนี้ในระบบ')
    const currentOk = await verifyPasswordMock(payload.currentPassword, account.passwordHash)
    if (!currentOk) throw wrongCurrentPasswordError()
    const newHash = await hashPasswordMock(payload.newPassword)
    updateDb((d) => {
      const acc = d.accounts.find((a) => a.id === account.id)
      if (acc) acc.passwordHash = newHash
    })
    return
  }
  await withWrongPasswordMessage(http.post<void>('/auth/change-password', payload))
}

/** backend ตอบ 400 INVALID_CURRENT_PASSWORD เมื่อรหัสผ่านปัจจุบันผิด (ไม่ใช่ 401 — เซสชันยังใช้ได้
 *  เดิมได้ 401 แล้ว http.ts ลบ token ทิ้ง ผู้ใช้เห็น "เซสชันหมดอายุ" แทน "รหัสผ่านผิด") */
export const INVALID_CURRENT_PASSWORD = 'INVALID_CURRENT_PASSWORD'

function wrongCurrentPasswordError(detail?: unknown): ApiError {
  return new ApiError(400, 'รหัสผ่านปัจจุบันไม่ถูกต้อง', detail ?? { error: { code: INVALID_CURRENT_PASSWORD } })
}

async function withWrongPasswordMessage<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise
  } catch (error) {
    if (error instanceof ApiError && error.code === INVALID_CURRENT_PASSWORD) throw wrongCurrentPasswordError(error.detail)
    throw error
  }
}

/** [เพิ่มรอบนี้ — ข้อ 3] ลบบัญชีถาวร — โหมด mock: เคลียร์ mockDb ทั้งก้อน (ข้อมูลเกม/เควส/
 * อารมณ์/โพสต์/คลังไอเทม/บัญชีที่สมัครไว้ทั้งหมด) กลับไปเป็นค่าเริ่มต้น
 * โหมด live: backend (DELETE /api/users/me) บังคับยืนยันด้วยรหัสผ่านปัจจุบันใน body
 * [แก้บั๊ก] เดิมล้าง token ก่อนยิงคำขอ → คำขอไปโดยไม่มี Authorization ได้ 401 เสมอ — ล้างหลังลบสำเร็จ */
export async function deleteAccount(password?: string): Promise<void> {
  if (isMockMode()) {
    // [แก้ตามที่ระบุ] ต้องยืนยันรหัสผ่านก่อนเสมอ (เหมือน backend จริง) จึงจะถือว่าลบสำเร็จ
    if (!password) throw new ApiError(400, 'กรุณากรอกรหัสผ่านเพื่อยืนยันการลบบัญชี')
    await mockDelay()
    const db = getDb()
    const account = db.accounts.find((a) => a.email === db.user.email.trim().toLowerCase())
    if (account && !(await verifyPasswordMock(password, account.passwordHash))) {
      throw wrongCurrentPasswordError()
    }
    setAuthToken(null)
    resetDb()
    endTesterSession()
    return
  }
  if (!password) throw new ApiError(400, 'กรุณากรอกรหัสผ่านเพื่อยืนยันการลบบัญชี')
  await withWrongPasswordMessage(http.del<void>('/users/me', { body: { password } }))
  clearCachedMe()
  setAuthToken(null)
}

/** [launch-run-2 งาน C] คำขอ GET /users/me ที่กำลังวิ่งอยู่ (ต่อ token) — ผู้เรียกพร้อมกันหลายจุด
 *  (query `me` ของ UserContext + getCachedMe ของฟีด/ทริป ตอนเปิดหน้า Home) ใช้คำตอบเดียวกัน
 *  แทนการยิงซ้ำคนละคำขอ */
let inflightMe: { token: string | null; promise: Promise<UserData> } | null = null

export async function getMe(): Promise<UserData> {
  if (isMockMode()) { await mockDelay(120); return getDb().user }
  const token = getAuthToken()
  if (inflightMe && inflightMe.token === token) return inflightMe.promise
  const promise = http.get<Record<string, unknown>>('/users/me').then((raw) => {
    const user = toUserData(raw)
    if (getAuthToken() === token) cachedMe = { token, user }
    return user
  })
  const entry = { token, promise }
  inflightMe = entry
  try {
    return await promise
  } finally {
    if (inflightMe === entry) inflightMe = null
  }
}

/** โหมด live: โปรไฟล์ล่าสุดที่ดึงมาแล้ว — ใช้แปลงข้อมูลที่ต้องรู้ "เราเป็นใคร" (เช่น ชื่อผู้โพสต์
 *  ในโพสต์ของเราเอง) โดยไม่ต้องยิง GET /users/me ซ้ำทุกคำขอ
 *  [audit #7] ผูกกับ token ที่ใช้ดึง — สลับบัญชีในแท็บเดียวกัน (logout → login อีกบัญชี) token เปลี่ยน
 *  แคชเดิมจึงใช้ไม่ได้ทันที (เดิมคืนโปรไฟล์ของบัญชีก่อนหน้า) และล้างทิ้งตอน login/register/logout/ลบบัญชี */
let cachedMe: { token: string | null; user: UserData } | null = null
export async function getCachedMe(): Promise<UserData> {
  if (cachedMe && cachedMe.token === getAuthToken()) return cachedMe.user
  return getMe()
}

export function clearCachedMe() {
  cachedMe = null
  inflightMe = null
}

export async function updateMbti(mbtiType: MbtiType): Promise<UserData> {
  if (isMockMode()) {
    await mockDelay()
    return updateDb((d) => { d.user = { ...d.user, mbtiType } }).user
  }
  return toUserData(await http.patch<Record<string, unknown>>('/users/me', { mbtiType }))
}

export async function updateProfile(patch: Partial<UserData>): Promise<UserData> {
  if (isMockMode()) {
    await mockDelay()
    return updateDb((d) => {
      const next = { ...d.user, ...patch }
      // [แก้ตามที่ระบุ — เอาตาม backend] คำนวณ bmi/bodyType ใหม่ทุกครั้งที่ height/weight
      // ถูกแก้ไข (ไม่ใช่แค่ตอน register) ให้ userData.bmi/bodyType เป็นค่าจริงที่ใช้ได้เสมอ
      // แทนที่จะค้าง null แล้วให้แต่ละหน้า (ProfilePage) คำนวณเองแยกกันคนละที่
      if (('height' in patch || 'weight' in patch) && next.height && next.weight) {
        next.bmi = computeBmi(next.height, next.weight)
        next.bodyType = computeBodyType(next.bmi)
      }
      d.user = next
    }).user
  }
  // [ค่าตัดสิน C] หยดน้ำยึด backend — ไม่เก็บค่าที่หน้าเว็บคำนวณเองไว้ในเครื่องอีก (PATCH /users/me ไม่รับ
  // waterDrops) แหล่งหยดน้ำที่มีแค่ฝั่งหน้าเว็บ (ทริปก้าวตามสัดส่วน, ไพ่ทิพย์) จึงไม่นับในโหมด live
  // จนกว่า backend จะให้เอง — หีบ/ของขวัญการเรียนรู้ backend เพิ่มให้แล้ว ดึง GET /users/me ใหม่ก็เห็น
  const current = await getMe()
  // รูปโปรไฟล์ที่เลือกจากเครื่องเป็น data URL — backend รับเฉพาะ URL จริง ต้องอัปโหลดขึ้น
  // storage ก่อน (POST /users/me/avatar-upload-url → PUT ไฟล์ไปที่ signedUrl → ใช้ publicUrl)
  const body = toProfilePatchBody(patch)
  if (typeof body.avatarUrl === 'string' && body.avatarUrl.startsWith('data:')) {
    body.avatarUrl = await uploadAvatarDataUrl(body.avatarUrl)
  }
  if (Object.keys(body).length === 0) return toUserData({}, current)
  return toUserData(await http.patch<Record<string, unknown>>('/users/me', body), current)
}

/** อัปโหลดรูปโปรไฟล์ (data URL) ขึ้น Supabase Storage ผ่าน signed URL ของ backend → คืน URL สาธารณะ */
async function uploadAvatarDataUrl(dataUrl: string): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob()
  const subtype = blob.type.split('/')[1] ?? 'png'
  const fileExt = (['jpg', 'jpeg', 'png', 'webp'] as const).find((e) => e === subtype) ?? 'png'
  const { signedUrl, publicUrl } = await http.post<{ signedUrl: string; path: string; publicUrl: string }>(
    '/users/me/avatar-upload-url', { fileExt },
  )
  const upload = await fetch(signedUrl, { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob })
  if (!upload.ok) throw new ApiError(upload.status, 'อัปโหลดรูปโปรไฟล์ไม่สำเร็จ ลองอีกครั้ง')
  return publicUrl
}
/* [launch-run-4 H3] โปรไฟล์สาธารณะของคนอื่น (GET /users/:id) — ใช้แสดง bio ในหน้าโปรไฟล์คนอื่น
 *  เดิมหน้า OtherProfileView ประกอบข้อมูลจากกระดานอันดับ/โพสต์เท่านั้น ไม่เคยเรียก endpoint นี้ bio จึงไม่เคยถึงคนอื่น
 *  backend คุมสิทธิ์เอง: โปรไฟล์ส่วนตัว = 403 (คืน null ที่นี่) · บล็อกกันอยู่ = bio เป็น null */
export interface PublicProfile {
  id: string
  username: string | null
  avatarUrl: string | null
  bio: string | null
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  if (isMockMode()) {
    await mockDelay(60)
    const me = getDb().user
    // ข้อมูลจำลองไม่มี bio ของผู้เล่นคนอื่น — ไม่แต่งขึ้นเอง
    return me.id === userId ? { id: me.id, username: me.username, avatarUrl: me.avatarUrl ?? null, bio: me.bio ?? null } : null
  }
  try {
    const raw = await http.get<Record<string, unknown>>(`/users/${encodeURIComponent(userId)}`)
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
    return { id: String(raw.id ?? userId), username: str(raw.username), avatarUrl: str(raw.avatarUrl), bio: str(raw.bio) }
  } catch (e) {
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null
    throw e
  }
}
