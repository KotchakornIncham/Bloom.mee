/*============================================================================*\
  shareTreeImage — [launch-run-9 Q1] สร้างภาพแชร์ต้นไม้เองบน canvas นอกจอ (แทน html-to-image)

  สาเหตุเดิมที่ได้ภาพขาว (ดู launch-run-9/REPORT.md):
   1) html-to-image ถ่ายแค่กล่องต้นไม้ — ฉากท้องฟ้าเป็นวิดีโออยู่นอกกล่อง → ~75% ของภาพโปร่งใส
      (วัดจริงใน Chrome) แอปแชร์/แกลเลอรีแสดงพื้นโปร่งใสเป็นสีขาว
   2) ต้นไม้วาดบน <canvas> 6 ชั้น — html-to-image แปลงผ่าน SVG foreignObject ซึ่ง WebKit (iOS Safari)
      มักไม่วาดรูปข้างในในครั้งแรก → ทั้งภาพว่าง (ข้อจำกัดที่รู้กันของไลบรารี — ยังไม่ได้ยืนยันบน iPhone จริง)
  วิธีใหม่: วาดฉากเอง (ท้องฟ้าไล่สี + พื้น/หญ้า + ต้นไม้) ด้วยตัววาด procedural ตัวเดียวกับหน้าแรก
  แล้วตรวจพิกเซลของไฟล์ที่ได้ ถ้าว่าง (ขาว/โปร่งใสทั้งหมด) ลองใหม่ 1 ครั้ง ถ้ายังว่าง = ล้มเหลว

  ข้อมูลส่วนตัว: ภาพมีต้นไม้ + ชื่อแอป + ข้อความสั้น + [launch-run-10 D9-01] "ชื่อที่แสดง" ของผู้ใช้เอง
  (username) เท่านั้น — ไม่มีอีเมล/id · ไม่มีชื่อ = จัดวางแบบเดิม (ชื่อแอปใหญ่) ไม่เหลือช่องโหว่
\*============================================================================*/
import type { TreeModel } from '../components/tree/procedural/buildTreeModel'
import { applyCssFilter } from './cssFilterPixels'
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
  /** [launch-run-10 D9-01] ชื่อที่แสดงของเจ้าของต้นไม้ (ผ่าน shareDisplayName แล้ว) · null = ไม่ใส่ชื่อ */
  displayName?: string | null
  /** [launch-run-10 D9-06] สภาพต้นไม้เหี่ยวของโหมดจริงจัง — สตริง CSS filter ชุดเดียวกับบนจอ (treeHealth.ts)
   *  ไม่ส่ง/'none' = ต้นไม้ปกติ · ทำลงพิกเซลเอง (cssFilterPixels) ไม่พึ่ง ctx.filter */
  branchFilter?: string
  foliageFilter?: string
  /** ความทึบของชั้นใบ (ตอน dying = LEAF_DYING_OPACITY เหมือนบนจอ) */
  foliageOpacity?: number
}

/** ชื่อเริ่มต้นของผู้ใช้ที่ยังไม่มีชื่อจริง (DEFAULT_USER_DATA.username) — ไม่ใส่ในภาพ */
const PLACEHOLDER_NAMES = new Set(['ผู้มาเยือน', 'Guest', 'Visitor'])

/**
 * [launch-run-10 D9-01] ชื่อที่ใส่ในภาพแชร์: username ของผู้ใช้เองเท่านั้น
 * ว่าง / ชื่อเริ่มต้น / มี "@" (กันอีเมลหลุด — username จริงห้ามมี @ อยู่แล้ว) = null (ไม่ใส่ชื่อ)
 */
export function shareDisplayName(username: string | null | undefined): string | null {
  // ตัดอักขระควบคุม/ขึ้นบรรทัด และช่องว่างซ้ำ (ไม่ตัด ZWJ ของอีโมจิ)
  // eslint-disable-next-line no-control-regex
  const name = (username ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!name || name.includes('@') || PLACEHOLDER_NAMES.has(name)) return null
  return name
}

/** แยกเป็น "ตัวอักษรที่มองเห็น" (grapheme) — ไม่แยกสระ/วรรณยุกต์ไทยออกจากพยัญชนะ ไม่หักอีโมจิประกอบ */
export function graphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment: (t: string) => Iterable<{ segment: string }> } }).Segmenter
  if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(text), (x) => x.segment)
  // สำรอง (เบราว์เซอร์เก่า): รวมเครื่องหมายกำกับ (สระบน/ล่าง วรรณยุกต์) และ ZWJ/ตัวเลือกอีโมจิ เข้ากับตัวก่อนหน้า
  const out: string[] = []
  let joinNext = false
  for (const ch of Array.from(text)) {
    if (out.length && (joinNext || /^(?:\p{M}|\u200D|\uFE0F|[\u{1F3FB}-\u{1F3FF}])$/u.test(ch))) { out[out.length - 1] += ch; joinNext = ch === '\u200D'; continue }
    out.push(ch)
    joinNext = false
  }
  return out
}

