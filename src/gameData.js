// src/gameData.js — 核心資料表、11x11視角、15%掉金、硬核物價、三階藥水(各上限5支)與強化光柱設定

export const PHY_CONFIG = {
  apiKey: 'AIzaSyAzHIgH35NDtvCRAULOE3_TX9aBa9b_qcs',
  authDomain: 'hoyuphysics.firebaseapp.com',
  projectId: 'hoyuphysics',
  storageBucket: 'hoyuphysics.firebasestorage.app',
  messagingSenderId: '409265879054',
  appId: '1:409265879054:web:ebf3bdf94c9025d6b6e45f'
};

export const CHEM_CONFIG = {
  apiKey: 'AIzaSyCQChzPcPbcOm6X0n29zkja8jH1llsRerc',
  authDomain: 'hoyuchem-77e92.firebaseapp.com',
  projectId: 'hoyuchem-77e92',
  storageBucket: 'hoyuchem-77e92.firebasestorage.app',
  messagingSenderId: '999538168119',
  appId: '1:999538168119:web:948effcf72792406ce0ab2'
};

export const DEFAULT_RTDB_URL = 'https://hoyu-rpg-hub-default-rtdb.asia-southeast1.firebasedatabase.app/';
export const ADMIN_DEFAULT = 'hoyu_sci_admin_2026';
export const START_GOLD = 30; // 新角色初始金幣下調為 30 G

// ==================== 視角與掉寶／掉金平衡設定 ====================
export const VIEWPORT_CONFIG = {
  normalView: 11, // 預設 11×11 像素迷宮視角
  wideView: 15,   // 廣角 15×15 視角
  sightRadius: 7
};

export const DROP_RATES = {
  mobGoldChance: 0.85,      // 85% 機率掉金幣袋
  goldValueMult: 0.15,      // 怪物與寶箱金幣金額縮減至原本的 15%！
  mobPotionChance: 0.10,    // 10% 機率掉落對應樓層藥水
  mobEquipChance: 0.04,     // 4% 小怪掉裝率
  specialPrefixRate: 0.05,  // 嚴格 5% 機率出現特別字頭
  chestsPerFloorMin: 1,
  chestsPerFloorMax: 2
};

// ==================== 裝備五階級數與高亮度光柱參數 ====================
export const RARITY_TIERS = {
  white: {
    key: 'white',
    rank: 1,
    mult: 1.0,
    zh: '普通',
    en: 'Common',
    tagZh: '',
    tagEn: '',
    color: '#e2e8f0',
    border: '#94a3b8',
    glow: 'rgba(226, 232, 240, 0.45)',
    beamTiles: 0.95, // 光柱高度（以迷宮格數為倍數）
    beamWidth: 14
  },
  green: {
    key: 'green',
    rank: 2,
    mult: 1.18,
    zh: '精良',
    en: 'Uncommon',
    tagZh: '【精良】',
    tagEn: '[Uncommon] ',
    color: '#4ade80',
    border: '#22c55e',
    glow: 'rgba(74, 222, 128, 0.62)',
    beamTiles: 1.40,
    beamWidth: 18
  },
  blue: {
    key: 'blue',
    rank: 3,
    mult: 1.38,
    zh: '稀有',
    en: 'Rare',
    tagZh: '【稀有】',
    tagEn: '[Rare] ',
    color: '#38bdf8',
    border: '#0284c7',
    glow: 'rgba(56, 189, 248, 0.72)',
    beamTiles: 1.85,
    beamWidth: 22
  },
  purple: {
    key: 'purple',
    rank: 4,
    mult: 1.65,
    zh: '史詩',
    en: 'Epic',
    tagZh: '【史詩】',
    tagEn: '[Epic] ',
    color: '#c084fc',
    border: '#9333ea',
    glow: 'rgba(192, 132, 252, 0.82)',
    beamTiles: 2.35,
    beamWidth: 28
  },
  gold: {
    key: 'gold',
    rank: 5,
    mult: 2.05,
    zh: '傳說',
    en: 'Legendary',
    tagZh: '【傳說】',
    tagEn: '[Legendary] ',
    color: '#fbbf24',
    border: '#f59e0b',
    glow: 'rgba(251, 191, 36, 0.95)',
    beamTiles: 2.95,
    beamWidth: 34
  }
};

