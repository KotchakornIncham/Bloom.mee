// @vitest-environment jsdom
/*  ข้อความ error จาก API ต้องตามภาษาที่ผู้ใช้เลือก (เดิมเป็นไทยเสมอ) */
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('API error messages follow the selected language', () => {
  it('Thai by default', async () => {
    const { messageForStatus } = await import('../http')
    expect(messageForStatus(401)).toContain('เซสชันหมดอายุ')
    expect(messageForStatus(503)).toContain('เซิร์ฟเวอร์มีปัญหา')
  })

  it('English when the user picked English', async () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    const { messageForStatus } = await import('../http')
    expect(messageForStatus(0)).toMatch(/Can't reach the server/)
    expect(messageForStatus(401)).toMatch(/session has expired/)
    expect(messageForStatus(429)).toMatch(/Too many attempts/)
  })

  it('a failed request carries the English userMessage', async () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const { http, ApiError } = await import('../http')
    const error = await http.get('/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as InstanceType<typeof ApiError>).userMessage).toMatch(/couldn't find/)
  })
})
