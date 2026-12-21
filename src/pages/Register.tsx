import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAppContext } from '../context/AppContext'
import PasswordInput from '../components/ui/PasswordInput'
import AuthLayout from '../components/auth/AuthLayout'
import BirthDatePicker from '../components/auth/BirthDatePicker'
import {
  authCardStyle, authErrorBoxStyle, authFieldStyle, authLabelStyle, authLinkStyle, authMutedTextStyle,
  authPrimaryButtonHandlers, authPrimaryButtonStyle, handleAuthFieldBlur, handleAuthFieldFocus,
} from '../components/auth/authStyles'
import { ApiError } from '../services/http'
import { validatePasswordStrength } from '../utils/mockAuth'
import { USERNAME_MAX_LENGTH, validateUsername } from '../utils/usernameRules'
import { isTesterCredentials } from '../utils/testerSession'
import type { Gender } from '../types'
import { BADGE_ICONS } from '../config/iconAssets'
import { useLanguage } from '../context/LanguageContext'
import { isPasswordResetEnabled } from '../config/features'
import ReportProblemButton from '../components/feedback/ReportProblemButton'

/**
 * Register — หน้าสมัครสมาชิก (route "/register")
 * ────────────────────────────────────────────────
 * [ข้อกำหนดข้อ 1] เข้าถึงจากปุ่ม "สมัครสมาชิก" ใน WelcomeModal.tsx
 * กรอก email, username, password, birthDate, height, weight ครบแล้วกด "สมัครสมาชิก"
 * → บันทึกลง userData ผ่าน AppContext.registerUser (ตรงชื่อ field ของ backend อยู่แล้ว
 * ดู UserData ใน types.ts: email/username/birthDate/height/weight) → navigate('/mbti')
 * เพราะสมาชิกใหม่ยังไม่มี MBTI ต้องเลือกก่อนถึงจะสร้างต้นไม้ได้
 *
 * [แก้รอบนี้] เดิมเป็นการ์ดขาวทึบบนพื้นไล่สีเขียว (ไม่มีวิดีโอ) ต่างจากหน้า auth อื่น — ย้ายมาใช้
 * AuthLayout + authStyles ชุดเดียวกัน (พื้นหลังวิดีโอ + การ์ดกระจก) ให้ทั้ง flow หน้าตาเหมือนกัน
 */

/** วิดีโอพื้นหลังเฉพาะหน้า Register (หน้า Login ใช้ Reframer-Journal0) */
const VIDEO_SRC = '/assets/videos/intro/Reframer-Journal1.mp4'

