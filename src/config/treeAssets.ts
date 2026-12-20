import type { MbtiType } from '../types'

/*============================================================================*\
  treeAssets.ts — ที่อยู่ไฟล์ภาพต้นไม้ชุดใหม่ (trunk/leaf/ground) จัดกลุ่มตาม "shape" (1-4)
  แทนการแยกทีละ MBTI 16 แบบ

  [แก้ตามที่ระบุ — รอบนี้] ไฟล์จริงที่ทีมงานส่งมอบมาที่ public/assets/images/tree/ ยัง
  ไม่ได้ rename เป็นชื่อ/โฟลเดอร์ตามที่ระบบเคย scaffold ไว้ก่อนหน้า (trunk/shape-{N}/...)
  เลยสักไฟล์ — ยังอยู่ในโฟลเดอร์ต้นทางที่ส่งมอบมาตรงๆ (ชื่อภาษาไทย + เลขรหัสต่อท้าย + ใช้
  ตัวอักษร A/B/C/D แทนเลข 1-4) แก้โค้ดให้ชี้ไปที่ไฟล์จริงตรงๆ แทนการรอ rename (เจ้าของ
  โปรเจกต์ยืนยันว่าจะจัดการเรื่อง alpha ของ leaf เองภายหลัง โค้ดนี้แค่ให้ชี้ไฟล์ถูกที่ก่อน)

  [สำคัญ — การจับคู่ตัวอักษร↔เลข shape] ไฟล์ดิบใช้ตัวอักษร A/B/C/D ซึ่ง "ไม่ได้เรียงตรงกับ"
  เลข shape 1-4 ที่ผูก MBTI ไว้ด้านล่าง — ยืนยันจากหลักฐานจริงในชื่อโฟลเดอร์สีเฉพาะ MBTI
  ของชุด LeafCanopy: shape C มีโฟลเดอร์สี "INTJ" (กลุ่ม NT) ตรงกับ shape เลข 1, shape A มี
  โฟลเดอร์สี ESFJ/ESTJ/ISFJ/ISTJ (กลุ่ม SJ) ตรงกับ shape เลข 3, shape B มี ESFP/ESTP/ISFP/
  ISTP (กลุ่ม SP) ตรงกับ shape เลข 4 — shape D ไม่เหลือโฟลเดอร์สีให้ยืนยันตรงๆ (คือกลุ่ม NF
  ที่เหลือจากการตัดออก) ตรงกับ shape เลข 2 ห้าม map ตามลำดับตัวอักษรตรงๆ (A→1,B→2,...)
  เพราะจะได้ทรงผิดกลุ่ม MBTI ทั้ง 4 กลุ่มทันที

  [ย้ายโฟลเดอร์ — 2026-09-26] leaf/ground อ่านจากโฟลเดอร์โครงสร้างใหม่แล้ว (สำเนาไฟล์เดิม
  byte-ต่อ-byte ตามการจับคู่ SHAPE_TO_RAW_LETTER ด้านล่าง):
    tree/leaves-flowers/shape-{N}/leaf_shape-{N}_lv{L}.png   (N = เลข shape 1-4 ไม่ใช่ตัวอักษร)
    tree/soil-roots/ground_variant_{1-3}.png
  ลำต้นยัง "ชี้โฟลเดอร์เดิม" (ตัวอักษร A-D) โดยตั้งใจ — ไฟล์ใน tree/trunk/shape-1/ เป็นงานภาพ
  "คนละชุด" กับที่ใช้อยู่ (hash ไม่ตรงไฟล์ไหนเลย) และ branch-tips/*.json วัดจากภาพชุดเดิม
  ถ้าสลับไปใช้ภาพใหม่ใบจะไม่เกาะปลายกิ่ง รอเจ้าของโปรเจกต์เลือกชุดภาพลำต้นก่อน

  [หมายเหตุสำคัญ] ระบบนี้ "แยกต่างหาก" จากระบบเดิมที่ TreeOfLife.tsx เคยใช้ (src/assets/
  trees/<MBTI>/trunk_lvl{N}.* โหลดผ่าน import.meta.glob) ซึ่งไม่มีไฟล์จริงเลยสักไฟล์ (เช็ค
  แล้ว มีแค่ .gitkeep) — leaf/ground ย้ายมาใช้ระบบนี้แทนแล้วในรอบนี้ (เดิมยังใช้ระบบเก่าอยู่)
\*============================================================================*/

export type TreeShape = 1 | 2 | 3 | 4
export type RawShapeLetter = 'A' | 'B' | 'C' | 'D'

