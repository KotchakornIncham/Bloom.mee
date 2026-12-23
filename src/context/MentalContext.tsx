import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { RiskLevel, PostItData, MoodTypeValue } from '../types'
import type {
  MoodColorCode, MoodPotionLog, ScreeningAnswer, ScreeningResultRecord,
  ScreeningTriggerType, PendingScreening, ActivityType, ActivityLogRecord,
  LearningCheckinRecord, QuestFeedbackRecord,
} from '../types.mental'
import {
  bangkokDateKey, dateKeyDaysAgo, countConsecutiveNegativeDays, legacyMoodToColor,
} from '../config/moodPotion'
import {
  NEGATIVE_STREAK_TRIGGER, buildTriggerReason, computeNextDueAt, computeRiskLevel, computeTotalScore,
} from '../config/screening'
import { useUser } from './UserContext'
import * as mentalApi from '../services/api/mental.api'
import { loadPostItArchive, removeFromPostItArchive, type ArchivedPostIt } from '../utils/postitArchive'
import * as postItApi from '../services/api/postit.api'
import { getMe } from '../services/api/user.api'
import { useProgress } from './ProgressContext'
import { useUI } from './UIContext'
import { appStorage } from '../utils/testerSession'

const C_1 = '#fde68a'

const TEXT_1 = C_1

/*============================================================================*\
  MentalContext — [ไฟล์ใหม่ในรอบรวมโค้ด]
  ────────────────────────────────────────────────────────────────────────────
  ยกระบบสุขภาพจิตทั้งหมด (ปรุงน้ำยาสำรวจใจ / คัดกรอง / กล่องพยาบาล / activity log /
  เช็คอินการเรียน / โควตาโฟกัส / เวลาตัดจอ) ออกมาเป็น context ของตัวเอง

  ทำไมต้องแยกเป็นตัวที่ 4: ตอนรวมแพตช์สุขภาพจิตเข้ากับการรีแฟกเตอร์ context
  ถ้ายัดกลับเข้า AppContext เดิม จะกลับไปเป็น god object เหมือนเดิมทันที
  ระบบนี้มี state 8 ตัวและฟังก์ชัน 9 ตัว ซึ่งเปลี่ยนแปลงคนละจังหวะกับ
  เควส/โปรไฟล์/โมดัล จึงควรมีขอบเขตของตัวเอง

  ต้องอยู่ในสุด (ข้างใน User → Progress → UI) เพราะ:
    • อ่าน journalEntries จาก ProgressContext เพื่อคำนวณ streak ความขอบคุณ
    • เขียน currentRiskLevel กลับเข้า UserContext เมื่อได้ผลคัดกรอง
    • สั่งปิดโมดัลเช็คอินอารมณ์ผ่าน UIContext

  [หมายเหตุเรื่อง backend] ข้อมูลในไฟล์นี้ยังไม่มีตารางรองรับครบ — ดู
  docs/DB_CHANGES.md ตารางที่ต้องเพิ่มคือ activity_logs, learning_checkins,
  oracle_draws และคอลัมน์ colorCode/moodScore/logDate ใน mood_entries
\*============================================================================*/

const GRATITUDE_AURA_TARGET = 14
export const DAILY_FOCUS_QUOTA_MINUTES = 300

export interface ScreenCurfew {
  bedtime: string       // 'HH:MM'
  curfewHours: number   // ตัดจอกี่ชั่วโมงก่อนถึงเวลานอน
}

interface MentalContextValue {
  moodPotionLogs: MoodPotionLog[]
  consecutiveNegativeDays: number
  screeningResults: ScreeningResultRecord[]
  nextScreeningDueAt: string | null
  pendingScreening: PendingScreening | null
  activityLogs: ActivityLogRecord[]
  learningCheckins: LearningCheckinRecord[]
  focusMinutesToday: number
  screenCurfew: ScreenCurfew | null
  gratitudeStreak: number
  gratitudeAuraUnlocked: boolean
  /** โพสอิทที่ติดอยู่บนต้นไม้ (storedAt ว่าง) */
  postIts: PostItData[]
  /** [launch-run-10 R1] โพสอิทในคลัง (storedAt มีค่า) ใหม่สุดก่อน */
  storedPostIts: PostItData[]
  /** [launch-run-10 R1] ของเก่าที่เคย "เก็บเข้าประวัติ" ก่อนรอบนี้ (ลบจากเซิร์ฟเวอร์ไปแล้ว อยู่ในเครื่องนี้เท่านั้น) */
  legacyStoredPostIts: ArchivedPostIt[]
  /** [เพิ่มตามที่ระบุ] ลากโพสอิทไปวางใหม่ — ตำแหน่งเป็น % ของจอ (0-100) */
  movePostIt: (id: string, positionX: number, positionY: number) => void
  /** [launch-run-10 R1] เก็บโพสอิทเข้าคลัง (ไม่ลบ) — false = เก็บไม่สำเร็จ (ยังติดบนต้นไม้เหมือนเดิม) */
  storePostIt: (id: string) => Promise<boolean>
  /** [launch-run-10 R1] ติดโพสอิทจากคลังกลับบนต้นไม้ (ตำแหน่งเดิม) — รับได้ทั้ง id ในคลังและของเก่า */
  repinPostIt: (id: string) => Promise<boolean | 'limit'>
  /** [launch-run-11 L0a] โพสอิททั้งหมดของผู้ใช้ (บนต้นไม้ + คลัง) เทียบกับเพดาน MAX_POST_ITS */
  postItTotal: number
  /** [launch-run-11 L0a] true = เพิ่งเขียนโพสอิทใหม่ไม่ได้เพราะคลังเต็ม (หน้าแรกแสดงข้อความ) */
  postItLimitNotice: boolean
  dismissPostItLimitNotice: () => void
  /** [launch-run-10 R1] ลบถาวร — เรียกหลังผู้ใช้ยืนยันแล้วเท่านั้น */
  deletePostItForever: (id: string) => Promise<boolean>
  /** [เพิ่มตามที่ระบุ] feedback สั้นๆ หลังทำเควสสำเร็จ — ใช้ประเมิน badge "Mirror of Truth" */
  questFeedbackLogs: QuestFeedbackRecord[]
  /** [เพิ่มตามที่ระบุ] code ของ badge ที่ปลดล็อกแล้ว (BADGE_CATALOG) — ประเมินสดจาก
   *  activityLogs/questFeedbackLogs ทุกครั้งที่ค่าที่เกี่ยวข้องเปลี่ยน ไม่ใช่ state แยก */
  earnedBadges: string[]

