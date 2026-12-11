// src/app.js — 支援像素頭像上傳 + 教師重置頭像 + 角色重練 + demo/demo1/demo2 + 1~3格距離普攻 + HP/MP配點
import { attachVisualEngine, renderDungeonAnimated, spawnProjectileFx } from './visualEngine.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const PHY_CONFIG = {
  apiKey: 'AIzaSyAzHIgH35NDtvCRAULOE3_TX9aBa9b_qcs',
  authDomain: 'hoyuphysics.firebaseapp.com',
  projectId: 'hoyuphysics',
  storageBucket: 'hoyuphysics.firebasestorage.app',
  messagingSenderId: '409265879054',
  appId: '1:409265879054:web:ebf3bdf94c9025d6b6e45f'
};
const CHEM_CONFIG = {
  apiKey: 'AIzaSyCQChzPcPbcOm6X0n29zkja8jH1llsRerc',
  authDomain: 'hoyuchem-77e92.firebaseapp.com',
  projectId: 'hoyuchem-77e92',
  storageBucket: 'hoyuchem-77e92.firebasestorage.app',
  messagingSenderId: '999538168119',
  appId: '1:999538168119:web:948effcf72792406ce0ab2'
};
const DEFAULT_RTDB_URL = 'https://hoyu-rpg-hub-default-rtdb.asia-southeast1.firebasedatabase.app/';
const ADMIN_DEFAULT = 'hoyu_sci_admin_2026';

// 內建 3 個職業測試號（demo=戰士, demo1=弓手, demo2=法師）
const DEMO_PRESETS = {
  demo: { name: '示範戰士 (Demo)', job: 'WARRIOR', level: 25 },
  demo1: { name: '示範弓手 (Demo1)', job: 'RANGER', level: 25 },
  demo2: { name: '示範法師 (Demo2)', job: 'MAGE', level: 25 }
};

