import { useEffect, useMemo, useState } from 'react'
import { usePersistentState } from './usePersistentState'
import { useAppContext } from '../context/AppContext'
import { useSocial } from '../context/SocialContext'
import { usePosts } from '../context/PostContext'
import { ALL_QUESTS, QUEST_CATALOG_BY_TAB, findQuestByCode, CATEGORY_TO_TAB, type QuestTabId } from '../config/questCatalog'
import { BADGE_ICONS, QUEST_ICONS } from '../config/iconAssets'
import type { ActivityItem } from '../types'
import { describeStepChest } from '../config/stepChest'
import { readStepSettlements, STEP_SETTLED_EVENT, type StepSettlementRecord } from '../services/stepSettlement'
import { localDateKey } from '../services/api/progression.api'
import { isSameBangkokDay } from '../utils/progression'
import { useLanguage } from '../context/LanguageContext'
import { localizePhrase } from '../i18n/phrases'
import { localizeCatalogName } from '../i18n/catalogNames'
import { useChatUnread } from './useLiveChat'
import { decodePostShare } from '../services/api/message.api'

type Lang = 'th' | 'en'

/*============================================================================*\
  useNotifications — [ไฟล์ใหม่ตามที่ระบุ] แจ้งเตือนรวม "แบบ derived" ล้วนๆ

  ────────────────────────────────────────────────────────────────────────────
  ไม่มี notification table ใหม่ฝั่ง backend เลยตามหลักการ "หลังบ้านทำงานน้อยที่สุด" ที่
  ใช้ตอนออกแบบฟีเจอร์ Story (ดู types.ts ข้อ Feed/Social — likeCount/comments ก็ derive
  จากข้อมูลที่มีอยู่แล้วเหมือนกัน) — รวมมาจาก 3 แหล่งที่มีอยู่แล้วในระบบทั้งหมด:
    1) useSocial().activity — ฟีดกิจกรรม Story เดิม (ติดตามใหม่/ไลค์/คอมเมนต์/แชร์มาให้เรา)
    2) questLogs ที่ completedAt = วันนี้ → สรุปเป็น "ทำเควส X สำเร็จ"
    3) เควสที่มี requiresQuestIds ครบทุกตัวแล้ว (ปลดล็อกแล้ว) — เวลา "ปลดล็อก" คำนวณจาก
       completedAt ล่าสุดในบรรดาเควสที่เป็นเงื่อนไข (ดู isRequiredQuestsIncomplete ใน
       QuestSection.tsx ที่ใช้ requiresQuestIds เดียวกันนี้ตัดสินใจล็อก/ปลดล็อกอยู่แล้ว)
       [ขอบเขตที่ตั้งใจไม่รวม] เควสที่ล็อกแบบนับจำนวน (isLocked+unlockAfterQuestCount เช่น
       know-daily-checkin) และเควสที่ล็อกจากเงื่อนไขความเสี่ยง/โควตาโฟกัส/เวลาตัดจอ (ผันผวน
       ตามเวลาจริง ไม่ใช่ "ปลดล็อกครั้งเดียวถาวร") ไม่นับเป็นแจ้งเตือน — นับเฉพาะ
       requiresQuestIds ซึ่งเป็นแบบ data-driven ตรงไปตรงมาที่สุด

  "อ่านแล้ว/ยังไม่อ่าน" เทียบกับ lastSeenAt เก็บใน localStorage ผ่าน usePersistentState
  (pattern เดียวกับ story-recent-searches ใน SocialContext.tsx) — เปิด list แล้วอัปเดตทันที
\*============================================================================*/

/* [แก้ตามที่ระบุ] ไม่แจ้งเตือน "ทำเควสสำเร็จ" แล้ว (ผู้ใช้เพิ่งทำเองรู้อยู่แล้ว) — แจ้งเฉพาะ:
     - เควสเสริม/ด่านถัดไปเปิดให้เล่นได้แล้ว (QUEST_UNLOCKED)
     - เพื่อน (คนที่เราติดตาม) โพสต์สตอรี่ใหม่ (FRIEND_STORY)
     - กิจกรรมบนสตอรี่ของเรา: ติดตาม/ไลค์/คอมเมนต์/แชร์ (NEW_FOLLOWER ฯลฯ)
     - ถึงเวลาทำเควสนั้นๆ ของวันนี้แล้วแต่ยังไม่ได้ทำ (QUEST_REMINDER — ดู QUEST_REMINDERS)
     - ผลสรุปรางวัลก้าวเพื่อสุขภาพของเมื่อวาน ที่ระบบปิดรอบให้ตอนเปิดแอป (STEP_SETTLEMENT — services/stepSettlement.ts)
   ข่าวเพื่อน (ทำภารกิจสำเร็จ/เลเวลอัป) เป็น toast ชั่วคราวข้างกระดานจัดอันดับเท่านั้น ไม่อยู่ในแผงนี้ */
