// src/pixelSprites.js — 32×32 純像素美術生成引擎（27款職業 + 25款理科怪 + 5區像素迷宮地磚 + 寶箱與戰利品）
import { MOBS, ZONES, RARITY_TIERS } from './gameData.js';

const cellCache = new Map();
const skinCanvasCache = new Map();
const mobCanvasCache = new Map();
const tileCanvasCache = new Map();
const propCanvasCache = new Map();

export const HERO_COL = { WARRIOR: 0, RANGER: 1, MAGE: 2 };

// ==================== 三大職業 × 9 款角色模樣定義（完整保留 27 款） ====================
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

// ==================== 色彩輔助與 3x 放大器 ====================
export function shadeHex(hex, factor) {
  const clean = String(hex || '#888888').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16) || 0;
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function upscale32To96(tiny) {
  const out = document.createElement('canvas');
  out.width = 96; out.height = 96;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(tiny, 0, 0, 32, 32, 0, 0, 96, 96);

  // 自動計算像素邊界，讓陰影與腳底血條精準對齊
  const data = octx.getImageData(0, 0, 96, 96).data;
  let minX = 96, minY = 96, maxX = 0, maxY = 0, found = false;
  for (let y = 0; y < 96; y += 3) {
    for (let x = 0; x < 96; x += 3) {
      if (data[(y * 96 + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x + 2 > maxX) maxX = x + 2;
        if (y < minY) minY = y;
        if (y + 2 > maxY) maxY = y + 2;
        found = true;
      }
    }
  }
  if (!found) return { canvas: out, bx: 6, by: 6, bw: 84, bh: 84 };
  return { canvas: out, bx: minX, by: minY, bw: Math.max(12, maxX - minX + 1), bh: Math.max(12, maxY - minY + 1) };
}

// ==================== 1. 英雄 27 款像素造型生成 ====================
function buildProceduralHeroSprite(cfg) {
  const tiny = document.createElement('canvas');
  tiny.width = 32; tiny.height = 32;
  const c = tiny.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  const OL = '#0b1220';
  const skin = '#ffe0c4', skinSh = '#eab38f';
  const hair = cfg.hair, hairHi = shadeHex(hair, 1.28), hairSh = shadeHex(hair, 0.72);
  const arm = cfg.armor, armSh = shadeHex(arm, 0.72), trim = cfg.trim;

  if (cfg.cape) {
    px(8, 17, 15, 11, OL);
    px(9, 18, 13, 9, cfg.cape);
    px(9, 25, 13, 2, shadeHex(cfg.cape, 0.7));
  }
  px(10, 27, 4, 4, OL); px(17, 27, 4, 4, OL);
  px(11, 28, 2, 2, '#334155'); px(18, 28, 2, 2, '#334155');

  px(9, 17, 13, 11, OL);
  px(10, 18, 11, 9, arm);
  px(10, 24, 11, 3, armSh);
  px(14, 18, 3, 9, trim);

  px(7, 18, 3, 6, OL); px(21, 18, 3, 6, OL);
  px(8, 19, 2, 4, arm); px(21, 19, 2, 4, arm);
  px(8, 23, 2, 2, skin); px(21, 23, 2, 2, skin);

  if (cfg.shield) {
    px(4, 17, 6, 9, OL); px(5, 18, 4, 7, cfg.shield); px(6, 19, 2, 5, '#ffffff');
  } else if (cfg.book) {
    px(4, 19, 6, 6, OL); px(5, 20, 4, 4, cfg.book); px(6, 21, 2, 2, '#fef08a');
  }

  if (cfg.hairStyle === 'ponytail') {
    px(5, 9, 4, 9, OL); px(6, 10, 3, 7, hairSh);
  } else if (cfg.hairStyle === 'twintail') {
    px(5, 10, 4, 10, OL); px(22, 10, 4, 10, OL);
    px(6, 11, 2, 8, hair); px(23, 11, 2, 8, hair);
  } else if (cfg.hairStyle === 'long') {
    px(7, 11, 17, 10, OL); px(8, 12, 15, 8, hairSh);
  }

  px(8, 6, 15, 12, OL);
  px(9, 8, 13, 9, skin);
  px(9, 15, 13, 2, skinSh);

  if (cfg.head === 'helm') {
    px(8, 5, 15, 13, OL);
    px(9, 6, 13, 11, arm);
    px(11, 7, 9, 3, shadeHex(arm, 1.25));
    px(10, 12, 11, 2, '#0f172a');
    px(14, 10, 3, 7, trim);
    px(13, 2, 5, 4, '#ef4444');
  } else {
    px(11, 12, 2, 3, '#0f172a'); px(18, 12, 2, 3, '#0f172a');
    px(11, 12, 1, 1, '#ffffff'); px(18, 12, 1, 1, '#ffffff');
    px(10, 14, 1, 1, '#fda4af'); px(20, 14, 1, 1, '#fda4af');

    px(9, 6, 13, 4, hair);
    px(11, 7, 9, 1, hairHi);
    px(9, 9, 2, 5, hair); px(20, 9, 2, 5, hair);
    px(13, 9, 3, 2, hair);
    if (cfg.hairStyle === 'spiky') {
      px(8, 4, 3, 3, hair); px(13, 3, 4, 3, hair); px(19, 4, 3, 3, hair);
    }

    if (cfg.head === 'glasses') {
      px(10, 11, 4, 4, '#1e293b'); px(17, 11, 4, 4, '#1e293b');
      px(11, 12, 2, 2, '#bae6fd'); px(18, 12, 2, 2, '#bae6fd');
      px(14, 12, 3, 1, '#1e293b');
    } else if (cfg.head === 'visor') {
      px(10, 11, 11, 3, 'rgba(80, 224, 225, 0.85)'); px(11, 11, 4, 1, '#ffffff');
    } else if (cfg.head === 'mask') {
      px(9, 14, 13, 3, '#1e293b'); px(11, 14, 9, 1, trim);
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
      px(6, 6, 19, 3, '#1e3a8a'); px(9, 4, 12, 3, '#1d4ed8'); px(18, 2, 4, 4, '#f8fafc');
    } else if (cfg.head === 'hood' || cfg.head === 'catHood') {
      px(7, 5, 17, 4, cfg.armor);
      px(7, 8, 3, 9, cfg.armor); px(21, 8, 3, 9, cfg.armor);
      if (cfg.head === 'catHood') {
        px(8, 2, 4, 4, cfg.armor); px(19, 2, 4, 4, cfg.armor);
        px(9, 3, 2, 2, trim); px(20, 3, 2, 2, trim);
      }
    } else if (cfg.head === 'headset') {
      px(8, 6, 15, 2, '#38bdf8'); px(7, 9, 3, 5, '#facc15'); px(21, 9, 3, 5, '#facc15');
    } else if (cfg.head === 'horns') {
      px(8, 2, 3, 5, '#f59e0b'); px(20, 2, 3, 5, '#f59e0b');
    } else if (cfg.head === 'halo') {
      px(10, 1, 11, 2, '#fde047'); px(9, 2, 2, 1, '#fde047'); px(20, 2, 2, 1, '#fde047');
    }
  }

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
    px(21, 17, 10, 5, OL); px(22, 18, 8, 3, '#334155'); px(24, 18, 6, 1, wc);
  } else {
    px(25, 9, 2, 20, '#78350f');
    px(23, 3, 6, 7, OL); px(24, 4, 4, 5, wc); px(25, 5, 2, 2, '#ffffff');
  }

  return upscale32To96(tiny);
}

