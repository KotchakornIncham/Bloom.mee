import { useRef } from 'react'
import { MBTI_TREE_THEME, type MbtiType } from '../../types'
import { getMbtiDescription } from '../../config/mbtiDescriptions'
import { speciesOf } from './procedural/species'
import { useLanguage } from '../../context/LanguageContext'
import { usePhrase } from '../../i18n/phrases'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import '../common/InfoPopup.css'
import './TreeSummaryModal.css'
import '../leaderboard/leaderboardRow.css'
import { BADGE_ICONS } from '../../config/iconAssets'
import { tr } from '../../i18n/phrases'

interface TreeSummaryModalProps {
  open: boolean
  onClose: () => void
  mbtiType: MbtiType | null
  username: string
}

/**
 * TreeSummaryModal — [แก้ตามที่ระบุ] เดิมเป็นบทความสรุปจาก AI (mock ผ่าน
 * aiSummaryService.getTreeSummary — ถอดออกแล้ว ดู aiSummaryService.ts) พื้นหลังมืดเต็มจอ
 * ทับต้นไม้ตรงกลาง — ตอนนี้เปลี่ยนเป็นคำอธิบายลักษณะนิสัย MBTI จริงของผู้ใช้ (จาก
 * src/config/mbtiDescriptions.ts) ลอยเป็นแผงข้างจอแทน ไม่มีพื้นหลังมืดบังต้นไม้อีกต่อไป —
 * กดที่ไหนก็ได้นอกแผง (คลิกจับผ่านชั้นโปร่งใสเต็มจอ) เพื่อปิด
 */
export default function TreeSummaryModal({ open, onClose, mbtiType, username }: TreeSummaryModalProps) {
  useLockBodyScroll()
  useEscapeKey(onClose)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  useFocusTrap(dialogRef, open)
  const { language } = useLanguage()
  const p = usePhrase()

  if (!open) return null

  const theme = MBTI_TREE_THEME[mbtiType as MbtiType] ?? MBTI_TREE_THEME.INFP
  const info = getMbtiDescription(mbtiType, language)
  const species = speciesOf(mbtiType)

  return (
    <>
      {/* [แก้ตามที่ระบุ] ชั้นจับคลิกนอกแผงเพื่อปิด — โปร่งใสสนิท (ไม่มี background/blur)
          ต่างจาก TreeSummaryModal เดิมที่มีพื้นหลังมืดเต็มจอบังต้นไม้ ตอนนี้ตั้งใจให้เห็น
          ต้นไม้ตลอดเวลาที่เปิดแผงนี้อยู่ */}
      <div
        className="tree-mbti-click-catcher"
        style={{ position: 'fixed', inset: 0, zIndex: 399 }}
        onClick={onClose}
      />

      <div className="tree-mbti-panel" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={p('ข้อมูล MBTI')} style={{ zIndex: 400 }}>
        <div className="info-popup">
          <div className="lb-banner tree-mbti-panel__banner">{p('ข้อมูล MBTI')}</div>
          <div className="info-popup__inner">
            <button onClick={onClose} title={p('ปิด')} aria-label={p('ปิด')} className="info-popup__close"><img src={BADGE_ICONS.close} className="icon-img" alt="" /></button>

            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <div className="info-popup__leaf" style={{ fontSize: 32 }}>🍃</div>
              <div style={{ fontFamily: 'Fredoka One', fontSize: 13, color: 'var(--lb-card-text-sub)', marginTop: 2 }}>
                {p('{tree} ของ {name}', { tree: p(theme.treeName), name: username })}
              </div>
              <div style={{ fontFamily: 'Fredoka One', fontSize: 22, color: theme.accent, marginTop: 4 }}>
                {mbtiType ?? 'INFP'} · {info.nickname}
              </div>
            </div>

            {/* ต้นไม้ประจำตัวของ MBTI นี้ (ต้นเดียวกับที่ปลูกอยู่บนหน้า Home) + สิ่งที่ต้นไม้สื่อถึงตัวตน */}
            <div
              style={{
                display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', marginBottom: 12,
                borderRadius: 14, background: theme.accent + '14', border: `1px solid ${theme.accent}33`,
              }}
            >
              <img src={BADGE_ICONS.tree} alt="" style={{ width: 30, height: 30, objectFit: 'contain', flexShrink: 0 }} />
              <div>
                <div style={{ fontFamily: 'Fredoka One', fontSize: 14, color: theme.accent }}>
                  {language === 'en' ? p('ต้นไม้ประจำตัว: {name}', { name: species.nameEn }) : <>{tr('ต้นไม้ประจำตัว:')} {species.name} <span style={{ color: 'var(--lb-card-text-sub)', fontSize: 12 }}>({species.nameEn})</span></>}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--n700)', lineHeight: 1.65, marginTop: 2 }}>{species.meaning}</div>
              </div>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--n700)', lineHeight: 1.85, margin: 0 }}>
              {info.summary}
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
