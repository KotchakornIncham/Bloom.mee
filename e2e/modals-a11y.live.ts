import { expect, test, type Page } from '@playwright/test'

/*  [launch-run-2 งาน F1] ป็อปอัพหลักใช้คีย์บอร์ดได้: เปิดด้วย Enter → Tab วนอยู่ในป็อปอัพ (aria-modal)
    → Esc ปิด → โฟกัสกลับปุ่มที่เปิด · ใช้โหมดทดลอง (ไม่เรียก backend) */

test.use({ actionTimeout: 8000 })

async function dismissTours(page: Page, waitMs = 3000) {
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) {
      await skip.click().catch(() => {})
      await page.waitForTimeout(400)
      continue
    }
    await page.waitForTimeout(300)
  }
}

test('ป็อปอัพหลัก: Tab วนในป็อปอัพ, Esc ปิด, โฟกัสกลับปุ่มเดิม', async ({ page }) => {
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await expect(page).toHaveURL(/\/(mbti|dashboard)$/, { timeout: 30_000 })
  if (page.url().endsWith('/mbti')) {
    await dismissTours(page)
    await page.locator('.mbti-select-card').first().click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  }
  await dismissTours(page, 15_000)

  for (const target of ['home-settings', 'home-mood']) {
    const opener = page.locator(`[data-tour="${target}"]`).first()
    await opener.focus()
    await page.keyboard.press('Enter')
    const dialog = page.locator('[role="dialog"][aria-modal="true"]').last()
    await expect(dialog, target).toBeVisible()
    await dismissTours(page, 1500)
    await expect(dialog).toHaveAttribute('aria-label', /.+/)

    for (let i = 0; i < 15; i++) {
      await page.keyboard.press(i % 4 === 3 ? 'Shift+Tab' : 'Tab')
      const inside = await dialog.evaluate((d) => d.contains(document.activeElement))
      expect(inside, `${target}: focus left the dialog after ${i + 1} tabs`).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    const back = await opener.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))
    expect(back, `${target}: focus did not return to the opener`).toBe(true)
  }
})
