// @vitest-environment jsdom
/*============================================================================*\
  StreakCelebration.test.tsx — โหมด live ซ่อนรางวัล streak 7/30 วันทั้งหมด (การ์ด ไอคอนจากหีบ ปุ่มรับ — รอบ 2 ข้อ 4
  และรอบ 3 ข้อ 3) เพราะ golden-crown / glowing-butterfly ยังไม่มีใน backend · mock mode แสดงและกดรับได้เหมือนเดิม
\*============================================================================*/
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('../../../context/AudioContext', () => ({ useAudio: () => ({ playGameSound: vi.fn() }) }))

import StreakCelebration from '../StreakCelebration'
import { LanguageProvider } from '../../../context/LanguageContext'

async function renderOpened(props: Parameters<typeof StreakCelebration>[0]) {
  vi.useFakeTimers()
  render(<LanguageProvider><StreakCelebration {...props} /></LanguageProvider>)
  // หีบเปิดหลัง 600ms ถึงจะเห็นข้อมูลรางวัลและปุ่ม
  await act(async () => { vi.advanceTimersByTime(700) })
  vi.useRealTimers()
}

afterEach(() => { cleanup(); vi.useRealTimers() })

describe('StreakCelebration', () => {
  it('mock mode (canClaim ค่าเริ่มต้น): มีปุ่มรับไอเทม และกดแล้วเรียก onClaim ด้วย golden-crown', async () => {
    const onClaim = vi.fn()
    await renderOpened({ days: 7, onClaim })
    fireEvent.click(screen.getByRole('button', { name: /รับไอเทม/ }))
    expect(onClaim).toHaveBeenCalledWith('golden-crown')
  })

  it('mock mode: โชว์การ์ดรางวัลครบ (ชื่อ EXCLUSIVE) และไอคอนเด้งจากหีบ ทั้ง 7 และ 30 วัน', async () => {
    for (const [days, label, emoji] of [[7, 'มงกุฎทอง', '👑'], [30, 'ผีเสื้อเรืองแสง', '🦋']] as const) {
      await renderOpened({ days })
      expect(screen.getByTestId('streak-reward-card')).toBeTruthy()
      expect(screen.getByText(new RegExp(label))).toBeTruthy()
      expect(screen.getByText('✦ EXCLUSIVE')).toBeTruthy()
      // ไอคอนที่เด้งจากหีบ = div ที่มีแค่อีโมจิตัวเดียว (แยกจากชื่อในการ์ด)
      expect(screen.getByText(emoji, { exact: true })).toBeTruthy()
      cleanup()
    }
  })

  it('live mode (canClaim=false): ไม่โชว์การ์ดรางวัลทั้งการ์ด (7 และ 30 วัน) แต่ยังมีข้อความยินดีและ streak', async () => {
    for (const days of [7, 30]) {
      await renderOpened({ days, canClaim: false })
      expect(screen.queryByTestId('streak-reward-card')).toBeNull()
      expect(screen.queryByText(/มงกุฎทอง|ผีเสื้อเรืองแสง/)).toBeNull()
      expect(screen.queryByText('✦ EXCLUSIVE')).toBeNull()
      expect(screen.queryByText(/👑|🦋/)).toBeNull()
      expect(screen.getByText(`${days} วัน Streak!`)).toBeTruthy()
      cleanup()
    }
  })

  it('live mode (canClaim=false): ไม่มีปุ่มรับไอเทม แต่ยังปิดป๊อปอัปได้', async () => {
    const onClaim = vi.fn()
    const onClose = vi.fn()
    await renderOpened({ days: 30, canClaim: false, onClaim, onClose })
    expect(screen.queryByRole('button', { name: /รับไอเทม/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(onClose).toHaveBeenCalled()
    expect(onClaim).not.toHaveBeenCalled()
  })
})
