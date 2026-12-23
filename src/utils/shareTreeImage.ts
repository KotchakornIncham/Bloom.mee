/*============================================================================*\
  shareTreeImage — [launch-run-9 Q1] สร้างภาพแชร์ต้นไม้เองบน canvas นอกจอ (แทน html-to-image)

  สาเหตุเดิมที่ได้ภาพขาว (ดู launch-run-9/REPORT.md):
   1) html-to-image ถ่ายแค่กล่องต้นไม้ — ฉากท้องฟ้าเป็นวิดีโออยู่นอกกล่อง → ~75% ของภาพโปร่งใส
      (วัดจริงใน Chrome) แอปแชร์/แกลเลอรีแสดงพื้นโปร่งใสเป็นสีขาว
   2) ต้นไม้วาดบน <canvas> 6 ชั้น — html-to-image แปลงผ่าน SVG foreignObject ซึ่ง WebKit (iOS Safari)
      มักไม่วาดรูปข้างในในครั้งแรก → ทั้งภาพว่าง (ข้อจำกัดที่รู้กันของไลบรารี — ยังไม่ได้ยืนยันบน iPhone จริง)
  วิธีใหม่: วาดฉากเอง (ท้องฟ้าไล่สี + พื้น/หญ้า + ต้นไม้) ด้วยตัววาด procedural ตัวเดียวกับหน้าแรก
  แล้วตรวจพิกเซลของไฟล์ที่ได้ ถ้าว่าง (ขาว/โปร่งใสทั้งหมด) ลองใหม่ 1 ครั้ง ถ้ายังว่าง = ล้มเหลว

  ข้อมูลส่วนตัว: ภาพมีแค่ต้นไม้ + ชื่อแอป + ข้อความสั้น — ไม่มีชื่อ/อีเมล/id (DECISIONS-9 D9-01)
\*============================================================================*/
import type { TreeModel } from '../components/tree/procedural/buildTreeModel'
import { buildMeadow, drawBranches, drawFoliage, drawGround, drawMeadow, fitTree } from '../components/tree/procedural/drawTree2D'

/** ขนาดภาพแชร์ (สัดส่วน 4:5 — ฟีดโซเชียลส่วนใหญ่แสดงเต็ม) */
export const SHARE_W = 1080
export const SHARE_H = 1350

/**
 * ตัวตรวจ "ภาพว่าง": สุ่มพิกเซลแบบเว้นระยะ นับพิกเซลที่ "มีเนื้อ" (ทึบ และไม่ใช่ขาวเกือบล้วน)
 * ถ้าน้อยกว่า minContentRatio ของที่สุ่ม = ว่าง · ข้อมูลเป็น RGBA เรียงต่อกัน (ImageData.data)
 */
export function isBlankPixels(data: ArrayLike<number>, opts: { step?: number; minContentRatio?: number } = {}): boolean {
  const step = Math.max(1, opts.step ?? 7)
  const minRatio = opts.minContentRatio ?? 0.02
  let sampled = 0
  let content = 0
  for (let i = 0; i + 3 < data.length; i += 4 * step) {
    sampled++
    const a = data[i + 3]
    if (a < 16) continue
    if (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245) continue
    content++
  }
  return sampled === 0 || content / sampled < minRatio
}

export interface TreeShareInput {
  model: TreeModel
  grassSoilLevel: number
  /** ความแห้งของดิน 0–1 (เหมือนที่หน้าแรกส่งให้ ProceduralTreeCanvas) */
  dryness: number
  bareGround: boolean
  dark: boolean
  /** ข้อความสั้นใต้ชื่อแอป (ผ่าน t()/tr() ตามภาษาแล้ว) */
  caption: string
}

const APP_NAME = 'ARBOR HORIZON'

function displayFont(): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim()
    return v || 'sans-serif'
  } catch { return 'sans-serif' }
}