const I18N = {
  zh: {
    title: '高中理科不可思議之迷宮', loginTitle: '登入你的理科冒險',
    loginIntro: '輸入學號與 4 位 PIN（測試號：demo 戰士 / demo1 弓手 / demo2 法師，PIN 0000）。',
    studentId: '學號', pin: '4 位 PIN', language: '語言', enter: '進入實驗室',
    town: '地下研究城 TOWN', townIntro: '在裝備、技能與迷宮之間整備。每 5 層都有理科首領守關。',
    enterDungeon: '進入迷宮', loadout: '角色與配裝', shop: '商店與鐵匠',
    tavern: '酒館與排行', minimap: '探索地圖', runBag: '本局腰帶 (8格)'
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

const ZONES = [
  { min: 1, max: 20, zh: '廢棄力學實驗室', en: 'Abandoned Mechanics Lab', colors: ['#162f42', '#21465a', '#6bb6a7'], hazard: '齒輪地板' },
  { min: 21, max: 40, zh: '高壓光電迴廊', en: 'High-Voltage Opto-Electro Hall', colors: ['#122c4a', '#1e5272', '#a7d4ff'], hazard: '電極地板' },
  { min: 41, max: 60, zh: '酸鹼腐蝕地下水道', en: 'Acid-Base Corrosion Sewers', colors: ['#17383b', '#2c6a58', '#d4e36c'], hazard: '酸液格' },
  { min: 61, max: 80, zh: '絕對零度與熔岩反應爐', en: 'Absolute-Zero Lava Reactor', colors: ['#27324f', '#673548', '#c7eaff'], hazard: '冰滑／高熱' },
  { min: 81, max: 100, zh: '量子虛空聖殿', en: 'Quantum Void Temple', colors: ['#1b214d', '#432d77', '#f5a9ff'], hazard: '量子裂隙' }
];

const BOSSES = [
  ['失控單擺巨像', 'Pendulum Golem', '3 格橫掃'], ['水銀汞齊史萊姆王', 'Amalgam King', '毒液與半血分裂'],
  ['胡克彈簧狂獸', "Hooke's Beast", '壓縮跳撲'], ['牛頓機甲・艾薩克號', 'Mecha-Isaac', '反作用力護盾'],
  ['三棱鏡幻影魔導', 'Prism Mirage', '折射假分身'], ['伏打電堆巨偶', 'Voltaic Construct', '十字電網地板'],
  ['駐波共鳴蝠皇', 'Standing-Wave Bat', '波腹危險格'], ['法拉第電磁龍王', 'Faraday Dragon', '磁極推拉'],
  ['王水腐蝕九頭蛇', 'Aqua Regia Hydra', '破防酸池'], ['波義耳高壓魔人', "Boyle's Djinn", '縮圈加攻'],
  ['赤鐵氧化騎士長', 'Ferric Rust-Lord', '生鏽減速破防'], ['酚酞滴定女皇', 'Phenolphthalein Empress', '粉紅狂暴'],
  ['潛熱冰火雙子', 'Latent Twins', '相變蒸汽'], ['苯環六翼熾天使', 'Benzene Seraph', '六角共振盾'],
  ['哈伯催化巨獸', 'Haber Behemoth', '高壓氨氣炸彈'], ['麥克斯韋惡魔', "Maxwell's Demon", '冷熱雙區'],
  ['半衰期輻射死神', 'Half-Life Reaper', '削半護盾'], ['電負度暴君・氟皇', 'Fluorine Tyrant', '吸取 MP'],
  ['盧瑟福核子金龍', 'Alpha-Core Dragon', '普攻偏折'], ['混沌熵增魔神', 'Entropy Overlord', '雙階段終極戰']
].map((b, i) => ({ floor: (i + 1) * 5, nameZh: b[0], nameEn: b[1], gimmick: b[2], hp: 240 + i * 110, power: 16 + i * 4 }));

const JOBS = {
  WARRIOR: { zh: '力學戰士', en: 'Mechanics Warrior', icon: '⚙️', stats: { hp: 120, mp: 28, str: 15, vit: 15, agi: 8, int: 6, spr: 8, luk: 8 } },
  RANGER: { zh: '光電弓手', en: 'Opto-Electro Ranger', icon: '🏹', stats: { hp: 92, mp: 34, str: 13, vit: 9, agi: 16, int: 8, spr: 8, luk: 14 } },
  MAGE: { zh: '元素法師', en: 'Elemental Alchemist', icon: '⚗️', stats: { hp: 84, mp: 60, str: 6, vit: 8, agi: 9, int: 17, spr: 15, luk: 10 } }
};

// 每點配點的成長量（HP +12，MP +4，其餘主屬性 +1）
const STAT_GAIN = { hp: 12, mp: 4, str: 1, vit: 1, agi: 1, int: 1, spr: 1, luk: 1 };
const STAT_META = [
  ['hp', 'HP 生命 (+12)'], ['mp', 'MP 魔力 (+4)'],
  ['str', 'STR 力量 (+1 物攻)'], ['vit', 'VIT 耐力 (+1 物防)'],
  ['agi', 'AGI 速度 (+1 閃避)'], ['int', 'INT 魔力 (+1 魔攻)'],
  ['spr', 'SPR 精神 (+1 魔防/回魔)'], ['luk', 'LUK 幸運 (+1 爆擊/掉寶)']
];

const SKILLS = {
  WARRIOR: [
    ['w_1', '動量猛擊', 'Momentum Smash', '近戰 180% 物傷並擊退', 8, 180],
    ['w_2', '慣性護盾', 'Law of Inertia', '獲得 30% 最大生命護盾', 12, 0],
    ['w_3', '向心旋風斬', 'Centripetal Cleave', '周圍 3×3 範圍 160% 物傷', 16, 160],
    ['w_4', '完全彈性超載', 'Elastic Overdrive', '單體 320% 物傷並吸血 30%', 22, 320],
    ['w_5', '靜摩擦釘步', 'Static Friction', '獲得護盾並減傷反擊', 18, 0],
    ['w_6', '力矩破甲斬', 'Torque Breaker', '前方直線 220% 破甲重擊', 24, 220],
    ['w_7', '萬有引力坍縮', 'Gravity Collapse', '5×5 大範圍 280% 物傷聚怪', 35, 280]
  ],
  RANGER: [
    ['r_1', '折射狙擊', 'Refraction Snipe', '射程 4 格無視障礙 165% 物傷', 8, 165],
    ['r_2', '電磁脈衝箭', 'EMP Arrow', '射程 3 格 140% 物傷破防', 12, 140],
    ['r_3', '全內反射連射', 'Total Internal Volley', '彈射最多 4 名敵人 155% 傷', 17, 155],
    ['r_4', '光電效應風暴', 'Photoelectric Storm', '多目標落雷 250% 傷並加閃避', 25, 250],
    ['r_5', '多普勒幻影步', 'Doppler Shift', '獲得殘影護盾並提升爆擊', 18, 0],
    ['r_6', '電解腐蝕箭陣', 'Electrolysis Volley', '範圍 185% 傷並腐蝕雙防', 24, 185],
    ['r_7', '超導磁軌貫穿炮', 'Railgun', '遠程貫穿 360% 極限傷害', 36, 360]
  ],
  MAGE: [
    ['m_1', '焰色爆炎', 'Flame Test Burst', '十字範圍 170% 魔傷灼燒', 10, 170],
    ['m_2', '酸鹼中和聖水', 'Neutralization Cure', '回復 40% 最大 HP 並淨化', 14, 0],
    ['m_3', '絕對零度冰封', 'Absolute Zero', '3×3 範圍 180% 魔傷冰封', 18, 180],
    ['m_4', '放熱摩爾核爆', "Avogadro's Cataclysm", '5×5 範圍 330% 毀滅魔傷', 28, 330],
    ['m_5', '催化劑加速陣', 'Catalyst Aura', '展開護盾並減少技能冷卻', 20, 0],
    ['m_6', '勒沙特列平衡盾', "Le Chatelier's Ward", '展開動態平衡護盾回魔', 22, 0],
    ['m_7', '電離等離子漩渦', 'Plasma Vortex', '範圍電離黑洞 240% 魔傷', 38, 240]
  ]
};

const SKILL_UNLOCK_LV = { 1: 1, 2: 6, 3: 12, 4: 20, 5: 28, 6: 40, 7: 55 };

const TALENTS = {
  WARRIOR: [['A1', '剛體重裝流', '護盾值 +20%'], ['A2', '受擊反傷', '減傷 +8%'], ['A3', '分擔衝擊', '最大 HP +12%'], ['B1', '動能狂戰流', '物攻 +12%'], ['B2', '擊殺回復', '擊殺回 8% HP'], ['B3', '爆擊穿甲', '爆擊率 +6%']],
  RANGER: [['A1', '電磁控場流', '技能增傷 +12%'], ['A2', '異常增幅', '雙防 +10%'], ['A3', '閃避校準', '閃避率 +5%'], ['B1', '光學神狙流', '物攻 +12%'], ['B2', '距離增傷', '遠距額外 +8%/格'], ['B3', '色散爆擊', '爆擊率 +6%']],
  MAGE: [['A1', '化學平衡流', '治療量 +25%'], ['A2', '溢額護盾', '最大 HP +12%'], ['A3', '回魔催化', '每回回魔 +3'], ['B1', '熵增毀滅流', '魔攻 +15%'], ['B2', '二次元素', '爆擊率 +6%'], ['B3', '容錯護航', '答錯保留傷害 +10%']]
};

const ITEMS = {
  hp: { icon: '🧪', nameZh: '紅水', nameEn: 'Red Potion', heal: 0.38, cost: 40 },
  mp: { icon: '🔷', nameZh: '藍水', nameEn: 'Blue Potion', heal: 0.40, cost: 45 },
  escape: { icon: '📜', nameZh: '脫出卷軸', nameEn: 'Escape Scroll', cost: 80 },
  revive: { icon: '✚', nameZh: '復活十字架', nameEn: 'Schrodinger Cross', cost: 15 }
};

const EQUIP_ICON = { weapon: '⚔️', armor: '🛡️', accessory: '💍' };
const CHAT_FILTER = ['仆街', '屌', '撚', '閪', '冚家', '垃圾', '白痴', 'on9', 'fuck', 'shit', 'bitch', 'idiot'];

const FALLBACK_QUIZ = [
  { subject: 'PHY', difficulty: 'NORMAL', q_zh: '自由落體運動中（忽略空氣阻力），物體的加速度如何變化？', q_en: 'In free fall (ignoring air resistance), how does acceleration change?', options_zh: ['保持約 9.81 m/s² 不變', '隨速度增加而變大', '在最高點為零', '與質量成正比'], options_en: ['Remains constant at ~9.81 m/s²', 'Increases with speed', 'Zero at highest point', 'Proportional to mass'], ans: 0, exp_zh: '重力加速度 g 與質量及瞬時速度無關。', exp_en: 'Gravitational acceleration g is constant near Earth.' },
  { subject: 'PHY', difficulty: 'NORMAL', q_zh: '光線由空氣進入玻璃時，下列哪個物理量保持不變？', q_en: 'When light travels from air into glass, which quantity stays unchanged?', options_zh: ['頻率 (Frequency)', '波速 (Speed)', '波長 (Wavelength)', '傳播方向'], options_en: ['Frequency', 'Wave speed', 'Wavelength', 'Direction'], ans: 0, exp_zh: '折射時波速與波長改變，但頻率由光源決定保持不變。', exp_en: 'Frequency depends only on the source.' },
  { subject: 'CHEM', difficulty: 'NORMAL', q_zh: '在焰色試驗中，鈉（Sodium）化合物會產生什麼顏色的火焰？', q_en: 'What flame colour do sodium compounds produce in a flame test?', options_zh: ['金黃色 (Golden yellow)', '淡紫色 (Lilac)', '磚紅色 (Brick-red)', '藍綠色 (Bluish-green)'], options_en: ['Golden yellow', 'Lilac', 'Brick-red', 'Bluish-green'], ans: 0, exp_zh: '鈉離子產生鮮明金黃色焰色；鉀為淡紫、鈣為磚紅、銅為藍綠。', exp_en: 'Na+ gives a golden yellow flame.' },
  { subject: 'CHEM', difficulty: 'NORMAL', q_zh: '在酸中加入酚酞（Phenolphthalein）指示劑會呈現什麼顏色？', q_en: 'What colour is phenolphthalein in an acidic solution?', options_zh: ['無色 (Colourless)', '粉紅色 (Pink)', '藍色 (Blue)', '黃色 (Yellow)'], options_en: ['Colourless', 'Pink', 'Blue', 'Yellow'], ans: 0, exp_zh: '酚酞在酸性及中性溶液中呈無色，在鹼性溶液中呈粉紅色。', exp_en: 'Phenolphthalein is colourless in acid and pink in alkali.' }
];

const ASSET_PATHS = {
  hero: './assets/sprites/hero-classes.png',
  mobs: './assets/sprites/science-mobs.png',
  bosses: './assets/sprites/science-bosses.png',
  tiles: './assets/sprites/zone-tiles.png'
};

function getChatTimestamp(c) {
  if (Number(c.ts) > 1e11) return Number(c.ts);
  if (typeof c.id === 'number' && c.id > 1e11) return c.id;
  const numFromStr = String(c.id || '').replace(/\D/g, '');
  if (numFromStr.length >= 13) return Number(numFromStr.slice(0, 13));
  return 0;
}

function formatChatTime(c) {
  const ts = getChatTimestamp(c);
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function chatKey(c) {
  const ts = getChatTimestamp(c);
  return `${c.name || ''}|${c.text || ''}|${ts ? Math.floor(ts / 2000) : (c.id || '')}`;
}

function mergeChats(...lists) {
  const map = new Map();
  lists.flat().forEach((c) => {
    if (!c || !c.text) return;
    const ts = getChatTimestamp(c);
    const normalized = { ...c, ts: ts || Date.now(), id: c.id || `m_${ts || Date.now()}` };
    const k = chatKey(normalized);
    if (!map.has(k)) map.set(k, normalized);
    else map.set(k, { ...map.get(k), ...normalized });
  });
  return [...map.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-200);
}

function loadInitialLocalChat() {
  try {
    const a = JSON.parse(localStorage.getItem('hoyu.chat') || '[]');
    const b = JSON.parse(localStorage.getItem('hoyu.chat.archive') || '[]');
    return mergeChats(a, b);
  } catch (e) { return []; }
}

const state = {
  lang: localStorage.getItem('hoyu.lang') || 'zh',
  sid: '',
  teacher: false,
  online: false,
  quizData: [...FALLBACK_QUIZ],
  player: null,
  selectedFloor: 1,
  view: 'town',
  activeFacility: 'dungeon',
  dungeon: null,
  pending: null,
  quizTimer: null,
  avatarDraftSource: null,
  avatarFilterMode: 'pixel28',
  chat: loadInitialLocalChat(),
  leaderboard: [],
  rosters: { phy: {}, chem: {}, lowerMap: {} },
  firebase: null,
  assets: {}
};

function preloadAssets() {
  Object.entries(ASSET_PATHS).forEach(([k, src]) => {
    const im = new Image();
    im.src = src;
    state.assets[k] = im;
  });
}

function t(key) { return I18N[state.lang]?.[key] || I18N.zh[key] || key; }
function tx(zh, en) { return state.lang === 'zh' ? zh : en; }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function rand(n) { return Math.floor(Math.random() * n); }
function pick(a) { return a[rand(a.length)]; }
function shuffle(a) { return [...a].sort(() => Math.random() - 0.5); }
function zoneFor(floor) { return ZONES.find((z) => floor >= z.min && floor <= z.max) || ZONES[0]; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function isDemoSid(sid) { return Boolean(DEMO_PRESETS[String(sid || '').toLowerCase()]); }

function hkWeek() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const jan1 = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const days = Math.floor((now - jan1) / 86400000);
  const wk = Math.ceil((days + jan1.getUTCDay() + 1) / 7);
  return `${now.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

function showToast(text, kind = 'loot') {
  const el = $('#lootToast');
  if (!el) return;
  el.textContent = text;
  el.className = `loot-toast ${kind} show`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

function floatText(x, y, text, kind = 'damage') {
  const c = $('#dungeonCanvas');
  const d = state.dungeon;
  if (!c || !d) return;
  const view = d.zoomOut ? 13 : 9;
  const half = (view - 1) / 2;
  const rect = c.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `float-number ${kind}`;
  el.textContent = text;
  const vx = x - (d.player.x - half), vy = y - (d.player.y - half);
  el.style.left = `${rect.left + (vx + 0.5) * (rect.width / view)}px`;
  el.style.top = `${rect.top + (vy + 0.32) * (rect.height / view)}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

function flashStage(kind = 'hit') {
  const el = document.querySelector('.dungeon-stage');
  if (!el) return;
  el.classList.remove('flash-hit', 'flash-crit', 'flash-loot');
  void el.offsetWidth;
  el.classList.add(`flash-${kind}`);
}

function nextExp(level) { return Math.floor(40 * Math.pow(level, 1.55) + 30 * level); }

function defaultRpg() {
  return {
    job: null, avatar: null, avatarBanned: false,
    prestige: 0, level: 1, exp: 0,
    unspentStatPoints: 0, unspentTalentPoints: 0,
    maxUnlockedFloor: 1, highestClearedFloor: 0,
    weeklyDiscountWeek: '', enrolledSubjects: ['PHY', 'CHEM'],
    baseStats: { hp: 100, mp: 30, str: 10, vit: 10, agi: 10, int: 10, spr: 10, luk: 10 },
    talents: { A1: 0, A2: 0, A3: 0, B1: 0, B2: 0, B3: 0 },
    unlockedSkills: [], equippedSkills: [null, null, null, null],
    equipment: { weapon: null, armor: null, accessory: null },
    inventory: [],
    belt: [{ kind: 'item', type: 'hp', qty: 2 }, { kind: 'item', type: 'mp', qty: 1 }, { kind: 'item', type: 'escape', qty: 1 }],
    statsRecord: { totalRuns: 0, bossKills: 0, quizCorrect: 0, quizTotal: 0 }
  };
}

function buildDemoAccount(demoKey) {
  const preset = DEMO_PRESETS[demoKey];
  const rpg = defaultRpg();
  rpg.job = preset.job;
  rpg.level = preset.level;
  rpg.baseStats = { ...JOBS[preset.job].stats };
  rpg.unspentStatPoints = (preset.level - 1) * 2;
  rpg.unspentTalentPoints = 2;
  rpg.maxUnlockedFloor = 30;
  rpg.highestClearedFloor = 25;
  const sks = SKILLS[preset.job].filter((_, idx) => preset.level >= (SKILL_UNLOCK_LV[idx + 1] || 1)).map((s) => s[0]);
  rpg.unlockedSkills = sks;
  rpg.equippedSkills = [sks[0] || null, sks[1] || null, sks[2] || null, sks[3] || null];
  return {
    studentId: demoKey, name: preset.name, class: 'DEMO', num: '',
    points: 999, totalPointsEarned: 999, gold: 1500, rpg
  };
}

function normalizeBelt(rawBelt) {
  if (!Array.isArray(rawBelt)) return defaultRpg().belt;
  return rawBelt.filter((x) => x && (x.kind === 'equip' || (x.type && (x.qty ?? 1) > 0))).slice(0, 8).map((x) => {
    if (x.kind === 'equip' || x.slot) return { ...x, kind: 'equip' };
    return { kind: 'item', type: x.type, qty: Number(x.qty) || 1 };
  });
}

function ensurePlayerShape(raw, sid) {
  const lower = String(sid || '').toLowerCase();
  if (!raw && DEMO_PRESETS[lower]) raw = buildDemoAccount(lower);
  const base = {
    studentId: sid,
    name: DEMO_PRESETS[lower]?.name || raw?.name || sid,
    class: raw?.class || '',
    num: raw?.num ?? '',
    cohort: raw?.cohort || '',
    lang: raw?.lang || state.lang,
    points: Number(raw?.points) || 0,
    totalPointsEarned: Number(raw?.totalPointsEarned) || 0,
    gold: Number(raw?.gold ?? 150),
    ...raw
  };
  const defRpg = defaultRpg();
  base.rpg = {
    ...defRpg,
    ...(raw?.rpg || {}),
    baseStats: { ...defRpg.baseStats, ...(raw?.rpg?.baseStats || {}) },
    talents: { ...defRpg.talents, ...(raw?.rpg?.talents || {}) },
    equipment: { ...defRpg.equipment, ...(raw?.rpg?.equipment || {}) },
    inventory: Array.isArray(raw?.rpg?.inventory) ? raw.rpg.inventory : [],
    belt: normalizeBelt(raw?.rpg?.belt),
    statsRecord: { ...defRpg.statsRecord, ...(raw?.rpg?.statsRecord || {}) }
  };
  if (!Array.isArray(base.rpg.equippedSkills) || base.rpg.equippedSkills.length !== 4) {
    const unlocked = Array.isArray(base.rpg.unlockedSkills) ? base.rpg.unlockedSkills : [];
    base.rpg.equippedSkills = [unlocked[0] || null, unlocked[1] || null, unlocked[2] || null, unlocked[3] || null];
  }
  if (DEMO_PRESETS[lower]) base.points = 999;
  return base;
}

function stats() {
  if (!state.player?.rpg) return { hp: 100, mp: 30, maxHp: 100, maxMp: 30, phyAtk: 20, magAtk: 20, phyDef: 10, magDef: 10, crit: 0.05, dodge: 0.03 };
  const p = state.player.rpg;
  const b = p.baseStats;
  const prestigeMult = 1 + (p.prestige || 0) * 0.1;
  const t = p.talents || {};
  const eq = p.equipment || {};
  const wMult = 1 + ((eq.weapon?.enhanceLv || 0) * 0.08);
  const aMult = 1 + ((eq.armor?.enhanceLv || 0) * 0.08);
  const accStats = eq.accessory?.stats || {};

  const wAtk = Math.round((eq.weapon?.stats?.atk || 0) * wMult) + (accStats.atk || 0);
  const aDef = Math.round((eq.armor?.stats?.def || 0) * aMult) + (accStats.def || 0);
  const aHp = Math.round((eq.armor?.stats?.hp || 0) * aMult) + (accStats.hp || 0);
  const aMp = accStats.mp || 0;

  const maxHp = Math.round((b.hp + (p.level - 1) * 6 + aHp) * prestigeMult * (1 + (t.A3 && p.job === 'WARRIOR' ? t.A3 * 0.12 : 0) + (t.A2 && p.job === 'MAGE' ? t.A2 * 0.12 : 0)));
  const maxMp = Math.round((b.mp + (p.level - 1) * 2.5 + aMp) * prestigeMult);
  const phyAtk = Math.round((b.str * 2.2 + 8 + wAtk) * prestigeMult * (1 + ((p.job !== 'MAGE' && t.B1) ? t.B1 * 0.12 : 0)));
  const magAtk = Math.round((b.int * 2.4 + 8 + wAtk) * prestigeMult * (1 + ((p.job === 'MAGE' && t.B1) ? t.B1 * 0.15 : 0)));
  const phyDef = Math.round((b.vit * 1.8 + aDef) * prestigeMult);
  const magDef = Math.round((b.spr * 1.8 + aDef) * prestigeMult);
  const crit = Math.min(0.55, 0.05 + b.luk * 0.004 + ((t.B3 && p.job === 'WARRIOR') || (t.B3 && p.job === 'RANGER') || (t.B2 && p.job === 'MAGE') ? 0.06 : 0));
  const dodge = Math.min(0.45, b.agi * 0.0035 + (p.job === 'RANGER' && t.A3 ? t.A3 * 0.05 : 0));

  return { ...b, maxHp, maxMp, phyAtk, magAtk, phyDef, magDef, crit, dodge };
}

function applyStatPoint(k) {
  const p = state.player?.rpg;
  if (!p || p.unspentStatPoints <= 0) return false;
  const oldMaxHp = stats().maxHp;
  const oldMaxMp = stats().maxMp;
  p.baseStats[k] = (p.baseStats[k] || 0) + (STAT_GAIN[k] || 1);
  p.unspentStatPoints--;
  const newSt = stats();
  if (newSt.maxHp > oldMaxHp) p.hp = Math.min(newSt.maxHp, (p.hp ?? oldMaxHp) + (newSt.maxHp - oldMaxHp));
  if (newSt.maxMp > oldMaxMp) p.mp = Math.min(newSt.maxMp, (p.mp ?? oldMaxMp) + (newSt.maxMp - oldMaxMp));
  saveLocal();
  return true;
}

function equipSummary(item) {
  if (!item) return tx('未裝備', 'None');
  const s = item.stats || {};
  const parts = [];
  if (s.atk) parts.push(`攻+${Math.round(s.atk * (1 + (item.enhanceLv || 0) * 0.08))}`);
  if (s.def) parts.push(`防+${Math.round(s.def * (1 + (item.enhanceLv || 0) * 0.08))}`);
  if (s.hp) parts.push(`HP+${Math.round(s.hp * (1 + (item.enhanceLv || 0) * 0.08))}`);
  if (s.mp) parts.push(`MP+${s.mp}`);
  return `${item.name}${item.enhanceLv ? ` +${item.enhanceLv}` : ''} (${parts.join(' / ')})`;
}

function renderAvatarHtml(avatarData, jobCode, cls = 'mini-avatar') {
  if (avatarData && String(avatarData).startsWith('data:image/')) {
    return `<img class="${cls}" src="${avatarData}" alt="avatar" />`;
  }
  const icon = (jobCode && JOBS[jobCode]?.icon) || '⚗️';
  return `<span class="${cls}">${icon}</span>`;
}

function saveLocal() {
  if (!state.player || !state.sid) return;
  localStorage.setItem(`hoyu.player.${state.sid}`, JSON.stringify(state.player));
}

function persistChatLocal() {
  localStorage.setItem('hoyu.chat', JSON.stringify(state.chat.slice(-200)));
  localStorage.setItem('hoyu.chat.archive', JSON.stringify(state.chat.slice(-200)));
}

async function syncChatToFirestore() {
  if (!state.firebase?.gameDb || !state.firebase?.setDoc) return;
  try {
    const { doc, setDoc, gameDb } = state.firebase;
    await setDoc(doc(gameDb, 'meta', 'rpgChat'), {
      messages: state.chat.slice(-200),
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (e) {}
}

async function cloudSave() {
  saveLocal();
  if (!state.online || !state.firebase?.gameDb || state.teacher || isDemoSid(state.sid)) return;
  try {
    const { doc, setDoc } = state.firebase;
    const p = state.player;
    await setDoc(doc(state.firebase.gameDb, 'players', p.studentId), {
      studentId: p.studentId,
      name: p.name || '',
      class: p.class || '',
      num: p.num ?? '',
      cohort: p.cohort || '',
      lang: p.lang || state.lang,
      points: Number(p.points) || 0,
      gold: Number(p.gold) || 0,
      rpg: p.rpg,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    if (state.firebase.rtdb && state.firebase.rtdbRef && state.firebase.rtdbSet) {
      await state.firebase.rtdbSet(state.firebase.rtdbRef(state.firebase.rtdb, `leaderboard/${p.studentId}`), {
        sid: p.studentId, name: p.name || p.studentId, class: p.class || '',
        job: p.rpg.job || 'NOVICE', level: p.rpg.level || 1,
        prestige: p.rpg.prestige || 0, floor: p.rpg.highestClearedFloor || 0,
        avatar: p.rpg.avatar || null,
        updatedAt: Date.now()
      });
    }
  } catch (e) { console.warn('Cloud save warning:', e.message); }
}

async function setupFirebase() {
  const badge = $('#connectionBadge');
  try {
    const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js');
    const { getFirestore, doc, getDoc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js');

    const getOrInit = (cfg, name) => getApps().find((a) => a.name === name) || initializeApp(cfg, name);
    const phyApp = getOrInit(PHY_CONFIG, 'hoyuPhysics');
    const chemApp = getOrInit(CHEM_CONFIG, 'hoyuChem');
    const phyDb = getFirestore(phyApp);
    const chemDb = getFirestore(chemApp);

    const loadRoster = async (db, key) => {
      try {
        const snap = await getDoc(doc(db, 'meta', 'studentRoster'));
        if (snap.exists()) {
          const map = snap.data()?.students || {};
          state.rosters[key] = map;
          Object.keys(map).forEach((id) => { state.rosters.lowerMap[id.toLowerCase()] = id; });
        }
      } catch (e) {}
    };
    await Promise.all([loadRoster(phyDb, 'phy'), loadRoster(chemDb, 'chem')]);

    let hubCfg = null;
    for (const db of [phyDb, chemDb]) {
      try {
        const snap = await getDoc(doc(db, 'meta', 'gameHubConfig'));
        if (snap.exists()) {
          const d = snap.data() || {};
          const candidate = d.config?.projectId ? d.config : (d.projectId ? d : null);
          if (candidate?.projectId && candidate?.apiKey) { hubCfg = candidate; break; }
        }
      } catch (e) {}
    }

    let gameDb = null, rtdb = null, rtdbRef = null, rtdbPush = null, rtdbSet = null, rtdbRemove = null;
    if (hubCfg) {
      const hubApp = getOrInit({ ...hubCfg, databaseURL: hubCfg.databaseURL || DEFAULT_RTDB_URL }, 'hoyuGameHub');
      gameDb = getFirestore(hubApp);

      try {
        const chatSnap = await getDoc(doc(gameDb, 'meta', 'rpgChat'));
        const fsMsgs = chatSnap.exists() ? (chatSnap.data()?.messages || []) : [];
        const beforeCount = fsMsgs.length;
        state.chat = mergeChats(state.chat, fsMsgs);
        persistChatLocal();
        renderSideChat();
        if (state.chat.length > beforeCount) {
          await setDoc(doc(gameDb, 'meta', 'rpgChat'), { messages: state.chat, updatedAt: new Date().toISOString() }, { merge: true });
        }
      } catch (e) {}

      try {
        const dbMod = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js');
        rtdb = dbMod.getDatabase(hubApp, hubCfg.databaseURL || DEFAULT_RTDB_URL);
        rtdbRef = dbMod.ref; rtdbPush = dbMod.push; rtdbSet = dbMod.set; rtdbRemove = dbMod.remove;

        dbMod.onValue(dbMod.query(dbMod.ref(rtdb, 'lobbyChat/messages'), dbMod.limitToLast(200)), (snap) => {
          const val = snap.val() || {};
          const rtdbList = Object.entries(val).map(([id, v]) => ({ id, ...v }));
          state.chat = mergeChats(state.chat, rtdbList);
          persistChatLocal();
          renderSideChat();
          if (state.view === 'town' && state.activeFacility === 'tavern') renderTavern($('#townPanel'));
        });
        dbMod.onValue(dbMod.ref(rtdb, 'leaderboard'), (snap) => {
          const val = snap.val() || {};
          state.leaderboard = Object.values(val).sort((a, b) => (b.prestige - a.prestige) || (b.floor - a.floor) || (b.level - a.level));
          if (state.view === 'town' && state.activeFacility === 'tavern') renderTavern($('#townPanel'));
        });
      } catch (rtdbErr) {}
    }

    state.firebase = { phyDb, chemDb, gameDb, rtdb, doc, getDoc, setDoc, rtdbRef, rtdbPush, rtdbSet, rtdbRemove };
    state.online = Boolean(gameDb || phyDb);
    if (badge) {
      badge.textContent = gameDb ? 'FIREBASE READY' : 'FIREBASE (NO HUB)';
      badge.classList.remove('offline');
      badge.classList.add('online');
    }
  } catch (e) {
    if (badge) badge.textContent = 'LOCAL MODE';
  }
}

async function loadQuiz() {
  try {
    const res = await fetch('./battleQuiz.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length) state.quizData = data;
    }
  } catch (e) {}
}

function updateI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  if ($('#langToggle')) $('#langToggle').textContent = state.lang === 'zh' ? 'EN' : '中';
  if ($('#loginLang')) $('#loginLang').value = state.lang;
}

function setNotice(msg, kind = '') {
  const el = $('#loginNotice');
  if (!el) return;
  el.textContent = msg;
  el.style.color = kind === 'good' ? '#7cf29a' : '#ff7bb0';
}

function showScreen(id) {
  ['loginScreen', 'gameScreen'].forEach((x) => $('#' + x)?.classList.add('hidden'));
  $('#' + id)?.classList.remove('hidden');
}

function showTown() {
  showScreen('gameScreen');
  $('#townView')?.classList.remove('hidden');
  $('#dungeonView')?.classList.add('hidden');
  closeModals();
  state.view = 'town';
  renderAll();
}

function enterDungeonView() {
  showScreen('gameScreen');
  $('#townView')?.classList.add('hidden');
  $('#dungeonView')?.classList.remove('hidden');
  state.view = 'dungeon';
  ensureAttackButtonUI();
  renderAll();
  renderDungeon();
}

// 在觸控十字鍵旁注入「🎯 普攻 (F)」按鈕，方便弓手與法師一鍵遠程普攻
function ensureAttackButtonUI() {
  const tc = $('.touch-controls');
  if (!tc || $('#rangedAtkBtn')) return;
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;justify-content:center';
  wrap.innerHTML = `<button id="rangedAtkBtn" class="primary-button atk-main-btn" style="min-height:54px;padding:8px 14px">🎯 普攻 (F)<br/><small id="rangedAtkHint" style="font-weight:400;font-size:11px">自動鎖定射程</small></button>`;
  tc.insertBefore(wrap, $('#skillPad'));
  $('#rangedAtkBtn')?.addEventListener('click', () => triggerActiveNormalAttack());
}

function loginDemoByKey(demoKey) {
  state.teacher = false;
  state.dungeon = null;
  state.sid = demoKey;
  const saved = localStorage.getItem(`hoyu.player.${demoKey}`);
  state.player = ensurePlayerShape(saved ? JSON.parse(saved) : buildDemoAccount(demoKey), demoKey);
  const st = stats();
  state.player.rpg.hp = st.maxHp;
  state.player.rpg.mp = st.maxMp;
  saveLocal();
  showTown();
  showToast(tx(`已切換至 ${DEMO_PRESETS[demoKey].name}`, `Switched to ${demoKey}`), 'loot');
}

async function login() {
  const rawSid = ($('#studentIdInput')?.value.trim() || '');
  const pin = ($('#pinInput')?.value.trim() || '');
  state.lang = $('#loginLang')?.value || state.lang;
  localStorage.setItem('hoyu.lang', state.lang);
  updateI18n();

  if (!rawSid) { setNotice(tx('請輸入學號（或輸入 demo / demo1 / demo2 測試三職業）', 'Enter Student ID or demo / demo1 / demo2')); return; }

  const lowerSid = rawSid.toLowerCase();
  if (DEMO_PRESETS[lowerSid]) {
    loginDemoByKey(lowerSid);
    return;
  }

  if (!state.online || !state.firebase) {
    setNotice(tx('正在連接雲端資料庫，請稍候 2 秒再試。', 'Connecting to Firebase, please retry.'));
    return;
  }

  setNotice(tx('正在驗證學號與 PIN…', 'Verifying Student ID & PIN...'), 'good');
  const { phyDb, chemDb, gameDb, doc, getDoc } = state.firebase;
  const exactSid = state.rosters.lowerMap[lowerSid] || rawSid;

  let stuDoc = null;
  const subjects = [];
  if (state.rosters.phy[exactSid]) subjects.push('PHY');
  if (state.rosters.chem[exactSid]) subjects.push('CHEM');

  for (const [subCode, db] of [['PHY', phyDb], ['CHEM', chemDb]]) {
    try {
      const snap = await getDoc(doc(db, 'students', exactSid));
      if (snap.exists()) {
        const d = snap.data() || {};
        if (!subjects.includes(subCode) && d.active !== false) subjects.push(subCode);
        if (!stuDoc || (d.pin && !stuDoc.pin)) stuDoc = { ...d, id: snap.id };
      }
    } catch (e) {}
  }

  if (!stuDoc) { setNotice(tx(`找不到學號「${rawSid}」，請檢查輸入。`, `Student ID "${rawSid}" not found.`)); return; }
  const realPin = stuDoc.pin != null ? String(stuDoc.pin).trim() : '';
  if (!realPin) { setNotice(tx('你尚未設定 PIN，請先到物理或化學自習平台設定 4 位 PIN！', 'Please set up your PIN on the Physics/Chemistry portal first!')); return; }
  if (pin !== realPin) { setNotice(tx('PIN 碼不正確，請重新輸入。', 'Incorrect PIN.')); return; }

  let cloudData = null;
  if (gameDb) {
    try {
      const pSnap = await getDoc(doc(gameDb, 'players', exactSid));
      if (pSnap.exists()) cloudData = pSnap.data();
    } catch (e) {}
  }

  state.teacher = false;
  state.dungeon = null;
  state.sid = exactSid;
  localStorage.setItem('hoyu.lastSid', exactSid);
  state.player = ensurePlayerShape({
    ...cloudData,
    studentId: exactSid,
    name: stuDoc.name || cloudData?.name || exactSid,
    class: stuDoc.class || cloudData?.class || '',
    num: stuDoc.num ?? cloudData?.num ?? '',
    cohort: stuDoc.cohort || cloudData?.cohort || ''
  }, exactSid);
  state.player.rpg.enrolledSubjects = subjects.length ? subjects : ['PHY', 'CHEM'];
  state.selectedFloor = state.player.rpg.maxUnlockedFloor || 1;

  const st = stats();
  state.player.rpg.hp = st.maxHp;
  state.player.rpg.mp = st.maxMp;
  await cloudSave();
  showTown();
}

function teacherLogin() {
  const pass = prompt(tx('輸入教師管理碼（預設 hoyu_sci_admin_2026）：', 'Enter teacher admin code:'));
  if (!pass) return;
  if (pass === (localStorage.getItem('hoyu.admin') || ADMIN_DEFAULT)) {
    state.teacher = true;
    state.dungeon = null;
    state.sid = 'teacher_preview';
    state.player = ensurePlayerShape({ name: '教師預覽', points: 999, gold: 5000 }, 'teacher_preview');
    state.player.rpg.job = 'MAGE';
    state.player.rpg.level = 30;
    state.player.rpg.unspentStatPoints = 12;
    state.player.rpg.maxUnlockedFloor = 100;
    state.player.rpg.unlockedSkills = SKILLS.MAGE.map((s) => s[0]);
    state.player.rpg.equippedSkills = SKILLS.MAGE.slice(0, 4).map((s) => s[0]);
    const st = stats();
    state.player.rpg.hp = st.maxHp;
    state.player.rpg.mp = st.maxMp;
    showTown();
    showToast(tx('已進入教師管理模式（可重置學生頭像與刪留言）', 'Teacher Admin Mode Active'), 'loot');
  } else {
    alert(tx('管理碼不正確', 'Invalid admin code'));
  }
}

function log(msg, kind = '') {
  const box = $('#battleLog');
  if (!box) return;
  const p = document.createElement('p');
  p.className = kind;
  p.textContent = msg;
  box.prepend(p);
  while (box.children.length > 30) box.lastChild.remove();
}

function ensureCustomModal() {
  let card = $('#customModal');
  if (!card) {
    card = document.createElement('div');
    card.id = 'customModal';
    card.className = 'custom-modal-card panel hidden';
    $('#modalLayer')?.appendChild(card);
  }
  return card;
}

function openCustomModal(html) {
  const card = ensureCustomModal();
  $('#modalLayer')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  card.classList.remove('hidden');
  card.innerHTML = html;
}

function showStory(title, text) {
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#storyModal')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#storyTitle').textContent = title;
  $('#storyText').textContent = text;
}

function openConfirm(title, text, onYes, onNo = null) {
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#confirmModal')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  state.confirmYes = onYes;
  state.confirmNo = onNo;
}

function closeModals() {
  $('#modalLayer')?.classList.add('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#customModal')?.classList.add('hidden');
}

// ==================== 頭像上傳 + 16-bit 像素風濾鏡 + 教師重置 ====================
function processAvatarCanvas(img, mode = 'pixel28') {
  const out = document.createElement('canvas');
  out.width = 96; out.height = 96;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;

  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2);
  const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2);

  if (mode === 'clean') {
    octx.imageSmoothingEnabled = true;
    octx.drawImage(img, sx, sy, side, side, 0, 0, 96, 96);
  } else {
    const pxGrid = mode === 'pixel20' ? 20 : 32;
    const tiny = document.createElement('canvas');
    tiny.width = pxGrid; tiny.height = pxGrid;
    const tctx = tiny.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(img, sx, sy, side, side, 0, 0, pxGrid, pxGrid);

    // 16-bit RPG 調色盤色階量化（令相片一秒變成復古像素畫！）
    const idata = tctx.getImageData(0, 0, pxGrid, pxGrid);
    const d = idata.data;
    const step = mode === 'pixel20' ? 42 : 32;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.round((d[i] * 1.08) / step) * step);
      d[i + 1] = Math.min(255, Math.round((d[i + 1] * 1.08) / step) * step);
      d[i + 2] = Math.min(255, Math.round((d[i + 2] * 1.08) / step) * step);
    }
    tctx.putImageData(idata, 0, 0);
    octx.imageSmoothingEnabled = false;
    octx.drawImage(tiny, 0, 0, pxGrid, pxGrid, 0, 0, 96, 96);
  }

  let url = out.toDataURL('image/webp', 0.82);
  if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/jpeg', 0.84);
  return url;
}

function openAvatarModal() {
  if (!state.player?.rpg) return;
  if (state.player.rpg.avatarBanned && !state.teacher) {
    alert(tx('你的自訂頭像功能已被教師鎖定，目前只能使用預設職業圖示。', 'Custom avatar has been disabled by teacher.'));
    return;
  }
  const cur = state.player.rpg.avatar;
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">PIXEL AVATAR STUDIO</span><h3>📷 上傳頭像與像素風濾鏡</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:12px 0">
      <div id="avatarPreviewBox" style="width:96px;height:96px;border:3px solid #50e0e1;border-radius:8px;overflow:hidden;background:#071522;display:flex;align-items:center;justify-content:center;font-size:42px">
        ${cur ? `<img src="${cur}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated"/>` : (JOBS[state.player.rpg.job]?.icon || '⚗️')}
      </div>
      <div style="flex:1;min-width:220px">
        <input type="file" id="avatarFileInput" accept="image/*" style="margin-bottom:10px;max-width:100%" />
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="ghost-button avatar-mode-btn ${state.avatarFilterMode === 'pixel28' ? 'active' : ''}" data-mode="pixel28">👾 32px 精細像素</button>
          <button class="ghost-button avatar-mode-btn ${state.avatarFilterMode === 'pixel20' ? 'active' : ''}" data-mode="pixel20">🕹️ 20px 復古點陣</button>
          <button class="ghost-button avatar-mode-btn ${state.avatarFilterMode === 'clean' ? 'active' : ''}" data-mode="clean">✨ 原圖清晰</button>
        </div>
        <p class="muted" style="font-size:11px;margin:8px 0 0">系統會自動置中裁切正方形並極致壓縮，請勿上傳不雅或他人惡搞相片（教師可隨時一鍵重置並封鎖）。</p>
      </div>
    </div>
    <div class="action-row" style="margin-top:12px">
      <button class="primary-button" id="saveAvatarBtn">💾 儲存頭像</button>
      <button class="ghost-button danger-btn" id="clearOwnAvatarBtn">恢復預設職業圖示</button>
    </div>
  `);

  const fileInp = $('#avatarFileInput');
  fileInp?.addEventListener('change', (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const im = new Image();
      im.onload = () => {
        state.avatarDraftSource = im;
        const dataUrl = processAvatarCanvas(im, state.avatarFilterMode);
        $('#avatarPreviewBox').innerHTML = `<img id="draftAvatarImg" src="${dataUrl}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated"/>`;
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function teacherResetStudentAvatar(targetSid, lockUpload = false) {
  if (!state.teacher || !targetSid) return;
  const exactSid = state.rosters.lowerMap[targetSid.trim().toLowerCase()] || targetSid.trim();

  // 1. 清除 Firestore 該學生的頭像與設定封鎖狀態
  if (state.firebase?.gameDb && state.firebase?.setDoc) {
    try {
      const { doc, setDoc, gameDb } = state.firebase;
      await setDoc(doc(gameDb, 'players', exactSid), {
        rpg: { avatar: null, avatarBanned: lockUpload }
      }, { merge: true });
    } catch (e) {}
  }
  // 2. 清除 RTDB 英雄榜頭像
  if (state.firebase?.rtdb && state.firebase?.rtdbSet) {
    try {
      await state.firebase.rtdbSet(state.firebase.rtdbRef(state.firebase.rtdb, `leaderboard/${exactSid}/avatar`), null);
    } catch (e) {}
  }
  // 3. 清除留言板紀錄內的該生頭像
  state.chat = state.chat.map((c) => (c.sid === exactSid ? { ...c, avatar: null } : c));
  persistChatLocal();
  await syncChatToFirestore();

  showToast(`已重置 ${exactSid} 的頭像${lockUpload ? '並禁止其再上傳' : ''}！`, 'loot');
  renderAll();
}

// ==================== 角色管理頁（含刪除角色重練 & Demo 快速切換） ====================
function renderCharacterManager(panel) {
  const p = state.player.rpg;
  const rec = p.statsRecord || {};
  const acc = rec.quizTotal ? Math.round((rec.quizCorrect / rec.quizTotal) * 100) : 0;
  const showDemoSwitcher = state.teacher || isDemoSid(state.sid);

  panel.innerHTML = `
    <div class="section-heading">
      <div><span class="eyebrow">CHARACTER MANAGEMENT</span><h2>👤 角色檔案與管理中心</h2></div>
      <span class="status-pill online">ID: ${escapeHtml(state.sid)}</span>
    </div>
    <div class="town-card-grid">
      <article class="feature-card">
        <h3>🪪 冒險者頭像與生涯紀錄</h3>
        <div style="display:flex;gap:14px;align-items:center;margin:10px 0">
          <div style="width:72px;height:72px;border:2px solid #50e0e1;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:34px;background:#071522">
            ${p.avatar ? `<img src="${p.avatar}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated"/>` : (JOBS[p.job]?.icon || '⚗️')}
          </div>
          <div>
            <b>${escapeHtml(state.player.name)}</b> (${p.job ? JOBS[p.job].zh : '未創角'} LV.${p.level})<br/>
            <small class="muted">最高樓層：${p.highestClearedFloor || 0}F ｜ 探險局數：${rec.totalRuns || 0}<br/>首領擊破：${rec.bossKills || 0} ｜ 理科秒答準確率：${acc}% (${rec.quizCorrect || 0}/${rec.quizTotal || 0})</small>
          </div>
        </div>
        <div class="action-row">
          <button class="primary-button" id="openAvatarStudioBtn">📷 上傳／像素濾鏡頭像</button>
          <button class="ghost-button" data-facility="loadout">⚡ 前往配點與技能</button>
        </div>
      </article>

      <article class="feature-card">
        <h3>♻️ 刪除角色重練（保留自習積分）</h3>
        <p>想轉玩其他理科職業或重新分配流派？刪除角色後會將<b>等級重置回 LV 1、清空裝備與金幣回初始狀態並重新選擇職業</b>；但你在自習平台辛苦賺取的 <b>${state.player.points} P 積分會 100% 保留</b>！</p>
        <div class="action-row">
          <button class="ghost-button danger-btn" id="deleteRebuildCharBtn">🗑️ 刪除此角色重練</button>
          <button class="ghost-button" id="logoutSwitchBtn">🚪 登出切換帳號</button>
        </div>
      </article>

      ${showDemoSwitcher ? `
      <article class="feature-card">
        <h3>🧪 測試專用：一鍵切換三大職業試玩號</h3>
        <p>方便即時測試戰士近戰、弓手 1–3 格距離增傷、以及法師魔力普攻 vs 法杖近攻：</p>
        <div class="action-row">
          <button class="ghost-button switch-demo-btn" data-demo="demo">⚙️ demo (LV25 戰士)</button>
          <button class="ghost-button switch-demo-btn" data-demo="demo1">🏹 demo1 (LV25 弓手)</button>
          <button class="ghost-button switch-demo-btn" data-demo="demo2">⚗️ demo2 (LV25 法師)</button>
        </div>
      </article>` : ''}

      ${state.teacher ? `
      <article class="feature-card">
        <h3>👨‍🏫 教師頭像管理台</h3>
        <p>輸入學生學號（如 s23070012）即可強制重置其不當頭像，或禁止其再次上傳：</p>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <input id="adminTargetSid" placeholder="輸入學號 s23..." style="background:#071522;border:1px solid #2a506d;color:#fff;padding:7px" />
          <button class="ghost-button" id="adminResetAvatarBtn">🧹 重置頭像</button>
          <button class="ghost-button danger-btn" id="adminBanAvatarBtn">🚫 重置並禁止上傳</button>
        </div>
      </article>` : ''}
    </div>
  `;
}

async function deleteAndRebuildCharacter() {
  openConfirm(
    tx('⚠️ 確定刪除角色重練？', 'Delete & Rebuild Character?'),
    tx(`確定要刪除目前的 LV.${state.player.rpg.level} 角色重頭開始嗎？（你的自習積分 ${state.player.points} P 會安全保留，但等級、配點、裝備與樓層進度將歸零重選職業！）`, 'Your Points will be kept, but level, stats and gear will be reset to LV 1. Proceed?'),
    async () => {
      const keepSubs = state.player.rpg.enrolledSubjects || ['PHY', 'CHEM'];
      const keepAvatar = state.player.rpg.avatar || null;
      const keepBan = Boolean(state.player.rpg.avatarBanned);
      const keepDiscount = state.player.rpg.weeklyDiscountWeek || '';

      state.dungeon = null;
      state.player.gold = 150;
      state.player.rpg = defaultRpg();
      state.player.rpg.enrolledSubjects = keepSubs;
      state.player.rpg.avatar = keepAvatar;
      state.player.rpg.avatarBanned = keepBan;
      state.player.rpg.weeklyDiscountWeek = keepDiscount;
      state.activeFacility = 'dungeon';
      await cloudSave();
      showTown();
      showToast(tx('♻️ 角色已重置！請重新選擇你的理科職業！', 'Character reset! Choose your new class!'), 'loot');
    }
  );
}

// ==================== 迷宮即時配點（含 HP+12 / MP+4）與換裝彈窗 ====================
function openQuickStatModal() {
  if (!state.player?.rpg) return;
  const p = state.player.rpg;
  const st = stats();
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">IN-DUNGEON STATS</span><h3>📊 即時配點（可用點數：${p.unspentStatPoints}）</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <p class="muted" style="font-size:12px;margin:0 0 8px">HP ${st.maxHp} ｜ MP ${st.maxMp} ｜ 物攻 ${st.phyAtk} ｜ 魔攻 ${st.magAtk} ｜ 物防 ${st.phyDef} ｜ 魔防 ${st.magDef}</p>
    <div class="stat-grid">
      ${STAT_META.map(([k, lbl]) => `
        <div class="stat-line">
          <span><small style="color:#8daac1;display:block">${lbl}</small><b>${p.baseStats[k]}</b></span>
          <button class="primary-button modal-add-stat" data-stat="${k}" ${p.unspentStatPoints > 0 ? '' : 'disabled'}>+${STAT_GAIN[k]}</button>
        </div>
      `).join('')}
    </div>
  `);
}

function openQuickEquipModal() {
  if (!state.player?.rpg) return;
  const p = state.player.rpg;
  const eq = p.equipment || {};
  const beltEquips = (p.belt || []).map((b, idx) => (b?.kind === 'equip' ? { item: b, source: 'belt', idx } : null)).filter(Boolean);
  const invEquips = (p.inventory || []).map((item, idx) => (item?.slot ? { item, source: 'inv', idx } : null)).filter(Boolean);
  const allEquips = [...beltEquips, ...invEquips];

  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">EQUIPMENT & BELT</span><h3>🎒 身上裝備與腰帶戰利品</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div>
      <div class="equip-row"><span>⚔️ 武器：<b>${escapeHtml(equipSummary(eq.weapon))}</b></span></div>
      <div class="equip-row"><span>🛡️ 防具：<b>${escapeHtml(equipSummary(eq.armor))}</b></span></div>
      <div class="equip-row"><span>💍 飾品：<b>${escapeHtml(equipSummary(eq.accessory))}</b></span></div>
    </div>
    <h4 style="margin:14px 0 6px;color:#50e0e1">📦 可穿戴裝備（腰帶拾獲 ／ 隨身備用）</h4>
    ${allEquips.length ? allEquips.map(({ item, source, idx }) => `
      <div class="equip-row">
        <div>
          <b>${EQUIP_ICON[item.slot] || '📦'} ${escapeHtml(equipSummary(item))}</b>
          <small style="display:block;color:#8daac1">${source === 'belt' ? '📍 位於本局腰帶格' : '🏠 位於倉庫備用欄'}</small>
        </div>
        <div style="display:flex;gap:6px">
          <button class="primary-button equip-from-bag" data-source="${source}" data-idx="${idx}">穿戴</button>
          <button class="ghost-button drop-from-bag" data-source="${source}" data-idx="${idx}">丟棄</button>
        </div>
      </div>
    `).join('') : '<p class="muted">目前腰帶與背包沒有備用裝備。打倒怪物或首領拾獲的裝備會顯示於此！</p>'}
  `);
}

function equipFromSource(source, idx) {
  const p = state.player.rpg;
  const list = source === 'belt' ? p.belt : p.inventory;
  const picked = list?.[idx];
  if (!picked || !picked.slot) return;

  const prevMaxHp = stats().maxHp;
  const oldEquipped = p.equipment[picked.slot] || null;
  const cleanNew = { ...picked };
  delete cleanNew.lootedInRun;
  p.equipment[picked.slot] = cleanNew;

  if (oldEquipped) list[idx] = source === 'belt' ? { ...oldEquipped, kind: 'equip' } : oldEquipped;
  else list.splice(idx, 1);

  const newSt = stats();
  if (newSt.maxHp > prevMaxHp) p.hp = Math.min(newSt.maxHp, (p.hp ?? prevMaxHp) + (newSt.maxHp - prevMaxHp));
  else p.hp = Math.min(newSt.maxHp, p.hp ?? newSt.maxHp);

  saveLocal();
  renderAll();
  if (state.view === 'dungeon') renderDungeon();
  showToast(tx(`⚡ 已裝備：${cleanNew.name}`, `Equipped ${cleanNew.name}!`), 'loot');
}

function renderAll() {
  if (!state.player) return;
  const p = state.player.rpg;
  const st = stats();
  p.hp = Math.min(st.maxHp, p.hp ?? st.maxHp);
  p.mp = Math.min(st.maxMp, p.mp ?? st.maxMp);

  const avEl = $('#playerAvatar');
  if (avEl) {
    avEl.title = tx('點擊上傳或更換像素頭像', 'Click to customize pixel avatar');
    avEl.innerHTML = p.avatar && String(p.avatar).startsWith('data:image/')
      ? `<img src="${p.avatar}" alt="avatar" />`
      : (p.job ? JOBS[p.job].icon : '⚗️');
  }

  $('#playerName').textContent = `${state.player.class ? state.player.class + ' ' : ''}${state.player.name}` + (p.prestige ? ' ' + '⭐'.repeat(Math.min(5, p.prestige)) : '');
  $('#playerMeta').textContent = p.job ? `LV ${p.level} ${tx(JOBS[p.job].zh, JOBS[p.job].en)} [${(p.enrolledSubjects || []).join('+')}]` : tx('LV 1 未選擇職業', 'LV 1 Unassigned');
  $('#hpText').textContent = `${Math.max(0, Math.round(p.hp))} / ${st.maxHp}`;
  $('#mpText').textContent = `${Math.max(0, Math.round(p.mp))} / ${st.maxMp}`;
  $('#hpBar').style.width = `${Math.max(0, Math.min(100, (p.hp / st.maxHp) * 100))}%`;
  $('#mpBar').style.width = `${Math.max(0, Math.min(100, (p.mp / st.maxMp) * 100))}%`;
  $('#expText').textContent = `${p.exp} / ${nextExp(p.level)}`;
  $('#goldText').textContent = state.player.gold;
  $('#pointsText').textContent = `${state.player.points} P`;

  const atkHint = $('#rangedAtkHint');
  if (atkHint && p.job) {
    atkHint.textContent = p.job === 'WARRIOR' ? '近戰 1格 (110%物攻)' : p.job === 'RANGER' ? '1-3格光箭 (越遠越痛)' : '1-3格魔彈 (魔力成正比)';
  }

  $$('.facility').forEach((btn) => btn.classList.toggle('active', btn.dataset.facility === state.activeFacility));
  if (state.view === 'town') {
    const panel = $('#townPanel');
    if (panel) {
      if (state.activeFacility === 'characters') renderCharacterManager(panel);
      else if (state.activeFacility === 'loadout') renderLoadout(panel);
      else if (state.activeFacility === 'shop') renderShop(panel);
      else if (state.activeFacility === 'tavern') renderTavern(panel);
      else renderDungeonGate(panel);
    }
  }
  skillButtons();
  renderBelt();
  renderSideChat();
}

function renderDungeonGate(panel) {
  const p = state.player.rpg;
  if (!p.job) {
    panel.innerHTML = `<div class="section-heading"><div><span class="eyebrow">CHOOSE YOUR MAJOR</span><h2>🎓 ${tx('選擇你的理科職業', 'Choose Your Science Class')}</h2></div></div>
      <div class="town-card-grid">${Object.entries(JOBS).map(([id, j]) => `
        <article class="feature-card">
          <h3>${j.icon} ${tx(j.zh, j.en)}</h3>
          <p>HP ${j.stats.hp} ｜ MP ${j.stats.mp}<br/>${id === 'WARRIOR' ? '近戰 1 格高防重擊、慣性護盾與大範圍吸怪' : id === 'RANGER' ? '1–3 格遠程光箭（越遠傷害越高）、高閃避與電磁麻痺' : '1–3 格魔力普攻（近遠皆可發射）＋ 貼身力量杖擊 ＋ 範圍元素魔法'}</p>
          <div class="action-row"><button class="primary-button choose-job" data-job="${id}">${tx('選擇此職業', 'Select Class')}</button></div>
        </article>`).join('')}</div>`;
    return;
  }

  const maxF = p.maxUnlockedFloor || 1;
  const checkpoints = [1];
  for (let f = 5; f <= maxF; f += 5) checkpoints.push(f);
  if (!checkpoints.includes(state.selectedFloor)) state.selectedFloor = checkpoints[checkpoints.length - 1];

  const discount = p.weeklyDiscountWeek !== hkWeek();
  const cost = (state.teacher || isDemoSid(state.sid)) ? 0 : (discount ? 5 : 10);

  panel.innerHTML = `<div class="section-heading"><div><span class="eyebrow">EXPEDITION GATE</span><h2>⛩️ ${tx('進入百層迷宮', 'Enter Dungeon')}</h2></div>
    <span class="status-pill ${discount ? 'online' : 'offline'}">${cost === 0 ? '測試／教師免積分' : (discount ? '🎁 本週首局半價 5 P' : '常規入場 10 P')}</span></div>
    <div class="town-card-grid">
      <article class="feature-card">
        <h3>🧭 ${tx('選擇出發樓層（每 5 層存檔點）', 'Select Checkpoint Floor')}</h3>
        <p>${tx('歷史最高通關', 'Highest Cleared')}：<b>${p.highestClearedFloor || 0}F</b> ｜ ${tx('題庫科目', 'Quiz Pool')}：<b>${(p.enrolledSubjects || []).join(' + ')}</b></p>
        <label style="margin:10px 0;display:block"><span>${tx('起點樓層', 'Start Floor')}：</span>
          <select id="floorSelect">${checkpoints.map((f) => `<option value="${f}" ${f === state.selectedFloor ? 'selected' : ''}>${f}F — ${tx(zoneFor(f).zh, zoneFor(f).en)}</option>`).join('')}</select>
        </label>
        <div class="action-row">
          <button id="startRunButton" class="primary-button">${state.dungeon ? tx('繼續未完成迷宮（免再扣分）', 'Resume Current Run') : `${tx('出發探索', 'Start Run')} (${cost} P)`}</button>
          ${p.level >= 100 && (p.highestClearedFloor || 0) >= 100 ? `<button id="prestigeButton" class="ghost-button">🎓 博士榮譽轉生 ⭐</button>` : ''}
        </div>
      </article>
      <article class="feature-card">
        <h3>🎯 ${tx('距離與普攻操作指南', 'Range & Attack Guide')}</h3>
        <p>• <b>按 F 鍵 ／ 點擊「🎯 普攻」／ 直接點擊畫布怪物</b>：弓手與法師可在 <b>1–3 格</b> 發動普攻！<br/>• <b>弓手</b>：1格(75%) → 2格(100%) → 3格(125% 越遠越痛)。<br/>• <b>法師</b>：按普攻發射<b>魔力彈(INT, 1–3格皆可)</b>；方向鍵直接撞怪則用<b>力量杖擊(STR)</b>！</p>
      </article>
    </div>`;
}

function renderLoadout(panel) {
  const p = state.player.rpg;
  if (!p.job) { renderDungeonGate(panel); return; }
  const job = JOBS[p.job];
  const skills = SKILLS[p.job];
  const eq = p.equipment || {};

  panel.innerHTML = `<div class="section-heading"><div><span class="eyebrow">LAB LOADOUT</span><h2>${job.icon} ${tx(job.zh, job.en)} (LV ${p.level})</h2></div>
    <span class="status-pill online">配點 ${p.unspentStatPoints} ｜ 天賦 ${p.unspentTalentPoints}</span></div>
    <div class="town-card-grid">
      <article class="feature-card">
        <h3>📊 8 大屬性自由配點（可用：${p.unspentStatPoints}）</h3>
        <div class="stat-grid">${STAT_META.map(([k, lbl]) => `
          <div class="stat-line"><span><small style="color:#8daac1;display:block">${lbl}</small><b>${p.baseStats[k]}</b></span>
          <button class="ghost-button add-stat" data-stat="${k}" ${p.unspentStatPoints ? '' : 'disabled'}>+${STAT_GAIN[k]}</button></div>`).join('')}
        </div>
        <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <span class="muted" style="font-size:12px">武器：<b>${escapeHtml(equipSummary(eq.weapon))}</b><br/>防具：<b>${escapeHtml(equipSummary(eq.armor))}</b></span>
          <button class="ghost-button" id="townManageEquip">🎒 更換裝備 (${(p.inventory || []).length + (p.belt || []).filter((x) => x.kind === 'equip').length})</button>
        </div>
      </article>
      <article class="feature-card">
        <h3>🌳 LV 20 雙流派天賦（可用：${p.unspentTalentPoints}）</h3>
        <div class="talent-list">${TALENTS[p.job].map((x) => `
          <div class="talent-row"><span><b>[${x[0]}] ${x[1]}</b> <small>${x[2]}</small></span>
          <button class="ghost-button add-talent" data-talent="${x[0]}" ${p.unspentTalentPoints ? '' : 'disabled'}>Lv.${p.talents[x[0]] || 0} +</button></div>`).join('')}
        </div>
      </article>
    </div>
    <div class="feature-card skill-loadout" style="margin-top:14px">
      <h3>⚡ 7 選 4 技能配裝欄（點擊已解鎖技能裝備／卸下，最多 4 招）</h3>
      <div class="skill-list">${skills.map((s) => {
        const idxNum = Number(s[0].split('_')[1]);
        const reqLv = SKILL_UNLOCK_LV[idxNum] || 1;
        const unlocked = p.level >= reqLv || state.teacher;
        const on = p.equippedSkills.includes(s[0]);
        return `<button class="skill-select ${on ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-skill="${s[0]}" ${unlocked ? '' : 'disabled'}>
          <b>${s[1]}</b><small>${s[3]}</small><em>MP ${s[4]} ｜ ${unlocked ? (on ? '✅ 已裝備' : '點擊裝備') : `LV ${reqLv} 解鎖`}</em></button>`;
      }).join('')}</div>
    </div>`;
}

function renderShop(panel) {
  const eq = state.player.rpg.equipment?.weapon;
  const enhCost = 100 + ((eq?.enhanceLv || 0) * 120);
  panel.innerHTML = `<div class="section-heading"><div><span class="eyebrow">MARKET & FORGE</span><h2>🛒 雙貨幣商店與鐵匠鋪</h2></div>
    <span class="status-pill online">${state.player.gold} G ｜ ${state.player.points} P</span></div>
    <div class="town-card-grid">
      <article class="feature-card">
        <h3>🪙 金幣補給店（隨身腰帶上限 8 格）</h3>
        <p>購買藥水與脫出卷軸，同類藥水會自動疊加於同一格腰帶。</p>
        <div class="action-row">
          <button class="ghost-button buy-item" data-type="hp">🧪 紅水 (40G)</button>
          <button class="ghost-button buy-item" data-type="mp">🔷 藍水 (45G)</button>
          <button class="ghost-button buy-item" data-type="escape">📜 脫出卷軸 (80G)</button>
        </div>
      </article>
      <article class="feature-card">
        <h3>💎 自習積分榮譽店（消耗 Points）</h3>
        <p>透過物理與化學平台做題賺取積分，兌換稀有戰略物資！</p>
        <div class="action-row">
          <button class="ghost-button buy-revive">✚ 復活十字架 (15P)</button>
          <button class="ghost-button reset-points">🧬 洗點重組試劑 (15P)</button>
          <button class="ghost-button buy-legendary">👑 傳說裝備禮盒 (150P)</button>
        </div>
      </article>
      <article class="feature-card">
        <h3>🔨 鐵匠裝備強化（+1 至 +10）</h3>
        <p>每級提升 8% 主屬性，+5 起有機率失敗但不爆裝。目前武器：<b>${eq ? `${escapeHtml(eq.name)} +${eq.enhanceLv || 0}` : '基礎研究武器'}</b></p>
        <div class="action-row"><button class="primary-button enhance-item">強化武器 (${enhCost} G)</button></div>
      </article>
    </div>`;
}

function renderChatEntryHtml(c, allowDelete = false) {
  const star = c.prestige ? `⭐${c.prestige} ` : '';
  const cls = c.class ? `${escapeHtml(c.class)} ` : '';
  const jobStr = c.job && JOBS[c.job] ? `${JOBS[c.job].zh} ` : '';
  const who = `${star}${cls}${escapeHtml(c.name || '同學')} (${jobStr}LV.${c.level || 1})`;
  const timeStr = formatChatTime(c);
  return `<div class="chat-item">
    <div class="chat-meta">
      <span class="chat-author">${renderAvatarHtml(c.avatar, c.job)}${who}</span>
      <span class="chat-time">${timeStr}
        ${allowDelete && state.teacher && c.sid ? `<button class="ghost-button reset-user-avatar" title="重置此學生頭像" style="padding:2px 5px;font-size:10px" data-sid="${escapeHtml(c.sid)}">🚫頭像</button>` : ''}
        ${allowDelete && state.teacher ? `<button class="ghost-button delete-chat" title="刪除此留言" style="padding:2px 5px;font-size:10px" data-ts="${c.ts || ''}" data-id="${escapeHtml(c.id || '')}">🗑️</button>` : ''}
      </span>
    </div>
    <p class="chat-body">${escapeHtml(c.text)}</p>
  </div>`;
}

function renderTavern(panel) {
  if (!panel) return;
  const chats = [...state.chat].reverse();
  const ranks = state.leaderboard.slice(0, 10);
  panel.innerHTML = `<div class="section-heading"><div><span class="eyebrow">CLOUD TAVERN</span><h2>🍺 英雄榜與永久攻略留言板</h2></div>
    <span class="status-pill online">共 ${chats.length} 則紀錄</span></div>
    <div class="town-card-grid">
      <article class="feature-card">
        <h3>🏆 全校迷宮英雄榜（Top 10）</h3>
        ${ranks.length ? ranks.map((r, i) => `<div class="stat-line" style="margin-bottom:6px">
          <span style="display:flex;align-items:center">#${i + 1}&nbsp;${renderAvatarHtml(r.avatar, r.job)}${r.prestige ? '⭐'.repeat(r.prestige) : ''}${escapeHtml(r.class || '')} ${escapeHtml(r.name)}</span>
          <span><b>${r.floor || 0}F (LV.${r.level || 1})</b>${state.teacher && r.sid ? ` <button class="ghost-button reset-user-avatar" style="padding:2px 5px;font-size:10px" data-sid="${escapeHtml(r.sid)}">🚫頭像</button>` : ''}</span>
        </div>`).join('') : '<p class="muted">尚無雲端排行紀錄，成為第一位通關者吧！</p>'}
      </article>
      <article class="feature-card">
        <h3>💬 攻略留言板（永久保存・顯示頭像／人／時間）</h3>
        <div class="chat-box">${chats.length ? chats.map((c) => renderChatEntryHtml(c, true)).join('') : '<p class="muted">尚未有留言，分享你的 BOSS 攻略吧！</p>'}</div>
        <div class="chat-compose" style="margin-top:10px;display:flex;gap:8px">
          <input id="chatInput" maxlength="40" placeholder="輸入留言心得（最多 40 字）…" style="flex:1;background:#071522;border:2px solid #2a506d;color:#eff8ff;padding:8px" />
          <button id="chatSendBtn" class="primary-button">送出</button>
        </div>
      </article>
    </div>`;
}

function renderSideChat() {
  const box = $('#sideChat');
  if (!box) return;
  const recent = [...state.chat].slice(-30).reverse();
  box.innerHTML = recent.length
    ? recent.map((c) => renderChatEntryHtml(c, false)).join('')
    : '<p class="muted">尚無留言紀錄</p>';
}

async function sendChatMessage(inputSelector) {
  const inp = $(inputSelector);
  if (!inp || !state.player) return;
  const txt = inp.value.trim().slice(0, 40);
  if (!txt) return;
  if (Date.now() - (state.lastChatAt || 0) < 8000 && !state.teacher) {
    showToast(tx('發言太快，請稍候幾秒', 'Please wait a few seconds'), 'bad');
    return;
  }
  const lower = txt.toLowerCase();
  if (CHAT_FILTER.some((w) => lower.includes(w))) {
    showToast(tx('訊息包含不雅字眼，已攔截！', 'Inappropriate words blocked!'), 'bad');
    return;
  }
  state.lastChatAt = Date.now();
  inp.value = '';

  const nowTs = Date.now();
  const msg = {
    id: `msg_${nowTs}_${rand(999)}`,
    sid: state.sid,
    name: state.player.name,
    class: state.player.class || '',
    job: state.player.rpg.job || 'LAB',
    level: state.player.rpg.level || 1,
    prestige: state.player.rpg.prestige || 0,
    avatar: state.player.rpg.avatar || null,
    text: txt,
    ts: nowTs
  };

  state.chat = mergeChats(state.chat, [msg]);
  persistChatLocal();
  renderSideChat();
  if (state.view === 'town' && state.activeFacility === 'tavern') renderTavern($('#townPanel'));

  if (state.firebase?.rtdb && state.firebase?.rtdbPush) {
    try { await state.firebase.rtdbPush(state.firebase.rtdbRef(state.firebase.rtdb, 'lobbyChat/messages'), msg); } catch (e) {}
  }
  await syncChatToFirestore();
}

function renderBelt() {
  const box = $('#beltSlots');
  if (!box || !state.player) return;
  const belt = state.player.rpg.belt || [];
  const cells = [];

  for (let i = 0; i < 8; i++) {
    const slot = belt[i];
    if (!slot) {
      cells.push(`<div class="belt-slot empty" title="空腰帶格 (${i + 1}/8)"></div>`);
      continue;
    }
    if (slot.kind === 'equip' || slot.slot) {
      const icon = EQUIP_ICON[slot.slot] || '📦';
      const rCls = slot.rarity === 'gold' ? 'rarity-gold' : slot.rarity === 'purple' ? 'rarity-purple' : slot.rarity === 'blue' ? 'rarity-blue' : '';
      cells.push(`
        <button class="belt-slot ${rCls}" data-belt="${i}" title="${escapeHtml(equipSummary(slot))}（點擊穿戴／管理）">
          <span>${icon}</span>
          <span class="slot-lbl">${escapeHtml((slot.shortName || slot.name || '').slice(0, 4))}</span>
          <span class="slot-tag">Lv${slot.itemLv || 1}</span>
        </button>
      `);
    } else {
      const meta = ITEMS[slot.type] || { icon: '📦', nameZh: slot.type, nameEn: slot.type };
      cells.push(`
        <button class="belt-slot" data-belt="${i}" title="${escapeHtml(tx(meta.nameZh, meta.nameEn))} ×${slot.qty}（點擊使用）">
          <span>${meta.icon}</span>
          <span class="slot-lbl">${escapeHtml(tx(meta.nameZh, meta.nameEn))}</span>
          <span class="slot-tag">×${slot.qty}</span>
        </button>
      `);
    }
  }
  box.innerHTML = cells.join('');
}

async function startRun() {
  const p = state.player.rpg;
  if (!p.job) return;
  if (state.dungeon) { enterDungeonView(); return; }

  const discount = p.weeklyDiscountWeek !== hkWeek();
  const freeMode = state.teacher || isDemoSid(state.sid);
  const cost = freeMode ? 0 : (discount ? 5 : 10);
  if (!freeMode && state.player.points < cost) {
    alert(tx(`積分不足（需要 ${cost} P，目前 ${state.player.points} P）！請先回物理／化學自習平台完成課題練習賺取積分。`, `Not enough points (${cost} P required).`));
    return;
  }
  if (!freeMode) {
    state.player.points -= cost;
    if (discount) p.weeklyDiscountWeek = hkWeek();
  }
  p.statsRecord.totalRuns = (p.statsRecord.totalRuns || 0) + 1;
  const st = stats();
  p.hp = st.maxHp;
  p.mp = st.maxMp;
  await cloudSave();

  createDungeon(state.selectedFloor || 1);
  enterDungeonView();
}

function createDungeon(floor) {
  const isBoss = floor % 5 === 0;
  const size = isBoss ? 15 : Math.min(48, 28 + Math.floor((floor - 1) / 20) * 5);
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const rooms = [];
  const carve = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (grid[yy]?.[xx] !== undefined) grid[yy][xx] = 1;
  };

  if (isBoss) {
    carve(2, 2, 11, 11);
    rooms.push({ x: 7, y: 11 }, { x: 7, y: 4 });
  } else {
    const roomTarget = Math.max(5, Math.min(10, 4 + Math.floor(floor / 15)));
    for (let i = 0; i < roomTarget; i++) {
      const w = 4 + rand(4), h = 4 + rand(4);
      const x = 1 + rand(Math.max(1, size - w - 2)), y = 1 + rand(Math.max(1, size - h - 2));
      carve(x, y, w, h);
      rooms.push({ x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) });
    }
    for (let i = 1; i < rooms.length; i++) {
      let x = rooms[i - 1].x, y = rooms[i - 1].y;
      const bx = rooms[i].x, by = rooms[i].y;
      while (x !== bx) { grid[y][x] = 1; x += x < bx ? 1 : -1; }
      while (y !== by) { grid[y][x] = 1; y += y < by ? 1 : -1; }
    }
  }

  const start = rooms[0], end = rooms[rooms.length - 1];
  const enemies = [];
  if (isBoss) {
    const boss = clone(BOSSES[Math.min(BOSSES.length - 1, Math.floor(floor / 5) - 1)]);
    boss.id = `boss_${floor}`;
    boss.x = end.x; boss.y = end.y;
    boss.maxHp = boss.hp + floor * 15;
    boss.hp = boss.maxHp;
    boss.icon = '☠️';
    enemies.push(boss);
  } else {
    const count = Math.min(16, 6 + Math.floor(floor / 7));
    const mobNames = ['水銀史萊姆', '螺旋彈簧怪', '音叉蝙蝠', '試管毒菇', '磁鐵魔偶', '量子阿米巴'];
    const mobIcons = ['🫧', '🌀', '🦇', '🍄', '🧲', '🟣'];
    for (let i = 0; i < count; i++) {
      const r = rooms[1 + rand(Math.max(1, rooms.length - 1))] || end;
      const mx = Math.max(1, Math.min(size - 2, r.x + rand(3) - 1));
      const my = Math.max(1, Math.min(size - 2, r.y + rand(3) - 1));
      grid[my][mx] = 1;
      const mIdx = rand(mobNames.length);
      const hp = 55 + floor * 14;
      enemies.push({ id: `e_${floor}_${i}`, x: mx, y: my, hp, maxHp: hp, power: 10 + Math.floor(floor * 1.7), name: mobNames[mIdx], icon: mobIcons[mIdx] });
    }
  }

  let portalX = end.x + 1, portalY = end.y;
  if (grid[portalY]?.[portalX] !== 1) { grid[end.y][Math.max(1, end.x - 1)] = 1; portalX = Math.max(1, end.x - 1); }

  state.dungeon = {
    floor, size, grid,
    zoomOut: state.dungeon?.zoomOut || false,
    player: { x: start.x, y: start.y },
    enemies,
    tiles: {
      stairs: { x: end.x, y: end.y, active: !isBoss },
      portal: { x: portalX, y: portalY, active: !isBoss }
    },
    discovered: new Set(),
    cooldowns: {},
    runGold: state.dungeon?.runGold || 0,
    runExp: state.dungeon?.runExp || 0,
    runKills: state.dungeon?.runKills || 0,
    bossDefeated: false
  };
  revealAround(start.x, start.y);
  log(tx(`抵達 ${floor}F — ${zoneFor(floor).zh}`, `Entered ${floor}F — ${zoneFor(floor).en}`), 'gold');
}

function revealAround(cx, cy) {
  const d = state.dungeon;
  if (!d) return;
  for (let y = Math.max(0, cy - 4); y <= Math.min(d.size - 1, cy + 4); y++) {
    for (let x = Math.max(0, cx - 4); x <= Math.min(d.size - 1, cx + 4); x++) {
      d.discovered.add(`${x},${y}`);
    }
  }
}

function renderDungeon() {
  if (!state.dungeon) return;
  renderDungeonAnimated(state, zoneFor, BOSSES, tx, stats);
}

function skillButtons() {
  const pad = $('#skillPad');
  if (!pad || !state.player?.rpg?.job) { if (pad) pad.innerHTML = ''; return; }
  const list = SKILLS[state.player.rpg.job] || [];
  pad.innerHTML = state.player.rpg.equippedSkills.map((id, i) => {
    const s = list.find((x) => x[0] === id);
    if (!s) return `<button class="skill-button" disabled><b>${i + 1}</b><small>空欄</small></button>`;
    const cd = state.dungeon?.cooldowns?.[id] || 0;
    return `<button class="skill-button" data-skill-use="${id}" ${cd > 0 ? 'disabled' : ''}><b>${i + 1}. ${s[1]}</b><small>MP ${s[4]}${cd ? ` (CD ${cd})` : ''}</small></button>`;
  }).join('');
}

function askQuiz(kind, onCorrect, onWrong = () => {}) {
  const subjects = state.player.rpg.enrolledSubjects || ['PHY', 'CHEM'];
  const pool = state.quizData.filter((q) => subjects.includes(q.subject));
  const q = pick(pool.length ? pool : state.quizData);
  const opts = shuffle(q.options_zh.map((txt, idx) => ({
    text: state.lang === 'zh' ? txt : (q.options_en?.[idx] || txt),
    correct: idx === q.ans
  })));

  state.pending = { q, opts, onCorrect, onWrong };
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#quizModal')?.classList.remove('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#quizSubject').textContent = `${q.subject} ｜ ${q.difficulty || 'CONCEPT'}`;
  $('#quizQuestion').textContent = state.lang === 'zh' ? q.q_zh : (q.q_en || q.q_zh);
  $('#quizExplanation').textContent = '';
  $('#quizOptions').innerHTML = opts.map((o, i) => `<button data-quiz-index="${i}">${String.fromCharCode(65 + i)}. ${escapeHtml(o.text)}</button>`).join('');

  let left = 12;
  $('#quizTimer').textContent = left;
  $('#quizTimerBar').style.width = '100%';
  clearInterval(state.quizTimer);
  state.quizTimer = setInterval(() => {
    left -= 0.1;
    $('#quizTimer').textContent = Math.max(0, Math.ceil(left));
    $('#quizTimerBar').style.width = `${Math.max(0, (left / 12) * 100)}%`;
    if (left <= 0) { clearInterval(state.quizTimer); finishQuiz(false, true); }
  }, 100);
}

function finishQuiz(correct, timeout = false) {
  clearInterval(state.quizTimer);
  if (!state.pending) return;
  const { q, onCorrect, onWrong } = state.pending;
  state.pending = null;
  const rec = state.player.rpg.statsRecord;
  rec.quizTotal = (rec.quizTotal || 0) + 1;
  if (correct) {
    rec.quizCorrect = (rec.quizCorrect || 0) + 1;
    log(tx('⚡ 法則共鳴！100% 完整威力發動！', '⚡ Law Resonance! 100% full power!'), 'good');
    closeModals();
    onCorrect();
  } else {
    const expTxt = state.lang === 'zh' ? (q.exp_zh || '') : (q.exp_en || '');
    log(tx(`${timeout ? '⏰ 作答逾時' : '❌ 定律失誤'}！威力減半。${expTxt}`, `Law misfire! Half power. ${expTxt}`), 'bad');
    closeModals();
    onWrong();
  }
}

// 視線檢查（防止普通弓箭／魔彈直接隔著厚石牆穿牆射怪；折射狙擊技能則可無視障礙）
function hasLineOfSight(grid, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  let dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, cx = x0, cy = y0;
  while (true) {
    if (cx === x1 && cy === y1) return true;
    if (!(cx === x0 && cy === y0) && grid[cy]?.[cx] !== 1) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; cx += sx; }
    if (e2 <= dx) { err += dx; cy += sy; }
  }
}

// ==================== 核心戰鬥：1～3 格距離普攻 & 法師雙模式（撞擊力量 vs 普攻魔力） ====================
function triggerActiveNormalAttack(specificEnemy = null) {
  if (!state.dungeon || !$('#modalLayer')?.classList.contains('hidden')) return;
  const d = state.dungeon;
  const job = state.player.rpg.job || 'WARRIOR';
  const maxRange = job === 'WARRIOR' ? 1 : 3;

  let target = specificEnemy;
  if (target) {
    const dist = Math.max(Math.abs(target.x - d.player.x), Math.abs(target.y - d.player.y));
    if (dist > maxRange) {
      showToast(tx(`目標超出普攻射程（上限 ${maxRange} 格）！`, `Out of range (max ${maxRange} tiles)!`), 'bad');
      return;
    }
    if (dist > 1 && !hasLineOfSight(d.grid, d.player.x, d.player.y, target.x, target.y)) {
      showToast(tx('視線被牆壁阻擋！（弓手「折射狙擊」可隔牆命中）', 'Blocked by wall!'), 'bad');
      return;
    }
  } else {
    const candidates = d.enemies
      .map((e) => ({ e, dist: Math.max(Math.abs(e.x - d.player.x), Math.abs(e.y - d.player.y)) }))
      .filter((x) => x.dist <= maxRange && (x.dist <= 1 || hasLineOfSight(d.grid, d.player.x, d.player.y, x.e.x, x.e.y)))
      .sort((a, b) => a.dist - b.dist || a.e.hp - b.e.hp);

    if (!candidates.length) {
      showToast(tx(`射程（${maxRange} 格）內沒有可攻擊目標！`, `No enemy within ${maxRange} tiles!`), 'bad');
      return;
    }
    target = candidates[0].e;
  }

  // 按主動普攻鍵／點擊怪物：法師固定使用「奧術魔彈（與魔力 INT 成正比，1~3格皆可發射！）」
  attackEnemy(target, d.floor % 5 === 0, 'active');
}

function move(dir) {
  if (!state.dungeon || !$('#modalLayer')?.classList.contains('hidden')) return;
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], wait: [0, 0] }[dir];
  if (!delta) return;
  const d = state.dungeon;
  const nx = d.player.x + delta[0], ny = d.player.y + delta[1];
  const enemy = d.enemies.find((e) => e.x === nx && e.y === ny);

  if (enemy && dir !== 'wait') {
    // 方向鍵撞向相鄰 1 格怪物：近身碰撞（法師撞怪使用「力量 STR 法杖敲擊」）
    attackEnemy(enemy, d.floor % 5 === 0, 'bump');
    return;
  }
  if (dir !== 'wait' && d.grid[ny]?.[nx] !== 1) return;

  if (dir !== 'wait') {
    d.player.x = nx; d.player.y = ny;
    revealAround(nx, ny);
    if (d.tiles.portal.active && nx === d.tiles.portal.x && ny === d.tiles.portal.y) {
      openConfirm(tx('💠 回城傳送陣', 'Return Gate'), tx('確定全額結算本趟金幣、經驗與腰帶戰利品並安全回城存檔？', 'Settle all gold, EXP and loot and return to town?'), () => settleRun(false));
      renderDungeon();
      return;
    }
    if (d.tiles.stairs.active && nx === d.tiles.stairs.x && ny === d.tiles.stairs.y) {
      if (d.floor >= 100) { winRun(); return; }
      createDungeon(d.floor + 1);
      renderAll();
      renderDungeon();
      return;
    }
  }
  updateCooldowns();
  enemyTurn();
  renderAll();
  renderDungeon();
}

function attackEnemy(enemy, isBoss, mode = 'active') {
  const st = stats();
  const p = state.player.rpg;
  const d = state.dungeon;
  const job = p.job || 'WARRIOR';
  const gridDist = Math.max(1, Math.max(Math.abs(enemy.x - d.player.x), Math.abs(enemy.y - d.player.y)));
  const isCrit = Math.random() < st.crit;

  // 計算基礎攻擊與距離倍率
  let baseAtk = st.phyAtk;
  let distMult = 1.0;
  let atkName = '普攻';
  let projStyle = null;

  if (job === 'WARRIOR') {
    baseAtk = st.phyAtk;
    distMult = 1.1; // 戰士 1 格紮實斬擊
    atkName = '重劍揮斬';
  } else if (job === 'RANGER') {
    baseAtk = st.phyAtk;
    // 弓手距離曲線：1格貼身 75%，2格 100%，3格狙擊 125%（天賦 B2 再額外加成）
    const talentDistBonus = (p.talents?.B2 || 0) * 0.08 * Math.max(0, gridDist - 1);
    distMult = (gridDist === 1 ? 0.75 : gridDist === 2 ? 1.0 : 1.25) + talentDistBonus;
    atkName = gridDist === 1 ? '近身短弓刺(75%)' : `光電射擊(${gridDist}格 ${Math.round(distMult * 100)}%)`;
    if (gridDist >= 1) projStyle = 'arrow';
  } else if (job === 'MAGE') {
    if (mode === 'bump' && gridDist === 1) {
      // 方向鍵撞怪：法師用力量 STR 法杖近攻
      baseAtk = st.phyAtk;
      distMult = 1.0;
      atkName = '法杖近攻(STR)';
    } else {
      // 按 F / 點擊怪物 / 普攻掣：法師用魔力 INT 發射奧術魔彈（1~3 格皆可用！）
      baseAtk = st.magAtk;
      distMult = gridDist === 1 ? 0.90 : gridDist === 2 ? 1.15 : 0.95;
      atkName = `奧術魔彈(${gridDist}格 ${Math.round(distMult * 100)}%魔力)`;
      projStyle = 'magic';
    }
  }

  const execHit = (quizMult, suffix = '') => {
    if (projStyle) spawnProjectileFx(d.player.x, d.player.y, enemy.x, enemy.y, projStyle);
    const dmg = Math.max(1, Math.floor(baseAtk * distMult * quizMult * (0.93 + Math.random() * 0.14)));
    dealDamage(enemy, dmg, suffix ? `${atkName}・${suffix}` : atkName);
    updateCooldowns();
    enemyTurn();
    renderAll();
    renderDungeon();
  };

  if (isBoss || isCrit) {
    askQuiz(
      'attack',
      () => execHit(isCrit ? 1.65 : 1.1, isCrit ? '⚡爆擊共鳴' : '精準共鳴'),
      () => execHit(0.55 + (job === 'MAGE' && p.talents?.B3 ? 0.1 : 0), '偏折')
    );
  } else {
    execHit(1.0);
  }
}

function useSkill(skillId) {
  if (!state.dungeon || !$('#modalLayer')?.classList.contains('hidden')) return;
  const job = state.player.rpg.job;
  const skill = (SKILLS[job] || []).find((s) => s[0] === skillId);
  if (!skill) return;
  const cd = state.dungeon.cooldowns[skillId] || 0;
  if (cd > 0) { showToast(tx('技能冷卻中', 'Skill on cooldown'), 'bad'); return; }
  if ((state.player.rpg.mp ?? 0) < skill[4]) { showToast(tx('MP 不足！', 'Not enough MP!'), 'bad'); return; }

  const runSkill = (fullPower) => {
    const st = stats();
    const p = state.player.rpg;
    p.mp -= skill[4];
    state.dungeon.cooldowns[skillId] = skillId.endsWith('_7') ? 5 : 3;

    if (skill[5] === 0) {
      if (skillId === 'm_2') {
        const heal = Math.floor(st.maxHp * (fullPower ? 0.42 : 0.16) * (1 + (p.talents?.A1 || 0) * 0.25));
        p.hp = Math.min(st.maxHp, p.hp + heal);
        floatText(state.dungeon.player.x, state.dungeon.player.y, `+${heal}`, 'heal');
        log(tx(`${skill[1]} 回復了 ${heal} HP！`, `Restored ${heal} HP!`), 'good');
      } else {
        p.shield = Math.floor(st.maxHp * (fullPower ? 0.32 : 0.14));
        log(tx(`${skill[1]} 展開了 ${p.shield} 點護盾！`, `Shield +${p.shield}!`), 'good');
      }
    } else {
      const range = job === 'WARRIOR' ? (skillId === 'w_7' ? 3 : 2) : 4;
      const targets = state.dungeon.enemies.filter((e) => Math.abs(e.x - state.dungeon.player.x) <= range && Math.abs(e.y - state.dungeon.player.y) <= range);
      if (!targets.length && state.dungeon.enemies.length) {
        showToast(tx('射程內沒有敵人！', 'No enemy in range!'), 'bad');
        p.mp += skill[4];
        state.dungeon.cooldowns[skillId] = 0;
        renderAll();
        return;
      }
      const lvBonus = p.level >= 75 ? 1.3 : p.level >= 45 ? 1.15 : 1.0;
      const mult = (skill[5] / 100) * lvBonus * (fullPower ? 1.0 : 0.48);
      const base = job === 'MAGE' ? st.magAtk : st.phyAtk;
      const maxTargets = ['w_3', 'w_7', 'r_3', 'r_4', 'r_6', 'm_1', 'm_3', 'm_4', 'm_7'].includes(skillId) ? 5 : 1;
      targets.slice(0, maxTargets).forEach((e) => {
        if (job !== 'WARRIOR') spawnProjectileFx(state.dungeon.player.x, state.dungeon.player.y, e.x, e.y, job === 'RANGER' ? 'arrow' : 'magic');
        const dmg = Math.max(1, Math.floor(base * mult));
        dealDamage(e, dmg, skill[1]);
        if (skillId === 'w_4' && fullPower) p.hp = Math.min(st.maxHp, p.hp + Math.floor(dmg * 0.3));
      });
    }
    enemyTurn();
    renderAll();
    renderDungeon();
  };

  askQuiz('skill', () => runSkill(true), () => runSkill(false));
}

function putLootIntoBelt(drop) {
  const p = state.player.rpg;
  const equipEntry = { ...drop, kind: 'equip', lootedInRun: true };
  if (p.belt.length < 8) {
    p.belt.push(equipEntry);
    log(tx(`🎒 拾獲【${drop.name}】已放入腰帶（點擊腰帶格可立即穿戴）！`, `Looted ${drop.name} into Belt!`), 'gold');
    showToast(tx(`🎁 拾獲入腰帶：${drop.name}`, `Belt +1: ${drop.name}`), 'loot');
  } else {
    p.inventory = p.inventory || [];
    equipEntry.inOverflow = true;
    p.inventory.push(equipEntry);
    log(tx(`📦 腰帶已滿 8 格！【${drop.name}】已暫存戰利品袋（點右側「裝備」可替換）。`, `Belt full! Stored in bag.`), 'gold');
    showToast(tx(`📦 腰帶已滿，暫存背包：${drop.name}`, `Bag +1: ${drop.name}`), 'loot');
  }
  renderBelt();
}

function dealDamage(enemy, dmg, label) {
  enemy.hp -= dmg;
  const isCrit = label.includes('爆擊');
  floatText(enemy.x, enemy.y, `${isCrit ? 'CRIT ' : ''}-${dmg}`, isCrit ? 'crit' : 'damage');
  flashStage(isCrit ? 'crit' : 'hit');
  log(tx(`${label} 對 ${enemy.name || enemy.nameZh} 造成 ${dmg} 傷害！`, `${label} dealt ${dmg} to ${enemy.nameEn || enemy.name}!`), 'good');

  if (enemy.hp <= 0) {
    const d = state.dungeon;
    const isBoss = d.floor % 5 === 0;
    d.enemies = d.enemies.filter((e) => e !== enemy);
    d.runKills++;
    const expGain = isBoss ? Math.floor((12 + 4 * Math.pow(d.floor, 1.25)) * 8) : Math.floor(12 + 4 * Math.pow(d.floor, 1.25));
    const goldGain = isBoss ? Math.floor(5 + 2.5 * d.floor) * 10 : Math.floor(5 + 2.5 * d.floor);
    d.runExp += expGain;
    d.runGold += goldGain;
    state.player.rpg.exp += expGain;
    levelUp();

    if (Math.random() < 0.28 || isBoss) {
      const drop = generateEquipment(d.floor, isBoss);
      putLootIntoBelt(drop);
    } else {
      showToast(`+${goldGain} G`, 'loot');
    }

    if (isBoss) {
      d.bossDefeated = true;
      d.tiles.stairs.active = true;
      d.tiles.portal.active = true;
      state.player.rpg.statsRecord.bossKills = (state.player.rpg.statsRecord.bossKills || 0) + 1;
      state.player.rpg.highestClearedFloor = Math.max(state.player.rpg.highestClearedFloor || 0, d.floor);
      state.player.rpg.maxUnlockedFloor = Math.min(100, Math.max(state.player.rpg.maxUnlockedFloor || 1, d.floor));
      showStory(tx(`🏆 ${d.floor}F 首領突破！`, `${d.floor}F Boss Cleared!`), tx('首領已被擊潰！戰利品已放入你的腰帶，中央已開啟「下一層樓梯」與「💠回城結算傳送陣」！', 'Boss defeated! Stairs and Return Gate unlocked!'));
    }
  }
}

function generateEquipment(floor, isBoss) {
  const prefixes = ['超導的', '流線型的', '共價鍵合的', '同位素的', '絕熱的', '催化之'];
  const roll = Math.random();
  const rarity = isBoss ? (roll < 0.2 ? 'gold' : 'purple') : (roll < 0.35 ? 'blue' : 'white');
  const rarityMult = rarity === 'gold' ? 2.0 : rarity === 'purple' ? 1.55 : rarity === 'blue' ? 1.25 : 1.0;
  const tag = rarity === 'gold' ? '【傳說】' : rarity === 'purple' ? '【稀有】' : rarity === 'blue' ? '【精良】' : '';

  const slotRoll = Math.random();
  if (slotRoll < 0.45) {
    const atk = Math.round((8 + floor * 3.5) * rarityMult);
    return { slot: 'weapon', rarity, shortName: '兵裝', name: `${tag}${pick(prefixes)}研究兵裝 Lv.${floor}`, itemLv: floor, enhanceLv: 0, stats: { atk } };
  }
  if (slotRoll < 0.82) {
    const def = Math.round((4 + floor * 1.8) * rarityMult);
    const hp = Math.round((25 + floor * 12) * rarityMult);
    return { slot: 'armor', rarity, shortName: '戰甲', name: `${tag}${pick(prefixes)}防護戰甲 Lv.${floor}`, itemLv: floor, enhanceLv: 0, stats: { def, hp } };
  }
  const atk = Math.round((4 + floor * 1.5) * rarityMult);
  const mp = Math.round((8 + floor * 2) * rarityMult);
  return { slot: 'accessory', rarity, shortName: '指環', name: `${tag}${pick(prefixes)}能量指環 Lv.${floor}`, itemLv: floor, enhanceLv: 0, stats: { atk, mp } };
}

function levelUp() {
  const p = state.player.rpg;
  while (p.level < 100 && p.exp >= nextExp(p.level)) {
    p.exp -= nextExp(p.level);
    p.level++;
    p.unspentStatPoints += 2;
    if (p.level >= 20 && p.level % 5 === 0) p.unspentTalentPoints++;
    const st = stats();
    p.hp = st.maxHp;
    p.mp = st.maxMp;
    log(tx(`🎉 升級！達到 LV ${p.level}（獲得 2 點配點，可加到 HP/MP 或六圍）！`, `🎉 Level Up! LV ${p.level}!`), 'gold');
  }
}

function updateCooldowns() {
  if (!state.dungeon?.cooldowns) return;
  Object.keys(state.dungeon.cooldowns).forEach((k) => {
    state.dungeon.cooldowns[k] = Math.max(0, state.dungeon.cooldowns[k] - 1);
  });
}

function enemyTurn() {
  const d = state.dungeon;
  if (!d) return;
  const st = stats();
  const p = state.player.rpg;

  for (const e of [...d.enemies]) {
    const dist = Math.abs(e.x - d.player.x) + Math.abs(e.y - d.player.y);
    if (dist <= 1) {
      if (Math.random() < st.dodge) {
        floatText(d.player.x, d.player.y, 'MISS', 'heal');
        continue;
      }
      let dmg = Math.max(4, Math.floor((e.power || 14) + rand(6) - st.phyDef * 0.25));
      if (p.shield > 0) {
        const absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed;
        dmg -= absorbed;
      }
      p.hp = (p.hp ?? st.maxHp) - dmg;
      if (dmg > 0) floatText(d.player.x, d.player.y, `-${dmg}`, 'damage');
    } else if (dist <= 7) {
      const dx = Math.sign(d.player.x - e.x), dy = Math.sign(d.player.y - e.y);
      const cand = Math.abs(d.player.x - e.x) >= Math.abs(d.player.y - e.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
      for (const [mx, my] of cand) {
        const txX = e.x + mx, txY = e.y + my;
        if (d.grid[txY]?.[txX] === 1 && !(txX === d.player.x && txY === d.player.y) && !d.enemies.some((o) => o !== e && o.x === txX && o.y === txY)) {
          e.x = txX; e.y = txY; break;
        }
      }
    }
  }

  p.mp = Math.min(st.maxMp, (p.mp ?? st.maxMp) + Math.max(1, Math.floor(st.spr * 0.15) + (p.job === 'MAGE' && p.talents?.A3 ? p.talents.A3 * 3 : 0)));
  if (p.hp <= 0) {
    const revIdx = (p.belt || []).findIndex((x) => x.kind === 'item' && x.type === 'revive' && x.qty > 0);
    if (revIdx >= 0) {
      p.belt[revIdx].qty--;
      if (p.belt[revIdx].qty <= 0) p.belt.splice(revIdx, 1);
      p.hp = st.maxHp;
      log(tx('✚ 薛丁格復活十字架發動！滿血復活！', '✚ Schrodinger Cross activated!'), 'gold');
    } else {
      settleRun(true);
    }
  }
}

async function settleRun(died = false) {
  const d = state.dungeon;
  if (!d) { showTown(); return; }
  const p = state.player.rpg;
  const earnedGold = died ? Math.floor(d.runGold * 0.5) : d.runGold;
  state.player.gold = (Number(state.player.gold) || 0) + earnedGold;

  if (died) {
    p.belt = (p.belt || []).filter((x) => !x.lootedInRun);
    p.inventory = (p.inventory || []).filter((x) => !x.inOverflow);
  } else {
    p.belt = (p.belt || []).map((x) => { const copy = { ...x }; delete copy.lootedInRun; return copy; });
    p.inventory = (p.inventory || []).map((x) => { const copy = { ...x }; delete copy.lootedInRun; delete copy.inOverflow; return copy; });
    p.highestClearedFloor = Math.max(p.highestClearedFloor || 0, d.floor);
  }

  const st = stats();
  p.hp = st.maxHp;
  p.mp = st.maxMp;
  p.shield = 0;
  state.dungeon = null;
  await cloudSave();
  showTown();
  showStory(
    died ? tx('⚠️ 實驗體力耗盡撤離', 'Expedition Failed') : tx('💠 安全回城結算完成', 'Returned Safely'),
    died
      ? tx(`你的等級與身上已穿戴裝備 100% 保留！本趟未結算金幣折半帶回 +${earnedGold} G。`, `Level & equipped gear kept! Recovered +${earnedGold} G.`)
      : tx(`成功帶回 +${earnedGold} G、+${d.runExp} EXP 及腰帶內所有戰利品裝備，已完成雲端存檔！`, `Settled +${earnedGold} G, +${d.runExp} EXP and all belt loot!`)
  );
}

async function winRun() {
  state.player.rpg.highestClearedFloor = 100;
  state.player.rpg.maxUnlockedFloor = 100;
  await settleRun(false);
  showStory(tx('👑 百層量子虛空聖殿突破！', '100F Cleared!'), tx('混沌熵增魔神已被封印！你的名字已登上全校英雄榜，現可於城鎮進行「博士榮譽轉生 ⭐」！', 'You cleared Floor 100! Prestige is now unlocked!'));
}

function useBelt(index) {
  const slot = state.player?.rpg?.belt?.[index];
  if (!slot) return;
  if (slot.kind === 'equip' || slot.slot) { openQuickEquipModal(); return; }

  if (state.view !== 'dungeon') {
    showToast(tx('消耗品請在迷宮探索中使用', 'Use potions inside the dungeon'), 'bad');
    return;
  }
  const st = stats();
  const p = state.player.rpg;
  if (slot.type === 'hp') {
    p.hp = Math.min(st.maxHp, p.hp + Math.floor(st.maxHp * ITEMS.hp.heal));
    floatText(state.dungeon.player.x, state.dungeon.player.y, '+HP', 'heal');
  } else if (slot.type === 'mp') {
    p.mp = Math.min(st.maxMp, p.mp + Math.floor(st.maxMp * ITEMS.mp.heal));
    floatText(state.dungeon.player.x, state.dungeon.player.y, '+MP', 'heal');
  } else if (slot.type === 'escape') {
    slot.qty--;
    if (slot.qty <= 0) p.belt.splice(index, 1);
    settleRun(false);
    return;
  }
  slot.qty--;
  if (slot.qty <= 0) p.belt.splice(index, 1);
  renderAll();
  renderDungeon();
}

function bindEvents() {
  $('#loginButton')?.addEventListener('click', login);
  $('#pinInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
  $('#teacherButton')?.addEventListener('click', teacherLogin);
  $('#playerAvatar')?.addEventListener('click', () => { if (state.player) openAvatarModal(); });

  $('#langToggle')?.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem('hoyu.lang', state.lang);
    updateI18n();
    renderAll();
  });
  $('#storyClose')?.addEventListener('click', closeModals);
  $('#confirmYes')?.addEventListener('click', () => { const fn = state.confirmYes; closeModals(); if (fn) fn(); });
  $('#confirmNo')?.addEventListener('click', () => { const fn = state.confirmNo; closeModals(); if (fn) fn(); });

  // 直接點擊迷宮畫布上的怪物即可發動 1~3 格普攻！
  $('#dungeonCanvas')?.addEventListener('click', (ev) => {
    if (!state.dungeon || !$('#modalLayer')?.classList.contains('hidden')) return;
    const c = $('#dungeonCanvas');
    const rect = c.getBoundingClientRect();
    const d = state.dungeon;
    const view = d.zoomOut ? 13 : 9;
    const half = (view - 1) / 2;
    const gx = Math.round(d.player.x - half + ((ev.clientX - rect.left) / rect.width) * view - 0.5);
    const gy = Math.round(d.player.y - half + ((ev.clientY - rect.top) / rect.height) * view - 0.5);
    const clickedEnemy = d.enemies.find((e) => e.x === gx && e.y === gy);
    if (clickedEnemy) triggerActiveNormalAttack(clickedEnemy);
  });

  $('#mapButton')?.addEventListener('click', () => {
    if (!state.dungeon) return;
    state.dungeon.zoomOut = !state.dungeon.zoomOut;
    renderDungeon();
  });
  $('#quickStat')?.addEventListener('click', openQuickStatModal);
  $('#quickEquip')?.addEventListener('click', openQuickEquipModal);
  $('#townButton')?.addEventListener('click', () => {
    openConfirm(tx('撤退確認', 'Retreat?'), tx('未踩上回城傳送陣直接撤退會視為放棄本趟一半金幣，確定離開？', 'Leaving without a portal halves unsettled run gold. Leave?'), () => settleRun(true));
  });
  $('#sideChatSend')?.addEventListener('click', () => sendChatMessage('#sideChatInput'));
  $('#sideChatInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChatMessage('#sideChatInput'); });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'floorSelect') state.selectedFloor = Number(e.target.value) || 1;
    if (e.target.id === 'loginLang') { state.lang = e.target.value; updateI18n(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.id === 'chatInput' && e.key === 'Enter') { sendChatMessage('#chatInput'); return; }
    if (state.view !== 'dungeon' || !$('#modalLayer')?.classList.contains('hidden')) return;
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

    if (e.key === 'm' || e.key === 'M') { state.dungeon.zoomOut = !state.dungeon.zoomOut; renderDungeon(); return; }
    if (['f', 'F', 'j', 'J', 'Enter'].includes(e.key)) { e.preventDefault(); triggerActiveNormalAttack(); return; }

    const keyMap = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'wait' };
    if (keyMap[e.key]) { e.preventDefault(); move(keyMap[e.key]); }
    if (['1', '2', '3', '4'].includes(e.key)) {
      const sk = state.player?.rpg?.equippedSkills?.[Number(e.key) - 1];
      if (sk) useSkill(sk);
    }
  });

  document.addEventListener('click', async (e) => {
    const tEl = e.target.closest('button');
    if (!tEl) return;

    if (tEl.classList.contains('close-custom-modal')) { closeModals(); return; }
    if (tEl.id === 'townManageEquip') { openQuickEquipModal(); return; }
    if (tEl.id === 'openAvatarStudioBtn') { openAvatarModal(); return; }
    if (tEl.id === 'deleteRebuildCharBtn') { deleteAndRebuildCharacter(); return; }
    if (tEl.id === 'logoutSwitchBtn') {
      state.dungeon = null; state.player = null; showScreen('loginScreen'); return;
    }
    if (tEl.classList.contains('switch-demo-btn')) {
      loginDemoByKey(tEl.dataset.demo);
      return;
    }

    // 頭像濾鏡切換與儲存
    if (tEl.classList.contains('avatar-mode-btn')) {
      state.avatarFilterMode = tEl.dataset.mode;
      $$('.avatar-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.avatarFilterMode));
      if (state.avatarDraftSource) {
        const dataUrl = processAvatarCanvas(state.avatarDraftSource, state.avatarFilterMode);
        $('#avatarPreviewBox').innerHTML = `<img id="draftAvatarImg" src="${dataUrl}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated"/>`;
      }
      return;
    }
    if (tEl.id === 'saveAvatarBtn') {
      const draftImg = $('#draftAvatarImg');
      if (!draftImg?.src) { showToast(tx('請先選擇一張相片！', 'Select an image first!'), 'bad'); return; }
      state.player.rpg.avatar = draftImg.src;
      state.avatarDraftSource = null;
      await cloudSave();
      closeModals();
      renderAll();
      showToast(tx('✨ 像素頭像已更新！', 'Avatar saved!'), 'loot');
      return;
    }
    if (tEl.id === 'clearOwnAvatarBtn') {
      state.player.rpg.avatar = null;
      state.avatarDraftSource = null;
      await cloudSave();
      closeModals();
      renderAll();
      showToast(tx('已恢復預設職業圖示', 'Default icon restored'), 'loot');
      return;
    }

    // 教師一鍵重置／封鎖學生頭像
    if (tEl.classList.contains('reset-user-avatar')) {
      const targetSid = tEl.dataset.sid;
      if (confirm(`確定強制重置學生 ${targetSid} 的頭像嗎？`)) await teacherResetStudentAvatar(targetSid, false);
      return;
    }
    if (tEl.id === 'adminResetAvatarBtn') {
      const targetSid = $('#adminTargetSid')?.value.trim();
      if (targetSid) await teacherResetStudentAvatar(targetSid, false);
      return;
    }
    if (tEl.id === 'adminBanAvatarBtn') {
      const targetSid = $('#adminTargetSid')?.value.trim();
      if (targetSid && confirm(`確定重置並永久禁止 ${targetSid} 上傳自訂頭像嗎？`)) await teacherResetStudentAvatar(targetSid, true);
      return;
    }

    if (tEl.classList.contains('modal-add-stat')) {
      if (applyStatPoint(tEl.dataset.stat)) { renderAll(); openQuickStatModal(); }
      return;
    }
    if (tEl.classList.contains('add-stat')) {
      if (applyStatPoint(tEl.dataset.stat)) renderAll();
      return;
    }

    if (tEl.classList.contains('equip-from-bag')) {
      equipFromSource(tEl.dataset.source, Number(tEl.dataset.idx));
      openQuickEquipModal();
      return;
    }
    if (tEl.classList.contains('drop-from-bag')) {
      const source = tEl.dataset.source, idx = Number(tEl.dataset.idx);
      const list = source === 'belt' ? state.player.rpg.belt : state.player.rpg.inventory;
      if (list?.[idx]) { list.splice(idx, 1); saveLocal(); renderAll(); openQuickEquipModal(); }
      return;
    }

    if (tEl.dataset.facility) {
      state.activeFacility = tEl.dataset.facility;
      if (state.player && state.view === 'dungeon') {
        if (tEl.dataset.facility === 'characters') {
          showToast(tx('請先回城再管理角色檔案', 'Return to town to manage character'), 'bad');
        }
        return;
      }
      if (state.player) showTown();
      return;
    }
    if (tEl.classList.contains('choose-job')) {
      const job = tEl.dataset.job, p = state.player.rpg;
      p.job = job;
      p.baseStats = { ...JOBS[job].stats };
      const firstSkill = SKILLS[job][0][0];
      p.unlockedSkills = [firstSkill];
      p.equippedSkills = [firstSkill, null, null, null];
      const st = stats(); p.hp = st.maxHp; p.mp = st.maxMp;
      await cloudSave(); renderAll(); return;
    }
    if (tEl.id === 'startRunButton') { startRun(); return; }
    if (tEl.id === 'prestigeButton') {
      const p = state.player.rpg;
      p.prestige = (p.prestige || 0) + 1;
      p.level = 1; p.exp = 0; p.unspentStatPoints = 0;
      p.baseStats = { ...JOBS[p.job].stats };
      await cloudSave(); renderAll();
      showToast(tx(`🎓 恭喜完成第 ${p.prestige} 次博士轉生！全能力永久 +10%！`, 'Prestige Up!'), 'loot');
      return;
    }
    if (tEl.classList.contains('add-talent')) {
      const k = tEl.dataset.talent, p = state.player.rpg;
      if (p.unspentTalentPoints > 0) { p.talents[k] = (p.talents[k] || 0) + 1; p.unspentTalentPoints--; saveLocal(); renderAll(); }
      return;
    }
    if (tEl.classList.contains('skill-select')) {
      const sk = tEl.dataset.skill, p = state.player.rpg;
      const existIdx = p.equippedSkills.indexOf(sk);
      if (existIdx >= 0) p.equippedSkills[existIdx] = null;
      else {
        const emptyIdx = p.equippedSkills.indexOf(null);
        if (emptyIdx >= 0) p.equippedSkills[emptyIdx] = sk;
        else p.equippedSkills[3] = sk;
      }
      saveLocal(); renderAll(); return;
    }
    if (tEl.classList.contains('buy-item')) {
      const type = tEl.dataset.type, item = ITEMS[type];
      const belt = state.player.rpg.belt;
      const existing = belt.find((x) => x.kind === 'item' && x.type === type);
      if (!existing && belt.length >= 8) { showToast(tx('腰帶 8 格已滿！請先整理裝備或藥水。', '8 Belt slots full!'), 'bad'); return; }
      if (state.player.gold < item.cost) { showToast(tx('金幣不足！', 'Not enough Gold!'), 'bad'); return; }
      state.player.gold -= item.cost;
      if (existing) existing.qty++; else belt.push({ kind: 'item', type, qty: 1 });
      await cloudSave(); renderAll(); showToast(tx(`已購買 ${item.nameZh}`, 'Purchased!'), 'loot'); return;
    }
    if (tEl.classList.contains('buy-revive')) {
      const belt = state.player.rpg.belt;
      const existing = belt.find((x) => x.kind === 'item' && x.type === 'revive');
      if (!existing && belt.length >= 8) { showToast(tx('腰帶 8 格已滿！', 'Belt full!'), 'bad'); return; }
      if (!state.teacher && state.player.points < 15) { showToast(tx('自習積分不足 15 P！', 'Need 15 P!'), 'bad'); return; }
      if (!state.teacher) state.player.points -= 15;
      if (existing) existing.qty++; else belt.push({ kind: 'item', type: 'revive', qty: 1 });
      await cloudSave(); renderAll(); showToast(tx('已兌換復活十字架！', 'Revive Cross obtained!'), 'loot'); return;
    }
    if (tEl.classList.contains('reset-points')) {
      if (!state.teacher && state.player.points < 15) { showToast(tx('自習積分不足 15 P！', 'Need 15 P!'), 'bad'); return; }
      const p = state.player.rpg;
      if (!p.job) return;
      if (!state.teacher) state.player.points -= 15;
      p.baseStats = { ...JOBS[p.job].stats };
      p.unspentStatPoints = (p.level - 1) * 2;
      p.talents = { A1: 0, A2: 0, A3: 0, B1: 0, B2: 0, B3: 0 };
      p.unspentTalentPoints = p.level >= 20 ? Math.floor((p.level - 15) / 5) : 0;
      const st = stats(); p.hp = Math.min(p.hp, st.maxHp); p.mp = Math.min(p.mp, st.maxMp);
      await cloudSave(); renderAll(); showToast(tx('配點（含 HP/MP）與天賦已全數退還重置！', 'Stats & Talents reset!'), 'loot'); return;
    }
    if (tEl.classList.contains('buy-legendary')) {
      if (!state.teacher && state.player.points < 150) { showToast(tx('自習積分不足 150 P！', 'Need 150 P!'), 'bad'); return; }
      if (!state.teacher) state.player.points -= 150;
      const names = { WARRIOR: '【傳說】阿基米德槓桿巨劍', RANGER: '【傳說】麥克斯韋分光神弓', MAGE: '【傳說】門捷列夫週期表聖典' };
      const lv = Math.max(20, state.player.rpg.level);
      const legItem = { kind: 'equip', slot: 'weapon', rarity: 'gold', shortName: '傳說', name: names[state.player.rpg.job || 'WARRIOR'], itemLv: lv, enhanceLv: 0, stats: { atk: Math.round((8 + lv * 3.5) * 2.0) } };
      if (state.player.rpg.belt.length < 8) state.player.rpg.belt.push(legItem);
      else state.player.rpg.equipment.weapon = legItem;
      await cloudSave(); renderAll(); showToast(tx('👑 獲得金色傳說武器（已放入腰帶/裝備）！', 'Legendary Weapon obtained!'), 'loot'); return;
    }
    if (tEl.classList.contains('enhance-item')) {
      const p = state.player.rpg;
      if (!p.equipment.weapon) p.equipment.weapon = { slot: 'weapon', rarity: 'white', shortName: '兵裝', name: '基礎研究兵裝', itemLv: 1, enhanceLv: 0, stats: { atk: 12 } };
      const w = p.equipment.weapon;
      if ((w.enhanceLv || 0) >= 10) { showToast(tx('已達最高 +10 強化！', 'Max +10 reached!'), 'loot'); return; }
      const cost = 100 + (w.enhanceLv || 0) * 120;
      if (state.player.gold < cost) { showToast(tx('金幣不足！', 'Not enough Gold!'), 'bad'); return; }
      state.player.gold -= cost;
      const rate = w.enhanceLv < 4 ? 1 : Math.max(0.35, 0.9 - (w.enhanceLv - 3) * 0.1);
      if (Math.random() < rate) { w.enhanceLv = (w.enhanceLv || 0) + 1; showToast(tx(`✨ 強化成功！+${w.enhanceLv}`, `Enhanced to +${w.enhanceLv}!`), 'loot'); }
      else showToast(tx('💨 強化失敗（裝備完好無損）', 'Enhance failed (gear safe)'), 'bad');
      await cloudSave(); renderAll(); return;
    }
    if (tEl.id === 'chatSendBtn') { sendChatMessage('#chatInput'); return; }
    if (tEl.classList.contains('delete-chat') && state.teacher) {
      const targetId = tEl.dataset.id;
      const targetTs = Number(tEl.dataset.ts) || 0;
      state.chat = state.chat.filter((c) => String(c.id) !== String(targetId) && (!targetTs || c.ts !== targetTs));
      persistChatLocal();
      if (state.firebase?.rtdb && state.firebase?.rtdbRemove && targetId && !targetId.startsWith('msg_')) {
        try { await state.firebase.rtdbRemove(state.firebase.rtdbRef(state.firebase.rtdb, `lobbyChat/messages/${targetId}`)); } catch (e) {}
      }
      await syncChatToFirestore();
      renderSideChat();
      renderTavern($('#townPanel'));
      return;
    }
    if (tEl.dataset.move) { move(tEl.dataset.move); return; }
    if (tEl.dataset.skillUse) { useSkill(tEl.dataset.skillUse); return; }
    if (tEl.dataset.belt !== undefined) { useBelt(Number(tEl.dataset.belt)); return; }
    if (tEl.dataset.quizIndex !== undefined && state.pending) {
      const chosen = state.pending.opts[Number(tEl.dataset.quizIndex)];
      finishQuiz(Boolean(chosen?.correct), false);
    }
  });
}

(async function init() {
  preloadAssets();
  attachVisualEngine(state, zoneFor, BOSSES, tx, stats);
  updateI18n();
  bindEvents();
  renderSideChat();

  const params = new URLSearchParams(location.search);
  const urlSid = params.get('sid') || localStorage.getItem('hoyu.lastSid') || '';
  if (urlSid && $('#studentIdInput')) $('#studentIdInput').value = urlSid;
  if (params.get('lang') && ['zh', 'en'].includes(params.get('lang'))) {
    state.lang = params.get('lang');
    updateI18n();
  }

  await Promise.all([loadQuiz(), setupFirebase()]);
})();
