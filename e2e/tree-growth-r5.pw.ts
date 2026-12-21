import { test } from '@playwright/test'

/*  [launch-run-5 J4] screenshot ต้นไม้ 16 สายพันธุ์ × ขั้น 1/3/5/8 จาก /dev/growth-sheet (หน้า dev เท่านั้น)
    env: TG_TAG=before|after · TG_VP=desktop|phone · TG_ONLY=ISTP,INTJ (ไม่บังคับ) · TG_NIGHT=1
    ผล: launch-run-5/qa-screenshots/tree-r5/<tag>-<vp>[-night]-<MBTI>.png */

// [launch-run-7] เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const OUT = `${process.env.TREE_R5_OUT ?? '../launch-run-5'}/qa-screenshots/tree-r5`
const ALL = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP']
const TAG = process.env.TG_TAG ?? 'after'
const VP = process.env.TG_VP === 'phone' ? 'phone' : 'desktop'
const NIGHT = process.env.TG_NIGHT === '1'
const LIST = process.env.TG_ONLY ? process.env.TG_ONLY.split(',') : ALL

test(`tree growth sheet ${TAG} ${VP}${NIGHT ? ' night' : ''}`, async ({ page }) => {
  test.setTimeout(240_000)
  await page.setViewportSize(VP === 'phone' ? { width: 400, height: 900 } : { width: 1760, height: 520 })
  for (const mbti of LIST) {
    await page.goto(`/dev/growth-sheet?mbti=${mbti}&vp=${VP}${NIGHT ? '&night=1' : ''}`)
    await page.locator('[data-ready="1"] canvas').first().waitFor({ timeout: 30_000 })
    await page.waitForTimeout(700)
    await page.locator('[data-ready="1"]').screenshot({ path: `${OUT}/${TAG}-${VP}${NIGHT ? '-night' : ''}-${mbti}.png` })
  }
})