/** วาดฉากทั้งหมดลง canvas ที่ให้มา (ขนาด SHARE_W × SHARE_H) — แยกออกมาให้ทดสอบได้ */
export function drawTreeShareScene(ctx: CanvasRenderingContext2D, input: TreeShareInput): void {
  const W = SHARE_W, H = SHARE_H
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // ท้องฟ้า: ทึบทั้งภาพเสมอ (ไม่ปล่อยโปร่งใส — สาเหตุภาพขาวเดิม)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  // ธีมมืด: ฟ้ายามค่ำที่สว่างขึ้นใกล้ขอบฟ้า — ต้นใบเขียวเข้มไม่กลืนกับฟ้า (เดิมลอง navy ทั้งภาพ ต้นเล็กแทบมองไม่เห็น)
  if (input.dark) { sky.addColorStop(0, '#111E33'); sky.addColorStop(0.5, '#2C4660'); sky.addColorStop(1, '#8AA6B2') }
  else { sky.addColorStop(0, '#9FD3F2'); sky.addColorStop(0.55, '#D9F0FA'); sky.addColorStop(1, '#EAF6DF') }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // ต้นไม้ + พื้น: ตัววาดเดียวกับหน้าแรก (drawTree2D) — วาด "แยกชั้น" บน canvas โปร่งใสของแต่ละชั้น
  // แล้วค่อยซ้อนลงภาพ (ตัววาดใบใช้ composite operation ที่คาดว่าชั้นตัวเองโปร่งใส — วาดทับท้องฟ้าตรงๆ
  // จะเกิดสี่เหลี่ยมหลังพุ่ม) ลำดับชั้นเดียวกับ ProceduralTreeCanvas
  const treeTop = 190 // เว้นที่ให้ชื่อแอป/ข้อความด้านบน
  const h = H - treeTop
  const fit = fitTree(input.model, W, h)
  const meadow = buildMeadow(fit, W, h, input.grassSoilLevel, input.dryness, W, input.bareGround)
  const layers: ((c: CanvasRenderingContext2D) => void)[] = [
    (c) => drawGround(c, fit, W, h, input.dryness),
    (c) => drawMeadow(c, meadow.back, 0),
    (c) => drawBranches(c, input.model, fit),
    (c) => drawMeadow(c, meadow.front, 0),
    (c) => drawFoliage(c, input.model, fit, 1),
  ]
  for (const paint of layers) {
    const layer = document.createElement('canvas')
    layer.width = W
    layer.height = h
    const lc = layer.getContext('2d')
    if (!lc) continue
    paint(lc)
    ctx.drawImage(layer, 0, treeTop)
  }

  // ชื่อแอป + ข้อความสั้น
  const font = displayFont()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = input.dark ? '#F4F7F2' : '#2B421B'
  ctx.font = `700 64px ${font}`
  ctx.fillText(APP_NAME, W / 2, 108)
  ctx.font = `400 40px ${font}`
  ctx.fillStyle = input.dark ? '#CFE3D4' : '#44682C'
  ctx.fillText(input.caption, W / 2, 166, W - 120)
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try { canvas.toBlob((b) => resolve(b), 'image/png') } catch { resolve(null) }
  })
}

/** ตรวจไฟล์ภาพที่ได้จริง (ถอดรหัส blob แล้วสุ่มพิกเซล) — ถอดรหัสไม่ได้ = ถือว่าว่าง */
export async function isBlankBlob(blob: Blob): Promise<boolean> {
  if (!blob || blob.size === 0) return true
  try {
    const bmp = await createImageBitmap(blob)
    const c = document.createElement('canvas')
    c.width = 108; c.height = 135
    const ctx = c.getContext('2d')
    if (!ctx) return true
    ctx.drawImage(bmp, 0, 0, c.width, c.height)
    bmp.close?.()
    return isBlankPixels(ctx.getImageData(0, 0, c.width, c.height).data)
  } catch {
    return true
  }
}

/** รอฟอนต์ไม่เกิน ms (ฟอนต์ไม่มา = ใช้ฟอนต์สำรอง ไม่ค้าง) */
async function waitFonts(ms: number) {
  const ready = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready
  if (!ready) return
  await Promise.race([ready, new Promise((r) => setTimeout(r, ms))])
}

/**
 * สร้างภาพแชร์: วาด → toBlob → ตรวจภาพว่าง · ว่าง/ล้ม → ลองใหม่ 1 ครั้ง · ยังว่าง → null
 * (deps ให้ทดสอบแทนที่ได้)
 */
export async function createTreeShareBlob(
  input: TreeShareInput,
  deps: { draw?: typeof drawTreeShareScene; blank?: typeof isBlankBlob } = {},
): Promise<Blob | null> {
  const draw = deps.draw ?? drawTreeShareScene
  const blank = deps.blank ?? isBlankBlob
  await waitFonts(1500)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = SHARE_W
      canvas.height = SHARE_H
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      draw(ctx, input)
      const blob = await canvasToBlob(canvas)
      if (blob && !(await blank(blob))) return blob
    } catch {
      /* ลองอีกครั้งด้านล่าง */
    }
  }
  return null
}

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded' | 'failed'

/**
 * ส่งภาพ: Web Share แบบไฟล์ (canShare({files})) → ดาวน์โหลด → ล้มเหลว
 * ผู้ใช้กดยกเลิก share sheet (AbortError) = 'cancelled' ไม่ใช่ error
 */
export async function deliverShareImage(blob: Blob, meta: { title: string; text: string; fileName: string }): Promise<ShareOutcome> {
  const file = typeof File !== 'undefined' ? new File([blob], meta.fileName, { type: blob.type || 'image/png' }) : null
  const shareData = file ? { files: [file], title: meta.title, text: meta.text } : null
  if (shareData && typeof navigator !== 'undefined' && navigator.canShare?.(shareData) && navigator.share) {
    try {
      await navigator.share(shareData)
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // อย่างอื่น (เช่น NotAllowedError เพราะเกินเวลาหลังกด) → ลองดาวน์โหลดแทน
    }
  }
  try {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = meta.fileName
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}
