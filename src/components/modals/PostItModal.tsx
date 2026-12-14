import { Overlay } from '../settings/SettingsModal'
import { useLanguage } from '../../context/LanguageContext'
import { formatPostItDate } from '../../utils/postitDate'
import type { PostItData } from '../../types'

const C_1 = '#FFF9C4'

const TEXT_1 = C_1

interface PostItModalProps {
  /** [ตัวแปรตรง backend] รับ PostItData ตรงๆ (content/color + createdAt ถ้ามี) */
  postIt?: Pick<PostItData, 'content' | 'color'> & { createdAt?: string }
  onClose?: () => void
  /** [เพิ่มตามที่ระบุ] เก็บโพสอิทเข้าประวัติ (เอาออกจากต้นไม้) — ไม่ใส่ = ไม่แสดงปุ่มเก็บ */
  onKeep?: () => void
}

const DEFAULT_POSTIT: Pick<PostItData, 'content' | 'color'> = { content: '', color: TEXT_1 }

export default function PostItModal({ postIt = DEFAULT_POSTIT, onClose = () => {}, onKeep }: PostItModalProps) {
  const { t, language } = useLanguage()
  return (
    <Overlay onClose={onClose} label={t('postit.title')}>
      <div style={{ textAlign: 'center', marginBottom: 16 }}>
        <div style={{ fontSize: 36, marginBottom: 4 }}>📌</div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--text)' }}>{t('postit.title')}</div>
        {postIt.createdAt && (
          <div style={{ fontSize: 13, color: 'var(--text-sub)', marginTop: 2 }}>{t('postit.writtenOn')} {formatPostItDate(postIt.createdAt, language)}</div>
        )}
      </div>

      <div style={{ background: postIt.color, borderRadius: 16, padding: '24px 20px', border: '2px solid var(--glass-b-7)', marginBottom: 20, position: 'relative', minHeight: 120 }}>
        {/* Tape strip at top */}
        <div style={{ position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)', width: 48, height: 14, background: 'var(--glass-w-50)', borderRadius: 4, border: '1px solid var(--glass-b-8)' }} />
        <p style={{ fontSize: 15, color: 'var(--fixed-black)', lineHeight: 1.7, fontStyle: 'italic', marginTop: 8 }}>"{postIt.content}"</p>
      </div>

      {/* [เพิ่มตามที่ระบุ] เลือกได้ว่าจะเก็บโพสอิทเข้าประวัติ หรือทิ้งไว้บนต้นไม้ต่อ */}
      {onKeep ? (
        <>
          <p style={{ fontSize: 13, color: 'var(--text-sub)', textAlign: 'center', marginBottom: 10, lineHeight: 1.5 }}>
            {t('postit.keepHint')}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="lb-btn lb-btn--ghost" style={{ flex: 1 }} onClick={onClose}>{t('postit.keepOnTree')}</button>
            <button className="lb-btn" style={{ flex: 1 }} onClick={onKeep}>{t('postit.archive')}</button>
          </div>
        </>
      ) : (
        <button className="lb-btn lb-btn--wide" onClick={onClose}>{t('common.close')}</button>
      )}
    </Overlay>
  )
}
