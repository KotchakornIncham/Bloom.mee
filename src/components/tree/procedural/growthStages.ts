import { toTrunkVisualLevel, trunkStageProgress } from '../../../config/treeAssets'

/*============================================================================*\
  growthStages — [launch-run-5 J4] ใบ / ดอก / หญ้า ใช้ 8 ขั้นเดียวกับลำต้น (การแสดงผลเท่านั้น)
  ขั้นคิดจากเลเวลของมิตินั้นเอง ด้วยเกณฑ์เดียวกับลำต้น (toTrunkVisualLevel):
    เลเวล 1-2 → ขั้น 1 · 3-5 → 2 · 6-10 → 3 · 11-20 → 4 · 21-35 → 5 · 36-55 → 6 · 56-80 → 7 · 81-100 → 8
  ภายในขั้นไล่ต่อเนื่องไปหาค่าขั้นถัดไป (trunkStageProgress) เหมือนลำต้น — ภาพจึงเปลี่ยนทุกเลเวล
  ไม่แตะ STACK_PER_VISUAL_LEVEL / MAX_VISUAL_LEVEL / สูตรเลเวล — แค่แปลงเลเวลที่มีอยู่เป็นค่าการวาด
  ตารางนี้บันทึกไว้ใน launch-run-5/DECISIONS-5.md ด้วย
\*============================================================================*/

/** ความแน่นของใบ (คูณจำนวนใบ/ก้อนพุ่ม) ต่อขั้น: 45% → 100% */
export const LEAF_FILL_BY_STAGE = [0.45, 0.53, 0.61, 0.69, 0.77, 0.85, 0.93, 1]
/** สัดส่วนจำนวนดอกบนต้น/ดอกป่ารอบโคน ต่อขั้น: ยังไม่มีดอกช่วงต้นกล้า เริ่มผลิที่ขั้น 4 (เลเวล 11) แล้วเพิ่มจนเต็มที่ขั้น 8 */
export const FLOWER_BY_STAGE = [0, 0, 0, 0.2, 0.4, 0.6, 0.8, 1]
/** ความหนาแน่นหญ้า (คูณจำนวนใบหญ้า) ต่อขั้น: 50% → 100% (ค่าปลายเท่าเดิม) */
export const GRASS_BY_STAGE = [0.5, 0.57, 0.64, 0.71, 0.78, 0.86, 0.93, 1]
/** สัดส่วนดอกเดซี่บนแปลงหญ้า ต่อขั้น — ใช้จังหวะเดียวกับดอกบนต้น */
export const DAISY_BY_STAGE = FLOWER_BY_STAGE

export function stageOf(level: number): number {
  return toTrunkVisualLevel(Number.isFinite(level) ? level : 1)
}

/** ค่าในตารางของเลเวลนี้: ค่าของขั้น → ไล่ไปหาค่าขั้นถัดไปตามความคืบหน้าในขั้น
 *  ขั้นที่ค่าในตารางเป็น 0 คงเป็น 0 ทั้งขั้น (ดอกไม่โผล่ก่อนถึงขั้นที่กำหนด) */
export function stagedValue(table: readonly number[], level: number): number {
  const safe = Number.isFinite(level) ? level : 1
  const stage = toTrunkVisualLevel(safe)
  const a = table[stage - 1]
  if (a === 0) return 0
  const b = table[Math.min(table.length - 1, stage)]
  return a + (b - a) * trunkStageProgress(safe)
}

export const leafFillOfLevel = (leafFlowerLevel: number) => stagedValue(LEAF_FILL_BY_STAGE, leafFlowerLevel)
export const flowerFactorOfLevel = (leafFlowerLevel: number) => stagedValue(FLOWER_BY_STAGE, leafFlowerLevel)
export const grassLushOfLevel = (grassSoilLevel: number) => stagedValue(GRASS_BY_STAGE, grassSoilLevel)
export const daisyFactorOfLevel = (grassSoilLevel: number) => stagedValue(DAISY_BY_STAGE, grassSoilLevel)