export type NotificationKind =
  | 'QUEST_UNLOCKED' | 'QUEST_REMINDER' | 'FRIEND_STORY' | 'STEP_SETTLEMENT'
  | 'NEW_FOLLOWER' | 'LIKE_POST' | 'COMMENT_POST' | 'SHARED_POST_TO_YOU'
  /** [launch-run-10 R2] ติดตามกลับ (เป็นเพื่อนกัน) / เพื่อนรดน้ำต้นไม้ให้ — FOLLOWED_YOU แสดงเป็น NEW_FOLLOWER */
  | 'FOLLOWED_BACK' | 'WATERED_YOUR_TREE'
  /** [launch-run-4 H4] ห้องแชทที่มีข้อความใหม่ยังไม่ได้เปิดอ่าน (GET /messages ดึงซ้ำทุก 20 วิ) */
  | 'NEW_MESSAGE'

/** เวลาเตือนให้ทำเควสแต่ละอันของวัน (ชั่วโมง:นาที) — เตือนเมื่อถึงเวลาแล้วและวันนี้ยังไม่ได้ทำ */
export const QUEST_REMINDERS: { code: string; time: string; text: string }[] = [
  { code: 'phys-sunlit-root', time: '07:30', text: 'ได้เวลารับแดดยามเช้าแล้ว มาทำเควส "สังเคราะห์แสง" กัน' },
  { code: 'know-active-focus', time: '09:00', text: 'เริ่มวันด้วยการตั้งเป้าหมาย ถึงเวลาทำเควส "เพ่งสมาธิ / ตั้งเป้าหมาย"' },
  { code: 'phys-hydration-drop', time: '10:00', text: 'ดื่มน้ำสักแก้วไหม? ถึงเวลาทำเควส "น้ำพุหล่อเลี้ยงราก"' },
  { code: 'phys-balanced-nutrients', time: '12:00', text: 'มื้อกลางวันแล้ว ถ่ายรูปอาหารทำเควส "แคลอรี่ตาม BMI"' },
  { code: 'phys-hydration-drop', time: '15:00', text: 'บ่ายแล้ว อย่าลืมดื่มน้ำ เควส "น้ำพุหล่อเลี้ยงราก" รออยู่' },
  { code: 'phys-green-vision', time: '16:00', text: 'พักสายตาสักครู่ ถึงเวลาทำเควส "พักสายตา / ถนอมใบไม้"' },
  { code: 'phys-vitality-steps', time: '18:00', text: 'ออกไปเดินยืดเส้นยืดสาย ถึงเวลาทำเควส "ก้าวเพื่อสุขภาพ"' },
  { code: 'ment-gratitude-shield', time: '20:00', text: 'วันนี้อยากขอบคุณใคร? ถึงเวลาเขียน "คำขอบคุณ"' },
  { code: 'ment-reframer-journal', time: '21:00', text: 'ก่อนนอนมาบันทึกเรื่องราววันนี้ใน "ไดอะรี่ของฉัน" กัน' },
  { code: 'phys-soil-restoration', time: '22:00', text: 'ใกล้เวลานอนแล้ว เปิดคลิปกล่อมนอนในเควส "ฟื้นฟูหน้าดิน"' },
]
/** โพสต์ของเพื่อนที่ใหม่กว่านี้ถึงแจ้งเตือน */
const FRIEND_STORY_WINDOW_MS = 3 * 24 * 60 * 60 * 1000

