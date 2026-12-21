/*============================================================================*\
  foodSearchAliases.en.ts — [launch-run-7 L4 / D6-01=B] ตัวสะกดอังกฤษแบบอื่นของเมนูไทย ใช้ "ค้นหา" เท่านั้น
  ────────────────────────────────────────────────────────────────────────────
  ชื่อที่แสดงบนจอไม่เปลี่ยน (foodNames.en.ts) · คำค้นและชื่ออังกฤษถูกแปลงเป็นรูปเดียวกันก่อนเทียบ:
    ตัวพิมพ์เล็ก → ตัดช่องว่าง/ขีด/วงเล็บ/เครื่องหมาย → แทนตัวสะกดแบบอื่น (variants) ด้วยตัวสะกดที่ใช้ในชื่อ (canonical)
  ตัวอย่าง "Kaprao-Kai" → "kapraokai" → "krapaogai" ตรงกับ "Kra pao gai (basil chicken, rice)"
  canonical = ตัวสะกดที่มีอยู่จริงในชื่ออังกฤษ (ตัดช่องว่างแล้ว) · sample = เมนูที่ต้องค้นเจอ (ใช้ในเทส)
  เพิ่มกลุ่มใหม่: ใส่ canonical ที่มีในชื่อจริง + ตัวสะกดอื่น (ตัวเล็ก ไม่มีช่องว่าง) + sample ชื่อไทยในแคตตาล็อก
\*============================================================================*/

export interface FoodAliasGroup {
  canonical: string
  variants: string[]
  /** ชื่อไทยในแคตตาล็อกที่ทุก variant ต้องค้นเจอ */
  sample: string
}

