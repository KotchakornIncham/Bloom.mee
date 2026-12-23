import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { useLanguage } from '../../context/LanguageContext'
import { createTreeShareBlob, deliverShareImage, shareDisplayName } from '../../utils/shareTreeImage'
import { LEAF_DYING_OPACITY, LEAF_HEALTH_FILTER, TRUNK_HEALTH_FILTER, toHealthPhase } from '../tree/treeHealth'
import { buildTreeModel } from '../tree/procedural/buildTreeModel'
import { groundDryness } from '../../config/groundFertility'
import { useAppContext } from '../../context/AppContext'
import TreeOfLife from '../tree/TreeOfLife'
import LeaderboardPanel from '../leaderboard/LeaderboardPanel'
import PlayerTreeCard from '../leaderboard/PlayerTreeCard'
import TreeStatsPanel from '../tree/TreeStatsPanel'
import NotificationPanel from './NotificationPanel'
import WateringCanFx from './WateringCanFx'
import { AddFriendButton, FriendWaterCan, RecoverWaterPopup, WaterDropButton } from '../friends/FriendWater'
import { useFriendWater } from '../../hooks/useFriendWater'
import { useSocial } from '../../context/SocialContext'
import { shouldShowViewProfile } from '../../utils/viewProfileAccess'
import { exchangeCardLabel } from '../../config/exchangeItems'
import MedicalBoxAlert from './MedicalBoxAlert'
import RankUpModal from './RankUpModal'
import ActionMenuBar from '../layout/ActionMenuBar'
import type { NavKey } from '../layout/ActionMenuBar'
import ErrorBoundary from '../common/ErrorBoundary'
import GameAlert from '../ui/GameAlert'
import { useUser } from '../../context/UserContext'
import { useProgress } from '../../context/ProgressContext'
import { useUI } from '../../context/UIContext'
import { useMental } from '../../context/MentalContext'
import { useAudio } from '../../context/AudioContext'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { useNotifications } from '../../hooks/useNotifications'
import { usePersistentState } from '../../hooks/usePersistentState'
import { sceneEnter } from '../../config/motion'
import { calculateVisualLevel } from '../../utils/progression'
import { useProgressFeed } from '../../hooks/useProgressFeed'
import ProgressFeedToasts from './ProgressFeedToasts'
import QuestSaveFailedToast from './QuestSaveFailedToast'
import HudDelta from './HudDelta'
import TimeCapsuleReminder from './TimeCapsuleReminder'
import CardDropPopup from './CardDropPopup'
import LearningGiftPopup from './LearningGiftPopup'
import RewardBurst from '../common/RewardBurst'
import { useCalorieGoalReward } from '../../hooks/useCalorieGoalReward'
import { HOME_WATERING_EVENT, takeNewWaterDrop } from '../../utils/waterPrompt'
import { isMockMode } from '../../services/http'
import { EXP_PER_LEVEL, type MbtiType, type QuestCategory, type PostItData } from '../../types'
import type { LeaderboardPlayer } from '../../config/leaderboardData'
import type { QuestTabId } from '../../config/questCatalog'
import { BADGE_ICONS } from '../../config/iconAssets'
import { Z_INDEX } from '../../config/zIndex'
import './Dashboard.css'
import '../leaderboard/leaderboardRow.css'

// โมดัลหนัก — โหลดเฉพาะตอนผู้ใช้เปิดจริง (คงไว้ตาม V2 ทุกจุด)
const loadQuestSection = () => import('../quest/QuestSection')
const loadShopSection = () => import('../shop/ShopSection')
const loadProfilePage = () => import('../profile/ProfilePage')
const loadMoodCheckIn = () => import('../mood/MoodCheckIn')
const QuestSection = lazy(loadQuestSection)
const ShopSection = lazy(loadShopSection)
// [แก้ตามที่ระบุ] InventoryModal เดิมถูกยุบเข้าไปเป็นโซนหนึ่งของหน้าโปรไฟล์แล้ว (ดู ProfilePage.tsx)
const ProfilePage = lazy(loadProfilePage)
const SettingsModal = lazy(() => import('../settings/SettingsModal'))
const Leaderboard = lazy(() => import('../leaderboard/Leaderboard'))
const MoodCheckIn = lazy(loadMoodCheckIn)
const MeditationModal = lazy(() => import('../mood/MeditationModal'))
const BrainDumpModal = lazy(() => import('../mood/BrainDumpModal'))
const StreakCelebration = lazy(() => import('../modals/StreakCelebration'))
const PostItModal = lazy(() => import('../modals/PostItModal'))
import PostItLayer from './PostItLayer'
import HomeAmbience from './HomeAmbience'
import OverCalorieNotice from './OverCalorieNotice'
import PlantIntro from './PlantIntro'
import { OPEN_SHOP_ITEM_EVENT, USE_SPECIAL_DUST_EVENT } from '../../config/stepChest'
import SpecialDustPouch from './SpecialDustPouch'
import DoubleRewardChip from './DoubleRewardChip'
import { useStepSettlement } from '../../hooks/useStepSettlement'
import { useVideoStallGuard } from '../../hooks/useVideoStallGuard'
import { homeBackgroundSrc } from '../../config/homeBackgrounds'
import { homeSceneById, effectiveHomeBackground } from '../../config/homeScenes'
import HomeSceneRenderer from '../scenery/homeScenes/HomeSceneRenderer'
import { useHomeWeather } from '../../hooks/useHomeWeather'
import { computeCalorieTarget, getOverCalorieStreak, getVisibleRocks, MEALS_CHANGED_EVENT, OVER_CALORIE_STREAK_DAYS } from '../../utils/nutrition'
import { posterOf } from '../../utils/videoPoster'
import PageTour from '../tour/PageTour'
import UserAvatar from '../ui/UserAvatar'
import { hasWateredToday } from '../../services/api/mental.api'
import { tr } from '../../i18n/phrases'
import { formatCompact, formatFull } from '../../utils/compactNumber'
const TreeSummaryModal = lazy(() => import('../tree/TreeSummaryModal'))
// [ใหม่ — ฟีเจอร์สตอรี่] เดิมปุ่มนี้ชื่อ "โพสต์" (📝) เป็น placeholder ล้วนๆ (setInfoAlert
// เฉยๆ) ตอนนี้เปลี่ยนเป็น "สตอรี่" เปิดหน้า Feed/Search/Activity/Profile ภายในตัวเองจริง
const StoryOverlay = lazy(() => import('../story/StoryOverlay'))
// [ใหม่ — ข้อ B] หน้า "เพื่อน" แบบง่ายที่สุด เปิดจากปุ่มมุมขวาล่าง 👥 (คนละหน้ากับ
// FriendsListPanel.tsx ที่อยู่ใน sidebar ของ StoryOverlay)
const FriendsPage = lazy(() => import('../friends/FriendsPage'))

const DAY_MS = 1000 * 60 * 60 * 24
const ALL_MODAL_KEYS = ['quests', 'shop', 'profile', 'settings', 'leaderboard', 'moodCheckin', 'meditation', 'brainDump', 'story', 'friends'] as const

/** วิดีโอพื้นหลังเลื่อนตามฉากต้นไม้กี่เท่า (0 = นิ่ง, 1 = เท่าฉาก) */
const BG_PARALLAX = 0.25

