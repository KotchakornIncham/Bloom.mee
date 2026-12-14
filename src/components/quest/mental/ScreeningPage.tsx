import { useState } from 'react'
import { useAppContext } from '../../../context/AppContext'
import { useLockBodyScroll } from '../../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../../hooks/useEscapeKey'
import {
  SCREENING_QUESTIONS,
  SCORE_CHOICES,
  RISK_PLANS,
  computeRiskLevel,
  computeTotalScore,
} from '../../../config/screening'
import type { PendingScreening, ScreeningAnswer } from '../../../types.mental'
import './ScreeningPage.css'
import { BADGE_ICONS } from '../../../config/iconAssets'
import PageTour from '../../tour/PageTour'
import { tr } from '../../../i18n/phrases'

const C_1 = '#9B8FD8'

/** ระดับความเสี่ยงภาวะซึมเศร้าแบบสั้น ใช้บนมาตรวัด */
const RISK_LABEL = { LOW: 'ต่ำ', MODERATE: 'ปานกลาง', HIGH: 'สูง' } as const

/** [แก้ตามที่ระบุ] หัวข้อสั้นของแต่ละข้อ ใช้ในสรุปคำตอบหน้าผลลัพธ์ */
const SUMMARY_TOPICS: Record<number, string> = {
  1: 'ความสนใจ / ความสุขในสิ่งที่ทำ',
  2: 'อารมณ์เศร้า หดหู่',
  3: 'การนอนหลับ',
  4: 'ความเหนื่อยล้า',
  5: 'มุมมองต่อตัวเอง',
}

/*============================================================================*\
  ScreeningPage — แบบคัดกรองภาวะซึมเศร้า 5 ข้อ  [ไฟล์ใหม่]
  ────────────────────────────────────────────────────────────────────────────
  ทฤษฎีรองรับ: Patient Health Questionnaire (PHQ) — ดัดแปลงจาก PHQ-2/PHQ-9
  (Dr. Robert L. Spitzer) อ้างอิงมาตรฐานแบบประเมิน 2Q/9Q ของกรมสุขภาพจิต

  เงื่อนไขที่ทำให้หน้านี้เด้ง (ตั้งค่าใน AppContext):
    1. Routine  — ครบรอบ 30 วันนับจากครั้งล่าสุด
    2. Emergency — ปรุงน้ำยาสีน้ำเงิน/เทาติดกันครบ 3 วัน

  ออกแบบให้ถามทีละข้อ (ไม่เทรวมทั้ง 5 ข้อในหน้าเดียว) เพราะผู้ที่กำลังเหนื่อยล้า
  มักถอดใจเมื่อเห็นแบบสอบถามยาวๆ — และทุกหน้ามีปุ่ม "ขอข้ามไว้ก่อน" เสมอ
  ยกเว้นตอนแสดงผลระดับความเสี่ยงสูง ที่จะพาไปหน้า Safety Net ต่อทันที
\*============================================================================*/

interface ScreeningPageProps {
  pending: PendingScreening
  onFinished: () => void
  onOpenSafetyNet: () => void
  onStartCalmingQuest: () => void
  onDismiss: () => void
}