export const BASE_EQUIP_MATERIALS = [
  { minF: 1,  zh: '鐵製',   en: 'Iron ' },
  { minF: 15, zh: '精鋼',   en: 'Steel ' },
  { minF: 30, zh: '鈦合金', en: 'Titanium ' },
  { minF: 50, zh: '碳纖',   en: 'Carbon ' },
  { minF: 75, zh: '星隕',   en: 'Neutron ' }
];

export const SPECIAL_PREFIXES = [
  { id: 'supercond', zh: '✦超導的・',     en: '✦Superconducting ', statBonus: { atkPct: 0.12, mp: 8 } },
  { id: 'quantum',   zh: '✦量子糾纏的・', en: '✦Entangled ',       statBonus: { atkPct: 0.15 } },
  { id: 'isotope',   zh: '✦同位素的・',   en: '✦Isotopic ',        statBonus: { hpPct: 0.15, defPct: 0.10 } },
  { id: 'covalent',  zh: '✦共價鍵合的・', en: '✦Covalent ',        statBonus: { defPct: 0.18 } },
  { id: 'adiabatic', zh: '✦絕熱壁壘的・', en: '✦Adiabatic ',       statBonus: { hpPct: 0.20 } },
  { id: 'catalytic', zh: '✦催化加速之・', en: '✦Catalytic ',       statBonus: { atkPct: 0.10, mp: 12 } },
  { id: 'lorentz',   zh: '✦洛倫茲力的・', en: '✦Lorentz ',         statBonus: { atkPct: 0.14 } },
  { id: 'avogadro',  zh: '✦摩爾共鳴的・', en: '✦Molar ',           statBonus: { hpPct: 0.12, mp: 15 } }
];

// ==================== 寶箱階級設定 ====================
export const CHEST_TIERS = {
  wood: {
    tier: 'wood',
    zh: '實驗補給木箱',
    en: 'Supply Crate',
    color: '#d97706',
    particleCol: '#fcd34d',
    dropCount: [2, 3],
    equipChance: 0.25
  },
  silver: {
    tier: 'silver',
    zh: '精密白銀寶箱',
    en: 'Silver Lab Chest',
    color: '#38bdf8',
    particleCol: '#7dd3fc',
    dropCount: [3, 4],
    equipChance: 0.65
  },
  gold: {
    tier: 'gold',
    zh: '傳說黃金聖櫃',
    en: 'Golden Relic Chest',
    color: '#fbbf24',
    particleCol: '#fde047',
    dropCount: [4, 5],
    equipChance: 1.0
  }
};

