import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAppContext } from './AppContext'
import { setUiSoundsMuted } from '../utils/uiSounds'
import { playSfx, msSinceSpecialSfx, markSpecialSfx, applySfxLevel } from '../utils/audioPlayer'
import { isSfxSuppressed } from '../utils/sfxGate'
import { createTrackedAudio, isMissingSourceError, isSoundMissing, markSoundMissing } from '../utils/soundAvailability'

export type GameSoundType = 'tree-grow' | 'reward-claim' | 'owl-walk'

/**
 * [ตามที่ระบุ] ชื่อไฟล์ที่ต้องวางไว้ที่ public/assets/sounds/ ห้ามเปลี่ยนชื่อ:
 *   bgm-relaxing-forest.mp3  — เพลงพื้นหลังวน loop ตลอด
 *   tree-grow.mp3            — เล่นตอนต้นไม้โตขึ้นระดับ/ได้ growth pulse
 *   reward-claim.mp3         — เล่นตอนรับรางวัล/streak/ซื้อของ
 *   owl-walk .mp3            — เล่นตอนนกฮูก avatar เดินไป node เควสถัดไป (ชื่อไฟล์จริงมีเว้นวรรคก่อนนามสกุล)
 */
const GAME_SOUND_FILES: Record<GameSoundType, string> = {
  'tree-grow': 'tree-grow.mp3',
  'reward-claim': 'reward-claim.mp3',
  'owl-walk': 'owl-walk .mp3',
}
const BGM_PATH = '/assets/sounds/bgm-relaxing-forest.mp3'
const SOUND_BASE_PATH = '/assets/sounds/'

interface AudioContextValue {
  isMuted: boolean
  toggleMute: () => void
  /** [Method 2: ไฟล์เสียงจริง] เล่นเสียงประกอบเหตุการณ์ในเกม — ดูชื่อไฟล์ที่ต้องเตรียมด้านบน */
  playGameSound: (type: GameSoundType) => void
  /** หยุด BGM ของแอปชั่วคราว (เช่น เควสฟื้นฟูหน้าดินที่เปิดคลิป+เสียงกล่อมนอนของตัวเอง) — false = กลับมาเล่นต่อ */
  setBgmSuspended: (suspended: boolean) => void
}

const AudioCtx = createContext<AudioContextValue | null>(null)

/**
 * AudioProvider — [ตามที่ขอ] Global Audio Context ของทั้งแอป
 *
 * [การตัดสินใจสำคัญ] ไม่ได้สร้าง mute state แยกใหม่ต่างหาก — ผูกกับ `settings.soundEnabled`
 * ที่มีอยู่แล้วใน AppContext.tsx (ตัวเดียวกับที่ SettingsModal ใช้ปรับ) เพราะถ้าสร้าง mute
 * state คู่ขนานอีกชุด จะกลายเป็น "แหล่งความจริง" 2 ที่ขัดกันเอง (ปิดเสียงใน SettingsModal
 * แต่ AudioContext ไม่รู้ด้วย) — ทุกอย่างยังทำงานตรงตาม spec ที่ขอ (isMuted, toggleMute,
 * playGameSound) แค่ "อ่าน/เขียน" ผ่าน settings.soundEnabled แทนที่จะเก็บ state ใหม่เอง
 *
 * ต้องอยู่ "ข้างใน" <AppProvider> เท่านั้น (ใช้ useAppContext ข้างใน) — ดูการต่อสายจริงที่ App.tsx
 */
