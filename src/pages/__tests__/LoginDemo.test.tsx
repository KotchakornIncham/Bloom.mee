// @vitest-environment jsdom
/*  [D-05] หน้า Login ไม่กรอกบัญชีทดสอบไว้ล่วงหน้า + ปุ่ม "ลองเล่นแบบทดลอง" เข้าโหมดจำลองโดยไม่เรียก backend */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('โหมดทดลองห้ามยิง API'))))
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

async function renderLogin() {
  const { LanguageProvider } = await import('../../context/LanguageContext')
  const { AppProvider } = await import('../../context/AppContext')
  const { default: Login } = await import('../Login')
  const { default: DemoModeBanner } = await import('../../components/common/DemoModeBanner')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <LanguageProvider>
        <AppProvider>
          <MemoryRouter initialEntries={['/login']}>
            <DemoModeBanner />
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/mbti" element={<div>MBTI_PAGE</div>} />
              <Route path="/dashboard" element={<div>DASHBOARD_PAGE</div>} />
            </Routes>
          </MemoryRouter>
        </AppProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe('Login: no prefilled tester account, separate demo button', () => {
  it('starts with empty fields and no tester address anywhere in the form', async () => {
    await renderLogin()
    const inputs = document.querySelectorAll('form input')
    expect(inputs.length).toBeGreaterThanOrEqual(2)
    inputs.forEach((el) => expect((el as HTMLInputElement).value).toBe(''))
    expect(document.body.innerHTML).not.toContain('tester@bloom.me')
    expect(document.body.innerHTML).not.toContain('123456')
    expect(screen.getByTestId('demo-start').textContent).toBe('ลองเล่นแบบทดลอง')
  })

  it('demo button opens the app in demo mode without calling the backend, with banner and a way out', async () => {
    await renderLogin()
    fireEvent.click(screen.getByTestId('demo-start'))
    await waitFor(() => expect(screen.getByText('MBTI_PAGE')).toBeTruthy())
    expect(fetch).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem('bloom:tester-session')).toBe('1')
    expect(window.localStorage.getItem('bloom:auth-token')).toBeNull()

    const banner = screen.getByTestId('demo-banner')
    expect(banner.textContent).toContain('โหมดทดลอง ข้อมูลไม่ถูกบันทึก')
    fireEvent.click(screen.getByRole('button', { name: 'ออกไปเข้าสู่ระบบ' }))
    await waitFor(() => expect(screen.getByTestId('demo-start')).toBeTruthy())
    expect(screen.queryByTestId('demo-banner')).toBeNull()
    expect(window.sessionStorage.getItem('bloom:tester-session')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})