export default function Dashboard() {
  const {
    userData, treeStats, inventoryData, placedItems,
    isLoggedIn, isGuest, setLoggedIn, isLoadingUser,
    streakCelebrationDays, setStreakCelebrationDays,
    handleBuy, handleEquip, handleClaimStreakReward, updateProfile,
    changePassword, deleteAccount,
  } = useUser()

  const {
    questLogs, moodEntries, journalEntries, treeGrowthPulse, hasSoot, completedQuestCount,
    handleToggleQuest, markIncineratorFailed, moodCheckinStatus, questPhotoError, dismissQuestPhotoError,
  } = useProgress()

  const { handleMoodSubmit, earnedBadges, postIts, movePostIt, storePostIt, postItLimitNotice, dismissPostItLimitNotice } = useMental()
  const { isMuted } = useAudio()
  const { t, tv } = useLanguage()

  const {
    settings, modals, leaderboardCollapsed, decorationPositions, activePostIt, anyModalOpen,
    updateSettings, openModal, closeModal, closeAllModals, setLeaderboardCollapsed, updateDecorationPosition,
  } = useUI()

  /* [แก้บั๊ก — ตามที่ระบุ] เข้าสู่ระบบ/สมัครสมาชิกแล้วต้องเข้าหน้า Home ก่อนเสมอ — สถานะป็อปอัพเก็บอยู่ใน
     UIContext (อยู่เหนือทุกหน้า) ออกจากระบบจากหน้าตั้งค่าแล้วค่า settings:true ค้างอยู่ เข้าระบบใหม่เลยเด้ง
     หน้าตั้งค่าขึ้นมาทันที → เข้าหน้า Home ทุกครั้งปิดป็อปอัพที่ค้างทั้งหมดก่อน */
  useEffect(() => { closeAllModals() }, [closeAllModals])

  const [viewingPlayer, setViewingPlayer] = useState<LeaderboardPlayer | null>(null)
  const [showTreeSummary, setShowTreeSummary] = useState(false)
  /** โพสอิทบนต้นไม้ที่กดเปิดอ่านอยู่ */
  const [openPostIt, setOpenPostIt] = useState<PostItData | null>(null)
  const [showTreeStats, setShowTreeStats] = useState(false)
  /** [แก้ตามที่ระบุ] การ์ดต้นไม้เพื่อนเปิด/ปิดได้ — เข้าไปดูต้นไม้เพื่อนแล้ว "ยังไม่ขึ้นการ์ด" (เดิมเด้งขึ้นเอง)
   *  กดปุ่มต้นไม้/แตะต้นไม้ถึงจะเปิด — เก็บ id เพื่อนที่เปิดการ์ดอยู่ (ดูคนใหม่ = เริ่มแบบปิด) */
  const [shownFriendCardId, setShownFriendCardId] = useState<string | null>(null)
  const friendCardOpen = !!viewingPlayer && shownFriendCardId === viewingPlayer.id
  /* [ใหม่ตามที่ระบุ] รดน้ำต้นไม้ให้เพื่อน (วันละครั้ง คล้ายเติมไฟ — utils/friendWater.ts)
     ปุ่มหยดน้ำใต้ปุ่มข้อมูลต้นไม้ → บัวรดน้ำขึ้นเหนือต้นไม้ → แตะบัว = รดน้ำ → หยดน้ำที่ปุ่มกระเซ็นเป็นสีฟ้า
     waterCanFor = id เพื่อนที่เปิดบัวอยู่ (ดูคนใหม่ = บัวปิดเอง) */
  const { isFollowing, toggleFollow, openProfileChecked } = useSocial()
  /* [launch-run-9 Q3] ปุ่ม "ดูโปรไฟล์" บนต้นไม้คนอื่น — เปิดหน้าโปรไฟล์คนอื่นตัวเดิม (OtherProfileView ใน Story)
     ถามสิทธิ์ backend ก่อนทุกครั้ง · ปิด/บล็อก/ไม่พบ = ข้อความสุภาพ ไม่มีข้อมูลใดๆ · กดกลับ = กลับมาต้นไม้ที่ดูอยู่ */
  /** id ต้นไม้ที่เปิดโปรไฟล์มา — ใช้ได้เฉพาะตอนยังดูต้นไม้คนนั้นอยู่ (กลับบ้านแล้ว = หมดผลเอง) */
  const [profileFromTree, setProfileFromTree] = useState<string | null>(null)
  const [profileDenied, setProfileDenied] = useState(false)
  const [profileChecking, setProfileChecking] = useState(false)
  const friendWater = useFriendWater(viewingPlayer?.id ?? null)
  const [waterCanFor, setWaterCanFor] = useState<string | null>(null)
  /** ป็อบอัพกู้คืนหยดน้ำ (id เพื่อน) — หยดน้ำดับแต่ยังกู้คืนได้วันนี้ */
  const [recoverFor, setRecoverFor] = useState<string | null>(null)
  /** เปลี่ยนค่า = เอฟเฟกต์ประกายฟ้า + หยดน้ำเด้ง (รดครบทั้งคู่) */
  const [waterCelebrateKey, setWaterCelebrateKey] = useState(0)
  const waterResultRef = useRef<{ full: boolean; streak: number; reward: { code: string; streak: number } | null }>({ full: false, streak: 0, reward: null })
  /* [แก้ตามที่ระบุ] การ์ดข้อมูลต้นไม้เพื่อนปิดเองเมื่อแตะที่อื่นบนหน้าจอ (ไม่ต้องกดกากบาท) —
     ยกเว้นแตะในการ์ดเอง หรือปุ่มต้นไม้ที่ใช้เปิด/ปิดการ์ด */
  useEffect(() => {
    if (!friendCardOpen || !viewingPlayer) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null
      // แตะในกล่องทัวร์สอนใช้งาน (ข้าม/ถัดไป) ไม่นับว่าแตะนอกการ์ด
      if (target?.closest('.player-tree-card, .dashboard__friend-card-toggle, #react-joyride-portal')) return
      setShownFriendCardId(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [friendCardOpen, viewingPlayer])
  /** [เพิ่มตามที่ระบุ — ปุ่มแจ้งเตือนใหม่] แผงเดียวกับ showTreeStats แต่คนละปุ่ม — ปิดกันเอง
   *  เสมอ (เปิดอันนึงต้องปิดอีกอันเสมอ) กันแผงสองอันซ้อนกันแน่นในคอลัมน์ขวาแคบๆ */
  const [showNotifications, setShowNotifications] = useState(false)
  /** เล่นบัวรดน้ำ (เปลี่ยนค่า = เล่น 1 ครั้ง) — state ในหน้า Home เอง mount ใหม่ = 0 ไม่เล่นซ้ำ */
  const [wateringKey, setWateringKey] = useState(0)
  /** เปิดร้านค้าแล้วโฟกัสไอเทมนี้ทันที (กดไอเทมแลกซื้อจากคลังไอเทม) */
  const [shopFocusItem, setShopFocusItem] = useState<string | null>(null)

  /* ความสูงจริงของแถบคะแนนด้านบน → --hud-h (จอเล็กใช้วางกระดานจัดอันดับ/ปุ่มขวาให้ต่ำกว่าแถบนี้
     ดู Dashboard.css) — วัดใหม่ทุกครั้งที่ขนาดเปลี่ยน เช่น ป้ายขึ้นบรรทัดใหม่บนจอแคบ */
  const hudRef = useRef<HTMLDivElement | null>(null)

  /* [แก้ตามที่ระบุ] ฉากรับต้นกล้าหลังเลือก MBTI — หน้า Home ซ่อนต้นไม้/ปุ่มไว้ก่อน แล้วค่อยปรากฏพร้อมกัน */
  const [introPhase, setIntroPhase] = useState<'play' | 'reveal' | null>(() => {
    try { return sessionStorage.getItem('bloom.plantIntro') === '1' ? 'play' : null } catch { return null }
  })
  const finishIntro = useCallback(() => {
    try { sessionStorage.removeItem('bloom.plantIntro') } catch { /* ไม่เป็นไร */ }
    setIntroPhase(null)
  }, [])

  /* [แก้ตามที่ระบุ] ทานเกินแคลอรี่ที่กำหนดติดต่อกันหลายวัน → ก้อนหินบนพื้นดิน + กรอบข้อความเตือน
     คำนวณจากมื้ออาหารที่บันทึกในเควส "แคลอรี่ตาม BMI" (utils/nutrition.ts) — อัปเดตทันทีที่บันทึกมื้อ */
  const calorieTarget = computeCalorieTarget(userData)
  const [overCalorieStreak, setOverCalorieStreak] = useState(() => getOverCalorieStreak(userData.id, calorieTarget))
  /** ก้อนหินจากการทานเกินเป้าติดกัน (utils/nutrition.ts → getVisibleRocks) */
  const [visibleRocks, setVisibleRocks] = useState(() => getVisibleRocks(userData.id, calorieTarget))
  useEffect(() => {
    const refresh = () => {
      setOverCalorieStreak(getOverCalorieStreak(userData.id, calorieTarget))
      setVisibleRocks(getVisibleRocks(userData.id, calorieTarget))
    }
    refresh()
    window.addEventListener(MEALS_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(MEALS_CHANGED_EVENT, refresh)
  }, [userData.id, calorieTarget])
  const showOverCalorie = overCalorieStreak >= OVER_CALORIE_STREAK_DAYS && visibleRocks > 0
  useEffect(() => {
    const el = hudRef.current
    if (!el) return
    const root = document.documentElement
    const apply = () => root.style.setProperty('--hud-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    return () => { observer.disconnect(); root.style.removeProperty('--hud-h') }
    // แถบคะแนนแสดงเฉพาะบางสถานะ (ไม่แสดงตอนดูต้นไม้เพื่อน/ยังไม่ล็อกอิน) — วัดใหม่เมื่อมันโผล่กลับมา
  }, [viewingPlayer, isLoggedIn, isGuest])
  /* [launch-run-4 H5] ความกว้างจริงของคอลัมน์ปุ่มขวาบน (ตั้งค่า/กระดิ่ง/ฯลฯ) → --right-cluster-w
     โทสต์ข่าวเพื่อน ("เลื่อนเป็นอันดับ…") บนจอแคบเว้นที่ด้านขวาเท่านี้ ไม่ทับปุ่มควบคุมอีก */
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.dashboard__right-cluster')
    if (!el) return
    const root = document.documentElement
    const apply = () => {
      const r = el.getBoundingClientRect()
      root.style.setProperty('--right-cluster-w', `${Math.round(Math.max(0, window.innerWidth - r.left))}px`)
    }
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    window.addEventListener('resize', apply)
    return () => { observer.disconnect(); window.removeEventListener('resize', apply); root.style.removeProperty('--right-cluster-w') }
  }, [viewingPlayer, isLoggedIn, isGuest])

  /* [แก้ตามที่ระบุ — เปิดเควสไม่ลื่น] โหลดโค้ดของแผงหลัก (เควส/ร้านค้า/โปรไฟล์/เช็คอินอารมณ์)
     ล่วงหน้าตอนหน้า Home ว่าง — กดเปิดครั้งแรกจะขึ้นทันทีพร้อมกันทั้งหน้า ไม่มีช่วงจอว่าง
     (Suspense fallback) ระหว่างรอดาวน์โหลดโค้ดแล้วค่อยเด้งเนื้อหาตามมาทีหลัง */
  useEffect(() => {
    const warm = () => {
      void loadQuestSection(); void loadMoodCheckIn(); void loadShopSection(); void loadProfilePage()
      // [แก้ตามที่ระบุ — เควสก้าวเปิดทันที] เตรียมภาพแผนที่ของทริปปัจจุบัน (หรือการ์ดเลือกแผนที่) ไว้ก่อนแตะ
      void import('../quest/games/physical/stepQuestWarmup').then((m) => m.warmStepQuest())
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm)
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(warm, 1200)
    return () => window.clearTimeout(id)
  }, [])

  /* [แก้ตามที่ระบุ] แตะตรงไหนก็ได้นอกแผงขวา (เช่น กดต้นไม้แล้วข้อมูล MBTI เด้งขึ้นมา) → ปิดแผง
     ข้อมูลต้นไม้/แจ้งเตือนอัตโนมัติ — ยกเว้นแตะในคอลัมน์ขวาเอง (ปุ่ม/ตัวแผง) และในแผงแบบเต็มจอ */
  useEffect(() => {
    if (!showTreeStats && !showNotifications) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null
      // แตะในกล่องทัวร์สอนใช้งาน (ข้าม/ถัดไป) ไม่นับว่าแตะนอกแผง — เดิมกดข้ามทัวร์แล้วแผงปิดตามไปด้วย
      if (target?.closest('.dashboard__right-cluster, .tree-of-life__tooltip-screen, #react-joyride-portal')) return
      setShowTreeStats(false)
      setShowNotifications(false)
    }
    // [launch-run-7 N3] Esc ปิดแผงได้ด้วย (ผู้ใช้คีย์บอร์ด) — ยกเว้นมีป๊อปอัพแบบ modal เปิดทับอยู่ (ให้ Esc ปิดตัวบนสุดก่อน)
    // โฟกัสยังอยู่ที่ปุ่มที่เปิดแผง (แผงไม่ได้ดึงโฟกัสไป)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[aria-modal="true"], [role="dialog"], [role="alertdialog"]')) return
      setShowTreeStats(false)
      setShowNotifications(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [showTreeStats, showNotifications])
  // ฟีดเลเวลอัป/ทำเควส/ปลดล็อกไอเทมของคนที่เราติดตาม — poll ทุก 15 วิ เฉพาะผู้ใช้ที่ล็อกอินจริง (guest ไม่มีคนติดตาม)
  // toast ข่าวเพื่อนทีละอัน ข้างกระดานจัดอันดับ (ไม่เก็บลงแผงแจ้งเตือน 🔔)
  const progressFeed = useProgressFeed(isLoggedIn && !isGuest, userData.id || null)
  const { items: notificationItems, unreadCount: unreadNotifCount, markAllSeen: markNotificationsSeen, markRead: markNotificationRead, unreadChatCount } = useNotifications()
  /** พาไปเปิดโพสต์ที่เกี่ยวข้องใน Story ตอนกดแจ้งเตือนไลค์/คอมเมนต์/แชร์ — ส่งต่อเป็น
   *  initialPostId ของ StoryOverlay (ดู handleOpenNotificationPost ด้านล่าง) */
  const [storyInitialPostId, setStoryInitialPostId] = useState<string | null>(null)
  /** [launch-run-10 R2] กดแจ้งเตือนแชท → เปิด Story ที่ห้องแชทนั้น */
  const [storyInitialChat, setStoryInitialChat] = useState<{ id: string; name: string } | null>(null)
  const [questsInitialTab, setQuestsInitialTab] = useState<QuestTabId>('knowledge')
  /** เควสที่ต้องเปิดหน้าเล่นทันทีตอนเปิดหน้าเควส (มาจากแจ้งเตือน) — เปิดทางอื่นจะล้างทิ้ง */
  const [questsInitialQuest, setQuestsInitialQuest] = useState<{ code: string; key: number } | null>(null)
  /** [ใหม่ — ฟีเจอร์สตอรี่ ข้อ 5] ให้ปุ่ม "แก้ไขโปรไฟล์" ในหน้าโปรไฟล์ Story เปิด SettingsModal
   *  ตรงไปที่หน้าย่อย "ตั้งค่าโปรไฟล์" เลย — reset กลับเป็น null ทุกครั้งที่เปิด Settings
   *  จากทางอื่น (ปุ่มเฟืองปกติ) กันค้างจากรอบก่อนแล้วเด้งผิดหน้าโดยไม่ได้ตั้งใจ */
  const [settingsInitialSubModal, setSettingsInitialSubModal] = useState<'profile' | null>(null)
  /** ข้อความแจ้งผลปุ่มแชร์ (เช่น copy link fallback ตอนเบราว์เซอร์ไม่รองรับ navigator.share) */
  const [infoAlert, setInfoAlert] = useState<string | null>(null)

  /** กดปุ่มหยดน้ำ: วันนี้รดแล้ว = แจ้งเฉยๆ · ดับ (กู้คืนได้) = ป็อบอัพกู้คืน · ไม่งั้นเปิด/ปิดบัวรดน้ำ */
  /** รดน้ำได้เมื่อเราติดตามเขาแล้ว — ไม่ต้องรอเขาติดตามกลับ */
  const canWaterViewing = !!viewingPlayer && isFollowing(viewingPlayer.id)
  const handleFriendWaterButton = () => {
    if (!viewingPlayer) return
    const s = friendWater.summary
    if (s?.wateredToday) {
      setInfoAlert(s.friendWateredToday
        ? t('home.water.bothDoneToday')
        : tv('home.water.waitFriend', { name: viewingPlayer.username }))
      return
    }
    if (s?.status === 'broken') { setRecoverFor(viewingPlayer.id); return }
    setWaterCanFor((id) => (id === viewingPlayer.id ? null : viewingPlayer.id))
  }
  /** กู้คืน = รดน้ำตามปกติของวันนี้ (เปิดบัวรดน้ำ) */
  const handleRecoverWater = () => {
    if (!viewingPlayer) return
    setRecoverFor(null)
    setWaterCanFor(viewingPlayer.id)
  }
  /** ยังไม่เป็นเพื่อน → ติดตาม (เป็นเพื่อนเมื่อเขาติดตามกลับ) */
  const handleAddFriend = () => {
    if (!viewingPlayer) return
    toggleFollow(viewingPlayer.id)
    setInfoAlert(tv('home.friendAdded', { name: viewingPlayer.username }))
  }
  const handleFriendPour = async (): Promise<boolean> => {
    try {
      const result = await friendWater.water()
      waterResultRef.current = {
        full: result.summary.status === 'full',
        streak: result.summary.streak,
        reward: result.rewardCardItemCode ? { code: result.rewardCardItemCode, streak: result.summary.streak } : null,
      }
      return true
    } catch (err) {
      setInfoAlert(err instanceof Error && err.message ? err.message : t('home.water.failed'))
      return false
    }
  }
  const handleFriendPourDone = (poured: boolean) => {
    setWaterCanFor(null)
    if (!poured) return
    const { full, streak, reward } = waterResultRef.current
    waterResultRef.current = { full: false, streak: 0, reward: null }
    if (full) setWaterCelebrateKey((k) => k + 1)
    // [แก้ตามที่ระบุ] บอกผลทุกครั้งหลังรด — เดิมรดสำเร็จแล้วเงียบ เห็นแค่สีหยดน้ำเปลี่ยน ผู้ใช้ไม่แน่ใจว่ารดแล้ว
    const name = viewingPlayer?.username ?? t('home.friendFallback')
    if (reward) setInfoAlert(tv('home.water.reward', { streak: reward.streak, card: exchangeCardLabel(reward.code) }))
    else if (full) setInfoAlert(tv('home.water.bothDone', { streak }))
    else setInfoAlert(tv('home.water.sent', { name }))
  }

  const videoRef = useRef<HTMLVideoElement | null>(null)
  // [แก้ตามที่ระบุ] วิดีโอพื้นหลังเลือกได้ในการตั้งค่า (เดิมชี้ไฟล์ hero-waterfall.mp4 ที่ถูกลบไปแล้ว → พื้นหลังไม่ขึ้น)
  // [แก้ตามที่ระบุ] ฉากที่เลือกไว้แต่ยังล็อก (เลเวลไม่ถึง) → ใช้ฉาก 1 จนกว่าจะปลดล็อก
  const homeBgId = effectiveHomeBackground(settings.homeBackground, userData.level)
  const bgSrc = homeBackgroundSrc(homeBgId)
  const bgVideo = useVideoStallGuard(videoRef, bgSrc)
  /** [ใหม่ — อนุมัติแล้ว] ฉากพื้นหลังที่วาดด้วยโค้ด (ฉาก 3-5) — มีค่า = ใช้แทนวิดีโอ (ทั้งหน้า Home และหน้าดูต้นไม้เพื่อน) */
  const codeScene = homeSceneById(homeBgId)
  const homeWeather = useHomeWeather()
  /** ค่าเลื่อนฉากตามการลากต้นไม้ — ตัวเรนเดอร์อ่านทุกเฟรม (ไม่ re-render ทั้งหน้า) */
  const scenePanRef = useRef(0)

  /* ลากฉากต้นไม้ซ้าย-ขวา → วิดีโอพื้นหลังเลื่อนตามช้ากว่า (BG_PARALLAX เท่า) ให้รู้สึกว่าฉากหลังอยู่ไกล
     วิดีโอกว้างขึ้นเท่าระยะที่ต้องเลื่อน (ไม่เห็นขอบว่าง) — ใส่ style ตรงที่ DOM ไม่ re-render ทั้งหน้า */
  const handleTreePan = useCallback((pan: number, range: number) => {
    // ฉากวาดด้วยโค้ด: เลื่อนตามต้นไม้ช้ากว่า (ชั้นไกลช้า ชั้นหญ้าใกล้เร็ว — พารัลแลกซ์ในตัวเรนเดอร์)
    scenePanRef.current = -pan * 0.35
    const v = videoRef.current
    if (!v) return
    const extra = range * BG_PARALLAX
    v.style.left = `${-extra / 2}px`
    v.style.width = `calc(100% + ${extra}px)`
    v.style.transform = `translate3d(${(pan + range / 2) * BG_PARALLAX}px, 0, 0)`
  }, [])
  /** [ใหม่ — ข้อ C] ครอบเฉพาะ "ต้นไม้ของตัวเอง" (ไม่รวม HUD/ปุ่ม) — ให้แชร์เป็นรูปได้เฉพาะ
   *  ต้นไม้จริงๆ ไม่ใช่ทั้งหน้าจอ ดู handleShare ด้านล่าง */
  const treeCaptureRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  // [หมายเหตุ react-hooks/purity] Date.now() ในนี้จำเป็นต้องอ่าน "เวลาปัจจุบันจริง" เทียบกับ
  // เวลาที่สุ่มไพ่ล่าสุด ไม่ใช่ค่าคงที่ที่ derive จาก questLogs ได้เพียวๆ — ยังตรึงด้วย useMemo
  // ตาม questLogs เหมือนเดิม เพื่อไม่ให้คำนวณซ้ำทุก render
  const daysSinceLastOracle = useMemo(() => {
    let latest = 0
    for (const log of questLogs) {
      if (log.quest?.code !== 'ment-oracle-activation') continue
      if (log.status !== 'COMPLETED' || !log.completedAt) continue
      const t = new Date(log.completedAt).getTime()
      if (t > latest) latest = t
    }
    // eslint-disable-next-line react-hooks/purity
    return latest === 0 ? null : Math.floor((Date.now() - latest) / DAY_MS)
  }, [questLogs])

  /* [ใหม่ — ตามที่ระบุรอบนี้] "state overlay" (healthy/wilting/dying) ของต้นไม้ต้องใช้จำนวน
     วันที่ไม่ได้ทำเควสสำเร็จ "ต่อหมวด" — ระบบนี้ไม่เคยมีมาก่อน (ตรวจโค้ดจริงแล้ว มีแค่
     daysSinceLastOracle ด้านบนซึ่งผูกกับเควสเดียวเจาะจง) จึง generalize เป็นฟังก์ชันเดียว
     ใช้ pattern เดียวกับ daysSinceLastOracle เป๊ะ แต่หาต่อ "หมวดเควส" แทน "quest code เดียว" */
  const daysSinceLastQuestByCategory = useMemo(() => {
    const latestByCategory: Partial<Record<QuestCategory, number>> = {}
    for (const log of questLogs) {
      const category = log.quest?.category
      if (!category || log.status !== 'COMPLETED' || !log.completedAt) continue
      const t = new Date(log.completedAt).getTime()
      if (!latestByCategory[category] || t > latestByCategory[category]!) latestByCategory[category] = t
    }
    const toDays = (t: number | undefined) => (t === undefined ? null : Math.floor((now - t) / DAY_MS))
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now()
    return {
      EMOTION: toDays(latestByCategory.EMOTION),
      HEALTH: toDays(latestByCategory.HEALTH),
      // [แก้ตามที่ระบุ] ลำต้น/กิ่งเหี่ยวตามจำนวนวันที่ไม่ได้ทำเควสการเรียนรู้ (เกณฑ์ 5/10 วันเดียวกับส่วนอื่น)
      KNOWLEDGE: toDays(latestByCategory.KNOWLEDGE),
    }
  }, [questLogs])

  /* [ใหม่ — ตามที่ระบุรอบนี้ ข้อ 8] ป๊อปอัพแจ้งเลื่อนอันดับ — เก็บ "อันดับก่อนหน้า" ไว้ใน
     localStorage (client state ล้วนๆ ไม่ใช่ข้อมูล backend — ตรงตาม convention ของ
     usePersistentState) เทียบกับอันดับปัจจุบันที่ LeaderboardPanel คำนวณจริงแล้วส่งขึ้นมา
     ผ่าน onMyRankChange ทุกครั้งที่ leaderboard คำนวณใหม่ (ดู handleMyRankChange ด้านล่าง) */
  /* [launch-run-2] เก็บคู่กับ userId — เดิมเก็บแค่ตัวเลข สลับบัญชีในเครื่องเดียวกันแล้วเอาอันดับของอีกคนมาเทียบ
     (ค่าเก่าที่เป็นตัวเลขล้วนถือว่า "ยังไม่มีข้อมูล" ไม่เด้ง popup) */
  const [lastKnownRankRaw, setLastKnownRank] = usePersistentState<{ userId: string; rank: number } | number | null>('last-known-rank', null)
  const lastKnownRank = lastKnownRankRaw && typeof lastKnownRankRaw === 'object' && lastKnownRankRaw.userId === userData.id
    ? lastKnownRankRaw.rank : null
  const [rankUpInfo, setRankUpInfo] = useState<{ from: number; to: number } | null>(null)

  const handleMyRankChange = (rank: number) => {
    if (!userData.id) return
    // อันดับดีขึ้น (เลขน้อยลง) เทียบกับครั้งก่อน และไม่ใช่ครั้งแรกที่ยังไม่เคยมีข้อมูลเก่า
    // (lastKnownRank === null) → เปิด popup แจ้ง
    if (lastKnownRank !== null && rank < lastKnownRank) {
      setRankUpInfo({ from: lastKnownRank, to: rank })
    }
    if (rank !== lastKnownRank) {
      setLastKnownRank({ userId: userData.id, rank })
    }
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const sync = () => {
      const shouldPause = anyModalOpen || document.hidden || reducedMotion
      if (shouldPause) video.pause()
      else video.play().catch(() => {})
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [anyModalOpen, reducedMotion, bgSrc, bgVideo.failed])

  // โหมด live รับรางวัลไม่ได้ (ปุ่มถูกซ่อน) ไอเทมจึงไม่มีวันเข้าคลัง — จำว่าโชว์ streak นี้ไปแล้ว
  // ไม่งั้นทุกครั้งที่ inventoryData โหลดใหม่ ป๊อปอัปจะเด้งซ้ำหลังผู้ใช้กดปิด
  const shownLiveStreakCelebrationRef = useRef<number | null>(null)
  useEffect(() => {
    const days = userData.streak
    if (days !== 7 && days !== 30) return
    if (!isMockMode()) {
      if (shownLiveStreakCelebrationRef.current === days) return
      shownLiveStreakCelebrationRef.current = days
      setStreakCelebrationDays(days)
      return
    }
    const rewardItem = days === 7 ? 'golden-crown' : 'glowing-butterfly'
    if (!inventoryData.some((i) => i.shopItemId === rewardItem)) {
      setStreakCelebrationDays(days)
    }
  }, [userData.streak, inventoryData, setStreakCelebrationDays])

  /** [แก้บั๊ก] ปุ่มหลักของ ActionMenuBar (เควส/ร้านค้า/ไอเทม/ตั้งค่า) ต้องเปิดทีละแผงเดียว
   *  เดิม openModal() แค่ตั้ง flag ของ key นั้นเป็น true เฉยๆ ไม่ได้ปิด flag อื่นที่ค้างอยู่
   *  เช่น เปิดร้านค้าอยู่แล้วกด "เควส" จะได้ shop:true และ quests:true พร้อมกัน ทำให้เห็น
   *  เนื้อหาเก่า (ร้านค้า) ค้างอยู่หลังเมนูลอย — ฟังก์ชันนี้ปิด "แผงหลัก" อื่นทั้งหมดก่อนเปิด
   *  แผงใหม่เสมอ (ไม่แตะ moodCheckin/meditation/brainDump/leaderboard เพราะพวกนั้นตั้งใจ
   *  ให้เด้งซ้อนทับแผงหลักได้ เช่น เช็คอินอารมณ์ที่เด้งจากกลางหน้าเควส) */
  const MAIN_PANEL_KEYS = ['quests', 'shop', 'profile', 'settings', 'story', 'friends'] as const
  const openMainPanel = (key: typeof MAIN_PANEL_KEYS[number]) => {
    MAIN_PANEL_KEYS.forEach((k) => { if (k !== key) closeModal(k) })
    openModal(key)
    setQuestsInitialQuest(null)
  }

  const handleOpenOracleFromTooltip = () => {
    setQuestsInitialTab('mental')
    openMainPanel('quests')
  }

  const handleOpenQuestCategory = (tab: QuestTabId) => {
    setQuestsInitialTab(tab)
    openMainPanel('quests')
  }

  /** [เพิ่มตามที่ระบุ] กดแจ้งเตือนเควส (ปลดล็อกใหม่/ทำสำเร็จวันนี้) → เปิดหมวดที่เกี่ยวข้อง
   *  reuse handleOpenQuestCategory ตัวเดียวกับที่ oracle-nudge ใช้อยู่แล้ว */
  const handleOpenNotificationQuest = (tab: QuestTabId, questCode?: string) => {
    setShowNotifications(false)
    handleOpenQuestCategory(tab)
    // [แก้ตามที่ระบุ] แจ้งเตือนของเควสไหน → เปิดหน้าเล่นเควสนั้นเลย
    if (questCode) setQuestsInitialQuest({ code: questCode, key: Date.now() })
  }

  /** [เพิ่มตามที่ระบุ] กดแจ้งเตือนไลค์/คอมเมนต์/แชร์ → เปิด Story ไปที่โพสต์นั้นตรงๆ */
  const handleOpenNotificationPost = (postId: string) => {
    setShowNotifications(false)
    setStoryInitialPostId(postId)
    openMainPanel('story')
  }

  /** [launch-run-10 R2] แจ้งเตือนติดตาม/ติดตามกลับ → โปรไฟล์คนนั้น (โปรไฟล์ปิด/บล็อก = ป็อปอัพเดิม ไม่เปิด) */
  const handleOpenNotificationProfile = async (userId: string, name: string) => {
    setShowNotifications(false)
    const access = await openProfileChecked(userId, name)
    if (access === 'denied') { setProfileDenied(true); return }
    setStoryInitialPostId(null)
    setStoryInitialChat(null)
    openMainPanel('story')
  }
  /** [launch-run-10 R2] แจ้งเตือนแชท → ห้องแชทนั้น */
  const handleOpenNotificationChat = (friendId: string, name: string) => {
    setShowNotifications(false)
    setStoryInitialPostId(null)
    setStoryInitialChat({ id: friendId, name })
    openMainPanel('story')
  }

  /** ปุ่ม "หน้าแรก" ใน Liquid Nav — ปิดทุกโมดัลที่เปิดอยู่ กลับมาที่ต้นไม้เต็มจอ */
  const handleGoHome = () => {
    ALL_MODAL_KEYS.forEach((key) => closeModal(key))
    setShowTreeStats(false)
    setShowNotifications(false)
    setStoryInitialPostId(null)
    setViewingPlayer(null)
    setProfileFromTree(null)
  }

  /** [ใหม่ — ฟีเจอร์สตอรี่ ข้อ 15] ปุ่ม "ดูต้นไม้" ในหน้าโปรไฟล์ Story (ทั้งของตัวเองและคนอื่น)
   *  — reuse viewingPlayer pattern เดิมของหน้าจัดอันดับเป๊ะ ปิด Story overlay ก่อนเสมอเพราะ
   *  ต้นไม้อยู่ชั้นล่างสุด (z-index 500 ของ Story ครอบทับอยู่) ไม่งั้นเห็นแต่ Story ค้างอยู่
   *  player = null หมายถึง "ต้นไม้ตัวเอง" (ค่าเริ่มต้นของ Dashboard เมื่อ viewingPlayer ว่าง) */
  const handleViewTreeFromStory = (player: LeaderboardPlayer | null) => {
    closeModal('story')
    setProfileFromTree(null)
    setViewingPlayer(player)
  }

  const handleViewProfileFromTree = async () => {
    if (!viewingPlayer || profileChecking) return
    setProfileChecking(true)
    const access = await openProfileChecked(viewingPlayer.id, viewingPlayer.username)
    setProfileChecking(false)
    if (access === 'denied') { setProfileDenied(true); return }
    setStoryInitialPostId(null)
    setProfileFromTree(viewingPlayer.id)
    openMainPanel('story')
  }


  /** [ใหม่ — ข้อ B] คลิกแถวในหน้า "เพื่อน" (มุมขวาล่าง) — reuse viewingPlayer pattern เป๊ะ
   *  เดียวกับ handleViewTreeFromStory ด้านบน แค่ปิด modal 'friends' แทน 'story' */
  const handleViewFriendFromPage = (player: LeaderboardPlayer) => {
    closeModal('friends')
    setViewingPlayer(player)
  }

  /** [ใหม่ — ฟีเจอร์สตอรี่ ข้อ 5] เปิด SettingsModal ตรงไปที่หน้าย่อยโปรไฟล์ จากปุ่ม
   *  "แก้ไขโปรไฟล์" ในหน้าโปรไฟล์ Story — ใช้ openMainPanel เหมือนแผงหลักอื่นๆ ทุกจุด (ปิด
   *  Story ก่อนเปิด Settings) เพราะทั้งสองแผงใช้ z-index ชั้นเดียวกัน (.dashboard__modal-layer)
   *  ถ้าเปิดซ้อนกันโดยไม่ปิดอันเดิม จะวางซ้อนกันตามลำดับ DOM แทนที่จะมีอันใดลอยทับอันไหนจริง */
  const handleOpenProfileSettingsFromStory = () => {
    setSettingsInitialSubModal('profile')
    openMainPanel('settings')
  }

  /** [launch-run-9 Q1] ปุ่มแชร์มุมขวาล่าง — สร้างภาพแชร์เองบน canvas นอกจอ (utils/shareTreeImage.ts)
   *  เดิมใช้ html-to-image ถ่ายกล่องต้นไม้ → ฉากท้องฟ้า (วิดีโอ) อยู่นอกกล่อง ภาพ ~75% โปร่งใส = ขาว
   *  และ iOS Safari มักวาด canvas ใน SVG foreignObject ไม่ติด = ขาวทั้งภาพ
   *  ตอนนี้: วาดฉาก + ต้นไม้ด้วยตัววาดเดียวกับหน้าแรก → ตรวจภาพว่าง (ลองใหม่ 1 ครั้ง)
   *  → แชร์ไฟล์ (canShare) → ดาวน์โหลด → แจ้งผล · ยกเลิก share sheet ไม่ถือเป็น error */
  const { settings: appSettings } = useAppContext()
  const sharingRef = useRef(false)
  const handleShare = async () => {
    if (sharingRef.current) return
    sharingRef.current = true
    try {
      const model = buildTreeModel({
        mbtiType: userData.mbtiType as MbtiType,
        trunkBranchLevel: treeStats.trunkBranchLevel,
        leafFlowerLevel: treeStats.leafFlowerLevel,
        compact: false,
        userSeed: userData.id || null,
      })
      // ความแห้งของดิน + [launch-run-10 D9-06] ต้นไม้เหี่ยว: คิดแบบเดียวกับ TreeOfLife เป๊ะ (โหมดปกติไม่มีทั้งคู่)
      // ไม่ใส่เอฟเฟกต์อื่น (คราบเขม่า/ก้อนหิน/ฟิลเตอร์ความเสี่ยงสุขภาพจิต) ตามที่ผู้ใช้ตัดสิน
      const strict = appSettings.strictMode
      const dryness = isNewGround ? 0 : groundDryness(strict ? daysSinceLastQuestByCategory.HEALTH : null)
      const leafPhase = toHealthPhase(strict ? daysSinceLastQuestByCategory.EMOTION : null)
      const trunkPhase = toHealthPhase(strict ? daysSinceLastQuestByCategory.KNOWLEDGE : null)
      const blob = await createTreeShareBlob({
        model,
        grassSoilLevel: treeStats.grassSoilLevel,
        dryness,
        bareGround: isNewGround,
        dark: document.documentElement.getAttribute('data-theme') === 'dark',
        caption: t('home.share.caption'),
        displayName: shareDisplayName(userData.username),
        branchFilter: TRUNK_HEALTH_FILTER[trunkPhase],
        foliageFilter: LEAF_HEALTH_FILTER[leafPhase],
        foliageOpacity: leafPhase === 'dying' ? LEAF_DYING_OPACITY : 1,
      })
      if (!blob) { setInfoAlert(t('home.share.failed')); return }
      const outcome = await deliverShareImage(blob, { title: 'ARBOR HORIZON', text: t('home.share.text'), fileName: 'arbor-horizon-tree.png' })
      if (outcome === 'downloaded') setInfoAlert(t('home.share.downloaded'))
      else if (outcome === 'failed') setInfoAlert(t('home.share.unsupported'))
    } finally {
      sharingRef.current = false
    }
  }

  /** [ใหม่] แปลงคะแนนสะสม 3 หมวดของ "คนอื่น" เป็น level ต้นไม้ — สูตรเดียวกับ backend
   *  (utils/progression.ts → calculateVisualLevel, 50 คะแนนต่อ 1 level สูงสุดระดับ 100) */
  const viewingTreeStats = viewingPlayer ? {
    trunkBranchLevel: calculateVisualLevel(viewingPlayer.knowledgeStack),
    leafFlowerLevel: calculateVisualLevel(viewingPlayer.emotionStack),
    grassSoilLevel: calculateVisualLevel(viewingPlayer.healthStack),
  } : null

  const expIntoLevel = userData.exp % EXP_PER_LEVEL
  // กลับมาเห็นหน้า Home (ไม่มีหน้าเควส/ป็อปอัปบัง) หลังได้หยดน้ำใหม่ → บัวรดน้ำครั้งเดียว แล้วล้างธง
  const homeVisible = !anyModalOpen && !introPhase && !viewingPlayer && isLoggedIn
  /** [แก้ตามที่ระบุ] โหมด "ดูต้นไม้ของฉัน" — เหลือแค่ต้นไม้ + พื้นดิน + พื้นหลัง และปุ่มกลับมุมซ้ายบน
   *  (ไม่มี HUD / ตารางจัดอันดับ / ปุ่มลอย / ActionMenuBar) */
  const [treeOnlyView, setTreeOnlyView] = useState(false)
  /** ซ่อน UI ทั้งหมดของหน้า Home ตอนดูต้นไม้เพื่อน หรือโหมดดูต้นไม้ของฉัน */
  const hideHomeChrome = !!viewingPlayer || treeOnlyView
  useEffect(() => {
    if (!homeVisible) return
    const id = window.setTimeout(() => { if (takeNewWaterDrop(userData.id)) setWateringKey((k) => k + 1) }, 400)
    return () => window.clearTimeout(id)
  }, [homeVisible, userData.id])
  /* [แก้ตามที่ระบุ] หน้า Home เลื่อนขึ้นลงได้ (เลื่อนลงเห็นชั้นดินด้านล่างเพิ่ม) — ฉากแรกยังเป็นแบบเดิม
     ไปหน้าอื่น/ดูต้นไม้เพื่อน แล้วกลับมา → ฉากแรกเสมอ: เลื่อนกลับบนสุด + ต้นไม้กึ่งกลางจอ (homeSceneKey) */
  const treeLayerRef = useRef<HTMLDivElement | null>(null)
  const homeSceneKey = `${homeVisible ? 'home' : 'away'}-${viewingPlayer?.id ?? 'me'}`
  /* [แก้ตามที่ระบุ] พื้นหลังวิดีโอ/ภาพนิ่งอยู่กับที่ ไม่ขยับตามการเลื่อน — เลื่อนเฉพาะฉากต้นไม้ + ชั้นดิน */
  useEffect(() => {
    if (treeLayerRef.current) treeLayerRef.current.scrollTop = 0
  }, [homeSceneKey])
  // เปิดแอป/กลับมาที่แอป → ปิดรอบเควสก้าวของวันก่อนหน้าที่ยังไม่ได้รับ (ตัดรอบเที่ยงคืนเวลาไทย)
  useStepSettlement(isLoggedIn && !introPhase)
  // เควสแคลอรี่: 18:00 แล้วกินครบเป้า → นับสำเร็จให้อัตโนมัติ + หน้าจอรับรางวัล
  const calorieReward = useCalorieGoalReward(isLoggedIn && !introPhase && !viewingPlayer)
  // ปุ่ม "แลกซื้อ" ในป็อปอัปการ์ดจากหีบสมบัติ (เควสก้าว) → ปิดหน้าเควส เปิดร้านที่ป็อปอัปสินค้านั้นทันที
  useEffect(() => {
    const onOpenShopItem = (e: Event) => {
      const code = (e as CustomEvent<string>).detail
      if (!code) return
      setShopFocusItem(code)
      closeModal('quests')
      setQuestsInitialQuest(null)
      openModal('shop')
    }
    window.addEventListener(OPEN_SHOP_ITEM_EVENT, onOpenShopItem)
    return () => window.removeEventListener(OPEN_SHOP_ITEM_EVENT, onOpenShopItem)
  }, [closeModal, openModal])
  // [แก้ตามที่ระบุ] ปุ่ม "ใช้" ผงพิเศษในคลังไอเทม → ปิดทุกหน้าที่เปิดอยู่ กลับหน้า Home แล้วโชว์ถุงสีม่วง
  const [showDustPouch, setShowDustPouch] = useState(false)
  useEffect(() => {
    const onUseDust = () => {
      ALL_MODAL_KEYS.forEach((key) => closeModal(key))
      setViewingPlayer(null)
      setShowDustPouch(true)
    }
    window.addEventListener(USE_SPECIAL_DUST_EVENT, onUseDust)
    return () => window.removeEventListener(USE_SPECIAL_DUST_EVENT, onUseDust)
  }, [closeModal, setViewingPlayer])
  // [แก้ตามที่ระบุ] รับรางวัลหยดน้ำ → ปิดทุกหน้า กลับหน้า Home แล้วเล่นบัวรดน้ำต้นไม้ทันที
  // (ล้างธงหยดน้ำใหม่ด้วย — effect homeVisible ด้านบนจะได้ไม่เล่นซ้ำอีกรอบ)
  useEffect(() => {
    let timer = 0
    const onWatering = () => {
      ALL_MODAL_KEYS.forEach((key) => closeModal(key))
      setViewingPlayer(null)
      takeNewWaterDrop(userData.id)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setWateringKey((k) => k + 1), 450)
    }
    window.addEventListener(HOME_WATERING_EVENT, onWatering)
    return () => { window.removeEventListener(HOME_WATERING_EVENT, onWatering); window.clearTimeout(timer) }
  }, [closeModal, setViewingPlayer, userData.id])
  /** ผู้ใช้ใหม่ที่ยังไม่เคยได้คะแนนสุขภาพกาย — พื้นเขียวเรียบ ไม่มีหญ้า/ดอก (ทำเควสสุขภาพแล้วค่อยงอก) */
  const isNewGround = userData.healthStack <= 0

  /** [แก้ตามที่ระบุ] ไอคอนที่ไฮไลต์ใน ActionMenuBar ต้องอิงจาก modal ที่เปิดอยู่จริงเสมอ —
   *  ไม่ว่าจะถูกเปิดจากปุ่มไหนก็ตาม (กันปัญหาไอคอนค้าง/ไม่ตรงกับหน้าจอที่เห็นจริง)
   *  [แก้ตามที่ระบุ] ตัดกิ่ง 'settings' ออก — ตั้งค่าไม่ได้อยู่ใน ActionMenuBar (4 ปุ่ม) อีกต่อไป
   *  เปิดจากปุ่มตั้งค่าในคลัสเตอร์ปุ่มลอยขวา (ใต้ปุ่มสถานะต้นไม้) แทน ไม่มีไอคอนในแถบล่างให้ไฮไลต์
   *  (ตกไปที่ 'home' ตามค่าเริ่มต้น) */
  const activeNavKey: NavKey = modals.quests
    ? 'quests'
    : modals.shop
      ? 'shop'
      : modals.profile
        ? 'profile'
        : modals.story
          ? 'story'
          : 'home'

  return (
    <div className={`dashboard${introPhase === 'play' ? ' dashboard--intro' : introPhase === 'reveal' ? ' dashboard--intro-reveal' : ''}`}>
      {/* นัดทบทวน "แคปซูลเวลา" ที่ถึงเวลาแล้ว — เด้งทันทีหลังล็อกอิน (เฉพาะบัญชีจริง ไม่ใช่ guest) */}
      <CardDropPopup />
      {/* ทัวร์หน้า Home — รอฉากรับต้นกล้า (PlantIntro) และโมดัลทุกตัวปิดก่อน ไม่ไปทับกัน */}
      <PageTour tourId="home" enabled={!introPhase && !anyModalOpen && !hideHomeChrome} delayMs={1200} />
      <LearningGiftPopup />
      {showDustPouch && <SpecialDustPouch onClose={() => setShowDustPouch(false)} />}
      {calorieReward.rewarded && (
        <RewardBurst
          key={calorieReward.rewarded.key}
          onClose={calorieReward.dismiss}
          items={[
            { key: 'coins', image: BADGE_ICONS.coins, amount: `+${calorieReward.rewarded.coins}`, label: t('common.coins') },
            { key: 'exp', image: BADGE_ICONS.exp, amount: `+${calorieReward.rewarded.exp}`, label: 'EXP' },
          ]}
        />
      )}
      <TimeCapsuleReminder userId={userData.id} enabled={!introPhase && isLoggedIn && !isGuest && !viewingPlayer} />
      {!introPhase && <ProgressFeedToasts current={progressFeed.current} onDismiss={progressFeed.dismiss} soundEnabled={settings.soundEnabled && !isMuted} />}
      {introPhase && (
        <PlantIntro
          mbtiType={userData.mbtiType as MbtiType}
          trunkBranchLevel={treeStats.trunkBranchLevel}
          leafFlowerLevel={treeStats.leafFlowerLevel}
          userSeed={userData.id || null}
          onReveal={() => setIntroPhase('reveal')}
          onDone={() => { window.setTimeout(finishIntro, 1200) }}
        />
      )}
      {/* [แก้ตามที่ระบุ — พื้นหลังหายบนจอเล็ก/มือถือ] เดิมจอ ≤640px ถูกนับเป็น "โหมดประหยัดพลังงาน"
          (useIsLowPowerMode) แล้วไม่แสดงวิดีโอพื้นหลังเลย เหลือแค่พื้นไล่สี (.dashboard__bg-still) และไฟล์
          poster/webm ที่อ้างไว้ก็ไม่มีอยู่จริง — ตอนนี้แสดงวิดีโอทุกขนาดจอ (พื้นไล่สีอยู่ใต้ไว้ระหว่างโหลด)
          ผู้ใช้ที่ขอลดการเคลื่อนไหว: วิดีโอหยุดนิ่งที่เฟรมแรก (#t=0.1) ยังเห็นภาพพื้นหลังเหมือนเดิม */}
      {/* [1.5] พื้นนิ่ง = เฟรมแรกของวิดีโอพื้นหลังที่เลือก (โปสเตอร์) — เห็นฉากทันทีก่อนวิดีโอพร้อม */}
      {codeScene && (
        <div className="dashboard__bg-scene">
          <HomeSceneRenderer spec={codeScene} weather={homeWeather} panRef={scenePanRef} animate={!anyModalOpen} mbti={userData.mbtiType as MbtiType} />
        </div>
      )}
      {!codeScene && <div className="dashboard__bg-still" aria-hidden="true" style={{ ['--bg-poster' as string]: `url("${posterOf(bgSrc)}")` } as React.CSSProperties} />}
      {/* [แก้ตามที่ระบุ] เน็ตไม่ดี: วิดีโอจางเข้าเฉพาะตอนเล่นได้จริง กระตุกรอโหลด/โหลดไม่ได้ → เห็นพื้นนิ่งแทน ไม่ค้าง */}
      {!codeScene && !bgVideo.failed && (
        <video
          key={bgSrc}
          ref={videoRef}
          className={`dashboard__bg-video${bgVideo.ready ? ' is-ready' : ''}`}
          loop muted playsInline preload="auto"
          aria-hidden="true"
          onError={bgVideo.fail}
        >
          <source src={`${bgSrc}#t=0.1`} type="video/mp4" onError={bgVideo.fail} />
        </video>
      )}

      {/* ═══ HUD แคปซูลกลางจอ ชิดขอบบน (แบบ V1) ═══ */}
      {!hideHomeChrome && (isLoggedIn || isGuest) && (
        <div className="game-top-hud" ref={hudRef}>
          {/* [launch-run-8 P1] ตัวเลขยาวย่อเป็น K/M (ตัดลง ไม่ปัดขึ้น) · ค่าเต็มอยู่ใน aria-label/title ทั้งสองภาษา
              ตัวเลขและ MBTI ไม่หด (hud-pill__num) — พื้นที่ไม่พอให้แถบ EXP หดก่อน (Dashboard.css) */}
          <div className="hud-pill hud-pill--level" data-tour="home-level" role="group"
            aria-label={tv('hud.levelFull', { mbti: userData.mbtiType ?? '', level: userData.level })}
            title={tv('hud.levelFull', { mbti: userData.mbtiType ?? '', level: userData.level })}>
            {/* รูปเลเวล = Seed.png (EXP.png ใช้กับแถบ EXP ข้างๆ) */}
            {/* มีรูปโปรไฟล์ → แสดงแทนรูปเมล็ด (ไม่มี = Seed.png เดิม) */}
            <UserAvatar avatarUrl={userData.avatarUrl} className="icon-img hud-icon" fallback={<img src={BADGE_ICONS.seed} className="icon-img hud-icon" alt="" />} />
            <span className="hud-pill__label"><span className="hud-pill__num">{userData.mbtiType}</span> <span className="hud-pill__num">Lv.{userData.level}</span></span>
            <HudDelta value={userData.level} ready={!isLoadingUser} format={() => 'Level up!'} />
          </div>
          <div className="hud-pill hud-pill--exp" data-tour="home-exp" title={`EXP ${expIntoLevel}/${EXP_PER_LEVEL}`}>
            <img src={BADGE_ICONS.exp} className="icon-img hud-icon" alt="" />
            <div className="hud-bar-container">
              <div className="hud-bar-bg">
                <div className="hud-bar-fill" style={{ width: `${(expIntoLevel / EXP_PER_LEVEL) * 100}%` }} />
              </div>
              <span className="hud-bar-text">{expIntoLevel}/{EXP_PER_LEVEL}</span>
            </div>
          </div>
          <div className="hud-pill hud-pill--coins" data-tour="home-coins" role="group"
            aria-label={tv('hud.coinsFull', { n: formatFull(userData.coins) })} title={tv('hud.coinsFull', { n: formatFull(userData.coins) })}>
            <img src={BADGE_ICONS.coins} className="icon-img hud-icon" alt="" />
            <span className="hud-pill__num">{formatCompact(userData.coins)}</span>
            <HudDelta value={userData.coins} ready={!isLoadingUser} />
          </div>
          <div className="hud-pill hud-pill--streak" data-tour="home-streak" role="group"
            aria-label={tv('hud.streakFull', { n: formatFull(userData.streak) })} title={tv('hud.streakFull', { n: formatFull(userData.streak) })}>
            <img src={BADGE_ICONS.streak} className="icon-img hud-icon" alt="" />
            <span className="hud-pill__num">{formatCompact(userData.streak)}d</span>
          </div>
          <DoubleRewardChip />
        </div>
      )}

      {/* ═══ ต้นไม้เต็มจอ ═══ */}
      {/* [แก้ตามที่ระบุ] แสงแดด (ธีมสว่าง) / ฉากกลางคืน (ธีมมืด) / ฝนตกตามสภาพอากาศจริง */}
      <HomeAmbience hidden={anyModalOpen} sceneHandlesWeather={!!codeScene} />

      {!hideHomeChrome && showOverCalorie && <OverCalorieNotice streakDays={overCalorieStreak} />}

      {/* [แก้ตามที่ระบุ] โหมดดูต้นไม้ของฉัน — ปุ่มกลับมุมซ้ายบน (แบบเดียวกับตอนดูต้นไม้เพื่อน) */}
      {treeOnlyView && !viewingPlayer && (
        <button className="dashboard__back-btn lb-banner" onClick={() => setTreeOnlyView(false)} aria-label={t('common.back')} title={t('common.back')}>
          <img src={BADGE_ICONS.back} className="icon-img" alt="" />
        </button>
      )}

      <div ref={treeLayerRef} className="dashboard__tree-layer">
        {viewingPlayer && viewingTreeStats ? (
          <>
            {/* [แก้ตามที่ระบุ] ปุ่มกลับบ้านเหลือแค่ไอคอน Return — ข้อความ "กลับบ้าน" ชนป้ายชื่อต้นไม้เพื่อนบนจอเล็ก */}
            {/* [แก้ตามที่ระบุ] หน้าดูต้นไม้เพื่อน: ปุ่มกลับเป็นไอคอนล้วน (ไม่มีกรอบ/พื้น) — ปุ่มโหมดดูต้นไม้ของฉันยังเป็นป้ายเดิม */}
            <PageTour tourId="friendTree" enabled={!anyModalOpen && waterCanFor === null && recoverFor === null} />
            <button className="dashboard__back-btn dashboard__back-btn--icon" data-tour="friend-back" onClick={() => setViewingPlayer(null)} aria-label={t('home.backHome')} title={t('home.backHome')}>
              <img src={BADGE_ICONS.back} className="icon-img" alt="" />
            </button>
            <div className="dashboard__viewing-name-pill lb-banner" data-tour="friend-name">{tv('home.friendTree', { name: viewingPlayer.username })}</div>
            {shouldShowViewProfile(viewingPlayer, userData.id) && (
              <button type="button" className="dashboard__view-profile-btn" data-testid="view-profile-btn" onClick={() => { void handleViewProfileFromTree() }} disabled={profileChecking} aria-busy={profileChecking}>
                <img src={BADGE_ICONS.profile} className="icon-img" alt="" aria-hidden="true" />
                <span>{t('home.viewProfile')}</span>
              </button>
            )}
            <ErrorBoundary scope={tr('ต้นไม้')}>
              <TreeOfLife
                userSeed={viewingPlayer.id}
                mbtiType={viewingPlayer.mbtiType as MbtiType}
                onTreeClick={() => { setShownFriendCardId(null); setShowTreeSummary(true) }}
                groundRocks={(viewingPlayer.overCalorieDays ?? 0) >= OVER_CALORIE_STREAK_DAYS ? Math.min(6, viewingPlayer.overCalorieDays ?? 0) : 0}
                trunkBranchLevel={viewingTreeStats.trunkBranchLevel}
                leafFlowerLevel={viewingTreeStats.leafFlowerLevel}
                grassSoilLevel={viewingTreeStats.grassSoilLevel}
                pannable
                onPanChange={handleTreePan}
                recenterKey={homeSceneKey}
                riskLevel="LOW"
                placedItems={[]}
                decorationPositions={{}}
                onDecorationMove={() => {}}
              />
            </ErrorBoundary>
          </>
        ) : (
          <div ref={treeCaptureRef} className="dashboard__tree-capture-target" data-tour="home-tree">
            <ErrorBoundary scope={tr('ต้นไม้')}>
              <TreeOfLife
                userSeed={userData.id || null}
                bareGround={isNewGround}
                mbtiType={userData.mbtiType as MbtiType}
                trunkBranchLevel={treeStats.trunkBranchLevel}
                leafFlowerLevel={treeStats.leafFlowerLevel}
                grassSoilLevel={treeStats.grassSoilLevel}
                pannable
                onPanChange={handleTreePan}
                recenterKey={homeSceneKey}
                riskLevel={userData.currentRiskLevel}
                placedItems={placedItems}
                decorationPositions={decorationPositions}
                onDecorationMove={updateDecorationPosition}
                onDecorationStore={handleEquip}
                onTreeClick={() => { setShowTreeStats(false); setShowNotifications(false); setShowTreeSummary(true) }}
                groundRocks={visibleRocks}
                growthPulse={anyModalOpen ? null : treeGrowthPulse}
                hasSoot={hasSoot}
                daysSinceLastOracle={daysSinceLastOracle}
                daysSinceLastMentalQuest={daysSinceLastQuestByCategory.EMOTION}
                daysSinceLastPhysicalQuest={daysSinceLastQuestByCategory.HEALTH}
                daysSinceLastKnowledgeQuest={daysSinceLastQuestByCategory.KNOWLEDGE}
              />
            </ErrorBoundary>
          </div>
        )}

        {/* แอนิเมชันบัวรดน้ำ — เล่นครั้งเดียวเมื่อกลับมาหน้า Home หลังได้หยดน้ำใหม่ หรือหลังกดรดน้ำในเช็คอิน
            (wateringKey — ดู homeVisible effect ด้านบน) ไม่โชว์ตอนดูต้นไม้ของคนอื่น */}
        {!hideHomeChrome && <WateringCanFx waterPulseKey={wateringKey} />}
        {/* [ใหม่ตามที่ระบุ] บัวรดน้ำเหนือต้นไม้เพื่อน — แตะบัว = รดน้ำให้เพื่อน (วันละครั้ง) */}
        {viewingPlayer && (
          <FriendWaterCan open={waterCanFor === viewingPlayer.id} onPour={handleFriendPour} onDone={handleFriendPourDone} />
        )}
        {viewingPlayer && (
          <RecoverWaterPopup
            open={recoverFor === viewingPlayer.id}
            friendName={viewingPlayer.username}
            streak={friendWater.summary?.streak ?? 0}
            onRecover={handleRecoverWater}
            onClose={() => setRecoverFor(null)}
          />
        )}

        {/* [แก้ตามที่ระบุ] โพสอิทลอยบนจอ — ขึ้นกลางต้นไม้ ลากไปวางตรงไหนก็ได้ (ดู PostItLayer.tsx) */}
        {!hideHomeChrome && <PostItLayer postIts={postIts} onOpen={setOpenPostIt} onMove={movePostIt} />}

        {!hideHomeChrome && daysSinceLastOracle !== null && daysSinceLastOracle >= 2 && (
          <button className="dashboard__oracle-nudge" onClick={handleOpenOracleFromTooltip}>
            {tv('home.oracleNudge', { n: daysSinceLastOracle })}
          </button>
        )}

        {/* [แก้ตามที่ระบุ] ชั้นดินต่อจากขอบล่างของฉาก — เลื่อนลงถึงเห็น (ฉากแรกเหมือนเดิม) */}
        <div className="dashboard__soil-extension" aria-hidden="true" />
      </div>

      {/* ═══ ปุ่มลอยซ้าย: Leaderboard (คงของ V2 เดิม) ═══ */}
      {!hideHomeChrome && (
        <div className="dashboard__panel dashboard__panel--left" data-tour={leaderboardCollapsed ? undefined : 'home-leaderboard'}>
          <LeaderboardPanel
            collapsed={leaderboardCollapsed}
            onToggle={() => setLeaderboardCollapsed((c) => !c)}
            myMbti={userData.mbtiType as MbtiType}
            myName={userData.username}
            myAvatarUrl={userData.avatarUrl}
            myLevel={userData.level}
            myKnowledgeStack={userData.knowledgeStack}
            myHealthStack={userData.healthStack}
            myEmotionStack={userData.emotionStack}
            onMyRankChange={handleMyRankChange}
            onPlayerClick={setViewingPlayer}
            myId={userData.id}
          />
        </div>
      )}

      {/* ═══ ปุ่มลอยขวา: Tree Stats / Mood / Sound (แบบ V1) — หรือการ์ดข้อมูลต้นไม้เพื่อนตอนดูคนอื่น ═══ */}
      {/* [แก้ตามที่ระบุ] เปิดแผงข้อมูลต้นไม้/แจ้งเตือน → ยกทั้งคลัสเตอร์ขึ้นเหนือ HUD ให้แผงทับแถบคะแนนด้านบน
          (แบบเดียวกับแผงข้อมูล MBTI) — แผงเป็น position:fixed ในคลัสเตอร์ z-index 60 จึงเคยอยู่ใต้ HUD (90) */}
      {!treeOnlyView && (
      <div className={`dashboard__right-cluster${!viewingPlayer && (showTreeStats || showNotifications) ? ' dashboard__right-cluster--panel-open' : ''}`}>
        {viewingPlayer ? (
          <>
            {friendCardOpen && (
              <PlayerTreeCard player={viewingPlayer} onClose={() => setShownFriendCardId(null)} />
            )}
            <div className="right-action-buttons">
              <button
                className="game-icon-btn tree-info-btn dashboard__friend-card-toggle"
                data-tour="friend-card"
                onClick={() => setShownFriendCardId((id) => (id === viewingPlayer.id ? null : viewingPlayer.id))}
                title={tv('home.treeInfoOf', { name: viewingPlayer.username })}
                aria-label={tv('home.treeInfoOf', { name: viewingPlayer.username })}
              >
                <img src={BADGE_ICONS.tree} className="icon-img" alt="" />
              </button>
              {/* [แก้ตามที่ระบุ] เราติดตามแล้ว (เพื่อนติดตามกลับหรือยังก็ได้) → ปุ่มหยดน้ำ รดได้ทันที
                  วันต่อเนื่องนับเฉพาะวันที่รดให้กันทั้งคู่ (utils/friendWater.ts) · ยังไม่ติดตาม → ปุ่มเพิ่มเพื่อน */}
              {canWaterViewing ? (
                <WaterDropButton
                  summary={friendWater.summary}
                  friendName={viewingPlayer.username}
                  onClick={handleFriendWaterButton}
                  celebrateKey={waterCelebrateKey}
                />
              ) : (
                <AddFriendButton
                  requested={false}
                  friendName={viewingPlayer.username}
                  onClick={handleAddFriend}
                />
              )}
            </div>
          </>
        ) : (
          <>
            {showTreeStats && (
              <div className="dashboard__panel dashboard__panel--right">
                <TreeStatsPanel
                  userData={userData}
                  treeStats={treeStats}
                  onOpenMoodCheckin={() => { setShowTreeStats(false); openModal('moodCheckin') }}
                  daysSinceLastMentalQuest={daysSinceLastQuestByCategory.EMOTION}
                  daysSinceLastPhysicalQuest={daysSinceLastQuestByCategory.HEALTH}
                  daysSinceLastKnowledgeQuest={daysSinceLastQuestByCategory.KNOWLEDGE}
                  onClose={() => setShowTreeStats(false)}
                  onViewMyTree={() => { setShowTreeStats(false); setShowNotifications(false); setTreeOnlyView(true) }}
                />
              </div>
            )}
            {/* [เพิ่มตามที่ระบุ] แผงแจ้งเตือน — ใช้ .dashboard__panel--right ตัวเดียวกับ
                TreeStatsPanel (ปิดกันเองเสมอ ดู handleToggleNotifications) */}
            {showNotifications && (
              <div className="dashboard__panel dashboard__panel--right">
                <NotificationPanel
                  items={notificationItems}
                  onRead={markNotificationRead}
                  onOpenQuest={handleOpenNotificationQuest}
                  onOpenPost={handleOpenNotificationPost}
                  onOpenProfile={handleOpenNotificationProfile}
                  onOpenOwnTree={handleGoHome}
                  onOpenChat={handleOpenNotificationChat}
                  onClose={() => setShowNotifications(false)}
                />
              </div>
            )}
            <div className="right-action-buttons">
              {/* ปุ่มตั้งค่า — จุดเข้าหน้าตั้งค่าจุดเดียวของหน้า Home (แทน NavBar ที่ลบไปแล้ว) ไม่มีปุ่ม
                  ลัดโปรไฟล์แยก เพราะหน้าตั้งค่ามีแถว "ตั้งค่าโปรไฟล์" ให้เข้าได้อยู่แล้ว */}
              {(isLoggedIn || isGuest) && (
                <button
                  className="game-icon-btn"
                  data-tour="home-settings"
                  onClick={() => { setSettingsInitialSubModal(null); openMainPanel('settings') }}
                  title={t('home.settings')}
                  aria-label={t('home.settings')}
                >
                  <img src={BADGE_ICONS.settings} className="icon-img" alt="" />
                </button>
              )}
              {/* [ย้ายตามที่ระบุ] ปุ่มข้อมูลต้นไม้ — อยู่ก่อนปุ่มเช็คอินอารมณ์รายวัน (เดิมเปิดข้อมูลต้นไม้
                  จากการกดโคนต้นไม้ ตอนนี้เปิดจากปุ่มนี้แทน รวมกับสถานะต้นไม้ในแผงเดียว) */}
              <button className="game-icon-btn tree-info-btn" data-tour="home-tree-info" onClick={() => { setShowTreeStats((v) => !v); setShowNotifications(false) }} title={t('home.treeInfo')} aria-label={t('home.treeInfo')}>
                <img src={BADGE_ICONS.tree} className="icon-img" alt="" />
              </button>
              <button className="game-icon-btn mood-btn" data-tour="home-mood" onClick={() => openModal('moodCheckin')} title={t('home.moodCheckin')}>
                <img src={BADGE_ICONS.checkin} className="icon-img" alt="" />
              </button>
              {/* [เพิ่มตามที่ระบุ — ปุ่มแจ้งเตือนใหม่] แทรกระหว่างเช็คอินรายวันกับปิดเสียง
                  เปิด panel แล้ว mark ว่าอ่านแล้วทันที (เคลียร์ badge) — pattern เดียวกับที่
                  Story ทำตอนเปิดหน้ากิจกรรม */}
              <button
                className="game-icon-btn notif-btn"
                data-tour="home-notif"
                style={{ position: 'relative' }}
                onClick={() => {
                  setShowNotifications((v) => {
                    const next = !v
                    if (next) { setShowTreeStats(false); markNotificationsSeen() }
                    return next
                  })
                }}
                title={t('home.notifications')}
              >
                <img src={BADGE_ICONS.notification} className="icon-img" alt="" />
                {unreadNotifCount > 0 && <span className="nav-badge">{unreadNotifCount > 9 ? '9+' : unreadNotifCount}</span>}
              </button>
              {/* [แก้ตามที่ระบุ] เอาปุ่มเปิด/ปิดเสียงออกจากหน้า Home (รวมหน้าต้นไม้เพื่อน) — ปิดเสียงได้ที่หน้าตั้งค่า */}
              {/* [ใหม่ — ตามที่ระบุ] กล่องพยาบาลลอย — โผล่เองเฉพาะตอนตรวจพบอารมณ์กลุ่มลบติดต่อกัน
                  ≥3 วัน (ดู MedicalBoxAlert.tsx) คืน null เงียบๆ ถ้ายังไม่เข้าเงื่อนไข */}
              <MedicalBoxAlert moodEntries={moodEntries} onOpenMentalQuests={() => handleOpenQuestCategory('mental')} />
            </div>
          </>
        )}
      </div>
      )}

      {/* ═══ ปุ่มลอยมุมขวาล่างจอ: แชร์ + เพื่อน ═══
          [แก้ข้อ B] ปุ่มเพื่อนเปิดหน้า FriendsPage จริงแล้ว (เดิมเป็นแค่ placeholder
          setInfoAlert "เร็วๆ นี้") */}
      {!hideHomeChrome && (
        <div className="dashboard__corner-actions dashboard__corner-actions--right">
          <button className="game-icon-btn" data-tour="home-share" onClick={handleShare} title={t('home.share')}>
            <img src={BADGE_ICONS.share} className="icon-img" alt="" />
          </button>
          <button
            className="game-icon-btn"
            data-tour="home-friends"
            onClick={() => openMainPanel('friends')}
            title={t('home.friends')}
          >
            <img src={BADGE_ICONS.friends} className="icon-img" alt="" />
          </button>
        </div>
      )}

      {/* [แก้ตามที่ระบุ] หน้าสตอรี่แสดงแถบเมนูล่างเหมือนหน้าอื่น (ธีมเดียวกัน · ไอคอนสตอรี่ไฮไลต์) —
          Story.css เว้นที่ด้านล่างให้แถบ (--gpf-safe-bottom) */}
      {!hideHomeChrome && (
      <ActionMenuBar
        active={activeNavKey}
        activeQuestCount={completedQuestCount}
        onOpenQuestCategory={handleOpenQuestCategory}
        onOpenShop={() => openMainPanel('shop')}
        onOpenProfile={() => openMainPanel('profile')}
        profileAvatarUrl={userData.avatarUrl}
        onOpenStory={() => { setStoryInitialPostId(null); setStoryInitialChat(null); openMainPanel('story') }}
        chatUnreadCount={unreadChatCount}
        onQuestsMenuOpen={() => { MAIN_PANEL_KEYS.forEach((k) => { if (k !== 'quests') closeModal(k) }) }}
        onGoHome={handleGoHome}
      />
      )}

      {/* ═══ โมดัลทั้งหมด — คงของ V2 ทุกจุด (lazy + AnimatePresence) ═══
          [แก้บั๊กร้ายแรง — พบจากการทดสอบจริงทั้งใน dev และ production build] เดิม
          AnimatePresence ตัวเดียว mode="wait" ครอบ <Suspense> ตัวเดียวคุม 8 โมดัลที่ผูก
          กับคีย์คนละตัว (quests/shop/profile/settings/leaderboard/mood/meditation/
          brainDump) — ทดสอบจริงพบว่าเวลาปิดโมดัลใดก็ตาม (เช่น กด "หน้าแรก" หรือ submit
          เช็คอินอารมณ์) องค์ประกอบเก่าจะไม่ถูกถอดออกจาก DOM จริง ค้างอยู่ที่สไตล์ initial
          ของ sceneEnter (opacity:0; transform:scale(0.97)) แบบ "มองไม่เห็นแต่ยังกดโดน"
          (pointer-events ยังเป็น auto, z-index 500 เต็มจอ) กลายเป็นชั้นล่องหนบังคลิกทั้งแอป
          ไปเรื่อยๆ — ยืนยันด้วย console.log ว่า state ของ modals ถูกต้อง (เป็น false จริง)
          ทุกครั้ง แปลว่าไม่ใช่บั๊ก state แต่เป็นปัญหาการ track exit ของ AnimatePresence เอง
          เมื่อมีลูกที่ผูกกับคีย์ต่างกันหลายตัวใต้ mode="wait" ตัวเดียว
          แก้โดยแยกเป็น AnimatePresence + Suspense อิสระของตัวเอง "1 โมดัล 1 คู่" แทน
          (ไม่ต้องมี mode="wait" อีกเลยเพราะแต่ละคู่มีลูกได้แค่ตัวเดียวอยู่แล้วโดยธรรมชาติ) */}
      {modals.quests && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="quests" className="dashboard__modal-layer" {...sceneEnter}>
              <ErrorBoundary scope={tr('ระบบเควส')}>
                <QuestSection
                  questLogs={questLogs}
                  userData={userData}
                  treeStats={treeStats}
                  placedItems={placedItems}
                  decorationPositions={decorationPositions}
                  onDecorationMove={updateDecorationPosition}
                  treeGrowthPulse={treeGrowthPulse}
                  moodEntries={moodEntries}
                  onRequestMoodCheckin={() => openModal('moodCheckin')}
                  onFailIncinerator={markIncineratorFailed}
                  onToggle={handleToggleQuest}
                  onClose={() => { closeModal('quests'); setQuestsInitialQuest(null) }}
                  initialTab={questsInitialTab}
                  initialQuest={questsInitialQuest}
                />
              </ErrorBoundary>
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.shop && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="shop" className="dashboard__modal-layer" {...sceneEnter}>
              <ShopSection coins={userData.coins} inventoryData={inventoryData} onBuy={handleBuy} onEquip={handleEquip} initialItemId={shopFocusItem} onClose={() => { setShopFocusItem(null); closeModal('shop') }} />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.profile && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="profile" className="dashboard__modal-layer" {...sceneEnter}>
              <ProfilePage
                userData={userData}
                questLogs={questLogs}
                moodEntries={moodEntries}
                journalEntries={journalEntries}
                inventoryData={inventoryData}
                earnedBadges={earnedBadges}
                onPlace={handleEquip}
                onClose={() => closeModal('profile')}
                onOpenShopItem={(itemId) => { setShopFocusItem(itemId); closeModal('profile'); openModal('shop') }}
              />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.settings && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="settings" className="dashboard__modal-layer" {...sceneEnter}>
              <SettingsModal
                settings={settings}
                mbtiType={userData.mbtiType as MbtiType}
                userData={userData}
                onUpdateSettings={updateSettings}
                onUpdateUser={updateProfile}
                onLogout={() => { closeAllModals(); setLoggedIn(false, false) }}
                onChangePassword={changePassword}
                onDeleteAccount={deleteAccount}
                onClose={() => closeModal('settings')}
                initialSubModal={settingsInitialSubModal}
              />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.leaderboard && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="leaderboard" className="dashboard__modal-layer" {...sceneEnter}>
              <Leaderboard onClose={() => closeModal('leaderboard')} myMbti={userData.mbtiType as MbtiType} myName={userData.username} myAvatarUrl={userData.avatarUrl} onPlayerClick={setViewingPlayer} />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.moodCheckin && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="mood" className="dashboard__modal-layer" {...sceneEnter}>
              {/* [แก้ตามที่ระบุ] กด "รดน้ำต้นไม้" หลังเช็คอินเสร็จ → บัวรดน้ำขึ้นมารดน้ำต้นไม้ทันที */}
              <MoodCheckIn
                checkinStatus={moodCheckinStatus}
                wateredToday={hasWateredToday(userData.id)}
                onSubmit={async (mood, subMood, text) => { await handleMoodSubmit(mood, subMood, text); setWateringKey((k) => k + 1) }}
                onSkip={() => closeModal('moodCheckin')}
              />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.meditation && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="meditation" className="dashboard__modal-layer" {...sceneEnter}>
              <MeditationModal onClose={() => closeModal('meditation')} />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.brainDump && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="brainDump" className="dashboard__modal-layer" {...sceneEnter}>
              <BrainDumpModal onClose={() => closeModal('brainDump')} />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {profileDenied && (
        <div className="dashboard__profile-denied-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setProfileDenied(false) }}>
          <div className="dashboard__profile-denied lb-card" role="alertdialog" aria-modal="true" aria-labelledby="profile-denied-text" data-testid="profile-denied">
            <div className="dashboard__profile-denied-icon" aria-hidden="true">🔒</div>
            <p id="profile-denied-text">{t('home.profileUnavailable')}</p>
            <button type="button" className="lb-btn lb-btn--wide" autoFocus onClick={() => setProfileDenied(false)}>{t('common.ok')}</button>
          </div>
        </div>
      )}
      {modals.story && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="story" className="dashboard__modal-layer" {...sceneEnter}>
              <StoryOverlay
                onClose={() => { closeModal('story'); setStoryInitialPostId(null); setStoryInitialChat(null) }}
                onViewTree={handleViewTreeFromStory}
                onProfileBack={profileFromTree !== null && profileFromTree === viewingPlayer?.id ? () => { closeModal('story'); setProfileFromTree(null) } : undefined}
                onEditProfile={handleOpenProfileSettingsFromStory}
                initialPostId={storyInitialPostId}
                initialChat={storyInitialChat}
              />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      {modals.friends && (
        <Suspense fallback={null}>
          <AnimatePresence>
            <m.div key="friends" className="dashboard__modal-layer" {...sceneEnter}>
              <FriendsPage
                onBack={() => closeModal('friends')}
                onViewPlayer={handleViewFriendFromPage}
              />
            </m.div>
          </AnimatePresence>
        </Suspense>
      )}

      <Suspense fallback={null}>
        {showTreeSummary && (
          <TreeSummaryModal
            open={showTreeSummary}
            onClose={() => setShowTreeSummary(false)}
            // [แก้ตามที่ระบุ] ดูต้นไม้เพื่อนอยู่ → กดที่ต้นแล้วขึ้น MBTI/ต้นไม้ของเพื่อนคนนั้น
            mbtiType={(viewingPlayer ? viewingPlayer.mbtiType : userData.mbtiType) as MbtiType}
            username={viewingPlayer ? viewingPlayer.username : userData.username}
          />
        )}

        {streakCelebrationDays && (
          <StreakCelebration days={streakCelebrationDays} inventoryData={inventoryData} canClaim={isMockMode()} onClaim={handleClaimStreakReward} onClose={() => setStreakCelebrationDays(null)} />
        )}

        {activePostIt && <PostItModal postIt={activePostIt} onClose={() => {}} />}
        {/* [แก้ตามที่ระบุ] เปิดอ่านโพสอิท → เลือกเก็บเข้าประวัติ หรือติดไว้บนต้นไม้ต่อ */}
        {openPostIt && (
          <PostItModal
            postIt={openPostIt}
            onClose={() => setOpenPostIt(null)}
            onKeep={() => {
              const id = openPostIt.id
              setOpenPostIt(null)
              // [launch-run-10 R1] เก็บเข้าคลัง (ไม่ลบ) — ไม่สำเร็จ = ยังติดบนต้นไม้ + บอกผู้ใช้
              void storePostIt(id).then((ok) => { if (!ok) setInfoAlert(t('postit.storeFailed')) })
            }}
          />
        )}
      </Suspense>

      {/* แจ้งผลปุ่มแชร์ (copy link fallback ตอนเบราว์เซอร์ไม่รองรับ navigator.share) */}
      <GameAlert open={infoAlert !== null} message={infoAlert ?? ''} icon="✨" onClose={() => setInfoAlert(null)} />
      {/* [launch-run-11 L0a] เขียนโพสอิทใหม่ไม่ได้เพราะคลังเต็ม (50 ใบ) */}
      <GameAlert open={postItLimitNotice} message={t('postit.limitReached')} icon="📌" onClose={dismissPostItLimitNotice} />
      {/* [โหมด live] เควสถ่ายรูปอัปโหลดรูปไม่สำเร็จ → เควสไม่ถูกนับ (ProgressContext ย้อน log คืนแล้ว) */}
      <GameAlert
        open={questPhotoError !== null}
        title={t('quest.photoErrorTitle')}
        icon="📷"
        message={questPhotoError === 'missing' ? t('quest.photoMissing') : t('quest.photoUploadFailed')}
        zIndex={Z_INDEX.tour + 10}
        onClose={dismissQuestPhotoError}
      />
      {/* [launch-run-5] บันทึกเควสไม่สำเร็จด้วยสาเหตุอื่น (เครือข่าย/4xx/5xx) → toast แจ้งว่าเควสยังไม่ถูกนับ */}
      <QuestSaveFailedToast />

      {/* [ใหม่ — ตามที่ระบุรอบนี้ ข้อ 8] ป๊อปอัพแจ้งเลื่อนอันดับ — ปิดแล้วเคลียร์ rankUpInfo
          (lastKnownRank เองอัปเดตไปแล้วตั้งแต่ตอน handleMyRankChange เห็นอันดับใหม่ ไม่ต้อง
          อัปเดตซ้ำตรงนี้ กันโชว์ popup ซ้ำจนกว่าจะเลื่อนอันดับขึ้นจริงอีกครั้ง) */}
      <RankUpModal
        open={rankUpInfo !== null}
        fromRank={rankUpInfo?.from ?? null}
        toRank={rankUpInfo?.to ?? 0}
        onClose={() => setRankUpInfo(null)}
      />
    </div>
  )
}