// ==================== 三階紅藍藥水（每種獨立上限 5 支）與硬核物價表 ====================
export const ITEMS = {
  hp: {
    icon: '🧪', kindGroup: 'hp', nameZh: '初級紅水', shortZh: '初紅', nameEn: 'Minor Red Potion',
    heal: 0.30, cost: 20, maxStack: 5, minFloor: 1, color: '#f87171',
    descZh: '飲用後立即回復 30% 最大生命值（HP）。每種藥水獨立計算，上限 5 支。',
    descEn: 'Restores 30% Max HP. Max stack: 5.'
  },
  hp_mid: {
    icon: '⚗️', kindGroup: 'hp', nameZh: '中級紅水', shortZh: '中紅', nameEn: 'Medium Red Potion',
    heal: 0.55, cost: 64, maxStack: 5, minFloor: 21, color: '#fb7185',
    descZh: '濃縮型生命藥劑，立即回復 55% 最大生命值（HP）。上限 5 支。',
    descEn: 'Restores 55% Max HP. Max stack: 5.'
  },
  hp_high: {
    icon: '❤️‍🔥', kindGroup: 'hp', nameZh: '高級紅水', shortZh: '高紅', nameEn: 'Greater Red Elixir',
    heal: 0.85, cost: 170, maxStack: 5, minFloor: 51, color: '#f43f5e',
    descZh: '頂級鍊金生命靈藥，立即回復 85% 最大生命值（HP）。上限 5 支。',
    descEn: 'Restores 85% Max HP. Max stack: 5.'
  },
  mp: {
    icon: '💧', kindGroup: 'mp', nameZh: '初級藍水', shortZh: '初藍', nameEn: 'Minor Blue Potion',
    heal: 0.30, cost: 24, maxStack: 5, minFloor: 1, color: '#60a5fa',
    descZh: '飲用後立即回復 30% 最大魔力值（MP）。每種藥水獨立計算，上限 5 支。',
    descEn: 'Restores 30% Max MP. Max stack: 5.'
  },
  mp_mid: {
    icon: '🔷', kindGroup: 'mp', nameZh: '中級藍水', shortZh: '中藍', nameEn: 'Medium Blue Potion',
    heal: 0.55, cost: 72, maxStack: 5, minFloor: 21, color: '#38bdf8',
    descZh: '高純度電解魔力飲，立即回復 55% 最大魔力值（MP）。上限 5 支。',
    descEn: 'Restores 55% Max MP. Max stack: 5.'
  },
  mp_high: {
    icon: '💎', kindGroup: 'mp', nameZh: '高級藍水', shortZh: '高藍', nameEn: 'Greater Mana Elixir',
    heal: 0.85, cost: 185, maxStack: 5, minFloor: 51, color: '#818cf8',
    descZh: '超導量子魔力聖水，立即回復 85% 最大魔力值（MP）。上限 5 支。',
    descEn: 'Restores 85% Max MP. Max stack: 5.'
  },
  escape: {
    icon: '📜', kindGroup: 'escape', nameZh: '脫出卷軸', shortZh: '脫出', nameEn: 'Escape Scroll',
    cost: 45, maxStack: 3, minFloor: 1, color: '#fde047',
    descZh: '撕開後啟動空間折躍，立即安全返回城鎮並 100% 保留本局金幣與腰帶新戰利品。上限 3 張。',
    descEn: 'Safely return to town keeping 100% run gold and loot. Max stack: 3.'
  },
  revive: {
    icon: '✚', kindGroup: 'revive', nameZh: '復活十字架', shortZh: '復活', nameEn: 'Schrodinger Cross',
    cost: 15, maxStack: 3, minFloor: 1, color: '#fbbf24', passiveOnly: true,
    descZh: '【被動守護神器】放在腰帶內即可生效；受到致命傷害倒下時自動消耗 1 個並回復 60% HP 與 MP！上限 3 個。',
    descEn: 'Passive: Auto-revives with 60% HP/MP upon fatal damage. Max stack: 3.'
  }
};

// ==================== 示範號與多語言 ====================
export const DEMO_PRESETS = {
  demo:  { name: '示範戰士(Demo)',  job: 'WARRIOR', level: 25, skin: 1 },
  demo1: { name: '示範弓手(Demo1)', job: 'RANGER',  level: 25, skin: 2 },
  demo2: { name: '示範法師(Demo2)', job: 'MAGE',    level: 25, skin: 1 }
};

export const I18N = {
  zh: {
    title: '高中理科不可思議之迷宮', loginTitle: '登入你的理科冒險',
    loginIntro: '輸入學號與4 位PIN（測試號：demo 戰士/ demo1 弓手/ demo2 法師，PIN 0000）。',
    studentId: '學號', pin: '4 位PIN', language: '語言', enter: '進入實驗室',
    town: '地下研究城TOWN', townIntro: '在裝備、技能與迷宮之間整備。每5 層都有理科首領守關。',
    enterDungeon: '進入迷宮', loadout: '角色與配裝', shop: '商店與鐵匠',
    tavern: '酒館與排行', minimap: '探索地圖', runBag: '本局腰帶(8格)'
  },
  en: {
    title: 'Hoyu Science Mystery Dungeon', loginTitle: 'Enter the Science Lab',
    loginIntro: 'Enter Student ID & PIN (Demo: demo / demo1 / demo2, PIN 0000).',
    studentId: 'Student ID', pin: '4-digit PIN', language: 'Language', enter: 'Enter Lab',
    town: 'Underground Lab TOWN', townIntro: 'Prepare your loadout, quiz knowledge and expedition.',
    enterDungeon: 'Enter Dungeon', loadout: 'Character & Loadout', shop: 'Shop & Smith',
    tavern: 'Tavern & Ranking', minimap: 'Map', runBag: 'Run Belt (8 Slots)'
  }
};

