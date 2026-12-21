import { http, isMockMode, ApiError, mockDelay } from '../http'
import { getDb, updateDb } from '../mock/mockDb'
import { ALL_QUESTS, findQuestByCode, type QuestDef } from '../../config/questCatalog'
import { crossGrowthMultiplier, isSeriousMode } from '../../config/crossGrowth'
import type { MoodCategory, MoodTypeValue, QuestLogEntry, QuestCategory, UserData } from '../../types'
import { MAX_PAGE_SIZE, toQuestLogEntry, toUserData, type Paginated } from './adapters'
import { getMe } from './user.api'
import { bangkokDateString, bangkokTimeOn, calculateLevel, calculateNextStreak, endOfBangkokDay } from '../../utils/progression'
import { MOOD_CHECKIN_QUESTS } from '../../config/moodCheckinSlots'
import type { MoodColorCode } from '../../types.mental'
import { calculateStepReward } from '../../config/stepGoalByBmi'
import { mockHasDoubleReward, mockRollDailyCard, mockRollLearningGift } from './progression.api'
import type { LearningGift } from '../../config/learningGift'
import { isQuestDoneNow, learningRoundState, LEARNING_DAILY_CODES } from '../../utils/questCompletion'

/** เควสที่รางวัลคิดจากก้าวจริงตอนจบ (ตรงกับ Quest.config.stepReward ของ backend vitality-steps) */
const STEP_REWARD_QUEST_CODE = 'phys-vitality-steps'

/*============================================================================*\
  quest.api.ts — [ไฟล์ใหม่] คำขอที่เกี่ยวกับเควส
  ────────────────────────────────────────────────────────────────────────────
  [สำคัญ] completeQuest คืน "ทั้ง log และ user ที่อัปเดตแล้ว" กลับมาในคำขอเดียว
  เพราะการทำเควสสำเร็จกระทบทั้งสองอย่างพร้อมกัน (เหรียญ/EXP/stack ของต้นไม้)
  ถ้าแยกเป็น 2 คำขอ จะมีช่วงเวลาที่หน้าจอแสดงข้อมูลไม่สอดคล้องกัน
  ซึ่งบนเน็ตมือถือช้าผู้ใช้จะเห็นชัดมาก

  payload: สิ่งที่ผู้ใช้กรอก/จับเวลาในรอบนั้น → ต้องเพิ่มคอลัมน์ quest_logs.payload
  (ดู docs/DB_CHANGES.md) ตอนนี้ backend ยังไม่มีที่เก็บ
\*============================================================================*/

export interface CompleteQuestPayload {
  questCode: string
  payload?: Record<string, unknown>
  durationSeconds?: number
}

export interface CompleteQuestResult {
  log: QuestLogEntry
  user: UserData
  /** การ์ดแลกซื้อที่สุ่มตกจากเควสประจำวันนี้ (itemCode) — null/ไม่มี = ไม่ได้ */
  exchangeCard?: string | null
  /** [ใหม่] ของขวัญสุ่มเมื่อ log นี้ปิดรอบเส้นทางการเรียนรู้ (ครบ 5 ด่าน) — null/ไม่มี = ไม่ได้ปิดรอบ */
  learningGift?: LearningGift | null
}

function guessCategory(code: string): QuestCategory {
  if (code.startsWith('mood-checkin')) return 'EMOTION'
  if (code.startsWith('know-')) return 'KNOWLEDGE'
  if (code.startsWith('phys-')) return 'HEALTH'
  if (code.startsWith('ment-')) return 'EMOTION'
  return 'KNOWLEDGE'
}

const STACK_FIELD = { KNOWLEDGE: 'knowledgeStack', EMOTION: 'emotionStack', HEALTH: 'healthStack' } as const

/** [โหมด mock] ให้/คืนรางวัลเควสด้วยสูตรเดียวกับ backend (quest.controller.ts → grantQuestRewards):
 *  exp += expReward, coins += coinReward, stack ของหมวดนั้น += expReward (ทั้งหมดคูณ rewardMultiplier
 *  ที่ปัดแล้ว) แล้วคำนวณเลเวลจาก exp ใหม่ — sign = -1 คือยกเลิกเควส (มีแค่ใน mock backend ไม่มี)
 *  streak นับเฉพาะตอนทำสำเร็จ (ยกเลิกไม่ย้อน streak — backend ไม่มีการยกเลิกให้เทียบ) */
