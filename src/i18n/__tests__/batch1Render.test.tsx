// @vitest-environment jsdom
/*  [launch 3.5 ชุด 1] ข้อความที่ย้ายเข้า i18n แสดงตามภาษาจริง (ไทย พ.ศ. / อังกฤษ ค.ศ.) */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../../context/LanguageContext'
import BirthDatePicker from '../../components/auth/BirthDatePicker'
import ErrorBoundary from '../../components/common/ErrorBoundary'

function setLang(lang: 'th' | 'en') {
  window.localStorage.setItem('bloom:language', JSON.stringify(lang))
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

function Boom(): never {
  throw new Error('boom')
}

describe('batch 1 i18n render', () => {
  it('BirthDatePicker in Thai: Thai months and Buddhist-era years', () => {
    setLang('th')
    render(<LanguageProvider><BirthDatePicker value="2000-01-15" onChange={() => {}} /></LanguageProvider>)
    expect(screen.getByText('มกราคม')).toBeTruthy()
    expect(screen.getByText('2543')).toBeTruthy()
    expect(screen.getByText('วันเกิด')).toBeTruthy()
  })

  it('BirthDatePicker in English: English months and Common-era years, same stored value', () => {
    setLang('en')
    let value = ''
    render(<LanguageProvider><BirthDatePicker value="2000-01-15" onChange={(v) => { value = v }} /></LanguageProvider>)
    expect(screen.getByText('January')).toBeTruthy()
    expect(screen.getByText('2000')).toBeTruthy()
    expect(screen.queryByText('2543')).toBeNull()
    expect(screen.getByText('Date of birth')).toBeTruthy()
    expect(value).toBe('')
  })

  it('ErrorBoundary crash screen is English in English mode and never blank', () => {
    setLang('en')
    const original = console.error
    console.error = () => {}
    try {
      render(<LanguageProvider><ErrorBoundary scope="หน้าหลัก"><Boom /></ErrorBoundary></LanguageProvider>)
    } finally {
      console.error = original
    }
    expect(screen.getByRole('alert').textContent).toContain("This page couldn't load")
    expect(screen.getByRole('button', { name: 'Refresh the whole page' })).toBeTruthy()
  })

  it('ErrorBoundary crash screen still works outside LanguageProvider (Thai fallback)', () => {
    const original = console.error
    console.error = () => {}
    try {
      render(<ErrorBoundary scope="หน้าหลัก"><Boom /></ErrorBoundary>)
    } finally {
      console.error = original
    }
    expect(screen.getByRole('alert').textContent).toContain('ส่วน "หน้าหลัก" โหลดไม่สำเร็จ')
  })
})
