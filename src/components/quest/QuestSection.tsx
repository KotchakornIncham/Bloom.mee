import { useEffect, useState } from 'react'
import { isSameBangkokDay } from '../../utils/progression'
import { useLanguage } from '../../context/LanguageContext'
import GameplayFrame from './GameplayFrame'
import type { QuestLogEntry, UserData, TreeStats, PlacedItem, DecorationPositionMap, MoodEntryData, QuestCategory } from '../../types'
import { DEFAULT_USER_DATA, DEFAULT_TREE_STATS } from '../../types'
import type { QuestPlayPayload } from '../../types.mental'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { QUEST_TABS, QUEST_CATALOG_BY_TAB, SPECIAL_QUEST_CODES, findQuestByCode, type QuestTabId, type QuestDef } from '../../config/questCatalog'
import { Z_INDEX } from '../../config/zIndex'
import { QUEST_ICONS, QUEST_TAB_ICONS } from '../../config/iconAssets'
import { useAppContext, DAILY_FOCUS_QUOTA_MINUTES } from '../../context/AppContext'
import { warmStepQuest } from './games/physical/stepQuestWarmup'
import QuestRewardCelebration, { type QuestCelebrationData } from './QuestRewardCelebration'
import { playSfx, stopSfx } from '../../utils/audioPlayer'
import GameAlert from '../ui/GameAlert'
import { isQuestDoneNow } from '../../utils/questCompletion'
import { BADGE_ICONS } from '../../config/iconAssets'
import '../leaderboard/leaderboardRow.css'
import { useCatalogName } from '../../i18n/catalogNames'

interface QuestSectionProps {
  questLogs?: QuestLogEntry[]
  userData?: UserData
  treeStats?: TreeStats
  placedItems?: PlacedItem[]
  decorationPositions?: DecorationPositionMap
  onDecorationMove?: (itemId: string, xPct: number, yPct: number, scale?: number) => void
  treeGrowthPulse?: { category: QuestCategory; key: number; questCode?: string } | null
  moodEntries?: MoodEntryData[]
  onRequestMoodCheckin?: () => void
  onFailIncinerator?: () => void
  /** [เปลี่ยนลายเซ็น] ส่ง payload ของการเล่นรอบนั้นขึ้นไปด้วย → quest_logs.payload */
  onToggle?: (questId: string, payload?: QuestPlayPayload) => void
  onClose?: () => void
  initialTab?: QuestTabId
  /** [แก้ตามที่ระบุ] เปิดหน้าเล่นของเควสนี้ทันที (กดจากแจ้งเตือน) — key เปลี่ยนทุกครั้งที่กด ให้เปิดซ้ำได้ */
  initialQuest?: { code: string; key: number } | null
}



function getTodaysMoodEntry(entries: MoodEntryData[]): MoodEntryData | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    if (isSameBangkokDay(entries[i].createdAt)) return entries[i]
  }
  return null
}

/** true ถ้าเวลาปัจจุบันอยู่ในช่วง "ตัดจอก่อนนอน" ที่ผู้ใช้ตั้งไว้เอง (เควสฟื้นฟูหน้าดิน) */
function isInCurfew(curfew: { bedtime: string; curfewHours: number } | null): boolean {
  if (!curfew) return false
  const [h, m] = curfew.bedtime.split(':').map(Number)
  if (Number.isNaN(h)) return false
  const now = new Date()
  const bed = new Date(now)
  bed.setHours(h, m || 0, 0, 0)
  const start = new Date(bed.getTime() - curfew.curfewHours * 3600_000)
  // ช่วงตัดจอข้ามเที่ยงคืนได้ (เช่น เริ่ม 22:00 นอน 23:00) จึงเทียบเป็นช่วงเวลาเดียวกันของวันนี้
  if (start <= bed) return now >= start && now <= bed
  return now >= start || now <= bed
}

