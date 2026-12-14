/*  [D-04] VITE_ENABLE_AI_FOOD_VISION ปิด (ค่าเริ่มต้น) → ไม่มีทางเข้าการวิเคราะห์รูปอาหารด้วย AI
    แม้มีคนตั้ง VITE_AI_VISION_API_KEY ไว้ — ไม่เรียก OpenAI และเควสใช้ทางเลือกเมนูเอง (FoodMenuPicker) */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAiFoodVisionEnabled } from '../../config/features'

describe('AI food vision feature flag', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('must not call OpenAI'))))
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('is off unless explicitly "true"', () => {
    expect(isAiFoodVisionEnabled(undefined)).toBe(false)
    expect(isAiFoodVisionEnabled('')).toBe(false)
    expect(isAiFoodVisionEnabled('false')).toBe(false)
    expect(isAiFoodVisionEnabled('1')).toBe(false)
    expect(isAiFoodVisionEnabled(' TRUE ')).toBe(true)
  })

  it('flag off + key present: not configured, analyze throws without any network call', async () => {
    vi.stubEnv('VITE_ENABLE_AI_FOOD_VISION', '')
    vi.stubEnv('VITE_AI_VISION_API_KEY', 'sk-test-not-a-real-key')
    const ai = await import('../aiSummaryService')
    expect(ai.isFoodPhotoAnalysisConfigured()).toBe(false)
    await expect(ai.analyzeFoodPhoto('data:image/jpeg;base64,AAAA')).rejects.toThrow('AI_VISION_NOT_CONFIGURED')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('flag on + key present: the feature is still in the code and becomes available', async () => {
    vi.stubEnv('VITE_ENABLE_AI_FOOD_VISION', 'true')
    vi.stubEnv('VITE_AI_VISION_API_KEY', 'sk-test-not-a-real-key')
    const ai = await import('../aiSummaryService')
    expect(ai.isFoodPhotoAnalysisConfigured()).toBe(true)
  })

  it('the nutrition quest only reaches the AI path through isFoodPhotoAnalysisConfigured()', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('src/components/quest/health/BalancedNutrientsQuest.tsx', 'utf8')
    const guard = src.indexOf('if (!isFoodPhotoAnalysisConfigured())')
    const call = src.indexOf('await analyzeFoodPhoto(')
    expect(guard).toBeGreaterThan(0)
    expect(call).toBeGreaterThan(guard) // เรียก AI ได้เฉพาะหลังผ่านเงื่อนไข flag+key
    expect(src.match(/await analyzeFoodPhoto\(/g)?.length).toBe(1)
  })
})
