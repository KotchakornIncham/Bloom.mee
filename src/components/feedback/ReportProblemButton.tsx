import { useState } from 'react'
import Overlay from '../ui/Overlay'
import { getFeedbackFormUrl } from '../../config/feedback'
import { tr } from '../../i18n/phrases'
import '../leaderboard/leaderboardRow.css'
import '../ui/ui.css'
import './ReportProblemButton.css'

/*============================================================================*\
  ReportProblemButton — [launch-run-6 K2] ปุ่ม "รายงานปัญหา" (หน้าตั้งค่า + หน้าโปรไฟล์)
  ────────────────────────────────────────────────────────────────────────────
  กด → ป๊อปอัพเตือนว่าเป็นฟอร์มภายนอก ห้ามใส่รหัสผ่าน/ข้อมูลส่วนตัวที่ไม่จำเป็น
     → ลิงก์ "เปิดฟอร์ม" (target=_blank rel=noopener noreferrer) ไปที่ VITE_FEEDBACK_FORM_URL ตรงตัว
  ไม่ได้ตั้งค่า / ไม่ใช่ https:// → ไม่แสดงอะไรเลย · ไม่ส่งข้อมูลผู้ใช้ไปกับลิงก์
  formUrl ใช้ในเทสเท่านั้น (ค่าจริงอ่านจาก env ตอน build)
\*============================================================================*/

interface ReportProblemButtonProps {
  /** settings = แถวเต็มความกว้างแบบปุ่มในหน้าตั้งค่า · inline = ปุ่มเล็กกลางหน้า (หน้าโปรไฟล์)
   *  auth = ปุ่มเล็กใต้การ์ดล็อกอิน/สมัครสมาชิก [launch-run-7 L2] */
  variant?: 'settings' | 'inline' | 'auth'
  formUrl?: unknown
}

export default function ReportProblemButton({ variant = 'settings', formUrl }: ReportProblemButtonProps) {
  const [open, setOpen] = useState(false)
  const url = getFeedbackFormUrl(formUrl === undefined ? import.meta.env.VITE_FEEDBACK_FORM_URL : formUrl)
  if (!url) return null

  const label = tr('รายงานปัญหา')
  return (
    <>
      <button
        type="button"
        className={`report-problem-btn report-problem-btn--${variant}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-testid="report-problem-btn"
      >
        <span aria-hidden="true" className="report-problem-btn__icon">🐞</span>
        <span>{label}</span>
      </button>
      <Overlay open={open} onClose={() => setOpen(false)} labelledBy="report-problem-title" zIndex={1100}>
        <div className="ui-game-alert lb-card report-problem-card">
          <div className="lb-banner ui-game-alert__banner" id="report-problem-title">{label}</div>
          <div className="ui-game-alert__icon" aria-hidden="true">📝</div>
          <p className="ui-game-alert__message" id="report-problem-desc">
            {tr('ฟอร์มนี้เป็นของบริการภายนอกและจะเปิดในแท็บใหม่ ห้ามใส่รหัสผ่าน และไม่ต้องใส่ข้อมูลส่วนตัวที่ไม่จำเป็น')}
          </p>
          <div className="report-problem-card__actions">
            <button type="button" className="lb-btn lb-btn--ghost" onClick={() => setOpen(false)}>{tr('ยกเลิก')}</button>
            <a
              className="lb-btn"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-describedby="report-problem-desc"
              data-testid="report-problem-open"
              onClick={() => setOpen(false)}
            >
              {tr('เปิดฟอร์ม')}
            </a>
          </div>
        </div>
      </Overlay>
    </>
  )
}