/** กลุ่ม MBTI ตาม temperament (Analysts/Diplomats/Sentinels/Explorers) → shape 1-4
 *  ตามที่ยืนยันแล้ว (ดูสรุปงาน) — mapping นี้ "คงเดิมไม่แก้" ตัวที่แก้คือ SHAPE_TO_RAW_LETTER
 *  ด้านล่างซึ่งแปลเลขนี้ไปหาตัวอักษรไฟล์จริงอีกที */
export const MBTI_SHAPE_MAP: Record<MbtiType, TreeShape> = {
  INTJ: 1, INTP: 1, ENTJ: 1, ENTP: 1, // Analysts (NT)
  INFJ: 2, INFP: 2, ENFJ: 2, ENFP: 2, // Diplomats (NF)
  ISTJ: 3, ISFJ: 3, ESTJ: 3, ESFJ: 3, // Sentinels (SJ)
  ISTP: 4, ISFP: 4, ESTP: 4, ESFP: 4, // Explorers (SP)
}

/** เลข shape (ผูก MBTI ไว้แล้วด้านบน) → ตัวอักษรไฟล์จริงบนดิสก์ (ดูหลักฐานยืนยันที่หัวไฟล์) */
const SHAPE_TO_RAW_LETTER: Record<TreeShape, RawShapeLetter> = {
  1: 'C', // Analysts (NT)
  2: 'D', // Diplomats (NF)
  3: 'A', // Sentinels (SJ)
  4: 'B', // Explorers (SP)
}

/** [launch-run-5 J4] ไม่มี/ไม่รู้จัก MBTI → กลุ่ม 3 (SJ) ให้ตรงกับ buildTreeModel (เดิม 1 ไม่ตรงกันเอง) */
const DEFAULT_SHAPE: TreeShape = 3

function resolveShape(mbtiType: MbtiType | null | undefined): TreeShape {
  return (mbtiType && MBTI_SHAPE_MAP[mbtiType]) ?? DEFAULT_SHAPE
}

/** [ใหม่ — ตามที่ระบุรอบนี้] เปิดเผยตัวอักษรไฟล์จริง (A/B/C/D) ให้ TreeOfLife.tsx ใช้ค้นหา
 *  ใน CANOPY_TIP_POINTS (canopyTipPoints.ts) ได้ตรงๆ — เดิมมีแค่ SHAPE_TO_RAW_LETTER ส่วนตัว
 *  ในไฟล์นี้ ไม่เคย export ออกไปให้ที่อื่นใช้ */
export function getShapeLetter(mbtiType: MbtiType | null | undefined): RawShapeLetter {
  return SHAPE_TO_RAW_LETTER[resolveShape(mbtiType)]
}

function clampVisualLevel(visualLevel: number): number {
  return Math.max(1, Math.min(8, Math.round(visualLevel)))
}

/** โฟลเดอร์ลำต้นต้นทางที่ทีมงานส่งมอบมา (ชื่อภาษาไทย/มีช่องว่าง/วงเล็บ/em dash/เท่ากับปนกัน)
 *  — ยังใช้อยู่จนกว่าจะเลือกชุดภาพลำต้น (ดูหัวไฟล์) ใช้ encodeURI() ตอนประกอบ URL เสมอ
 *  (เข้ารหัสเฉพาะช่องว่าง/อักขระนอก ASCII ไม่แตะ '/','=','(',')' ที่ต้องคงไว้ในโครงสร้าง path) */
// [launch-run-4 T-E] ชื่อโฟลเดอร์จริงบนดิสก์ใช้ em dash "—" ไม่ใช่ "," — เดิมชี้ผิดทำให้ภาพลำต้นทั้ง 32 ไฟล์ 404
const TRUNK_ROOT_FOLDER = 'ส่วนที่ 1 Trunk Layer (8 Level) — Shape A'

/** เลขรหัสต่อท้ายชื่อโฟลเดอร์ย่อยลำต้นแต่ละตัวอักษร (ของจริงบนดิสก์) */
const TRUNK_SUFFIX: Record<RawShapeLetter, string> = { A: '10001', B: '10002', C: '10003', D: '10004' }

/** ลำต้น — มีไฟล์จริงครบทั้ง 4 shape × 8 level แล้ว (432×432/435×435, RGBA มี alpha จริง) */
export function getTrunkImagePath(mbtiType: MbtiType | null | undefined, visualLevel: number): string {
  const letter = SHAPE_TO_RAW_LETTER[resolveShape(mbtiType)]
  const clamped = clampVisualLevel(visualLevel)
  return encodeURI(`/assets/images/tree/${TRUNK_ROOT_FOLDER}/shape ${letter}=${TRUNK_SUFFIX[letter]}/tree_${letter}_trunk_lv${clamped}.png`)
}

