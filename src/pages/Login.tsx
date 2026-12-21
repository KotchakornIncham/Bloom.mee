import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { isTesterSession } from '../utils/testerSession'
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
import { isPasswordResetEnabled } from '../config/features'
import ReportProblemButton from '../components/feedback/ReportProblemButton'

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
  const { loginWithUsername, startDemo, setLoggedIn } = useAppContext()
  const location = useLocation()
  // มาจากปุ่ม "ออกไปเข้าสู่ระบบ" ของแถบโหมดทดลอง → ออกจากโหมดทดลอง (ล้างข้อมูลทดลองของแท็บนี้)
  const exitDemo = (location.state as { exitDemo?: boolean } | null)?.exitDemo === true
  useEffect(() => {
    if (exitDemo && isTesterSession()) setLoggedIn(false, false)
  }, [exitDemo, setLoggedIn])
  // [D-05] ไม่กรอกบัญชีใดไว้ล่วงหน้า — คนที่อยากลองใช้ปุ่ม "ลองเล่นแบบทดลอง" ด้านล่างแทน
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isStartingDemo, setIsStartingDemo] = useState(false)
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

  /** โหมดทดลอง: ข้อมูลจำลองในแท็บนี้ ไม่เรียก backend ไม่บันทึกอะไรจริง (ดู userApi.startDemo) */
  const handleStartDemo = async () => {
    if (isStartingDemo || isSubmitting) return
    setErrorMessage(null)
    setIsStartingDemo(true)
    try {
      const user = await startDemo()
      navigate(user.mbtiType ? '/dashboard' : '/mbti')
    } catch {
      setErrorMessage(t('demo.startFailed'))
      setIsStartingDemo(false)
    }
  }

  const disabled = isSubmitting || isLocked || isStartingDemo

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

        <div role="separator" style={{ ...authMutedTextStyle, fontSize: 12 }}>{t('demo.or')}</div>
        <button
          type="button"
          data-testid="demo-start"
          onClick={handleStartDemo}
          disabled={isStartingDemo || isSubmitting}
          aria-describedby="demo-hint"
          style={{
            minHeight: 44, borderRadius: 12, cursor: isStartingDemo ? 'wait' : 'pointer', fontWeight: 700, fontSize: 15,
            background: 'transparent', color: 'var(--lb-card-text, #2f4a36)', border: '1.5px dashed currentColor',
            opacity: isStartingDemo || isSubmitting ? 0.6 : 1,
          }}
        >
          {isStartingDemo ? t('demo.starting') : t('demo.start')}
        </button>
        <div id="demo-hint" style={{ ...authMutedTextStyle, fontSize: 12, marginTop: -6 }}>{t('demo.hint')}</div>

        <div style={authMutedTextStyle}>
          {t('auth.noAccount')} <Link to="/register" style={authLinkStyle}>{t('auth.register')}</Link>
        </div>
        <div style={{ textAlign: 'center' }}>
          <Link to="/" style={{ fontSize: 12, color: 'var(--lb-card-text-sub)' }}><img src={BADGE_ICONS.back} className="icon-img" alt="" /> {t('auth.backToHome')}</Link>
        </div>
      </form>
      {/* [launch-run-7 L2 D6-04=C] คนที่ล็อกอิน/สมัครไม่ได้ก็รายงานปัญหาได้ · อยู่ใต้การ์ด ไม่บังช่องกรอก/ปุ่มหลัก · ไม่ได้ตั้งค่า = ซ่อน */}
      <ReportProblemButton variant="auth" />
    </AuthLayout>
  )
}