// ==================== 2. 全新 25 款理科小怪像素生成引擎 ====================
function buildProceduralMobSprite(mob) {
  const tiny = document.createElement('canvas');
  tiny.width = 32; tiny.height = 32;
  const c = tiny.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  const OL = '#080e1a';
  const body = mob.body || '#64748b';
  const hi = shadeHex(body, 1.32);
  const sh = shadeHex(body, 0.68);
  const acc = mob.accent || '#fbbf24';
  const acc2 = mob.accent2 || shadeHex(acc, 0.8);
  const eye = mob.eye || '#ef4444';

  switch (mob.shape) {
    case 'slime': {
      // 齒輪／水銀史萊姆（頭頂嵌有小齒輪或導電天線）
      px(13, 6, 6, 5, OL); px(14, 7, 4, 4, acc); px(15, 5, 2, 2, acc);
      px(6, 13, 20, 15, OL);
      px(8, 11, 16, 16, OL);
      px(8, 13, 16, 13, body);
      px(7, 16, 18, 10, body);
      px(7, 23, 18, 3, sh);
      px(10, 14, 5, 2, hi);
      px(10, 19, 3, 3, OL); px(19, 19, 3, 3, OL);
      px(11, 19, 2, 2, eye); px(19, 19, 2, 2, eye);
      px(11, 19, 1, 1, '#ffffff'); px(19, 19, 1, 1, '#ffffff');
      break;
    }
    case 'spring': {
      // 螺旋彈簧怪（金屬彈簧圈 + 頂部發光感應頭）
      px(9, 5, 14, 8, OL); px(10, 6, 12, 6, acc);
      px(11, 8, 3, 3, OL); px(18, 8, 3, 3, OL);
      px(12, 8, 2, 2, eye); px(18, 8, 2, 2, eye);
      for (let y = 14; y <= 25; y += 4) {
        px(8, y, 16, 3, OL);
        px(9, y + 1, 14, 2, y % 8 === 2 ? hi : body);
        px(11, y + 3, 10, 2, sh);
      }
      break;
    }
    case 'scorpion': {
      // 游標卡尺蠍／石蕊變色蜥（雙鉗 + 高舉刻度毒尾）
      px(18, 4, 8, 4, OL); px(19, 5, 6, 2, acc);
      px(22, 7, 4, 9, OL); px(23, 8, 2, 7, body);
      px(8, 15, 15, 10, OL); px(9, 16, 13, 8, body);
      px(10, 17, 11, 2, acc); // 刻度條紋
      px(3, 13, 6, 6, OL); px(4, 14, 4, 4, acc); // 左巨鉗
      px(3, 21, 6, 5, OL); px(4, 22, 4, 3, acc2); // 右巨鉗
      px(10, 19, 2, 2, eye); px(14, 19, 2, 2, eye);
      px(9, 25, 2, 4, OL); px(14, 25, 2, 4, OL); px(19, 25, 2, 4, OL);
      break;
    }
    case 'bat': {
      // 音叉蝙蝠／滴定蝠／乾冰石像鬼（雙翼展開 + 頭頂U型音叉角）
      px(11, 4, 2, 6, acc); px(19, 4, 2, 6, acc); px(11, 9, 10, 2, acc);
      px(2, 11, 9, 11, OL); px(21, 11, 9, 11, OL);
      px(3, 12, 7, 8, sh); px(22, 12, 7, 8, sh);
      px(4, 13, 5, 3, acc); px(23, 13, 5, 3, acc);
      px(10, 11, 12, 12, OL); px(11, 12, 10, 10, body);
      px(12, 15, 3, 3, eye); px(17, 15, 3, 3, eye);
      px(13, 20, 1, 2, '#ffffff'); px(18, 20, 1, 2, '#ffffff');
      break;
    }
    case 'beetle': {
      // 砝碼鐵甲蟲（厚重金屬圓頂 + 頂部砝碼提把）
      px(12, 4, 8, 5, OL); px(13, 5, 6, 3, acc); px(14, 6, 4, 2, OL);
      px(6, 10, 20, 16, OL);
      px(7, 11, 18, 14, body);
      px(9, 12, 14, 3, hi);
      px(15, 11, 2, 13, OL); // 甲殼中縫
      px(9, 20, 3, 3, eye); px(20, 20, 3, 3, eye);
      px(4, 16, 3, 3, OL); px(25, 16, 3, 3, OL);
      px(5, 24, 3, 4, OL); px(24, 24, 3, 4, OL);
      break;
    }
    case 'flaskGhost': {
      // 萊頓瓶電靈／燒杯強酸果凍（透明玻璃瓶身 + 內部沸騰液體）
      px(11, 4, 10, 4, OL); px(12, 5, 8, 2, '#e2e8f0');
      px(13, 2, 6, 3, acc); // 瓶塞或電極棒
      px(7, 8, 18, 20, OL);
      px(8, 9, 16, 18, '#cbd5e1'); // 玻璃外框
      px(9, 10, 14, 6, '#1e293b');  // 上半部空腔
      px(9, 15, 14, 11, body);      // 下半部化學溶液
      px(11, 13, 2, 2, acc); px(18, 12, 3, 3, acc); // 氣泡
      px(11, 18, 3, 3, OL); px(18, 18, 3, 3, OL);
      px(11, 18, 2, 2, eye); px(19, 18, 2, 2, eye);
      break;
    }
    case 'golem': {
      // 磁鐵魔偶／熱電偶／中子星重甲衛（雙極配色紅藍巨臂）
      px(9, 5, 14, 9, OL); px(10, 6, 12, 7, body);
      px(11, 9, 10, 2, '#0f172a');
      px(12, 9, 3, 2, eye); px(17, 9, 3, 2, eye);
      px(7, 13, 18, 12, OL); px(8, 14, 16, 10, body);
      px(13, 16, 6, 6, acc); // 胸口反應核心
      // 左紅極臂、右藍極臂
      px(3, 13, 5, 11, OL); px(4, 14, 3, 9, acc);
      px(24, 13, 5, 11, OL); px(25, 14, 3, 9, acc2);
      px(9, 25, 5, 5, OL); px(18, 25, 5, 5, OL);
      px(10, 26, 3, 3, sh); px(19, 26, 3, 3, sh);
      break;
    }
    case 'jelly': {
      // 電容水母／液態氮冰靈（半圓電容傘蓋 + 4條放電觸鬚）
      px(7, 5, 18, 13, OL);
      px(8, 6, 16, 11, body);
      px(10, 7, 12, 3, hi);
      px(8, 14, 16, 2, acc);
      px(11, 11, 2, 3, eye); px(19, 11, 2, 3, eye);
      px(9, 18, 2, 10, acc); px(13, 18, 2, 11, body);
      px(17, 18, 2, 11, body); px(21, 18, 2, 9, acc);
      break;
    }
    case 'prism': {
      // 三棱鏡浮游體／夸克球（幾何晶體 + 彩虹光束環繞 + 中央魔眼）
      px(14, 3, 4, 4, OL); px(11, 7, 10, 5, OL); px(8, 12, 16, 8, OL); px(6, 20, 20, 6, OL);
      px(15, 4, 2, 3, hi); px(12, 8, 8, 4, body); px(9, 12, 14, 8, body); px(7, 20, 18, 5, sh);
      px(4, 14, 4, 2, acc); px(24, 13, 5, 2, acc2); px(24, 16, 5, 2, '#fde047'); // 色散光束
      px(13, 14, 6, 6, OL); px(14, 15, 4, 4, '#ffffff'); px(15, 16, 2, 2, eye);
      break;
    }
    case 'mushroom': {
      // 試管毒菇（斑點大菌傘 + 斜插玻璃試管）
      px(20, 3, 6, 9, OL); px(21, 4, 4, 7, '#bae6fd'); px(21, 7, 4, 4, acc); // 斜插試管
      px(5, 8, 22, 11, OL); px(6, 9, 20, 9, body);
      px(9, 11, 4, 3, acc); px(18, 10, 4, 4, acc); px(14, 14, 3, 2, hi);
      px(10, 19, 12, 10, OL); px(11, 19, 10, 9, '#fef3c7');
      px(12, 21, 2, 3, OL); px(18, 21, 2, 3, OL);
      px(12, 21, 1, 1, eye); px(18, 21, 1, 1, eye);
      break;
    }
    case 'turtle': {
      // 結晶鹽甲獸／坩堝熔岩龜（厚重晶體／熔岩背甲）
      px(7, 9, 18, 14, OL); px(8, 10, 16, 12, body);
      px(11, 7, 4, 4, acc); px(17, 6, 4, 5, acc); // 背部結晶／火柱
      px(9, 19, 14, 3, acc);
      px(3, 16, 6, 7, OL); px(4, 17, 4, 5, sh);
      px(4, 18, 2, 2, eye);
      px(8, 23, 4, 5, OL); px(20, 23, 4, 5, OL);
      px(9, 24, 2, 3, sh); px(21, 24, 2, 3, sh);
      break;
    }
    case 'flame': {
      // 本生燈火精／反物質暗影（外焰 + 內藍焰核心）
      px(14, 3, 4, 5, body); px(11, 7, 10, 6, body);
      px(7, 11, 18, 14, OL); px(8, 11, 16, 13, body);
      px(11, 14, 10, 9, acc); // 內焰核心
      px(11, 17, 3, 3, OL); px(18, 17, 3, 3, OL);
      px(12, 17, 2, 2, eye); px(18, 17, 2, 2, eye);
      px(11, 25, 10, 4, '#475569'); // 本生燈底座
      break;
    }
    case 'cat': {
      // 薛丁格黑貓（雙耳 + 雙色異瞳 + 閃爍量子尾）
      px(8, 5, 5, 6, OL); px(19, 5, 5, 6, OL);
      px(9, 6, 3, 4, acc); px(20, 6, 3, 4, acc);
      px(8, 9, 16, 11, OL); px(9, 10, 14, 9, body);
      px(11, 13, 3, 3, eye); px(18, 13, 3, 3, acc); // 量子異色瞳！
      px(10, 20, 12, 9, OL); px(11, 20, 10, 8, body);
      px(22, 16, 5, 9, OL); px(23, 17, 3, 7, acc); // 量子尾巴
      break;
    }
    default: {
      // 量子阿米巴（半透明細胞膜 + 發光原子核）
      px(6, 7, 19, 19, OL); px(4, 12, 24, 11, OL);
      px(7, 8, 17, 17, body); px(5, 13, 22, 9, body);
      px(12, 12, 8, 8, acc); px(14, 14, 4, 4, eye);
      px(9, 10, 3, 2, hi); px(20, 19, 3, 3, hi);
      break;
    }
  }
  return upscale32To96(tiny);
}

