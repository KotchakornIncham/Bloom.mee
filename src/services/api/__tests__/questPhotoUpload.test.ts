// @vitest-environment jsdom
/*============================================================================*\
  questPhotoUpload.test.ts — เควสถ่ายรูป (โหมด live): อัปโหลดรูปก่อน แล้วส่ง payload.photoPaths
  ไปกับ POST /quest-logs/complete · อัปโหลดล้มเหลว/รูปไม่ครบ = ไม่เรียก complete เลย
\*============================================================================*/
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Call = { method: string; url: string; body: unknown }
let calls: Call[] = []
let putStatus = 200
let signCount = 0
/** [launch-run-3 C] คำตอบ GET /api/quests (null = ตอบ {} แบบเดิม → ใช้ตารางหน้าเว็บ) */
let questsRows: unknown[] | null = null

const USER = { id: 'u1', username: 'mint', level: 2, exp: 150, coins: 30, streak: 1, knowledgeStack: 0, emotionStack: 0, healthStack: 0 }
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQ'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  calls = []
  putStatus = 200
  signCount = 0
  questsRows = null
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    if (url.startsWith('data:')) return new Response(new Blob(['x'], { type: 'image/jpeg' }))
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    calls.push({ method, url, body })
    if (url.startsWith('https://storage.test/')) return new Response(null, { status: putStatus })
    if (url === '/api/quests/photo-upload-url') {
      signCount += 1
      return Response.json({ signedUrl: `https://storage.test/up/${signCount}`, path: `quests/u1/${signCount}.jpg` })
    }
    if (url === '/api/quest-logs/complete') {
      return Response.json({ log: { id: 'l1', status: 'COMPLETED', quest: { code: 'phys-hydration-drop' } }, user: USER })
    }
    if (url === '/api/users/me') return Response.json(USER)
    if (url === '/api/quests' && questsRows) return Response.json(questsRows)
    return Response.json({})
  }))
  window.localStorage.setItem('bloom:auth-token', 'tkn')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('[launch-run-3 C] จำนวนรูปตาม backend (feature detect)', () => {
  it('backend ตั้ง requiresPhotos = 0 ให้เควสแคลอรี่ → ไม่ขอ URL/ไม่ PUT รูปเลย และส่ง photoPaths: []', async () => {
    questsRows = [{ code: 'phys-balanced-nutrients', controlType: 'PHOTO', config: { requiresPhotos: 0 } }]
    const quest = await import('../quest.api')
    await quest.completeQuest({ questCode: 'phys-balanced-nutrients', payload: { meals: 3, photos: [] } })
    expect(calls.some((c) => c.url === '/api/quests/photo-upload-url' || c.method === 'PUT')).toBe(false)
    const complete = calls.find((c) => c.url === '/api/quest-logs/complete')
    expect(complete?.body).toEqual({ questCode: 'phys-balanced-nutrients', payload: { meals: 3, photoPaths: [] } })
  })

  it('backend ยังบังคับ 1 รูป → อัปโหลด 1 รูปตามเดิม', async () => {
    questsRows = [{ code: 'phys-balanced-nutrients', controlType: 'PHOTO', config: { requiresPhotos: 1 } }]
    const quest = await import('../quest.api')
    await quest.completeQuest({ questCode: 'phys-balanced-nutrients', payload: { meals: 3, photos: [PHOTO] } })
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1)
  })
})

describe('[launch-run-7 L3] ตารางหน้าเว็บ: เควสแคลอรี่ requiresPhotos = 0', () => {
  it('requiredPhotoCount = 0 สำหรับเควสแคลอรี่ · เควสรูปอื่นยังเท่าเดิม', async () => {
    const quest = await import('../quest.api')
    expect(quest.requiredPhotoCount('phys-balanced-nutrients')).toBe(0)
    expect(quest.requiredPhotoCount('phys-sunlit-root')).toBe(1)
    expect(quest.requiredPhotoCount('phys-hydration-drop')).toBe(2)
    expect(quest.requiredPhotoCount('phys-green-vision')).toBe(0)
  })
  it('โหลดกติกา backend ไม่ได้ (GET /quests ไม่มีแถว) → ไม่อัปโหลด แต่ยังส่ง photoPaths: [] ให้ผ่านการตรวจ', async () => {
    const quest = await import('../quest.api')
    await quest.completeQuest({ questCode: 'phys-balanced-nutrients', payload: { meals: 3, calorieTarget: 1800, photos: [] } })
    expect(calls.filter((c) => c.method === 'PUT' || c.url === '/api/quests/photo-upload-url')).toEqual([])
    expect(calls.find((c) => c.url === '/api/quest-logs/complete')?.body)
      .toEqual({ questCode: 'phys-balanced-nutrients', payload: { meals: 3, calorieTarget: 1800, photoPaths: [] } })
  })
})

describe('เควสถ่ายรูป (live)', () => {
  it('อัปโหลดรูปตามจำนวน requiresPhotos แล้วส่ง photoPaths (ไม่ส่ง data URL)', async () => {
    const quest = await import('../quest.api')
    await quest.completeQuest({ questCode: 'phys-hydration-drop', payload: { status: 'COMPLETED', steps: 1, photos: [PHOTO, PHOTO] } })
    expect(calls.filter((c) => c.url === '/api/quests/photo-upload-url').map((c) => c.body)).toEqual([{ fileExt: 'jpg' }, { fileExt: 'jpg' }])
    expect(calls.filter((c) => c.method === 'PUT').map((c) => c.url)).toEqual(['https://storage.test/up/1', 'https://storage.test/up/2'])
    const complete = calls.find((c) => c.url === '/api/quest-logs/complete')
    expect(complete?.body).toEqual({
      questCode: 'phys-hydration-drop',
      payload: { status: 'COMPLETED', steps: 1, photoPaths: ['quests/u1/1.jpg', 'quests/u1/2.jpg'] },
    })
  })

  it('อัปโหลดล้มเหลว → throw รหัส QUEST_PHOTO_UPLOAD_FAILED และไม่เรียก /quest-logs/complete', async () => {
    putStatus = 500
    const quest = await import('../quest.api')
    await expect(quest.completeQuest({ questCode: 'phys-sunlit-root', payload: { photos: [PHOTO] } }))
      .rejects.toMatchObject({ code: 'QUEST_PHOTO_UPLOAD_FAILED' })
    expect(calls.some((c) => c.url === '/api/quest-logs/complete')).toBe(false)
  })

  it('รูปไม่ครบ → throw QUEST_PHOTO_MISSING โดยไม่อัปโหลดและไม่ complete', async () => {
    const quest = await import('../quest.api')
    await expect(quest.completeQuest({ questCode: 'phys-hydration-drop', payload: { photos: [PHOTO] } }))
      .rejects.toMatchObject({ code: 'QUEST_PHOTO_MISSING' })
    // [launch-run-3 C] อ่านกติกาจำนวนรูปจาก GET /api/quests ได้ (อ่านอย่างเดียว) แต่ต้องไม่อัปโหลด/ไม่ complete
    expect(calls.filter((c) => !(c.method === 'GET' && c.url === '/api/quests'))).toEqual([])
  })

  it('เควสที่ไม่ใช่รูปส่ง payload เดิม (ไม่มี photoPaths)', async () => {
    const quest = await import('../quest.api')
    await quest.completeQuest({ questCode: 'phys-green-vision', payload: { seconds: 20 } })
    expect(calls.find((c) => c.url === '/api/quest-logs/complete')?.body).toEqual({ questCode: 'phys-green-vision', payload: { seconds: 20 } })
  })
})