export const ZONES = [
  { idx: 0, min: 1,  max: 20,  zh: '廢棄力學實驗室',       en: 'Abandoned Mechanics Lab',       colors: ['#162f42', '#21465a', '#6bb6a7'], wallCols: ['#0b1926', '#16324a', '#2b5370'], hazard: '齒輪地板' },
  { idx: 1, min: 21, max: 40,  zh: '高壓光電迴廊',         en: 'High-Voltage Opto-Electro Hall',colors: ['#122c4a', '#1e5272', '#38bdf8'], wallCols: ['#09172b', '#143659', '#2563eb'], hazard: '電極地板' },
  { idx: 2, min: 41, max: 60,  zh: '酸鹼腐蝕地下水道',     en: 'Acid-Base Corrosion Sewers',    colors: ['#163532', '#26594c', '#a3e635'], wallCols: ['#0a1f1d', '#163d35', '#4d7c0f'], hazard: '酸液格' },
  { idx: 3, min: 61, max: 80,  zh: '絕對零度與熔岩反應爐', en: 'Absolute-Zero Lava Reactor',    colors: ['#2b2338', '#5c2b3b', '#fb923c'], wallCols: ['#161121', '#3d1c2a', '#ea580c'], hazard: '冰滑／高熱' },
  { idx: 4, min: 81, max: 100, zh: '量子虛空聖殿',         en: 'Quantum Void Temple',           colors: ['#19183d', '#372669', '#e879f9'], wallCols: ['#0c0b24', '#25184d', '#a855f7'], hazard: '量子裂隙' }
];

export function zoneFor(floor) {
  return ZONES.find((z) => floor >= z.min && floor <= z.max) || ZONES[ZONES.length - 1];
}