/**
 * QuestSection — "3-Pane Layout" (Navbar / Sidebar / GameplayFrame)
 *
 * [เพิ่มรอบนี้ — ระบบตอบสนองต่อผลคัดกรอง ตามเอกสาร "Moderate Risk Action"]
 *   1) ผลประเมินเป็น MODERATE/HIGH → ล็อกเควสที่ใช้พลังงานสูง (energyLevel: 'HIGH')
 *      แล้วดันเควสสายผ่อนคลาย (isCalming) ขึ้นมาเป็นตัวเลือกหลักแทน
 *   2) ทำโฟกัสครบโควตา 5 ชม./วัน (เควส Guardian of Rest) → ล็อกเควสเรียนหนักที่เหลือ
 *   3) อยู่ในช่วงเวลาตัดจอก่อนนอนที่ตั้งไว้เอง → ล็อกเควสเรียนหนักเช่นกัน
 *   ทุกกรณีมีแถบอธิบายเหตุผลอยู่หัว sidebar เสมอ ไม่ปล่อยให้ผู้ใช้งงว่าทำไมกดไม่ได้
 */
/** เควสที่ทำสำเร็จแล้วยังกดเข้าไปใช้งานต่อได้ (ไม่ได้รางวัลซ้ำ) */
// [แก้ตามที่ระบุ] คำขอบคุณ/ไดอะรี่ของฉัน ทำสำเร็จแล้วกดอีก → เปิดการ์ด "ทำแล้ววันนี้" ของเควส (เขียนเพิ่ม/
// ดูประวัติ/ปิด) แทนป็อปอัพเตือน — เขียนเพิ่มเก็บลงประวัติได้ทุกเมื่อ แต่ไม่ได้รางวัลซ้ำ
// ป่าแห่งสิบปี/ผู้พิทักษ์การพักผ่อน: รับรางวัลวันนี้แล้วยังเปิดดูปฏิทิน/เวลาพักได้ (ในหน้าซ่อนปุ่มรับซ้ำ)
const REOPENABLE_WHEN_DONE = ['phys-balanced-nutrients', 'ment-gratitude-shield', 'ment-reframer-journal', 'know-ten-year-forest', 'know-guardian-of-rest']