/** ใบไม้ — ชุดฐาน (ไม่ทาสีเฉพาะ MBTI) ครบ 4 shape × 8 level ที่ tree/leaves-flowers/shape-{N}/
 *  (โฟลเดอร์ใช้เลข shape ตรงๆ ไม่ต้องแปลงเป็นตัวอักษรแล้ว) [ต้องแจ้ง] ตอนนี้ยังไม่มี alpha channel
 *  เลยสักไฟล์ (เจ้าของโปรเจกต์แจ้งว่าจะตัดเองภายหลัง) — จะเห็นเป็นกล่องทึบบังลำต้นชั่วคราวจนกว่า
 *  จะตัด alpha เสร็จ ไม่ใช่บั๊กโค้ด */
export function getLeafImagePath(mbtiType: MbtiType | null | undefined, visualLevel: number): string {
  const shape = resolveShape(mbtiType)
  const clamped = clampVisualLevel(visualLevel)
  return `/assets/images/tree/leaves-flowers/shape-${shape}/leaf_shape-${shape}_lv${clamped}.png`
}

/** [ใหม่ — ตามที่ระบุรอบนี้] พิกัด "ปลายกิ่งจริง" ที่ตรวจจับมาจากภาพลำต้นแต่ละ shape/level
 *  (ดู scripts/extract-branch-tips.mjs — รันครั้งเดียว offline ไม่ผูกกับ runtime) ไฟล์ JSON
 *  1 ไฟล์ต่อ 1 shape letter × 1 visual level (32 ไฟล์รวม) รูปแบบ [{x,y}, ...] เป็น % ของ
 *  ขนาดภาพต้นฉบับไฟล์นั้น (ไม่ใช่ % ของกล่อง .tree-of-life — ผู้เรียกต้องแปลงพิกัดเองตาม
 *  object-fit:contain จริงที่ TrunkLayer ใช้ ดู mapImagePointToContainerPct ใน TreeOfLife.tsx) */
export function getBranchTipsPath(mbtiType: MbtiType | null | undefined, visualLevel: number): string {
  const letter = SHAPE_TO_RAW_LETTER[resolveShape(mbtiType)]
  const clamped = clampVisualLevel(visualLevel)
  return encodeURI(`/assets/images/tree/branch-tips/shape-${letter}-trunk-lv${clamped}.json`)
}

/** พื้นดิน — ไม่ผูกกับ MBTI/shape มีแค่ 3 variant ใช้ร่วมกันทุกต้น (tree/soil-roots/) */
export function getGroundImagePath(variant: 1 | 2 | 3): string {
  return `/assets/images/tree/soil-roots/ground_variant_${variant}.png`
}

/*============================================================================*\
  toTrunkVisualLevel — [แก้ตามที่ระบุ: ลำต้นมี 100 เลเวล] แปลงเลเวลลำต้น 1-100 (knowledgeStack)
  เป็น "ขั้นโครงสร้าง" 1-8 (จำนวนชั้นกิ่ง / ต้นกล้า-ต้นไม้ / ก้อนพุ่ม) — ภายในแต่ละขั้น ความสูง
  ความหนาลำต้น และความแน่นพุ่มยังโตต่อเนื่องทุกเลเวล (trunkStageProgress) ต้นไม้จึงเปลี่ยนทุกเลเวลจนถึง 100
    เลเวล 1-2 → ขั้น 1 · 3-5 → 2 (ต้นกล้า) · 6-10 → 3 · 11-20 → 4 · 21-35 → 5
    36-55 → 6 · 56-80 → 7 · 81-100 → 8 (โตเต็มที่)
\*============================================================================*/
const TRUNK_STAGE_START = [1, 3, 6, 11, 21, 36, 56, 81]
const TRUNK_MAX_LEVEL = 100

export function toTrunkVisualLevel(gameLevel: number): number {
  let stage = 1
  for (let i = 0; i < TRUNK_STAGE_START.length; i++) if (gameLevel >= TRUNK_STAGE_START[i]) stage = i + 1
  return stage
}