/** ตัดข้อความให้กว้างไม่เกิน maxW (ตามที่วัดจริงด้วยฟอนต์ปัจจุบันของ ctx) เติม … ท้าย · ตัดทีละ grapheme */
export function fitTextToWidth(ctx: { measureText: (text: string) => { width: number } }, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text
  const g = graphemes(text)
  let lo = 0, hi = g.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(g.slice(0, mid).join('').trimEnd() + '…').width <= maxW) lo = mid
    else hi = mid - 1
  }
  return lo === 0 ? '…' : g.slice(0, lo).join('').trimEnd() + '…'
}

const APP_NAME = 'ARBOR HORIZON'

/** สีท้องฟ้า (จุดไล่สี) และสีตัวอักษร — export ให้ unit test ตรวจคอนทราสต์ */
export const SHARE_SKY = {
  light: [[0, '#9FD3F2'], [0.55, '#D9F0FA'], [1, '#EAF6DF']],
  dark: [[0, '#111E33'], [0.5, '#2C4660'], [1, '#8AA6B2']],
} as const
export const SHARE_TEXT = {
  light: { strong: '#2B421B', soft: '#35531F' },
  dark: { strong: '#F4F7F2', soft: '#CFE3D4' },
} as const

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
  for (const [at, color] of SHARE_SKY[input.dark ? 'dark' : 'light']) sky.addColorStop(at, color)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)

  // ต้นไม้ + พื้น: ตัววาดเดียวกับหน้าแรก (drawTree2D) — วาด "แยกชั้น" บน canvas โปร่งใสของแต่ละชั้น
  // แล้วค่อยซ้อนลงภาพ (ตัววาดใบใช้ composite operation ที่คาดว่าชั้นตัวเองโปร่งใส — วาดทับท้องฟ้าตรงๆ
  // จะเกิดสี่เหลี่ยมหลังพุ่ม) ลำดับชั้นเดียวกับ ProceduralTreeCanvas
  const name = input.displayName ? input.displayName : null
  const treeTop = name ? 240 : 190 // เว้นที่ให้ชื่อแอป/ชื่อผู้ใช้/ข้อความด้านบน
  const h = H - treeTop
  const fit = fitTree(input.model, W, h)
  const meadow = buildMeadow(fit, W, h, input.grassSoilLevel, input.dryness, W, input.bareGround)
  // ชั้นลำต้น/ใบรับ filter + ความทึบแบบเดียวกับ ProceduralTreeCanvas (branchStyle / foliageStyle บนจอ)
  const layers: { paint: (c: CanvasRenderingContext2D) => void; filter?: string; alpha?: number }[] = [
    { paint: (c) => drawGround(c, fit, W, h, input.dryness) },
    { paint: (c) => drawMeadow(c, meadow.back, 0) },
    { paint: (c) => drawBranches(c, input.model, fit), filter: input.branchFilter },
    { paint: (c) => drawMeadow(c, meadow.front, 0) },
    { paint: (c) => drawFoliage(c, input.model, fit, 1), filter: input.foliageFilter, alpha: input.foliageOpacity },
  ]
  for (const { paint, filter, alpha } of layers) {
    const layer = document.createElement('canvas')
    layer.width = W
    layer.height = h
    const lc = layer.getContext('2d')
    if (!lc) continue
    paint(lc)
    if (filter && filter !== 'none') {
      const img = lc.getImageData(0, 0, W, h)
      if (applyCssFilter(img.data, filter)) lc.putImageData(img, 0, 0)
    }
    ctx.globalAlpha = alpha ?? 1
    ctx.drawImage(layer, 0, treeTop)
    ctx.globalAlpha = 1
  }

  // ข้อความด้านบน · สีเดียวกับรอบ 9 (คอนทราสต์กับฟ้าช่วงบน ≥ 4.5:1 ทั้งสองธีม — ดู unit test)
  const font = displayFont()
  const textMaxW = W - 120
  const { strong, soft } = SHARE_TEXT[input.dark ? 'dark' : 'light']
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (name) {
    // มีชื่อ: ชื่อแอปเล็กด้านบน → ชื่อผู้ใช้ตัวใหญ่ (ตัด … ตามความกว้างจริง) → คำบรรยาย
    ctx.fillStyle = soft
    ctx.font = `700 34px ${font}`
    ctx.fillText(APP_NAME, W / 2, 56)
    // เว้นเหนือชื่อพอให้สระบน+วรรณยุกต์ไทยซ้อน (ปิ่น ปั้น) ไม่ชนชื่อแอป
    ctx.fillStyle = strong
    ctx.font = `700 58px ${font}`
    ctx.fillText(fitTextToWidth(ctx, name, textMaxW), W / 2, 150)
    ctx.fillStyle = soft
    ctx.font = `400 38px ${font}`
    ctx.fillText(fitTextToWidth(ctx, input.caption, textMaxW), W / 2, 210)
  } else {
    // ไม่มีชื่อ: วางแบบเดิม (ชื่อแอปใหญ่ + คำบรรยาย) ไม่เหลือช่องว่างตรงตำแหน่งชื่อ
    ctx.fillStyle = strong
    ctx.font = `700 64px ${font}`
    ctx.fillText(APP_NAME, W / 2, 108)
    ctx.font = `400 40px ${font}`
    ctx.fillStyle = soft
    ctx.fillText(fitTextToWidth(ctx, input.caption, textMaxW), W / 2, 166)
  }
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
