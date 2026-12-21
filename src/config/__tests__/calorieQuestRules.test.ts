/*  [launch-run-7 L3 D6-06=B] เควสแคลอรี่: ปิดขั้นถ่ายรูปในตารางหน้าเว็บ (requiresPhotos 0) ให้ตรงกับ backend
    กติกาและรางวัลอื่นต้องเหมือนเดิมทุกค่า */
import { describe, expect, it } from 'vitest'
import { findQuestByCode } from '../questCatalog'

describe('phys-balanced-nutrients catalog entry', () => {
  const q = findQuestByCode('phys-balanced-nutrients')!
  it('needs no photo', () => {
    expect(q.config?.requiresPhotos).toBe(0)
  })
  it('keeps rewards and rules unchanged', () => {
    expect({ coin: q.coinReward, exp: q.expReward, daily: q.isDaily, control: q.controlType, category: q.category })
      .toEqual({ coin: 40, exp: 30, daily: true, control: 'PHOTO', category: 'HEALTH' })
    expect(q.config).toMatchObject({ calorieTargetRule: 'BMI_BASED', mealsPerDayGoal: 3, verificationMethod: 'PHOTO' })
  })
})