function applyQuestReward(
  user: UserData, category: QuestCategory, gains: { exp: number; coins: number; stack: number }, sign: 1 | -1,
): UserData {
  const stackField = STACK_FIELD[category]
  const exp = Math.max(0, user.exp + gains.exp * sign)
  const now = new Date()
  return {
    ...user,
    exp,
    level: calculateLevel(exp),
    coins: Math.max(0, user.coins + gains.coins * sign),
    [stackField]: Math.max(0, user[stackField] + gains.stack * sign),
    ...(sign === 1
      ? { streak: calculateNextStreak(user.streak, user.lastActiveDate, now), lastActiveDate: bangkokDateString(now) }
      : {}),
  }
}

export type QuestStatus = 'pending' | 'in-progress' | 'completed'
export interface QuestWithStatus extends QuestDef {
  /** pending = ยังไม่ทำรอบนี้ · in-progress = มี log ค้าง IN_PROGRESS · completed = ทำสำเร็จแล้ว (เควสรายวัน = วันนี้/รอบนี้) */
  status: QuestStatus
}

/** รายการเควสทั้งหมด + สถานะของผู้เล่น — แคตตาล็อกจาก config/questCatalog.ts (= mockData MOCK_QUESTS)
 *  สถานะคิดจากประวัติเควส (getQuestLogs: mock = mockDb · live = GET /api/quests/logs/me) ด้วยกฎเดียวกับหน้าเควส
 *  (isQuestDoneNow — เควสรายวันนับเฉพาะวันนี้/รอบการเรียนรู้ปัจจุบัน) */
export async function getQuests(): Promise<QuestWithStatus[]> {
  const logs = await getQuestLogs()
  const now = new Date()
  return ALL_QUESTS.map((q) => ({
    ...q,
    status: isQuestDoneNow(logs, q.code, now)
      ? 'completed'
      : logs.some((l) => l.quest?.code === q.code && l.status === 'IN_PROGRESS') ? 'in-progress' : 'pending',
  }))
}

export async function getQuestLogs(): Promise<QuestLogEntry[]> {
  if (isMockMode()) { await mockDelay(120); return getDb().questLogs }
  // backend: GET /api/quests/logs/me (แบ่งหน้า เรียงใหม่→เก่า สูงสุด 100/หน้า)
  // เดิมดึงหน้าเดียว 100 รายการ ผู้เล่นทำเควสวันละหลายอย่างไม่กี่วันข้อมูลก็หลุด สถานะ "ทำแล้ว"/streak ผิด
  // → ดึงต่อจนครอบคลุม QUEST_LOG_LOOKBACK_DAYS วันล่าสุด หรือหมดหน้า (กันยิงไม่จบด้วย QUEST_LOG_MAX_PAGES)
  const cutoff = Date.now() - QUEST_LOG_LOOKBACK_DAYS * 864e5
  // แบ่งหน้าแบบ offset: ถ้ามี log ใหม่เข้ามาระหว่างยิงแต่ละหน้า แถวเดิมจะเลื่อนมาซ้ำในหน้าถัดไป → กรอง id ซ้ำ
  const byId = new Map<string, Record<string, unknown>>()
  for (let page = 1; page <= QUEST_LOG_MAX_PAGES; page++) {
    const res = await http.get<Paginated<Record<string, unknown>>>(`/quests/logs/me?page=${page}&pageSize=${MAX_PAGE_SIZE}`)
    for (const row of res.data) if (!byId.has(row.id as string)) byId.set(row.id as string, row)
    const oldest = res.data.at(-1)?.createdAt
    const reachedCutoff = typeof oldest === 'string' && new Date(oldest).getTime() < cutoff
    if (reachedCutoff || res.data.length < MAX_PAGE_SIZE || page >= (res.pagination?.totalPages ?? page)) break
    if (page === QUEST_LOG_MAX_PAGES) {
      console.warn(`[quest.api] ประวัติเควสเกิน ${QUEST_LOG_MAX_PAGES * MAX_PAGE_SIZE} รายการใน ${QUEST_LOG_LOOKBACK_DAYS} วัน — ข้อมูลเก่ากว่านี้ไม่ถูกโหลด`)
    }
  }
  return [...byId.values()].map(toQuestLogEntry)
}

