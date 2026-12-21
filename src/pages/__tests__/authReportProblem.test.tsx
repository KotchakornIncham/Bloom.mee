// @vitest-environment jsdom
/*  [launch-run-7 L2 / D6-04=C] ปุ่มรายงานปัญหาที่หน้าล็อกอิน/สมัครสมาชิก
    ตั้ง VITE_FEEDBACK_FORM_URL (https) → มีปุ่ม (ไทย/อังกฤษ) อยู่นอกฟอร์ม · ไม่ได้ตั้ง → ไม่มีปุ่ม ไม่พัง */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('no API in this test'))))
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
  window.localStorage.clear()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

async function renderPage(path: '/login' | '/register') {
  const { LanguageProvider } = await import('../../context/LanguageContext')
  const { AppProvider } = await import('../../context/AppContext')
  const { default: Login } = await import('../Login')
  const { default: Register } = await import('../Register')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <AppProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Routes>
          </MemoryRouter>
        </AppProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe.each(['/login', '/register'] as const)('%s report-a-problem button', (path) => {
  it('shows a labelled, focusable button outside the form when the URL is set (Thai)', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'https://forms.gle/AbC123')
    await renderPage(path)
    const btn = screen.getByRole('button', { name: 'รายงานปัญหา' })
    expect(btn.closest('form')).toBeNull()
    expect(btn.getAttribute('type')).toBe('button')
    btn.focus()
    expect(document.activeElement).toBe(btn)
  })

  it('English label in English mode', async () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'https://forms.gle/AbC123')
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    await renderPage(path)
    expect(screen.getByRole('button', { name: 'Report a problem' })).toBeTruthy()
  })

  it.each(['', 'http://forms.gle/x'])('hidden when the URL is %j, page still renders', async (value) => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', value)
    await renderPage(path)
    expect(screen.queryByTestId('report-problem-btn')).toBeNull()
    expect(document.querySelector('form')).toBeTruthy()
    expect(document.body.textContent).not.toContain('undefined')
  })
})
