import { useState } from 'react'
import {
  DEFAULT_USER_DATA,
  type UserData,
  type QuestLogEntry,
  type MoodEntryData,
  type JournalEntryRecord,
  type InventoryItem,
  type PlacedItem,
  type BodyType,
} from '../../types'
import { DECORATION_ITEM_META, type DecorationCategory } from '../../config/decorationItems'
import { findQuestByCode } from '../../config/questCatalog'
import { BADGE_CATALOG } from '../../config/badgeCatalog'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { BADGE_ICONS, ITEM_ICONS, QUEST_ICONS } from '../../config/iconAssets'
import { computeBmi, computeBodyType } from '../../utils/bmi'
import { getBodyTypeImagePath } from '../../config/bodyTypeAssets'
import { useLanguage } from '../../context/LanguageContext'
import { useCatalogName } from '../../i18n/catalogNames'
import { localizePhrase } from '../../i18n/phrases'
// [ย้ายตามที่ระบุ — ข้อ 12] ปุ่ม "ประวัติไดอะรี่ของฉัน"/"ประวัติเกราะแห่งความ
// ขอบคุณ" ย้ายจากป้ายลอยมุมซ้ายบนของ ReframerJournalPage.tsx/GratitudeShieldPage.tsx มาไว้
// ที่นี่แทน — reuse JournalHistoryModal ตัวเดิมเป๊ะ (ย้ายจุดเรียกใช้ ไม่เขียน UI แสดงผลใหม่)
import JournalHistoryModal from '../quest/mental/shared/JournalHistoryModal'
import VoiceMemoHistoryModal from './VoiceMemoHistoryModal'
import PostItHistoryModal from './PostItHistoryModal'
import { MAX_POST_ITS } from '../../services/api/postit.api'
import StoredPostItsSection from './StoredPostItsSection'
import { useMental } from '../../context/MentalContext'
import { useProgression, useStepHistory } from '../../hooks/useProgression'
import type { StepDayRecord } from '../../services/api/progression.api'
import CompletedJourneyMap from '../quest/games/physical/CompletedJourneyMap'
import ExchangeCards from './ExchangeCards'
import SpecialDustTile from './SpecialDustTile'
import DoubleCardTile from './DoubleCardTile'
import CategoryFilter from '../shop/CategoryFilter'
import './ProfileTokens.css'
import HealthSummary from './HealthSummary'
import PageTour from '../tour/PageTour'
import UserAvatar from '../ui/UserAvatar'
import type { TranslationKey } from '../../i18n/th'
import ReportProblemButton from '../feedback/ReportProblemButton'

/*============================================================================*\
  ProfilePage — [ไฟล์ใหม่] หน้าโปรไฟล์เต็มจอ เปิดจากปุ่ม "โปรไฟล์" ใน ActionMenuBar
  ────────────────────────────────────────────────────────────────────────────
  แทนที่ InventoryModal เดิม (คลังไอเทมย้ายมาเป็นโซนซ้ายของหน้านี้แทน) แบ่ง 3 โซนตามที่ระบุ:
    a) กลาง  — อวตารรูปร่างตาม BMI (ส่วนสูง/น้ำหนักจาก userData)
    b) ขวา   — กิจกรรมวันนี้ + ปฏิทิน (กดวันไหนดึงสรุปของวันนั้นมาแสดงแทน "วันนี้")
    c) ซ้าย  — ไอเทมที่ซื้อแล้ว จัดกลุ่มตามประเภทร้านค้า (รูปปั้น/ของแขวน/โพสอิท)

  รูปแบบ full-screen overlay (fixed inset:0, padding-top 72px เว้นปุ่มปิดลอยมุมขวาบน, เลื่อนได้) ยึดตาม
  ShopSection.tsx/InventoryModal.tsx เป๊ะ — ใช้ inline style + CSS var() token เดิมทั้งหมด
  ไม่มีสีใหม่/โทเคนใหม่ (ตามที่ระบุห้ามแตะธีมสีรอบนี้)
\*============================================================================*/

// [แก้ตามที่ระบุ] ไม่ใช้อีโมจิในชื่อหมวด
const CATEGORY_LABELS = {
  statues: 'profile.cat.statues',
  hangings: 'profile.cat.hangings',
  postits: 'profile.cat.postits',
  special: 'profile.cat.special',
} as const satisfies Record<DecorationCategory, TranslationKey>
const CATEGORY_ORDER: DecorationCategory[] = ['statues', 'hangings', 'postits', 'special']

const ZONE_LABELS = {
  pot: 'profile.zone.pot',
  'branch-left': 'profile.zone.branchLeft',
  'branch-right': 'profile.zone.branchRight',
  crown: 'profile.zone.crown',
} as const satisfies Record<PlacedItem['zone'], TranslationKey>

const MOOD_EMOJI: Record<MoodEntryData['mood'], string> = {
  HAPPY: '😊', ENERGETIC: '⚡', FOCUSED: '🎯', CALM: '😐',
  SAD: '😔', ANXIOUS: '😰', TIRED: '😴', ANGRY: '😠',
}

