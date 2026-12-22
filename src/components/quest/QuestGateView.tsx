import { isQuestFullyDoneToday, type QuestDef } from '../../config/questCatalog'
import { SAFETY_NET_CONTACTS } from '../../config/screening'
import { BADGE_ICONS, QUEST_ICONS } from '../../config/iconAssets'
import { useEffect, useState } from 'react'
import { useAppContext } from '../../context/AppContext'
import { computeCalorieTarget, loadMeals, totalCalories, MEALS_CHANGED_EVENT } from '../../utils/nutrition'
import { useStepHistory } from '../../hooks/useProgression'
import { localDateKey } from '../../services/api/progression.api'
import PageTour from '../tour/PageTour'
import { useLanguage } from '../../context/LanguageContext'
import { useCatalogName } from '../../i18n/catalogNames'
import { tr } from '../../i18n/phrases'

const STEP_JOURNEY_QUEST_CODE = 'phys-vitality-steps'

const NUTRITION_QUEST_CODE = 'phys-balanced-nutrients'

const C_4 = '#9b59d0'
const BORDER_5 = '#b785f5'
const C_6 = '#2a1635'
const C_10 = '#123528'

interface QuestGateViewProps {
  category: 'mental' | 'physical'
  quests: QuestDef[]
  isCompleted: (questCode: string) => boolean
  isLocked: (quest: QuestDef) => boolean
  /** [ใหม่] จำนวนครั้งที่ทำสำเร็จวันนี้แล้ว — ใช้โชว์ "Xx/Yx วันนี้" บนเควส isRepeatable */
  getTodayCompletionCount?: (questCode: string) => number
  onSelectQuest: (quest: QuestDef) => void
  /** เฉพาะหมวดสุขภาพจิต — ทางลัดไปกล่องความช่วยเหลือฉุกเฉิน (คงการเข้าถึงไว้ ไม่ตัดทิ้ง) */
  onOpenSafetyNet?: () => void
  /** [แก้ตามที่ระบุ] เฉพาะหมวดสุขภาพจิต — เปิดแบบประเมินสุขภาพใจ 5 ข้อ (ScreeningPage) เองได้ทุกเมื่อ */
  onOpenScreening?: () => void
  /** วันที่ทำแบบประเมินครั้งล่าสุด (ISO) — null = ยังไม่เคยทำ */
  lastScreeningAt?: string | null
  /** [ใหม่] true = เควสนี้ต้องเช็คอินอารมณ์ของวันนี้ก่อน (ดู MOOD_GATED_QUEST_CODES ใน
   * questCatalog.ts) แต่ยังไม่มี todaysMoodEntry — เดิมกดเข้าไปแล้วเจอ MoodGateScreen เงียบๆ
   * โดยไม่มีสัญลักษณ์อะไรบอกล่วงหน้าที่เมนูนี้เลย ดูเหมือนเควสพัง จึงเพิ่ม badge/tooltip บอก
   * ชัดเจนตรงนี้แทน — ไม่ใช่ isLocked จริง (ยังกดเข้าไปได้ แค่จะเจอหน้าชวนไปเช็คอินก่อน) */
  needsMoodCheckin?: (questCode: string) => boolean
}

/* [แก้ธีมสี — รอบก่อนหน้า ไม่แตะซ้ำรอบนี้] พื้นหลังมืดของทั้งสองหมวดใช้โทเคนกลาง --ae-*
   (นิยามที่ src/index.css) แทนสีฮาร์ดโค้ดเดิม — ปรับสีทีเดียวที่ index.css แล้วทุกหน้าที่ใช้
   โทนเดียวกัน (รวม OracleCardsPage.css หมวดจิตใจ) เปลี่ยนตามกันเป็นชุดเดียว
   [ตามที่ระบุรอบนี้] ห้ามแตะสีธีม/ตัวแปรใดๆ อีก — theme.bg ด้านล่างคงค่าเดิมทุกตัวเป๊ะ
   แก้แค่ "รูปแบบการจัดวางปุ่มเควส" จาก FAB วงกลม → ลิสต์แนวตั้งเต็มความกว้าง (ดู JSX ล่างสุด) */