export const MOBS = [
  { id: 'm_gear_slime',  zone: 0, zh: '齒輪史萊姆',   en: 'Gear Slime',       shape: 'slime',      body: '#64748b', accent: '#fbbf24', eye: '#ef4444', flying: false, hpMult: 0.95, atkMult: 0.95 },
  { id: 'm_spring',      zone: 0, zh: '螺旋彈簧怪',   en: 'Coil Hopper',      shape: 'spring',     body: '#94a3b8', accent: '#38bdf8', eye: '#fde047', flying: false, hpMult: 0.90, atkMult: 1.05 },
  { id: 'm_caliper_bug', zone: 0, zh: '游標卡尺蠍',   en: 'Vernier Scorpion', shape: 'scorpion',   body: '#b45309', accent: '#cbd5e1', eye: '#ef4444', flying: false, hpMult: 1.05, atkMult: 1.10 },
  { id: 'm_fork_bat',    zone: 0, zh: '音叉蝙蝠',     en: 'Tuning-Fork Bat',  shape: 'bat',        body: '#475569', accent: '#50e0e1', eye: '#f43f5e', flying: true,  hpMult: 0.82, atkMult: 1.02 },
  { id: 'm_weight_crab', zone: 0, zh: '砝碼鐵甲蟲',   en: 'Brass-Weight Bug', shape: 'beetle',     body: '#ca8a04', accent: '#fef08a', eye: '#0ea5e9', flying: false, hpMult: 1.25, atkMult: 0.92 },

  { id: 'm_merc_slime',  zone: 1, zh: '水銀導電軟泥', en: 'Mercury Slime',    shape: 'slime',      body: '#cbd5e1', accent: '#38bdf8', eye: '#2563eb', flying: false, hpMult: 1.00, atkMult: 1.00 },
  { id: 'm_leyden_isp',  zone: 1, zh: '萊頓瓶電靈',   en: 'Leyden Wisp',      shape: 'flaskGhost', body: '#0284c7', accent: '#fde047', eye: '#ffffff', flying: true,  hpMult: 0.88, atkMult: 1.15 },
  { id: 'm_magnet_gol',  zone: 1, zh: '磁鐵魔偶',     en: 'Magnet Golem',     shape: 'golem',      body: '#334155', accent: '#ef4444', accent2: '#3b82f6', eye: '#fde047', flying: false, hpMult: 1.30, atkMult: 1.05 },
  { id: 'm_cap_jelly',   zone: 1, zh: '電容脈衝水母', en: 'Capacitor Jelly',  shape: 'jelly',      body: '#06b6d4', accent: '#f472b6', eye: '#fef08a', flying: true,  hpMult: 0.92, atkMult: 1.12 },
  { id: 'm_prism_eye',   zone: 1, zh: '三棱鏡浮游體', en: 'Prism Floater',    shape: 'prism',      body: '#e0f2fe', accent: '#ec4899', accent2: '#4ade80', eye: '#7c3aed', flying: true,  hpMult: 0.95, atkMult: 1.18 },

  { id: 'm_tube_shroom', zone: 2, zh: '試管毒菇',     en: 'Test-Tube Shroom', shape: 'mushroom',   body: '#16a34a', accent: '#a855f7', eye: '#fef08a', flying: false, hpMult: 1.00, atkMult: 1.05 },
  { id: 'm_beaker_ooze', zone: 2, zh: '燒杯強酸果凍', en: 'Sulfuric Beaker',  shape: 'flaskGhost', body: '#84cc16', accent: '#ecfccb', eye: '#dc2626', flying: false, hpMult: 1.12, atkMult: 1.08 },
  { id: 'm_litmus_newt', zone: 2, zh: '石蕊變色蜥',   en: 'Litmus Scorpion',  shape: 'scorpion',   body: '#ec4899', accent: '#3b82f6', eye: '#fde047', flying: false, hpMult: 1.02, atkMult: 1.12 },
  { id: 'm_burette_bat', zone: 2, zh: '滴定管毒蝠',   en: 'Burette Bat',      shape: 'bat',        body: '#065f46', accent: '#bef264', eye: '#fbbf24', flying: true,  hpMult: 0.88, atkMult: 1.14 },
  { id: 'm_salt_shell',  zone: 2, zh: '結晶鹽甲獸',   en: 'Halite Tortoise',  shape: 'turtle',     body: '#f1f5f9', accent: '#2dd4bf', eye: '#0f172a', flying: false, hpMult: 1.35, atkMult: 0.95 },

  { id: 'm_bunsen_imp',  zone: 3, zh: '本生燈火精',   en: 'Bunsen Flame',     shape: 'flame',      body: '#f97316', accent: '#38bdf8', eye: '#ffffff', flying: true,  hpMult: 0.92, atkMult: 1.22 },
  { id: 'm_cryo_jelly',  zone: 3, zh: '液態氮冰靈',   en: 'Liquid-N2 Sprite', shape: 'jelly',      body: '#7dd3fc', accent: '#e0f2fe', eye: '#1d4ed8', flying: true,  hpMult: 0.95, atkMult: 1.15 },
  { id: 'm_crucible_t',  zone: 3, zh: '坩堝熔岩龜',   en: 'Crucible Tortoise',shape: 'turtle',     body: '#451a03', accent: '#ef4444', eye: '#fde047', flying: false, hpMult: 1.40, atkMult: 1.05 },
  { id: 'm_dryice_bat',  zone: 3, zh: '乾冰石像鬼',   en: 'Dry-Ice Gargoyle', shape: 'bat',        body: '#64748b', accent: '#bae6fd', eye: '#38bdf8', flying: true,  hpMult: 1.08, atkMult: 1.16 },
  { id: 'm_thermo_gol',  zone: 3, zh: '熱電偶雙極偶', en: 'Thermocouple Bot', shape: 'golem',      body: '#7c2d12', accent: '#fb923c', accent2: '#38bdf8', eye: '#fef08a', flying: false, hpMult: 1.28, atkMult: 1.14 },

  { id: 'm_q_amoeba',    zone: 4, zh: '量子阿米巴',   en: 'Quantum Amoeba',   shape: 'amoeba',     body: '#a855f7', accent: '#50e0e1', eye: '#fde047', flying: true,  hpMult: 1.08, atkMult: 1.18 },
  { id: 'm_schrod_cat',  zone: 4, zh: '薛丁格黑貓',   en: 'Schrodinger Cat',  shape: 'cat',        body: '#1e1b4b', accent: '#f472b6', eye: '#4ade80', flying: false, hpMult: 1.05, atkMult: 1.25 },
  { id: 'm_antimatter',  zone: 4, zh: '反物質暗影',   en: 'Antimatter Shade', shape: 'flame',      body: '#3b0764', accent: '#f43f5e', eye: '#50e0e1', flying: true,  hpMult: 1.00, atkMult: 1.28 },
  { id: 'm_neutron_arm', zone: 4, zh: '中子星重甲衛', en: 'Neutron Guardian', shape: 'golem',      body: '#312e81', accent: '#fbbf24', accent2: '#c084fc', eye: '#f43f5e', flying: false, hpMult: 1.45, atkMult: 1.18 },
  { id: 'm_quark_orb',   zone: 4, zh: '夸克三聯球',   en: 'Quark Triplet',    shape: 'prism',      body: '#c084fc', accent: '#ef4444', accent2: '#22c55e', eye: '#ffffff', flying: true,  hpMult: 1.12, atkMult: 1.22 }
];

