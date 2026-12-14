/*============================================================================*\
  soundAvailability.ts — [launch 3.4] จำไฟล์เสียงที่โหลดไม่ได้ (404/ไม่รองรับ) แล้วเงียบไปเลย
  ────────────────────────────────────────────────────────────────────────────
  เดิม: ทุกครั้งที่เล่นเสียงที่ไม่มีไฟล์ เบราว์เซอร์ยิงขอไฟล์ใหม่ → 404 ซ้ำใน console/network ทุกครั้ง
  ตอนนี้: ครั้งแรกที่ <audio> แจ้ง error หรือ play() ล้มด้วย NotSupportedError จำชื่อไฟล์ไว้
  ครั้งต่อไปข้ามทันที (ไม่สร้าง <audio> ใหม่ ไม่โยน error ไม่ log)
  NotAllowedError (เบราว์เซอร์บล็อก autoplay ก่อนผู้ใช้แตะจอ) ไม่นับว่าไฟล์หาย
\*============================================================================*/

const missing = new Set<string>()

export function isSoundMissing(fileName: string): boolean {
  return missing.has(fileName)
}

export function markSoundMissing(fileName: string): void {
  missing.add(fileName)
}

/** play() ล้มเพราะไฟล์ใช้ไม่ได้ (ไม่ใช่เพราะ autoplay ถูกบล็อก) */
export function isMissingSourceError(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === 'NotSupportedError'
}

/** สร้าง <audio> ที่จำไฟล์หายให้อัตโนมัติเมื่อโหลดไม่ได้ */
export function createTrackedAudio(basePath: string, fileName: string): HTMLAudioElement {
  const audio = new Audio(basePath + fileName)
  audio.addEventListener('error', () => markSoundMissing(fileName), { once: true })
  return audio
}

/** สำหรับเทสต์เท่านั้น */
export function __resetMissingSoundsForTests(): void {
  missing.clear()
}
