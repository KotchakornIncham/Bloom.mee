// @vitest-environment jsdom
/*  [launch-run-6 K2] ปุ่มรายงานปัญหา: มี/ไม่มีค่า env · ไม่ใช่ https · ข้อความสองภาษา · a11y · ลิงก์แท็บใหม่ปลอดภัย ไม่แนบข้อมูลผู้ใช้ */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ReportProblemButton from '../ReportProblemButton'

const URL_OK = 'https://forms.gle/AbC123'
const THAI = /[\u0E00-\u0E7F]/

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('ReportProblemButton', () => {
  it.each([undefined, '', 'http://forms.gle/x', 'forms.gle/x', 'javascript:alert(1)', 'https://'])('ค่า %j → ไม่แสดงปุ่ม ไม่พัง ไม่มีคำว่า undefined', (value) => {
    const { container } = render(<ReportProblemButton formUrl={value ?? null} />)
    expect(container.innerHTML).toBe('')
    expect(screen.queryByTestId('report-problem-btn')).toBeNull()
  })

  it('ไม่ได้ตั้ง VITE_FEEDBACK_FORM_URL เลย (ค่าจาก env) → ซ่อน', () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', '')
    const { container } = render(<ReportProblemButton />)
    expect(container.innerHTML).toBe('')
  })

  it('ตั้ง VITE_FEEDBACK_FORM_URL แล้ว (ค่าจาก env) → แสดง', () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', URL_OK)
    render(<ReportProblemButton />)
    expect(screen.getByRole('button', { name: /รายงานปัญหา/ })).toBeTruthy()
  })

  it('ภาษาไทย: ปุ่มมีชื่อ โฟกัสได้ · กดแล้วขึ้นคำเตือนก่อน ยังไม่เปิดลิงก์ · ลิงก์ปลอดภัยและไม่แนบข้อมูลผู้ใช้', () => {
    localStorage.setItem('bloom:auth-token', 'secret-token')
    const openSpy = vi.fn()
    vi.stubGlobal('open', openSpy)
    render(<ReportProblemButton formUrl={URL_OK} />)
    const btn = screen.getByRole('button', { name: 'รายงานปัญหา' })
    expect(btn.tagName).toBe('BUTTON')
    expect(btn.getAttribute('type')).toBe('button')
    btn.focus()
    expect(document.activeElement).toBe(btn)
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(btn)
    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-labelledby')).toBe('report-problem-title')
    expect(dialog.textContent).toContain('ฟอร์มนี้เป็นของบริการภายนอก')
    expect(dialog.textContent).toContain('ห้ามใส่รหัสผ่าน')
    expect(openSpy).not.toHaveBeenCalled()

    const link = screen.getByRole('link', { name: 'เปิดฟอร์ม' })
    expect(link.getAttribute('href')).toBe(URL_OK)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.getAttribute('href')).not.toMatch(/token|secret|@|email|u1/i)

    // ยกเลิก → ปิดคำเตือน
    fireEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }))
  })

  it('ภาษาอังกฤษ: ข้อความอังกฤษทั้งหมด ไม่มีอักษรไทย', () => {
    localStorage.setItem('bloom:language', JSON.stringify('en'))
    render(<ReportProblemButton formUrl={URL_OK} />)
    const btn = screen.getByRole('button', { name: 'Report a problem' })
    fireEvent.click(btn)
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('outside service')
    expect(dialog.textContent).toContain('Never enter your password')
    expect(screen.getByRole('link', { name: 'Open form' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(THAI)
  })
})
