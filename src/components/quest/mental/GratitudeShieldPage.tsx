import { useState } from 'react'
import { getGratitudeReflection } from '../../../services/aiSummaryService'
import { useAppContext } from '../../../context/AppContext'
import { useLockBodyScroll } from '../../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../../hooks/useEscapeKey'
import IntroVideoSequence from './shared/IntroVideoSequence'
import ParchmentJournalEditor from './shared/ParchmentJournalEditor'
import JournalHistoryModal from './shared/JournalHistoryModal'
import { QUEST_ICONS } from '../../../config/iconAssets'

import './GratitudeShieldPage.css'
import { BADGE_ICONS } from '../../../config/iconAssets'
import PageTour from '../../tour/PageTour'
import { tr } from '../../../i18n/phrases'

const C_1 = '#FFB020'
const C_2 = '#FFB020'
const C_3 = '#FFB020'
const C_4 = '#FFB020'
/** [เพิ่มตามที่ระบุ — ข้อ 10] ปุ่ม "เริ่มเขียน" ของเควสนี้ใช้เหลืองพาสเทลของตัวเอง แทน
 *  gradient ส้ม-ม่วง (theme.gold + accent เดิม) ที่ใช้ร่วมกับ Reframer Journal */

/** รหัสอ้างอิงเควสเกราะแห่งความขอบคุณ */
const QUEST_CODE = 'ment-gratitude-shield'

interface GratitudeShieldPageProps {
  /** [ใหม่] วันนี้ทำเควสนี้ไปแล้วหรือยัง — ส่งมาจาก GameplayFrame (อ้างอิง quest_logs จริง)
   *  ใช้ตัดสิน 3 อย่าง: ข้ามวิดีโอ intro, แสดงหน้าสรุปแทนหน้าเขียน, และไม่แจกรางวัลซ้ำ */
  alreadyCompleted: boolean
  /** คอลแบ็กฟังก์ชันเมื่อทำเควสเสร็จสิ้น (แจกรางวัล) */
  onComplete: () => void
  /** คอลแบ็กฟังก์ชันเมื่อกดปิดหน้าจอ */
  onClose: () => void
}

/**
 * GratitudeShieldPage — คอมโพเนนต์หน้าจอเควส "เกราะแห่งความขอบคุณ"
 * เน้นการบันทึก "เรื่องดีๆ ในแต่ละวัน" (Positive Bias) โทนสีทอง/อบอุ่น
 */