/** ย้อนดูประวัติเควสกี่วัน — ครอบคลุม streak/ตัวนับย้อนหลังที่ยาวสุดของหน้าเว็บ (60 คืน) */
export const QUEST_LOG_LOOKBACK_DAYS = 60
/** เพดานจำนวนหน้าต่อการโหลด (100 รายการ/หน้า) */
export const QUEST_LOG_MAX_PAGES = 10

/*  [launch-run-3 งาน C] จำนวนรูปที่ "backend" กำหนดจริง (GET /api/quests → controlType + config.requiresPhotos)
    ใช้แทนค่าในตารางหน้าเว็บเมื่ออ่านได้ — ให้หน้าเว็บ deploy ก่อนการเปลี่ยน config ฝั่ง backend ได้ (feature detect):
    เช่นเควสแคลอรี่ (phys-balanced-nutrients) จะไม่ถ่ายรูปเลยก็ต่อเมื่อ backend ตั้ง requiresPhotos = 0 แล้วเท่านั้น
    คืน null = ไม่รู้ (โหมด mock หรือโหลดไม่สำเร็จ) → ผู้เรียกใช้ค่าในตารางหน้าเว็บ (requiredPhotoCount) */
interface BackendPhotoRule { isPhoto: boolean; requiresPhotos: number }
let backendPhotoRules: Promise<Map<string, BackendPhotoRule>> | null = null

export function backendPhotoRule(questCode: string): Promise<BackendPhotoRule | null> {
  if (isMockMode()) return Promise.resolve(null)
  if (!backendPhotoRules) {
    backendPhotoRules = http.get<Array<Record<string, unknown>>>('/quests').then((rows) => new Map(
      (Array.isArray(rows) ? rows : []).map((q) => {
        const isPhoto = q.controlType === 'PHOTO'
        const configured = (q.config as { requiresPhotos?: unknown } | null | undefined)?.requiresPhotos
        const requiresPhotos = !isPhoto ? 0 : typeof configured === 'number' && configured >= 0 ? Math.floor(configured) : 1
        return [String(q.code), { isPhoto, requiresPhotos }] as const
      }),
    ))
    backendPhotoRules.catch(() => { backendPhotoRules = null })
  }
  return backendPhotoRules.then((m) => m.get(questCode) ?? null, () => null)
}

/** สำหรับทดสอบ */
export function resetBackendPhotoRules() { backendPhotoRules = null }

/** รหัส error ฝั่งหน้าเว็บของเควสถ่ายรูป (โหมด live) — ProgressContext ใช้แยกแสดงข้อความให้ผู้ใช้ */
export const QUEST_PHOTO_ERROR_CODES = { missing: 'QUEST_PHOTO_MISSING', uploadFailed: 'QUEST_PHOTO_UPLOAD_FAILED' } as const

/** จำนวนรูปที่เควสต้องส่ง — config.requiresPhotos (ตรงกับ Quest.config ของ backend) · เควส PHOTO ที่ไม่ระบุ = 1 · อื่นๆ = 0
 *  [launch-run-7 L3] ตั้ง 0 ไว้ชัดๆ = ไม่ต้องใช้รูป (เดิมค่า 0 ถูกปัดเป็น 1) */
export function requiredPhotoCount(questCode: string): number {
  const def = findQuestByCode(questCode)
  const configured = def?.config?.requiresPhotos
  if (typeof configured === 'number' && configured >= 0) return Math.floor(configured)
  return def?.controlType === 'PHOTO' ? 1 : 0
}

const PHOTO_EXTS = ['jpg', 'jpeg', 'png', 'webp'] as const

/** [โหมด live] อัปโหลดรูปหลักฐานเควส 1 รูป: data URL → Blob → POST /quests/photo-upload-url → PUT ไป signedUrl → คืน path */
async function uploadQuestPhoto(photo: string): Promise<string> {
  const fail = (detail?: unknown) =>
    new ApiError(0, 'อัปโหลดรูปไม่สำเร็จ เควสนี้ยังไม่ถูกนับว่าสำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองทำใหม่อีกครั้ง',
      { error: { code: QUEST_PHOTO_ERROR_CODES.uploadFailed }, cause: detail })
  let blob: Blob
  try {
    blob = await (await fetch(photo)).blob()
  } catch (error) { throw fail(error) }
  const subtype = (blob.type.split('/')[1] ?? '').toLowerCase()
  const fileExt = PHOTO_EXTS.find((e) => e === subtype) ?? 'jpg'
  let signed: { signedUrl: string; path: string }
  try {
    signed = await http.post<{ signedUrl: string; path: string }>('/quests/photo-upload-url', { fileExt })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error
    throw fail(error)
  }
  let upload: Response
  try {
    upload = await fetch(signed.signedUrl, { method: 'PUT', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob })
  } catch (error) { throw fail(error) }
  if (!upload.ok) throw fail({ status: upload.status })
  return signed.path
}

