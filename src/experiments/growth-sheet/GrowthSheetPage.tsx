import type { MbtiType } from '../../types'
import { buildTreeModel } from '../../components/tree/procedural/buildTreeModel'
import ProceduralTreeCanvas from '../../components/tree/procedural/ProceduralTreeCanvas'
// ชั้น canvas ซ้อนกัน (position:absolute) ใช้ CSS เดียวกับหน้า Home
import '../../components/tree/TreeOfLife.css'

/*============================================================================*\
  [dev only] /dev/growth-sheet — [launch-run-5 J4] ต้นไม้หนึ่งสายพันธุ์ที่ขั้น 1 / 3 / 5 / 8
  ใช้ ProceduralTreeCanvas ตัวเดียวกับหน้า Home (รวมทุ่งหญ้า) ทั้ง 3 มิติเลเวลเท่ากันในแต่ละช่อง
  ?mbti=INTJ&vp=desktop|phone&night=1  (phone = compact แบบมือถือ, เรียงแนวตั้ง) — ใช้กับ e2e/tree-growth-r5.pw.ts
\*============================================================================*/

const q = new URLSearchParams(window.location.search)
const MBTI = (q.get('mbti') ?? 'INFP') as MbtiType
const PHONE = q.get('vp') === 'phone'
const NIGHT = q.get('night') === '1'
/** เลเวลตัวแทนของขั้น 1 / 3 / 5 / 8 (ขั้น 8 แสดงที่เลเวลสูงสุด 100) */
const SHEET_LEVELS = [1, 6, 21, 100]
const STAGE_OF = [1, 3, 5, 8]
const CELL = PHONE ? { w: 360, h: 440 } : { w: 420, h: 440 }
const BG = NIGHT ? '#14231a' : '#C6E2B3'

function Cell({ level, stage }: { level: number; stage: number }) {
  const model = buildTreeModel({ mbtiType: MBTI, trunkBranchLevel: level, leafFlowerLevel: level, compact: PHONE, userSeed: 'sheet' })
  return (
    <figure data-cell={stage} style={{ margin: 0, width: CELL.w, background: BG, color: NIGHT ? '#e8f0e4' : '#1f2a22' }}>
      <figcaption style={{ font: '600 14px system-ui', padding: '6px 8px' }}>{MBTI} · ขั้น {stage} (Lv {level})</figcaption>
      <div style={{ position: 'relative', width: CELL.w, height: CELL.h, overflow: 'hidden' }}>
        <ProceduralTreeCanvas model={model} size={CELL} viewWidth={CELL.w} grassSoilLevel={level} dryness={0} animateWind={false} />
      </div>
    </figure>
  )
}

export default function GrowthSheetPage() {
  return (
    <div data-ready="1" style={{ display: 'flex', flexDirection: PHONE ? 'column' : 'row', gap: 6, padding: 6, background: '#fff', width: 'max-content' }}>
      {SHEET_LEVELS.map((lv, i) => <Cell key={lv} level={lv} stage={STAGE_OF[i]} />)}
    </div>
  )
}