export function getMobsForFloor(floor) {
  const zIdx = zoneFor(floor).idx;
  const primary = MOBS.filter((m) => m.zone === zIdx);
  if (zIdx > 0 && floor % 3 === 0) {
    const prev = MOBS.filter((m) => m.zone === zIdx - 1);
    return [...primary, ...prev.slice(0, 2)];
  }
  return primary.length ? primary : MOBS.slice(0, 5);
}

export const BOSSES = [
  ['失控單擺巨像', 'Pendulum Golem', '3 格橫掃'],
  ['水銀汞齊史萊姆王', 'Amalgam King', '毒液與半血分裂'],
  ['胡克彈簧狂獸', "Hooke's Beast", '壓縮跳撲'],
  ['牛頓機甲・艾薩克號', 'Mecha-Isaac', '反作用力護盾'],
  ['三棱鏡幻影魔導', 'Prism Mirage', '折射假分身'],
  ['伏打電堆巨偶', 'Voltaic Construct', '十字電網地板'],
  ['駐波共鳴蝠皇', 'Standing-Wave Bat', '波腹危險格'],
  ['法拉第電磁龍王', 'Faraday Dragon', '磁極推拉'],
  ['王水腐蝕九頭蛇', 'Aqua Regia Hydra', '破防酸池'],
  ['波義耳高壓魔人', "Boyle's Djinn", '縮圈加攻'],
  ['赤鐵氧化騎士長', 'Ferric Rust-Lord', '生鏽減速破防'],
  ['酚酞滴定女皇', 'Phenolphthalein Empress', '粉紅狂暴'],
  ['潛熱冰火雙子', 'Latent Twins', '相變蒸汽'],
  ['苯環六翼熾天使', 'Benzene Seraph', '六角共振盾'],
  ['哈伯催化巨獸', 'Haber Behemoth', '高壓氨氣炸彈'],
  ['麥克斯韋惡魔', "Maxwell's Demon", '冷熱雙區'],
  ['半衰期輻射死神', 'Half-Life Reaper', '削半護盾'],
  ['電負度暴君・氟皇', 'Fluorine Tyrant', '吸取MP'],
  ['盧瑟福核子金龍', 'Alpha-Core Dragon', '普攻偏折'],
  ['混沌熵增魔神', 'Entropy Overlord', '雙階段終極戰']
].map((b, i) => ({
  floor: (i + 1) * 5,
  level: (i + 1) * 5 + 2,
  nameZh: b[0],
  nameEn: b[1],
  gimmick: b[2],
  hp: 240 + i * 110,
  power: 16 + i * 4
}));

export const JOBS = {
  WARRIOR: { zh: '力學戰士', en: 'Mechanics Warrior',   icon: '⚙️', stats: { hp: 120, mp: 28, str: 15, vit: 15, agi: 8,  int: 6,  spr: 8,  luk: 8  } },
  RANGER:  { zh: '光電弓手', en: 'Opto-Electro Ranger', icon: '🏹', stats: { hp: 92,  mp: 34, str: 13, vit: 9,  agi: 16, int: 8,  spr: 8,  luk: 14 } },
  MAGE:    { zh: '元素法師', en: 'Elemental Alchemist', icon: '⚗️', stats: { hp: 84,  mp: 60, str: 6,  vit: 8,  agi: 9,  int: 17, spr: 15, luk: 10 } }
};