const DAY_KEYS = ['cal.day0', 'cal.day1', 'cal.day2', 'cal.day3', 'cal.day4', 'cal.day5', 'cal.day6'] as const
const MONTH_KEYS = ['cal.month0', 'cal.month1', 'cal.month2', 'cal.month3', 'cal.month4', 'cal.month5', 'cal.month6', 'cal.month7', 'cal.month8', 'cal.month9', 'cal.month10', 'cal.month11'] as const

/** [แก้ตามที่ระบุ — เอาตาม backend] เดิมมี 4 ระดับ (ผอม/ปกติ/เกิน/อ้วน) คำนวณจาก bmi ตรงๆ
 *  แยกจาก userData.bodyType อย่างสิ้นเชิง (ฟิลด์นั้นไม่เคยถูกอ่าน/เขียนที่ไหนเลย) — ตอนนี้ยุบ
 *  เหลือ 3 ระดับให้ตรงกับ BodyType enum จริงของ backend (THIN/AVERAGE/OVERWEIGHT) คีย์เป็น
 *  BodyType ตรงๆ ใช้พารามิเตอร์ทรงของระดับ "อ้วน" เดิมสำหรับ OVERWEIGHT (เห็นความต่างจาก
 *  AVERAGE ชัดกว่าใช้ทรง "น้ำหนักเกิน" เดิมที่ใกล้เคียง AVERAGE เกินไป) ดูเกณฑ์ตัวเลขที่
 *  src/utils/bmi.ts (computeBodyType) */
const BMI_AVATAR_LEVELS: Record<BodyType, { label: TranslationKey; color: string; headR: number; bodyRx: number; bodyRy: number; armW: number; legW: number }> = {
  THIN: { label: 'profile.bmi.thin', color: 'var(--blue)', headR: 10, bodyRx: 11, bodyRy: 24, armW: 8, legW: 9 },
  AVERAGE: { label: 'profile.bmi.average', color: 'var(--g600)', headR: 11, bodyRx: 14, bodyRy: 25, armW: 9, legW: 10.5 },
  OVERWEIGHT: { label: 'profile.bmi.overweight', color: 'var(--red)', headR: 13, bodyRx: 22, bodyRy: 26, armW: 13, legW: 14.5 },
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** วันที่ของ log เควส — ใช้ logDate ก่อน (ตั้งใจให้เป็นวันที่ล้วนไม่มีเวลา) ตกมาที่ completedAt ถ้าไม่มี */
function dateOfLog(log: QuestLogEntry): string | null {
  return log.logDate ?? (log.completedAt ? log.completedAt.split('T')[0] : null)
}
function dateOfIso(iso: string): string {
  return iso.split('T')[0]
}
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}
function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay()
}

interface ProfilePageProps {
  userData?: UserData
  questLogs?: QuestLogEntry[]
  moodEntries?: MoodEntryData[]
  journalEntries?: JournalEntryRecord[]
  inventoryData?: InventoryItem[]
  /** [เพิ่มตามที่ระบุ] code ของ badge ที่ปลดล็อกแล้ว (MentalContext.earnedBadges) — แสดงใน
   *  การ์ด "ความสำเร็จ" ใหม่ด้านล่าง */
  earnedBadges?: string[]
  onPlace?: (itemId: string, zone: PlacedItem['zone']) => void
  onClose?: () => void
  /** กดการ์ดแลกซื้อในคลัง → ไปหน้าร้านค้าที่ไอเทมนั้น (เปิดป็อปอัพแลกซื้อทันที) */
  onOpenShopItem?: (itemId: string) => void
}

