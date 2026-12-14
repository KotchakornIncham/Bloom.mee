import { useRef, useState, type FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAppContext } from '../context/AppContext'
import PasswordInput from '../components/ui/PasswordInput'
import AuthLayout from '../components/auth/AuthLayout'
import AppFeaturesFooter from '../components/welcome/AppFeaturesFooter'
import {
  authCardStyle, authErrorBoxStyle, authFieldStyle, authLabelStyle, authLinkStyle, authMutedTextStyle,
  authPrimaryButtonHandlers, authPrimaryButtonStyle, handleAuthFieldBlur, handleAuthFieldFocus,
} from '../components/auth/authStyles'
import { ApiError } from '../services/http'
import { BADGE_ICONS } from '../config/iconAssets'
import { useLanguage } from '../context/LanguageContext'
import { TESTER_EMAIL, TESTER_PASSWORD } from '../utils/testerSession'
import { isPasswordResetEnabled } from '../config/features'

/**
 * Login — หน้ากรอกเข้าสู่ระบบ (route "/login")
 * ────────────────────────────────────────────
 * เข้าถึงจากลิงก์ "เป็นสมาชิกอยู่แล้ว? เข้าสู่ระบบ" ใน WelcomeModal.tsx
 * กรอก username + password แล้วกด "เข้าสู่ระบบ" → ไปหน้า dashboard
 * (ต่างจาก Register ที่ต้องไปเลือก MBTI ก่อน เพราะ Login คือผู้ใช้เดิมที่มีต้นไม้อยู่แล้ว)
 *
 * [แก้รอบนี้ — เตรียมความปลอดภัยฝั่ง frontend] เดิม password ที่ผู้ใช้กรอกถูกทิ้งไปเฉยๆ
 * (ส่ง password: '' ตายตัวเข้า mock login เสมอ ไม่เคยตรวจจริง) ตอนนี้ตรวจกับบัญชีที่สมัครไว้
 * จริงใน mockDb (ดู user.api.ts login()) — ผิดพลาดจะโชว์ error ใต้ฟอร์ม พร้อม rate-limit
 * เบื้องต้นฝั่ง client (ล็อกปุ่มชั่วคราวหลังกดผิดติดกัน 3 ครั้ง — ดูคอมเมนต์ที่ handleSubmit)
 *
 * พื้นหลัง/โลโก้/สไตล์ฟอร์มมาจาก AuthLayout + authStyles (ชุดเดียวกับหน้า auth อื่นและหน้า Welcome)
 * ท้ายหน้ามี AppFeaturesFooter ตัวเดียวกับหน้า Welcome
 */

/** [ใหม่ — ข้อ 4] rate-limit เบื้องต้นฝั่ง client เท่านั้น — "ชะลอ" การกดรัว ไม่ใช่การป้องกัน
 * brute-force จริง (ผู้โจมตีเรียก API ตรงๆ ผ่าน curl/script ได้โดยไม่ผ่านปุ่มนี้เลย) ระบบ
 * ป้องกันจริงต้องทำที่ backend (เช่น ล็อกบัญชีชั่วคราว/CAPTCHA/IP throttling หลังพยายามผิดครบจำนวน) */
/** วิดีโอพื้นหลังเฉพาะหน้า Login (หน้า Register ใช้ Reframer-Journal1) */
const VIDEO_SRC = '/assets/videos/intro/Reframer-Journal0.mp4'

const FAILED_ATTEMPTS_BEFORE_LOCK = 3
const LOCKOUT_MS = 3000

export default function Login() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const { loginWithUsername } = useAppContext()
  // [ช่วงทดสอบ UI] กรอกบัญชีทดสอบไว้ให้ — กด "เข้าสู่ระบบ" ได้ทันที (ข้อมูลแยกต่อแท็บ ดู utils/testerSession.ts)
  const [username, setUsername] = useState(TESTER_EMAIL)
  const [password, setPassword] = useState(TESTER_PASSWORD)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLocked, setIsLocked] = useState(false)
  const failedAttempts = useRef(0)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isLocked || isSubmitting) return
    setErrorMessage(null)
    setIsSubmitting(true)
    try {
      const user = await loginWithUsername(username, password)
      failedAttempts.current = 0
      // ยังไม่เคยเลือก MBTI (เช่น บัญชีทดสอบที่เพิ่งเริ่มในแท็บนี้) → ต้องเลือกก่อนถึงจะมีต้นไม้
      navigate(user.mbtiType ? '/dashboard' : '/mbti')
    } catch (err) {
      failedAttempts.current += 1
      setErrorMessage(err instanceof ApiError ? err.userMessage : t('auth.loginFailed'))
      if (failedAttempts.current >= FAILED_ATTEMPTS_BEFORE_LOCK) {
        setIsLocked(true)
        failedAttempts.current = 0
        window.setTimeout(() => setIsLocked(false), LOCKOUT_MS)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const disabled = isSubmitting || isLocked

  return (
    <AuthLayout title={t('auth.login')} subtitle={t('auth.loginSubtitle')} logoFallback="🔑" maxWidth={400} videoSrc={VIDEO_SRC} footer={<AppFeaturesFooter />}>
      <form className="auth-card" onSubmit={handleSubmit} style={{ ...authCardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={authLabelStyle}>
          {t('auth.usernameOrEmail')}
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onFocus={handleAuthFieldFocus}
            onBlur={handleAuthFieldBlur}
            placeholder={t('auth.usernameOrEmailPlaceholder')}
            autoComplete="username"
            required
            style={authFieldStyle}
          />
        </label>

        <label style={authLabelStyle}>
          {t('auth.password')}
          <PasswordInput
            value={password}
            onChange={setPassword}
            onFocus={handleAuthFieldFocus}
            onBlur={handleAuthFieldBlur}
            placeholder="••••••••"
            required
            style={authFieldStyle}
          />
        </label>

        {isPasswordResetEnabled() && (
          <div style={{ textAlign: 'right', marginTop: -8 }}>
            <Link to="/forgot-password" style={{ fontSize: 12, color: 'var(--lb-card-text-sub)', fontWeight: 700 }}>{t('auth.forgotPassword')}</Link>
          </div>
        )}

        {errorMessage && <div style={authErrorBoxStyle}>⚠️ {errorMessage}</div>}

        <button type="submit" disabled={disabled} {...authPrimaryButtonHandlers} style={authPrimaryButtonStyle(disabled)}>
          {isLocked ? t('auth.lockedRetry') : isSubmitting ? t('auth.loggingIn') : t('auth.login')}
        </button>

        <div style={authMutedTextStyle}>
          {t('auth.noAccount')} <Link to="/register" style={authLinkStyle}>{t('auth.register')}</Link>
        </div>
        <div style={{ textAlign: 'center' }}>
          <Link to="/" style={{ fontSize: 12, color: 'var(--lb-card-text-sub)' }}><img src={BADGE_ICONS.back} className="icon-img" alt="" /> {t('auth.backToHome')}</Link>
        </div>
      </form>
    </AuthLayout>
  )
}