export const STAT_GAIN = { hp: 12, mp: 4, str: 1, vit: 1, agi: 1, int: 1, spr: 1, luk: 1 };
export const STAT_META = [
  ['hp',  'HP 生命(+12)'],         ['mp',  'MP 魔力(+4)'],
  ['str', 'STR 力量(+1 物攻)'],    ['vit', 'VIT 耐力(+1 物防)'],
  ['agi', 'AGI 速度(+1 閃避)'],    ['int', 'INT 魔力(+1 魔攻)'],
  ['spr', 'SPR 精神(+1 魔防/回魔)'],['luk', 'LUK 幸運(+1 爆擊/掉寶)']
];

export const SKILLS = {
  WARRIOR: [
    ['w_1', '動量猛擊',     'Momentum Smash',     '近戰180% 物傷並擊退',   8,  180],
    ['w_2', '慣性護盾',     'Law of Inertia',     '獲得30% 最大生命護盾',  12, 0],
    ['w_3', '向心旋風斬',   'Centripetal Cleave', '周圍3×3 範圍160% 物傷', 16, 160],
    ['w_4', '完全彈性超載', 'Elastic Overdrive',  '單體320% 物傷並吸血30%',22, 320],
    ['w_5', '靜摩擦釘步',   'Static Friction',    '獲得護盾並減傷反擊',    18, 0],
    ['w_6', '力矩破甲斬',   'Torque Breaker',     '前方直線220% 破甲重擊', 24, 220],
    ['w_7', '萬有引力坍縮', 'Gravity Collapse',   '5×5 大範圍280% 物傷聚怪',35, 280]
  ],
  RANGER: [
    ['r_1', '折射狙擊',       'Refraction Snipe',      '射程4 格無視障礙165% 物傷', 8,  165],
    ['r_2', '電磁脈衝箭',     'EMP Arrow',             '射程3 格140% 物傷破防',     12, 140],
    ['r_3', '全內反射連射',   'Total Internal Volley', '彈射最多4 名敵人155% 傷',   17, 155],
    ['r_4', '光電效應風暴',   'Photoelectric Storm',   '多目標落雷250% 傷並加閃避', 25, 250],
    ['r_5', '多普勒幻影步',   'Doppler Shift',         '獲得殘影護盾並提升爆擊',    18, 0],
    ['r_6', '電解腐蝕箭陣',   'Electrolysis Volley',   '範圍185% 傷並腐蝕雙防',     24, 185],
    ['r_7', '超導磁軌貫穿炮', 'Railgun',               '遠程貫穿360% 極限傷害',     36, 360]
  ],
  MAGE: [
    ['m_1', '焰色爆炎',       'Flame Test Burst',      '十字範圍170% 魔傷灼燒',     10, 170],
    ['m_2', '酸鹼中和聖水',   'Neutralization Cure',   '回復40% 最大HP 並淨化',     14, 0],
    ['m_3', '絕對零度冰封',   'Absolute Zero',         '3×3 範圍180% 魔傷冰封',     18, 180],
    ['m_4', '放熱摩爾核爆',   "Avogadro's Cataclysm",  '5×5 範圍330% 毀滅魔傷',     28, 330],
    ['m_5', '催化劑加速陣',   'Catalyst Aura',         '展開護盾並減少技能冷卻',    20, 0],
    ['m_6', '勒沙特列平衡盾', "Le Chatelier's Ward",   '展開動態平衡護盾回魔',      22, 0],
    ['m_7', '電離等離子漩渦', 'Plasma Vortex',         '範圍電離黑洞240% 魔傷',     38, 240]
  ]
};

export const SKILL_UNLOCK_LV = { 1: 1, 2: 6, 3: 12, 4: 20, 5: 28, 6: 40, 7: 55 };