export default function QuestSection({
  questLogs = [], userData = DEFAULT_USER_DATA, treeStats = DEFAULT_TREE_STATS,
  placedItems = [], decorationPositions = {}, onDecorationMove = () => {}, treeGrowthPulse = null,
  moodEntries = [], onRequestMoodCheckin = () => {}, onFailIncinerator = () => {},
  onToggle = () => {}, onClose = () => {}, initialTab = 'knowledge', initialQuest = null,
}: QuestSectionProps) {
  useLockBodyScroll()

  const { focusMinutesToday, screenCurfew, settings } = useAppContext()
  const sfxOpts = { volume: settings.sfxVolume, enabled: settings.soundEnabled }

  const [activeTab, setActiveTab] = useState<QuestTabId>(initialTab)
  const { t, tv } = useLanguage()
  const cn = useCatalogName()
  const [playingQuest, setPlayingQuest] = useState<QuestDef | null>(null)
  /** ป็อบอัพแจ้งเหตุผลที่กดเควสไม่ได้ (ล็อก/ทำแล้ววันนี้) */
  const [questNotice, setQuestNotice] = useState<{ icon: string; message: string; title?: string; iconImg?: string } | null>(null)
  const [specialQuest, setSpecialQuest] = useState<QuestDef | null>(null)

  /** [ตัดรอบนี้ — เอาวิดีโอ "เดินเปลี่ยนฉาก" เต็มจอออก] เดิมมี isTransitioning/transitionQuestCode/
   *  transitionAnimDone ไว้ควบคุมช่วงเวลาที่ซ่อนนกฮูกระหว่างเล่นวิดีโอคั่น (TransitionOverlay.tsx)
   *  — ตอนนี้ตัดกลไกวิดีโอทั้งชุดทิ้งแล้ว (ดู LearningQuestMap.tsx สำหรับแอนิเมชัน "เดิน" ตัวใหม่ที่
   *  ทำงานบนแผนที่เดิมเลย ไม่ต้องมีโอเวอร์เลย์แยก) จึงไม่ต้องมี state ซ่อน/รอ sync พวกนี้อีกต่อไป —
   *  นกฮูกแสดงตำแหน่งจริงจาก questLogs เสมอโดยไม่มี state คั่นกลาง แก้บั๊ก "ไม่ sync" ที่ต้นตอที่สุด
   *  เท่าที่จะเป็นไปได้ (ไม่มีอะไรให้ไม่ sync เพราะไม่มี state ที่ต้องรอคอยกันแล้ว) */

  /** [เพิ่มรอบนี้ — ป้ายฉลองรางวัลกลาง] ครอบคลุมทุกเส้นทางทำเควสสำเร็จในแอป — ทั้ง
   *  handleCompletePlaying (เกมทุกตัวที่ผ่าน GameShell/registry) และ handleCompleteSpecial
   *  (5 หน้าเควสสุขภาพจิตแบบเต็มกรอบ) เรียกจุดเดียวนี้ทั้งคู่ ดู QuestRewardCelebration.tsx */
  const [celebration, setCelebration] = useState<QuestCelebrationData | null>(null)
  /* [แก้ตามที่ระบุ] เลิกแสดงป้ายขาวเล็ก "รู้สึกยังไงกับเควสนี้?" หลังเล่นเควส — ความรู้สึกหลังเล่น
     บันทึกผ่านเควสเสริม "กระจกแห่งความจริง" แทน (MirrorOfTruthGame.tsx) */
  const triggerCelebration = (questCode: string, skipped: boolean) => {
    const questDef = findQuestByCode(questCode)
    if (!questDef) return
    // [เลือก TREE_GROW ไม่ใช่ REWARD_CLAIM] หลายเส้นทางเล่น REWARD_CLAIM ไปแล้วตอน "กดรับรางวัล"
    // ของตัวเอง (GameShell.claim / MindfulAnchorPage.handleClaim / IncineratorPage.handleClaimReward)
    // ถ้าป้ายนี้เล่นซ้ำเสียงเดียวกันจะกลายเป็นเสียงซ้อนกันสองรอบ — ใช้เสียง "ต้นไม้โต" แทน
    // ซึ่งตรงธีม "ได้รางวัล" แต่ชนกับเสียงเดิมของเส้นทางอื่นน้อยกว่ามาก
    // [แก้ตามที่ระบุ] เอาเสียง "ต้นไม้โต" ออก — ใช้เสียงประกายเวทมนตร์แทน (ออร่าที่ต้นไม้เล่นเสียงของตัวเองอีกครั้ง)
    playSfx('WING', sfxOpts)
    setCelebration({ quest: questDef, skipped, key: Date.now() })
  }

  /*──────────────────────────────────────────────────────────────────────────*\
    [ใหม่] เปลี่ยนแท็บ = เริ่มหน้าใหม่จริงๆ
    ────────────────────────────────────────────────────────────────────────
    ต้นตอของอาการ "หน้าเก่าซ้อนทับหน้าใหม่": เดิม onChangeTab เป็น setActiveTab
    ตรงๆ ทำให้เปลี่ยนแค่ตัวแปรเดียว ส่วน popup ที่เปิดค้างอยู่ (หน้ายืนยัน /
    หน้าเล่นเควส / หน้าเควสสุขภาพจิตแบบเต็มกรอบ) ยังถือ state เดิมไว้ครบ
    จึงยังคงลอยทับ default view ของหมวดใหม่

    ตัวนี้เคลียร์ทุกอย่างที่เป็น "หน้าจอชั่วคราว" ก่อนสลับแท็บ:
    หน้ายืนยัน / หน้าเล่น / หน้าเควสพิเศษ / อนิเมชันเปลี่ยนฉากของหมวดความรู้
    (GameplayFrame ยังมีด่านกรองซ้ำอีกชั้นเผื่อกรณีที่โค้ดอื่นเปิด popup ผิดจังหวะ)

    [แก้รอบนี้] NavbarQuest (แท็บสลับหมวดภายใน) ถูกลบออกแล้ว — การสลับหมวดตอนนี้ทำผ่าน
    เมนูลอย "เควส" ใน ActionMenuBar เท่านั้น ซึ่งส่ง initialTab ใหม่เข้ามาทาง prop
    ตัว effect ด้านล่างจึงทำหน้าที่ sync ให้ (เผื่อ QuestSection ยังเปิดค้างอยู่ ไม่ถูก
    unmount ระหว่างสลับหมวด)
  \*──────────────────────────────────────────────────────────────────────────*/
  const handleChangeTab = (nextTab: QuestTabId) => {
    if (nextTab === activeTab) return
    setPlayingQuest(null)
    setSpecialQuest(null)
    setActiveTab(nextTab)
  }

  // [แก้] sync activeTab จาก initialTab prop "ระหว่าง render" แทนการ setState ใน effect
  // (react-hooks/set-state-in-effect) — ยิงเฉพาะตอน initialTab prop เปลี่ยนค่าจริงๆ เท่านั้น
  // (ไม่ใช่ทุกครั้งที่ initialTab ดันไม่ตรงกับ activeTab เช่นตอนผู้ใช้สลับแท็บเองผ่าน
  // handleOpenQuestByCode) จึงต้องมี prevInitialTab ไว้จับจังหวะ "prop เปลี่ยน" โดยเฉพาะ
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab)
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab)
    handleChangeTab(initialTab)
  }

  const anyGameplayOpen = !!playingQuest || !!specialQuest
  // [แก้ตามที่ระบุ — 1.4] ปิดหน้าเล่นเควส (กลับแผนที่เควส) → ตัดเสียงพิมพ์ที่ยังเล่นค้างทันที
  // (เควสเป็นเลเยอร์ในหน้าเดียวกัน ไม่ได้เปลี่ยน route — RouteEffects จึงไม่ทำงานตรงนี้)
  // ตัดเฉพาะ KEYPRESS — เสียงฉลองรับรางวัลที่เล่นตอนปิดหน้าเกมต้องดังต่อ
  useEffect(() => {
    if (!anyGameplayOpen) stopSfx('KEYPRESS')
  }, [anyGameplayOpen])
  useEscapeKey(onClose, !anyGameplayOpen)

  const tab = QUEST_TABS.find((t) => t.id === activeTab) ?? QUEST_TABS[0]
  // [แก้ตามที่ระบุ — เควสก้าวเปิดทันที] เปิดรายการเควสสุขภาพกาย → เตรียมภาพแผนที่ของเควสก้าวไว้ก่อนแตะ
  useEffect(() => {
    if (activeTab === 'physical') warmStepQuest(userData.id)
  }, [activeTab, userData.id])
  const catalog = QUEST_CATALOG_BY_TAB[activeTab]

  /** เควสรายวันนับเฉพาะวันนี้ · หมวดการเรียนรู้ทำครบทุกด่าน = เริ่มรอบใหม่จากด่านแรก (utils/questCompletion.ts) */
  const isCompleted = (questCode: string): boolean => isQuestDoneNow(questLogs, questCode)

  /** [เพิ่มรอบนี้ — เควสเล่นซ้ำได้ต่อวัน] นับจำนวนครั้งที่ทำสำเร็จ "วันนี้" จริงๆ (อิง completedAt)
   *  ใช้กับเควสที่มี maxPerDay เช่น phys-pure-water — เควสอื่นไม่มี maxPerDay จึงไม่ถูกเรียกใช้ */
  const getTodayCompletionCount = (questCode: string): number => {
    return questLogs.filter((l) =>
      l.quest?.code === questCode && l.status === 'COMPLETED' && isSameBangkokDay(l.completedAt),
    ).length
  }

  const completedDailyCount = catalog.daily.filter((q) => isCompleted(q.code)).length

  // ── เงื่อนไขล็อกระดับ "ทั้งระบบ" ──
  const atRisk = userData.currentRiskLevel === 'MODERATE' || userData.currentRiskLevel === 'HIGH'
  const overFocusQuota = focusMinutesToday >= DAILY_FOCUS_QUOTA_MINUTES
  const inCurfew = isInCurfew(screenCurfew)

  /** [แก้ตามที่ระบุ — เอาตาม backend schema.prisma Quest.requiresQuestIds] เดิม hardcode
   *  "ด่านที่ 2 เป็นต้นไปในหมวดความรู้ต้องรอด่านก่อนหน้าใน array" (อิงตำแหน่ง index ของ
   *  KNOWLEDGE_DAILY ตรงๆ ไม่ใช่ข้อมูลต่อเควส) — ตอนนี้เปลี่ยนเป็นอ่านจาก q.requiresQuestIds
   *  ทั่วไปแทน (generic dependency ตาม schema จริง) เควสไหนไม่ได้ใส่ requiresQuestIds ไว้
   *  = ไม่มีเงื่อนไขนี้เลย ไม่ต้องพึ่งตำแหน่งใน array อีกต่อไป — ยังคงพฤติกรรมเดิมทุกจุดเพราะ
   *  KNOWLEDGE_DAILY 4 ตัวหลังใส่ requiresQuestIds ไล่ตามลำดับเดิมไว้ครบแล้ว (ดู questCatalog.ts) */
  const isRequiredQuestsIncomplete = (q: QuestDef): boolean => {
    if (!q.requiresQuestIds || q.requiresQuestIds.length === 0) return false
    return q.requiresQuestIds.some((code) => !isCompleted(code) && !isDailyLimitReached(code))
  }
  /** [Focus Mode] โหมดจดจ่อครบ 3 รอบของวันแล้ว (maxPerDay) — เส้นทางการเรียนรู้รอบถัดไปของวันเดียวกัน
   *  เล่นโหมดจดจ่อซ้ำไม่ได้ จึงถือว่าผ่านด่านนี้แล้ว ไม่ล็อกด่านที่ตามหลัง */
  const isDailyLimitReached = (code: string): boolean => {
    const def = findQuestByCode(code)
    return !!def?.maxPerDay && getTodayCompletionCount(code) >= def.maxPerDay
  }

  /** เหตุผลที่เควสนี้ยังกดไม่ได้ (null = กดได้) — ใช้ทั้งล็อกจริงและอธิบายให้ผู้ใช้ฟัง */
  const getLockReason = (q: QuestDef): string | null => {
    // ก้าวเพื่อสุขภาพ: ทำครบวันนี้แล้วยังเปิดดูแผนที่ที่เดินสำเร็จได้ (ในเกมไม่ให้เริ่มทริปใหม่ซ้ำ)
    if (q.maxPerDay && getTodayCompletionCount(q.code) >= q.maxPerDay && q.code !== 'phys-vitality-steps') {
      return tv('quest.lock.dailyLimit', { n: q.maxPerDay })
    }
    if (q.isLocked && completedDailyCount < (q.unlockAfterQuestCount ?? 1)) {
      return tv('quest.lock.needDaily', { n: q.unlockAfterQuestCount ?? 1 })
    }
    if (q.unlockStreakDays && userData.streak < q.unlockStreakDays) {
      return tv('quest.lock.streak', { n: q.unlockStreakDays, current: userData.streak })
    }
    if (!q.isLocked && isRequiredQuestsIncomplete(q)) {
      // [แก้ตามที่ระบุ] เควสเสริมบอกชื่อเควสที่ต้องทำก่อน (ด่านหลักใช้ข้อความเดิม)
      const isSide = catalog.side.some((s) => s.code === q.code)
      if (isSide) {
        const names = (q.requiresQuestIds ?? []).map((code) => `"${cn(findQuestByCode(code)?.titleTh) || code}"`).join(t('quest.lock.and'))
        return tv('quest.lock.requires', { names })
      }
      return t('quest.lock.previousStage')
    }
    if (q.energyLevel === 'HIGH') {
      if (atRisk) return t('quest.lock.atRisk')
      if (overFocusQuota) return t('quest.lock.focusQuota')
      if (inCurfew) return t('quest.lock.curfew')
    }
    return null
  }

  const isQuestLocked = (q: QuestDef) => getLockReason(q) !== null

  /* [แก้ตามที่ระบุ] ลบป้ายเหลืองลอย (โหมดถนอมใจ / ครบโควตาโฟกัส / ตัดจอ / รู้สึกแย่ติดกัน) ที่ทับหน้าหลักเควส
     เหตุผลที่เควสถูกพักยังแจ้งตอนกดเควสที่ล็อกอยู่ (getLockReason) */

  const openQuest = (quest: QuestDef) => {
    if (SPECIAL_QUEST_CODES.includes(quest.code)) setSpecialQuest(quest)
    else setPlayingQuest(quest)
  }

  /** [แก้ตามที่ระบุ] กดเควสไหนเข้าเควสนั้นทันที — ไม่มีป็อบอัพ "เริ่มทำภารกิจ" คั่นอีกแล้ว
   *  เควสที่เล่นไม่ได้ (ล็อก/ครบโควตา/ทำสำเร็จแล้ววันนี้) แจ้งเหตุผลเป็นป็อบอัพแทน (เดิมข้อความนี้
   *  อยู่ในป็อบอัพยืนยัน — ตอนนี้โชว์เฉพาะตอนที่ต้องบอกจริงๆ) */
  const handleSelectQuest = (q: QuestDef) => {
    // [แก้บั๊ก] เดิม `if (q.isPassive) return` — เควสเสริม passive 2 ตัว (ผู้พิทักษ์การพักผ่อน / ป่าแห่งสิบปี)
    // จึงกดแล้วไม่มีอะไรเกิดขึ้นเลย ตอนนี้เปิดหน้าข้อมูลของมันได้ (หน้านั้นปิดด้วย exit ไม่ให้รางวัลซ้ำ)
    const lockReason = getLockReason(q)
    // [แก้ตามที่ระบุ] ป็อปอัปเควสที่ยังล็อก ใช้รูปของเควสนั้นแทนแม่กุญแจ 🔒
    if (lockReason) { setQuestNotice({ icon: q.icon, iconImg: QUEST_ICONS[q.code], title: t('quest.notice.lockedTitle'), message: `${cn(q.titleTh)}
${lockReason}` }); return }
    // [แก้ตามที่ระบุ] เควสแคลอรี่ตาม BMI ถ่ายบันทึกมื้อได้เรื่อยๆ ทั้งวัน — ทำสำเร็จแล้วก็ยังเข้าได้
    // (ข้างในซ่อนปุ่มรับรางวัลซ้ำเอง ดู BalancedNutrientsQuest.tsx)
    if (!q.maxPerDay && isCompleted(q.code) && !REOPENABLE_WHEN_DONE.includes(q.code)) {
      setQuestNotice({ icon: '✅', iconImg: QUEST_ICONS[q.code], title: t('quest.notice.doneTitle'), message: `${cn(q.titleTh)}
${t('quest.notice.doneToday')}` })
      return
    }
    openQuest(q)
  }

  /** [ใหม่] เปิดเควสจาก code ตรงๆ — ใช้โดยแดชบอร์ด/หน้าประเมิน ที่อยากพาไปทำเควสทันที */
  const handleOpenQuestByCode = (questCode: string) => {
    const quest = findQuestByCode(questCode)
    if (!quest) return
    // ล้างหน้าจอชั่วคราวของหมวดเดิมก่อนเสมอ แล้วค่อยสลับแท็บ + เปิดเควสใหม่
    // (ลำดับสำคัญ: handleChangeTab จะ setSpecialQuest(null) จึงต้องเรียกก่อน openQuest)
    const targetTab: QuestTabId =
      quest.category === 'EMOTION' ? 'mental' : quest.category === 'HEALTH' ? 'physical' : 'knowledge'
    handleChangeTab(targetTab)
    openQuest(quest)
  }

  // [แก้ตามที่ระบุ] กดแจ้งเตือนเควส → เปิดหน้าเล่นเควสนั้นเลย (เช่นคำขอบคุณ → วิดีโอหน้าแรกของเควส)
  // ใช้แพทเทิร์น "ปรับ state ระหว่าง render เมื่อ prop เปลี่ยน" (ไม่ setState ใน effect)
  const [handledQuestKey, setHandledQuestKey] = useState<number | null>(null)
  if (initialQuest && initialQuest.key !== handledQuestKey) {
    setHandledQuestKey(initialQuest.key)
    handleOpenQuestByCode(initialQuest.code)
  }

  const handleCompletePlaying = (questCode: string, payload?: QuestPlayPayload) => {
    const questDef = findQuestByCode(questCode)
    // เช็คก่อนเรียก onToggle เสมอ — หลังเรียกแล้ว questLogs (async) อาจยังไม่อัปเดตทัน
    const alreadyDone = isCompleted(questCode)
    onToggle(questCode, payload)
    setPlayingQuest(null)
    if (!alreadyDone || questDef?.maxPerDay) triggerCelebration(questCode, payload?.skipped === true)
  }

  const handleClosePlaying = () => setPlayingQuest(null)
  const handleCompleteSpecial = (payload?: QuestPlayPayload) => {
    if (specialQuest) {
      const alreadyDone = isCompleted(specialQuest.code)
      onToggle(specialQuest.code, payload)
      if (!alreadyDone) triggerCelebration(specialQuest.code, payload?.skipped === true)
    }
    setSpecialQuest(null)
  }
  const handleCloseSpecial = () => setSpecialQuest(null)

  const todaysMoodEntry = getTodaysMoodEntry(moodEntries)

  return (
    <div className="quest-section-root" style={{ zIndex: Z_INDEX.fullScreenSection }}>
      {/* [แก้ตามที่ระบุ] เอาแถบเมนู/แท็บสลับหมวด (NavbarQuest) กับ sidebar รายการเควสออก —
          สลับหมวดทำผ่านเมนูลอย "เควส" ที่ ActionMenuBar ด้านล่างจอแทน (เหมือน V1) */}
      {/* [แก้] แยกป้ายชื่อโซน (กึ่งกลางจอ) กับปุ่มปิด (มุมขวาบน) ออกจากกันเป็นคนละ element
          เดิมรวมกันเป็นก้อนเดียวชิดขวา ย้ายแค่ป้ายไปกึ่งกลางจะลากปุ่มปิดตามไปด้วยโดยไม่ตั้งใจ */}
      <div className={`quest-section-title-pill lb-banner${specialQuest ? ` quest-section-title-pill--${specialQuest.code}` : ''}`}>
        {/* [อัปเดตรอบนี้] ทั้ง 3 หมวดมีไฟล์รูปจริงครบแล้ว (ดู iconAssets.ts) */}
        <span>
          {/* [แก้ตามที่ระบุ] เปิดเควสอยู่ → รูปของเควสนั้น · หน้ารวมหมวด → รูปหมวด */}
          {specialQuest && QUEST_ICONS[specialQuest.code]
            ? <img src={QUEST_ICONS[specialQuest.code]} className="icon-img" alt="" />
            : QUEST_TAB_ICONS[tab.id]
              ? <img src={QUEST_TAB_ICONS[tab.id]} className="icon-img" alt="" />
              : tab.emoji} {/* [แก้ตามที่ระบุ] ระหว่างเปิดเควสแบบเต็มหน้า (เช่น ไดอะรี่ของฉัน) ป้ายกลางบนเป็นชื่อเควสนั้น */}
          {specialQuest ? cn(specialQuest.titleTh) : t(`questZone.${activeTab}`)}
        </span>
      </div>
      <button onClick={onClose} title={t('common.close')} className="quest-section-close-btn" data-tour="quest-section-close"><img src={BADGE_ICONS.close} className="icon-img" alt="" /></button>

      <QuestRewardCelebration data={celebration} onDone={() => setCelebration(null)} />
      <GameAlert open={questNotice !== null} icon={questNotice?.icon} iconImg={questNotice?.iconImg} title={questNotice?.title} message={questNotice?.message ?? ''} onClose={() => setQuestNotice(null)} />


      <div className="quest-section-body">
        <div className="quest-gameplay-frame-wrap">
          <GameplayFrame
            activeTab={activeTab}
            pathQuests={catalog.daily}
            sideQuests={catalog.side}
            isCompleted={isCompleted}
            isLocked={isQuestLocked}
            getTodayCompletionCount={getTodayCompletionCount}
            accent={tab.accent}
            accentBg={tab.accentBg}
            onSelectQuest={handleSelectQuest}
            playingQuest={playingQuest}
            onCompletePlaying={handleCompletePlaying}
            onClosePlaying={handleClosePlaying}
            specialQuest={specialQuest}
            todaysMoodEntry={todaysMoodEntry}
            onRequestMoodCheckin={onRequestMoodCheckin}
            onCompleteSpecial={handleCompleteSpecial}
            onCloseSpecial={handleCloseSpecial}
            onFailIncinerator={onFailIncinerator}
            onOpenQuestByCode={handleOpenQuestByCode}
            userData={userData}
            treeStats={treeStats}
            placedItems={placedItems}
            decorationPositions={decorationPositions}
            onDecorationMove={onDecorationMove}
            treeGrowthPulse={treeGrowthPulse}
          />
        </div>
      </div>

      <style>{`
        .quest-section-root {
          /* [แก้] เต็มจอเสมอ ไม่มีการลดขนาด/เพิ่ม padding ที่กล่องนี้หรือกล่องลูกใดๆ อีกแล้ว 
             รอบก่อนเคยลอง padding-bottom ที่ .quest-section-body แต่พื้นหลังเข้ม "ของจริง"
             ไม่ได้อยู่ที่กล่องนี้หรือกล่องลูก (มันอยู่ลึกเข้าไปในแต่ละหน้าเอง เช่น
             .learning-quest-map/.incinerator-frame/วิดีโอพื้นหลัง) พื้นที่ padding เลยโชว์
             var(--bg) ของกล่องนี้ (สีขาว/อ่อน) แทนที่จะเป็นฉากเข้ม กลายเป็นแถบขาวที่ขอบล่าง
             ตอนนี้แก้ที่ "องค์ประกอบที่ชิดขอบล่างจริงๆ" แทน ผ่าน --gpf-safe-bottom ที่ประกาศ
             ไว้ที่ .gameplay-frame (GameplayFrame.css) ให้ทุกหน้าลูกอ้างอิงร่วมกัน */
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          display: flex; flex-direction: column;
          background: var(--bg);
        }
        .quest-section-body {
          flex: 1; min-height: 0; display: flex; flex-direction: column;
        }

        /* [แก้ตามที่ระบุ] ป้ายชื่อโซนลอยกึ่งกลางด้านบนจอ แทน NavbarQuest เดิม (แบบ V1) */
        .quest-section-title-pill {
          /* [แก้ตามที่ระบุ] หน้าตาป้ายแบบม้วนกระดาษขอบทองเดียวกับกระดานจัดอันดับ (.lb-banner ใน
             leaderboardRow.css) + ตัวหนังสือเล็กลงจาก 24px ที่นี่คุมแค่ตำแหน่ง/ขนาด */
          position: absolute; top: 14px; left: 50%; transform: translateX(-50%); z-index: 30;
          padding: 5px 18px; font-size: 16px;
        }
        @media (max-width: 480px) {
          .quest-section-title-pill { font-size: 14px; padding: 4px 14px; }
        }
        /* [แก้ตามที่ระบุ] รูปประจำหมวด (สุขภาพ/การเรียนรู้/สุขภาพจิต) บนป้ายหัวหน้าเควสใหญ่ขึ้น */
        /* [อัปเดต 2026-10-18 รูปชุดใหม่] Learning/Physical/Mental Quests.png ใหม่เนื้อรูปเต็มไฟล์ ~91-95%
           (เดิม 798x434 เนื้อรูปแค่ ~35-40% จึงเคยขยายกล่องเป็น ~100-120px แล้วหักขอบด้วย margin ติดลบ) 
           ตอนนี้กล่อง ~44px พอ ใช้ขนาดเดียวกันทุกรูป (รวมรูปของเควสที่เปิดอยู่) margin ติดลบเล็กน้อยไม่ให้ป้ายสูงตาม */
        /* [แก้ตามที่ระบุ] รูปเล็กลงให้อยู่ในกรอบป้ายข้อความ (เดิม 44px ล้นขอบบน-ล่างของป้าย) สูงตามตัวหนังสือ */
        .quest-section-title-pill > span { display: inline-flex; align-items: center; gap: 6px; }
        .quest-section-title-pill .icon-img { vertical-align: middle; flex-shrink: 0; width: 1.6em; height: 1.6em; margin: -2px 0; object-fit: contain; }

        /* [แก้] ปุ่มปิด แยกจากป้ายชื่อโซน คงตำแหน่งมุมขวาบนเดิมไว้ นี่คือปุ่มปิดเดียวของ
           ทั้งระบบเควส (GameplayFrame.tsx เอา toolbar ปุ่มปิดซ้ำออกไปแล้ว) มาตรฐาน
           เดียวกับปุ่มปิดในหน้าเควสพิเศษทุกหน้า: วงกลม 44x44px ลอยมุมขวาบน */
        .quest-section-close-btn {
          position: absolute; top: 12px; right: 12px; z-index: 30;
          width: 44px; height: 44px; border-radius: 50%; border: none;
          background: var(--bg-card); box-shadow: var(--sh-card); cursor: pointer; font-size: 16px;
          display: flex; align-items: center; justify-content: center;
          transition: background .15s ease;
        }
        .quest-section-close-btn:hover { background: var(--n200); }


        .quest-gameplay-frame-wrap { flex: 1; min-height: 0; min-width: 0; position: relative; }
      `}</style>
    </div>
  )
}