export default function ScreeningPage({ pending, onFinished, onOpenSafetyNet, onStartCalmingQuest, onDismiss }: ScreeningPageProps) {
  useLockBodyScroll()

  const { submitScreening } = useAppContext()

  const [stage, setStage] = useState<'intro' | 'quiz' | 'result'>('intro')
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<ScreeningAnswer[]>([])

  useEscapeKey(() => { if (stage !== 'result') onDismiss() })

  const total = computeTotalScore(answers)
  const risk = computeRiskLevel(total)
  const plan = RISK_PLANS[risk]

  const answer = (score: 0 | 1 | 2 | 3) => {
    const next = [...answers.filter((a) => a.question !== SCREENING_QUESTIONS[index].no), { question: SCREENING_QUESTIONS[index].no, score }]
    setAnswers(next)

    if (index + 1 < SCREENING_QUESTIONS.length) {
      window.setTimeout(() => setIndex((i) => i + 1), 220)
    } else {
      submitScreening(next, pending.triggerType)
      window.setTimeout(() => setStage('result'), 260)
    }
  }

  const current = SCREENING_QUESTIONS[index]
  const progress = ((index + (stage === 'result' ? 1 : 0)) / SCREENING_QUESTIONS.length) * 100

  return (
    <div className="screening" style={{ '--risk-accent': stage === 'result' ? plan.accent: C_1 } as React.CSSProperties}>
      <div className="screening__glow" aria-hidden="true" />
      <PageTour tourId="screening" />

      {stage !== 'result' && (
        <button className="screening__close" onClick={onDismiss} title={tr('ปิด')}><img src={BADGE_ICONS.close} className="icon-img" alt="" /></button>
      )}

      {/* ── เกริ่นนำ ── */}
      {stage === 'intro' && (
        <div className="screening__card">
          <div className="screening__icon">🌙</div>
          <h1>{tr('ขอชวนสำรวจใจสักครู่')}</h1>
          <p className="screening__reason">{pending.reason}</p>
          <div className="screening__notice">
            <p>{tr('คำถาม 5 ข้อ ถามถึงความรู้สึกใน')} <strong>{tr('2 สัปดาห์ที่ผ่านมา')}</strong></p>
            <p>{tr('ไม่มีคำตอบถูกหรือผิด และไม่มีใครเห็นคำตอบของคุณนอกจากตัวคุณเอง')}</p>
          </div>
          <button className="screening__cta" onClick={() => setStage('quiz')}>{tr('เริ่มตอบคำถาม')}</button>
          <button className="screening__skip" onClick={onDismiss}>{tr('ขอข้ามไว้ก่อน')}</button>
        </div>
      )}

      {/* ── ถามทีละข้อ ── */}
      {stage === 'quiz' && (
        <div className="screening__card">
          <div className="screening__progress"><div style={{ width: `${progress}%` }} /></div>
          <div className="screening__step">{tr('ข้อ')} {index + 1} {tr('จาก')} {SCREENING_QUESTIONS.length}</div>
          <h2 className="screening__question">{tr(current.text)}</h2>
          <p className="screening__hint">{tr(current.hint)}</p>

          <div className="screening__choices">
            {SCORE_CHOICES.map((c) => (
              <button
                key={c.score}
                className={answers.find((a) => a.question === current.no)?.score === c.score ? 'is-active' : ''}
                onClick={() => answer(c.score)}
              >
                <span className="screening__choice-dot" />
                {tr(c.label)}
              </button>
            ))}
          </div>

          {index > 0 && (
            <button className="screening__skip" onClick={() => setIndex((i) => i - 1)}>{tr('ย้อนกลับข้อก่อนหน้า')}</button>
          )}
        </div>
      )}

      {/* ── ผลลัพธ์ + Action Plan ── */}
      {stage === 'result' && (
        <div className="screening__card screening__card--result">
          <div className="screening__icon">{plan.emoji}</div>
          <div className="screening__score">
            <strong>{total}</strong><span>{tr('/ 15 คะแนน')}</span>
          </div>
          <div className="screening__risk-badge">{tr(plan.headline)}</div>

          {/* [แก้ตามที่ระบุ] มาตรวัดความเสี่ยงภาวะซึมเศร้า — คะแนนอยู่ช่วงไหน (ต่ำ 0-4 / ปานกลาง 5-9 / สูง 10-15) */}
          <div className="screening__meter" aria-label={tr('ความเสี่ยงภาวะซึมเศร้า {v0} คะแนน {v1} จาก 15', { v0: tr(RISK_LABEL[risk]), v1: total })}>
            <div className="screening__meter-title">
              {tr('ความเสี่ยงภาวะซึมเศร้า:')} <strong>{tr(RISK_LABEL[risk])}</strong>
            </div>
            <div className="screening__meter-bar">
              <span className="screening__meter-zone screening__meter-zone--low" />
              <span className="screening__meter-zone screening__meter-zone--mid" />
              <span className="screening__meter-zone screening__meter-zone--high" />
              <span className="screening__meter-marker" style={{ left: `${(total / 15) * 100}%` }} />
            </div>
            <div className="screening__meter-labels">
              <span>{tr('ต่ำ')}</span><span>{tr('ปานกลาง')}</span><span>{tr('สูง')}</span>
            </div>
          </div>

          <p className="screening__advice">{tr(plan.advice)}</p>

          {/* [แก้ตามที่ระบุ] สรุปคำตอบทั้ง 5 ข้อ */}
          <div className="screening__summary">
            <div className="screening__summary-title">{tr('สรุปคำตอบของคุณ')}</div>
            <ul>
              {SCREENING_QUESTIONS.map((q) => {
                const score = answers.find((a) => a.question === q.no)?.score ?? 0
                return (
                  <li key={q.no} className={`screening__summary-row screening__summary-row--s${score}`}>
                    <span className="screening__summary-topic">{q.no}. {tr(SUMMARY_TOPICS[q.no])}</span>
                    <span className="screening__summary-answer">{tr(SCORE_CHOICES.find((c) => c.score === score)?.label)}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="screening__tree-status">
            <span>{tr('สถานะต้นไม้ของคุณตอนนี้')}</span>
            <strong>{tr(plan.treeStatus)}</strong>
          </div>

          <ul className="screening__actions">
            {plan.actions.map((a) => <li key={a}>{tr(a)}</li>)}
          </ul>

          {risk === 'HIGH' && (
            <button className="screening__cta screening__cta--urgent" onClick={onOpenSafetyNet}>
              {tr('เปิดกล่องพยาบาล · สายด่วน 1323')}
            </button>
          )}
          {risk === 'MODERATE' && (
            <button className="screening__cta" onClick={onStartCalmingQuest}>
              {tr('ไปทำเควสทอดสมอใจ (ฝึกหายใจ)')}
            </button>
          )}
          <button className={risk === 'LOW' ? 'screening__cta' : 'screening__skip'} onClick={onFinished}>
            {risk === 'LOW' ? tr('กลับไปดูแลต้นไม้ต่อ') : tr('ไว้ทีหลัง กลับหน้าหลัก')}
          </button>

          <p className="screening__disclaimer">
            {tr('แบบประเมินนี้เป็นเครื่องมือคัดกรองเบื้องต้น ไม่ใช่การวินิจฉัยทางการแพทย์')}
          </p>
        </div>
      )}
    </div>
  )
}