export interface NotificationItem {
  id: string
  kind: NotificationKind
  icon: string
  /** [เพิ่มตามที่ระบุ] true = icon เป็น path รูปจริง (ต้องเรนเดอร์เป็น <img>) false/ไม่ใส่ =
   *  icon เป็นอีโมจิ (เรนเดอร์เป็นตัวอักษรตรงๆ) — ตั้งเป็น field แยกชัดเจนแทนการเดาจาก
   *  prefix ของ string เพื่อไม่ให้ NotificationPanel.tsx ต้องรู้ไส้ในของ path */
  iconIsImage?: boolean
  text: string
  createdAt: string
  /** กดแล้วพาไปเปิดหมวดเควสนี้ (เฉพาะ QUEST_UNLOCKED/QUEST_REMINDER) */
  questTab?: QuestTabId
  /** [แก้ตามที่ระบุ] กดแล้วเปิดหน้าเล่นของเควสนี้เลย (ไม่ใช่แค่หน้ารวมหมวด) */
  questCode?: string
  /** กดแล้วพาไปเปิดโพสต์นี้ในสตอรี่ (เฉพาะกิจกรรมที่มี postId) */
  postId?: string | null
  /** [launch-run-10 R2] กดแล้วเปิดโปรไฟล์คนนี้ (ติดตาม/ติดตามกลับ) — เคารพโปรไฟล์ปิดผ่าน openProfileChecked */
  profile?: { id: string; name: string }
  /** [launch-run-10 R2] กดแล้วกลับไปต้นไม้ของเรา (เพื่อนรดน้ำให้) */
  openOwnTree?: boolean
  /** [launch-run-10 R2] กดแล้วเปิดห้องแชทนี้ */
  chat?: { id: string; name: string }
  /** [เพิ่มตามที่ระบุ] อ่านแล้ว — เคยกดเปิดรายการนี้ หรือมาก่อนการเปิดแผงแจ้งเตือนครั้งก่อน */
  read?: boolean
}

/** [แก้ตามที่ระบุ — เปลี่ยนอีโมจิเป็นรูปภาพทั้งหมดสำหรับการแจ้งเตือน] ใช้รูปจริงจาก
 *  iconAssets.ts ทุกจุดที่มีไฟล์จริงรองรับ — ตรวจแล้วไม่มีไฟล์ไอคอน "ไลค์"/"คอมเมนต์" อยู่ใน
 *  public/assets/images/decorations/ (เดิม icons/badges/) เลยสักไฟล์ (ls จริงแล้ว) จึงยังคงเป็นอีโมจิไว้ก่อน 2 จุด
 *  นี้เท่านั้น — ถ้ามีไฟล์รูปเพิ่มในอนาคตค่อยสลับ path เข้ามาแทนที่นี่ได้จุดเดียว */
const ACTIVITY_ICON: Record<ActivityItem['type'], { icon: string; isImage: boolean }> = {
  NEW_FOLLOWER: { icon: BADGE_ICONS.friends, isImage: true },
  FOLLOWED_YOU: { icon: BADGE_ICONS.friends, isImage: true },
  FOLLOWED_BACK: { icon: BADGE_ICONS.friends, isImage: true },
  WATERED_YOUR_TREE: { icon: '💧', isImage: false },
  LIKE_POST: { icon: '❤️', isImage: false },
  COMMENT_POST: { icon: '💬', isImage: false },
  SHARED_POST_TO_YOU: { icon: BADGE_ICONS.share, isImage: true },
}

