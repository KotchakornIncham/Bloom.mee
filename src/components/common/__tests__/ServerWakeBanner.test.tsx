// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LanguageProvider } from '../../../context/LanguageContext'
import ServerWakeBanner from '../ServerWakeBanner'
import { serverWake } from '../../../services/serverWake'

function renderBanner() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <LanguageProvider>
        <ServerWakeBanner />
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  act(() => serverWake.reset())
  window.localStorage.clear()
})

describe('ServerWakeBanner', () => {
  it('renders nothing while idle', () => {
    renderBanner()
    expect(screen.queryByTestId('server-wake-banner')).toBeNull()
  })

  it('shows the Thai "waking" message while a request is retrying', () => {
    renderBanner()
    act(() => serverWake.retryStarted())
    expect(screen.getByRole('status').textContent).toContain('กำลังปลุกเซิร์ฟเวอร์')
  })

  it('shows the English message when the language is English', () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    renderBanner()
    act(() => serverWake.retryStarted())
    expect(screen.getByRole('status').textContent).toContain('Waking up the server')
  })

  it('after failing: friendly alert + retry button that clears the banner', () => {
    renderBanner()
    act(() => {
      serverWake.retryStarted()
      serverWake.retryFinished(false)
    })
    expect(screen.getByRole('alert').textContent).toContain('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
    fireEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(screen.queryByTestId('server-wake-banner')).toBeNull()
  })
})