export function getMobPixelSprite(mobId) {
  if (mobCanvasCache.has(mobId)) return mobCanvasCache.get(mobId);
  const mob = MOBS.find((m) => m.id === mobId) || MOBS[0];
  const sp = buildProceduralMobSprite(mob);
  mobCanvasCache.set(mobId, sp);
  return sp;
}

// ==================== 3. 五大主題迷宮 32×32 像素地磚與立體牆體 ====================
export function getZoneTileCanvas(zoneIdx = 0, variant = 0, isWall = false) {
  const key = `${zoneIdx}:${variant}:${isWall ? 1 : 0}`;
  if (tileCanvasCache.has(key)) return tileCanvasCache.get(key);

  const z = ZONES[zoneIdx] || ZONES[0];
  const cv = document.createElement('canvas');
  cv.width = 32; cv.height = 32;
  const c = cv.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  if (isWall) {
    const [wDark, wMid, wHi] = z.wallCols || ['#0b1926', '#16324a', '#2b5370'];
    px(0, 0, 32, 32, wDark);
    // 上層立體磚塊紋理
    px(1, 1, 14, 9, wMid); px(17, 1, 14, 9, wMid);
    px(0, 12, 8, 9, wMid); px(10, 12, 14, 9, wMid); px(26, 12, 6, 9, wMid);
    px(1, 1, 14, 2, wHi);  px(17, 1, 14, 2, wHi);
    px(10, 12, 14, 2, wHi);
    // 底部牆腳立體陰影面
    px(0, 22, 32, 10, shadeHex(wDark, 0.75));
    px(0, 22, 32, 2, wHi);
    if (variant === 1) {
      // 牆上發光理科管線／符文點綴
      px(14, 14, 4, 4, z.colors[2]);
    }
  } else {
    const [cBase, cSub, cAcc] = z.colors;
    px(0, 0, 32, 32, cBase);
    // 像素石磚縫隙邊框
    px(0, 0, 32, 1, shadeHex(cBase, 0.72));
    px(0, 0, 1, 32, shadeHex(cBase, 0.72));
    px(1, 1, 30, 1, shadeHex(cBase, 1.18));
    px(2, 2, 13, 13, cSub);
    px(17, 17, 13, 13, cSub);

    // 各區專屬像素細節裝飾
    if (zoneIdx === 0) {
      // 力學實驗室：四角鉚釘 + 偶爾散落小銅齒輪
      px(3, 3, 2, 2, shadeHex(cBase, 1.45)); px(27, 3, 2, 2, shadeHex(cBase, 1.45));
      px(3, 27, 2, 2, shadeHex(cBase, 1.45)); px(27, 27, 2, 2, shadeHex(cBase, 1.45));
      if (variant === 2) { px(13, 13, 6, 6, '#b45309'); px(15, 15, 2, 2, cBase); }
    } else if (zoneIdx === 1) {
      // 光電迴廊：印刷電路板導線紋路
      if (variant >= 1) {
        px(6, 15, 20, 2, shadeHex(cSub, 1.35));
        if (variant === 2) { px(15, 6, 2, 20, cAcc); px(14, 14, 4, 4, '#fde047'); }
      }
    } else if (zoneIdx === 2) {
      // 酸鹼水道：裂紋石磚 + 冒泡螢光酸液窪
      px(8, 9, 5, 1, shadeHex(cBase, 0.6)); px(12, 10, 1, 4, shadeHex(cBase, 0.6));
      if (variant === 2) { px(10, 11, 10, 8, '#4d7c0f'); px(12, 12, 6, 5, cAcc); px(14, 13, 2, 2, '#ecfccb'); }
    } else if (zoneIdx === 3) {
      // 冰火反應爐：黑曜石火紋／冰晶裂隙
      if (variant === 1) { px(7, 20, 16, 2, '#38bdf8'); }
      if (variant === 2) { px(9, 10, 12, 3, '#ea580c'); px(11, 11, 8, 1, '#fde047'); }
    } else {
      // 量子聖殿：星塵幾何符文格
      if (variant >= 1) { px(15, 4, 2, 24, shadeHex(cSub, 1.3)); px(4, 15, 24, 2, shadeHex(cSub, 1.3)); }
      if (variant === 2) { px(14, 14, 4, 4, cAcc); }
    }
  }

  tileCanvasCache.set(key, cv);
  return cv;
}

