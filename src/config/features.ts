/*============================================================================*\
  features.ts — สวิตช์ฟีเจอร์ที่ตั้งผ่าน env ตอน build
  ────────────────────────────────────────────────────────────────────────────
  VITE_ENABLE_PASSWORD_RESET=true → แสดงลิงก์ "ลืมรหัสผ่าน?" (หน้า Login) และ "กู้รหัสผ่าน" (หน้า Register)
    ค่าเริ่มต้น "ปิด" — เปิดเมื่อ backend ตั้ง mailer แล้ว (RESEND_API_KEY + MAIL_FROM + FRONTEND_URL)
    ไม่งั้นผู้ใช้ขอรีเซ็ตแล้วจะไม่ได้อีเมลเลย หน้า /forgot-password และ /reset-password ยังเข้าได้ตรงๆ
  VITE_ENABLE_AI_FOOD_VISION=true → เปิดการวิเคราะห์รูปอาหารด้วย AI ในเควส "แคลอรี่ตาม BMI" (D-04)
    ค่าเริ่มต้น "ปิด" — ฟีเจอร์นี้เรียก OpenAI ตรงจากเบราว์เซอร์ด้วยคีย์ที่ฝังใน bundle (ห้ามใช้ production)
    ปิดอยู่ = ไม่มีทางเข้าใดเรียก AI เลย ผู้ใช้เลือกเมนูเองผ่าน FoodMenuPicker และคีย์ไม่ถูกฝังใน build
    (ดู aiSummaryService.ts — คีย์ถูกอ่านผ่านเงื่อนไขนี้ตอน build จึงถูกตัดทิ้งเมื่อปิด)
\*============================================================================*/

export function isAiFoodVisionEnabled(value: unknown = import.meta.env.VITE_ENABLE_AI_FOOD_VISION): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}

export function isPasswordResetEnabled(value: unknown = import.meta.env.VITE_ENABLE_PASSWORD_RESET): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}