  submitMoodPotion: (input: { colorCode: MoodColorCode; moodScore: number; note: string | null }) => void
  requestScreening: (triggerType?: ScreeningTriggerType) => void
  submitScreening: (answers: ScreeningAnswer[], triggerType: ScreeningTriggerType) => ScreeningResultRecord
  dismissScreening: () => void
  logActivity: (input: { activityType: ActivityType; durationSeconds: number; meta?: Record<string, unknown> }) => void
  saveLearningCheckin: (record: Omit<LearningCheckinRecord, 'id' | 'userId' | 'checkinDate' | 'createdAt'>) => void
  addFocusMinutes: (minutes: number) => void
  setScreenCurfew: (curfew: ScreenCurfew) => void
  /** ทับของ ProgressContext — เช็คอินอารมณ์แบบ 3 ปุ่มเดิม ส่งเข้าท่อเดียวกับเควสปรุงน้ำยา
   *  [แก้ตามที่ระบุ — ขยาย MoodType ให้ครบ 8 อารมณ์] เพิ่ม subMood (ค่าจริง 1 ใน 8 ตัวที่
   *  ผู้ใช้เลือกจาก bottom sheet ใน MoodCheckIn.tsx) ส่งต่อเข้า mood_entries.mood ตรงๆ
   *  แทนที่จะปัดเหลือแค่ HAPPY/CALM/SAD 3 ค่าเหมือนเดิม
   *  [แก้รอบนี้ — บั๊กเจอเควสประตูอารมณ์ซ้ำบนจอเล็ก] คืน Promise ที่ resolve หลัง moodEntries
   *  ถูกบันทึกจริงแล้วเท่านั้น — MoodCheckIn.tsx ต้อง await ก่อนจะให้ Dashboard ปิด modal
   *  (ดูรายละเอียด race condition เต็มๆ ที่ handleMoodSubmit ใน ProgressContext.tsx) */
  handleMoodSubmit: (mood: 'good' | 'neutral' | 'bad', subMood: MoodTypeValue, text: string) => Promise<void>
  /** [เพิ่มตามที่ระบุ — กลไกใหม่แทน 'know-mirror-of-truth' ที่ถูกลบไปแล้ว] บันทึก feedback
   *  สั้นๆ ที่ผู้ใช้ให้ทันทีหลังทำเควสสำเร็จ (questCode + เวลาทำสำเร็จ + ปฏิกิริยา) */
  submitQuestFeedback: (questCode: string, completedAt: string, reaction: 'good' | 'neutral' | 'bad') => void
}

const MentalCtx = createContext<MentalContextValue | null>(null)

function readFeedbackLogs(key: string | null): QuestFeedbackRecord[] {
  if (!key) return []
  try {
    const raw = appStorage.getItem(key)
    return raw ? (JSON.parse(raw) as QuestFeedbackRecord[]) : []
  } catch { return [] }
}