export const TALENTS = {
  WARRIOR: [['A1', '剛體重裝流', '護盾值+20%'], ['A2', '受擊反傷', '減傷+8%'], ['A3', '分擔衝擊', '最大HP +12%'], ['B1', '動能狂戰流', '物攻+12%'], ['B2', '擊殺回復', '擊殺回8% HP'], ['B3', '爆擊穿甲', '爆擊率+6%']],
  RANGER:  [['A1', '電磁控場流', '技能增傷+12%'], ['A2', '異常增幅', '雙防+10%'], ['A3', '閃避校準', '閃避率+5%'], ['B1', '光學神狙流', '物攻+12%'], ['B2', '距離增傷', '遠距額外+8%/格'], ['B3', '色散爆擊', '爆擊率+6%']],
  MAGE:    [['A1', '化學平衡流', '治療量+25%'], ['A2', '溢額護盾', '最大HP +12%'], ['A3', '回魔催化', '每回回魔+2'], ['B1', '熵增毀滅流', '魔攻+15%'], ['B2', '二次元素', '爆擊率+6%'], ['B3', '容錯護航', '答錯保留傷害+10%']]
};

export const EQUIP_ICON = { weapon: '⚔️', armor: '🛡️', accessory: '💍' };
export const CHAT_FILTER = ['仆街', '屌', '撚', '閪', '冚家', '垃圾', '白痴', 'on9', 'fuck', 'shit', 'bitch', 'idiot'];

export const ASSET_PATHS = {
  hero:   './assets/sprites/hero-classes.png',
  mobs:   './assets/sprites/science-mobs.png',
  bosses: './assets/sprites/science-bosses.png',
  tiles:  './assets/sprites/zone-tiles.png'
};

export const FALLBACK_QUIZ = [
  { subject: 'PHY', difficulty: 'NORMAL', q_zh: '自由落體運動中（忽略空氣阻力），物體的加速度如何變化？', q_en: 'In free fall (ignoring air resistance), how does acceleration change?', options_zh: ['保持約9.81 m/s² 不變', '隨速度增加而變大', '在最高點為零', '與質量成正比'], options_en: ['Remains constant at ~9.81 m/s²', 'Increases with speed', 'Zero at highest point', 'Proportional to mass'], ans: 0, exp_zh: '重力加速度g 與質量及瞬時速度無關。', exp_en: 'Gravitational acceleration g is constant near Earth.' },
  { subject: 'PHY', difficulty: 'NORMAL', q_zh: '光線由空氣進入玻璃時，下列哪個物理量保持不變？', q_en: 'When light travels from air into glass, which quantity stays unchanged?', options_zh: ['頻率(Frequency)', '波速(Speed)', '波長(Wavelength)', '傳播方向'], options_en: ['Frequency', 'Wave speed', 'Wavelength', 'Direction'], ans: 0, exp_zh: '折射時波速與波長改變，但頻率由光源決定保持不變。', exp_en: 'Frequency depends only on the source.' },
  { subject: 'CHEM', difficulty: 'NORMAL', q_zh: '在焰色試驗中，鈉（Sodium）化合物會產生什麼顏色的火焰？', q_en: 'What flame colour do sodium compounds produce in a flame test?', options_zh: ['金黃色(Golden yellow)', '淡紫色(Lilac)', '磚紅色(Brick-red)', '藍綠色(Bluish-green)'], options_en: ['Golden yellow', 'Lilac', 'Brick-red', 'Bluish-green'], ans: 0, exp_zh: '鈉離子產生鮮明金黃色焰色；鉀為淡紫、鈣為磚紅、銅為藍綠。', exp_en: 'Na+ gives a golden yellow flame.' },
  { subject: 'CHEM', difficulty: 'NORMAL', q_zh: '在酸中加入酚酞（Phenolphthalein）指示劑會呈現什麼顏色？', q_en: 'What colour is phenolphthalein in an acidic solution?', options_zh: ['無色(Colourless)', '粉紅色(Pink)', '藍色(Blue)', '黃色(Yellow)'], options_en: ['Colourless', 'Pink', 'Blue', 'Yellow'], ans: 0, exp_zh: '酚酞在酸性及中性溶液中呈無色，在鹼性溶液中呈粉紅色。', exp_en: 'Phenolphthalein is colourless in acid and pink in alkali.' }
];
