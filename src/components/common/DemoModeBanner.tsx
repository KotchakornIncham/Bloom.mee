import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

/** ความสูงแถบ (36px) + ระยะห่าง — ใช้ทั้งเว้นที่ (--demo-banner-h) */
const DEMO_BANNER_H = 46
import { useUser } from '../../context/UserContext'
import { useLanguage } from '../../context/LanguageContext'
import { isTesterSession } from '../../utils/testerSession'

/*============================================================================*\
  DemoModeBanner — แถบแจ้ง "โหมดทดลอง ข้อมูลไม่ถูกบันทึก" + ปุ่มออกไปหน้าเข้าสู่ระบบ
  ────────────────────────────────────────────────────────────────────────────
  แสดงตลอดเวลาที่อยู่ในโหมดทดลอง (tester session: ข้อมูลจำลองใน sessionStorage ของแท็บนี้
  ไม่เรียก backend) — เข้าได้จากปุ่ม "ลองเล่นแบบทดลอง" ในหน้า Login
  isTesterSession() อ่านจาก sessionStorage ทุก render; render ใหม่เมื่อ isLoggedIn เปลี่ยน
  (เข้า/ออกโหมดทดลองเปลี่ยน isLoggedIn เสมอ) จึงไม่ต้อง subscribe เพิ่ม
  เป็นแคปซูลเล็กบรรทัดเดียวล่างกลางจอ (บังพื้นที่น้อยที่สุด) อ่านง่ายบนจอ 360px
\*============================================================================*/

export default function DemoModeBanner() {
  const { isLoggedIn } = useUser()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const show = isLoggedIn && isTesterSession()
  // [launch-run-4 H5] ประกาศความสูงแถบนี้ให้ --gpf-safe-bottom (index.css) — ทุกหน้าเว้นที่พ้นแถบนี้ด้วย
  useEffect(() => {
    if (!show) return
    const root = document.documentElement
    root.style.setProperty('--demo-banner-h', `${DEMO_BANNER_H}px`)
    return () => { root.style.removeProperty('--demo-banner-h') }
  }, [show])

  if (!show) return null

  const exit = () => {
    // ย้ายไปหน้า Login ก่อน แล้วให้หน้า Login เป็นคนออกจากโหมดทดลองตอน mount (state.exitDemo)
    // — ถ้าออกที่นี่ RequireSession ของ /dashboard จะเห็น isLoggedIn=false ก่อน route เปลี่ยน
    // แล้วพาไปหน้า "/" แทนหน้า Login
    navigate('/login', { replace: true, state: { exitDemo: true } })
  }

  return (
    <div
      role="status"
      className="demo-mode-banner"
      data-testid="demo-banner"
      style={{
        // ล่างกลางจอ เหนือแถบเมนูล่าง (อิงโทเคนกลาง --action-bar-height ที่รวม safe-area แล้ว แทนเลขตายตัว 96px)
        position: 'fixed', bottom: 'calc(var(--action-bar-height, 85px) + 14px)', left: '50%', transform: 'translateX(-50%)',
        whiteSpace: 'nowrap',
        zIndex: 9999, display: 'flex', alignItems: 'center', gap: 8, maxWidth: 'calc(100vw - 16px)',
        padding: '4px 6px 4px 12px', borderRadius: 999, background: 'rgba(122, 74, 20, 0.92)', color: '#fff',
        // [launch-run-8 P3] จอ 320px ภาษาอังกฤษ: ปุ่ม "Exit to log in" ล้นขอบขวา (nowrap กว้างเกินจอ) → ตัวอักษรย่อตามจอ
        fontSize: 'clamp(10px, 3.3vw, 12px)', lineHeight: 1.3, boxShadow: '0 2px 8px rgba(0,0,0,0.25)', pointerEvents: 'auto',
      }}
    >
      <span>🧪 {t('demo.banner')}</span>
      <button
        type="button"
        onClick={exit}
        style={{
          border: '1px solid rgba(255,255,255,0.85)', background: 'transparent', color: '#fff', borderRadius: 999,
          padding: '3px clamp(7px, 2.5vw, 10px)', fontSize: 'inherit', cursor: 'pointer', minHeight: 28, whiteSpace: 'nowrap', flexShrink: 0,
        }}
      >
        {t('demo.exit')}
      </button>
    </div>
  )
}