/** [โหมด live] แทน payload.photos (data URL/URL ที่เกมส่งมา) ด้วย payload.photoPaths ที่อัปโหลดแล้ว
 *  จำนวนรูปที่ส่ง = requiresPhotos ของเควส — รูปไม่ครบ/อัปโหลดล้มเหลว → throw (ไม่เรียก /quest-logs/complete) */
async function withUploadedPhotos(questCode: string, payload: Record<string, unknown> | undefined): Promise<Record<string, unknown> | undefined> {
  const rule = await backendPhotoRule(questCode)
  const required = rule ? rule.requiresPhotos : requiredPhotoCount(questCode)
  const { photos, ...rest } = payload ?? {}
  // เควส PHOTO ที่ backend ตั้ง requiresPhotos = 0 ยังต้องส่ง photoPaths เป็นอาร์เรย์ว่าง (backend ตรวจ Array.isArray)
  // [launch-run-7 L3] โหลดกติกาจาก backend ไม่ได้ (rule = null) แต่เป็นเควส PHOTO ในตาราง → ยังส่ง [] ให้ผ่านการตรวจ
  const isPhotoQuest = rule ? rule.isPhoto : findQuestByCode(questCode)?.controlType === 'PHOTO'
  if (required === 0) return isPhotoQuest ? { ...rest, photoPaths: [] } : payload ? rest : undefined
  const list = Array.isArray(photos) ? photos.filter((p): p is string => typeof p === 'string' && p.length > 0) : []
  if (list.length < required) {
    throw new ApiError(400, 'ยังไม่มีรูปยืนยันครบตามที่เควสกำหนด เควสนี้ยังไม่ถูกนับว่าสำเร็จ ลองถ่ายรูปใหม่อีกครั้ง',
      { error: { code: QUEST_PHOTO_ERROR_CODES.missing } })
  }
  const photoPaths: string[] = []
  for (const photo of list.slice(0, required)) photoPaths.push(await uploadQuestPhoto(photo))
  return { ...rest, photoPaths }
}