/** "ผลสรุปรางวัลก้าวเพื่อสุขภาพเมื่อวาน: เดินได้ 8,420 ก้าว ถึงเป้า ✅ · EXP +84 · เหรียญ +42 · หยดน้ำ +20 · หีบสมบัติ: …" */
function settlementText(r: StepSettlementRecord, now: Date, lang: Lang): string {
  const p = (text: string, vars?: Record<string, string | number>) => localizePhrase(text, lang, vars)
  const yesterday = localDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  const when = r.date === yesterday
    ? p('เมื่อวาน')
    : p('วันที่ {date}', { date: new Date(`${r.date}T00:00:00`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short' }) })
  const parts = [
    p('เดินได้ {steps} ก้าว', { steps: r.steps.toLocaleString() }) + ' '
      + (r.goalMet ? p('ถึงเป้า ✅') : p('(เป้า {goal})', { goal: r.goal.toLocaleString() })),
    `EXP +${r.exp}`, p('เหรียญ +{n}', { n: r.coins }), p('หยดน้ำ +{n}', { n: r.waterDrops }),
    ...(r.chest ? [describeStepChest(r.chest, lang)] : []),
  ]
  return p('ผลสรุปรางวัลก้าวเพื่อสุขภาพ{when}: {parts}', { when: lang === 'en' ? ` (${when})` : when, parts: parts.join(' · ') })
}

function activityText(item: ActivityItem, lang: Lang): string {
  const name = item.actorName
  switch (item.type) {
    case 'NEW_FOLLOWER':
    case 'FOLLOWED_YOU': return localizePhrase('{name} เริ่มติดตามคุณ', lang, { name })
    case 'FOLLOWED_BACK': return localizePhrase('{name} ติดตามคุณกลับแล้ว ตอนนี้เป็นเพื่อนกัน', lang, { name })
    case 'WATERED_YOUR_TREE': return localizePhrase('{name} รดน้ำต้นไม้ให้คุณ 💧', lang, { name })
    case 'LIKE_POST': return localizePhrase('{name} กดไลค์โพสต์ของคุณ', lang, { name })
    case 'COMMENT_POST': return item.excerpt
      ? localizePhrase('{name} คอมเมนต์: "{excerpt}"', lang, { name, excerpt: item.excerpt })
      : localizePhrase('{name} คอมเมนต์บนโพสต์ของคุณ', lang, { name })
    case 'SHARED_POST_TO_YOU': return localizePhrase('{name} แชร์โพสต์มาให้คุณ', lang, { name })
  }
}

export function useNotifications() {
  const { language } = useLanguage()
  const { questLogs, userData } = useAppContext()
  const { activity, isFollowing } = useSocial()
  const { posts } = usePosts()
  const { unreadRows: unreadChats } = useChatUnread(userData.id)
  // นาฬิกาเดินทุกนาที — ให้แจ้งเตือนตามเวลา (QUEST_REMINDER) โผล่เองเมื่อถึงเวลาโดยไม่ต้องรีเฟรช
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  // ระบบเพิ่งปิดรอบเควสก้าวเมื่อวานให้ → อ่านผลสรุปใหม่ (เก็บในเครื่อง ไม่ได้อยู่ใน state ของ React)
  const [settledVersion, setSettledVersion] = useState(0)
  useEffect(() => {
    const onSettled = () => setSettledVersion((v) => v + 1)
    window.addEventListener(STEP_SETTLED_EVENT, onSettled)
    return () => window.removeEventListener(STEP_SETTLED_EVENT, onSettled)
  }, [])
  const [lastSeenAt, setLastSeenAt] = usePersistentState<string>('notif-last-seen', new Date(0).toISOString())
  /** รายการที่กดเปิดอ่านแล้ว (เก็บล่าสุดไม่เกิน 200 id) */
  const [readIds, setReadIds] = usePersistentState<string[]>('notif-read-ids', [])
  /** เวลาเปิดแผงครั้งก่อน — รายการที่เก่ากว่านี้ถือว่าอ่านแล้ว (ส่วนที่ใหม่กว่ายังโชว์เป็น "ยังไม่อ่าน"
   *  ตลอดการเปิดแผงรอบนี้ แม้ badge ตัวเลขจะเคลียร์ไปแล้ว ผู้ใช้จึงยังเห็นว่าอันไหนเพิ่งเข้ามา) */
  const [previousSeenAt, setPreviousSeenAt] = useState(lastSeenAt)

  const items = useMemo<NotificationItem[]>(() => {
    const list: NotificationItem[] = []

    for (const a of activity) {
      // [launch-run-10 R2] ชนิดที่ไม่รู้จัก (backend ใหม่กว่า) ข้ามไป — เดิม destructure undefined แล้วหน้าแรกพัง
      const meta = ACTIVITY_ICON[a.type]
      if (!meta) continue
      const isFollow = a.type === 'NEW_FOLLOWER' || a.type === 'FOLLOWED_YOU' || a.type === 'FOLLOWED_BACK'
      list.push({
        id: `act-${a.id}`, kind: a.type === 'FOLLOWED_YOU' ? 'NEW_FOLLOWER' : a.type, icon: meta.icon, iconIsImage: meta.isImage,
        text: activityText(a, language), createdAt: a.createdAt, postId: a.postId ?? null,
        ...(isFollow && a.actorId ? { profile: { id: a.actorId, name: a.actorName } } : {}),
        ...(a.type === 'WATERED_YOUR_TREE' ? { openOwnTree: true } : {}),
      })
    }

    const now = new Date(nowMs)
    const todayStr = now.toDateString()
    const latestCompletedAtByCode = new Map<string, string>()
    const todayCountByCode = new Map<string, number>()
    for (const log of questLogs) {
      if (log.status !== 'COMPLETED' || !log.completedAt || !log.quest?.code) continue
      const prev = latestCompletedAtByCode.get(log.quest.code)
      if (!prev || log.completedAt > prev) latestCompletedAtByCode.set(log.quest.code, log.completedAt)

      if (!isSameBangkokDay(log.completedAt, now)) continue // ตัดวันตามเวลาไทยเหมือน questCompletion/backend
      todayCountByCode.set(log.quest.code, (todayCountByCode.get(log.quest.code) ?? 0) + 1)
    }

    for (const q of ALL_QUESTS) {
      if (!q.requiresQuestIds || q.requiresQuestIds.length === 0) continue
      if (latestCompletedAtByCode.has(q.code)) continue // ทำไปแล้ว ไม่ต้องแจ้ง "ปลดล็อก" อีก
      const depTimes = q.requiresQuestIds.map((code) => latestCompletedAtByCode.get(code))
      if (depTimes.some((t) => !t)) continue // ยังทำเงื่อนไขไม่ครบ ยังไม่ปลดล็อกจริง
      const confirmedDepTimes = depTimes as string[]
      const unlockedAt = confirmedDepTimes.reduce((max, t) => (t > max ? t : max), confirmedDepTimes[0])
      const questIcon = QUEST_ICONS[q.code]
      list.push({
        id: `qu-${q.code}`, kind: 'QUEST_UNLOCKED', icon: questIcon ?? q.icon, iconIsImage: !!questIcon,
        text: localizePhrase('ปลดล็อกเควสใหม่ "{name}" แล้ว', language, { name: localizeCatalogName(q.titleTh, language) }),
        createdAt: unlockedAt, questTab: CATEGORY_TO_TAB[q.category], questCode: q.code,
      })
    }

    // เควสเสริมที่ล็อกแบบ "ทำเควสประจำวันครบ N ข้อ" (isLocked + unlockAfterQuestCount) — แจ้งเมื่อ
    // วันนี้ทำเควสประจำวันของหมวดนั้นครบแล้ว และเควสเสริมนั้นยังไม่ได้ทำวันนี้
    for (const tab of Object.keys(QUEST_CATALOG_BY_TAB) as QuestTabId[]) {
      const { daily, side } = QUEST_CATALOG_BY_TAB[tab]
      const doneDailyToday = daily
        .map((d) => ({ code: d.code, at: latestCompletedAtByCode.get(d.code) }))
        .filter((d) => isSameBangkokDay(d.at, now))
        .map((d) => d.at as string)
        .sort()
      for (const q of [...daily, ...side]) {
        if (!q.isLocked) continue
        const need = q.unlockAfterQuestCount ?? 1
        if (doneDailyToday.length < need || todayCountByCode.has(q.code)) continue
        const questIcon = QUEST_ICONS[q.code]
        list.push({
          id: `qs-${q.code}-${todayStr}`, kind: 'QUEST_UNLOCKED', icon: questIcon ?? q.icon, iconIsImage: !!questIcon,
          text: localizePhrase('เควสเสริม "{name}" เปิดให้เล่นได้แล้ว', language, { name: localizeCatalogName(q.titleTh, language) }),
          createdAt: doneDailyToday[need - 1], questTab: tab, questCode: q.code,
        })
      }
    }

    // ถึงเวลาทำเควสแล้วแต่วันนี้ยังไม่ได้ทำ
    for (const r of QUEST_REMINDERS) {
      const def = findQuestByCode(r.code)
      if (!def) continue
      const [hh, mm] = r.time.split(':').map(Number)
      const at = new Date(now)
      at.setHours(hh, mm, 0, 0)
      if (at.getTime() > nowMs) continue
      const doneToday = todayCountByCode.get(r.code) ?? 0
      if (def.maxPerDay ? doneToday >= def.maxPerDay : doneToday > 0) continue
      const questIcon = QUEST_ICONS[def.code]
      list.push({
        id: `rem-${r.code}-${r.time}-${todayStr}`, kind: 'QUEST_REMINDER', icon: questIcon ?? def.icon, iconIsImage: !!questIcon,
        text: localizePhrase(r.text, language), createdAt: at.toISOString(), questTab: CATEGORY_TO_TAB[def.category], questCode: def.code,
      })
    }

    // ผลสรุปรางวัลก้าวของวันก่อนหน้า (ปิดรอบอัตโนมัติ) — ขึ้นตอนเช้า (notifyAt) ไม่ใช่ตอนตีหนึ่งที่ปิดรอบ
    for (const r of readStepSettlements(userData.id)) {
      if (r.notifyAt > now.toISOString()) continue
      const stepIcon = QUEST_ICONS['phys-vitality-steps']
      list.push({
        id: `step-settle-${r.date}`, kind: 'STEP_SETTLEMENT', icon: stepIcon ?? '🦶', iconIsImage: !!stepIcon,
        text: settlementText(r, now, language), createdAt: r.notifyAt,
      })
    }

    // สตอรี่ใหม่จากเพื่อน (คนที่เราติดตาม) — โพสต์ไม่ระบุตัวตนไม่นับ (ไม่รู้ว่าใครโพสต์)
    for (const post of posts) {
      if (post.isAnonymous || post.userId === userData.id || !isFollowing(post.userId)) continue
      if (nowMs - new Date(post.createdAt).getTime() > FRIEND_STORY_WINDOW_MS) continue
      list.push({
        id: `fs-${post.id}`, kind: 'FRIEND_STORY', icon: BADGE_ICONS.friends, iconIsImage: true,
        text: post.content
          ? localizePhrase('{name} โพสต์สตอรี่ใหม่: "{excerpt}"', language, { name: post.authorName, excerpt: `${post.content.slice(0, 40)}${post.content.length > 40 ? '…' : ''}` })
          : localizePhrase('{name} โพสต์สตอรี่ใหม่', language, { name: post.authorName }),
        createdAt: post.createdAt, postId: post.id,
      })
    }

    // [launch-run-4 H4] ข้อความแชทใหม่ — หนึ่งรายการต่อห้อง (ข้อความล่าสุด) หายเองเมื่อเปิดห้องนั้น
    for (const row of unreadChats) {
      const isPost = decodePostShare(row.lastMessage.content) !== null
      const content = row.lastMessage.content
      list.push({
        id: `msg-${row.lastMessage.id}`, kind: 'NEW_MESSAGE', icon: '💬', iconIsImage: false,
        text: isPost
          ? localizePhrase('{name} ส่งโพสต์ถึงคุณในแชท', language, { name: row.friend.username })
          : localizePhrase('{name} ส่งข้อความถึงคุณ: "{excerpt}"', language, { name: row.friend.username, excerpt: `${content.slice(0, 40)}${content.length > 40 ? '…' : ''}` }),
        createdAt: row.lastMessage.createdAt, chat: { id: row.friend.id, name: row.friend.username },
      })
    }

    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    // settledVersion: อ่านผลสรุปจาก localStorage ใหม่เมื่อระบบเพิ่งปิดรอบ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity, questLogs, posts, userData.id, isFollowing, nowMs, settledVersion, language, unreadChats])

  const unreadCount = useMemo(
    () => items.filter((n) => n.createdAt > lastSeenAt).length,
    [items, lastSeenAt],
  )

  const itemsWithRead = useMemo(
    () => items.map((n) => ({ ...n, read: readIds.includes(n.id) || n.createdAt <= previousSeenAt })),
    [items, readIds, previousSeenAt],
  )

  const markAllSeen = () => {
    setPreviousSeenAt(lastSeenAt)
    setLastSeenAt(new Date().toISOString())
  }

  const markRead = (id: string) =>
    setReadIds((prev) => (prev.includes(id) ? prev : [id, ...prev].slice(0, 200)))

  return { items: itemsWithRead, unreadCount, markAllSeen, markRead, unreadChatCount: unreadChats.length }
}
