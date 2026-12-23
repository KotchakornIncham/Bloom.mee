import { useState } from 'react'
import Overlay from '../ui/Overlay'
import { useLanguage } from '../../context/LanguageContext'
import { Z_INDEX } from '../../config/zIndex'
import { formatPostItDate } from '../../utils/postitDate'
import type { PostItData } from '../../types'
import type { ArchivedPostIt } from '../../utils/postitArchive'
import '../leaderboard/leaderboardRow.css'

/*============================================================================*\
  StoredPostItsSection — [launch-run-10 R1] คลังโพสอิท ในการ์ด "คลังไอเทม" หน้าโปรไฟล์
  ────────────────────────────────────────────────────────────────────────────
  ใช้ช่องไอเทมแบบเดียวกับไอเทมตกแต่ง (กดแล้วนำไปใช้กับต้นไม้) — ไม่สร้างระบบใหม่
    • แตะโพสอิท → อ่านเต็ม + "ติดบนต้นไม้" (ตำแหน่งเดิม) หรือ "ลบถาวร" (ต้องยืนยันอีกชั้น)
    • ของเก่าที่เคยเก็บก่อนรอบนี้ (อยู่ในเครื่องนี้เท่านั้น) แสดงด้วย ติดกลับ = สร้างใหม่บนเซิร์ฟเวอร์
  ข้อความผู้ใช้อยู่ใน data-user-content (ไม่แปล)
\*============================================================================*/

interface Item {
  id: string
  content: string
  color: string
  createdAt: string | null
  legacy: boolean
}

interface StoredPostItsSectionProps {
  stored: PostItData[]
  legacy: ArchivedPostIt[]
  onRepin: (id: string) => Promise<boolean | 'limit'>
  onDelete: (id: string) => Promise<boolean>
  /** [launch-run-11 L0a] โพสอิททั้งหมดบนเซิร์ฟเวอร์ (บนต้นไม้ + คลัง) และเพดาน */
  total?: number
  max?: number
}

