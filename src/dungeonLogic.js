// src/dungeonLogic.js — 迷宮與寶箱生成、怪物掉落周圍格子、踏上拾取、4%掉裝與5%特別字頭系統
import {
  VIEWPORT_CONFIG, DROP_RATES, RARITY_TIERS, BASE_EQUIP_MATERIALS, SPECIAL_PREFIXES,
  CHEST_TIERS, BOSSES, SKILLS, ITEMS, EQUIP_ICON, getMobsForFloor, zoneFor
} from './gameData.js';
import {
  spawnProjectileFx, spawnChestOpenFx, spawnDeathBurstFx, spawnPickupFx
} from './visualEngine.js';

let hooks = null;

export function initDungeonLogic(cb) {
  hooks = cb;
}

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ==================== 裝備顏色、屬性摘要與角色面板計算 ====================
export function getRarityMeta(rarity) {
  return RARITY_TIERS[rarity] || RARITY_TIERS.white;
}

export function formatEquipNameHtml(item) {
  if (!item) return '';
  const r = getRarityMeta(item.rarity);
  const star = item.hasSpecialPrefix ? '<span style="color:#fde047;margin-right:2px">✦</span>' : '';
  return `<span class="equip-colored rarity-text-${r.key}" style="color:${r.color};font-weight:700">${star}${item.name}</span>`;
}

export function equipSummary(item, tx = (z) => z) {
  if (!item) return tx('未裝備', 'None');
  const s = item.stats || {};
  const enhMult = 1 + (item.enhanceLv || 0) * 0.08;
  const parts = [];
  if (s.atk) parts.push(`攻+${Math.round(s.atk * enhMult)}`);
  if (s.def) parts.push(`防+${Math.round(s.def * enhMult)}`);
  if (s.hp)  parts.push(`HP+${Math.round(s.hp * enhMult)}`);
  if (s.mp)  parts.push(`MP+${s.mp}`);
  const enhTag = item.enhanceLv ? ` +${item.enhanceLv}` : '';
  return `${item.name}${enhTag} (${parts.join(' / ')})`;
}

// 戰士100%力量基準 ｜ 弓手=同力量戰士60% ｜ 法師魔攻=90%（支援5%稀有字頭額外百分比加成）
export function stats(stateOverride) {
  const stState = stateOverride || hooks?.state;
  if (!stState?.player?.rpg) {
    return { hp: 100, mp: 30, str: 10, int: 10, maxHp: 100, maxMp: 30, phyAtk: 20, magAtk: 20, phyDef: 10, magDef: 10, crit: 0.05, dodge: 0.03 };
  }
  const p = stState.player.rpg;
  const b = p.baseStats;
  const prestigeMult = 1 + (p.prestige || 0) * 0.1;
  const t = p.talents || {};
  const eq = p.equipment || {};
  const wMult = 1 + ((eq.weapon?.enhanceLv || 0) * 0.08);
  const aMult = 1 + ((eq.armor?.enhanceLv || 0) * 0.08);
  const accStats = eq.accessory?.stats || {};

  // 統計 5% 稀有字頭帶來的額外百分比加成
  let prefixAtkPct = 0, prefixDefPct = 0, prefixHpPct = 0, prefixMpFlat = 0;
  [eq.weapon, eq.armor, eq.accessory].forEach((it) => {
    if (it?.prefixBonus) {
      prefixAtkPct += it.prefixBonus.atkPct || 0;
      prefixDefPct += it.prefixBonus.defPct || 0;
      prefixHpPct  += it.prefixBonus.hpPct || 0;
      prefixMpFlat += it.prefixBonus.mp || 0;
    }
  });

  const wAtk = Math.round((eq.weapon?.stats?.atk || 0) * wMult) + (accStats.atk || 0);
  const aDef = Math.round((eq.armor?.stats?.def || 0) * aMult) + (accStats.def || 0);
  const aHp  = Math.round((eq.armor?.stats?.hp || 0) * aMult) + (accStats.hp || 0);
  const aMp  = (accStats.mp || 0) + prefixMpFlat;

  const jobHpMult = 1 + (t.A3 && p.job === 'WARRIOR' ? t.A3 * 0.12 : 0) + (t.A2 && p.job === 'MAGE' ? t.A2 * 0.12 : 0) + prefixHpPct;
  const maxHp = Math.round((b.hp + (p.level - 1) * 6 + aHp) * prestigeMult * jobHpMult);
  const maxMp = Math.round((b.mp + (p.level - 1) * 2.5 + aMp) * prestigeMult);

  const rawStrFormula = b.str * 2.2 + 8 + wAtk;
  const rawIntFormula = b.int * 2.2 + 8 + wAtk;

  const jobPhyRatio = p.job === 'RANGER' ? 0.60 : 1.00;
  const phyTalentMult = 1 + ((p.job !== 'MAGE' && t.B1) ? t.B1 * 0.12 : 0) + prefixAtkPct;
  const phyAtk = Math.max(1, Math.round(rawStrFormula * jobPhyRatio * prestigeMult * phyTalentMult));

  const magTalentMult = 1 + ((p.job === 'MAGE' && t.B1) ? t.B1 * 0.15 : 0) + prefixAtkPct;
  const magAtk = Math.max(1, Math.round(rawIntFormula * 0.90 * prestigeMult * magTalentMult));

  const defMult = 1 + (p.job === 'RANGER' && t.A2 ? t.A2 * 0.10 : 0) + prefixDefPct;
  const phyDef = Math.round((b.vit * 1.8 + aDef) * prestigeMult * defMult);
  const magDef = Math.round((b.spr * 1.8 + aDef) * prestigeMult * defMult);

  const crit = Math.min(0.55, 0.05 + b.luk * 0.004 + ((t.B3 && p.job === 'WARRIOR') || (t.B3 && p.job === 'RANGER') || (t.B2 && p.job === 'MAGE') ? 0.06 : 0));
  const dodge = Math.min(0.45, b.agi * 0.0035 + (p.job === 'RANGER' && t.A3 ? t.A3 * 0.05 : 0));

  return { ...b, maxHp, maxMp, phyAtk, magAtk, phyDef, magDef, crit, dodge };
}