export const FOOD_SEARCH_ALIASES_EN: FoodAliasGroup[] = [
  // ── อาหารจานเดียว / เส้น ──
  { canonical: 'krapao', variants: ['kaprao', 'gaprao', 'krapow', 'kapow', 'grapao', 'kraprao', 'gapow', 'kaphrao', 'kraphao'], sample: 'ข้าวกะเพราไก่' },
  { canonical: 'krapao', variants: ['padkrapao', 'padkaprao', 'padgaprao', 'padkrapow', 'phatkaphrao', 'phadkrapao'], sample: 'ข้าวกะเพราหมูสับ' },
  { canonical: 'padthai', variants: ['phadthai', 'phatthai', 'patthai', 'padthay'], sample: 'ผัดไทยกุ้งสด' },
  { canonical: 'padseeew', variants: ['padsiew', 'padsiiew', 'phadsiew', 'padseeiew', 'padsiu', 'phatsiio'], sample: 'ผัดซีอิ๊วหมู' },
  { canonical: 'padkeemao', variants: ['phadkeemao', 'padkimao', 'padkeemow', 'padkhimao', 'phatkhimao'], sample: 'ผัดขี้เมาเส้นใหญ่' },
  { canonical: 'khaomangai', variants: ['khaomungai', 'khaomankai', 'kaomangai', 'khaomungkai', 'khowmangai'], sample: 'ข้าวมันไก่' },
  { canonical: 'khaosoi', variants: ['kaosoi', 'khaosoy', 'khaosoui', 'khowsoi'], sample: 'ข้าวซอยไก่' },
  { canonical: 'khamoo', variants: ['kamoo', 'kamu', 'khamu'], sample: 'ข้าวขาหมู' },
  { canonical: 'moodaeng', variants: ['moodang', 'moodeng', 'mudaeng', 'mudang'], sample: 'ข้าวหมูแดง' },
  { canonical: 'khaomok', variants: ['khaomog', 'khaomuk', 'khowmok'], sample: 'ข้าวหมกไก่' },
  { canonical: 'kluk', variants: ['khluk', 'klook', 'khlook'], sample: 'ข้าวคลุกกะปิ' },
  { canonical: 'kapi', variants: ['gapi', 'kabpi', 'kapee'], sample: 'น้ำพริกกะปิ' },
  { canonical: 'khao', variants: ['kao', 'khow', 'kaow'], sample: 'ข้าวมันไก่' },
  { canonical: 'khaotom', variants: ['khaotohm', 'khowtom', 'khaotum'], sample: 'ข้าวต้มกุ๊ย (ข้าวต้มเปล่า)' },
  { canonical: 'congee', variants: ['jok', 'joke', 'johk', 'jook'], sample: 'โจ๊กหมู' },
  { canonical: 'noodle', variants: ['kuayteow', 'kuaytiew', 'guayteow', 'guaytiew', 'kwayteow', 'kuaitiao', 'kuayteaw', 'guaytiao'], sample: 'ก๋วยเตี๋ยวต้มยำ' },
  { canonical: 'boatnoodles', variants: ['kuayteowruea', 'guaytiewrua', 'kuaitiaoruea', 'kuayteowrua', 'guayteowruea'], sample: 'ก๋วยเตี๋ยวเรือ' },
  { canonical: 'kuayjab', variants: ['kuayjap', 'guayjub', 'guayjab', 'kuaijap', 'kwayjap'], sample: 'ก๋วยจั๊บ' },
  { canonical: 'khanomjeen', variants: ['kanomjeen', 'khanomchin', 'kanomchin', 'khanomjin', 'kanomjin'], sample: 'ขนมจีนน้ำยา' },
  { canonical: 'woonsen', variants: ['wunsen', 'vunsen', 'woonsan'], sample: 'ยำวุ้นเส้น' },
  { canonical: 'suki', variants: ['sukee', 'sukii'], sample: 'สุกี้น้ำ' },
  // ชื่อแสดง "Kao lao" — kao→khao (กลุ่ม khao) จึงใช้รูป khaolao เป็นตัวหลัก
  { canonical: 'khaolao', variants: ['gaolao', 'kaolaow', 'gowlow'], sample: 'เกาเหลา' },
  // ── ต้ม / แกง ──
  { canonical: 'tomyum', variants: ['tomyam', 'tomyom', 'dtomyum', 'dtomyam', 'tomyumm'], sample: 'ต้มยำกุ้งน้ำใส' },
  { canonical: 'tomkha', variants: ['tomka', 'dtomkha', 'tomkhaa'], sample: 'ต้มข่าไก่' },
  { canonical: 'tomsaep', variants: ['tomsap', 'tomzap', 'tomzaap', 'tomsaeb', 'tomsab'], sample: 'ต้มแซ่บกระดูกอ่อน' },
  { canonical: 'klong', variants: ['khlong', 'klhong'], sample: 'ต้มโคล้ง' },
  { canonical: 'kaeng', variants: ['gaeng', 'khaeng', 'kaang'], sample: 'แกงส้ม' },
  { canonical: 'liang', variants: ['lieng', 'leang', 'leeang'], sample: 'แกงเลียง' },
  { canonical: 'greencurry', variants: ['kaengkhiaowan', 'gaengkeawwan', 'kaengkeawwan', 'gaengkiewwan', 'khiaowan', 'keawwan', 'kiewwan', 'kheowan'], sample: 'แกงเขียวหวานไก่' },
  { canonical: 'massaman', variants: ['matsaman', 'musaman', 'mussaman', 'masaman', 'massamun'], sample: 'แกงมัสมั่นไก่' },
  { canonical: 'panang', variants: ['phanaeng', 'penang', 'panaeng', 'phanang', 'phanaen'], sample: 'พะแนงหมู' },
  { canonical: 'goong', variants: ['kung', 'gung', 'koong'], sample: 'ต้มยำกุ้งน้ำใส' },
  { canonical: 'talay', variants: ['talae', 'thalay', 'thale', 'talee'], sample: 'ยำทะเล' },
  // ── อีสาน / ยำ / น้ำพริก ──
  { canonical: 'somtam', variants: ['somtum', 'somtham', 'sumtum', 'somtom', 'somtumm'], sample: 'ส้มตำไทย' },
  { canonical: 'tamtad', variants: ['tamthad', 'tamtaad', 'tumtad', 'tamthaad'], sample: 'ตำถาด (ต่อคน)' },
  { canonical: 'larb', variants: ['laab', 'laap', 'larp', 'lahb', 'lahp'], sample: 'ลาบหมู' },
  { canonical: 'namtok', variants: ['namtoke', 'namtohk', 'nahmtok'], sample: 'น้ำตกหมู' },
  { canonical: 'gaiyang', variants: ['gaiyaang', 'kaiyaang', 'kaiyang'], sample: 'ไก่ย่าง' },
  { canonical: 'mooping', variants: ['muping', 'muuping'], sample: 'หมูปิ้ง' },
  { canonical: 'kratha', variants: ['kata', 'krata', 'gata', 'gatha', 'kratta'], sample: 'หมูกระทะ (ต่อคน)' },
  { canonical: 'yum', variants: ['yam'], sample: 'ยำหมูยอ' },
  { canonical: 'namprik', variants: ['namphrik', 'nampik', 'nahmprik', 'namprick', 'nampreek'], sample: 'น้ำพริกตาแดง' },
  { canonical: 'num', variants: ['noom', 'noum'], sample: 'น้ำพริกหนุ่ม' },
  { canonical: 'pao', variants: ['phao', 'pow'], sample: 'น้ำพริกเผา' },
  { canonical: 'isansoursausage', variants: ['saikrokisan', 'saigrokisan', 'saikrok', 'saikrog', 'saigrok'], sample: 'ไส้กรอกอีสาน' },
  { canonical: 'beef', variants: ['nuea', 'neua', 'nua'], sample: 'สเต็กเนื้อ' },
  // ── เนื้อสัตว์ / ไข่ ──
  { canonical: 'moo', variants: ['mu', 'muu', 'mou'], sample: 'ลาบหมู' },
  { canonical: 'gai', variants: ['kai', 'gaai'], sample: 'ลาบไก่' },
  { canonical: 'ped', variants: ['phed'], sample: 'ลาบเป็ด' },
  { canonical: 'pla', variants: ['plaa'], sample: 'ปลาทูทอด' },
  { canonical: 'thaiomelette', variants: ['kaijeow', 'khaijiao', 'kaijiew', 'khaijeow', 'kaijiao', 'khaijiew'], sample: 'ไข่เจียว' },
  { canonical: 'khaidao', variants: ['kaidao', 'khaidaow', 'kaidaow'], sample: 'ยำไข่ดาว' },
  // ชื่อแสดง "Tod mun" — mu→moo (กลุ่ม moo) จึงใช้รูป todmoon เป็นตัวหลัก
  { canonical: 'todmoon', variants: ['thodman', 'tormun', 'todman', 'tordmun', 'thodmun', 'thotman'], sample: 'ทอดมันปลา' },
  { canonical: 'hoytod', variants: ['hoitod', 'hoytord', 'hoithod', 'hoythod', 'hoythot'], sample: 'หอยทอด' },
  // ── ของหวาน / ขนม ──
  { canonical: 'khanom', variants: ['kanom', 'khnom', 'kanohm', 'khanohm'], sample: 'ขนมชั้น' },
  { canonical: 'krok', variants: ['khrok', 'krohk'], sample: 'ขนมครก' },
  { canonical: 'bueang', variants: ['bueng', 'buang', 'beuang'], sample: 'ขนมเบื้อง' },
  { canonical: 'thong', variants: ['tong'], sample: 'ทองหยิบ/ทองหยอด' },
  { canonical: 'yot', variants: ['yod', 'yord'], sample: 'ทองหยิบ/ทองหยอด' },
  { canonical: 'bualoy', variants: ['bualoi', 'buaroy', 'buaroi'], sample: 'บัวลอย' },
  { canonical: 'namkaengsai', variants: ['namkangsai', 'namkhangsai'], sample: 'น้ำแข็งใส' },
  { canonical: 'stickyrice', variants: ['khaoniaow', 'khaoniao', 'khaoneaw', 'khaoniew', 'khaoneow', 'kaoniao', 'kaoneaw'], sample: 'ข้าวเหนียว' },
  { canonical: 'mangostickyrice', variants: ['khaoniaomamuang', 'khaoneawmamuang', 'kaoniaomamuang', 'khaoniaowmamuang', 'kaoneawmamuang'], sample: 'ข้าวเหนียวมะม่วง' },
  { canonical: 'pathongko', variants: ['patongko', 'patongkoh', 'pathongkoh', 'patongo', 'pathongkoe'], sample: 'ปาท่องโก๋' },
  { canonical: 'roti', variants: ['rotee', 'rottee', 'rotie'], sample: 'โรตีนมข้น' },
  { canonical: 'namtaohu', variants: ['namtaohoo', 'namtauhu', 'namtaohuu'], sample: 'น้ำเต้าหู้' },
  // ── เครื่องดื่ม ──
  { canonical: 'thaitea', variants: ['chayen', 'chaiyen', 'chathai', 'chaayen'], sample: 'ชาเย็น (ชาไทย)' },
  { canonical: 'thaiicedcoffee', variants: ['oliang', 'oleang', 'olieng', 'kafaeyen', 'gafaeyen'], sample: 'กาแฟเย็น' },
  { canonical: 'icedlimetea', variants: ['chamanao', 'chamanow', 'chamanaw'], sample: 'ชามะนาว' },
]