export default function StoredPostItsSection({ stored, legacy, onRepin, onDelete, total, max }: StoredPostItsSectionProps) {
  const { t, tv, language } = useLanguage()
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const items: Item[] = [
    ...stored.map((p) => ({ id: p.id, content: p.content, color: p.color, createdAt: p.createdAt ?? null, legacy: false })),
    ...legacy
      .filter((a) => !stored.some((p) => p.id === a.id))
      .map((a) => ({ id: a.id, content: a.content, color: a.color, createdAt: a.createdAt ?? a.savedAt, legacy: true })),
  ]
  const open = items.find((i) => i.id === openId) ?? null

  if (items.length === 0 && !notice) return null

  const close = () => { if (busy) return; setOpenId(null); setConfirming(false) }
  const run = async (action: (id: string) => Promise<boolean | 'limit'>, okText: string) => {
    if (!open || busy) return
    setBusy(true)
    const ok = await action(open.id)
    setBusy(false)
    if (ok === true) { setOpenId(null); setConfirming(false) }
    setNotice(ok === true ? okText : ok === 'limit' ? t('postit.inv.full') : t('postit.inv.failed'))
  }

  return (
    <section className="stored-postits" aria-labelledby="stored-postits-title">
      <div id="stored-postits-title" className="stored-postits__title">
        {t('postit.inv.title')} <span className="stored-postits__count">({items.length})</span>
      </div>
      {items.length > 0 && <p className="stored-postits__hint">{t('postit.inv.hint')}</p>}
      {total !== undefined && max !== undefined && (
        <p className={`stored-postits__hint${total >= max ? ' stored-postits__hint--full' : ''}`} data-testid="postit-usage">
          {tv('postit.inv.usage', { n: total, max })}
        </p>
      )}
      {notice && !open && <p className="stored-postits__notice" role="status">{notice}</p>}
      <div className="stored-postits__grid">
        {items.map((i) => (
          <button
            key={i.id}
            type="button"
            className="stored-postits__tile"
            data-testid="stored-postit"
            style={{ background: i.color }}
            onClick={() => { setNotice(null); setOpenId(i.id); setConfirming(false) }}
          >
            <span className="stored-postits__text" data-user-content>{i.content}</span>
          </button>
        ))}
      </div>

      <Overlay open={open !== null} onClose={close} zIndex={Z_INDEX.confirmModal} labelledBy="stored-postit-dialog-title">
        {open && (
          <div className="stored-postits__dialog lb-card" onClick={(e) => e.stopPropagation()}>
            <div id="stored-postit-dialog-title" className="lb-banner stored-postits__banner">{t('postit.title')}</div>
            {open.createdAt && (
              <div className="stored-postits__date">
                {t('postit.writtenOn')} {formatPostItDate(open.createdAt, language)}
                {open.legacy && <> · {t('postit.inv.legacy')}</>}
              </div>
            )}
            <div className="stored-postits__note" style={{ background: open.color }} data-user-content>"{open.content}"</div>
            {/* ทำไม่สำเร็จ/คลังเต็ม — แสดงในกล่องเลย (ข้อความด้านหลังถูกกล่องบัง) */}
            {notice && <p className="stored-postits__notice stored-postits__notice--dialog" role="status">{notice}</p>}
            {confirming ? (
              <>
                <p className="stored-postits__confirm" role="alert">{t('postit.inv.confirmDelete')}</p>
                <div className="stored-postits__actions">
                  <button type="button" className="lb-btn lb-btn--ghost" disabled={busy} onClick={() => setConfirming(false)}>{t('common.cancel')}</button>
                  <button type="button" className="lb-btn stored-postits__danger" disabled={busy} data-testid="stored-postit-delete-confirm" onClick={() => run(onDelete, t('postit.inv.deleted'))}>{t('postit.inv.delete')}</button>
                </div>
              </>
            ) : (
              <div className="stored-postits__actions">
                <button type="button" className="lb-btn lb-btn--ghost" disabled={busy} data-testid="stored-postit-delete" onClick={() => setConfirming(true)}>{t('postit.inv.delete')}</button>
                <button type="button" className="lb-btn" disabled={busy} data-testid="stored-postit-pin" onClick={() => run(onRepin, t('postit.inv.pinned'))}>{t('postit.inv.pin')}</button>
              </div>
            )}
          </div>
        )}
      </Overlay>

      <style>{`
        .stored-postits { margin-top: 18px; }
        .stored-postits__title { font-size: var(--fs-sm); font-weight: 800; color: var(--text-sub); margin-bottom: 4px; }
        .stored-postits__count { font-weight: 700; }
        .stored-postits__hint { font-size: var(--fs-xs); color: var(--text-sub); margin: 0 0 8px; }
        .stored-postits__notice--dialog { text-align: center; color: var(--lb-card-text); margin: 0; }
        .stored-postits__hint--full { font-weight: 800; color: var(--text); }
        .stored-postits__notice { font-size: var(--fs-xs); font-weight: 700; color: var(--accent-text); margin: 0 0 8px; }
        .stored-postits__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
        .stored-postits__tile {
          min-height: 88px; padding: 10px 8px; border-radius: 6px; border: 1.5px solid var(--glass-b-8);
          box-shadow: 0 3px 8px var(--glass-b-15); cursor: pointer; text-align: left; color: var(--fixed-black);
          font-family: inherit; font-size: var(--fs-xs); line-height: 1.45; overflow: hidden;
        }
        .stored-postits__text {
          display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
          overflow-wrap: anywhere; white-space: pre-wrap; font-style: italic;
        }
        .stored-postits__dialog { width: min(92vw, 400px); padding: 22px 18px 18px; border-radius: 22px; display: flex; flex-direction: column; gap: 12px; }
        .stored-postits__banner { align-self: center; }
        .stored-postits__date { text-align: center; font-size: 13px; color: var(--lb-card-text-sub); }
        .stored-postits__note {
          padding: 18px 16px; border-radius: 10px; color: var(--fixed-black); font-size: 15px; line-height: 1.7;
          font-style: italic; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 45vh; overflow-y: auto;
        }
        .stored-postits__confirm { text-align: center; font-size: 14px; font-weight: 700; color: var(--lb-card-text); margin: 0; line-height: 1.5; }
        .stored-postits__actions { display: flex; gap: 10px; }
        .stored-postits__actions .lb-btn { flex: 1; min-height: 44px; }
        /* ตัวหนังสือดำบนแดงอ่อน ≈ 7.6:1 (ขาว ≈ 2.8:1 ไม่ผ่าน) */
        .stored-postits__danger { background: var(--risk-high); color: var(--fixed-black); }
      `}</style>
    </section>
  )
}