export function getMageBasicMpCost(stateOverride) {
  const stState = stateOverride || hooks?.state;
  const intVal = stState?.player?.rpg?.baseStats?.int || 10;
  return Math.max(1, Math.round(intVal * 0.05));
}

export function nextExp(level) {
  return Math.floor(40 * Math.pow(level, 1.55) + 30 * level);
}

// ==================== 裝備生成（五階顏色 ＋ 嚴格 ≤5% 特別字頭） ====================
export function generateEquipment(floor, source = 'mob') {
  const luk = hooks?.state?.player?.rpg?.baseStats?.luk || 10;
  const lukBonus = Math.min(0.08, luk * 0.0015);
  const r = Math.random();

  // 依據來源決定五階稀有度機率（小怪多為白/綠，黃金箱與首領高機率出藍/紫/金）
  let rarity = 'white';
  if (source === 'boss' || source === 'gold_chest') {
    const legCut = 0.12 + Math.min(0.12, floor * 0.002) + lukBonus * 0.5;
    const epiCut = legCut + 0.35;
    rarity = r < legCut ? 'gold' : r < epiCut ? 'purple' : 'blue';
  } else if (source === 'silver_chest') {
    rarity = r < 0.04 + lukBonus * 0.4 ? 'gold' : r < 0.22 ? 'purple' : r < 0.62 ? 'blue' : 'green';
  } else if (source === 'shop') {
    rarity = r < 0.06 ? 'purple' : r < 0.30 ? 'blue' : r < 0.68 ? 'green' : 'white';
  } else {
    // 一般小怪與木箱：低層絕大多數為普通(白)與精良(綠)，極少數藍/紫/金
    const floorFactor = Math.min(0.10, floor * 0.0012);
    if (r < 0.008 + floorFactor * 0.25) rarity = 'gold';
    else if (r < 0.035 + floorFactor * 0.6) rarity = 'purple';
    else if (r < 0.14 + floorFactor + lukBonus) rarity = 'blue';
    else if (r < 0.44 + lukBonus) rarity = 'green';
    else rarity = 'white';
  }

  const rMeta = getRarityMeta(rarity);
  const rarityMult = rMeta.mult;

  // 選擇乾淨材質名（隨樓層推進）
  let mat = BASE_EQUIP_MATERIALS[0];
  for (const m of BASE_EQUIP_MATERIALS) {
    if (floor >= m.minF) mat = m;
  }

  // 嚴格鎖定 5% 機率 (DROP_RATES.specialPrefixRate = 0.05) 才會有特別字頭！
  const hasSpecialPrefix = Math.random() < DROP_RATES.specialPrefixRate;
  const chosenPrefix = hasSpecialPrefix ? pick(SPECIAL_PREFIXES) : null;
  const pfxZh = chosenPrefix ? chosenPrefix.zh : '';
  const pfxBonus = chosenPrefix ? { ...chosenPrefix.statBonus } : null;

  // 若抽中 5% 特別字頭，基礎數值再額外微幅上調 8%
  const totalMult = rarityMult * (hasSpecialPrefix ? 1.08 : 1.0);

  const slotRoll = Math.random();
  if (slotRoll < 0.42) {
    const atk = Math.max(2, Math.round((7 + floor * 3.3) * totalMult));
    return {
      id: `eq_${Date.now()}_${rand(9999)}`,
      slot: 'weapon',
      rarity,
      hasSpecialPrefix,
      prefixId: chosenPrefix?.id || null,
      prefixBonus: pfxBonus,
      shortName: '兵裝',
      name: `${rMeta.tagZh}${pfxZh}${mat.zh}研究兵裝 Lv.${floor}`,
      itemLv: floor,
      enhanceLv: 0,
      stats: { atk }
    };
  }
  if (slotRoll < 0.78) {
    const def = Math.max(1, Math.round((4 + floor * 1.7) * totalMult));
    const hp  = Math.max(10, Math.round((22 + floor * 11) * totalMult));
    return {
      id: `eq_${Date.now()}_${rand(9999)}`,
      slot: 'armor',
      rarity,
      hasSpecialPrefix,
      prefixId: chosenPrefix?.id || null,
      prefixBonus: pfxBonus,
      shortName: '戰甲',
      name: `${rMeta.tagZh}${pfxZh}${mat.zh}防護戰甲 Lv.${floor}`,
      itemLv: floor,
      enhanceLv: 0,
      stats: { def, hp }
    };
  }
  const atk = Math.max(1, Math.round((4 + floor * 1.4) * totalMult));
  const mp  = Math.max(4, Math.round((7 + floor * 2) * totalMult));
  return {
    id: `eq_${Date.now()}_${rand(9999)}`,
    slot: 'accessory',
    rarity,
    hasSpecialPrefix,
    prefixId: chosenPrefix?.id || null,
    prefixBonus: pfxBonus,
    shortName: '指環',
    name: `${rMeta.tagZh}${pfxZh}${mat.zh}能量指環 Lv.${floor}`,
    itemLv: floor,
    enhanceLv: 0,
    stats: { atk, mp }
  };
}