/** ความคืบหน้าภายในขั้นปัจจุบัน 0-1 (เลเวลแรกของขั้น = 0 → ก่อนขึ้นขั้นถัดไป/เลเวล 100 เกือบ 1) */
export function trunkStageProgress(gameLevel: number): number {
  const stage = toTrunkVisualLevel(gameLevel)
  const from = TRUNK_STAGE_START[stage - 1]
  const to = TRUNK_STAGE_START[stage] ?? TRUNK_MAX_LEVEL
  return Math.max(0, Math.min(1, (Math.min(gameLevel, TRUNK_MAX_LEVEL) - from) / (to - from)))
}

/*============================================================================*\
  getLeafPool / getLeafDensityRange — [ใหม่ตามที่ระบุรอบนี้] ยกเลิก toLeafVisualLevel/
  leafVisualLevel เดิมทั้งหมด (ที่เคยให้ใบขยับเร็วกว่า trunk ผ่าน emotionStack แยกต่างหาก)
  ใบไม่ผูกกับ emotionStack อีกต่อไป — ผูกกับ "เกมเลเวลเดียวกับที่ใช้คำนวณ trunk" (คือ
  knowledgeStack ตัวเดียวกัน ผ่าน gameLevel ตัวเดียวกับที่ป้อนเข้า toTrunkVisualLevel ด้านบน)
  (ดอกไม้/flower stamps ยังผูกกับ emotionStack เหมือนเดิมไม่เปลี่ยน — เปลี่ยนเฉพาะ "ใบ" สีเขียว
  ตามที่ระบุ)

  Generalize เป็นฟังก์ชันเดียว (ไม่ hardcode ทีละช่วง 8 ครั้ง): ตั้งแต่เกมเลเวล 21 ขึ้นไป แบ่ง
  เป็น cycle ยาว 20 เกมเลเวล/cycle (ตรงกับความกว้างของแต่ละ trunk-level bucket ตั้งแต่ lv3
  ขึ้นไปพอดี — lv3=21-40, lv4=41-60, ... ยาว 20 เท่ากันทุกช่วง) ครึ่งแรกของ cycle (10 เกมเลเวล
  แรก) = ชุดใบ lv1-4 + ใบ 2-4 ใบ/จุด, ครึ่งหลัง = ชุดใบเต็ม lv1-8 + ใบ 4-8 ใบ/จุด (เพิ่มความ
  หนาแน่น/หลากหลายโดยไม่ต้องมี tip point เพิ่ม)
\*============================================================================*/
type LeafBucketPhase = 'none' | 'first-half' | 'second-half'

function getLeafBucketPhase(gameLevel: number): LeafBucketPhase {
  if (gameLevel <= 20) return 'none'
  const posInBucket = (gameLevel - 21) % 20 // 0-19
  return posInBucket < 10 ? 'first-half' : 'second-half'
}

/** ชุด (pool) ไฟล์ใบ (เลข visual level 1-8 ของ getLeafImagePath) ที่อนุญาตให้สุ่มใช้ ณ
 *  เกมเลเวลนี้ — null = ยังไม่มีใบเลย (trunk lv1-2 โล่งๆ) */
export function getLeafPool(gameLevel: number): number[] | null {
  const phase = getLeafBucketPhase(gameLevel)
  if (phase === 'none') return null
  return phase === 'first-half' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7, 8]
}

/** จำนวนใบต่อ "1 tip point" (กลุ่มใบที่เกาะปลายกิ่งจริง 1 จุด) — [min, max] ให้ผู้เรียกสุ่ม
 *  เลือกจำนวนจริงต่อจุดเอง (deterministic ตาม seed ของจุดนั้น) null = ไม่มีใบเลย */
export function getLeafDensityRange(gameLevel: number): [number, number] | null {
  const phase = getLeafBucketPhase(gameLevel)
  if (phase === 'none') return null
  return phase === 'first-half' ? [2, 4] : [4, 8]
}

/** [ใหม่] พื้นดินมีแค่ 3 variant ภาพจริง (ไม่ใช่ 8 เหมือน trunk/leaf) — bucket กว้างๆ 3 ช่วง
 *  จาก grassSoilLevel (เลเวลระบบจริงของ healthStack สูตรเดียวกับ trunkBranchLevel/
 *  leafFlowerLevel) ตัวเลขนี้เป็นจุดเริ่มต้นคร่าวๆ ที่สมเหตุสมผล ยังไม่ได้ทดสอบ pace จริง
 *  (นอกขอบเขตที่ขอในรอบนี้ — ปรับได้ทีหลังถ้ารู้สึกเร็ว/ช้าเกินไป) */
export function toGroundVariant(systemLevel: number): 1 | 2 | 3 {
  if (systemLevel <= 10) return 1
  if (systemLevel <= 25) return 2
  return 3
}
