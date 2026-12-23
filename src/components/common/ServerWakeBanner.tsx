import { useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLanguage } from '../../context/LanguageContext'
import { serverWake } from '../../services/serverWake'

/*============================================================================*\
  ServerWakeBanner — แถบบนสุดตอนเซิร์ฟเวอร์ตื่นช้า/เชื่อมต่อไม่ได้ (สองภาษา)
  ────────────────────────────────────────────────────────────────────────────
  waking → "กำลังปลุกเซิร์ฟเวอร์…" (aria-live ให้ screen reader อ่าน)
  failed → ข้อความเป็นมิตร + ปุ่ม "ลองใหม่" (ดึงข้อมูลที่หน้าจอใช้อยู่ใหม่ทั้งหมด) + ปุ่มปิด
  ไม่บังเนื้อหา: fixed บนสุด พื้นทึบ อ่านง่ายทั้งจอ 360px
\*============================================================================*/

const baseStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  zIndex: 10000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  flexWrap: 'wrap',
  padding: '8px 12px',
  fontSize: 14,
  lineHeight: 1.4,
  textAlign: 'center',
  color: '#fff',
  boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
}

const buttonStyle: React.CSSProperties = {
  border: '1px solid rgba(255,255,255,0.8)',
  background: 'transparent',
  color: '#fff',
  borderRadius: 999,
  padding: '4px 12px',
  fontSize: 13,
  cursor: 'pointer',
  minHeight: 32,
}

export default function ServerWakeBanner() {
  const status = useSyncExternalStore(serverWake.subscribe, serverWake.getStatus, serverWake.getStatus)
  const { t } = useLanguage()
  const queryClient = useQueryClient()

  if (status === 'idle') return null

  if (status === 'waking') {
    return (
      <div role="status" aria-live="polite" className="server-wake-banner" data-testid="server-wake-banner" style={{ ...baseStyle, background: '#4a7c59' }}>
        <span aria-hidden="true">⏳</span>
        <span>{t('server.waking')}</span>
      </div>
    )
  }

  const retry = () => {
    serverWake.reset()
    void queryClient.refetchQueries({ type: 'active' })
  }

  return (
    <div role="alert" className="server-wake-banner" data-testid="server-wake-banner" style={{ ...baseStyle, background: '#a14a3b' }}>
      <span>{t('server.failed')}</span>
      <button type="button" style={buttonStyle} onClick={retry}>
        {t('server.retry')}
      </button>
      <button type="button" style={buttonStyle} aria-label={t('server.dismiss')} onClick={() => serverWake.reset()}>
        ✕
      </button>
    </div>
  )
}