export default function Register() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const { registerUser } = useAppContext()

  // [D-05] ไม่กรอกบัญชีทดสอบไว้ล่วงหน้าอีกต่อไป — อยากลองเล่นให้ใช้ปุ่ม "ลองเล่นแบบทดลอง" ในหน้า Login
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [birthDate, setBirthDate] = useState('')
  /** [ใหม่] เพศ — ต้องเลือกตั้งแต่สมัคร (บังคับกรอก ดู <select required> ด้านล่าง) ใช้คำนวณ
   *  ชุดภาพ "รูปร่างของคุณ" ตั้งแต่เข้าเกมครั้งแรก ไม่ต้องรอไปตั้งทีหลังในหน้าตั้งค่าโปรไฟล์
   *  (ดู getBodyTypeImagePath ใน bodyTypeAssets.ts) — ค่าเริ่มต้นเป็นสตริงว่าง (ไม่ใช่ Gender
   *  ที่ถูกต้อง) ตั้งใจให้ browser validation บล็อกการ submit จนกว่าจะเลือกจริง ไม่ปล่อยผ่าน
   *  ด้วยค่า default เงียบๆ แบบที่ทำในหน้าตั้งค่าโปรไฟล์ (ที่นั่น fallback ได้เพราะเป็น user
   *  เดิมที่มีบัญชีอยู่แล้ว แต่ตรงนี้คือจุดตั้งค่าครั้งแรก) */
  const [gender, setGender] = useState<'' | Gender>('')
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [emailError, setEmailError] = useState<ReactNode>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!gender) return // กันไว้อีกชั้น เผื่อ required ของ <select> ถูกข้ามด้วยวิธีใดก็ตาม
    setEmailError(null)
    setPasswordError(null)
    setUsernameError(null)

    // ตรวจกติกาเดียวกับ backend ก่อนส่ง — เดิมผู้ใช้ได้ 400 แบบไม่รู้ว่าผิดตรงไหน (audit #15)
    const usernameIssue = isTesterCredentials(email, password) ? null : validateUsername(username)
    if (usernameIssue) { setUsernameError(t(`auth.username.${usernameIssue}`)); return }

    // บัญชีทดสอบใช้รหัส 123456 ได้ — ยกเว้นกฎรหัสผ่านให้บัญชีนี้บัญชีเดียว
    const passwordIssue = isTesterCredentials(email, password) ? null : validatePasswordStrength(password)
    if (passwordIssue) { setPasswordError(passwordIssue); return }

    setIsSubmitting(true)
    try {
      await registerUser({
        email,
        username,
        password,
        birthDate,
        gender,
        height: Number(height),
        weight: Number(weight),
      })
      navigate('/mbti')
    } catch (err) {
      // [ตามที่ระบุ — ข้อ 1] อีเมลซ้ำ (409) โชว์ error ใต้ช่องอีเมลทันที พร้อมลิงก์ไปหน้า
      // Login/ลืมรหัสผ่านในข้อความเลย ไม่ใช้ alert()
      if (err instanceof ApiError && err.status === 409) {
        setEmailError(
          <>
            {t('auth.emailTaken')}<Link to="/login" style={authLinkStyle}>{t('auth.login')}</Link>
            {isPasswordResetEnabled() && (
              <>{t('auth.emailTakenOr')}<Link to="/forgot-password" style={authLinkStyle}>{t('auth.recoverPassword')}</Link></>
            )}
            {t('auth.emailTakenEnd')}
          </>,
        )
      } else {
        setEmailError(err instanceof ApiError ? err.userMessage : t('auth.registerFailed'))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const fieldProps = { onFocus: handleAuthFieldFocus, onBlur: handleAuthFieldBlur, style: authFieldStyle }

  return (
    <AuthLayout title={t('auth.register')} subtitle={t('auth.registerSubtitle')} logoFallback="🌱" maxWidth={440} videoSrc={VIDEO_SRC}>
      <form className="auth-card" onSubmit={handleSubmit} style={{ ...authCardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={authLabelStyle}>
          {t('auth.email')}
          <input
            type="email" value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailError(null) }}
            placeholder="you@example.com" required {...fieldProps}
          />
        </label>
        {emailError && <div style={{ ...authErrorBoxStyle, marginTop: -6 }}>⚠️ {emailError}</div>}

        <label style={authLabelStyle}>
          {t('auth.username')}
          <input
            value={username}
            onChange={(e) => { setUsername(e.target.value); setUsernameError(null) }}
            placeholder={t('auth.usernamePlaceholder')}
            maxLength={USERNAME_MAX_LENGTH}
            required {...fieldProps}
          />
        </label>
        {usernameError && <div style={{ ...authErrorBoxStyle, marginTop: -6 }}>⚠️ {usernameError}</div>}

        <label style={authLabelStyle}>
          {t('auth.password')}
          <PasswordInput
            value={password}
            onChange={(v) => { setPassword(v); setPasswordError(null) }}
            placeholder={t('auth.passwordHint')}
            required
            {...fieldProps}
          />
        </label>
        {passwordError && <div style={{ ...authErrorBoxStyle, marginTop: -6 }}>⚠️ {passwordError}</div>}

        {/* dropdown วัน/เดือน/ปี แทน <input type="date"> — ย้อนปีเกิดได้ทันทีไม่ต้องกดทีละปี (ค่ายังเป็น YYYY-MM-DD) */}
        <BirthDatePicker value={birthDate} onChange={setBirthDate} required />

        {/* [ใหม่] เพศ — บังคับเลือกก่อนสมัครสำเร็จ ใช้คำนวณชุดภาพ "รูปร่างของคุณ" คู่กับ
            ส่วนสูง/น้ำหนักด้านล่าง จึงวางไว้ติดกัน */}
        <label style={authLabelStyle}>
          {t('auth.gender')}
          <select
            value={gender}
            onChange={(e) => setGender(e.target.value as '' | Gender)}
            required
            {...fieldProps}
          >
            <option value="" disabled>{t('auth.genderPick')}</option>
            <option value="FEMALE">{t('auth.female')}</option>
            <option value="MALE">{t('auth.male')}</option>
          </select>
        </label>

        <div style={{ display: 'flex', gap: 10 }}>
          <label style={{ ...authLabelStyle, flex: 1 }}>
            {t('auth.heightCm')}
            <input type="number" min={50} max={250} value={height} onChange={(e) => setHeight(e.target.value)} placeholder="170" required {...fieldProps} />
          </label>
          <label style={{ ...authLabelStyle, flex: 1 }}>
            {t('auth.weightKg')}
            <input type="number" min={20} max={300} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="60" required {...fieldProps} />
          </label>
        </div>

        <button type="submit" disabled={isSubmitting} {...authPrimaryButtonHandlers} style={authPrimaryButtonStyle(isSubmitting)}>
          {isSubmitting ? t('auth.registering') : t('auth.register')}
        </button>

        <div style={authMutedTextStyle}>
          {t('auth.haveAccount')} <Link to="/login" style={authLinkStyle}>{t('auth.login')}</Link>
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
