import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import AuthLayout from '../components/auth/AuthLayout'
import { authCardStyle, authPrimaryButtonStyle } from '../components/auth/authStyles'
import { useAppContext } from '../context/AppContext'

/*============================================================================*\
  NotFound — [launch-run-2 งาน F5] หน้า 404 ของแอปสำหรับ URL ที่ไม่มีอยู่จริง
  ────────────────────────────────────────────────────────────────────────────
  เดิม route "*" เด้งกลับหน้าแรกเงียบๆ (<Navigate to="/">) ผู้ใช้ที่พิมพ์/กดลิงก์ผิดไม่รู้ว่าเกิดอะไรขึ้น
  ตอนนี้บอกชัดว่าไม่พบหน้า แล้วมีปุ่มพากลับ (ล็อกอินอยู่ → หน้าหลัก, ยังไม่ล็อกอิน → หน้าแรก)
  ใช้ AuthLayout ชุดเดียวกับหน้า Login/ForgotPassword ให้หน้าตาเข้ากับแอป
\*============================================================================*/

export default function NotFound() {
  const { t } = useLanguage()
  const { isLoggedIn, isGuest } = useAppContext()
  const target = isLoggedIn || isGuest ? '/dashboard' : '/'

  return (
    <AuthLayout title={t('notFound.title')} subtitle={t('notFound.subtitle')} logoFallback="🍂">
      <div className="auth-card" style={authCardStyle} data-testid="not-found">
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 40 }} aria-hidden="true">🍂</div>
          <p style={{ color: 'var(--lb-card-text)', fontSize: 14, lineHeight: 1.6 }}>{t('notFound.body')}</p>
          <Link to={target} replace style={{ ...authPrimaryButtonStyle(false), display: 'block', textDecoration: 'none' }}>
            {target === '/dashboard' ? t('notFound.goHome') : t('notFound.goStart')}
          </Link>
        </div>
      </div>
    </AuthLayout>
  )
}