export default function GratitudeShieldPage({ alreadyCompleted, onComplete, onClose }: GratitudeShieldPageProps) {
  // ล็อกการสกอร์ลของ Body เมื่อเปิดหน้านี้
  useLockBodyScroll()

  // ดึงข้อมูลประวัติการบันทึกและฟังก์ชันบันทึกข้อมูลจาก Context
  const { journalEntries, handleAddJournalEntry, userData } = useAppContext()

  /* สถานะเปิด/ปิด วิดีโอ Intro และ หน้าต่างประวัติย้อนหลัง
     [เปลี่ยน] วิดีโอ intro เล่นเฉพาะรอบแรกของวัน — ถ้าทำไปแล้วผู้ใช้ต้องรอวิดีโอซ้ำ
     ทุกครั้งที่แวะเข้ามาดูประวัติ ซึ่งกลายเป็นอุปสรรคแทนที่จะเป็นบรรยากาศ */
  const [showIntro, setShowIntro] = useState(!alreadyCompleted)
  const [showHistory, setShowHistory] = useState(false)

  /* [ใหม่] ผู้ใช้ที่ทำครบแล้วกด "บันทึกสิ่งดีๆ เพิ่ม" — เขียนต่อได้ เก็บลงประวัติจริง
     แต่ไม่ได้รางวัลซ้ำ (ดู onComplete ด้านล่างที่เช็ค alreadyCompleted ก่อนแจก) */
  const [isWritingMore, setIsWritingMore] = useState(false)

  // จัดการการกดปุ่ม ESC: หากเปิดหน้าต่างประวัติอยู่ให้ปิดประวัติก่อน หากไม่ได้เปิดให้ปิดหน้ารวม
  useEscapeKey(() => {
    if (showHistory) setShowHistory(false)
    else onClose()
  })

  // ดึงเฉพาะรายการบันทึกที่เป็นของเควสนี้
  const myEntries = journalEntries.filter((e) => e.questCode === QUEST_CODE)

  // 1. แสดงวิดีโอเกริ่นนำ (Intro Sequence) — เฉพาะรอบแรกของวันเท่านั้น
  if (showIntro && !alreadyCompleted) {
    return (
      <IntroVideoSequence
        videoSrc="/assets/videos/quest-mental/Gratitude-Shield.mp4"
        audioSrc="/assets/sounds/Gratitude-Shield.mp3"
        overlayText={tr('ยินดีต้อนรับสู่ คำขอบคุณ วันนี้คุณอยากขอบคุณใคร? สิ่งดีๆ ที่คุณทำ หรือความใจดีที่ใครสักคนมอบให้ มาเรียบเรียงเป็นถ้อยคำขอบคุณจากใจกัน')}
        accent={C_1}
        onComplete={() => setShowIntro(false)}
      />
    )
  }

  // 2. [ใหม่] ทำครบแล้วของวันนี้ → แสดงหน้าสรุป ไม่พาไปเขียนทันที
  //    เพื่อให้ผู้ใช้รู้ว่าภารกิจวันนี้สำเร็จแล้ว และเลือกเองว่าจะเขียนเพิ่มหรือไม่
  if (alreadyCompleted && !isWritingMore) {
    return (
      <div className="gratitude-shield-page gratitude-shield-page--done">
        <div className="gratitude-shield-done quest-done-card">
          <div className="lb-banner quest-done-card__banner">{tr('ทำแล้ววันนี้')}</div>
          <div className="gratitude-shield-done__icon">🛡️</div>
          <h2 className="gratitude-shield-done__title">{tr('ถ้อยคำขอบคุณของคุณถูกเก็บไว้แล้ว')}</h2>
          <p className="gratitude-shield-done__body">
            {tr('คุณได้เก็บคำขอบคุณของวันนี้ไว้เรียบร้อย')}<br />
            {tr('หากมีเรื่องดีๆ ที่อยากจดจำไว้อีก สามารถเขียนเพิ่มได้นะ (เก็บลงประวัติ แต่ไม่ได้รางวัลซ้ำ)')}
          </p>
          <div className="gratitude-shield-done__actions">
            <button className="lb-btn lb-btn--wide" onClick={() => setIsWritingMore(true)}>
              {tr('เขียนคำขอบคุณเพิ่ม')}
            </button>
            <button className="lb-btn lb-btn--wide" onClick={() => setShowHistory(true)}>
              {tr('ดูประวัติคำขอบคุณ')}
            </button>
            <button className="lb-btn lb-btn--ghost lb-btn--wide" onClick={onClose}>
              {tr('ปิดหน้าต่าง')}
            </button>
          </div>
        </div>

        {showHistory && (
          <JournalHistoryModal
            theme="golden"
            accent={C_2}
            title={tr('ประวัติคำขอบคุณ')}
            entries={myEntries}
            onClose={() => setShowHistory(false)}
          />
        )}
      </div>
    )
  }

  // 3. แสดงหน้าจอเขียนบันทึกและปุ่มเปิดประวัติ
  return (
    <div className="gratitude-shield-page">
      {/* ปุ่มปิดหน้าจอหลัก (มุมขวาบน) */}
      <PageTour tourId="quest:ment-gratitude-shield" />
      <button onClick={onClose} title={tr('ปิด')} className="gratitude-shield-page__close" data-tour="quest-close">
        <img src={BADGE_ICONS.close} className="icon-img" alt="" />
      </button>

      {/* [ย้ายตามที่ระบุ — ข้อ 12] ป้ายลอยมุมซ้ายบน "ประวัติเกราะแห่งความขอบคุณ" ย้ายไปเป็น
          การ์ดเปิด modal ที่หน้าโปรไฟล์แล้ว (ดู ProfilePage.tsx) — ลบปุ่มซ้ำจากหน้าเควสนี้ */}

      {/* บล็อกกระดาษบันทึกแบบโหมดสีทอง (Golden Theme) */}
      <ParchmentJournalEditor
        theme="golden"
        accent={C_3}
        askIconSrc={QUEST_ICONS[QUEST_CODE]}
        askQuestion={alreadyCompleted
          ? tr('ยังมีใครหรือสิ่งไหนที่อยากขอบคุณเพิ่มอีกไหม?')
          : tr('วันนี้คุณอยากขอบคุณใคร? สิ่งดีๆ ที่คุณได้ทำ หรือใครสักคนที่ทำให้วันนี้ดีขึ้น เล่าให้ฟังหน่อย')}
        placeholder={tr('แตะที่กระดาษแล้วเริ่มเขียนคำขอบคุณ...')}
        submitLabel={tr('บันทึก')}
        generateReflection={async (text) => {
          // เรียกใช้งาน AI เพื่อสร้างคำสะท้อนแง่บวกจากสิ่งที่ผู้ใช้เขียน
          const res = await getGratitudeReflection({ gratitudeText: text })
          return res.reflection
        }}
        onSaveEntry={(originalText, aiReframedText) =>
          handleAddJournalEntry({ questCode: QUEST_CODE, originalText, aiReframedText })
        }
        // [launch-run-7 N4] ร่างคำขอบคุณอยู่ในเครื่องแบบเดียวกับไดอะรี่ (M4) — ปิดหน้ากลางคันแล้วกลับมาข้อความยังอยู่
        draftKey={`bloom:journal-draft:${QUEST_CODE}:${userData.id}`}
        onComplete={() => {
          // [ใหม่] แจกรางวัลเฉพาะรอบแรกของวัน — รอบเขียนเพิ่มบันทึกลงประวัติอย่างเดียว
          // (onSaveEntry ด้านบนทำงานทุกครั้งอยู่แล้ว ข้อความจึงไม่หายไปไหน)
          if (!alreadyCompleted) onComplete()
          onClose()
        }}
      />

      {/* Modal แสดงรายการบันทึกย้อนหลัง (แสดงเมื่อกดปุ่มประวัติ) */}
      {showHistory && (
        <JournalHistoryModal
          theme="golden"
          accent={C_4}
          title={tr('ประวัติคำขอบคุณ')}
          entries={myEntries}
          onClose={() => setShowHistory(false)}
        />
      )}
    </div>
  )
}