// ==================== 4. 像素寶箱（關／開）與地面戰利品像素圖示 ====================
export function getChestPixelSprite(tier = 'wood', opened = false) {
  const key = `chest:${tier}:${opened ? 1 : 0}`;
  if (propCanvasCache.has(key)) return propCanvasCache.get(key);

  const tiny = document.createElement('canvas');
  tiny.width = 32; tiny.height = 32;
  const c = tiny.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

  const OL = '#090d16';
  const main = tier === 'gold' ? '#d97706' : tier === 'silver' ? '#475569' : '#78350f';
  const hi   = tier === 'gold' ? '#fbbf24' : tier === 'silver' ? '#94a3b8' : '#b45309';
  const trim = tier === 'gold' ? '#fef08a' : tier === 'silver' ? '#38bdf8' : '#cbd5e1';

  if (!opened) {
    px(4, 9, 24, 19, OL);
    px(5, 10, 22, 7, hi);      // 上箱蓋
    px(5, 18, 22, 9, main);    // 下箱身
    px(5, 16, 22, 2, OL);      // 蓋縫
    px(7, 10, 3, 17, trim); px(22, 10, 3, 17, trim); // 金屬包邊
    px(13, 14, 6, 6, OL); px(14, 15, 4, 4, '#fde047'); // 中央鎖扣
  } else {
    // 掀開的箱蓋 + 內部閃耀寶光
    px(4, 4, 24, 9, OL); px(5, 5, 22, 7, shadeHex(main, 0.7));
    px(4, 14, 24, 14, OL);
    px(5, 14, 22, 4, '#fef08a'); // 寶箱內發光殘影
    px(5, 18, 22, 9, main);
    px(7, 18, 3, 9, trim); px(22, 18, 3, 9, trim);
  }
  const res = upscale32To96(tiny);
  propCanvasCache.set(key, res);
  return res;
}