export async function completeQuest(input: CompleteQuestPayload): Promise<CompleteQuestResult> {
  const { questCode } = input

  if (isMockMode()) {
    // payload.photos (รูปจากเกมถ่ายรูป) ใช้เฉพาะโหมด live — ตัดทิ้งให้ mock เก็บ log เหมือนเดิมทุกประการ
    // (ไม่เอา data URL ขนาดใหญ่ไปเก็บใน storage ของเครื่อง)
    let payload = input.payload
    if (payload && 'photos' in payload) {
      const { photos: _photos, ...rest } = payload
      void _photos
      payload = Object.keys(rest).length > 0 ? rest : undefined
    }
    await mockDelay()
    const def = findQuestByCode(questCode) ?? MOOD_CHECKIN_QUESTS.find((q) => q.code === questCode)
    const category = def?.category ?? guessCategory(questCode)
    // [เพิ่มรอบนี้ — โหมดเคร่งครัด] payload.skipped มาจากเกมจับเวลาที่ผู้เล่นกด "ข้าม"
    // กลางคัน (ดู GameShell.tsx) — รางวัลครึ่งเดียวแบบตายตัว ไม่คิดตามสัดส่วนเวลาที่ทำจริง
    // เพื่อไม่ให้ผู้เล่นได้ประโยชน์จากการข้ามเร็วกว่าข้ามช้า
    const skipped = payload?.skipped === true
    // การ์ด ×2 ที่ใช้อยู่ (12 ชม. นับจากตอนกดใช้) — EXP/เหรียญของทุกเควสที่ทำสำเร็จระหว่างนั้น ×2
    const doubled = mockHasDoubleReward(getDb())
    const rewardMultiplier = (skipped ? 0.5 : 1) * (doubled ? 2 : 1)
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
    const stepReward = questCode === STEP_REWARD_QUEST_CODE
      ? calculateStepReward({
        steps: num(payload?.steps) ?? 0,
        bmi: getDb().user.bmi,
        consecutiveGoalDays: num(payload?.consecutiveGoalDays),
        stepsPerMinute: num(payload?.stepsPerMinute),
        continuousActiveMinutes: num(payload?.continuousActiveMinutes),
      })
      : null
    const expGain = Math.round((stepReward?.exp ?? def?.expReward ?? 20) * rewardMultiplier)
    const coinGain = Math.round((stepReward?.coins ?? def?.coinReward ?? 10) * rewardMultiplier)
    const now = new Date().toISOString()
    // [เพิ่มรอบนี้ — เควสเล่นซ้ำได้ต่อวัน] เควสที่มี maxPerDay (เช่น phys-pure-water) ต้อง
    // "เพิ่ม log ใหม่ทุกครั้ง" แทนการ toggle log เดิมตัวเดียวซ้ำไปมา — ไม่งั้นเล่นรอบที่ 2 จะ
    // กลายเป็นการ "ยกเลิก" รอบแรกแทนที่จะนับเป็นครั้งใหม่
    // เช็คอินอารมณ์เช้า/เย็น (isDaily) ก็เพิ่ม log ใหม่ต่อวันเช่นกัน แต่ซ้ำในวันเดียวกันไม่ได้ —
    // ตรงกับ backend ที่ตอบ 409 QUEST_ALREADY_COMPLETED
    const isMoodCheckin = MOOD_CHECKIN_QUESTS.some((q) => q.code === questCode)
    const today = bangkokDateString()
    if (isMoodCheckin && getDb().questLogs.some((l) => l.quest?.code === questCode && l.status === 'COMPLETED' && l.logDate === today)) {
      throw new ApiError(409, 'วันนี้เช็คอินรอบนี้ไปแล้ว', { error: { code: 'QUEST_ALREADY_COMPLETED' } })
    }
    // [แก้บั๊ก] เควสรายวันต้องได้ log ใหม่ทุกวัน (และทุก "รอบ" ของหมวดการเรียนรู้) — เดิมหา log เก่า
    // ตัวเดียวแล้วสลับสถานะ ทำเมื่อวานแล้ววันนี้ทำอีก = "ยกเลิก" ของเมื่อวาน รางวัลถูกหักคืน
    const isDailyQuest = !!def && 'isDaily' in def && def.isDaily === true
    if (isDailyQuest && !isMoodCheckin && !findQuestByCode(questCode)?.maxPerDay && isQuestDoneNow(getDb().questLogs, questCode)) {
      // ทำไปแล้วรอบนี้ (เช่นกดซ้ำเร็วๆ) — ไม่ให้รางวัลซ้ำ คืนสถานะเดิม
      const db = getDb()
      const done = [...db.questLogs].reverse().find((l) => l.quest?.code === questCode && l.status === 'COMPLETED') as QuestLogEntry
      return { log: done, user: db.user }
    }
    // ตรงกับ backend: เควสที่มี maxPerDay ทำครบโควตาวันนี้แล้ว → 409 DAILY_LIMIT_REACHED (เช่นโหมดจดจ่อรอบที่ 4)
    const maxPerDay = findQuestByCode(questCode)?.maxPerDay
    if (maxPerDay && getDb().questLogs.filter((l) => l.quest?.code === questCode && l.status === 'COMPLETED' && l.logDate === today).length >= maxPerDay) {
      throw new ApiError(409, 'ทำครบโควตาของวันนี้แล้ว', { error: { code: 'DAILY_LIMIT_REACHED' } })
    }
    // ค่าตัดสิน A: เควสเสริม oncePerDay ทำได้วันละครั้ง (ตรงกับ backend maxPerDay 1) — ครบแล้ววันนี้ 409
    const oncePerDay = !!findQuestByCode(questCode)?.oncePerDay
    if (oncePerDay && getDb().questLogs.some((l) => l.quest?.code === questCode && l.status === 'COMPLETED' && l.logDate === today)) {
      throw new ApiError(409, 'ทำครบโควตาของวันนี้แล้ว', { error: { code: 'DAILY_LIMIT_REACHED' } })
    }
    const isRepeatable = isMoodCheckin || isDailyQuest || oncePerDay || !!findQuestByCode(questCode)?.maxPerDay
    // ปิดรอบเควสก้าวของ "เมื่อวาน" ย้อนหลัง (utils/stepSettlement.ts) — log ลงวันนั้น ไม่กินโควตาวันนี้
    // backend รองรับแล้ว: payload.settleDate ย้อนหลัง 1–7 วันตามเวลาไทย (ต้องมี StepDay ของวันนั้น)
    const settleDate = questCode === STEP_REWARD_QUEST_CODE && typeof payload?.settleDate === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(payload.settleDate) && payload.settleDate < today ? payload.settleDate : null
    const logDate = settleDate ?? today
    const logCompletedAt = settleDate ? endOfBangkokDay(bangkokTimeOn(settleDate, 12)).toISOString() : now
    let resultLog!: QuestLogEntry
    let exchangeCard: string | null = null
    let learningGift: LearningGift | null = null
    // การ์ดแลกซื้อสุ่มตกจาก "เควสประจำวัน" (รายวัน หรือทริปก้าวรายวัน) ที่ทำครบ ไม่กดข้าม — เซิร์ฟเวอร์
    // ตัดสินเองว่าปลดล็อกระบบการ์ดแล้วหรือยัง (เดินถึงเป้าครบ 21 วัน) หน้าเว็บไม่รู้ตัวนับ
    const cardEligible = !skipped && (isDailyQuest || questCode === STEP_REWARD_QUEST_CODE)

    const db = updateDb((d) => {
      // [แก้ตามที่ระบุ] ทั้ง 3 ด้านมีผลต่อกันเล็กน้อย: ขาดเควสหมวดต้นทาง 5-9 วัน → หมวดนี้ได้คะแนน stack -5%,
      // 10 วันขึ้นไป → -10% (สุขภาพ→ความรู้, ความรู้→จิตใจ, จิตใจ→สุขภาพ — ดู config/crossGrowth.ts)
      // [หมายเหตุ] กลไกนี้มีแค่ในโหมด mock — backend จริงให้ stack = expReward เต็มเสมอ
      // [แก้ตามที่ระบุ] ลดเฉพาะโหมดจริงจัง — โหมดปกติได้เต็มเสมอ
      const growth = isSeriousMode() ? crossGrowthMultiplier(category, d.questLogs) : 1
      const awarded = Math.round(expGain * growth)
      if (isRepeatable) {
        const newLog: QuestLogEntry = {
          id: `local-${questCode}-${Date.now()}`,
          status: 'COMPLETED',
          userId: d.user.id,
          questId: questCode,
          quest: { id: questCode, code: questCode, category },
          logDate,
          completedAt: logCompletedAt,
          ...(payload ? { payload } : {}),
          stackAwarded: awarded,
        } as QuestLogEntry
        // [ใหม่] ปิดรอบเส้นทางการเรียนรู้ (ครบ 5 ด่าน) ด้วย log นี้หรือไม่ — เทียบจำนวนรอบก่อน/หลังเพิ่ม log
        const roundsBefore = LEARNING_DAILY_CODES.includes(questCode) ? learningRoundState(d.questLogs).roundsDone : 0
        d.questLogs.push(newLog)
        resultLog = newLog
        d.user = applyQuestReward(d.user, category, { exp: expGain, coins: coinGain, stack: awarded }, 1)
        if (cardEligible) exchangeCard = mockRollDailyCard(d)
        if (LEARNING_DAILY_CODES.includes(questCode) && learningRoundState(d.questLogs).roundsDone > roundsBefore) {
          learningGift = mockRollLearningGift(d, newLog.id)
        }
        return
      }

      const existing = d.questLogs.find((l) => l.quest?.code === questCode)
      const willComplete = !(existing?.status === 'COMPLETED')
      let delta = awarded

      if (!existing) {
        const newLog: QuestLogEntry = {
          id: `local-${questCode}-${Date.now()}`,
          status: 'COMPLETED',
          userId: d.user.id,
          questId: questCode,
          quest: { id: questCode, code: questCode, category },
          logDate: today,
          completedAt: now,
          ...(payload ? { payload } : {}),
          stackAwarded: awarded,
        } as QuestLogEntry
        d.questLogs.push(newLog)
        resultLog = newLog
      } else {
        // ยกเลิก = คืนคะแนนเท่าที่ได้ไปจริงตอนทำสำเร็จ (อาจถูกลดเพราะดินแห้ง) ไม่ใช่ค่าเต็ม
        if (!willComplete) delta = existing.stackAwarded ?? expGain
        existing.status = willComplete ? 'COMPLETED' : 'IN_PROGRESS'
        existing.completedAt = willComplete ? now : null
        existing.stackAwarded = willComplete ? awarded : undefined
        resultLog = existing
      }

      d.user = applyQuestReward(d.user, category, { exp: expGain, coins: coinGain, stack: delta }, willComplete ? 1 : -1)
      if (willComplete && cardEligible) exchangeCard = mockRollDailyCard(d)
    })

    return { log: resultLog, user: db.user, exchangeCard, learningGift }
  }

  // backend: POST /api/quest-logs/complete → { log, user } (user เป็น select ย่อย) — เติม field
  // ที่ขาดจากโปรไฟล์เต็ม ให้หน้าจอได้ stack/เลเวลล่าสุดครบ
  // เควสถ่ายรูป: อัปโหลดรูปขึ้น storage ก่อน แล้วส่งแค่ payload.photoPaths (ไม่ส่ง data URL ดิบ)
  const payload = await withUploadedPhotos(questCode, input.payload)
  const body: CompleteQuestPayload = { ...input, ...(payload ? { payload } : {}) }
  if (!payload) delete body.payload
  const res = await http.post<{ log: Record<string, unknown>; user: Record<string, unknown>; exchangeCard?: string | null; learningGift?: LearningGift | null }>('/quest-logs/complete', body)
  return { log: toQuestLogEntry(res.log), user: toUserData(res.user, await getMe()), exchangeCard: res.exchangeCard ?? null, learningGift: res.learningGift ?? null }
}