const THEME = {
  mental: {
    bg: `radial-gradient(circle at 50% 50%, var(--ae-mental-glow) 0%, var(--ae-mental-mid) 60%, var(--ae-mental-deep) 100%)`,
    fabFrom: 'var(--purple)', fabTo: C_4,
    itemBorder: BORDER_5, itemBg: C_6,
  },
  physical: {
    bg: `radial-gradient(circle at 50% 50%, var(--ae-mist) 0%, var(--ae-deep) 60%, var(--ae-void) 100%)`,
    fabFrom: 'var(--g400)', fabTo: 'var(--g700)',
    itemBorder: 'var(--g300)', itemBg: C_10,
  },
}

/**
 * QuestGateView — หน้าหลักของหมวดสุขภาพกาย/สุขภาพจิต ใช้ร่วมกันได้ทั้ง 2 หมวดเพียงสลับธีม
 * กดแถวเควสแล้วเรียก onSelectQuest ตัวเดียวกับที่ QuestSection ใช้อยู่แล้ว (ผ่านด่านล็อก/
 * คัดกรองความเสี่ยงเดิมทุกจุด ไม่ได้ข้ามระบบใดๆ)
 *
 * [แก้ตามที่ระบุ] เดิมเป็นปุ่มวงกลม FAB มุมซ้ายล่างที่ต้องกดเปิดก่อนถึงจะเห็นไอคอนเควส
 * (ซ่อนอยู่ ผู้ใช้ต้องเดาว่ามีเมนูตรงนี้) เปลี่ยนเป็น "ลิสต์แนวตั้ง" ปุ่มยาวเต็มความกว้างจอ
 * เรียงต่อกัน ปักอยู่ค้างชิดขอบล่างเสมอ (ไม่ต้องกดเปิด/ปิดอีกต่อไป) ลำดับเควสมาจาก
 * `quests` prop ตรงๆ (GameplayFrame.tsx ส่ง [...pathQuests, ...sideQuests] ซึ่งเรียงตรงตาม
 * ลำดับที่ระบุอยู่แล้วจาก questCatalog.ts ไม่ต้องเรียงใหม่ในไฟล์นี้)
 */