export function getLootPixelSprite(kind = 'gold', rarity = 'white', slot = 'weapon') {
  const key = `loot:${kind}:${rarity}:${slot}`;
  if (propCanvasCache.has(key)) return propCanvasCache.get(key);

  const tiny = document.createElement('canvas');
  tiny.width = 32; tiny.height = 32;
  const c = tiny.getContext('2d');
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const OL = '#090d16';
  const rCol = RARITY_TIERS[rarity]?.color || '#e2e8f0';

  if (kind === 'gold') {
    // 閃耀像素金幣袋＋散落金幣
    px(9, 10, 14, 16, OL);
    px(10, 12, 12, 13, '#d97706');
    px(11, 13, 8, 10, '#fbbf24');
    px(12, 8, 8, 4, '#b45309');
    px(11, 11, 10, 2, '#ef4444'); // 紅繩束口
    px(14, 16, 4, 5, '#fef08a');
    px(21, 22, 6, 4, OL); px(22, 23, 4, 2, '#fde047');
  } else if (kind === 'hp' || kind === 'mp') {
    // 像素實驗燒瓶藥水
    const liq = kind === 'hp' ? '#ef4444' : '#3b82f6';
    const liqHi = kind === 'hp' ? '#fca5a5' : '#93c5fd';
    px(12, 6, 8, 5, OL); px(13, 7, 6, 3, '#d97706');
    px(8, 11, 16, 16, OL); px(9, 12, 14, 14, '#e2e8f0');
    px(10, 16, 12, 9, liq); px(11, 17, 4, 3, liqHi);
  } else {
    // 地面裝備像素圖示（依稀有度發色！）
    if (slot === 'weapon') {
      px(19, 6, 6, 6, OL); px(15, 10, 6, 6, OL); px(11, 14, 6, 6, OL);
      px(20, 7, 4, 4, rCol); px(16, 11, 4, 4, rCol); px(12, 15, 4, 4, rCol);
      px(20, 7, 2, 2, '#ffffff');
      px(8, 17, 7, 3, '#fbbf24'); px(7, 21, 4, 4, '#78350f');
    } else if (slot === 'armor') {
      px(7, 8, 18, 18, OL); px(8, 9, 16, 16, rCol);
      px(10, 10, 12, 4, '#ffffff'); px(14, 10, 4, 14, shadeHex(rCol, 0.7));
    } else {
      // 能量指環
      px(12, 6, 8, 6, OL); px(13, 7, 6, 4, rCol); px(14, 8, 2, 2, '#ffffff');
      px(8, 11, 16, 15, OL); px(9, 12, 14, 13, '#fbbf24'); px(12, 15, 8, 7, OL);
    }
  }

  const res = upscale32To96(tiny);
  propCanvasCache.set(key, res);
  return res;
}

// ==================== 5. 外部圖片清理與英雄造型渲染匯出 ====================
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

export function cleanImageRegion(im, sx, sy, sw, sh, maxDim = 112, insetRatio = 0.03) {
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
    const runFlood = (tolBg, tolEdge) => {
      const copy = new Uint8ClampedArray(data);
      const visited = new Uint8Array(w * h);
      const q = [];
      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        const i = p * 4;
        if (copy[i + 3] < 20 || minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette) <= tolBg) {
          visited[p] = 1;
          copy[i + 3] = 0;
          q.push(p);
        }
      };
      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
      for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
      while (q.length) {
        const cur = q.pop();
        const cx = cur % w, cy = (cur - cx) / w;
        push(cx + 1, cy); push(cx - 1, cy); push(cx, cy + 1); push(cx, cy - 1);
      }
      let opaqueCount = 0;
      for (let p = 0; p < w * h; p++) {
        const i = p * 4;
        if (copy[i + 3] > 35) {
          const d = minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette);
          if (d < tolEdge) copy[i + 3] = Math.round(copy[i + 3] * (d / tolEdge));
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

export function getCleanSprite(kind, index, im) {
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
