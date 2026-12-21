// @vitest-environment jsdom
/*  [launch-run-5] หน้ารางวัลแสดงทันทีเหมือนเดิม แต่ถ้า backend บันทึกเควสไม่สำเร็จ (ทุกสาเหตุที่ไม่ใช่เรื่องรูป)
    ต้องขึ้น toast "เควสยังไม่ถูกบันทึก ลองใหม่อีกครั้ง" (TH/EN ผ่าน tr()) · สำเร็จ = ไม่ขึ้น · เรื่องรูป = ใช้ป๊อปอัพเดิม ไม่ซ้อน toast */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

const USER = {
  id: 'u1', email: 'u1@example.com', username: 'u1', avatarUrl: null, bio: null, level: 1, exp: 0, coins: 0, streak: 0,
  lastActiveDate: null, lastWateredAt: null, mbtiType: 'INTJ', birthDate: null, gender: 'FEMALE', height: null, weight: null,
  bmi: null, bodyType: null, currentRiskLevel: 'LOW',
}

type CompleteMode = 'ok' | 'server-500' | 'not-found-404' | 'network'
let mode: CompleteMode = 'ok'
let completeCalls = 0

beforeEach(() => {
  vi.resetModules()
  mode = 'ok'
  completeCalls = 0
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    if (url.includes('/quest-logs/complete')) {
      completeCalls++
      if (mode === 'network') throw new TypeError('Failed to fetch')
      if (mode === 'server-500') return json({ error: { code: 'INTERNAL_ERROR', message: 'boom' } }, 500)
      if (mode === 'not-found-404') return json({ error: { code: 'QUEST_NOT_FOUND', message: 'Quest not found' } }, 404)
      const now = new Date().toISOString()
      return json({ user: USER, log: { id: `log-${completeCalls}`, userId: 'u1', questId: 'q1', status: 'COMPLETED', logDate: now.slice(0, 10), startedAt: now, completedAt: now, payload: null, quest: { id: 'q1', code: 'know-active-focus', category: 'KNOWLEDGE' } } })
    }
    if (url.includes('/users/me')) return json(USER)
    if (url.includes('/postit')) return json({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } })
    return json([])
  }))
  window.localStorage.setItem('bloom:auth-token', 'tkn')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

type Toggle = (code: string, payload?: Record<string, unknown>) => Promise<boolean>

async function setup() {
  const { LanguageProvider } = await import('../LanguageContext')
  const { AppProvider } = await import('../AppContext')
  const { useProgress } = await import('../ProgressContext')
  const { default: QuestSaveFailedToast } = await import('../../components/dashboard/QuestSaveFailedToast')
  const grabbed: { toggle: Toggle | null; photoError: string | null } = { toggle: null, photoError: null }
  function Grab() {
    const p = useProgress()
    grabbed.toggle = p.handleToggleQuest
    grabbed.photoError = p.questPhotoError
    return null
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <AppProvider>
          <MemoryRouter><Grab /><QuestSaveFailedToast /></MemoryRouter>
        </AppProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(grabbed.toggle).not.toBeNull())
  return grabbed
}

const toast = () => screen.queryByTestId('quest-save-failed-toast')

it('บันทึกสำเร็จ → ไม่ขึ้น toast', async () => {
  const g = await setup()
  await act(async () => { await expect(g.toggle!('know-active-focus', { goal: 'x' })).resolves.toBe(true) })
  expect(completeCalls).toBe(1)
  expect(toast()).toBeNull()
})

it.each<CompleteMode>(['server-500', 'not-found-404', 'network'])('บันทึกล้ม (%s) → toast ภาษาไทย และกดปิดได้', async (m) => {
  const g = await setup()
  mode = m
  await act(async () => { await expect(g.toggle!('know-active-focus', { goal: 'x' })).resolves.toBe(false) })
  expect(completeCalls).toBe(1)
  await waitFor(() => expect(toast()).not.toBeNull())
  expect(toast()!.getAttribute('role')).toBe('alert')
  expect(toast()!.textContent).toContain('เควสยังไม่ถูกบันทึก ลองใหม่อีกครั้ง')
  fireEvent.click(screen.getByRole('button', { name: 'ปิด' }))
  expect(toast()).toBeNull()
})

it('โหมดอังกฤษ → ข้อความอังกฤษ ไม่มีตัวอักษรไทย', async () => {
  window.localStorage.setItem('bloom:language', JSON.stringify('en'))
  const g = await setup()
  mode = 'server-500'
  await act(async () => { await g.toggle!('know-active-focus', { goal: 'x' }) })
  await waitFor(() => expect(toast()).not.toBeNull())
  expect(toast()!.textContent).toContain('Quest not saved yet. Please try again.')
  expect(toast()!.textContent).not.toMatch(/[\u0E00-\u0E7F]/)
  expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
})

it('ปิดเองหลัง 6 วินาที', async () => {
  const g = await setup()
  mode = 'server-500'
  await act(async () => { await g.toggle!('know-active-focus', { goal: 'x' }) })
  await waitFor(() => expect(toast()).not.toBeNull())
  await waitFor(() => expect(toast()).toBeNull(), { timeout: 8000 })
}, 15_000)

it('เรื่องรูป (เควสถ่ายรูปแต่ไม่มีรูป) → ใช้ป๊อปอัพรูปเดิม ไม่ขึ้น toast ซ้อน และไม่เรียก /quest-logs/complete', async () => {
  const g = await setup()
  await act(async () => { await expect(g.toggle!('phys-sunlit-root', {})).resolves.toBe(false) })
  expect(completeCalls).toBe(0)
  await waitFor(() => expect(g.photoError).toBe('missing'))
  expect(toast()).toBeNull()
})