export default function QuestGateView({
  category, quests, isCompleted, isLocked, getTodayCompletionCount = () => 0, onSelectQuest, onOpenSafetyNet,
  onOpenScreening, lastScreeningAt = null, needsMoodCheckin = () => false,
}: QuestGateViewProps) {
  const theme = THEME[category]
  const { userData } = useAppContext()
  const { t, tv, language } = useLanguage()
  const cn = useCatalogName()
  // วันนี้เดินถึงเป้าแล้ว → แถวเควสก้าวโชว์ "✅ ก้าวจริง · สำเร็จ" กดเปิดเควส = แผนที่เดิมที่เดินสำเร็จ (CompletedTripView)
  const stepHistory = useStepHistory()
  const todayKey = localDateKey()
  const stepToday = stepHistory.find((d) => d.date === todayKey && d.goalMet) ?? null
  // [แก้ตามที่ระบุ] แถวเควสแคลอรี่ตาม BMI บอกด้านขวาว่าวันนี้ทานไปกี่แคลอรี่แล้ว (อัปเดตทันทีที่บันทึกมื้อ)
  const calorieTarget = computeCalorieTarget(userData)
  const [caloriesToday, setCaloriesToday] = useState(() => totalCalories(loadMeals(userData.id)))
  useEffect(() => {
    const refresh = () => setCaloriesToday(totalCalories(loadMeals(userData.id)))
    refresh()
    window.addEventListener(MEALS_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(MEALS_CHANGED_EVENT, refresh)
  }, [userData.id])

  return (
    <div className="quest-gate-view" style={{ background: theme.bg }}>
      <PageTour tourId={category === 'mental' ? 'zone:mental' : 'zone:physical'} />
      {/* [ใหม่ — ตามที่ระบุ] ดาวกระพริบลอย — โครงสร้างเอฟเฟกต์เดียวกับที่หมวดสุขภาพจิตใช้อยู่แล้ว
          ในหน้าเควสไพ่ทิพย์ (ดู .oracle-page__star ใน OracleCardsPage.css) แต่ยกมาใช้ที่ระดับ
          หน้าประตูเควส (QuestGateView) ทั้ง 2 หมวดเลย เพราะเดิมหน้านี้ (ต่างจาก OracleCardsPage)
          ยังไม่มีเอฟเฟกต์ลอยตกแต่งใดๆ ทั้งที่พื้นหลังมืดเหมือนกัน — สีดาวเป็นสีขาวเดียวกันทั้ง
          2 หมวด (ดาวไม่มีสีของตัวเอง) ส่วน "โทนเขียว" ของหมวดกายมาจาก theme.bg เดิมอยู่แล้ว
          (--ae-mist/--ae-deep/--ae-void) ไม่ต้องแก้สีดาวแยก */}
      <div className="quest-gate-view__stars" aria-hidden="true">
        {Array.from({ length: 22 }).map((_, i) => (
          <span
            key={i}
            className="quest-gate-view__star"
            style={{
              left: `${(i * 37) % 100}%`,
              top: `${(i * 53) % 90}%`,
              animationDelay: `${(i % 10) * 0.3}s`,
            }}
          />
        ))}
      </div>

      <div className="quest-gate-view__list" data-tour="gate-list">
        {quests.map((q) => {
          const locked = isLocked(q)
          // [แก้บั๊ก — ตามที่ระบุ] เดิม done = isCompleted(q.code) ตรงๆ — สำหรับเควสทั่วไปถูกต้อง
          // แต่เควสที่มี maxPerDay (เช่น phys-pure-water เล่นได้ 10 ครั้ง/วัน) quest.api.ts
          // (isRepeatable branch) เพิ่ม log ใหม่สถานะ COMPLETED ทุกครั้งที่เล่นสำเร็จ — isCompleted
          // เช็คแค่ "มี log ไหนสถานะ COMPLETED บ้างไหม" จึงเป็นจริงตั้งแต่เล่นรอบแรก ทำให้ขึ้น
          // "✓ สำเร็จแล้ว" ทันทีทั้งที่เพิ่งเล่นไป 1/10 — ย้ายตรรกะไปรวมไว้ที่
          // isQuestFullyDoneToday() ใน questCatalog.ts จุดเดียว (เดิมเขียนซ้ำแยกไว้ที่นี่ ทำให้
          // LearningQuestMap.tsx อีกจุดยังมีบั๊กเดียวกันหลงเหลืออยู่ — ดู comment ที่ฟังก์ชันนั้น)
          const playsToday = q.isRepeatable ? getTodayCompletionCount(q.code) : 0
          const done = isQuestFullyDoneToday(q, isCompleted, getTodayCompletionCount)
          // ต้องเช็คอินอารมณ์ก่อน — ไม่ใช่ "ล็อกจริง" (ยังกดเข้าไปได้ แค่จะเจอหน้าชวนไป
          // เช็คอินก่อนหน้าเควสจริง) จึงไม่ disable ปุ่ม แค่โชว์ป้ายบอกแยกจาก lock
          const moodGated = !done && !locked && needsMoodCheckin(q.code)
          const stepSuccess = q.code === STEP_JOURNEY_QUEST_CODE && stepToday
          return (
            <button
              key={q.code}
              className="quest-gate-view__row"
              disabled={locked && !stepSuccess}
              title={stepSuccess ? t('questGate.viewTodayTrip') : moodGated ? t('questGate.moodFirstHint') : cn(q.titleTh)}
              onClick={() => onSelectQuest(q)}
            >
              <span className="quest-gate-view__row-icon">
                {/* [แก้ตามที่ระบุ — ตัวเลือก B] ใช้ไฟล์ภาพจริงถ้ามี (จับคู่ตาม quest.code) แบบ
                    "เปล่าๆ ไม่มีขอบ/พื้นหลัง" — ตัดวงกลมไล่สี (theme.fabFrom/fabTo) ที่เคยอยู่
                    หลังไอคอนออกทั้งหมด เพราะไฟล์ภาพจริงเป็นป้ายตราสัญลักษณ์แนวนอน (~845x461,
                    พื้นหลังโปร่งใสจริง ตรวจแล้วด้วย colorType=6/RGBA) ถ้าครอบด้วย object-fit:
                    cover ในวงกลมจะครอปริบบิ้น/ข้อความในภาพทิ้งไปเยอะ ดูไม่สวย ทั้ง 2 หมวด
                    (กาย/ใจ) พื้นหลังลิสต์เป็นสีเข้มอยู่แล้ว ไอคอนพื้นโปร่งใสจึงกลมกลืนดีโดยไม่ต้อง
                    มีกรอบวงกลมมาช่วย — เควสที่ไม่มีไฟล์ (know-guardian-of-rest,
                    know-ten-year-forest — ไม่อยู่ในหมวดกาย/ใจอยู่แล้ว แต่กันไว้เผื่ออนาคต) ยัง
                    fallback เป็น q.icon (emoji เดิม) */}
                {QUEST_ICONS[q.code]
                  ? <img src={QUEST_ICONS[q.code]} className="quest-gate-view__row-icon-img" alt={cn(q.titleTh)} />
                  : q.icon}
              </span>
              <span className="quest-gate-view__row-title">{cn(q.titleTh)}</span>
              {q.code === NUTRITION_QUEST_CODE && (
                <span
                  className={`quest-gate-view__row-kcal${calorieTarget !== null && caloriesToday > calorieTarget ? ' is-over' : ''}`}
                  title={t('questGate.kcalTodayHint')}
                >
                  {tv('questGate.kcalToday', { eaten: caloriesToday.toLocaleString(), target: calorieTarget !== null ? ` / ${calorieTarget.toLocaleString()}` : '' })}
                </span>
              )}
              {stepSuccess && (
                <span className="quest-gate-view__row-status quest-gate-view__row-status--done quest-gate-view__row-status--steps">
                  {tv('questGate.stepsDone', { steps: stepSuccess.steps.toLocaleString() })}
                </span>
              )}
              {q.isRepeatable && q.code !== STEP_JOURNEY_QUEST_CODE && (
                <span
                  className="quest-gate-view__row-status quest-gate-view__row-status--repeat"
                  title={q.maxPerDay ? tv('questGate.repeatToday', { n: playsToday, max: q.maxPerDay }) : t('questGate.repeatMany')}
                >
                  🔁{q.maxPerDay ? ` ${playsToday}/${q.maxPerDay}` : ''}
                </span>
              )}
              {done && !stepSuccess && <span className="quest-gate-view__row-status quest-gate-view__row-status--done">{t('questGate.done')}</span>}
              {!done && locked && !stepSuccess && <span className="quest-gate-view__row-status quest-gate-view__row-status--locked">{t('questGate.locked')}</span>}
              {!done && !locked && moodGated && (
                <span className="quest-gate-view__row-status quest-gate-view__row-status--mood"><img src={BADGE_ICONS.checkin} className="icon-img" alt="" style={{ width: '2.2em', height: '2.2em', margin: '-.6em -.5em' }} /> {t('questGate.checkinFirst')}</span>
              )}
            </button>
          )
        })}

        {/* [ตามที่ระบุ] หมวดสุขภาพกาย — เว้นที่ว่างท้ายลิสต์ไว้เฉยๆ ไม่ต้องมีข้อความ */}
        {category === 'physical' && <div className="quest-gate-view__list-spacer" aria-hidden="true" />}

        {/* [ใหม่ — ข้อ D5] แถบศูนย์ฉุกเฉิน เฉพาะหมวดสุขภาพจิต — ไม่ใช่เควส กดแล้วไม่เข้า
            flow เล่นเควสใดๆ ทั้งสิ้น แสดงเบอร์สายด่วนสุขภาพจิตกรมสุขภาพจิต (1323) ตรงๆ ในแถบ
            เลย (ข้อมูลจาก config/screening.ts ตัวเดียวกับที่ SafetyNetPage.tsx ใช้อยู่แล้ว —
            ไม่ได้พิมพ์เบอร์ขึ้นใหม่ที่นี่ กันเบอร์ 2 จุดไม่ตรงกันในอนาคต) กดทั้งแถบเปิด
            SafetyNetPage เต็มรูปแบบ (ช่องทางอื่นๆ + disclaimer) ถ้ามี onOpenSafetyNet ส่งมา
            [ต้องให้เจ้าของโปรเจกต์ตรวจสอบ] ควรยืนยันว่าเบอร์ 1323 ยังเป็นเบอร์ปัจจุบันจริง
            ก่อนขึ้นโปรดักชัน — ไม่ได้แต่งเบอร์ขึ้นเอง ใช้ค่าที่มีอยู่แล้วในระบบ */}
        {/* [แก้ตามที่ระบุ] แบบประเมินสุขภาพใจ 5 ข้อ — เดิมเด้งเองเฉพาะตอนอารมณ์ลบติดกัน 3 วัน/ครบรอบ 30 วัน
            ผู้ใช้จึงไม่เคยเห็น ตอนนี้กดทำเองได้ที่นี่ (เหนือสายด่วน) + บอกวันที่ทำล่าสุด */}
        {category === 'mental' && onOpenScreening && (
          <button
            type="button"
            className="quest-gate-view__safety-banner quest-gate-view__screening-banner"
            data-tour="gate-screening"
            onClick={onOpenScreening}
            title={t('questGate.screening')}
          >
            <img src={BADGE_ICONS.medicalBox} alt="" className="quest-gate-view__safety-banner-img" />
            <span className="quest-gate-view__safety-banner-text">
              <strong>{t('questGate.screening')}</strong>
              <small>
                {lastScreeningAt
                  ? tv('questGate.screeningLast', { date: new Date(lastScreeningAt).toLocaleDateString(language === 'en' ? 'en-US' : 'th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) })
                  : t('questGate.screeningNever')}
              </small>
            </span>
          </button>
        )}

        {category === 'mental' && (
          <button
            type="button"
            className="quest-gate-view__safety-banner"
            data-tour="gate-safety"
            onClick={onOpenSafetyNet}
            title={t('questGate.safetyNet')}
          >
            <span className="quest-gate-view__safety-banner-icon">{SAFETY_NET_CONTACTS[0].icon}</span>
            <span className="quest-gate-view__safety-banner-text">
              <strong>{tr(SAFETY_NET_CONTACTS[0].title)}</strong>
              <small>{tr(SAFETY_NET_CONTACTS[0].subtitle)}</small>
            </span>
          </button>
        )}
      </div>

      <style>{`
        .quest-gate-view {
          position: absolute; inset: 0; z-index: 10; overflow: hidden;
        }
        /* [แก้ตามที่ระบุ ยกเลิกงานรอบก่อน] เคยเพิ่มวิดีโอพื้นหลัง (Physical-intro.mp4) +
           overlay มืดทับให้หมวดสุขภาพกาย ยกเลิกแล้วตามที่ระบุ กลับไปใช้ theme.bg (gradient/
           สีทึบ) ตรงๆ เหมือนโครงสร้างเดิมของ QuestGateView ก่อนเพิ่มวิดีโอ (โทนเขียวของหมวด
           สุขภาพกายมาจาก --ae-mist/--ae-deep/--ae-void ใน theme.bg อยู่แล้ว แยกจากโทนม่วง
           ของหมวดสุขภาพจิตอย่างชัดเจน ไม่ต้องเพิ่มรูป/วิดีโอใดๆ อีก) ดาวกระพริบด้านล่างยังคง
           ไว้ตามเดิม (ไม่ได้อยู่ในขอบเขตที่ขอให้ยกเลิกรอบนี้) */
        /* [ใหม่ ดาวกระพริบ] อยู่เหนือพื้นหลัง (z-index:2) แต่ใต้ลิสต์เควส (z-index:20) 
           ใช้โครงเดียวกับ .oracle-page__star (OracleCardsPage.css): จุดเล็กสีขาว กระพริบด้วย
           opacity อย่างเดียว (ไม่แตะ layout/transform หนักๆ กันเปลือง performance) */
        .quest-gate-view__stars { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
        .quest-gate-view__star {
          position: absolute;
          width: 3px; height: 3px; border-radius: 50%;
          background: var(--fixed-white);
          animation: questGateStarTwinkle 2.4s ease-in-out infinite;
        }
        @keyframes questGateStarTwinkle {
          0%, 100% { opacity: 0.2; }
          50% { opacity: 1; }
        }
        /* [แก้ตามที่ระบุ ลบลิงก์ "ต้องการความช่วยเหลือด่วน?"] ซ้ำซ้อนกับแถบศูนย์ฉุกเฉิน
           (.quest-gate-view__safety-banner) ที่อยู่ท้ายลิสต์อยู่แล้ว (เบอร์ 1323 เดียวกัน)
           ตัด element/ปุ่มนี้ออกจาก JSX ทั้งหมดแล้ว (ดูด้านบน) ลบ CSS ที่ไม่มีใครใช้ทิ้งด้วย

           [แก้ตามที่ระบุ ข้อ 3] เดิม .quest-gate-view__list ยึด "bottom:0" อย่างเดียว
           (ไม่มี top) แล้วจำกัดสูงสุดด้วย max-height:72% พอเนื้อหาสั้นกว่าที่ max-height
           อนุญาต (เช่น หมวดกายมีแค่ 4 เควส) กล่องจะหด "สูงเท่าเนื้อหา" แล้วลอยขึ้นจากขอบล่าง
           เหลือพื้นที่ว่างเปล่าด้านบนระหว่างป้ายหัวข้อโซนกับปุ่มเควสตัวแรกเยอะมาก เปลี่ยนมา
           ยึด "top:95px" ตรงๆ แทน (ค่าเดียวกับระยะเว้น navbar มาตรฐานที่ใช้ทั่วระบบ เช่น
           SettingsModal Overlay/SubModalTemplate) ปุ่มเควสตัวแรกจึงอยู่ห่างจากขอบบนจอ (ใต้
           ป้ายหัวข้อโซนที่ลอยอยู่ top:12px ของ QuestSection.tsx) คงที่เสมอไม่ว่าจะมีกี่เควส
           ไม่ต้องพึ่ง max-height เป็นเปอร์เซ็นต์อีกต่อไป (ลบ media query mobile ที่เคยปรับ
           max-height แยกทิ้งด้วย เพราะ top+bottom กำหนดความสูงที่เหลือให้เองอัตโนมัติ) */
        .quest-gate-view__list {
          position: absolute; top: 95px; left: 0; right: 0; bottom: 0; z-index: 20;
          display: flex; flex-direction: column; gap: 10px;
          overflow-y: auto;
          padding: 4px 16px calc(var(--gpf-safe-bottom, 0px) + 20px);
          background: linear-gradient(180deg, transparent 0%, var(--glass-b-30) 35%, var(--glass-b-55) 100%);
        }
        .quest-gate-view__row {
          width: 100%; display: flex; align-items: center; gap: 14px;
          padding: 10px 16px 10px 10px; border-radius: 20px;
          background: ${theme.itemBg}; border: 2px solid ${theme.itemBorder};
          color: var(--fixed-white); cursor: pointer; text-align: left; flex-shrink: 0;
          box-shadow: 0 6px 16px var(--glass-b-35);
          transition: transform .15s ease, filter .15s ease;
        }
        .quest-gate-view__row:hover:not(:disabled) { transform: translateX(4px); filter: brightness(1.12); }
        .quest-gate-view__row:disabled { cursor: not-allowed; opacity: .55; }
        /* [แก้ตามที่ระบุ ตัวเลือก B] เอาวงกลมไล่สี/เงาออก เหลือแค่กล่องขนาดคงที่ 2.5cm ไว้
           จัดตำแหน่งไอคอน ไม่มีพื้นหลัง/ขอบ/เงาอีกต่อไป */
        .quest-gate-view__row-icon {
          /* [แก้ตามที่ระบุ] รูปเควสหน้าแรกของหมวดกาย/ใจเล็กลงอีกนิด (เคย 2.9cm) จอเล็กย่อตามความกว้าง */
          flex-shrink: 0; width: min(2.4cm, 19vw); height: min(2.4cm, 19vw);
          display: flex; align-items: center; justify-content: center; font-size: 22px;
        }
        .quest-gate-view__row-icon-img {
          width: 100%; height: 100%; object-fit: contain;
        }
        .quest-gate-view__row-title {
          flex: 1; min-width: 0; font-family: var(--font-display); font-weight: 700; font-size: 20px;
        }
        .quest-gate-view__row-kcal {
          flex-shrink: 0; font-family: var(--font-display); font-size: 13px; padding: 4px 10px; border-radius: 99px;
          background: var(--glass-w-15); color: var(--fixed-white); white-space: nowrap;
        }
        .quest-gate-view__row-kcal.is-over { color: #FF6B6B; font-weight: 800; }
        :root:not([data-theme="dark"]) .quest-gate-view__row-kcal { background: var(--fixed-white); color: var(--n900); border: 1px solid var(--g300); }
        :root:not([data-theme="dark"]) .quest-gate-view__row-kcal.is-over { color: #D62828; }
        @media (max-width: 480px) { .quest-gate-view__row-kcal { font-size: 11.5px; padding: 3px 8px; } }
        .quest-gate-view__row-status {
          flex-shrink: 0; font-size: 10.5px; font-weight: 800; padding: 6px 10px; border-radius: var(--r-pill);
          white-space: nowrap;
        }
        .quest-gate-view__row-status--done { background: var(--g500); color: var(--fixed-white); }
        .quest-gate-view__row-status--locked { background: var(--glass-b-60); color: var(--fixed-white); }
        /* [ใหม่] ต้องเช็คอินอารมณ์ก่อน ตั้งใจให้หน้าตาต่างจาก lock จริงๆ (กรอบ/ตัวอักษรสีทอง
           อ่อนบนพื้นกระจกใส ไม่ใช่ป้ายทึบสีเข้ม) เพราะไม่ได้กดไม่ได้ แค่จะพาไปเช็คอินก่อนเท่านั้น */
        .quest-gate-view__row-status--mood { background: var(--glass-w-15); color: var(--fixed-white); border: 1px solid var(--ae-sun); }
        /* [ใหม่] ป้าย "เล่นซ้ำได้" โทนเขียวอมฟ้าของ Aether (--ae-glow) แยกจาก done/locked/mood
           ทั้งหมด เพราะไม่ใช่สถานะเควส แต่เป็นคุณสมบัติของเควสเอง โชว์คู่กับ status chip อื่นได้ */
        .quest-gate-view__row-status--repeat { background: var(--glass-w-15); color: var(--ae-glow); border: 1px solid var(--ae-glow); }
        /* [launch-run-8 P3] จอ ≤400px: ป้าย "เช็คอินก่อน" (ไม่หด) บีบชื่อเควสเหลือ ~67px (คำละบรรทัด, EN 320px)
           → ให้แถวขึ้นบรรทัดใหม่ได้ ชื่อเควสกว้างอย่างน้อย 120px ป้ายตัวแรกหลังชื่อชิดขวาในบรรทัดถัดไป
           (ไม่ใช้ basis auto: ชื่อยาวจะตกไปอยู่ใต้รูปเควสแทน — ลองแล้ว) */
        @media (max-width: 400px) {
          .quest-gate-view__row { flex-wrap: wrap; row-gap: 4px; }
          .quest-gate-view__row-title { flex: 1 1 120px; }
          .quest-gate-view__row-title + * { margin-left: auto; }
        }

        .quest-gate-view__list-spacer { min-height: 56px; flex-shrink: 0; }

        /* [ใหม่ ข้อ D5] แถบศูนย์ฉุกเฉิน ท้ายลิสต์หมวดสุขภาพจิตเท่านั้น ตั้งใจให้ "นิ่ง"
           ไม่มีแอนิเมชัน สีสงบ (ขาว/เทาอ่อนโปร่งแสง ไม่ใช่โทนม่วง/ชมพูจัดแบบปุ่มเควส) แยกให้
           เห็นชัดว่านี่ไม่ใช่เควส ไม่มี icon แบบวงกลมไล่สี ไม่มี hover เลื่อนซ้าย-ขวา */
        .quest-gate-view__safety-banner {
          width: 100%; display: flex; align-items: center; gap: 14px;
          padding: 12px 16px; border-radius: 20px; margin-top: 2px;
          background: var(--glass-w-10); border: 1.5px solid var(--glass-w-22);
          color: var(--fixed-white); cursor: pointer; text-align: left; flex-shrink: 0;
        }
        .quest-gate-view__safety-banner:hover { background: var(--glass-w-16); }
        .quest-gate-view__safety-banner-icon { flex-shrink: 0; font-size: 24px; line-height: 1; }
        .quest-gate-view__safety-banner-img { flex-shrink: 0; width: 60px; height: 60px; margin: -8px 0; object-fit: contain; } /* [แก้ตามที่ระบุ] กล่องพยาบาลใหญ่ขึ้น (เดิม 32px) */
        .quest-gate-view__safety-banner-text { display: flex; flex-direction: column; gap: 2px; }
        .quest-gate-view__safety-banner-text strong { font-family: var(--font-display); font-size: var(--fs-sm); }
        .quest-gate-view__safety-banner-text small { font-size: var(--fs-xs); color: var(--glass-w-70); }

        /* ═══ ธีมสว่าง [แก้ตามที่ระบุ] หน้าเควสสุขภาพกาย/สุขภาพจิตเป็นเขียวอ่อนสีเดียวกับกรอบ
           กระดานจัดอันดับ (ธีมมืดยังเป็นฉากเข้มแบบเดิมทุกอย่าง theme.bg/itemBg เดิมไม่แตะ)
           พื้นมาจาก inline style (theme.bg) จึงต้อง !important ทับเฉพาะธีมสว่าง ═══ */
        :root:not([data-theme="dark"]) .quest-gate-view {
          background: linear-gradient(180deg, var(--leaf-soft) 0%, var(--g100) 55%, var(--leaf-soft-strong) 100%) !important;
        }
        :root:not([data-theme="dark"]) .quest-gate-view__star { background: var(--g500); }
        :root:not([data-theme="dark"]) .quest-gate-view__list { background: none; }
        :root:not([data-theme="dark"]) .quest-gate-view__row {
          background: linear-gradient(180deg, color-mix(in srgb, var(--fixed-white) 70%, var(--leaf-soft)) 0%, var(--leaf-soft) 100%);
          border-color: color-mix(in srgb, var(--coin) 70%, var(--g600));
          color: var(--n900);
          box-shadow: 0 4px 0 color-mix(in srgb, var(--g600) 45%, transparent), 0 8px 18px var(--glass-b-15);
        }
        :root:not([data-theme="dark"]) .quest-gate-view__row:hover:not(:disabled) { filter: brightness(1.03); }
        :root:not([data-theme="dark"]) .quest-gate-view__row-status--mood { background: var(--fixed-white); color: var(--n900); border-color: var(--coin); }
        :root:not([data-theme="dark"]) .quest-gate-view__row-status--repeat { background: var(--fixed-white); color: var(--g700); border-color: var(--g400); }
        :root:not([data-theme="dark"]) .quest-gate-view__safety-banner {
          background: color-mix(in srgb, var(--fixed-white) 60%, transparent);
          border-color: color-mix(in srgb, var(--g700) 25%, transparent);
          color: var(--n900);
        }
        :root:not([data-theme="dark"]) .quest-gate-view__safety-banner:hover { background: color-mix(in srgb, var(--fixed-white) 80%, transparent); }
        :root:not([data-theme="dark"]) .quest-gate-view__safety-banner-text small { color: color-mix(in srgb, var(--n900) 70%, transparent); }
        :root:not([data-theme="dark"]) .quest-gate-view__list::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--g700) 30%, transparent); }

        .quest-gate-view__list::-webkit-scrollbar { width: 4px; }
        .quest-gate-view__list::-webkit-scrollbar-thumb { background: var(--glass-w-30); border-radius: 99px; }

        /* [ใหม่ ข้อ D2] เดสก์ท็อปขึ้นไป (≥1024px) ปุ่มเควสจัดกึ่งกลางจอแทนเต็มความกว้าง
           ใช้ px ตรงๆ (ไม่ใช้หน่วย cm เพราะอิงสมมติฐาน 96dpi ที่จอจริงมักไม่ตรงเป๊ะ) ไม่ใช้กับ
           มือถือ/แท็บเล็ต (ปุ่มยังเต็มความกว้างเหมือนเดิมตามที่ระบุ)

           [แก้ตามที่ระบุ] เดิม max-width: 302px (~8cm) สั้น/เล็กเกินไปไม่สมส่วนกับพื้นที่จอใหญ่ 
           ไอคอนอย่างเดียวก็กิน 2.5cm (~94.5px ที่ 96dpi) ของความกว้างนั้นไปแล้วเกือบ 1 ใน 3
           เหลือพื้นที่ให้หัวข้อ+ป้ายสถานะแคบมาก ขยายเป็น 520px แทน (ใกล้เคียง max-width ของ
           การ์ด/แผงเนื้อหากึ่งกลางจออื่นในแอปที่ใช้ช่วง 420-480px เช่น .oracle-page__reading-view
           440px, .camera-capture__review-controls 420px 520px ให้ปุ่มเควสซึ่งเป็นรายการยาว
           ทั้งแถวยาวสมส่วนกว่าเล็กน้อยโดยยังไม่กว้างจนรู้สึกโล่งเกินไปบนจอกว้างมากๆ) ใช้ component
           เดียวกันทั้งหมวดสุขภาพจิตและสุขภาพกาย จึงแก้จุดเดียวได้ผลทั้งสองหมวด (ไม่มี override
           เฉพาะหมวดที่ไหนอีก ยืนยันด้วย grep ทั้งโปรเจกต์แล้วว่าไม่มีไฟล์อื่นอ้างถึง class นี้) */
        @media (min-width: 1024px) {
          .quest-gate-view__list { align-items: center; }
          .quest-gate-view__row,
          .quest-gate-view__safety-banner { max-width: 520px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .quest-gate-view__icon, .quest-gate-view__shadow, .quest-gate-view__star { animation: none; }
        }
      `}</style>
    </div>
  )
}