export function MentalProvider({ children }: { children: ReactNode }) {
  const { userData, applyUserPatch, mergeUserPatch, isLoggedIn } = useUser()
  const { journalEntries, handleMoodSubmit: recordMoodEntry } = useProgress()
  const { closeModal } = useUI()

  const [moodPotionLogs, setMoodPotionLogs] = useState<MoodPotionLog[]>([])
  const [screeningResults, setScreeningResults] = useState<ScreeningResultRecord[]>([])
  const [pendingScreening, setPendingScreening] = useState<PendingScreening | null>(null)
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([])
  /* "กระจกแห่งความจริง" (feedback หลังทำเควส) — เดิมอยู่ใน state เฉยๆ รีเฟรชแล้วหาย ตอนนี้เก็บในเครื่องแยกตามบัญชี
     (ไทม์ไลน์การเรียนรู้ของป่าแห่งสิบปีใช้ข้อมูลนี้สะท้อนความจริงของการเรียน) — สลับบัญชีโหลดใหม่ระหว่าง render */
  const feedbackKey = userData.id ? `bloom.questFeedback.${userData.id}` : null
  const [feedbackState, setFeedbackState] = useState<{ key: string | null; logs: QuestFeedbackRecord[] }>(
    () => ({ key: feedbackKey, logs: readFeedbackLogs(feedbackKey) }),
  )
  if (feedbackState.key !== feedbackKey) setFeedbackState({ key: feedbackKey, logs: readFeedbackLogs(feedbackKey) })
  const questFeedbackLogs = feedbackState.logs
  useEffect(() => {
    if (!feedbackState.key) return
    try { appStorage.setItem(feedbackState.key, JSON.stringify(feedbackState.logs.slice(-500))) } catch { /* storage เต็ม/ปิด */ }
  }, [feedbackState])
  const [learningCheckins, setLearningCheckins] = useState<LearningCheckinRecord[]>([])
  /** ทั้งบนต้นไม้และในคลัง — แยกด้วย storedAt (ดู postIts / storedPostIts ด้านล่าง) */
  const [allPostIts, setPostIts] = useState<PostItData[]>([])
  const postIts = useMemo(() => allPostIts.filter((p) => !p.storedAt), [allPostIts])
  const storedPostIts = useMemo(
    () => allPostIts.filter((p) => p.storedAt).sort((a, b) => (b.storedAt ?? '').localeCompare(a.storedAt ?? '')),
    [allPostIts],
  )
  const [postItLimitNotice, setPostItLimitNotice] = useState(false)
  const dismissPostItLimitNotice = useCallback(() => setPostItLimitNotice(false), [])
  const postItTotal = allPostIts.length
  /** เพิ่มทุกครั้งที่แก้ของเก่าในเครื่อง ให้ useMemo อ่าน localStorage ใหม่ */
  const [legacyVersion, setLegacyVersion] = useState(0)
  const legacyStoredPostIts = useMemo(() => {
    void legacyVersion
    return loadPostItArchive(userData.id)
  }, [userData.id, legacyVersion])
  const [focusState, setFocusState] = useState<{ date: string; minutes: number }>(
    () => ({ date: bangkokDateKey(), minutes: 0 }),
  )
  const [screenCurfew, setScreenCurfewState] = useState<ScreenCurfew | null>(null)
  /** โหมด live: badge ที่เซิร์ฟเวอร์ปลดล็อกให้แล้ว (GET /badges/me) — รวมกับที่ประเมินในเครื่อง */
  const [serverBadges, setServerBadges] = useState<string[]>([])

  /* ── โหมด live: ดึงผลคัดกรองล่าสุด + badge จาก backend ตอนล็อกอิน (mock คืนค่าว่าง ไม่มีผล) ──
     ผลคัดกรองเดิมเก็บแค่ใน state หายเมื่อรีเฟรช — จาก backend จึงคุมรอบ 30 วันได้ข้ามเครื่อง */
  useEffect(() => {
    if (!isLoggedIn) return
    let cancelled = false
    // แยกกันโหลด (allSettled) — ตัวใดล้ม (ออฟไลน์/เซิร์ฟเวอร์ล่ม) อีกสองตัวยังได้ข้อมูล ใช้ข้อมูลในเครื่องต่อ
    // (เดิม Promise.all: ผู้ใช้ที่ไม่เคยทำแบบคัดกรองได้ 404 แล้วโพสอิท/badge หายทั้งชุด)
    void Promise.allSettled([mentalApi.getLatestScreening(), mentalApi.getMyBadgeCodes(), postItApi.getPostIts()])
      .then(([latestRes, badgesRes, postItsRes]) => {
        if (cancelled) return
        const latest = latestRes.status === 'fulfilled' ? latestRes.value : null
        if (latest) setScreeningResults((prev) => (prev.some((r) => r.id === latest.id) ? prev : [...prev, latest]))
        if (badgesRes.status === 'fulfilled') setServerBadges(badgesRes.value)
        // โพสอิทที่บันทึกไว้แล้ว (mock: mockDb / live: GET /postit/me) — ติดบนต้นไม้ทันทีหลังรีเฟรช
        if (postItsRes.status === 'fulfilled') {
          const savedPostIts = postItsRes.value
          setPostIts((prev) => [...savedPostIts, ...prev.filter((p) => !savedPostIts.some((s) => s.id === p.id))])
        }
      })
    return () => { cancelled = true }
  }, [isLoggedIn])

  /* ── ค่าที่คำนวณสด ไม่เก็บซ้ำเป็น state เพื่อไม่ให้ข้อมูลขัดกันเอง ── */

  const consecutiveNegativeDays = useMemo(
    () => countConsecutiveNegativeDays(moodPotionLogs), [moodPotionLogs],
  )

  const nextScreeningDueAt = useMemo(
    () => (screeningResults.length === 0 ? null : screeningResults[screeningResults.length - 1].nextDueAt),
    [screeningResults],
  )

  /** นับคืนที่บันทึก "เกราะแห่งความขอบคุณ" ติดต่อกัน โดยไล่ย้อนจากวันนี้ */
  const gratitudeStreak = useMemo(() => {
    const dates = new Set(
      journalEntries
        .filter((j) => j.questCode === 'ment-gratitude-shield')
        .map((j) => bangkokDateKey(j.createdAt)),
    )
    let streak = 0
    for (let i = 0; i < 60; i++) {
      const key = dateKeyDaysAgo(i)
      if (!dates.has(key)) {
        if (i === 0) continue   // ยังไม่ได้เขียนของวันนี้ ไม่ถือว่าขาด
        break
      }
      streak++
    }
    return streak
  }, [journalEntries])

  const gratitudeAuraUnlocked = gratitudeStreak >= GRATITUDE_AURA_TARGET

  /** [เพิ่มตามที่ระบุ] badge ที่ปลดล็อกแล้ว — ประเมินสดจาก state ที่มีอยู่แล้ว ไม่เก็บเป็น
   *  state แยกต่างหาก (กันข้อมูลสองชุดขัดกันเอง เหมือน consecutiveNegativeDays/gratitudeStreak
   *  ด้านบน) มีแค่ 2 badge ที่ implement จริงตามที่ตัดสินใจไว้ — ดู BADGE_CATALOG */
  const earnedBadges = useMemo(() => {
    const earned: string[] = []

    // "Strategic Delay" — seed.ts: reviewIntervalStreak รายเดือนต่อเนื่อง 3 รอบ questCode
    // content-review ตีความเป็น "มีการทบทวน (activityType REVIEW) เกิดขึ้นอย่างน้อย 1 ครั้ง
    // ในแต่ละเดือนปฏิทิน ติดต่อกันอย่างน้อย 3 เดือนนับถึงเดือนปัจจุบัน" — ใช้ activityLogs
    // ที่ ContentReviewGame.tsx (เควส know-content-review) log ไว้แล้วด้วย activityType REVIEW
    const reviewMonths = new Set(
      activityLogs
        .filter((a) => a.activityType === 'REVIEW')
        .map((a) => a.completedAt.slice(0, 7)), // 'YYYY-MM'
    )
    let monthStreak = 0
    const cursor = new Date()
    for (let i = 0; i < 24; i++) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
      if (!reviewMonths.has(key)) break
      monthStreak++
      cursor.setMonth(cursor.getMonth() - 1)
    }
    if (monthStreak >= 3) earned.push('strategic-delay')

    // "Mirror of Truth" — seed.ts: feedbackWithinHours value 24 ("ขอ feedback ทันทีหลังทำ
    // กิจกรรมเสร็จ") — questFeedbackLogs ทุกอันถูกสร้างทันทีตอนกดปุ่ม feedback หลังเควสสำเร็จ
    // อยู่แล้ว (ดู QuestFeedbackPrompt.tsx) จึงอยู่ในกรอบ 24 ชม. เสมอโดยไม่ต้องเช็คซ้ำ —
    // ปลดล็อกตั้งแต่ครั้งแรกที่ให้ feedback
    if (questFeedbackLogs.length > 0) earned.push('mirror-of-truth')

    // badge ที่ backend ประเมินให้แล้ว (cron evaluateBadges) — code ชุดเดียวกับ badgeCatalog.ts
    for (const code of serverBadges) if (!earned.includes(code)) earned.push(code)

    return earned
  }, [activityLogs, questFeedbackLogs, serverBadges])
  const focusMinutesToday = focusState.date === bangkokDateKey() ? focusState.minutes : 0

  /* ── ปรุงน้ำยาสำรวจใจ → ตัวนับวันติดต่อกัน → ตัวจุดชนวนแบบประเมิน ── */

  const submitMoodPotion = useCallback<MentalContextValue['submitMoodPotion']>(
    ({ colorCode, moodScore, note }) => {
      const today = bangkokDateKey()

      // 1 วัน 1 record — ปรุงซ้ำในวันเดียวกันถือเป็นการ "แก้ไข" ไม่ใช่เพิ่มวันใหม่
      // (สอดคล้องกับ unique(userId, logDate) ที่ขอให้เพิ่มใน DB)
      const record: MoodPotionLog = {
        id: `mood-${today}`,
        userId: userData.id,
        logDate: today,
        colorCode,
        moodScore,
        note,
        createdAt: new Date().toISOString(),
      }

      const nextLogs = [...moodPotionLogs.filter((m) => m.logDate !== today), record]
      setMoodPotionLogs(nextLogs)

      // [แก้ตามที่ระบุ — ขยาย MoodType ให้ครบ 8 อารมณ์] เดิมเรียก recordMoodEntry ตรงนี้เอง
      // โดยคำนวณย้อนกลับจากสีเป็น 3 ค่า good/neutral/bad ล้วนๆ (ทิ้ง backendMood ที่แม่นกว่า
      // ของแต่ละสีไปเฉยๆ) ตอนนี้ย้ายความรับผิดชอบนี้ไปให้ handleMoodSubmit (ผู้เรียกเดียวของ
      // submitMoodPotion ในระบบตอนนี้) เรียก recordMoodEntry เองพร้อม subMood ที่ผู้ใช้เลือก
      // จริงจาก bottom sheet แทน — ฟังก์ชันนี้เหลือหน้าที่แค่จัดการฝั่ง "น้ำยา"/ตัวจุดชนวนล้วนๆ

      // ตัวจุดชนวนฉุกเฉิน: อารมณ์ด้านลบติดกันครบเกณฑ์ → เด้งแบบประเมินทันที
      const streak = countConsecutiveNegativeDays(nextLogs)
      const screenedToday = screeningResults.some((s) => bangkokDateKey(s.createdAt) === today)
      if (streak >= NEGATIVE_STREAK_TRIGGER && !screenedToday) {
        setPendingScreening({ triggerType: 'EMERGENCY', reason: buildTriggerReason('EMERGENCY', streak) })
      }
    },
    [moodPotionLogs, screeningResults, userData.id],
  )

  /* ── แบบคัดกรอง ── */

  const requestScreening = useCallback((triggerType: ScreeningTriggerType = 'ROUTINE') => {
    setPendingScreening({ triggerType, reason: buildTriggerReason(triggerType, consecutiveNegativeDays) })
  }, [consecutiveNegativeDays])

  const dismissScreening = useCallback(() => setPendingScreening(null), [])

  const submitScreening = useCallback<MentalContextValue['submitScreening']>((answers, triggerType) => {
    const totalScore = computeTotalScore(answers)
    const riskLevel: RiskLevel = computeRiskLevel(totalScore)
    const record: ScreeningResultRecord = {
      id: `screen-${Date.now()}`,
      userId: userData.id,
      triggerType,
      answers,
      totalScore,
      riskLevel,
      createdAt: new Date().toISOString(),
      nextDueAt: computeNextDueAt(),
    }
    setScreeningResults((prev) => [...prev, record])
    // users.currentRiskLevel มีอยู่แล้วใน schema — เขียนกลับเข้า cache ของ UserContext
    // ค่านี้คือหัวใจของระบบตอบสนอง: QuestSection ใช้ล็อกเควสพลังงานสูง,
    // MindfulAnchorPage ใช้ถามยืนยันก่อนออกกลางคัน, แดชบอร์ดใช้เลือกแผนดูแล
    mergeUserPatch({ currentRiskLevel: riskLevel })
    setPendingScreening(null)
    // โหมด live: บันทึกผลที่ backend (คำนวณคะแนน/ระดับความเสี่ยงซ้ำฝั่งเซิร์ฟเวอร์ สูตรเดียวกัน
    // 0-4 LOW / 5-9 MODERATE / 10-15 HIGH) แล้วใช้ค่าจากเซิร์ฟเวอร์เป็นตัวจริง — UI ได้ผลทันที
    // จากการคำนวณในเครื่องด้านบน ไม่ต้องรอเน็ต
    mentalApi.submitScreening(answers, triggerType)
      .then(async (saved) => {
        if (!saved) return
        setScreeningResults((prev) => prev.map((r) => (r.id === record.id ? saved : r)))
        applyUserPatch(await getMe())
      })
      .catch(() => { /* บันทึกไม่สำเร็จ — ผลในเครื่องยังใช้งานได้ */ })
    return record
  }, [userData, applyUserPatch, mergeUserPatch])

  /* ── activity log / เช็คอินการเรียน / โควตาโฟกัส / เวลาตัดจอ ── */

  const logActivity = useCallback<MentalContextValue['logActivity']>(({ activityType, durationSeconds, meta }) => {
    setActivityLogs((logs) => [
      ...logs,
      {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: userData.id,
        activityType,
        durationSeconds,
        meta: meta ?? {},
        completedAt: new Date().toISOString(),
      },
    ])
  }, [userData.id])

  /** [เพิ่มตามที่ระบุ — กลไกใหม่แทน 'know-mirror-of-truth'] เรียกจาก QuestFeedbackPrompt.tsx
   *  หลังผู้ใช้กดปฏิกิริยา (👍/😐/👎) ให้เควสที่เพิ่งทำสำเร็จ */
  const submitQuestFeedback = useCallback<MentalContextValue['submitQuestFeedback']>((questCode, completedAt, reaction) => {
    setFeedbackState((prev) => ({
      ...prev,
      logs: [...prev.logs, { id: `fb-${Date.now()}`, questCode, reaction, completedAt, submittedAt: new Date().toISOString() }],
    }))
  }, [])

  const saveLearningCheckin = useCallback<MentalContextValue['saveLearningCheckin']>((record) => {
    const today = bangkokDateKey()
    setLearningCheckins((prev) => [
      ...prev.filter((c) => c.checkinDate !== today),
      { ...record, id: `checkin-${today}`, userId: userData.id, checkinDate: today, createdAt: new Date().toISOString() },
    ])
    // คำถามโบนัส "พรุ่งนี้อยากปรับอะไร" → แปะเป็น Post-it บนกระดานจริง ตามเอกสารเควส
    const note = record.bonusNote?.trim()
    if (note) {
      // [แก้ audit readiness] เดิมโพสอิทนี้อยู่แค่ใน state ของหน้าเว็บ (id "postit-…") ไม่ถูกบันทึกลง backend
      // → รีเฟรชแล้วหาย/เปิดเครื่องอื่นไม่เห็น ตอนนี้แสดงทันทีแบบ optimistic แล้วบันทึกลง backend เหมือนโพสอิทจากเช็คอินอารมณ์
      // (ถ้าบันทึกไม่สำเร็จ คงสำเนาในเครื่องไว้ — เหมือนพฤติกรรมเดิม)
      const n = postIts.length
      const positionX = 50 + (((n * 7) % 13) - 6)
      const positionY = 42 + (((n * 5) % 11) - 5)
      const localId = `postit-${today}`
      setPostIts((prev) => [
        ...prev.filter((p) => p.id !== localId),
        {
          id: localId,
          content: note,
          color: TEXT_1,
          // [แก้ตามที่ระบุ] โพสอิทใหม่ขึ้นกลางจอ (กลางต้นไม้) เหลื่อมกันเล็กน้อย — ลากย้ายเองได้
          positionX,
          positionY,
          isPinned: false,
          userId: userData.id,
          createdAt: new Date().toISOString(),
        },
      ])
      postItApi.createPostIt({ content: note, color: TEXT_1, positionX, positionY })
        .then((created) => setPostIts((prev) => prev.map((p) => (p.id === localId ? created : p))))
        .catch((e) => {
          // [launch-run-11 L0a] คลังเต็ม → เอาสำเนาในเครื่องออก (บันทึกไม่ได้จริง) แล้วบอกผู้ใช้ · ล้มแบบอื่น = คงสำเนาไว้เหมือนเดิม
          if (postItApi.isPostItLimitError(e)) {
            setPostIts((prev) => prev.filter((p) => p.id !== localId))
            setPostItLimitNotice(true)
          }
        })
    }
  }, [userData.id, postIts.length])

  const addFocusMinutes = useCallback((minutes: number) => {
    const today = bangkokDateKey()
    setFocusState((prev) => (prev.date === today
      ? { date: today, minutes: prev.minutes + minutes }
      : { date: today, minutes }))
  }, [])

  const setScreenCurfew = useCallback((curfew: ScreenCurfew) => setScreenCurfewState(curfew), [])

  /** [launch-run-10 R1] เดิม "เก็บเข้าประวัติ" = DELETE บนเซิร์ฟเวอร์ + สำเนาใน localStorage (เปลี่ยนเครื่อง = หาย)
   *  ตอนนี้แค่ตั้ง storedAt (PATCH { stored: true }) ไม่ลบอะไร · ล้มเหลว = คืนสภาพบนต้นไม้ */
  const setStoredLocal = useCallback((id: string, storedAt: string | null) =>
    setPostIts((prev) => prev.map((p) => (p.id === id ? { ...p, storedAt } : p))), [])

  const storePostIt = useCallback(async (id: string) => {
    const target = allPostIts.find((p) => p.id === id)
    if (!target) return false
    setStoredLocal(id, new Date().toISOString())
    // โพสอิทจากเช็คอินรายวันที่บันทึกขึ้นเซิร์ฟเวอร์ไม่สำเร็จ (id ขึ้นต้น postit-) — เก็บแค่ในเครื่อง
    if (id.startsWith('postit-')) return true
    try {
      const saved = await postItApi.setPostItStored(id, true)
      setPostIts((prev) => prev.map((p) => (p.id === id ? saved : p)))
      return true
    } catch {
      setStoredLocal(id, target.storedAt ?? null)
      return false
    }
  }, [allPostIts, setStoredLocal])

  const repinPostIt = useCallback(async (id: string) => {
    const legacy = legacyStoredPostIts.find((p) => p.id === id)
    if (legacy && !allPostIts.some((p) => p.id === id)) {
      // ของเก่า (ถูกลบจากเซิร์ฟเวอร์ไปแล้วตอนเก็บ) — สร้างใหม่ด้วยข้อความ/สีเดิม กลางต้นไม้
      try {
        const created = await postItApi.createPostIt({ content: legacy.content, color: legacy.color, positionX: 50, positionY: 42 })
        setPostIts((prev) => [...prev, created])
        removeFromPostItArchive(userData.id, id)
        setLegacyVersion((v) => v + 1)
        return true
      } catch (e) { return postItApi.isPostItLimitError(e) ? 'limit' as const : false }
    }
    const target = allPostIts.find((p) => p.id === id)
    if (!target) return false
    setStoredLocal(id, null)
    if (id.startsWith('postit-')) return true
    try {
      const saved = await postItApi.setPostItStored(id, false)
      setPostIts((prev) => prev.map((p) => (p.id === id ? saved : p)))
      return true
    } catch {
      setStoredLocal(id, target.storedAt ?? null)
      return false
    }
  }, [allPostIts, legacyStoredPostIts, userData.id, setStoredLocal])

  const deletePostItForever = useCallback(async (id: string) => {
    if (!allPostIts.some((p) => p.id === id)) {
      if (!legacyStoredPostIts.some((p) => p.id === id)) return false
      removeFromPostItArchive(userData.id, id)
      setLegacyVersion((v) => v + 1)
      return true
    }
    if (!id.startsWith('postit-')) {
      // รอเซิร์ฟเวอร์ลบจริงก่อนค่อยเอาออกจากจอ — ลบไม่สำเร็จ = ยังอยู่ในคลังครบ
      try { await postItApi.deletePostIt(id) } catch { return false }
    }
    setPostIts((prev) => prev.filter((p) => p.id !== id))
    return true
  }, [allPostIts, legacyStoredPostIts, userData.id])

  const movePostIt = useCallback((id: string, positionX: number, positionY: number) => {
    setPostIts((prev) => prev.map((p) => (p.id === id ? { ...p, positionX, positionY } : p)))
    // โพสอิทจากเช็คอินรายวัน (id ขึ้นต้น postit-) ยังไม่ได้ส่งขึ้นเซิร์ฟเวอร์ — ย้ายแค่ในเครื่อง
    if (id.startsWith('postit-')) return
    postItApi.updatePostItPosition(id, positionX, positionY).catch(() => { /* ตำแหน่งในเครื่องยังอยู่ */ })
  }, [])

  const handleMoodSubmit = useCallback(async (mood: 'good' | 'neutral' | 'bad', subMood: MoodTypeValue, text: string) => {
    // เช็คอินอารมณ์ 3 ปุ่มแบบเดิมยังใช้ได้อยู่ แต่แปลงเป็นสีน้ำยาแล้วส่งเข้าท่อเดียวกับ
    // เควสปรุงน้ำยา เพื่อให้ตัวนับ "เศร้าติดกัน 3 วัน" นับได้ครบทุกช่องทาง
    // ไม่ว่าผู้ใช้จะบันทึกจากตรงไหนก็ตาม
    submitMoodPotion({ colorCode: legacyMoodToColor(mood), moodScore: 3, note: text || null })
    // [แก้ตามที่ระบุ — ขยาย MoodType ให้ครบ 8 อารมณ์] เดิม recordMoodEntry (ProgressContext)
    // คำนวณย้อนกลับจากสีน้ำยาเป็น 3 ค่า good/neutral/bad เท่านั้น ทำให้ mood_entries.mood
    // เป็นได้แค่ HAPPY/CALM/SAD เสมอ ไม่ว่าผู้ใช้จะเลือกอารมณ์ย่อยอะไรจริงๆ — ตอนนี้ส่ง subMood
    // ที่ผู้ใช้เลือกจริงจาก bottom sheet ต่อเข้าไปตรงๆ แทน
    //
    // [แก้บั๊กรอบนี้ — เจอเควสประตูอารมณ์ (MoodGateScreen) ซ้ำบนจอเล็ก ทั้งที่เพิ่งเช็คอินสำเร็จ]
    // เดิม recordMoodEntry(...) ยิง mutate() แบบ fire-and-forget แล้ว closeModal ทันทีในบรรทัด
    // ถัดมาโดยไม่รอผล — ปิด modal เร็วกว่าที่ moodEntries cache จะอัปเดตจริงเสมอ (มี
    // mockDelay() ~220ms ใน mood.api.ts คั่นอยู่) ทำให้เรนเดอร์แรกหลังปิด modal
    // todaysMoodEntry (QuestSection.tsx) ยังเป็น null อยู่ → GameplayFrame.tsx โชว์
    // MoodGateScreen ซ้ำ แล้วค่อยเด้งเป็นเนื้อหาจริงเองทีหลังเมื่อ cache อัปเดตเสร็จ — ช่วงเวลา
    // นี้ปกติสั้นจนแทบไม่เห็นบนเดสก์ท็อป แต่ยืดยาวได้มาก (พิสูจน์แล้วว่ายืดได้หลายเท่า) เมื่อ
    // เบราว์เซอร์ throttle setTimeout ของแท็บ (เช่นตอนแท็บถูกมองว่า background) ซึ่งมือถือเจอ
    // สถานการณ์แบบนี้ได้ง่ายกว่าเดสก์ท็อปมาก — ตอนนี้ await ให้บันทึกเสร็จจริงก่อนค่อยปิด modal
    // เท่ากับตัด race condition นี้ทิ้งขาด ไม่ว่า delay จะสั้นหรือถูก throttle ยาวแค่ไหนก็ตาม
    await recordMoodEntry(mood, subMood, text)
    // [แก้ตามที่ระบุ] บันทึกความรู้สึกที่เขียน → โพสอิทติดบนต้นไม้ (วางกระจายบนพุ่มตามลำดับ
    // ไม่ทับกัน: x 22-78%, y 14-50% ของกล่องต้นไม้) — ต้นไม้แสดงผลที่ TreeOfLife.tsx
    const note = text.trim()
    if (note) {
      const n = postIts.length
      postItApi.createPostIt({
        content: note,
        color: '#FFF59D',
        // [แก้ตามที่ระบุ] ขึ้นกลางจอ (กลางต้นไม้) เหลื่อมกันเล็กน้อยไม่ทับสนิท — ลากไปวางที่ไหนก็ได้
        positionX: 50 + (((n * 7) % 13) - 6),
        positionY: 42 + (((n * 5) % 11) - 5),
      })
        .then((created) => setPostIts((prev) => [...prev, created]))
        .catch((e) => {
          // บันทึกไม่สำเร็จ — เช็คอินยังสำเร็จตามปกติ · [launch-run-11 L0a] คลังเต็ม = บอกผู้ใช้
          if (postItApi.isPostItLimitError(e)) setPostItLimitNotice(true)
        })
    }
    // โหมด live: เช็คอินอารมณ์ = "รดน้ำต้นไม้ประจำวัน" → POST /tree/water (ได้ EXP + นับ streak
    // วันละครั้งตามเวลาไทย ซ้ำในวันเดียวกัน backend ปฏิเสธเอง) โหมด mock คืน null ไม่มีผล
    mentalApi.waterTree(userData.id)
      // รวมกับข้อมูลล่าสุดในแคช ไม่ใช่ userData ตอนกด (กันค่า coins/stack ย้อนกลับชั่วคราว — audit #16)
      .then((res) => { if (res) mergeUserPatch(res.user) })
      .catch(() => { /* รดน้ำไม่สำเร็จ ไม่กระทบการเช็คอิน */ })
    closeModal('moodCheckin')
  }, [submitMoodPotion, recordMoodEntry, closeModal, mergeUserPatch, postIts.length, userData.id])

  /* ── ตัวจุดชนวนตามรอบ: ถึงกำหนดตรวจประจำเดือนแล้วให้เด้งตอนเปิดแอป ──
     [หมายเหตุ react-hooks/set-state-in-effect] ที่นี่ "sync" กับนาฬิกาจริงของเครื่อง
     (เทียบ due date จากเซิร์ฟเวอร์กับ Date.now() ที่อ่านตอน effect รัน ไม่ใช่ตอน render)
     ไม่ใช่การ derive state จาก prop ที่เปลี่ยน — จึงไม่มีทางย้ายไปคำนวณตอน render ได้ตรงๆ
     โดยไม่ผิดกฎ react-hooks/purity (Date.now() ห้ามเรียกตอน render) ปล่อยไว้ใน effect ตามเดิม */
  useEffect(() => {
    if (!isLoggedIn || pendingScreening || !nextScreeningDueAt) return
    if (new Date(nextScreeningDueAt).getTime() > Date.now()) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingScreening({ triggerType: 'ROUTINE', reason: buildTriggerReason('ROUTINE', 0) })
  }, [isLoggedIn, nextScreeningDueAt, pendingScreening])

  const value = useMemo<MentalContextValue>(() => ({
    moodPotionLogs, consecutiveNegativeDays, screeningResults, nextScreeningDueAt,
    pendingScreening, activityLogs, learningCheckins, focusMinutesToday, screenCurfew,
    gratitudeStreak, gratitudeAuraUnlocked, postIts, questFeedbackLogs, earnedBadges,
    submitMoodPotion, requestScreening, submitScreening, dismissScreening,
    logActivity, saveLearningCheckin, addFocusMinutes, setScreenCurfew, handleMoodSubmit,
    submitQuestFeedback, movePostIt, storedPostIts, legacyStoredPostIts, storePostIt, repinPostIt, deletePostItForever,
    postItTotal, postItLimitNotice, dismissPostItLimitNotice,
  }), [
    moodPotionLogs, consecutiveNegativeDays, screeningResults, nextScreeningDueAt,
    pendingScreening, activityLogs, learningCheckins, focusMinutesToday, screenCurfew,
    gratitudeStreak, gratitudeAuraUnlocked, postIts, questFeedbackLogs, earnedBadges,
    submitMoodPotion, requestScreening, submitScreening, dismissScreening,
    logActivity, saveLearningCheckin, addFocusMinutes, setScreenCurfew, handleMoodSubmit,
    submitQuestFeedback, movePostIt, storedPostIts, legacyStoredPostIts, storePostIt, repinPostIt, deletePostItForever,
    postItTotal, postItLimitNotice, dismissPostItLimitNotice,
  ])

  return <MentalCtx.Provider value={value}>{children}</MentalCtx.Provider>
}

// [หมายเหตุ react-refresh/only-export-components] ไฟล์ Context ต้อง export hook คู่กับ
// Provider component เสมอ — แพทเทิร์นมาตรฐานของ React Context กระทบแค่ Fast Refresh ตอน dev
// eslint-disable-next-line react-refresh/only-export-components
export function useMental(): MentalContextValue {
  const ctx = useContext(MentalCtx)
  if (!ctx) throw new Error('useMental ต้องถูกเรียกใช้ภายใน <MentalProvider> เท่านั้น')
  return ctx
}