// ==================== 浮動數字與舞台閃光（自動對齊 11×11 / 15×15 視角） ====================
export function floatText(x, y, text, kind = 'damage', customColor = null) {
  const d = hooks?.state?.dungeon;
  const c = document.getElementById('dungeonCanvas');
  if (!d || !c) return;
  const view = d.zoomOut ? VIEWPORT_CONFIG.wideView : VIEWPORT_CONFIG.normalView;
  const half = (view - 1) / 2;
  const rect = c.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `float-number ${kind}`;
  el.textContent = text;
  if (customColor) {
    el.style.color = customColor;
    el.style.textShadow = '0 2px 6px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.8)';
  }
  const vx = x - (d.player.x - half);
  const vy = y - (d.player.y - half);
  el.style.left = `${rect.left + (vx + 0.5) * (rect.width / view)}px`;
  el.style.top  = `${rect.top + (vy + 0.28) * (rect.height / view)}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 980);
}

export function flashStage(kind = 'hit') {
  const el = document.querySelector('.dungeon-stage');
  if (!el) return;
  el.classList.remove('flash-hit', 'flash-crit', 'flash-loot');
  void el.offsetWidth;
  el.classList.add(`flash-${kind}`);
}

export function revealAround(x, y) {
  const d = hooks?.state?.dungeon;
  if (!d) return;
  const r = VIEWPORT_CONFIG.sightRadius || 7;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const gx = x + dx, gy = y + dy;
      if (gx >= 0 && gy >= 0 && gx < d.size && gy < d.size) {
        d.discovered.add(`${gx},${gy}`);
      }
    }
  }
}

export function hasLineOfSight(grid, x0, y0, x1, y1) {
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

// ==================== 迷宮生成（含房間像素寶箱與 25 款理科小怪） ====================
export function createDungeon(floor) {
  const { state } = hooks;
  const isBoss = floor % 5 === 0;
  const size = isBoss ? 15 : 27;
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const rooms = [];

  if (isBoss) {
    for (let y = 2; y < size - 2; y++) {
      for (let x = 2; x < size - 2; x++) grid[y][x] = 1;
    }
    rooms.push({ cx: Math.floor(size / 2), cy: size - 4, x: 2, y: 2, w: size - 4, h: size - 4 });
  } else {
    const targetRooms = 8;
    for (let attempt = 0; attempt < 45 && rooms.length < targetRooms; attempt++) {
      const w = 4 + rand(4), h = 4 + rand(4);
      const rx = 2 + rand(size - w - 4), ry = 2 + rand(size - h - 4);
      const overlap = rooms.some((r) => rx - 1 < r.x + r.w && rx + w + 1 > r.x && ry - 1 < r.y + r.h && ry + h + 1 > r.y);
      if (overlap) continue;
      for (let yy = ry; yy < ry + h; yy++) {
        for (let xx = rx; xx < rx + w; xx++) grid[yy][xx] = 1;
      }
      const cx = Math.floor(rx + w / 2), cy = Math.floor(ry + h / 2);
      if (rooms.length > 0) {
        const prev = rooms[rooms.length - 1];
        let x = prev.cx, y = prev.cy;
        while (x !== cx) { grid[y][x] = 1; x += Math.sign(cx - x); }
        while (y !== cy) { grid[y][x] = 1; y += Math.sign(cy - y); }
      }
      rooms.push({ x: rx, y: ry, w, h, cx, cy });
    }
  }

  const startRoom = rooms[0];
  const endRoom = rooms[rooms.length - 1] || startRoom;
  const playerPos = { x: startRoom.cx, y: startRoom.cy };

  const enemies = [];
  const chests = [];
  const groundDrops = [];

  if (isBoss) {
    const bossCfg = BOSSES[Math.min(BOSSES.length - 1, Math.floor(floor / 5) - 1)];
    enemies.push({
      id: `boss_${floor}`,
      isBoss: true,
      level: bossCfg.level || floor + 2,
      x: Math.floor(size / 2),
      y: 5,
      name: bossCfg.nameZh,
      nameZh: bossCfg.nameZh,
      nameEn: bossCfg.nameEn,
      gimmick: bossCfg.gimmick,
      hp: bossCfg.hp,
      maxHp: bossCfg.hp,
      power: bossCfg.power,
      icon: '👹'
    });
  } else {
    const mobPool = getMobsForFloor(floor);
    const mobCount = 6 + Math.min(5, Math.floor(floor / 12));

    for (let i = 0; i < mobCount; i++) {
      const rm = rooms[1 + (i % Math.max(1, rooms.length - 1))] || endRoom;
      let mx = rm.x + rand(rm.w), my = rm.y + rand(rm.h);
      if ((mx === playerPos.x && my === playerPos.y) || enemies.some((e) => e.x === mx && e.y === my)) {
        mx = rm.cx; my = rm.cy;
        if (mx === playerPos.x && my === playerPos.y) continue;
      }
      const tpl = pick(mobPool);
      const isElite = floor >= 3 && Math.random() < 0.12;
      const lv = Math.max(1, floor + rand(3) - 1 + (isElite ? 2 : 0));
      const baseHp = Math.round((26 + floor * 11) * (tpl.hpMult || 1) * (isElite ? 1.45 : 1));
      const basePow = Math.round((10 + floor * 2.5) * (tpl.atkMult || 1) * (isElite ? 1.2 : 1));

      enemies.push({
        id: `mob_${floor}_${i}_${rand(999)}`,
        mobId: tpl.id,
        isElite,
        flying: !!tpl.flying,
        level: lv,
        x: mx,
        y: my,
        name: tpl.zh,
        nameZh: tpl.zh,
        nameEn: tpl.en,
        accent: tpl.accent,
        hp: baseHp,
        maxHp: baseHp,
        power: basePow,
        icon: '👾'
      });
    }

    // 生成每層 1~2 個像素寶箱（木箱／白銀箱／黃金箱）
    const chestCount = DROP_RATES.chestsPerFloorMin + rand(DROP_RATES.chestsPerFloorMax - DROP_RATES.chestsPerFloorMin + 1);
    const candidateRooms = rooms.slice(1, -1).length ? rooms.slice(1, -1) : rooms.slice(1);
    for (let cIdx = 0; cIdx < chestCount && candidateRooms.length > 0; cIdx++) {
      const crm = candidateRooms[(cIdx * 2 + rand(candidateRooms.length)) % candidateRooms.length];
      const cx = crm.x + rand(crm.w);
      const cy = crm.y + rand(crm.h);
      if (grid[cy]?.[cx] !== 1) continue;
      if ((cx === playerPos.x && cy === playerPos.y) || (cx === endRoom.cx && cy === endRoom.cy)) continue;
      if (chests.some((ch) => ch.x === cx && ch.y === cy)) continue;

      const roll = Math.random();
      const goldChance = 0.08 + Math.min(0.14, floor * 0.002);
      const silverChance = goldChance + 0.30;
      const tier = roll < goldChance ? 'gold' : roll < silverChance ? 'silver' : 'wood';

      chests.push({
        id: `chest_${floor}_${cIdx}`,
        x: cx,
        y: cy,
        tier,
        opened: false,
        openedAt: 0
      });
    }
  }

  // 回城傳送陣位置（普通層放在中間房間，首領層擊敗首領後開啟）
  const midRoom = rooms[Math.floor(rooms.length / 2)] || startRoom;
  let portalX = isBoss ? Math.floor(size / 2) - 2 : midRoom.cx;
  let portalY = isBoss ? 5 : midRoom.cy;
  if (!isBoss && portalX === endRoom.cx && portalY === endRoom.cy) {
    portalX = Math.max(1, portalX - 1);
  }

  state.dungeon = {
    floor,
    size,
    grid,
    rooms,
    player: playerPos,
    enemies,
    chests,
    groundDrops,
    tiles: {
      stairs: { x: isBoss ? Math.floor(size / 2) : endRoom.cx, y: isBoss ? 3 : endRoom.cy, active: !isBoss },
      portal: { x: portalX, y: portalY, active: !isBoss && floor % 3 === 0 }
    },
    discovered: new Set(),
    cooldowns: {},
    bossDefeated: false,
    zoomOut: false,
    runGold: state.dungeon?.runGold || 0,
    runExp: state.dungeon?.runExp || 0,
    runKills: state.dungeon?.runKills || 0
  };

  revealAround(playerPos.x, playerPos.y);
}

// ==================== 戰利品散落周圍格子（拋物線彈跳動畫） ====================
function findNearbyDropTiles(originX, originY, count) {
  const d = hooks.state.dungeon;
  // 由近到遠搜尋 3×3 與 5×5 內可行走且不重疊樓梯／未開寶箱的格子
  const offsets = [
    [0, 0], [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2], [-2, -1], [2, -1], [-2, 1], [2, 1]
  ];
  // 將鄰近格輕微洗牌，讓噴寶方向自然散開
  const ring1 = offsets.slice(1, 9).sort(() => Math.random() - 0.5);
  const ring2 = offsets.slice(9).sort(() => Math.random() - 0.5);
  const ordered = count === 1 ? [offsets[0], ...ring1] : [...ring1, offsets[0], ...ring2];

  const chosen = [];
  for (const [ox, oy] of ordered) {
    if (chosen.length >= count) break;
    const gx = originX + ox, gy = originY + oy;
    if (gx < 1 || gy < 1 || gx >= d.size - 1 || gy >= d.size - 1) continue;
    if (d.grid[gy]?.[gx] !== 1) continue;
    // 避免直接疊在玩家當前站立格（若有多格可選，優先掉在旁邊讓玩家踏上去撿！）
    if (gx === d.player.x && gy === d.player.y && (ox !== 0 || oy !== 0 || ring1.length > 0)) {
      if (ordered.length > count + 1) continue;
    }
    if (d.chests.some((c) => !c.opened && c.x === gx && c.y === gy)) continue;
    if (d.tiles.stairs.active && d.tiles.stairs.x === gx && d.tiles.stairs.y === gy) continue;
    if (d.groundDrops.some((gd) => gd.x === gx && gd.y === gy) || chosen.some((c) => c.x === gx && c.y === gy)) continue;
    chosen.push({ x: gx, y: gy });
  }

  while (chosen.length < count) {
    chosen.push({ x: originX, y: originY });
  }
  return chosen;
}

export function spawnDropsAround(originX, originY, rawDrops) {
  const d = hooks?.state?.dungeon;
  if (!d || !rawDrops?.length) return;
  const spots = findNearbyDropTiles(originX, originY, rawDrops.length);
  const now = performance.now();

  rawDrops.forEach((dr, idx) => {
    const pos = spots[idx] || { x: originX, y: originY };
    d.groundDrops.push({
      id: `drop_${Date.now()}_${idx}_${rand(9999)}`,
      x: pos.x,
      y: pos.y,
      sx: originX,
      sy: originY,
      spawnAt: now + idx * 55,
      bounceDur: 420,
      ...dr
    });
  });
}

// ==================== 開啟像素寶箱（華麗沖天光柱 ＋ 四散噴寶） ====================
export function openChest(chest) {
  const { state, tx, log, showToast, renderDungeon } = hooks;
  const d = state.dungeon;
  if (!d || !chest || chest.opened) return;

  chest.opened = true;
  chest.openedAt = performance.now();

  const cfg = CHEST_TIERS[chest.tier] || CHEST_TIERS.wood;
  spawnChestOpenFx(chest.x, chest.y, chest.tier);
  flashStage('loot');

  const count = cfg.dropCount[0] + rand(cfg.dropCount[1] - cfg.dropCount[0] + 1);
  const drops = [];

  for (let i = 0; i < count; i++) {
    if (i === 0) {
      // 第一件必定是大袋金幣
      const mult = chest.tier === 'gold' ? 3.5 : chest.tier === 'silver' ? 2.2 : 1.4;
      const amt = Math.round((16 + d.floor * 6 + rand(12)) * mult);
      drops.push({ kind: 'gold', amount: amt });
    } else if (i === 1 && Math.random() < cfg.equipChance) {
      // 寶箱專屬高品質裝備判定
      const src = chest.tier === 'gold' ? 'gold_chest' : chest.tier === 'silver' ? 'silver_chest' : 'mob';
      const eq = generateEquipment(d.floor, src);
      drops.push({ kind: 'equip', item: eq, rarity: eq.rarity, slot: eq.slot });
    } else if (Math.random() < 0.55) {
      const pType = Math.random() < 0.6 ? 'hp' : 'mp';
      drops.push({ kind: 'potion', potionType: pType });
    } else {
      const amt = Math.round(12 + d.floor * 4 + rand(10));
      drops.push({ kind: 'gold', amount: amt });
    }
  }

  spawnDropsAround(chest.x, chest.y, drops);
  floatText(chest.x, chest.y, `✨ ${tx(cfg.zh, cfg.en)}！`, 'heal', cfg.particleCol);
  log(tx(`🎁 打開了【${cfg.zh}】，戰利品散落在四周地板！踏上去即可拾取！`, `🎁 Opened ${cfg.en}! Step on loot to pick up!`), 'gold');
  showToast(tx(`✨ 開啟${cfg.zh}！踏上地面發光物拾取`, `✨ Opened ${cfg.en}!`), 'loot');
  renderDungeon();
}

// ==================== 踏上地面戰利品自動拾取 ====================
export function pickupGroundDropsAt(x, y) {
  const { state, tx, log, showToast, renderBelt } = hooks;
  const d = state.dungeon;
  if (!d || !d.groundDrops?.length) return;

  const p = state.player.rpg;
  const here = d.groundDrops.filter((g) => g.x === x && g.y === y);
  if (!here.length) return;

  const remaining = [];
  for (const g of d.groundDrops) {
    if (g.x !== x || g.y !== y) {
      remaining.push(g);
      continue;
    }

    if (g.kind === 'gold') {
      d.runGold += g.amount;
      spawnPickupFx(x, y, '#fbbf24');
      floatText(x, y, `+${g.amount} G`, 'heal', '#fde047');
      log(tx(`🪙 拾獲地面金幣 +${g.amount} G！`, `🪙 Picked up +${g.amount} Gold!`), 'gold');
    } else if (g.kind === 'potion') {
      const pType = g.potionType || 'hp';
      const meta = ITEMS[pType] || ITEMS.hp;
      const existing = p.belt.find((b) => b.kind === 'item' && b.type === pType);
      if (existing) {
        existing.qty = (existing.qty || 1) + 1;
        spawnPickupFx(x, y, meta.color);
        floatText(x, y, `+1 ${tx(meta.nameZh, meta.nameEn)}`, 'heal', meta.color);
        log(tx(`🧪 拾獲【${meta.nameZh}】放入腰帶（共 ${existing.qty} 瓶）！`, `Picked up ${meta.nameEn}!`), 'good');
        renderBelt();
      } else if (p.belt.length < 8) {
        p.belt.push({ kind: 'item', type: pType, qty: 1 });
        spawnPickupFx(x, y, meta.color);
        floatText(x, y, `+1 ${tx(meta.nameZh, meta.nameEn)}`, 'heal', meta.color);
        log(tx(`🧪 拾獲【${meta.nameZh}】放入腰帶！`, `Picked up ${meta.nameEn}!`), 'good');
        renderBelt();
      } else {
        // 腰帶已滿，保留在地上不消失
        remaining.push(g);
        showToast(tx('🎒 腰帶 8 格已滿！請先使用藥水或整理腰帶再拾取。', 'Belt full (8/8)! Free a slot to pick up.'), 'bad');
      }
    } else if (g.kind === 'equip' && g.item) {
      const eq = g.item;
      const rMeta = getRarityMeta(eq.rarity);
      if (p.belt.length < 8) {
        p.belt.push({ ...eq, kind: 'equip', lootedInRun: true });
        spawnPickupFx(x, y, rMeta.color);
        if (rMeta.rank >= 3 || eq.hasSpecialPrefix) flashStage('loot');
        floatText(x, y, `${EQUIP_ICON[eq.slot] || '🎁'} ${eq.name}`, 'heal', rMeta.color);
        log(`🎒 拾獲入腰帶：${formatEquipNameHtml(eq)}！`, 'gold');
        showToast(tx(`🎁 拾獲：${eq.name}`, `Looted: ${eq.name}`), 'loot');
        renderBelt();
      } else {
        // 腰帶滿 8 格時保留在地上，讓玩家自行決定是否丟棄舊物再撿
        remaining.push(g);
        showToast(tx(`🎒 腰帶已滿 8 格！【${eq.name}】仍留在地上，可點擊腰帶整理後再踏上拾取。`, 'Belt full! Item stays on floor.'), 'bad');
      }
    }
  }

  d.groundDrops = remaining;
}

// ==================== 升級、冷卻、傷害與戰鬥結算 ====================
export function levelUp() {
  const { state, tx, log } = hooks;
  const p = state.player.rpg;
  while (p.level < 100 && p.exp >= nextExp(p.level)) {
    p.exp -= nextExp(p.level);
    p.level++;
    p.unspentStatPoints += 2;
    if (p.level >= 20 && p.level % 5 === 0) p.unspentTalentPoints++;
    const st = stats();
    p.hp = st.maxHp;
    p.mp = st.maxMp;
    spawnPickupFx(state.dungeon?.player?.x || 0, state.dungeon?.player?.y || 0, '#fde047');
    log(tx(`🎉 升級！達到 LV ${p.level}（獲得 2 點自由配點）！`, `🎉 Level Up! LV ${p.level}!`), 'gold');
  }
}

export function updateCooldowns() {
  const d = hooks?.state?.dungeon;
  if (!d?.cooldowns) return;
  Object.keys(d.cooldowns).forEach((k) => {
    d.cooldowns[k] = Math.max(0, d.cooldowns[k] - 1);
  });
  // 法師天賦 A3 每回回魔
  const p = hooks.state.player?.rpg;
  if (p?.job === 'MAGE' && p.talents?.A3) {
    const st = stats();
    p.mp = Math.min(st.maxMp, (p.mp ?? st.maxMp) + p.talents.A3 * 2);
  }
}

export function dealDamage(enemy, dmg, label) {
  const { state, tx, log, showToast } = hooks;
  const d = state.dungeon;
  const p = state.player.rpg;

  enemy.hp -= dmg;
  const isCrit = label.includes('爆擊');
  floatText(enemy.x, enemy.y, `${isCrit ? 'CRIT ' : ''}-${dmg}`, isCrit ? 'crit' : 'damage');
  flashStage(isCrit ? 'crit' : 'hit');
  log(tx(`${label} 對 Lv.${enemy.level || d.floor} ${enemy.name || enemy.nameZh} 造成 ${dmg} 傷害！`, `${label} dealt ${dmg} to Lv.${enemy.level || d.floor} ${enemy.nameEn || enemy.name}!`), 'good');

  if (enemy.hp <= 0) {
    const isBoss = !!enemy.isBoss || d.floor % 5 === 0;
    d.enemies = d.enemies.filter((e) => e !== enemy);
    d.runKills++;

    // 戰士天賦 B2 擊殺回血
    if (p.job === 'WARRIOR' && p.talents?.B2) {
      const st = stats();
      const heal = Math.max(2, Math.round(st.maxHp * 0.08 * p.talents.B2));
      p.hp = Math.min(st.maxHp, (p.hp ?? st.maxHp) + heal);
    }

    const eliteMult = enemy.isElite ? 1.8 : 1.0;
    const expGain = Math.round((isBoss ? (12 + 4 * Math.pow(d.floor, 1.25)) * 8 : (12 + 4 * Math.pow(d.floor, 1.25))) * eliteMult);
    d.runExp += expGain;
    p.exp += expGain;
    levelUp();

    // 像素擊殺爆散特效
    spawnDeathBurstFx(enemy.x, enemy.y, enemy.accent || (isBoss ? '#ff4f79' : '#50e0e1'), isBoss);

    // 計算怪物死亡後掉落在周圍格子的戰利品（必須踏上去才拾取！）
    const drops = [];
    const luk = p.baseStats?.luk || 10;
    const lukEquipBonus = Math.min(0.03, luk * 0.0008);

    if (isBoss) {
      p.statsRecord.bossKills = (p.statsRecord.bossKills || 0) + 1;
      d.bossDefeated = true;
      d.tiles.stairs.active = true;
      d.tiles.portal.active = true;
      p.highestClearedFloor = Math.max(p.highestClearedFloor || 0, d.floor);
      p.maxUnlockedFloor = Math.min(100, Math.max(p.maxUnlockedFloor || 1, d.floor + 1));

      // 首領華麗噴出 2 袋大金幣 + 藥水 + 1~2 件高品質裝備
      const bossGold = Math.floor((25 + d.floor * 9) * 3);
      drops.push({ kind: 'gold', amount: bossGold });
      drops.push({ kind: 'gold', amount: Math.floor(bossGold * 0.65) });
      drops.push({ kind: 'potion', potionType: 'hp' });
      const eq1 = generateEquipment(d.floor, 'boss');
      drops.push({ kind: 'equip', item: eq1, rarity: eq1.rarity, slot: eq1.slot });
      if (Math.random() < 0.45) {
        const eq2 = generateEquipment(d.floor, 'boss');
        drops.push({ kind: 'equip', item: eq2, rarity: eq2.rarity, slot: eq2.slot });
      }
      log(tx(`🏆 擊敗守關首領【${enemy.nameZh}】！傳送陣與下層樓梯已開啟，快去拾取滿地寶物！`, `🏆 Defeated Boss ${enemy.nameEn}!`), 'gold');
      showToast(tx(`🏆 首領擊破！戰利品已散落四周！`, `🏆 Boss Defeated!`), 'loot');
    } else {
      // 普通小怪／精英怪：高機率掉金幣袋，10% 掉藥水，僅 4% (精英 14%) 掉裝備！
      if (Math.random() < DROP_RATES.mobGoldChance || enemy.isElite) {
        const goldAmt = Math.round((6 + d.floor * 3 + rand(6)) * (enemy.isElite ? 2.2 : 1));
        drops.push({ kind: 'gold', amount: goldAmt });
      }
      if (Math.random() < DROP_RATES.mobPotionChance * (enemy.isElite ? 2 : 1)) {
        drops.push({ kind: 'potion', potionType: Math.random() < 0.65 ? 'hp' : 'mp' });
      }
      const eqRate = (DROP_RATES.mobEquipChance + lukEquipBonus) * (enemy.isElite ? 3.2 : 1);
      if (Math.random() < eqRate) {
        const eq = generateEquipment(d.floor, enemy.isElite ? 'silver_chest' : 'mob');
        drops.push({ kind: 'equip', item: eq, rarity: eq.rarity, slot: eq.slot });
      }
    }

    if (drops.length > 0) {
      spawnDropsAround(enemy.x, enemy.y, drops);
    }
  }
}

// ==================== 普攻、技能與敵人回合移動 ====================
export function attackEnemy(enemy, isBoss, mageStyle = 'magic') {
  const { state, askQuiz, renderAll, renderDungeon } = hooks;
  const st = stats();
  const p = state.player.rpg;
  const d = state.dungeon;
  const job = p.job || 'WARRIOR';
  const gridDist = Math.max(1, Math.max(Math.abs(enemy.x - d.player.x), Math.abs(enemy.y - d.player.y)));
  const isCrit = Math.random() < st.crit;

  let baseAtk = st.phyAtk;
  let distMult = 1.0;
  let atkName = '普攻';
  let projStyle = null;
  let mpToSpend = 0;

  if (job === 'WARRIOR') {
    baseAtk = st.phyAtk;
    atkName = '重劍斬擊(100%STR)';
  } else if (job === 'RANGER') {
    baseAtk = st.phyAtk;
    const talentDistBonus = (p.talents?.B2 || 0) * 0.08 * Math.max(0, gridDist - 1);
    distMult = 1.0 + talentDistBonus;
    atkName = `光電射擊(${gridDist}格｜60%STR)`;
    projStyle = 'arrow';
  } else if (job === 'MAGE') {
    if (mageStyle === 'melee') {
      baseAtk = st.phyAtk;
      atkName = '法杖近攻(STR｜0MP)';
    } else {
      baseAtk = st.magAtk;
      mpToSpend = getMageBasicMpCost();
      atkName = `奧術魔彈(${gridDist}格｜90%INT｜-${mpToSpend}MP)`;
      projStyle = 'magic';
    }
  }

  const execHit = (quizMult, suffix = '') => {
    if (mpToSpend > 0) p.mp = Math.max(0, (p.mp ?? st.maxMp) - mpToSpend);
    if (projStyle) spawnProjectileFx(d.player.x, d.player.y, enemy.x, enemy.y, projStyle);
    const dmg = Math.max(1, Math.floor(baseAtk * distMult * quizMult * (0.95 + Math.random() * 0.1)));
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

export function triggerActiveNormalAttack(preferredEnemy = null, forcedMageStyle = null) {
  const { state, tx, showToast } = hooks;
  if (!state.dungeon || !document.getElementById('modalLayer')?.classList.contains('hidden')) return;
  const d = state.dungeon;
  const p = state.player.rpg;
  const job = p.job || 'WARRIOR';

  let mageStyle = forcedMageStyle || state.mageAtkMode || 'magic';
  const range = job === 'RANGER' ? 3 : (job === 'MAGE' ? (mageStyle === 'melee' ? 1 : 2) : 1);

  let target = preferredEnemy;
  if (target) {
    const dist = Math.max(Math.abs(target.x - d.player.x), Math.abs(target.y - d.player.y));
    if (dist > range) {
      showToast(tx(`目標距離 ${dist} 格，超出目前射程（${range} 格）！`, `Target out of range (${range} tiles)!`), 'bad');
      return;
    }
    if (dist > 1 && !hasLineOfSight(d.grid, d.player.x, d.player.y, target.x, target.y)) {
      showToast(tx('視線被迷宮牆壁阻擋，無法遠程射擊！', 'Line of sight blocked by wall!'), 'bad');
      return;
    }
  } else {
    const inRange = d.enemies
      .map((e) => ({ e, dist: Math.max(Math.abs(e.x - d.player.x), Math.abs(e.y - d.player.y)) }))
      .filter((x) => x.dist <= range && (x.dist <= 1 || hasLineOfSight(d.grid, d.player.x, d.player.y, x.e.x, x.e.y)))
      .sort((a, b) => a.dist - b.dist || a.e.hp - b.e.hp);
    if (!inRange.length) {
      showToast(tx(`射程（${range} 格）內沒有可攻擊的怪物！`, `No enemy within ${range}-tile range!`), 'bad');
      return;
    }
    target = inRange[0].e;
  }

  if (job === 'MAGE' && mageStyle === 'magic') {
    const mpCost = getMageBasicMpCost();
    if ((p.mp ?? 0) < mpCost) {
      const dist = Math.max(Math.abs(target.x - d.player.x), Math.abs(target.y - d.player.y));
      if (dist <= 1) {
        showToast(tx(`MP 不足(${mpCost} MP)，自動改用法杖近攻(0 MP)！`, 'Low MP! Switched to melee staff!'), 'bad');
        mageStyle = 'melee';
      } else {
        showToast(tx(`MP 不足（魔彈普攻需 ${mpCost} MP）！可拉近至 1 格按 G 用近攻或飲藍水。`, `Need ${mpCost} MP for Magic Bolt!`), 'bad');
        return;
      }
    }
  }

  attackEnemy(target, !!target.isBoss || d.floor % 5 === 0, mageStyle);
}

export function useSkill(skillId) {
  const { state, tx, log, showToast, askQuiz, renderAll, renderDungeon } = hooks;
  if (!state.dungeon || !document.getElementById('modalLayer')?.classList.contains('hidden')) return;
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
        const shMult = 1 + (p.job === 'WARRIOR' && p.talents?.A1 ? p.talents.A1 * 0.20 : 0);
        p.shield = Math.floor(st.maxHp * (fullPower ? 0.32 : 0.14) * shMult);
        log(tx(`${skill[1]} 展開了 ${p.shield} 點護盾！`, `Shield +${p.shield}!`), 'good');
      }
    } else {
      const range = job === 'WARRIOR' ? (skillId === 'w_7' ? 3 : 2) : (job === 'MAGE' ? 3 : 4);
      const targets = state.dungeon.enemies.filter((e) => Math.abs(e.x - state.dungeon.player.x) <= range && Math.abs(e.y - state.dungeon.player.y) <= range);
      if (!targets.length && state.dungeon.enemies.length) {
        showToast(tx('技能射程內沒有敵人！', 'No enemy in range!'), 'bad');
        p.mp += skill[4];
        state.dungeon.cooldowns[skillId] = 0;
        renderAll();
        return;
      }
      const lvBonus = p.level >= 75 ? 1.3 : p.level >= 45 ? 1.15 : 1.0;
      const rSkillMult = 1 + (job === 'RANGER' && p.talents?.A1 ? p.talents.A1 * 0.12 : 0);
      const mult = (skill[5] / 100) * lvBonus * rSkillMult * (fullPower ? 1.0 : 0.48);
      const base = job === 'MAGE' ? st.magAtk : st.phyAtk;
      const maxTargets = ['w_3', 'w_7', 'r_3', 'r_4', 'r_6', 'm_1', 'm_3', 'm_4', 'm_7'].includes(skillId) ? 5 : 1;

      targets.slice(0, maxTargets).forEach((e) => {
        if (job !== 'WARRIOR') {
          spawnProjectileFx(state.dungeon.player.x, state.dungeon.player.y, e.x, e.y, job === 'RANGER' ? 'arrow' : 'magic');
        }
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

export function enemyTurn() {
  const { state, tx, log, settleRun } = hooks;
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
      const wMit = p.job === 'WARRIOR' && p.talents?.A2 ? (1 - p.talents.A2 * 0.08) : 1;
      let dmg = Math.max(3, Math.floor(((e.power || 14) + rand(6) - st.phyDef * 0.25) * wMit));
      if (p.shield > 0) {
        const absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed;
        dmg -= absorbed;
      }
      p.hp = (p.hp ?? st.maxHp) - dmg;
      if (dmg > 0) floatText(d.player.x, d.player.y, `-${dmg}`, 'damage');
    } else if (dist <= 8) {
      const dx = Math.sign(d.player.x - e.x), dy = Math.sign(d.player.y - e.y);
      const cand = Math.abs(d.player.x - e.x) >= Math.abs(d.player.y - e.y)
        ? [[e.x + dx, e.y], [e.x, e.y + dy]]
        : [[e.x, e.y + dy], [e.x + dx, e.y]];
      for (const [nx, ny] of cand) {
        const chestBlocked = d.chests.some((c) => !c.opened && c.x === nx && c.y === ny);
        if (d.grid[ny]?.[nx] === 1 && !chestBlocked && !(nx === d.player.x && ny === d.player.y) && !d.enemies.some((o) => o !== e && o.x === nx && o.y === ny)) {
          e.x = nx; e.y = ny; break;
        }
      }
    }

    if ((p.hp ?? st.maxHp) <= 0) {
      const crossIdx = p.belt.findIndex((x) => x.kind === 'item' && x.type === 'revive' && x.qty > 0);
      if (crossIdx >= 0) {
        p.belt[crossIdx].qty--;
        if (p.belt[crossIdx].qty <= 0) p.belt.splice(crossIdx, 1);
        p.hp = Math.round(st.maxHp * 0.6);
        p.mp = Math.round(st.maxMp * 0.6);
        log(tx('✚ 復活十字架發動！回復 60% HP/MP 繼續戰鬥！', '✚ Schrodinger Cross revived you!'), 'gold');
        hooks.renderBelt();
      } else {
        p.hp = 0;
        settleRun(true);
        return;
      }
    }
  }
}

export function move(dir) {
  const { state, tx, openConfirm, settleRun, winRun, renderAll, renderDungeon } = hooks;
  if (!state.dungeon || !document.getElementById('modalLayer')?.classList.contains('hidden')) return;
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], wait: [0, 0] }[dir];
  if (!delta) return;
  const d = state.dungeon;
  const nx = d.player.x + delta[0], ny = d.player.y + delta[1];

  // 1. 撞向怪物 -> 發動普攻
  const enemy = d.enemies.find((e) => e.x === nx && e.y === ny);
  if (enemy && dir !== 'wait') {
    triggerActiveNormalAttack(enemy, state.player.rpg.job === 'MAGE' ? state.mageAtkMode : null);
    return;
  }

  // 2. 撞向未開啟的像素寶箱 -> 觸發華麗開箱與噴寶動畫！
  const closedChest = d.chests.find((c) => !c.opened && c.x === nx && c.y === ny);
  if (closedChest && dir !== 'wait') {
    openChest(closedChest);
    updateCooldowns();
    enemyTurn();
    renderAll();
    renderDungeon();
    return;
  }

  if (dir !== 'wait' && d.grid[ny]?.[nx] !== 1) return;

  if (dir !== 'wait') {
    d.player.x = nx;
    d.player.y = ny;
    revealAround(nx, ny);

    // 3. 踏上地面戰利品格子 -> 自動拾取金幣／藥水／裝備！
    pickupGroundDropsAt(nx, ny);

    // 4. 傳送陣與下層樓梯判定
    if (d.tiles.portal.active && nx === d.tiles.portal.x && ny === d.tiles.portal.y) {
      openConfirm(
        tx('💠 回城傳送陣', 'Return Gate'),
        tx('確定全額結算本趟金幣、經驗與腰帶戰利品並安全回城存檔？', 'Settle all gold, EXP and loot and return to town?'),
        () => settleRun(false)
      );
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
  } else {
    // 原地待機也可嘗試拾取腳下剛騰出空間的裝備
    pickupGroundDropsAt(d.player.x, d.player.y);
  }

  updateCooldowns();
  enemyTurn();
  renderAll();
  renderDungeon();
}
