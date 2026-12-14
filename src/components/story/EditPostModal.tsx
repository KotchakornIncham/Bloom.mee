import { useRef, useState } from 'react'
import type { PostData } from '../../types'
import { usePosts } from '../../context/PostContext'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useLanguage } from '../../context/LanguageContext'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { usePhrase } from '../../i18n/phrases'

/*============================================================================*\
  EditPostModal — [ใหม่ — ข้อ 6] แก้ไขโพสต์ของตัวเอง — เนื้อหา + สลับสถานะสาธารณะ/ไม่ระบุ
  ตัวตนได้ทุกเมื่อหลังโพสต์ไปแล้ว (เดิม isAnonymous ตั้งได้แค่ตอนสร้างเท่านั้น)
\*============================================================================*/
export default function EditPostModal({ post, onClose }: { post: PostData; onClose: () => void }) {
  const p = usePhrase()
  useEscapeKey(onClose)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  useFocusTrap(dialogRef)
  const { t } = useLanguage()
  const { updatePost } = usePosts()
  const [content, setContent] = useState(post.content)
  const [isAnonymous, setIsAnonymous] = useState(post.isAnonymous)

  const handleSave = () => {
    if (!content.trim()) return
    updatePost(post.id, { content: content.trim(), isAnonymous })
    onClose()
  }

  return (
    <div className="story-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="story-modal-card" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={p('แก้ไขโพสต์')}>
        <div className="story-modal-card__title">{p('แก้ไขโพสต์')}</div>
        <textarea value={content} onChange={(e) => setContent(e.target.value)} autoFocus />

        <div className="story-modal-card__row">
          <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, color: 'var(--text-sub)' }}>{p('โพสต์แบบไม่ระบุตัวตน')}</span>
          <button
            className="story-follow-btn"
            style={isAnonymous ? { background: 'var(--g600)', color: 'var(--fixed-white)' } : undefined}
            onClick={() => setIsAnonymous((v) => !v)}
          >
            {isAnonymous ? p('เปิดอยู่') : p('ปิดอยู่')}
          </button>
        </div>

        <div className="story-modal-card__actions">
          <button className="story-btn-ghost" onClick={onClose}>{p('ยกเลิก')}</button>
          <button className="story-btn-primary" onClick={handleSave} disabled={!content.trim()}>{t('common.save')}</button>
        </div>
      </div>
    </div>
  )
}
