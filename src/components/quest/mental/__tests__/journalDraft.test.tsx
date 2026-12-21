// @vitest-environment jsdom
/*  [launch-run-7 M4] ไดอะรี่: ร่างข้อความอยู่ในเครื่อง (sessionStorage) — หน้าถูกแทนที่แล้วกลับมา ข้อความยังอยู่
    ล้างเมื่อกด "รับพลัง" (บันทึกสำเร็จ) · ไม่มีการส่งร่างออกไปที่ใด (ไม่เรียก fetch) */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('../../../../utils/audioPlayer', () => ({ playSfx: vi.fn(), stopSfx: vi.fn() }))
import ParchmentJournalEditor from '../shared/ParchmentJournalEditor'

const KEY = 'bloom:journal-draft:ment-reframer-journal:u1'
const fetchSpy = vi.fn()

function renderEditor(onSaveEntry = vi.fn(), generate = () => Promise.resolve('reflection text')) {
  return render(
    <ParchmentJournalEditor theme="mystic" accent="#9B59D0" askQuestion="Q" placeholder="write here" submitLabel="บันทึก"
      generateReflection={generate} onSaveEntry={onSaveEntry} onComplete={vi.fn()} draftKey={KEY} />,
  )
}

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); vi.stubGlobal('fetch', fetchSpy) })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('journal draft', () => {
  it('keeps typed text across an unmount (e.g. the page was swapped for the mood gate) and restores it', async () => {
    const first = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มเขียน' }))
    fireEvent.change(await screen.findByLabelText('write here', undefined, { timeout: 4000 }), { target: { value: 'วันนี้เหนื่อยมาก' } })
    expect(sessionStorage.getItem(KEY)).toBe('วันนี้เหนื่อยมาก')
    first.unmount()

    renderEditor()
    // กลับมาแล้วอยู่หน้าเขียนพร้อมข้อความเดิม (ไม่ต้องกด "เริ่มเขียน" ใหม่)
    expect((screen.getByLabelText('write here') as HTMLTextAreaElement).value).toBe('วันนี้เหนื่อยมาก')
    expect(screen.getByTestId('journal-draft-restored')).toBeTruthy()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('also survives the "waiting for reflection" stage being interrupted', async () => {
    let resolve: (v: string) => void = () => {}
    const pending = new Promise<string>((r) => { resolve = r })
    const first = renderEditor(vi.fn(), () => pending)
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มเขียน' }))
    fireEvent.change(await screen.findByLabelText('write here', undefined, { timeout: 4000 }), { target: { value: 'draft during reflection' } })
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    first.unmount()
    resolve('late')
    renderEditor()
    expect((screen.getByLabelText('write here') as HTMLTextAreaElement).value).toBe('draft during reflection')
  })

  it('clears the draft after a successful save (claim)', async () => {
    const onSaveEntry = vi.fn()
    renderEditor(onSaveEntry)
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มเขียน' }))
    fireEvent.change(await screen.findByLabelText('write here', undefined, { timeout: 4000 }), { target: { value: 'done today' } })
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    const claim = await screen.findByRole('button', { name: 'รับพลัง' }, { timeout: 8000 })
    await act(async () => { fireEvent.click(claim) })
    expect(onSaveEntry).toHaveBeenCalledWith('done today', 'reflection text')
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it('emptying the text removes the draft; no draftKey = no storage', async () => {
    renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มเขียน' }))
    fireEvent.change(await screen.findByLabelText('write here', undefined, { timeout: 4000 }), { target: { value: 'x' } })
    fireEvent.change(screen.getByLabelText('write here'), { target: { value: '' } })
    expect(sessionStorage.getItem(KEY)).toBeNull()
    cleanup()
    render(<ParchmentJournalEditor theme="mystic" accent="#000" askQuestion="Q" placeholder="p2" submitLabel="บันทึก" generateReflection={() => Promise.resolve('r')} onSaveEntry={vi.fn()} onComplete={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'เริ่มเขียน' }))
    fireEvent.change(await screen.findByLabelText('p2', undefined, { timeout: 4000 }), { target: { value: 'not stored' } })
    expect(sessionStorage.length).toBe(0)
  })

  it('diary and gratitude pages each keep their own draft (per quest + per user)', () => {
    for (const [file, code] of [['ReframerJournalPage.tsx', 'ment-reframer-journal'], ['GratitudeShieldPage.tsx', 'ment-gratitude-shield']]) {
      const src = readFileSync(join(__dirname, '..', file), 'utf8')
      expect(src).toContain("const QUEST_CODE = '" + code + "'")
      expect(src).toContain('draftKey={`bloom:journal-draft:${QUEST_CODE}:${userData.id}`}')
    }
  })
})
