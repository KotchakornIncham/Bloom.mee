/*  [launch-run-6 K2] VITE_FEEDBACK_FORM_URL — รับเฉพาะ https:// ที่ถูกต้อง ไม่งั้น null (ซ่อนปุ่ม) */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFeedbackFormUrl } from '../feedback'

afterEach(() => vi.unstubAllEnvs())

describe('getFeedbackFormUrl', () => {
  it('ไม่ได้ตั้งค่า / ว่าง / ไม่ใช่ข้อความ → null', () => {
    expect(getFeedbackFormUrl(undefined)).toBeNull()
    expect(getFeedbackFormUrl('')).toBeNull()
    expect(getFeedbackFormUrl('   ')).toBeNull()
    expect(getFeedbackFormUrl(123)).toBeNull()
    expect(getFeedbackFormUrl('undefined')).toBeNull()
  })

  it('https:// ที่ถูกต้อง → คืนค่าเดิมตรงตัว (ตัดช่องว่างหัวท้าย) ไม่ต่อข้อมูลอะไรเพิ่ม', () => {
    expect(getFeedbackFormUrl('https://forms.gle/AbC123')).toBe('https://forms.gle/AbC123')
    expect(getFeedbackFormUrl('  https://docs.google.com/forms/d/e/xyz/viewform  ')).toBe('https://docs.google.com/forms/d/e/xyz/viewform')
    expect(getFeedbackFormUrl('https://example.com/form?src=app')).toBe('https://example.com/form?src=app')
  })

  it('ไม่ใช่ https:// → null', () => {
    expect(getFeedbackFormUrl('http://forms.gle/AbC123')).toBeNull()
    expect(getFeedbackFormUrl('HTTPS://forms.gle/AbC123')).toBeNull()
    expect(getFeedbackFormUrl('forms.gle/AbC123')).toBeNull()
    expect(getFeedbackFormUrl('javascript:alert(1)')).toBeNull()
    expect(getFeedbackFormUrl('data:text/html,hi')).toBeNull()
    expect(getFeedbackFormUrl('//forms.gle/x')).toBeNull()
    expect(getFeedbackFormUrl('ftp://example.com')).toBeNull()
  })

  it('https:// แต่รูปแบบเสีย/ไม่มีโดเมนจริง/มีช่องว่าง/มีรหัสผ่านใน URL → null', () => {
    expect(getFeedbackFormUrl('https://')).toBeNull()
    expect(getFeedbackFormUrl('https://localhost/form')).toBeNull()
    expect(getFeedbackFormUrl('https://forms.gle/a b')).toBeNull()
    expect(getFeedbackFormUrl('https://user:pass@example.com/form')).toBeNull()
  })

  it('อ่าน VITE_FEEDBACK_FORM_URL เป็นค่าเริ่มต้น', () => {
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'https://forms.gle/env')
    expect(getFeedbackFormUrl()).toBe('https://forms.gle/env')
    vi.stubEnv('VITE_FEEDBACK_FORM_URL', 'http://forms.gle/env')
    expect(getFeedbackFormUrl()).toBeNull()
  })
})
