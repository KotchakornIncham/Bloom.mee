import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAppContext } from '../context/AppContext'
import { useLanguage } from '../context/LanguageContext'
import AuthLayout from '../components/auth/AuthLayout'
import {
  authCardStyle, authErrorBoxStyle, authFieldStyle, authLabelStyle, authLinkStyle, authMutedTextStyle,
  authPrimaryButtonHandlers, authPrimaryButtonStyle, handleAuthFieldBlur, handleAuthFieldFocus,
} from '../components/auth/authStyles'
import PasswordInput from '../components/ui/PasswordInput'
import { ApiError } from '../services/http'
import { validatePasswordStrength } from '../utils/mockAuth'
import { BADGE_ICONS } from '../config/iconAssets'

/*============================================================================*\
  ResetPassword — [ไฟล์ใหม่ — ข้อ 2d/2e] หน้าตั้งรหัสผ่านใหม่จากลิงก์กู้รหัสผ่าน
  (route "/reset-password?token=...")
  ────────────────────────────────────────────────────────────────────────────
  token มาจาก query string (ของจริงจะมาจากลิงก์ในอีเมล) — ตรวจกับ mockDb.passwordResetTokens
  ผ่าน userApi.resetPassword() ถ้าไม่ถูกต้อง/หมดอายุจะได้ ApiError กลับมา (ดู user.api.ts)
  รีเซ็ตสำเร็จแล้ว token ถูก invalidate ทันทีฝั่ง mock กันใช้ลิงก์เดิมซ้ำ
\*============================================================================*/

export default function ResetPassword() {
  const navigate = useNavigate()
  const { resetPassword } = useAppContext()
  const { t } = useLanguage()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!token) { setErrorMessage(t('auth.reset.invalidLink')); return }
    const strengthIssue = validatePasswordStrength(newPassword)
    if (strengthIssue) { setErrorMessage(strengthIssue); return }
    if (newPassword !== confirmPassword) { setErrorMessage(t('auth.reset.mismatch')); return }

    setIsSubmitting(true)
    try {
      await resetPassword({ token, newPassword })
      setDone(true)
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.userMessage : t('auth.reset.failed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const fieldProps = { onFocus: handleAuthFieldFocus, onBlur: handleAuthFieldBlur, style: authFieldStyle }

  return (
    <AuthLayout title={t('auth.reset.title')} logoFallback="🔑">
      <div className="auth-card" style={authCardStyle}>
        {done ? (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 36 }}>✅</div>
            <p style={{ color: 'var(--lb-card-text)', fontSize: 14 }}>{t('auth.reset.success')}</p>
            <button type="button" onClick={() => navigate('/login')} {...authPrimaryButtonHandlers} style={authPrimaryButtonStyle()}>
              {t('auth.reset.goLogin')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={authLabelStyle}>
              {t('auth.reset.newPassword')}
              <PasswordInput value={newPassword} onChange={setNewPassword} placeholder={t('auth.passwordHint')} required {...fieldProps} />
            </label>
            <label style={authLabelStyle}>
              {t('auth.reset.confirm')}
              <PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder="••••••••" required {...fieldProps} />
            </label>

            {errorMessage && <div style={authErrorBoxStyle}>⚠️ {errorMessage}</div>}

            <button type="submit" disabled={isSubmitting} {...authPrimaryButtonHandlers} style={authPrimaryButtonStyle(isSubmitting)}>
              {isSubmitting ? t('common.saving') : t('auth.reset.title')}
            </button>
          </form>
        )}

        {!done && (
          <div style={{ ...authMutedTextStyle, marginTop: 16 }}>
            <Link to="/login" style={authLinkStyle}><img src={BADGE_ICONS.back} className="icon-img" alt="" /> {t('auth.reset.backToLogin')}</Link>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}
