// @vitest-environment jsdom
/*  [launch-run-2 งาน F2] กดรับรางวัลเควสสองทีติดกัน (ก่อนคำขอแรกจบ) ต้องยิง POST /quest-logs/complete ครั้งเดียว
    — เควสที่เล่นซ้ำได้ต่อวัน (maxPerDay) เคยถูกนับ 2 ครั้ง */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

const USER = {
  id: 'u1', email: 'u1@example.com', username: 'u1', avatarUrl: null, bio: null, level: 1, exp: 0, coins: 0, streak: 0,
  lastActiveDate: null, lastWateredAt: null, mbtiType: 'INTJ', birthDate: null, gender: 'FEMALE', height: null, weight: null,
  bmi: null, bodyType: null, currentRiskLevel: 'LOW',
}

let completeCalls = 0

beforeEach(() => {
  vi.resetModules()
  completeCalls = 0
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    if (url.includes('/quest-logs/complete')) {
      completeCalls++
      await new Promise((r) => setTimeout(r, 30))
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

it('สองครั้งติดกันระหว่างคำขอแรกยังไม่จบ → ยิงครั้งเดียว ได้ผลเดียวกัน · จบแล้วกดใหม่ได้', async () => {
  const { LanguageProvider } = await import('../LanguageContext')
  const { AppProvider } = await import('../AppContext')
  const { useProgress } = await import('../ProgressContext')
  let toggle: ((code: string, payload?: Record<string, unknown>) => Promise<boolean>) | null = null
  function Grab() {
    toggle = useProgress().handleToggleQuest as typeof toggle
    return null
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <AppProvider>
          <MemoryRouter><Grab /></MemoryRouter>
        </AppProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(toggle).not.toBeNull())

  let a!: Promise<boolean>
  let b!: Promise<boolean>
  act(() => {
    a = toggle!('know-active-focus', { goal: 'x' })
    b = toggle!('know-active-focus', { goal: 'x' })
  })
  expect(a).toBe(b)
  await act(async () => { await expect(a).resolves.toBe(true) })
  expect(completeCalls).toBe(1)

  // คำขอแรกจบแล้ว → เล่นซ้ำรอบใหม่ได้ตามปกติ (เควสที่ทำซ้ำได้ต่อวัน)
  await act(async () => { await toggle!('know-active-focus', { goal: 'y' }) })
  expect(completeCalls).toBe(2)
})
