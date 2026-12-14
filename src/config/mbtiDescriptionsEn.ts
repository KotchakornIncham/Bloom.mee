/*============================================================================*\
  mbtiDescriptionsEn.ts — [launch-run-2 งาน D] คำแปลอังกฤษของ mbtiDescriptions.ts (ฉายา + สรุปนิสัย)
  ใช้ผ่าน getMbtiDescription(type, 'en') — แก้เนื้อหาไทยเมื่อไรให้แก้ที่นี่ด้วย
\*============================================================================*/
import type { MbtiType } from '../types'

export const MBTI_DESCRIPTIONS_EN: Record<MbtiType, { nickname: string; summary: string }> = {
  INTJ: {
    nickname: 'Strategic planner',
    summary: 'Strong at seeing the big picture and planning long-term in a structured way. Highly independent in thinking, often sets challenging goals and pursues them without needing a push. Socially prefers a few deep friendships over small talk and values competence over surface-level relationships. Decides mainly with logic and data, weighing long-term outcomes over passing emotions.',
  },
  INTP: {
    nickname: 'Theoretical thinker',
    summary: 'Driven by curiosity and able to analyse abstract ideas deeply. Loves asking questions and exploring new possibilities rather than following set frames. Tends to think a lot before speaking or acting. Fairly reserved socially, spending most energy in an inner world of ideas, but opens up fully on topics they truly care about. Decides by reason and logical consistency more than by emotional impact.',
  },
  ENTJ: {
    nickname: 'Decisive leader',
    summary: 'Strong at planning and driving a team efficiently toward its goals. Self-confident and willing to decide under pressure. Likes to give everything a clear structure and dislikes delays. A natural leader in groups, direct and outspoken. Decides with efficiency and long-term results in mind, using logic as the main compass rather than personal feelings.',
  },
  ENTP: {
    nickname: 'Debater of ideas',
    summary: 'Creative and quick-witted, spotting possibilities others overlook. Loves challenging assumptions and always asks "what if...". Gets more excited by new ideas than by finishing every detail. Talkative and fun in debates, and adapts easily to people. Usually decides after logically exploring many options.',
  },
  INFJ: {
    nickname: 'Insightful counsellor',
    summary: 'Understands other people\'s feelings deeply and clearly sees the meaning and value behind things. Idealistic and committed to what they believe in. Pays close attention to the people around them and keeps their own feelings private until they truly trust someone. Prefers a few deep friendships and meaningful conversations over small talk. Weighs personal values and the impact on people alongside reason.',
  },
  INFP: {
    nickname: 'Idealistic mediator',
    summary: 'Creative and true to their own values. Empathises easily and wants to make the world better in their own way. Has a rich inner world, loves imagining and expresses feelings through creative work. Quiet and reserved with strangers, but warm and sincere with close friends. Uses inner values and feelings as the main compass rather than fixed rules.',
  },
  ENFJ: {
    nickname: 'Inspiring mentor',
    summary: 'Good at understanding people and bringing out the best in them. Persuasive and inspiring. Cares about everyone\'s feelings in a group and naturally becomes the caretaker or coordinator. Outgoing, warm and quick to build relationships. Decides mostly by the impact on people\'s feelings and relationships.',
  },
  ENFP: {
    nickname: 'Enthusiastic campaigner',
    summary: 'Positive energy and enthusiasm that spreads easily to others. Sees possibilities and connects ideas creatively. Loves starting new things and gets excited by open opportunities, but can get distracted by many things at once. Outgoing, warm and very easy to get along with. Decisions blend personal values with excitement about new possibilities.',
  },
  ISTJ: {
    nickname: 'Reliable doer',
    summary: 'Highly responsible and thorough, finishing what they promise. Values order, accuracy and proven experience. Likes certainty and planning ahead, and avoids unnecessary risk. Reserved and a little formal at first, but very dependable once you know them. Decides based on facts, past experience and practical logic.',
  },
  ISFJ: {
    nickname: 'Warm protector',
    summary: 'Attentive to detail and quietly, consistently devoted to caring for others. Very responsible and patient. Likes keeping things calm and orderly and remembers the little preferences of people close to them. Quiet and modest, dislikes being the centre of attention, but always a friend you can count on. Weighs other people\'s feelings and personal values alongside the facts.',
  },
  ESTJ: {
    nickname: 'Organiser',
    summary: 'Good at organising and driving work forward efficiently according to plan. Direct and highly responsible. Likes clear rules and dislikes ambiguity or delays. Outgoing, plain-spoken and often the natural leader or manager of a group. Decides by reason, facts and proven experience.',
  },
  ESFJ: {
    nickname: 'Caring host',
    summary: 'Cares for the people around them and creates a warm atmosphere where everyone feels accepted. Responsible and cooperative. Values tradition, harmony and order in relationships. Very outgoing and warm, loves helping and looking after others. Gives great weight to people\'s feelings and the group\'s shared values.',
  },
  ISTP: {
    nickname: 'Hands-on craftsperson',
    summary: 'Solves problems on the spot calmly and logically. Prefers doing to theorising and quickly understands how things work. Flexible and adapts well to change, and likes personal space to work on what interests them. Reserved socially but relaxed once talking. Decides by practical reality and logic that actually works rather than unproven theories.',
  },
  ISFP: {
    nickname: 'Free-spirited artist',
    summary: 'Gentle, with an artist\'s eye for beauty in small details. True to their own feelings and values individuality. Lives in the present more than planning far ahead and needs freedom to express themselves. Quiet and modest in big groups, but warm and sincere with people they trust. Decides by personal values and genuine feelings.',
  },
  ESTP: {
    nickname: 'Restless doer',
    summary: 'Bold and quick-witted in handling situations as they happen. Loves challenges and acts right away rather than overthinking. High energy, enjoys excitement and change, and dislikes unnecessary rules. Outgoing, fun and gets along with every crowd. Focuses on concrete, immediate results more than long-term plans.',
  },
  ESFP: {
    nickname: 'Lively performer',
    summary: 'Bright and cheerful, always making things more fun. Kind and attentive to others\' feelings. Lives in the moment and prefers fresh, first-hand experiences over theory. Very outgoing and friendly, often the centre of fun in a group. Gives great weight to their own feelings and those of people around them.',
  },
}
