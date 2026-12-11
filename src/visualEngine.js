// src/visualEngine.js — 內建 3職業×9款(共27款)像素造型引擎 + 1/2/3格射程提示 + 腳下HP/MP條 + 60FPS動畫

const cellCache = new Map();
const skinCanvasCache = new Map();
const trackers = new Map();
const fxList = [];
const projectiles = [];
let loopStarted = false;
let styleInjected = false;
let engineRefs = null;

const HERO_COL = { WARRIOR: 0, RANGER: 1, MAGE: 2 };
const MOB_INDEX = {
  '水銀史萊姆': 0, '螺旋彈簧怪': 1, '音叉蝙蝠': 2,
  '試管毒菇': 3, '磁鐵魔偶': 4, '量子阿米巴': 5
};
const FLYING_KEYWORDS = ['蝙蝠', '阿米巴', '棱鏡', '蝠', '魔人', '熾天使', '惡魔', '死神', '金龍', '魔神'];

// ==================== 三大職業 × 9 款角色模樣定義（共 27 款） ====================
export const HERO_SKINS = {
  WARRIOR: [
    { id: 0, zh: 'Ⅰ・經典齒輪劍士', en: 'Classic Gear Knight', classic: true },
    { id: 1, zh: 'Ⅱ・赤焰熱血劍士', en: 'Crimson Blazer', hair: '#ef4444', hairStyle: 'spiky', head: 'band', armor: '#b91c1c', trim: '#fbbf24', cape: '#7f1d1d', weapon: 'sword', wCol: '#fca5a5' },
    { id: 2, zh: 'Ⅲ・女武神長槍手', en: 'Valkyrie Lancer', hair: '#facc15', hairStyle: 'ponytail', head: 'tiara', armor: '#e2e8f0', trim: '#38bdf8', cape: '#1d4ed8', weapon: 'spear', wCol: '#7dd3fc', shield: '#38bdf8' },
    { id: 3, zh: 'Ⅳ・重裝鋼鐵騎士', en: 'Iron Crusader', hair: '#94a3b8', hairStyle: 'short', head: 'helm', armor: '#64748b', trim: '#f59e0b', cape: '#1e3a8a', weapon: 'hammer', wCol: '#cbd5e1', shield: '#f59e0b' },
    { id: 4, zh: 'Ⅴ・蒸氣護目工匠', en: 'Steampunk Smith', hair: '#92400e', hairStyle: 'spiky', head: 'goggles', armor: '#78350f', trim: '#f59e0b', cape: '#451a03', weapon: 'wrench', wCol: '#fbbf24' },
    { id: 5, zh: 'Ⅵ・紫電雙馬尾戰姬', en: 'Violet Valkyrie', hair: '#c084fc', hairStyle: 'twintail', head: 'none', armor: '#4c1d95', trim: '#f472b6', cape: '#2e1065', weapon: 'axe', wCol: '#e879f9' },
    { id: 6, zh: 'Ⅶ・白袍力學社長', en: 'Lab Coat Captain', hair: '#1e293b', hairStyle: 'short', head: 'glasses', armor: '#f8fafc', trim: '#0ea5e9', cape: '#cbd5e1', weapon: 'sword', wCol: '#38bdf8' },
    { id: 7, zh: 'Ⅷ・翡翠重力武者', en: 'Jade Samurai', hair: '#0f766e', hairStyle: 'ponytail', head: 'band', armor: '#065f46', trim: '#34d399', cape: '#022c22', weapon: 'katana', wCol: '#6ee7b7' },
    { id: 8, zh: 'Ⅸ・暗金黑曜狂戰', en: 'Obsidian Berserker', hair: '#e2e8f0', hairStyle: 'spiky', head: 'horns', armor: '#1f2937', trim: '#f59e0b', cape: '#991b1b', weapon: 'greatsword', wCol: '#f87171' }
  ],
  RANGER: [
    { id: 0, zh: 'Ⅰ・經典光電遊俠', en: 'Classic Opto-Ranger', classic: true },
    { id: 1, zh: 'Ⅱ・翠風精靈射手', en: 'Emerald Archer', hair: '#fde047', hairStyle: 'long', head: 'hood', armor: '#15803d', trim: '#bef264', cape: '#14532d', weapon: 'bow', wCol: '#86efac' },
    { id: 2, zh: 'Ⅲ・霓虹賽博少女', en: 'Cyber Neon Sniper', hair: '#38bdf8', hairStyle: 'bob', head: 'visor', armor: '#0f172a', trim: '#f472b6', cape: '#0369a1', weapon: 'crossbow', wCol: '#50e0e1' },
    { id: 3, zh: 'Ⅳ・暗夜潛行狙擊', en: 'Stealth Marksman', hair: '#cbd5e1', hairStyle: 'spiky', head: 'mask', armor: '#1e293b', trim: '#38bdf8', cape: '#0f172a', weapon: 'rifle', wCol: '#60a5fa' },
    { id: 4, zh: 'Ⅴ・電玩雙馬尾神射', en: 'Arcade Twin-Shot', hair: '#fb923c', hairStyle: 'twintail', head: 'headset', armor: '#2563eb', trim: '#fde047', cape: '#1e40af', weapon: 'bow', wCol: '#facc15' },
    { id: 5, zh: 'Ⅵ・白銀貴族銃士', en: 'Silver Musketeer', hair: '#f1f5f9', hairStyle: 'long', head: 'featherHat', armor: '#1d4ed8', trim: '#e2e8f0', cape: '#172554', weapon: 'bow', wCol: '#bae6fd' },
    { id: 6, zh: 'Ⅶ・赤紅閃電獵人', en: 'Scarlet Striker', hair: '#be123c', hairStyle: 'ponytail', head: 'goggles', armor: '#881337', trim: '#fbbf24', cape: '#4c0519', weapon: 'crossbow', wCol: '#fda4af' },
    { id: 7, zh: 'Ⅷ・光學眼鏡研究員', en: 'Optics Researcher', hair: '#2dd4bf', hairStyle: 'short', head: 'glasses', armor: '#f8fafc', trim: '#14b8a6', cape: '#ccfbf1', weapon: 'rifle', wCol: '#5eead4' },
    { id: 8, zh: 'Ⅸ・星辰虛空神弓', en: 'Astral Bowmaster', hair: '#818cf8', hairStyle: 'long', head: 'tiara', armor: '#312e81', trim: '#fcd34d', cape: '#1e1b4b', weapon: 'wingbow', wCol: '#fde68a' }
  ],
  MAGE: [
    { id: 0, zh: 'Ⅰ・經典鍊金術士', en: 'Classic Alchemist', classic: true },
    { id: 1, zh: 'Ⅱ・星月大魔導師', en: 'Starlight Witch', hair: '#fde047', hairStyle: 'long', head: 'witchHat', armor: '#5b21b6', trim: '#fbbf24', cape: '#2e1065', weapon: 'orbStaff', wCol: '#c084fc' },
    { id: 2, zh: 'Ⅲ・焰色紅蓮魔導', en: 'Flame Alchemist', hair: '#f97316', hairStyle: 'spiky', head: 'band', armor: '#991b1b', trim: '#fde047', cape: '#450a0a', weapon: 'fireStaff', wCol: '#fb923c' },
    { id: 3, zh: 'Ⅳ・絕對零度雪女', en: 'Absolute-Zero Mage', hair: '#7dd3fc', hairStyle: 'long', head: 'tiara', armor: '#e0f2fe', trim: '#0284c7', cape: '#0369a1', weapon: 'iceStaff', wCol: '#bae6fd' },
    { id: 4, zh: 'Ⅴ・首席實驗室學霸', en: 'Chief Lab Scholar', hair: '#0f172a', hairStyle: 'short', head: 'glasses', armor: '#ffffff', trim: '#3b82f6', cape: '#dbeafe', weapon: 'flaskStaff', wCol: '#4ade80', book: '#3b82f6' },
    { id: 5, zh: 'Ⅵ・貓耳紫晶小魔女', en: 'Amethyst Nekomancer', hair: '#f472b6', hairStyle: 'twintail', head: 'catHood', armor: '#6b21a8', trim: '#f9a8d4', cape: '#3b0764', weapon: 'heartStaff', wCol: '#f472b6' },
    { id: 6, zh: 'Ⅶ・翠綠酸鹼藥劑師', en: 'Acid Apothecary', hair: '#10b981', hairStyle: 'bob', head: 'goggles', armor: '#064e3b', trim: '#a3e635', cape: '#022c22', weapon: 'flaskStaff', wCol: '#bef264' },
    { id: 7, zh: 'Ⅷ・黃金聖光賢者', en: 'Golden Atomic Sage', hair: '#f8fafc', hairStyle: 'long', head: 'halo', armor: '#fef9c3', trim: '#eab308', cape: '#ca8a04', weapon: 'orbStaff', wCol: '#fde047', book: '#f59e0b' },
    { id: 8, zh: 'Ⅸ・混沌深淵術士', en: 'Void Entropy Mage', hair: '#a855f7', hairStyle: 'spiky', head: 'horns', armor: '#18181b', trim: '#ec4899', cape: '#3b0764', weapon: 'voidStaff', wCol: '#f43f5e' }
  ]
};