export function AudioProvider({ children }: { children: ReactNode }) {
  const { settings, updateSettings } = useAppContext()
  const isMuted = !settings.soundEnabled

  const bgmRef = useRef<HTMLAudioElement | null>(null)
  const gameSoundCache = useRef<Map<string, HTMLAudioElement>>(new Map())
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [bgmSuspended, setBgmSuspended] = useState(false)

  // ซิงค์ mute state ให้ uiSounds.ts (Method 1 — เสียงสังเคราะห์) รู้ด้วยทุกครั้งที่เปลี่ยน
  useEffect(() => {
    setUiSoundsMuted(isMuted)
  }, [isMuted])

  // [launch-run-4 H7] เสียงเอฟเฟกต์ 0 = เงียบจริงทั้งระบบทันที (รวมเสียงสังเคราะห์และเสียงวนที่เล่นค้าง)
  // ค่ามาจาก settings ที่บันทึกไว้ → ตั้งตั้งแต่ mount ก่อนผู้ใช้จะกดอะไร
  useEffect(() => {
    applySfxLevel(settings.sfxVolume)
  }, [settings.sfxVolume])

  // ปรับ volume ของ BGM ตาม settings.musicVolume ทุกครั้งที่เปลี่ยน + pause ทันทีถ้าโดน mute
  // [H7] เพลง 0 = หยุด + muted (iOS ไม่สน .volume ถ้าแค่ตั้ง volume 0 จะยังดังเต็ม)
  useEffect(() => {
    const bgm = bgmRef.current
    if (!bgm) return
    const musicSilent = !(settings.musicVolume > 0)
    bgm.volume = Math.min(1, Math.max(0, settings.musicVolume / 100))
    bgm.muted = musicSilent
    if (isMuted || bgmSuspended || musicSilent) {
      bgm.pause()
    } else if (bgm.paused && !autoplayBlocked) {
      bgm.play().catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.musicVolume, isMuted, bgmSuspended])

  // [ตามที่ขอ] พยายามเล่น BGM ทันทีตอนโหลดแอป — ถ้าเบราว์เซอร์บล็อก autoplay (นโยบาย
  // มาตรฐานของเบราว์เซอร์สมัยใหม่ที่ต้องมี user gesture ก่อน) ให้ตั้ง listener ฟัง
  // click/touch ครั้งแรกที่ไหนก็ได้ในเอกสาร แล้วค่อยเล่นตอนนั้นแทน
  useEffect(() => {
    const bgm = bgmRef.current
    // [H7] เพลงที่บันทึกไว้เป็น 0 → ไม่เริ่มเล่นตอนโหลด (เลื่อนขึ้นเมื่อไร effect ด้านบนเล่นให้เอง)
    if (!bgm || isMuted || !(settings.musicVolume > 0)) return
    bgm.play().catch(() => setAutoplayBlocked(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!autoplayBlocked || isMuted || !(settings.musicVolume > 0)) return

    const tryStartOnInteraction = () => {
      if (bgmSuspended) return
      bgmRef.current?.play().then(() => {
        setAutoplayBlocked(false)
        document.removeEventListener('click', tryStartOnInteraction)
        document.removeEventListener('touchstart', tryStartOnInteraction)
      }).catch(() => {})
    }

    document.addEventListener('click', tryStartOnInteraction)
    document.addEventListener('touchstart', tryStartOnInteraction)
    return () => {
      document.removeEventListener('click', tryStartOnInteraction)
      document.removeEventListener('touchstart', tryStartOnInteraction)
    }
  }, [autoplayBlocked, isMuted, bgmSuspended, settings.musicVolume])

  /* [แก้ตามที่ระบุ] เสียงคลิกเดียวกันทั้งระบบ — กดปุ่ม/ลิงก์/ตัวเลือกที่ไหนก็ได้ยินเสียงคลิกเดียวกัน
     ฟังที่ document จุดเดียว · รอให้ handler ของปุ่มทำงานก่อน (setTimeout 0) ถ้าปุ่มนั้นเล่นเสียงของตัวเอง
     (ชัตเตอร์/รับรางวัล/พลิกไพ่ ฯลฯ) ในจังหวะเดียวกัน → ไม่เล่นเสียงคลิกซ้อน ใช้เสียงของปุ่มนั้นอย่างเดียว */
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (isMuted) return
      const target = e.target as Element | null
      const clickable = target?.closest('button, a[href], [role="button"], [role="tab"], [role="option"], select, input[type="checkbox"], input[type="radio"], summary, label[for]')
      if (!clickable || (clickable as HTMLButtonElement).disabled) return
      const startedAt = performance.now()
      window.setTimeout(() => {
        // มีเสียงเฉพาะเล่นหลังจากกดครั้งนี้ → ข้ามเสียงคลิก
        if (msSinceSpecialSfx() < performance.now() - startedAt + 5) return
        playSfx('CLICK', { volume: settings.sfxVolume, enabled: settings.soundEnabled })
      }, 0)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [isMuted, settings.sfxVolume, settings.soundEnabled])

  const toggleMute = () => {
    updateSettings({ soundEnabled: !settings.soundEnabled })
  }

  const playGameSound = (type: GameSoundType) => {
    markSpecialSfx()
    if (isMuted || isSfxSuppressed()) return
    const fileName = GAME_SOUND_FILES[type]
    // [launch 3.4] ไฟล์ที่เคยโหลดไม่ได้ → เงียบทันที ไม่ยิงขอซ้ำ ไม่ log ซ้ำ
    if (isSoundMissing(fileName)) return
    try {
      let audio = gameSoundCache.current.get(fileName)
      if (!audio) {
        audio = createTrackedAudio(SOUND_BASE_PATH, fileName)
        gameSoundCache.current.set(fileName, audio)
      }
      audio.currentTime = 0
      audio.volume = Math.min(1, Math.max(0, settings.sfxVolume / 100))
      audio.play().catch((error: unknown) => {
        if (!isMissingSourceError(error)) return
        markSoundMissing(fileName)
        if (import.meta.env.DEV) {
          console.warn(`[AudioContext] เล่นเสียง "${fileName}" ไม่ได้ เช็คว่าวางไฟล์ไว้ที่ public/assets/sounds/${fileName} แล้วหรือยัง`)
        }
      })
    } catch {
      // no-op
    }
  }

  return (
    <AudioCtx.Provider value={{ isMuted, toggleMute, playGameSound, setBgmSuspended }}>
      {/* [ตามที่ขอ] BGM element เดียวของทั้งแอป วน loop ตลอด — ไม่ต้อง render ซ้ำที่ไหนอีก */}
      <audio ref={bgmRef} src={BGM_PATH} loop />
      {children}
    </AudioCtx.Provider>
  )
}

// [หมายเหตุ react-refresh/only-export-components] ไฟล์ Context ต้อง export hook คู่กับ
// Provider component เสมอ — แพทเทิร์นมาตรฐานของ React Context กระทบแค่ Fast Refresh ตอน dev
// eslint-disable-next-line react-refresh/only-export-components
export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioCtx)
  if (!ctx) {
    throw new Error('useAudio ต้องถูกเรียกใช้ภายใน <AudioProvider> เท่านั้น (ต้องอยู่ข้างใน <AppProvider> ด้วย)')
  }
  return ctx
}