// @vitest-environment jsdom
/*  [launch-run-3 งาน C] เควสแคลอรี่: ปิด AI วิเคราะห์รูป + backend ไม่บังคับรูป → ไม่มีขั้นถ่ายรูปเลย ไปหน้าเลือกเมนูทันที
    · backend ยังบังคับรูป (ก่อนเปลี่ยน config) → คงขั้นถ่ายรูป (ไม่งั้นส่งเควสไม่ผ่าน)
    · เปิด AI (flag on + คีย์) → ขั้นถ่ายรูปยังอยู่ (เก็บทางของฟีเจอร์ไว้) */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

const state = vi.hoisted(() => ({ aiConfigured: false, backendRequires: 0 as number | null, catalogRequires: 1 }))

vi.mock('../../../../services/aiSummaryService', () => ({
  isFoodPhotoAnalysisConfigured: () => state.aiConfigured,
  analyzeFoodPhoto: vi.fn(),
  describeFoodAnalysisError: () => 'err',
}))
vi.mock('../../../../services/api/quest.api', () => ({
  backendPhotoRule: () => Promise.resolve(state.backendRequires == null ? null : { isPhoto: true, requiresPhotos: state.backendRequires }),
  requiredPhotoCount: () => state.catalogRequires,
}))
vi.mock('../../../../context/AppContext', () => ({
  useAppContext: () => ({
    settings: { sfxVolume: 0, soundEnabled: false },
    userData: { id: 'u1', height: 170, weight: 60, bmi: 20.8, birthDate: '2000-01-01', gender: 'FEMALE' },
    logActivity: vi.fn(),
    questLogs: [],
  }),
}))
vi.mock('../../../tour/PageTour', () => ({ default: () => null }))
vi.mock('../../shared/CameraCapture', () => ({ default: () => <div data-testid="camera-capture" /> }))
vi.mock('../FoodMenuPicker', () => ({ default: ({ photo }: { photo: string | null }) => <div data-testid="food-menu-picker" data-photo={photo ?? 'none'} /> }))
vi.mock('../../../../utils/audioPlayer', () => ({ playSfx: vi.fn(), stopSfx: vi.fn() }))

import BalancedNutrientsQuest from '../BalancedNutrientsQuest'

async function openMeal() {
  render(<BalancedNutrientsQuest onComplete={vi.fn()} onClose={vi.fn()} />)
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
  fireEvent.click(screen.getByTestId('food-log-meal'))
}

describe('Balanced Nutrients photo step', () => {
  beforeEach(() => { localStorage.clear(); state.catalogRequires = 1 })
  afterEach(() => { cleanup() })

  it('AI off + backend requires 0 photos → goes straight to the menu picker, no camera', async () => {
    state.aiConfigured = false; state.backendRequires = 0
    await openMeal()
    expect(screen.queryByTestId('camera-capture')).toBeNull()
    expect(screen.getByTestId('food-menu-picker').getAttribute('data-photo')).toBe('none')
  })

  it('clicking before the backend rule has loaded still goes to the menu picker (no camera flash)', async () => {
    state.aiConfigured = false; state.backendRequires = 0
    render(<BalancedNutrientsQuest onComplete={vi.fn()} onClose={vi.fn()} />)
    fireEvent.click(screen.getByTestId('food-log-meal'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    expect(screen.queryByTestId('camera-capture')).toBeNull()
    expect(screen.getByTestId('food-menu-picker')).toBeTruthy()
  })

  it('AI off but backend still requires a photo → keeps the photo step (quest must stay submittable)', async () => {
    state.aiConfigured = false; state.backendRequires = 1
    await openMeal()
    expect(screen.getByTestId('camera-capture')).toBeTruthy()
    expect(screen.queryByTestId('food-menu-picker')).toBeNull()
  })

  // [launch-run-7 L3] โหมดทดลอง (mock) ไม่ถาม backend → ใช้ตารางหน้าเว็บ ซึ่งตอนนี้เป็น 0
  it('demo/mock mode (no backend rule) + catalog requires 0 → no camera, straight to the menu picker', async () => {
    state.aiConfigured = false; state.backendRequires = null; state.catalogRequires = 0
    await openMeal()
    expect(screen.queryByTestId('camera-capture')).toBeNull()
    expect(screen.getByTestId('food-menu-picker').getAttribute('data-photo')).toBe('none')
  })

  it('AI on (flag + key) → photo step is still there', async () => {
    state.aiConfigured = true; state.backendRequires = 0
    await openMeal()
    expect(screen.getByTestId('camera-capture')).toBeTruthy()
  })
})
