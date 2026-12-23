/*============================================================================*\
  cssFilterPixels — [launch-run-10 D9-06] ทำ CSS filter (sepia/saturate/hue-rotate/brightness/contrast/grayscale)
  ลงพิกเซลของ canvas เอง ด้วยเมทริกซ์ตามสเปก W3C Filter Effects (ชุดเดียวกับที่เบราว์เซอร์ใช้)
  ใช้กับภาพแชร์ต้นไม้ให้ "เหี่ยว" เหมือนบนจอ — ไม่พึ่ง ctx.filter (Safari รุ่นเก่าไม่รองรับ = จะได้ภาพไม่เหี่ยวเงียบๆ)
  คำนวณบนค่า sRGB 0–1 แบบที่ CSS filter shorthand ทำ · ไม่แตะ alpha
\*============================================================================*/

/** เมทริกซ์ 3×4 (แถว r,g,b · คอลัมน์ r,g,b,offset) */
type M = number[][]
const I: M = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]]

function mul(a: M, b: M): M {
  // a หลัง b (ทำ b ก่อน แล้วค่อย a)
  return a.map((row) => [0, 1, 2, 3].map((c) => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c] + (c === 3 ? row[3] : 0)))
}

function opMatrix(name: string, v: number): M | null {
  switch (name) {
    case 'grayscale': {
      const a = 1 - Math.min(1, v)
      return [
        [0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a, 0],
        [0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a, 0],
        [0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a, 0],
      ]
    }
    case 'sepia': {
      const a = 1 - Math.min(1, v)
      return [
        [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0],
        [0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0],
        [0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0],
      ]
    }
    case 'saturate':
      return [
        [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0],
        [0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0],
        [0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0],
      ]
    case 'hue-rotate': {
      const r = (v * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
      return [
        [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0],
        [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0],
        [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0],
      ]
    }
    case 'brightness':
      return [[v, 0, 0, 0], [0, v, 0, 0], [0, 0, v, 0]]
    case 'contrast': {
      const o = 0.5 - 0.5 * v
      return [[v, 0, 0, o], [0, v, 0, o], [0, 0, v, o]]
    }
    default:
      return null
  }
}

/** แปลงสตริง CSS filter เป็นเมทริกซ์เดียว · 'none'/ว่าง = null · ฟังก์ชันที่ไม่รู้จัก (blur, drop-shadow) = ข้าม */
export function cssFilterMatrix(filter: string | null | undefined): M | null {
  if (!filter || filter.trim() === 'none') return null
  let m = I
  let any = false
  for (const [, name, raw, unit] of filter.matchAll(/([a-z-]+)\(\s*([-\d.]+)\s*(%|deg|turn|rad)?\s*\)/g)) {
    let v = Number(raw)
    if (unit === '%') v /= 100
    if (unit === 'turn') v *= 360
    if (unit === 'rad') v = (v * 180) / Math.PI
    const op = opMatrix(name, v)
    if (!op) continue
    m = mul(op, m)
    any = true
  }
  return any ? m : null
}

/** ทำ filter ลงข้อมูล RGBA (ImageData.data) ตรงๆ — คืนค่า true ถ้ามีการเปลี่ยน */
export function applyCssFilter(data: Uint8ClampedArray, filter: string | null | undefined): boolean {
  const m = cssFilterMatrix(filter)
  if (!m) return false
  const [[a, b, c, d], [e, f, g, h], [i, j, k, l]] = m
  const D = d * 255, H = h * 255, L = l * 255
  for (let p = 0; p < data.length; p += 4) {
    if (data[p + 3] === 0) continue
    const r = data[p], gg = data[p + 1], bb = data[p + 2]
    data[p] = a * r + b * gg + c * bb + D
    data[p + 1] = e * r + f * gg + g * bb + H
    data[p + 2] = i * r + j * gg + k * bb + L // Uint8ClampedArray ปัด/ตัด 0–255 ให้เอง
  }
  return true
}