export default function ProfilePage({
  userData = DEFAULT_USER_DATA,
  questLogs = [],
  moodEntries = [],
  journalEntries = [],
  inventoryData = [],
  earnedBadges = [],
  onPlace = () => {},
  onClose = () => {},
  onOpenShopItem,
}: ProfilePageProps) {
  useLockBodyScroll()
  useEscapeKey(onClose)

  const [sparkleId, setSparkleId] = useState<string | null>(null)
  const { t, tv, language } = useLanguage()
  const cn = useCatalogName()
  /** การ์ดแลกซื้อไอเทม — itemCode → จำนวนใบ */
  const { exchangeCards, specialDust, doubleCards, doubleRewardUntil } = useProgression()
  const cardEntries = Object.entries(exchangeCards).filter(([, n]) => n > 0)
  const { postIts, storedPostIts, legacyStoredPostIts, repinPostIt, deletePostItForever, postItTotal } = useMental()
  /** [ย้ายตามที่ระบุ — ข้อ 12] เปิด JournalHistoryModal ของเควสไหน — null = ปิดอยู่ */
  const [openHistoryFor, setOpenHistoryFor] = useState<'ment-reframer-journal' | 'ment-gratitude-shield' | 'know-brain-dump' | 'postits' | null>(null)
  /** [เพิ่มตามที่ระบุ — ข้อ 15] แท็บกรองหมวดหมู่คลังไอเทม — pattern เดียวกับ shopCategory ใน
   *  ShopSection.tsx ('all' เพิ่มเข้ามาเป็นค่าเริ่มต้นเพื่อไม่ให้พฤติกรรมเดิม "เห็นทุกหมวด
   *  พร้อมกัน" หายไปทันทีที่อัปเดต — ผู้ใช้กดเลือกหมวดเพื่อกรองดูทีละหมวดได้เพิ่มเข้ามา) */
  const [inventoryFilter, setInventoryFilter] = useState<DecorationCategory | 'all'>('all')
  const today = new Date()
  const [calYear, setCalYear] = useState(today.getFullYear())
  const [calMonth, setCalMonth] = useState(today.getMonth())
  const [selectedDate, setSelectedDate] = useState(toDateStr(today))
  const isToday = selectedDate === toDateStr(today)

  // ── โซนกลาง: อวตาร BMI ──
  const height = userData.height ?? 170
  const weight = userData.weight ?? 60
  const bmi = userData.bmi ?? computeBmi(height, weight)
  const bodyType = userData.bodyType ?? computeBodyType(bmi)
  const avatar = BMI_AVATAR_LEVELS[bodyType]
  // [ใหม่] เพศ+BMI → รูปจริง (แทนอวตาร SVG สีเขียวเดิมด้านล่าง) — derived สดจาก userData ตรงๆ
  // ทุก render (ไม่ใช่ state แยก) ให้เปลี่ยนทันทีถ้าแก้ส่วนสูง/น้ำหนัก/เพศแล้วกลับมาหน้านี้
  const gender = userData.gender ?? 'FEMALE'
  const bodyTypeImageUrl = getBodyTypeImagePath(gender, bmi)

  // ── โซนขวา: กิจกรรมของวันที่เลือก (ค่าเริ่มต้น = วันนี้) ──
  const moodOfDay = moodEntries.find((m) => dateOfIso(m.createdAt) === selectedDate)
  const journalOfDay = journalEntries.find((j) => j.questCode === 'ment-reframer-journal' && dateOfIso(j.createdAt) === selectedDate)
  const gratitudeOfDay = journalEntries.find((j) => j.questCode === 'ment-gratitude-shield' && dateOfIso(j.createdAt) === selectedDate)

  const completedLogsOfDay = questLogs.filter((l) => l.status === 'COMPLETED' && dateOfLog(l) === selectedDate)
  const activeFocusLog = completedLogsOfDay.find((l) => l.quest?.code === 'know-active-focus')
  // [แก้ตามที่ระบุ] เปลี่ยนตาม code ใหม่ที่ sync กับ backend (ดู questCatalog.ts ข้อ 1)
  const contentReviewLog = completedLogsOfDay.find((l) => l.quest?.code === 'know-content-review')
  const waterCount = completedLogsOfDay.filter((l) => l.quest?.code === 'phys-hydration-drop').length

  const activityList = completedLogsOfDay
    .map((l) => ({ log: l, def: l.quest?.code ? findQuestByCode(l.quest.code) : undefined }))
    .filter((entry) => !!entry.def)

  /** วันที่เดินถึงเป้าก้าว → สถานะสำเร็จ + ก้าวรวม กดเปิดแผนที่ทริปของวันนั้น */
  const stepHistory = useStepHistory()
  const stepDayOfDay = stepHistory.find((d) => d.date === selectedDate && d.goalMet) ?? null
  const [viewStepDay, setViewStepDay] = useState<StepDayRecord | null>(null)
  const hasAnyActivity = completedLogsOfDay.length > 0 || !!moodOfDay || !!journalOfDay || !!gratitudeOfDay || !!stepDayOfDay

  // ── ปฏิทิน ──
  const daysInMonth = getDaysInMonth(calYear, calMonth)
  const firstDay = getFirstDayOfMonth(calYear, calMonth)
  const changeMonth = (delta: number) => {
    let m = calMonth + delta
    let y = calYear
    if (m < 0) { m = 11; y -= 1 }
    if (m > 11) { m = 0; y += 1 }
    setCalMonth(m); setCalYear(y)
  }

  // ── โซนซ้าย: คลังไอเทม จัดกลุ่มตามประเภท ──
  const groupedInventory = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    items: inventoryData.filter((item) => DECORATION_ITEM_META[item.shopItemId]?.category === cat),
  })).filter((g) => g.items.length > 0)
  /** [เพิ่มตามที่ระบุ — ข้อ 15] 'all' โชว์ทุกหมวด (พฤติกรรมเดิม) เลือกหมวดใดหมวดหนึ่ง = กรอง
   *  เหลือเฉพาะหมวดนั้น เหมือนแท็บหมวดหมู่ของ ShopSection.tsx */
  /** จำนวนชิ้นในแต่ละหมวด (หมวดพิเศษ = การ์ดแลกซื้อ + ผงพิเศษ + การ์ด ×2) — แสดงในตัวกรอง */
  const specialCount = cardEntries.reduce((sum, [, n]) => sum + n, 0) + Math.max(0, specialDust) + Math.max(0, doubleCards)
  const categoryCounts: Partial<Record<DecorationCategory, number>> = {
    ...Object.fromEntries(groupedInventory.map((g) => [g.category, g.items.length])),
    special: (groupedInventory.find((g) => g.category === 'special')?.items.length ?? 0) + specialCount,
  }
  const totalInventoryCount = CATEGORY_ORDER.reduce((sum, c) => sum + (categoryCounts[c] ?? 0), 0) + (doubleRewardUntil ? 1 : 0)
  const visibleInventoryGroups = inventoryFilter === 'all'
    ? groupedInventory
    : groupedInventory.filter((g) => g.category === inventoryFilter)

  const handlePlace = (item: InventoryItem) => {
    const meta = DECORATION_ITEM_META[item.shopItemId]
    if (!meta) return
    onPlace(item.shopItemId, meta.zone)
    setSparkleId(item.id)
    window.setTimeout(() => setSparkleId(null), 800)
  }

  return (
    // [แก้ตามที่ระบุ] ทั้งหน้าใช้ฟอนต์เดียวกับหน้า Welcome/กระดานจัดอันดับ (--font-display)
    <div className="profile-page" style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'var(--bg)', overflowY: 'auto', fontFamily: 'var(--font-display)' }}>
      <PageTour tourId="profile" />
      <button
        onClick={onClose}
        title={t('common.close')}
        data-tour="quest-close"
        style={{
          position: 'fixed', top: 14, right: 14, zIndex: 20, width: 44, height: 44, borderRadius: 99,
          border: 'none', background: 'var(--bg-card)', boxShadow: 'var(--sh-card)', color: 'var(--text)',
          cursor: 'pointer', fontSize: 16,
        }}
      >
        <img src={BADGE_ICONS.close} className="icon-img" alt="" />
      </button>

      {viewStepDay && <CompletedJourneyMap day={viewStepDay} onClose={() => setViewStepDay(null)} />}
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '72px 20px 48px' }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          {/* รูปโปรไฟล์ (มีเมื่ออัปโหลดไว้ — ไม่มี = ไม่แสดงเหมือนเดิม) */}
          <UserAvatar avatarUrl={userData.avatarUrl} size={88} alt="" style={{ margin: '0 auto 10px', border: '3px solid var(--lb-gold-edge, var(--g600))', boxShadow: 'var(--sh-card)' }} fallback={null} />
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-3xl)', color: 'var(--heading-accent)' }}>{userData.username || t('friends.unknownUser')}</div>
          {/* [แก้ตามที่ระบุ — ข้อ 7] ขยาย MBTI/Lv./เหรียญ ให้เด่นชัดขึ้น (เดิม fs-sm เท่าตัวหนังสือรองทั่วไป) ใช้ --fs-md + ตัวหนา แทนตัวเลขแบนราบเดิม */}
          <p style={{ fontSize: 'var(--fs-md)', fontWeight: 700, color: 'var(--text-sub)', marginTop: 4 }}>
            {userData.mbtiType ?? '-'} · {t('profile.level')} {userData.level} · <img src={BADGE_ICONS.coins} className="icon-img" style={{ width: 30, height: 30, margin: '-6px 2px -6px 0', verticalAlign: 'middle' }} alt="" /> {userData.coins.toLocaleString()}
          </p>
        </div>

        <div className="profile-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, alignItems: 'start' }}>

          {/* ═══ โซนซ้าย: คลังไอเทม ═══ */}
          <div className="card profile-card--inventory" data-tour="profile-inventory" style={{ padding: 22, maxHeight: 640, overflowY: 'auto' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--heading-accent)', marginBottom: 4 }}>{t('profile.inventory')}</div>
            <p className="profile-section-hint">{t('profile.inventoryHint')}</p>

            {/* [แก้ตามที่ระบุ] ตัวกรองแบบเดียวกับร้านค้า (จำนวนชิ้น + ปุ่มเลือกหมวด) และอยู่ตลอด แม้ยังไม่มีไอเทม */}
            <CategoryFilter
              count={inventoryFilter === 'all' ? totalInventoryCount : (categoryCounts[inventoryFilter] ?? 0)}
              options={[
                { id: 'all' as const, label: t('profile.cat.all'), count: totalInventoryCount },
                ...CATEGORY_ORDER.map((category) => ({ id: category, label: t(CATEGORY_LABELS[category]), count: categoryCounts[category] ?? 0 })),
              ]}
              value={inventoryFilter}
              onChange={setInventoryFilter}
              ariaLabel={t('profile.cat.pick')}
            />
            {totalInventoryCount === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
                <img src={BADGE_ICONS.item} alt="" style={{ width: 72, height: 72, objectFit: 'contain', display: 'block', margin: '0 auto 8px', opacity: 0.85 }} />
                {t('profile.inventoryEmpty')}
              </div>
            ) : (
              <>
                {/* การ์ดแลกซื้อ: แท็บ "ทั้งหมด" และ "การ์ดแลกซื้อไอเทม" — ยังไม่มีการ์ด = ไม่แสดง */}
                {(inventoryFilter === 'all' || inventoryFilter === 'special') && (
                  <>
                    {/* [แก้ตามที่ระบุ] ผงพิเศษจากหีบสมบัติ — กด "ใช้" ไปเทใส่ต้นไม้ที่หน้า Home */}
                    <SpecialDustTile count={specialDust} />
                    <DoubleCardTile count={doubleCards} activeUntil={doubleRewardUntil} />
                    <ExchangeCards cards={cardEntries} onOpenShopItem={onOpenShopItem} />
                  </>
                )}
                {inventoryFilter !== 'all' && (categoryCounts[inventoryFilter] ?? 0) === 0 && !(inventoryFilter === 'special' && doubleRewardUntil) && (
                  <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
                    {t('profile.categoryEmpty')}
                  </div>
                )}
                {visibleInventoryGroups.map((group) => (
                <div key={group.category} style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: 'var(--text-sub)', marginBottom: 8 }}>
                    {t(CATEGORY_LABELS[group.category])}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10 }}>
                    {group.items.map((item) => {
                      const meta = DECORATION_ITEM_META[item.shopItemId]
                      const isSparkle = sparkleId === item.id
                      return (
                        <button
                          key={item.id}
                          onClick={() => handlePlace(item)}
                          style={{
                            padding: '14px 8px',
                            border: `2px solid ${item.isEquipped ? 'var(--g600)' : 'var(--border-mid)'}`,
                            borderRadius: 16,
                            background: item.isEquipped ? 'var(--g50)' : 'var(--bg-card)',
                            cursor: 'pointer', textAlign: 'center', position: 'relative',
                            transition: 'transform .15s',
                          }}
                        >
                          {isSparkle && (
                            <span style={{
                              position: 'absolute', inset: -4, borderRadius: 18,
                              boxShadow: '0 0 0 3px var(--coin)', animation: 'sparkleRing .65s ease-out forwards',
                            }} />
                          )}
                          <div style={{ fontSize: 'var(--fs-3xl)', marginBottom: 4 }}>
                            {ITEM_ICONS[item.shopItemId]
                              ? <img src={ITEM_ICONS[item.shopItemId]} alt={cn(meta?.nameTh)} loading="lazy" decoding="async" style={{ width: 36, height: 36, objectFit: 'contain', margin: '0 auto' }} />
                              : meta?.emoji}
                          </div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xs)', color: 'var(--text)' }}>{cn(meta?.nameTh)}</div>
                          <span
                            className="tag"
                            style={{
                              marginTop: 4,
                              background: item.isEquipped ? 'var(--g100)' : 'var(--n100)',
                              // [launch-run-7 N2] ยังไม่สวม: --text-muted บน --n100 ธีมมืด 4.03:1 → --text-sub (มืด 4.65 · สว่าง 4.78)
                              color: item.isEquipped ? 'var(--accent-text)' : 'var(--text-sub)',
                              fontSize: 'var(--fs-xs)',
                            }}
                          >
                            {item.isEquipped ? '✓ ' : ''}{t(ZONE_LABELS[meta?.zone ?? 'pot'])}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              </>
            )}
            {/* [launch-run-10 R1] โพสอิทที่เก็บเข้าคลัง — ติดกลับบนต้นไม้/ลบถาวรได้ (แสดงในแท็บทั้งหมดและหมวดโพสอิท) */}
            {(inventoryFilter === 'all' || inventoryFilter === 'postits') && (
              <StoredPostItsSection stored={storedPostIts} legacy={legacyStoredPostIts} onRepin={repinPostIt} onDelete={deletePostItForever} total={postItTotal} max={MAX_POST_ITS} />
            )}
          </div>

          {/* ═══ โซนกลาง: อวตาร BMI ═══ */}
          <div className="card profile-card--body" style={{ padding: 22, textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--heading-accent)', marginBottom: 16 }}>{t('profile.body')}</div>

            {/* [แก้ — ตามที่ระบุ] เดิมเป็นอวตาร SVG วาดเองสีเขียวเดียวไม่แยกเพศ (ดู avatar.color
                ด้านบน ยังใช้อยู่กับแท็ก/หมุดสไลเดอร์ด้านล่าง แค่ตัวรูปคนเปลี่ยนเป็นภาพจริงตาม
                เพศ+BMI แทน — key={bodyTypeImageUrl} ให้ <img> remount ทันทีที่ path เปลี่ยน
                (เพศ/BMI เปลี่ยน) กันรูปเก่าค้างจากปัญหา browser cache ตัวเดียวกับ URL เดิม) */}
            <img
              key={bodyTypeImageUrl}
              src={bodyTypeImageUrl}
              alt={tv('profile.bodyAlt', { bmi: bmi.toFixed(1) })}
              style={{ width: '100%', maxWidth: 200, aspectRatio: '1 / 1', objectFit: 'contain', margin: '0 auto', display: 'block' }}
            />

            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-3xl)', color: avatar.color, marginTop: 8 }}>{bmi.toFixed(1)}</div>
            <span className="tag" style={{ background: `color-mix(in srgb, ${avatar.color} 18%, transparent)`, color: avatar.color, fontSize: 'var(--fs-sm)' }}>
              BMI · {t(avatar.label)}
            </span>

            <div style={{ height: 10, background: 'linear-gradient(90deg, var(--blue) 0%, var(--g600) 30%, #E8A020 60%, var(--red) 100%)', borderRadius: 99, position: 'relative', margin: '16px 0 6px' }}>
              <div style={{
                position: 'absolute', top: -3, width: 16, height: 16, borderRadius: '50%',
                background: 'var(--fixed-white)', border: `3px solid ${avatar.color}`,
                left: `${Math.min(96, Math.max(2, ((bmi - 15) / 20) * 100))}%`, transform: 'translateX(-50%)',
                boxShadow: `0 2px 8px ${avatar.color}88`,
              }} />
            </div>
            {/* ข้อมูลสุขภาพครบถ้วน: ร่างกาย/น้ำหนักที่เหมาะสม/BMR/แคลอรี่/ก้าว/น้ำ/ความเสี่ยง */}
            <HealthSummary userData={userData} questLogs={questLogs} />
          </div>

          {/* ═══ โซนขวา: กิจกรรม + ปฏิทิน ═══ */}
          <div className="card profile-card--activity" style={{ padding: 22 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--heading-accent)', marginBottom: 4 }}>
              {isToday ? t('profile.today') : tv('profile.activityOn', { d: selectedDate })}
            </div>

            {!hasAnyActivity ? (
              <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
                {t('profile.activityEmpty')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                {stepDayOfDay && (
                  <button
                    type="button"
                    onClick={() => setViewStepDay(stepDayOfDay)}
                    title={t('profile.viewTripOfDay')}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', cursor: 'pointer',
                      background: '#d8f3dc', color: '#1b4332', border: 'none', borderRadius: 12, padding: '10px 12px',
                      fontFamily: 'inherit', fontSize: 'var(--fs-sm)', boxShadow: 'inset 0 0 0 1.5px #74c69d',
                    }}
                  >
                    <span aria-hidden="true">✅</span>
                    <span style={{ flex: 1 }}><b>{tv('profile.steps', { n: stepDayOfDay.steps.toLocaleString() })}</b> · {t('profile.stepGoalMet')}</span>
                    <span aria-hidden="true">🗺️</span>
                  </button>
                )}
                {moodOfDay && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{MOOD_EMOJI[moodOfDay.mood]} {t('profile.moodOfDay')}</b>
                    {moodOfDay.note && <div style={{ marginTop: 2, color: 'var(--text-sub)' }}>{moodOfDay.note}</div>}
                  </div>
                )}
                {activeFocusLog && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{t('profile.learningGoal')}</b>
                    <div style={{ marginTop: 2, color: 'var(--text-sub)' }}>{String(activeFocusLog.payload?.skill ?? '-')}</div>
                  </div>
                )}
                {contentReviewLog && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{t('profile.timeCapsule')}</b>
                    <div style={{ marginTop: 2, color: 'var(--text-sub)' }}>{String(contentReviewLog.payload?.scheduledReviewDate ?? '-')}</div>
                  </div>
                )}
                {waterCount > 0 && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b><img src={BADGE_ICONS.water} className="icon-img" alt="" /> {t('profile.water')}</b> - {tv('profile.glasses', { n: waterCount })}
                  </div>
                )}
                {journalOfDay && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{t('profile.diary')}</b>
                    <div style={{ marginTop: 2, color: 'var(--text-sub)' }}>{journalOfDay.title}</div>
                  </div>
                )}
                {gratitudeOfDay && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{t('profile.gratitude')}</b>
                    <div style={{ marginTop: 2, color: 'var(--text-sub)' }}>{gratitudeOfDay.originalText}</div>
                  </div>
                )}
                {activityList.length > 0 && (
                  <div style={{ background: 'var(--n50)', borderRadius: 12, padding: '10px 12px', fontSize: 'var(--fs-sm)' }}>
                    <b>{tv('profile.questsDone', { n: activityList.length })}</b>
                    <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {activityList.map(({ log, def }) => (
                        <span key={log.id} className="tag" style={{ background: 'var(--g100)', color: 'var(--accent-text)' }}>
                          {def?.icon} {cn(def?.titleTh)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ปฏิทิน — [แก้ตามที่ระบุ — ข้อ 7] ขยายตัวเลข/หัวคอลัมน์ + เพิ่ม gap ให้โปร่งขึ้น
                (เดิม gap 2-3px แน่นจนอ่านยาก, ตัวอักษร 10px เล็กเกินไปเทียบกับพื้นที่การ์ด) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <button onClick={() => changeMonth(-1)} style={{ background: 'none', border: 'none', fontSize: 'var(--fs-lg)', cursor: 'pointer', color: 'var(--text-sub)' }}>←</button>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-md)', color: 'var(--heading-accent)' }}>{t(MONTH_KEYS[calMonth])} {calYear}</div>
              <button onClick={() => changeMonth(1)} style={{ background: 'none', border: 'none', fontSize: 'var(--fs-lg)', cursor: 'pointer', color: 'var(--text-sub)' }}>→</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 6 }}>
              {DAY_KEYS.map((k) => t(k)).map((d) => (
                <div key={d} style={{ textAlign: 'center', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-muted)' }}>{d}</div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
              {Array.from({ length: firstDay }).map((_, i) => <div key={`e${i}`} />)}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1
                const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                const mood = moodEntries.find((m) => dateOfIso(m.createdAt) === dateStr)
                const hasActivity = !mood && questLogs.some((l) => l.status === 'COMPLETED' && dateOfLog(l) === dateStr)
                const isTodayCell = dateStr === toDateStr(today)
                const isSelected = selectedDate === dateStr
                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDate(dateStr)}
                    style={{
                      aspectRatio: '1', borderRadius: 8,
                      border: isSelected ? '2px solid var(--g600)' : isTodayCell ? '2px solid var(--g300)' : '1.5px solid transparent',
                      background: mood ? 'var(--g50)' : isTodayCell ? 'var(--g50)' : 'var(--n50)',
                      cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      fontSize: 'var(--fs-xs)', fontWeight: isTodayCell ? 700 : 500, color: isTodayCell ? 'var(--accent-text)' : 'var(--text-sub)',
                      padding: 2,
                    }}
                  >
                    <span>{day}</span>
                    {mood && <span style={{ fontSize: 'var(--fs-sm)', lineHeight: 1 }}>{MOOD_EMOJI[mood.mood]}</span>}
                    {hasActivity && <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--g500)' }} />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* ═══ [ย้ายตามที่ระบุ — ข้อ 12] ประวัติการเขียนบันทึก — เดิมเป็นป้ายลอยมุมซ้ายบน
              ของ ReframerJournalPage.tsx/GratitudeShieldPage.tsx ย้ายมาเป็นการ์ดที่นี่แทน
              กดแล้วเปิด JournalHistoryModal ตัวเดิม (reuse component/logic เดิมทั้งหมด
              ไม่ได้เขียน UI แสดงผลประวัติใหม่) ═══ */}
          <div className="card profile-card--history" style={{ padding: 22 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--heading-accent)', marginBottom: 4 }}>
              {t('profile.journal')}
            </div>
            <p className="profile-section-hint">{t('profile.journalHint')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                onClick={() => setOpenHistoryFor('ment-reframer-journal')}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: '1.5px solid var(--border)', background: 'var(--n50)', cursor: 'pointer', textAlign: 'left' }}
              >
                {QUEST_ICONS['ment-reframer-journal']
                  ? <img src={QUEST_ICONS['ment-reframer-journal']} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />
                  : <span style={{ fontSize: 28, lineHeight: 1 }}>📖</span>}
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: 'var(--text)' }}>{t('profile.history.diary')}</span>
              </button>
              <button
                onClick={() => setOpenHistoryFor('ment-gratitude-shield')}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: '1.5px solid var(--border)', background: 'var(--n50)', cursor: 'pointer', textAlign: 'left' }}
              >
                {QUEST_ICONS['ment-gratitude-shield']
                  ? <img src={QUEST_ICONS['ment-gratitude-shield']} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />
                  : <span style={{ fontSize: 28, lineHeight: 1 }}>🛡️</span>}
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: 'var(--text)' }}>{t('profile.history.gratitude')}</span>
              </button>
              {/* [เพิ่มตามที่ระบุ] ประวัติเควสเทกระเป๋าความจำผ่านเสียง — ใต้ประวัติคำขอบคุณ */}
              <button
                onClick={() => setOpenHistoryFor('know-brain-dump')}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: '1.5px solid var(--border)', background: 'var(--n50)', cursor: 'pointer', textAlign: 'left' }}
              >
                {QUEST_ICONS['know-brain-dump']
                  ? <img src={QUEST_ICONS['know-brain-dump']} alt="" style={{ width: 28, height: 28, objectFit: 'contain' }} />
                  : <span style={{ fontSize: 28, lineHeight: 1 }}>🧠</span>}
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: 'var(--text)' }}>{t('profile.history.voice')}</span>
              </button>
              {/* [เพิ่มตามที่ระบุ] ประวัติโพสอิท — ทั้งที่เก็บแล้วและที่ยังติดอยู่บนต้นไม้ พร้อมวันที่ */}
              <button
                onClick={() => setOpenHistoryFor('postits')}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: '1.5px solid var(--border)', background: 'var(--n50)', cursor: 'pointer', textAlign: 'left' }}
              >
                <span style={{ fontSize: 26, lineHeight: 1 }}>📌</span>
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: 'var(--text)' }}>{t('profile.history.postit')}</span>
              </button>
            </div>
          </div>

          {/* ═══ [เพิ่มตามที่ระบุ] โซนความสำเร็จ — badge/achievement ตัวแรกที่มีจริงใน frontend
              เทียบกับ backend badges ใน seed.ts (BADGE_CATALOG ตอนนี้มีแค่ 2 ตัวที่ตัดสินใจ
              ให้สร้างแล้ว — Strategic Delay กับ Mirror of Truth ดู MentalContext.earnedBadges) */}
          <div className="card profile-card--achievements" style={{ padding: 22 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--heading-accent)', marginBottom: 4 }}>
              {t('profile.achievements')}
            </div>
            <p className="profile-section-hint">{t('profile.badgesHint')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {BADGE_CATALOG.map((badge) => {
                const earned = earnedBadges.includes(badge.code)
                return (
                  <div
                    key={badge.code}
                    style={{
                      // [launch-run-8 P3] จอ 320px: ป้ายสถานะไม่หด ข้อความเหลือ ~50px (คำละบรรทัด) → ให้ป้ายขึ้นบรรทัดใหม่แทน
                      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12,
                      background: earned ? 'var(--g50)' : 'var(--n50)',
                      border: `1.5px solid ${earned ? 'var(--g300)' : 'var(--border)'}`,
                      borderRadius: 14, padding: '10px 14px',
                    }}
                  >
                    {/* [launch-run-8 D7-08=A] เดิมจางทั้งการ์ด (opacity .55) ป้าย "ยังไม่ปลดล็อก" จึงเหลือ 2.11:1
                        ตอนนี้จาง (และเป็นสีเทา) เฉพาะไอคอน · ชื่อใช้สีเทา --text-sub · ป้ายสถานะไม่จาง ขอบประ
                        (--text-sub: สว่าง 4.78 · มืด 5.64) ยังดูออกว่าล็อก แต่ทุกข้อความอ่านได้ ≥4.5:1 */}
                    <span style={{ fontSize: 28, lineHeight: 1, opacity: earned ? 1 : 0.55, filter: earned ? undefined : 'grayscale(1)' }}>{badge.icon}</span>
                    <div data-testid="badge-text" style={{ flex: '1 1 120px', minWidth: 0 }}>
                      <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 800, color: earned ? 'var(--text)' : 'var(--text-sub)' }}>{cn(badge.titleTh)}</div>
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{localizePhrase(badge.description, language)}</div>
                    </div>
                    <span
                      className="tag"
                      style={{
                        background: earned ? 'var(--g100)' : 'var(--n100)',
                        color: earned ? 'var(--accent-text)' : 'var(--text-sub)',
                        border: earned ? undefined : '1px dashed var(--border-mid)',
                        flexShrink: 0, marginLeft: 'auto',
                      }}
                      data-testid={earned ? undefined : 'badge-locked-tag'}
                    >
                      {earned ? t('profile.badgeUnlocked') : t('profile.badgeLocked')}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        {/* [launch-run-6 K2] รายงานปัญหา — จุดที่หาง่ายจุดที่ 2 (ซ่อนเองเมื่อไม่ได้ตั้ง VITE_FEEDBACK_FORM_URL) */}
        <ReportProblemButton variant="inline" />
      </div>

      {openHistoryFor === 'know-brain-dump' && <VoiceMemoHistoryModal onClose={() => setOpenHistoryFor(null)} />}
      {openHistoryFor === 'postits' && (
        <PostItHistoryModal userId={userData.id} onTreePostIts={postIts} storedPostIts={storedPostIts} onClose={() => setOpenHistoryFor(null)} />
      )}
      {openHistoryFor === 'ment-reframer-journal' && (
        <JournalHistoryModal
          theme="mystic"
          accent="#9B59D0"
          title={t('profile.history.diary')}
          entries={journalEntries.filter((e) => e.questCode === 'ment-reframer-journal')}
          onClose={() => setOpenHistoryFor(null)}
        />
      )}
      {openHistoryFor === 'ment-gratitude-shield' && (
        <JournalHistoryModal
          theme="golden"
          accent="#FFB020"
          title={t('profile.history.gratitude')}
          entries={journalEntries.filter((e) => e.questCode === 'ment-gratitude-shield')}
          onClose={() => setOpenHistoryFor(null)}
        />
      )}

      <style>{`
        .profile-page button, .profile-page input, .profile-page select { font-family: inherit; }
        /* [แก้ตามที่ระบุ] การ์ดทุกใบใช้กรอบแบบกระดานจัดอันดับ ขอบทอง + วงในบาง + พื้นเขียวไล่เฉด
           (ธีมมืด: เขียวเข้ม) หัวข้อการ์ดสีเดียวกับตัวหนังสือในกรอบ */
        .profile-page .card {
          --pf-bg: var(--leaf-soft);
          --pf-bg-2: var(--leaf-soft-strong);
          --pf-text: var(--n900);
          background: linear-gradient(180deg, color-mix(in srgb, var(--fixed-white) 55%, var(--pf-bg)) 0%, var(--pf-bg) 100%);
          border: 2px solid color-mix(in srgb, var(--coin) 70%, var(--g600));
          border-radius: 18px;
          box-shadow: 0 8px 22px var(--glass-b-20), inset 0 0 0 3px color-mix(in srgb, var(--fixed-white) 45%, transparent), inset 0 0 0 4px color-mix(in srgb, var(--coin) 25%, transparent);
          color: var(--pf-text);
        }
        [data-theme="dark"] .profile-page .card {
          --pf-bg: var(--g800);
          --pf-bg-2: var(--g900);
          --pf-text: var(--fixed-white);
          background: linear-gradient(180deg, var(--g700) 0%, var(--pf-bg) 100%);
          box-shadow: 0 8px 22px var(--glass-b-30), inset 0 0 0 3px var(--g800), inset 0 0 0 4px color-mix(in srgb, var(--coin) 25%, transparent);
        }
        /* [แก้ตามที่ระบุ] มือถือ: เรียง รูปร่างของคุณ → คลังไอเทม → กิจกรรมวันนี้ →
           ประวัติการเขียนบันทึก → ความสำเร็จ (จอกว้างยังเป็นกริดหลายคอลัมน์ตามเดิม) */
        @media (max-width: 768px) {
          /* align-items เดิมของกริด (start) ทำให้การ์ดหดตามเนื้อหา ยืดเต็มความกว้างเท่ากันทุกใบ
             ขนาดเท่าการ์ด "กิจกรรมวันนี้" */
          .profile-grid { display: flex !important; flex-direction: column; align-items: stretch !important; }
          .profile-grid > .card { width: 100%; max-height: none !important; }
          .profile-card--body { order: 1; }
          .profile-card--inventory { order: 2; }
          .profile-card--activity { order: 3; }
          .profile-card--history { order: 4; }
          .profile-card--achievements { order: 5; }
        }
      `}</style>
    </div>
  )
}