export interface MoodCheckinQuestInput {
  questCode: string
  category: MoodCategory
  mood: MoodTypeValue
  note?: string | null
  colorCode?: MoodColorCode
  moodScore?: number
}

/** [โหมด live] เช็คอินอารมณ์เช้า/เย็นต้องผ่าน flow 2 ขั้นของ backend (POST /api/quest-logs/complete
 *  ปฏิเสธเควส mood-checkin-* เพราะต้องสร้าง MoodEntry ด้วย): POST /quests/:id/start → PATCH
 *  /quests/logs/:logId/complete พร้อม category/mood/note — backend สร้าง MoodEntry ให้เองใน
 *  ทรานแซกชันเดียวกับการให้รางวัล (หน้าเว็บจึง "ไม่ต้อง" POST /mood ซ้ำอีก)
 *  ถ้าเคย start ค้างไว้วันนี้ (409 DAILY_QUEST_ALREADY_STARTED) ใช้ log IN_PROGRESS เดิมต่อ */
export async function completeMoodCheckinQuest(input: MoodCheckinQuestInput): Promise<CompleteQuestResult> {
  const quests = await http.get<{ id: string; code: string }[]>('/quests?category=EMOTION&isDaily=true')
  const quest = quests.find((q) => q.code === input.questCode)
  if (!quest) throw new ApiError(404, 'ไม่พบเควสเช็คอินอารมณ์บนเซิร์ฟเวอร์')

  let logId: string
  try {
    logId = (await http.post<{ id: string }>(`/quests/${quest.id}/start`)).id
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 409)) throw error
    const today = bangkokDateString()
    const logs = await getQuestLogs()
    const pending = logs.find((l) => l.quest?.code === input.questCode && l.logDate?.slice(0, 10) === today)
    if (!pending || pending.status === 'COMPLETED') throw error
    logId = pending.id
  }

  const res = await http.patch<{ questLog: Record<string, unknown>; user: Record<string, unknown> }>(
    `/quests/logs/${logId}/complete`,
    {
      category: input.category,
      mood: input.mood,
      ...(input.note ? { note: input.note } : {}),
      ...(input.colorCode ? { colorCode: input.colorCode } : {}),
      ...(input.moodScore ? { moodScore: input.moodScore } : {}),
    },
  )
  return { log: toQuestLogEntry(res.questLog), user: toUserData(res.user, await getMe()) }
}
