// [launch-run-5] รวมภาพหลายภาพเป็นแผ่นเดียว (contact sheet) ด้วย Chrome ที่มีอยู่ผ่าน Playwright — ไม่ติดตั้งอะไรเพิ่ม
// ใช้:  node e2e/contactSheet.mjs <out.png> <คอลัมน์> <กว้างต่อช่อง px> <ภาพ1> [<ภาพ2> ...]
//   ป้ายใต้ภาพ = ชื่อไฟล์ (ตัดนามสกุล) · ภาพทั้งหมดฝังเป็น data URL (ไม่ต้องเปิดเซิร์ฟเวอร์)
import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { chromium } from '@playwright/test'

const [out, colsArg, cellArg, ...imgs] = process.argv.slice(2)
if (!out || !imgs.length) {
  console.error('usage: node e2e/contactSheet.mjs <out.png> <cols> <cellWidth> <img...>')
  process.exit(1)
}
const cols = Number(colsArg) || 4
const cell = Number(cellArg) || 240
const cells = imgs.map((p) => {
  const data = readFileSync(resolve(p)).toString('base64')
  const label = basename(p).replace(/\.\w+$/, '')
  return `<figure><img src="data:image/png;base64,${data}"><figcaption>${label}</figcaption></figure>`
}).join('')
const html = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 8px; background: #fff; font: 12px system-ui, sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, ${cell}px); gap: 6px; }
  figure { margin: 0; } img { width: ${cell}px; display: block; border: 1px solid #ccc; }
  figcaption { padding: 2px 0 4px; color: #222; overflow-wrap: anywhere; }
</style><div class="grid">${cells}</div>`

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: cols * (cell + 6) + 16, height: 400 } })
  await page.setContent(html)
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete))
  await page.screenshot({ path: out, fullPage: true })
  await page.close()
} finally {
  await browser.close()
}
console.log(`contact sheet: ${out} (${imgs.length} images)`)
