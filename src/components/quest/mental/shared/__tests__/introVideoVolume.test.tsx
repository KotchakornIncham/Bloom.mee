// @vitest-environment jsdom
/*  [launch-run-9 Q2-สแกน] เสียงประกอบฉากเปิด (Reframer/Gratitude) ต้องตามสไลเดอร์ "เสียงเอฟเฟกต์" */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import IntroVideoSequence from '../IntroVideoSequence'

// ข้อความวนของฉากเปิดไม่เกี่ยวกับเสียง (และใช้ matchMedia ที่ jsdom ไม่มี)
vi.mock('../../../../welcome/WelcomeMessageCycler', () => ({ default: () => null }))
import { setSfxLevel } from '../../../../../utils/sfxGate'

afterEach(() => { cleanup(); setSfxLevel(80); vi.restoreAllMocks() })

function renderIntro() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const { container } = render(<IntroVideoSequence videoSrc="/v.mp4" audioSrc="/a.mp3" overlayText="hi" accent="#000" onComplete={() => {}} />)
  fireEvent.play(container.querySelector('video')!)
  return { play, audio: container.querySelector('audio')! }
}

describe('IntroVideoSequence audio follows the sound-effects slider', () => {
  it('slider 0 → the narration audio does not play', () => {
    setSfxLevel(0)
    const { play } = renderIntro()
    expect(play).not.toHaveBeenCalled()
  })
  it('default 80 → plays at full volume (same as before)', () => {
    setSfxLevel(80)
    const { play, audio } = renderIntro()
    expect(play).toHaveBeenCalledTimes(1)
    expect(audio.volume).toBe(1)
  })
  it('40 → plays at half volume', () => {
    setSfxLevel(40)
    const { audio } = renderIntro()
    expect(audio.volume).toBe(0.5)
  })
})
