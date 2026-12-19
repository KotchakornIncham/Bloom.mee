/*============================================================================*\
  questTextEn.ts — [launch-run-2 งาน D-2] คำอธิบายเควสภาษาอังกฤษ แยกตามรหัสเควส
  ────────────────────────────────────────────────────────────────────────────
  ต้นฉบับไทยอยู่ที่ config/questCatalog.ts (desc / howTo / theory) — ไม่แก้ต้นฉบับ แปลที่นี่ตาม code
  ชื่องานวิจัย/ผู้แต่งในบรรทัด Reference (theory) คงเป็นภาษาอังกฤษตามเดิม แปลเฉพาะส่วนที่เป็นภาษาไทย
  เควสที่ไม่มีในนี้ → แสดงข้อความไทยเดิม (เทสต์ phrases.test.ts ตรวจว่าทุกเควสในแคตตาล็อกมีคำแปล)
\*============================================================================*/

export type QuestTextField = 'desc' | 'howTo' | 'theory'

export const QUEST_TEXT_EN: Record<string, Partial<Record<QuestTextField, string>>> = {
  'know-active-focus': {
    desc: 'Set a challenging, specific learning goal before you start',
    howTo: 'Before you start working or studying, set a specific goal for what you will get better at today. It must be a challenge, not just doing what you are already good at for fun.',
  },
  'know-deep-root': {
    desc: '90 min focus + 15 min break = 1 round (up to 3 rounds a day). Finishing the first round unlocks Brain dump; 3 rounds earn a special reward.',
    howTo: 'Read or work in Deep Work mode for 90 minutes without distractions, then give your brain a real 15-minute break (close your eyes, take a walk, no phone). That is 1 round. After the first round "Brain dump" is unlocked right away, and you can come back to focus mode until you finish 3 rounds for the day (3 rounds without skipping earns a special reward: an exchange card or bonus coins) · In normal mode you can skip after 45 minutes of focus, but you get half the reward.',
  },
  'know-brain-dump': {
    desc: 'Record yourself explaining what you learned in your own words, without notes',
    howTo: 'After studying, rest from the screen for 5 minutes, then tap the microphone and explain everything you remember out loud without looking at the material. Your speech is turned into text so you can check which points you forgot.',
  },
  'know-cross-pollination': {
    desc: 'Switch study topics when you study for more than 2 hours in a row',
    howTo: 'If you have 2 hours or more to study, switch subjects, e.g. study a language in the first hour, then switch to maths problems in the second hour.',
  },
  'know-daily-checkin': {
    desc: 'Answer 5 short questions about your learning and use the score to water your tree',
    howTo: 'Rate 5 areas: goal clarity, focus, effort to recall, brain rest and satisfaction with your growth. Answer all 5 and the watering can pours onto the trunk with a sparkle effect.',
  },
  'know-content-review': {
    desc: 'Unlocks after "Brain dump". Set a date and time to come back and review; you get a reminder when it is time.',
    howTo: 'Pick a future date (1–30 days ahead) to come back and review today\'s goal/intention. The closer the spacing is to when your brain is about to forget, the more accurately and longer you remember.',
  },
  'know-strategic-delay': {
    desc: 'Plan monthly reviews for something you want to remember long-term. 3 review rounds are scheduled for you.',
    howTo: 'Pick something you want to remember long-term and for how long (3/6/12 months). Reviews are spaced about 8% of the total period apart. To remember something for a year, the gap between reviews should be just 5–10% of the total time.',
  },
  'know-mirror-of-truth': {
    desc: 'Look back at the quests you did today and say honestly how you felt after each one',
    howTo: 'After studying or finishing quests, pick how you really felt about each one (good / okay / not great). There are no right or wrong answers; it shows which ways of learning suit you.',
    theory: 'Metacognition: reflecting after learning',
  },
  'know-guardian-of-rest': {
    desc: 'Rest for 15 minutes after each focus round, then claim the reward once a day. Training harder than 4–5 h a day starts to scorch your tree.',
    howTo: 'Stop training once you reach the 4–5 hour daily limit of hard practice. If you push on, your tree wilts (burnout). Works automatically from your accumulated time.',
    theory: 'Deliberate Practice: practice limit of 4–5 h/day',
  },
  'know-ten-year-forest': {
    desc: 'Day-by-day streak calendar. Open the app 21 days in a row, then claim the reward once a day.',
    howTo: 'Keep your practice streak going (login streak). It does not need to be a lot, but it must not break.',
  },
  'phys-sunlit-root': {
    desc: 'Go out into soft sunlight and take a photo to confirm you really did',
    howTo: 'Go out into soft sunlight or stand near a sunny window in the morning before you start studying or working, then take a photo to confirm you really went out into the sun.',
    theory: 'Circadian Rhythm: morning light boosts serotonin and resets your body clock',
  },
  'phys-green-vision': {
    desc: 'Look away from the screen at something 20 feet away for at least 20 seconds',
    howTo: 'After looking at a screen for a long time, look at something 20 feet away for at least 20 seconds (the 20-20-20 rule).',
  },
  'phys-hydration-drop': {
    desc: 'Photograph a full glass of water, then again once it is empty, to confirm you really drank it',
    howTo: 'Take 1 photo of a full glass of water, drink it all, then take 1 photo of the empty glass to confirm. Can be repeated up to 10 times a day with the same reward each time.',
    theory: 'Hydration & Cognitive Performance: losing 1–2% of body water clearly lowers focus and memory',
  },
  'phys-vitality-steps': {
    desc: 'Daily trip: pick 1 map and walk to today\'s BMI-based step goal to bring your character to the finish',
    howTo: 'Pick 1 of 8 maps for today and collect steps (sync from Google Fit/Apple Health/the sensor or enter them yourself). Your character walks the route as you step. When you reach the goal, open the treasure chest at the finish (1 a day) and claim today\'s reward. The day resets at midnight; if you forget to claim, the reward is settled the next time you open the app. Reaching your goal on 21+ days gives a chance of special/rare exchange items.',
    theory: 'Physical Activity Guidelines: walking 8,000+ steps a day significantly lowers the risk of heart disease and type 2 diabetes',
  },
  'phys-balanced-nutrients': {
    desc: 'Photograph your meals and let the app look after a calorie goal based on your body',
    howTo: 'Photograph every meal before you eat (3 meals a day counts as complete). Today\'s calorie goal is calculated from your BMI and photos get a basic check. If you reach the day\'s calorie goal by 18:00, the reward is given automatically.',
    theory: 'Mifflin-St Jeor Equation (TDEE), adjusted for low/normal/high BMI with different energy surplus/balance/deficit',
  },
  'phys-soil-restoration': {
    desc: 'Play a nature view with soothing sleep sounds for at least 30 minutes',
    howTo: 'It is bedtime. Pick a view you like, a sleep sound and a duration (at least 30 minutes), then put the screen down, close your eyes and listen. When time is up the quest completes and the screen turns off by itself.',
  },
  'ment-oracle-activation': {
    desc: 'Draw a card for an encouraging quote, then do a short 2-minute activity',
    howTo: 'Draw a card to get an encouraging quote, then do the short activity on the card for a full 2 minutes.',
  },
  'ment-cognitive-incinerator': {
    desc: 'Type a negative thought onto a stone, then swipe it into the fire',
    howTo: 'Type the negative thought that is bothering you onto the stone on screen, then swipe the stone into the fire to let the thought go.',
  },
  'ment-mindful-anchor': {
    desc: 'Breathe with the magic circle at a 4-7-8 rhythm for 2 minutes',
    howTo: 'When you need calm, the screen switches to a circle that grows and shrinks (or leaves in the wind). Breathe with the 4-7-8 rhythm: in for 4 s, hold for 7 s, out for 8 s, for 2 minutes.',
  },
  'ment-reframer-journal': {
    desc: 'Write out your feelings and get a note that helps you see things from a more balanced view',
    howTo: 'Write your story in your own way, bright days and gloomy days, joy and sorrow. Every story you choose to share has power. Slowly put your feelings into words and let the page hold them. If a thought feels heavy, a gentle note will invite you to look at it from a new angle to lighten your heart.',
  },
  'ment-gratitude-shield': {
    desc: 'Write thanks for 1 good thing before bed for 14 days in a row to unlock a tree aura',
    howTo: 'Who would you like to thank today? It could be something good you did, or someone who was kind to you. Say what it meant to your heart and put it into heartfelt words of thanks. Keep it up for 14 days to unlock a glowing aura around your tree.',
    theory: 'Positive Psychology (Seligman): builds positive bias and resilience',
  },
}

/** ข้อความเควสตามภาษา — theory ที่เป็นอังกฤษล้วนอยู่แล้ว (ชื่องานวิจัย) ไม่ต้องมีคำแปล จะแสดงตามเดิม */
export function localizeQuestText(code: string, field: QuestTextField, thai: string | null | undefined, language: 'th' | 'en'): string {
  if (!thai) return ''
  if (language !== 'en') return thai
  return QUEST_TEXT_EN[code]?.[field] ?? thai
}
