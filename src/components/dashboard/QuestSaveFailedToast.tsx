import { useEffect } from 'react'
import { useProgress } from '../../context/ProgressContext'
import { tr } from '../../i18n/phrases'
import { Z_INDEX } from '../../config/zIndex'
import './QuestSaveFailedToast.css'

/*============================================================================*\
  QuestSaveFailedToast — [launch-run-5] แจ้งเมื่อ backend บันทึกเควสไม่สำเร็จ
  ────────────────────────────────────────────────────────────────────────────
  หน้ารางวัลของเกมยังขึ้นทันทีเหมือนเดิม (ตอบสนองเร็ว) — ถ้า POST /quest-logs/complete ล้ม
  ด้วยสาเหตุใดก็ตามที่ไม่ใช่เรื่องรูป (เรื่องรูปมีป๊อปอัพ questPhotoError อยู่แล้ว) จะขึ้น toast นี้
  ให้ผู้ใช้รู้ว่าเควสยังไม่ถูกนับ · ปิดเองใน 6 วินาที หรือกดปิด · ไม่แตะตัวเลขรางวัล/กติกาเกม
\*============================================================================*/

const QUEST_SAVE_FAILED_MS = 6000

export default function QuestSaveFailedToast() {
  const { questSaveFailedKey, dismissQuestSaveFailed } = useProgress()

  useEffect(() => {
    if (questSaveFailedKey === null) return
    const id = window.setTimeout(dismissQuestSaveFailed, QUEST_SAVE_FAILED_MS)
    return () => window.clearTimeout(id)
  }, [questSaveFailedKey, dismissQuestSaveFailed])

  if (questSaveFailedKey === null) return null
  return (
    <div
      key={questSaveFailedKey}
      className="quest-save-failed-toast"
      role="alert"
      data-testid="quest-save-failed-toast"
      style={{ zIndex: Z_INDEX.tour + 20 }}
    >
      <span className="quest-save-failed-toast__icon" aria-hidden="true">⚠️</span>
      <span className="quest-save-failed-toast__text">{tr('เควสยังไม่ถูกบันทึก ลองใหม่อีกครั้ง')}</span>
      <button type="button" className="quest-save-failed-toast__close" onClick={dismissQuestSaveFailed} aria-label={tr('ปิด')}>
        ✕
      </button>
    </div>
  )
}