function injectEnhancementStyles() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
    .dungeon-layout { grid-template-columns: minmax(0, 1fr) 310px !important; align-items: start; }
    .dungeon-stage { padding: 8px !important; }
    .dungeon-stage canvas { width: min(100%, 760px) !important; height: auto !important; border-radius: 4px; cursor: crosshair; }
    #playerAvatar { cursor: pointer; overflow: hidden; position: relative; border: 2px solid #50e0e1; transition: .15s; background: #071522; }
    #playerAvatar:hover { transform: scale(1.06); box-shadow: 0 0 10px rgba(80,224,225,.5); }
    #playerAvatar img { width: 100%; height: 100%; object-fit: contain; image-rendering: pixelated; display: block; }
    .mini-avatar { width: 24px; height: 24px; border-radius: 4px; object-fit: contain; image-rendering: pixelated; vertical-align: middle; margin-right: 5px; border: 1px solid #39688c; background: #071522; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
    .belt-slots { display: grid !important; grid-template-columns: repeat(4, 1fr) !important; gap: 8px !important; margin-top: 8px; }
    .belt-slot {
      aspect-ratio: 1; border: 2px solid #2a506d; background: #071522; border-radius: 4px;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      position: relative; font-size: 24px; cursor: pointer; padding: 2px; transition: .15s;
    }
    .belt-slot:hover:not(.empty) { border-color: #50e0e1; transform: translateY(-1px); background: #0d2438; }
    .belt-slot.empty { border: 2px dashed rgba(42, 80, 109, 0.55); background: rgba(5, 12, 22, 0.55); cursor: default; }
    .belt-slot.empty::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: rgba(141, 170, 193, 0.14); }
    .belt-slot.rarity-blue { border-color: #38bdf8; box-shadow: inset 0 0 8px rgba(56, 189, 248, 0.28); }
    .belt-slot.rarity-purple { border-color: #c084fc; box-shadow: inset 0 0 10px rgba(192, 132, 252, 0.35); }
    .belt-slot.rarity-gold { border-color: #ffc857; box-shadow: inset 0 0 12px rgba(255, 200, 87, 0.45); }
    .belt-slot .slot-tag { position: absolute; bottom: 2px; right: 4px; font: 9px 'Press Start 2P', monospace; color: #ffc857; text-shadow: 1px 1px 0 #000; }
    .belt-slot .slot-lbl { font-size: 10px; color: #b7d0e2; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }
    .chat-box { max-height: 320px; overflow-y: auto; display: grid; gap: 8px; padding-right: 4px; }
    .side-chat { max-height: 190px !important; overflow-y: auto; display: grid; gap: 6px; }
    .chat-item { border-bottom: 1px solid rgba(42, 80, 109, 0.65); padding: 6px 2px; font-size: 12px; }
    .chat-meta { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 3px; }
    .chat-author { color: #50e0e1; font-weight: 700; font-size: 11px; display: flex; align-items: center; }
    .chat-time { color: #8daac1; font-size: 10px; white-space: nowrap; font-family: monospace; }
    .chat-body { color: #eff8ff; line-height: 1.45; word-break: break-word; white-space: pre-wrap; margin: 0; }
    .custom-modal-card { width: min(620px, 100%); max-height: 88vh; overflow-y: auto; padding: 22px; }
    .stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 8px; }
    .stat-line { display: flex; justify-content: space-between; align-items: center; background: #081726; border: 1px solid #234661; padding: 7px 10px; border-radius: 4px; }
    .equip-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #081726; border: 1px solid #234661; padding: 9px 11px; border-radius: 4px; margin-top: 7px; }
    .atk-main-btn { background: linear-gradient(180deg, #2a6f8e, #153c56) !important; border: 2px solid #50e0e1 !important; color: #fff !important; font-weight: 800; }
    .atk-mode-active { border: 2px solid #ffc857 !important; box-shadow: 0 0 10px rgba(255, 200, 87, 0.45) !important; background: linear-gradient(180deg, #4c2869, #241338) !important; color: #fff !important; }
    .danger-btn { border-color: #ff5c7c !important; color: #ff8fa3 !important; }
    .danger-btn:hover { background: rgba(255, 79, 109, 0.18) !important; }
    .skin-grid-9 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
    .skin-card {
      background: #071522; border: 2px solid #234661; border-radius: 6px; padding: 10px 6px;
      display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; transition: .15s; color: #eff8ff;
    }
    .skin-card:hover { border-color: #50e0e1; background: #0d2236; transform: translateY(-2px); }
    .skin-card.selected { border-color: #ffc857; background: #132c44; box-shadow: 0 0 12px rgba(255, 200, 87, 0.35); }
    .skin-card img { width: 64px; height: 64px; object-fit: contain; image-rendering: pixelated; }
    .skin-card span { font-size: 12px; font-weight: 700; text-align: center; }
    .job-tab-bar { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
    .job-tab-btn { padding: 12px 10px; border: 2px solid #254965; background: #081726; color: #b9d3e8; border-radius: 6px; cursor: pointer; text-align: left; }
    .job-tab-btn.active { border-color: #50e0e1; background: #102a42; color: #fff; box-shadow: 0 0 12px rgba(80,224,225,.25); }
    @media (max-width: 900px) { .dungeon-layout { grid-template-columns: 1fr !important; } .job-tab-bar { grid-template-columns: 1fr; } }
  `;
  document.head.appendChild(st);
}

// ==================== 16-bit 32x32 精緻像素角色繪製器（為第 2~9 款生成專屬外觀） ====================
function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function buildProceduralHeroSprite(cfg) {
  const g = 32;
  const tiny = document.createElement('canvas');
  tiny.width = g; tiny.height = g;
  const c = tiny.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  const OL = '#0b1220';
  const skin = '#ffe0c4', skinSh = '#eab38f';
  const hair = cfg.hair, hairHi = shadeHex(hair, 1.28), hairSh = shadeHex(hair, 0.72);
  const arm = cfg.armor, armSh = shadeHex(arm, 0.72), trim = cfg.trim;

  // 1. 背部披風
  if (cfg.cape) {
    px(8, 17, 15, 11, OL);
    px(9, 18, 13, 9, cfg.cape);
    px(9, 25, 13, 2, shadeHex(cfg.cape, 0.7));
  }

  // 2. 雙靴與身體鎧甲／法袍／實驗袍
  px(10, 27, 4, 4, OL); px(17, 27, 4, 4, OL);
  px(11, 28, 2, 2, '#334155'); px(18, 28, 2, 2, '#334155');

  px(9, 17, 13, 11, OL);
  px(10, 18, 11, 9, arm);
  px(10, 24, 11, 3, armSh);
  px(14, 18, 3, 9, trim); // 胸口領帶／裝甲中線

  // 雙手袖子與手掌
  px(7, 18, 3, 6, OL); px(21, 18, 3, 6, OL);
  px(8, 19, 2, 4, arm); px(21, 19, 2, 4, arm);
  px(8, 23, 2, 2, skin); px(21, 23, 2, 2, skin);

  // 3. 副手盾牌或魔導書
  if (cfg.shield) {
    px(4, 17, 6, 9, OL);
    px(5, 18, 4, 7, cfg.shield);
    px(6, 19, 2, 5, '#ffffff');
  } else if (cfg.book) {
    px(4, 19, 6, 6, OL);
    px(5, 20, 4, 4, cfg.book);
    px(6, 21, 2, 2, '#fef08a');
  }

  // 4. 後髮（馬尾／雙馬尾／長髮）
  if (cfg.hairStyle === 'ponytail') {
    px(5, 9, 4, 9, OL); px(6, 10, 3, 7, hairSh);
  } else if (cfg.hairStyle === 'twintail') {
    px(5, 10, 4, 10, OL); px(22, 10, 4, 10, OL);
    px(6, 11, 2, 8, hair); px(23, 11, 2, 8, hair);
  } else if (cfg.hairStyle === 'long') {
    px(7, 11, 17, 10, OL); px(8, 12, 15, 8, hairSh);
  }

  // 5. 頭部與五官
  px(8, 6, 15, 12, OL);
  px(9, 8, 13, 9, skin);
  px(9, 15, 13, 2, skinSh);

  if (cfg.head === 'helm') {
    px(8, 5, 15, 13, OL);
    px(9, 6, 13, 11, arm);
    px(11, 7, 9, 3, shadeHex(arm, 1.25));
    px(10, 12, 11, 2, '#0f172a');
    px(14, 10, 3, 7, trim);
    px(13, 2, 5, 4, '#ef4444'); // 騎士紅羽飾
  } else {
    // 眼睛（帶高光點）
    px(11, 12, 2, 3, '#0f172a'); px(18, 12, 2, 3, '#0f172a');
    px(11, 12, 1, 1, '#ffffff'); px(18, 12, 1, 1, '#ffffff');
    px(10, 14, 1, 1, '#fda4af'); px(20, 14, 1, 1, '#fda4af');

    // 前髮與瀏海
    px(9, 6, 13, 4, hair);
    px(11, 7, 9, 1, hairHi);
    px(9, 9, 2, 5, hair); px(20, 9, 2, 5, hair);
    px(13, 9, 3, 2, hair);
    if (cfg.hairStyle === 'spiky') {
      px(8, 4, 3, 3, hair); px(13, 3, 4, 3, hair); px(19, 4, 3, 3, hair);
    }

    // 頭部飾品（眼鏡／護目鏡／魔女帽／兜帽／耳機／角／光環）
    if (cfg.head === 'glasses') {
      px(10, 11, 4, 4, '#1e293b'); px(17, 11, 4, 4, '#1e293b');
      px(11, 12, 2, 2, '#bae6fd'); px(18, 12, 2, 2, '#bae6fd');
      px(14, 12, 3, 1, '#1e293b');
    } else if (cfg.head === 'visor') {
      px(10, 11, 11, 3, 'rgba(80, 224, 225, 0.85)');
      px(11, 11, 4, 1, '#ffffff');
    } else if (cfg.head === 'mask') {
      px(9, 14, 13, 3, '#1e293b');
      px(11, 14, 9, 1, trim);
    } else if (cfg.head === 'band') {
      px(9, 8, 13, 2, trim);
    } else if (cfg.head === 'tiara') {
      px(12, 5, 7, 3, '#facc15'); px(15, 4, 1, 2, '#38bdf8');
    } else if (cfg.head === 'goggles') {
      px(9, 7, 13, 3, '#78350f');
      px(10, 7, 4, 3, '#fbbf24'); px(17, 7, 4, 3, '#fbbf24');
      px(11, 8, 2, 1, '#67e8f9'); px(18, 8, 2, 1, '#67e8f9');
    } else if (cfg.head === 'witchHat') {
      px(5, 7, 21, 3, OL); px(6, 8, 19, 1, cfg.armor);
      px(9, 4, 13, 4, cfg.armor); px(12, 1, 8, 4, cfg.armor);
      px(10, 7, 11, 1, trim);
    } else if (cfg.head === 'featherHat') {
      px(6, 6, 19, 3, '#1e3a8a'); px(9, 4, 12, 3, '#1d4ed8');
      px(18, 2, 4, 4, '#f8fafc');
    } else if (cfg.head === 'hood' || cfg.head === 'catHood') {
      px(7, 5, 17, 4, cfg.armor);
      px(7, 8, 3, 9, cfg.armor); px(21, 8, 3, 9, cfg.armor);
      if (cfg.head === 'catHood') { px(8, 2, 4, 4, cfg.armor); px(19, 2, 4, 4, cfg.armor); px(9, 3, 2, 2, trim); px(20, 3, 2, 2, trim); }
    } else if (cfg.head === 'headset') {
      px(8, 6, 15, 2, '#38bdf8'); px(7, 9, 3, 5, '#facc15'); px(21, 9, 3, 5, '#facc15');
    } else if (cfg.head === 'horns') {
      px(8, 2, 3, 5, '#f59e0b'); px(20, 2, 3, 5, '#f59e0b');
    } else if (cfg.head === 'halo') {
      px(10, 1, 11, 2, '#fde047'); px(9, 2, 2, 1, '#fde047'); px(20, 2, 2, 1, '#fde047');
    }
  }

  // 6. 右手專屬武器
  const wc = cfg.wCol || '#50e0e1';
  const wType = cfg.weapon;
  if (wType === 'sword' || wType === 'katana' || wType === 'greatsword') {
    const bw = wType === 'greatsword' ? 4 : 2;
    px(24, 5, bw + 2, 17, OL);
    px(25, 6, bw, 15, wc);
    px(25, 6, 1, 13, '#ffffff');
    px(23, 20, bw + 4, 2, '#fbbf24');
    px(25, 22, 2, 4, '#78350f');
  } else if (wType === 'spear') {
    px(25, 2, 2, 28, '#92400e');
    px(24, 1, 4, 6, wc); px(25, 1, 2, 4, '#ffffff');
  } else if (wType === 'hammer' || wType === 'axe' || wType === 'wrench') {
    px(25, 9, 2, 20, '#78350f');
    px(22, 6, 8, 7, OL); px(23, 7, 6, 5, wc);
    if (wType === 'wrench') px(25, 6, 2, 3, '#000000');
  } else if (wType === 'bow' || wType === 'wingbow') {
    px(23, 8, 2, 18, '#e2e8f0');
    px(24, 7, 3, 2, wc); px(26, 9, 2, 4, wc); px(27, 13, 2, 6, wc); px(26, 19, 2, 4, wc); px(24, 23, 3, 2, wc);
    if (wType === 'wingbow') { px(25, 5, 4, 3, '#fde047'); px(25, 24, 4, 3, '#fde047'); }
  } else if (wType === 'crossbow' || wType === 'rifle') {
    px(21, 17, 10, 5, OL);
    px(22, 18, 8, 3, '#334155');
    px(24, 18, 6, 1, wc);
  } else {
    // 各式元素法杖
    px(25, 9, 2, 20, '#78350f');
    px(23, 3, 6, 7, OL);
    px(24, 4, 4, 5, wc);
    px(25, 5, 2, 2, '#ffffff');
  }

  // 放大 3 倍至 96x96 保持銳利像素邊緣
  const out = document.createElement('canvas');
  out.width = 96; out.height = 96;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(tiny, 0, 0, 32, 32, 0, 0, 96, 96);
  return { canvas: out, bx: 9, by: 3, bw: 81, bh: 90 };
}

export function getHeroSkinRenderable(job, skinIdx, assets) {
  const safeJob = HERO_SKINS[job] ? job : 'WARRIOR';
  const list = HERO_SKINS[safeJob];
  const idx = Math.max(0, Math.min(list.length - 1, Number(skinIdx) || 0));

  if (idx === 0) {
    const im = assets?.hero;
    if (im && im.complete && im.naturalWidth > 0) {
      return getCleanSprite('hero', HERO_COL[safeJob] ?? 0, im);
    }
  }

  const key = `${safeJob}:${idx}`;
  if (skinCanvasCache.has(key)) return skinCanvasCache.get(key);
  const built = buildProceduralHeroSprite(list[idx] || list[1]);
  skinCanvasCache.set(key, built);
  return built;
}

export function getHeroSkinDataUrl(job, skinIdx, assets) {
  const sp = getHeroSkinRenderable(job, skinIdx, assets);
  const cv = document.createElement('canvas');
  cv.width = 96; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const scale = Math.min(86 / sp.bw, 86 / sp.bh);
  const dw = sp.bw * scale, dh = sp.bh * scale;
  ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, (96 - dw) / 2, 92 - dh, dw, dh);
  return cv.toDataURL('image/png');
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function minPaletteDist(r, g, b, palette) {
  let best = 999;
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    const d = colorDist(r, g, b, p[0], p[1], p[2]);
    if (d < best) best = d;
  }
  return best;
}

function cleanImageRegion(im, sx, sy, sw, sh, maxDim = 112, insetRatio = 0.03) {
  const padX = Math.floor(sw * insetRatio), padY = Math.floor(sh * insetRatio);
  const cropW = Math.max(1, sw - padX * 2), cropH = Math.max(1, sh - padY * 2);
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const w = Math.max(16, Math.round(cropW * scale));
  const h = Math.max(16, Math.round(cropH * scale));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, sx + padX, sy + padY, cropW, cropH, 0, 0, w, h);

  let imgData;
  try { imgData = ctx.getImageData(0, 0, w, h); } catch (e) { return { canvas: cv, bx: 0, by: 0, bw: w, bh: h }; }

  const data = imgData.data;
  const palette = [];
  const addBorderSample = (x, y) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] < 20) return;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    if (minPaletteDist(r, g, b, palette) > 22 && palette.length < 10) palette.push([r, g, b]);
  };

  for (let x = 0; x < w; x += 2) { addBorderSample(x, 0); addBorderSample(x, h - 1); }
  for (let y = 0; y < h; y += 2) { addBorderSample(0, y); addBorderSample(w - 1, y); }

  if (palette.length > 0) {
    const runFlood = (threshold, feather) => {
      const copy = new Uint8ClampedArray(data);
      const visited = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0, tail = 0;

      const tryPush = (x, y) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        const i = p * 4;
        if (copy[i + 3] < 20 || minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette) <= threshold) {
          visited[p] = 1; copy[i + 3] = 0; q[tail++] = p;
        }
      };

      for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
      for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }

      while (head < tail) {
        const p = q[head++];
        const x = p % w, y = (p / w) | 0;
        tryPush(x + 1, y); tryPush(x - 1, y); tryPush(x, y + 1); tryPush(x, y - 1);
      }

      let opaqueCount = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = y * w + x, i = p * 4;
          if (copy[i + 3] === 0) continue;
          const nearBg =
            (x > 0 && copy[i - 4 + 3] === 0) || (x < w - 1 && copy[i + 4 + 3] === 0) ||
            (y > 0 && copy[i - w * 4 + 3] === 0) || (y < h - 1 && copy[i + w * 4 + 3] === 0);
          if (nearBg) {
            const d = minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette);
            if (d < feather) copy[i + 3] = Math.max(0, Math.floor(((d - threshold) / (feather - threshold)) * 255));
          }
          if (copy[i + 3] > 35) opaqueCount++;
        }
      }
      return { copy, opaqueCount };
    };

    let res = runFlood(46, 68);
    if (res.opaqueCount < w * h * 0.05) res = runFlood(24, 38);
    imgData.data.set(res.copy);
    ctx.putImageData(imgData, 0, 0);
  }

  let minX = w, minY = h, maxX = 0, maxY = 0, found = false;
  const finalData = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (finalData[(y * w + x) * 4 + 3] > 35) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }
  if (!found) return { canvas: cv, bx: 0, by: 0, bw: w, bh: h };
  return { canvas: cv, bx: minX, by: minY, bw: Math.max(1, maxX - minX + 1), bh: Math.max(1, maxY - minY + 1) };
}

function getCleanSprite(kind, index, im) {
  const cols = kind === 'hero' ? 3 : 5;
  const rows = kind === 'hero' ? 1 : 4;
  const safeIdx = ((index % (cols * rows)) + (cols * rows)) % (cols * rows);
  const key = `${kind}:${safeIdx}`;
  if (cellCache.has(key)) return cellCache.get(key);

  const cellW = im.naturalWidth / cols;
  const cellH = im.naturalHeight / rows;
  const ix = (safeIdx % cols) * cellW;
  const iy = Math.floor(safeIdx / cols) * cellH;
  const cleaned = cleanImageRegion(im, ix, iy, cellW, cellH, kind === 'bosses' ? 144 : 112, 0.035);
  cellCache.set(key, cleaned);
  return cleaned;
}

function cleanStaticUiImages() {
  document.querySelectorAll('.login-art img, #townHeroImage, .brand-emblem').forEach((img) => {
    if (img.dataset.cleaned === '1') return;
    const apply = () => {
      if (!img.naturalWidth || img.dataset.cleaned === '1') return;
      img.dataset.cleaned = '1';
      const cleaned = cleanImageRegion(img, 0, 0, img.naturalWidth, img.naturalHeight, 360, 0.01);
      try { img.src = cleaned.canvas.toDataURL('image/png'); } catch (e) {}
    };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener('load', apply, { once: true });
  });
}

function syncEntity(id, x, y, hp, now, onDamaged) {
  let tr = trackers.get(id);
  if (!tr || Math.abs(tr.tx - x) + Math.abs(tr.ty - y) > 6) {
    tr = {
      rx: x, ry: y, sx: x, sy: y, tx: x, ty: y,
      moveStart: 0, flip: false, phase: Math.random() * Math.PI * 2,
      lastHp: hp, hurtUntil: 0, lungeX: 0, lungeY: 0, lungeUntil: 0
    };
    trackers.set(id, tr);
    return tr;
  }
  if (tr.tx !== x || tr.ty !== y) {
    if (x < tr.tx) tr.flip = true;
    else if (x > tr.tx) tr.flip = false;
    tr.sx = tr.rx; tr.sy = tr.ry;
    tr.tx = x; tr.ty = y;
    tr.moveStart = now;
  }
  if (hp != null && tr.lastHp != null && hp < tr.lastHp) {
    tr.hurtUntil = now + 200;
    if (onDamaged) onDamaged(tr);
  }
  tr.lastHp = hp;

  const moveDur = 150;
  if (now - tr.moveStart < moveDur) {
    const t = (now - tr.moveStart) / moveDur;
    const ease = 1 - (1 - t) * (1 - t);
    tr.rx = tr.sx + (tr.tx - tr.sx) * ease;
    tr.ry = tr.sy + (tr.ty - tr.sy) * ease;
    tr.hop = Math.sin(t * Math.PI) * 0.22;
    tr.tilt = Math.sin(t * Math.PI * 2) * 0.09;
  } else {
    tr.rx = tr.tx; tr.ry = tr.ty;
    tr.hop = 0; tr.tilt = 0;
  }
  return tr;
}

function spawnAttackFx(x, y, job, now) {
  const color = job === 'MAGE' ? '#ff7bb0' : job === 'RANGER' ? '#50e0e1' : '#ffc857';
  fxList.push({ x, y, color, job: job || 'WARRIOR', start: now, dur: 260 });
}

export function spawnProjectileFx(sx, sy, tx, ty, style = 'arrow') {
  const pTr = trackers.get('player');
  if (pTr) {
    if (tx < sx) pTr.flip = true;
    else if (tx > sx) pTr.flip = false;
  }
  projectiles.push({ sx, sy, tx, ty, style, start: performance.now(), dur: 170 });
}

export function attachVisualEngine(state, zoneFor, BOSSES, tx, statsFn) {
  engineRefs = { state, zoneFor, BOSSES, tx, statsFn };
  injectEnhancementStyles();
  const cv = document.getElementById('dungeonCanvas');
  if (cv && cv.width < 720) { cv.width = 720; cv.height = 720; }
  cleanStaticUiImages();
  if (loopStarted) return;
  loopStarted = true;

  const tick = (now) => {
    cleanStaticUiImages();
    if (engineRefs.state.dungeon && !document.getElementById('dungeonView')?.classList.contains('hidden')) {
      drawFrame(now);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function renderDungeonAnimated(state, zoneFor, BOSSES, tx, statsFn) {
  if (!engineRefs) attachVisualEngine(state, zoneFor, BOSSES, tx, statsFn);
  else if (statsFn) engineRefs.statsFn = statsFn;
  updateHudDom(state, zoneFor, BOSSES, tx);
  return true;
}

function updateHudDom(state, zoneFor, BOSSES, tx) {
  const d = state.dungeon;
  if (!d) return;
  const z = zoneFor(d.floor);
  const elFloor = document.getElementById('floorLabel');
  const elZone = document.getElementById('zoneLabel');
  const elProg = document.getElementById('floorProgress');
  const mapBtn = document.getElementById('mapButton');
  if (elFloor) elFloor.textContent = d.floor;
  if (elZone) elZone.textContent = tx(z.zh, z.en);
  if (elProg) elProg.textContent = Math.min(100, Math.floor(d.discovered.size / (d.size * d.size) * 100)) + '%';
  if (mapBtn) mapBtn.textContent = d.zoomOut ? tx('🔍 放大視角 (9×9)', 'Zoom In (9×9)') : tx('🗺️ 廣角視角 (13×13)', 'Zoom Out (13×13)');

  const b = document.getElementById('bossBanner');
  if (b) {
    if (d.floor % 5 === 0 && !d.bossDefeated && !d._bannerShown) d._bannerShown = Date.now();
    if (d.floor % 5 === 0 && !d.bossDefeated && Date.now() - d._bannerShown < 1800) {
      const boss = BOSSES[d.floor / 5 - 1];
      b.classList.remove('hidden');
      b.textContent = `⚠️ BOSS ${d.floor}F\n${tx(boss.nameZh, boss.nameEn)}\n【${boss.gimmick}】`;
    } else {
      b.classList.add('hidden');
    }
  }
  const rg = document.getElementById('runGold'), re = document.getElementById('runExp'), rk = document.getElementById('runKills');
  if (rg) rg.textContent = d.runGold;
  if (re) re.textContent = d.runExp;
  if (rk) rk.textContent = d.runKills;

  const cv = document.getElementById('minimap');
  if (cv) {
    const ctx = cv.getContext('2d'), s = cv.width / d.size;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < d.size; y++) {
      for (let x = 0; x < d.size; x++) {
        const seen = d.discovered.has(`${x},${y}`);
        ctx.fillStyle = seen ? (d.grid[y][x] ? '#24516b' : '#02070d') : '#06111c';
        ctx.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s));
      }
    }
    ctx.fillStyle = '#50e0e1';
    ctx.fillRect(d.player.x * s, d.player.y * s, Math.max(4, s), Math.max(4, s));
    d.enemies.forEach((e) => {
      ctx.fillStyle = '#ff6f91';
      ctx.fillRect(e.x * s, e.y * s, Math.max(3, s), Math.max(3, s));
    });
  }
}

function drawFrame(now) {
  const { state, zoneFor, statsFn } = engineRefs;
  const d = state.dungeon;
  if (!d) return;
  const c = document.getElementById('dungeonCanvas');
  if (!c) return;
  if (c.width < 720) { c.width = 720; c.height = 720; }
  const ctx = c.getContext('2d');

  const view = d.zoomOut ? 13 : 9;
  const half = (view - 1) / 2;
  const tile = c.width / view;
  ctx.clearRect(0, 0, c.width, c.height);

  const p = state.player?.rpg || {};
  const st = statsFn ? statsFn() : { maxHp: 100, maxMp: 30 };
  const job = p.job || 'WARRIOR';
  const pTr = syncEntity('player', d.player.x, d.player.y, p.hp ?? st.maxHp, now);

  const camX = pTr.rx - half, camY = pTr.ry - half;
  const z = zoneFor(d.floor);
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);

  // 嚴格對應三職業射程：戰士 1格 ｜ 法師魔彈 2格 (近攻模式 1格) ｜ 弓手 3格
  const atkRange = job === 'RANGER' ? 3 : (job === 'MAGE' ? (state.mageAtkMode === 'melee' ? 1 : 2) : 1);

  const startX = Math.floor(camX) - 1, startY = Math.floor(camY) - 1;
  for (let gy = startY; gy <= startY + view + 2; gy++) {
    for (let gx = startX; gx <= startX + view + 2; gx++) {
      const px = (gx - camX) * tile, py = (gy - camY) * tile;
      const seen = d.discovered.has(`${gx},${gy}`);
      const walk = d.grid[gy]?.[gx] === 1;
      if (!seen) {
        ctx.fillStyle = '#02060c';
        ctx.fillRect(px, py, tile + 1, tile + 1);
        continue;
      }
      if (!walk) {
        ctx.fillStyle = '#071322';
        ctx.fillRect(px, py, tile + 1, tile + 1);
        if (d.grid[gy + 1]?.[gx] === 1) {
          ctx.fillStyle = '#14304b';
          ctx.fillRect(px, py + tile - 10, tile + 1, 10);
        }
        continue;
      }
      ctx.fillStyle = z.colors[0];
      ctx.fillRect(px, py, tile + 1, tile + 1);
      ctx.fillStyle = z.colors[1];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(px + 3, py + 3, tile - 6, tile - 6);
      ctx.globalAlpha = 1;

      if ((gx * 3 + gy * 5) % 9 === 0) {
        ctx.fillStyle = z.colors[2];
        ctx.globalAlpha = 0.35 + pulse * 0.45;
        ctx.fillRect(px + tile * 0.43, py + tile * 0.43, 5, 5);
        ctx.globalAlpha = 1;
      }

      const gridDist = Math.max(Math.abs(gx - d.player.x), Math.abs(gy - d.player.y));
      if (atkRange > 1 && gridDist >= 1 && gridDist <= atkRange) {
        ctx.strokeStyle = job === 'RANGER' ? 'rgba(80, 224, 225, 0.26)' : 'rgba(255, 123, 176, 0.28)';
      } else {
        ctx.strokeStyle = 'rgba(80, 224, 225, 0.1)';
      }
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, tile, tile);
    }
  }

  const inSight = (x, y) => Math.abs(x - d.player.x) <= 6 && Math.abs(y - d.player.y) <= 6;

  if (d.tiles.portal.active && inSight(d.tiles.portal.x, d.tiles.portal.y)) {
    const px = (d.tiles.portal.x - camX + 0.5) * tile;
    const py = (d.tiles.portal.y - camY + 0.5) * tile;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(now * 0.0025);
    ctx.strokeStyle = '#50e0e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(-tile * 0.29, -tile * 0.29, tile * 0.58, tile * 0.58);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#a7ffff';
    ctx.strokeRect(-tile * 0.22, -tile * 0.22, tile * 0.44, tile * 0.44);
    ctx.restore();
  }
  if (d.tiles.stairs.active && inSight(d.tiles.stairs.x, d.tiles.stairs.y)) {
    const sx = (d.tiles.stairs.x - camX) * tile, sy = (d.tiles.stairs.y - camY) * tile;
    const pad = Math.floor(tile * 0.18);
    ctx.fillStyle = '#040b14';
    ctx.fillRect(sx + pad, sy + pad, tile - pad * 2, tile - pad * 2);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255, 200, 87, ${0.9 - i * 0.22})`;
      ctx.fillRect(sx + pad + 4 + i * 4, sy + pad + 5 + i * Math.floor(tile * 0.15), tile - (pad + 4 + i * 4) * 2, 5);
    }
  }

  const drawAnimatedActor = (tr, kind, spriteIdx, fallbackIcon, scaleMult, isFlying, isBoss, hpRatio, isPlayer, inAtkRange) => {
    const basePx = (tr.rx - camX + 0.5) * tile;
    const basePy = (tr.ry - camY + (isPlayer ? 0.78 : 0.85)) * tile;

    let lx = 0, ly = 0;
    if (now < tr.lungeUntil) {
      const lt = 1 - (tr.lungeUntil - now) / 160;
      const punch = Math.sin(lt * Math.PI);
      lx = tr.lungeX * punch * tile * 0.36;
      ly = tr.lungeY * punch * tile * 0.36;
    }

    const wave = Math.sin(now * 0.0055 + tr.phase);
    const hoverPx = isFlying ? (7 + wave * 4.5) : 0;
    const hopPx = (tr.hop || 0) * tile;
    const squashX = isFlying ? 1 : (1 - wave * 0.045);
    const stretchY = isFlying ? 1 : (1 + wave * 0.065);
    const hurtShake = now < tr.hurtUntil ? Math.sin(now * 0.09) * 4.5 : 0;

    if (!isPlayer && inAtkRange) {
      ctx.save();
      ctx.translate(basePx, basePy - 3);
      ctx.scale(1, 0.45);
      ctx.strokeStyle = `rgba(255, 200, 87, ${0.42 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (isBoss) {
      ctx.save();
      ctx.translate(basePx, basePy - 4);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = `rgba(255, 111, 145, ${0.5 + pulse * 0.4})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const shadowScale = Math.max(0.55, 1 - (hoverPx + hopPx) / (tile * 1.1));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(basePx + lx, basePy - 2 + ly, tile * 0.31 * shadowScale * scaleMult, tile * 0.12 * shadowScale * scaleMult, 0, 0, Math.PI * 2);
    ctx.fill();

    const targetSize = tile * 0.96 * scaleMult;
    ctx.save();
    ctx.translate(basePx + lx + hurtShake, basePy - hoverPx - hopPx + ly);
    ctx.rotate(tr.tilt || 0);
    ctx.scale((tr.flip ? -1 : 1) * squashX, stretchY);
    if (now < tr.hurtUntil) ctx.filter = 'brightness(2.4) saturate(1.6)';

    if (isPlayer) {
      // 主角根據玩家所選模樣 (0~8) 繪製專屬像素外觀！
      const sp = getHeroSkinRenderable(job, p.skin || 0, state.assets);
      const aspect = sp.bw / sp.bh;
      let drawW = targetSize, drawH = targetSize;
      if (aspect > 1) drawH = targetSize / aspect;
      else drawW = targetSize * aspect;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
    } else {
      const im = state.assets[kind];
      if (im && im.complete && im.naturalWidth > 0) {
        const sp = getCleanSprite(kind, spriteIdx, im);
        const aspect = sp.bw / sp.bh;
        let drawW = targetSize, drawH = targetSize;
        if (aspect > 1) drawH = targetSize / aspect;
        else drawW = targetSize * aspect;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
      } else {
        ctx.font = `${Math.floor(targetSize * 0.78)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(fallbackIcon || '👾', 0, 0);
      }
    }
    ctx.restore();

    if (isPlayer) {
      const curHp = Math.max(0, p.hp ?? st.maxHp);
      const curMp = Math.max(0, p.mp ?? st.maxMp);
      const pHpRatio = Math.max(0, Math.min(1, curHp / Math.max(1, st.maxHp)));
      const pMpRatio = Math.max(0, Math.min(1, curMp / Math.max(1, st.maxMp)));
      const barW = Math.round(tile * 0.84);
      const hpH = 6, mpH = 5;
      const bx = Math.round(basePx - barW / 2);
      const by = Math.round(basePy + 4);

      ctx.fillStyle = 'rgba(4, 10, 18, 0.92)';
      ctx.fillRect(bx - 2, by - 2, barW + 4, hpH + mpH + 5);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, by, barW, hpH);
      ctx.fillStyle = pHpRatio > 0.5 ? '#4ade80' : pHpRatio > 0.25 ? '#fbbf24' : '#ff4f6d';
      ctx.fillRect(bx, by, Math.round(barW * pHpRatio), hpH);

      if ((p.shield || 0) > 0) {
        ctx.strokeStyle = '#50e0e1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 1, by - 1, barW + 2, hpH + 2);
      }

      const mpY = by + hpH + 1;
      ctx.fillStyle = '#172554';
      ctx.fillRect(bx, mpY, barW, mpH);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, mpY, Math.round(barW * pMpRatio), mpH);
      return;
    }

    if (hpRatio != null && hpRatio < 1) {
      const bw = tile * (isBoss ? 1.15 : 0.78);
      const bh = isBoss ? 7 : 5;
      const bx = basePx - bw / 2;
      const by = basePy - targetSize - hoverPx - hopPx - 8;
      ctx.fillStyle = 'rgba(4, 10, 18, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = isBoss ? '#ff4f79' : '#7cf29a';
      ctx.fillRect(bx, by, bw * Math.max(0, hpRatio), bh);
    }
  };

  const actors = [];
  const isBossFloor = d.floor % 5 === 0;
  d.enemies.forEach((e, idx) => {
    const eid = e.id || (e._vid = e._vid || `boss_${d.floor}_${idx}`);
    const gDist = Math.max(Math.abs(e.x - d.player.x), Math.abs(e.y - d.player.y));
    const tr = syncEntity(eid, e.x, e.y, e.hp, now, () => {
      if (gDist <= 1) {
        pTr.lungeX = Math.sign(e.x - d.player.x);
        pTr.lungeY = Math.sign(e.y - d.player.y);
        pTr.lungeUntil = now + 165;
      }
      if (e.x < d.player.x) pTr.flip = true;
      else if (e.x > d.player.x) pTr.flip = false;
      spawnAttackFx(e.x, e.y, job, now);
    });
    if (!inSight(e.x, e.y)) return;
    const label = e.name || e.nameZh || '';
    const flying = FLYING_KEYWORDS.some((k) => label.includes(k));
    const spIdx = isBossFloor ? Math.max(0, Math.floor(d.floor / 5) - 1) : (MOB_INDEX[label] ?? (idx % 20));
    actors.push({
      y: tr.ry,
      draw: () => drawAnimatedActor(
        tr, isBossFloor ? 'bosses' : 'mobs', spIdx, e.icon || '👾',
        isBossFloor ? 1.35 : 1.0, flying, isBossFloor, e.hp / (e.maxHp || e.hp || 1), false, gDist <= atkRange
      )
    });
  });

  actors.push({
    y: pTr.ry,
    draw: () => drawAnimatedActor(pTr, 'hero', HERO_COL[job] ?? 0, '⚔️', 1.06, false, false, null, true, false)
  });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    const t = (now - pr.start) / pr.dur;
    if (t >= 1) { projectiles.splice(i, 1); continue; }
    const curX = (pr.sx + (pr.tx - pr.sx) * t - camX + 0.5) * tile;
    const curY = (pr.sy + (pr.ty - pr.sy) * t - camY + 0.45) * tile;
    const ang = Math.atan2(pr.ty - pr.sy, pr.tx - pr.sx);

    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(ang);
    if (pr.style === 'arrow') {
      ctx.strokeStyle = '#50e0e1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(4, -6); ctx.lineTo(4, 6);
      ctx.closePath();
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#ff7bb0');
      grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (let i = fxList.length - 1; i >= 0; i--) {
    const fx = fxList[i];
    const t = (now - fx.start) / fx.dur;
    if (t >= 1) { fxList.splice(i, 1); continue; }
    const cx = (fx.x - camX + 0.5) * tile;
    const cy = (fx.y - camY + 0.45) * tile;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 4.5 * (1 - t * 0.5);
    if (fx.job === 'WARRIOR') {
      ctx.beginPath();
      ctx.arc(0, 0, tile * (0.3 + t * 0.35), -Math.PI * 0.75 + t, Math.PI * 0.35 + t);
      ctx.stroke();
    } else if (fx.job === 'RANGER') {
      for (let k = 0; k < 4; k++) {
        const ang = (Math.PI / 2) * k + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 5, Math.sin(ang) * 5);
        ctx.lineTo(Math.cos(ang) * tile * 0.56 * t, Math.sin(ang) * tile * 0.56 * t);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = fx.color;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 / 6) * k + t * 2;
        const r = tile * 0.52 * t;
        ctx.fillRect(Math.cos(ang) * r - 4, Math.sin(ang) * r - 4, 7, 7);
      }
    }
    ctx.restore();
  }
}
