// src/dungeonLogic.js — 每層回城陣修復 ＋ 陡峭化怪物曲線 ＋ 變異稀有怪(零掉幀WARNING警報/5倍掉寶) ＋ 三階充能技能倍率 ＋ ATB極速連動
import {
  VIEWPORT_CONFIG, DROP_RATES, RARITY_TIERS, BASE_EQUIP_MATERIALS, SPECIAL_PREFIXES,
  CHEST_TIERS, BOSSES, SKILLS, ITEMS, EQUIP_ICON, getMobsForFloor
} from './gameData.js';
import {
  spawnProjectileFx, spawnChestOpenFx, spawnDeathBurstFx, spawnPickupFx
} from './visualEngine.js';
import {
  DUNGEON_MAP_CONFIG, BALANCE_CONFIG, RARE_MONSTER_CONFIG,
  rollChestCountForFloor, rollChestTierForFloor, rollBalancedRarity,
  rollIsRareForFloor, calcMonsterStatsForFloor
} from './lootBalance.js';
import {
  initAtbBattle, resetAtbForNewFloor, consumeResonanceOrb,
  triggerChargeOrbQuiz, performAtbAction
} from './atbBattle.js';
import {
  initDungeonHud, refreshDungeonHudStatic, updateDungeonHudFrame,
  flashAtbNotReady, triggerPlayerHitFeedback
} from './dungeonHud.js';

let hooks = null;
let hurtSideToggle = 1;
let rareStyleInjected = false;
let rareWarningTimer = null;

// 純 GPU transform + opacity 動畫（移除逐幀 box-shadow 與 backdrop-filter，徹底解決行路卡頓與按鈕消失）
function ensureRareWarningStyle() {
  if (rareStyleInjected) return;
  rareStyleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
    @keyframes rareWarnPulse {
      0%, 100% { transform: translate3d(-50%, 0, 0) scale(1); opacity: 0.94; }
      50% { transform: translate3d(-50%, 0, 0) scale(1.03); opacity: 1; }
    }
    #rareMonsterWarningBanner {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translate3d(-50%, 0, 0);
      z-index: 32;
      width: min(92%, 500px);
      padding: 9px 14px;
      border-radius: 10px;
      background: linear-gradient(135deg, rgba(69, 10, 26, 0.96), rgba(30, 11, 54, 0.96));
      border: 2px solid #fbbf24;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.75);
      color: #fef08a;
      text-align: center;
      pointer-events: none;
      will-change: transform, opacity;
      animation: rareWarnPulse 0.65s ease-in-out infinite;
    }
    #rareMonsterWarningBanner .rw-title {
      font-size: 13.5px;
      font-weight: 900;
      letter-spacing: 0.8px;
      color: #fda4af;
    }
    #rareMonsterWarningBanner .rw-sub {
      font-size: 11.5px;
      font-weight: 700;
      color: #fde047;
      margin-top: 3px;
    }
  `;
  document.head.appendChild(st);
}

// 觸發變異稀有怪出場紅金閃爍 POPUP WARNING 橫幅 ＋ 畫布微震與戰報（掛載於 #hudCanvasWrap 內，不干擾外層按鈕圖層）
export function triggerRareMonsterWarning(rareEnemy) {
  if (!rareEnemy || !hooks) return;
  ensureRareWarningStyle();
  const { tx, log, showToast, state } = hooks;
  const fl = state.dungeon?.floor || 1;
  const mName = tx(rareEnemy.nameZh || rareEnemy.name, rareEnemy.nameEn || rareEnemy.name);
  const multTxt = rareEnemy.rareMult ? `${rareEnemy.rareMult}x` : '3~5x';

  triggerPlayerHitFeedback(true, false);

  const host = document.getElementById('hudCanvasWrap')
    || document.querySelector('#dungeonView .dungeon-stage')
    || document.body;
  let banner = document.getElementById('rareMonsterWarningBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'rareMonsterWarningBanner';
  }
  if (banner.parentElement !== host) {
    host.appendChild(banner);
  }

  banner.innerHTML = `
    <div class="rw-title">⚠️ WARNING：高能量變異稀有怪出沒！</div>
    <div class="rw-sub">🌟 Lv.${rareEnemy.level}【${mName}】現身 ${fl}F（戰力 ${multTxt}｜擊殺 5 倍金幣＆高階秘寶）</div>
  `;
  banner.classList.remove('hidden');
  if (rareWarningTimer) clearTimeout(rareWarningTimer);
  rareWarningTimer = setTimeout(() => {
    banner?.remove();
  }, 4200);

  showToast?.(tx(`⚠️ 警告！本層出現變異稀有怪【${mName}】！`, `⚠️ RARE MONSTER [${mName}] appeared!`), 'loot');
  log?.(tx(
    `🌟【⚠️ 稀有警報】${fl}F 偵測到變異稀有怪 Lv.${rareEnemy.level}【${mName}】（能力 ${multTxt}｜擊殺享 5 倍賞金與 5 倍神裝率）！`,
    `🌟 [WARNING] Rare Mutant Lv.${rareEnemy.level} ${mName} (${multTxt} stats, 5x Gold & High-Tier Loot) spawned on ${fl}F!`
  ), 'gold');
}

export function initDungeonLogic(cb) {
  hooks = cb;
  if (hooks?.state) {
    hooks.state.atbMode = true;
  }

  initDungeonHud({
    get state() { return hooks?.state; },
    stats,
    nextExp,
    tx: (...args) => (hooks?.tx ? hooks.tx(...args) : args[0]),
    onMove: (dir) => move(dir),
    onNormalAttack: () => triggerActiveNormalAttack(),
    onChargeOrb: () => triggerChargeOrbQuiz(),
    onUseSkill: (sid) => useSkill(sid),
    renderDungeon: () => hooks?.renderDungeon?.()
  });

  initAtbBattle({
    get state() { return hooks?.state; },
    stats,
    tx: (...args) => (hooks?.tx ? hooks.tx(...args) : args[0]),
    log: (...args) => hooks?.log?.(...args),
    showToast: (...args) => hooks?.showToast?.(...args),
    askQuiz: (...args) => hooks?.askQuiz?.(...args),
    floatText,
    dealDamage,
    flashStage,
    updateCooldowns,
    enemyTurn,
    settleRun: (...args) => hooks?.settleRun?.(...args),
    renderAll: () => hooks?.renderAll?.(),
    renderDungeon: () => hooks?.renderDungeon?.(),
    renderBelt: () => hooks?.renderBelt?.(),
    onHudUpdate: refreshDungeonHudStatic,
    onAtbNotReady: flashAtbNotReady,
    onFrameTick: updateDungeonHudFrame,
    onRareMonsterSpawn: triggerRareMonsterWarning
  });
}

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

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
  if (s.hp) parts.push(`HP+${Math.round(s.hp * enhMult)}`);
  if (s.mp) parts.push(`MP+${s.mp}`);
  const enhTag = item.enhanceLv ? ` +${item.enhanceLv}` : '';
  return `${item.name}${enhTag} (${parts.join(' / ')})`;
}

export function stats(stateOverride) {
  const stState = stateOverride || hooks?.state;
  if (!stState?.player?.rpg) {
    return { hp: 100, mp: 30, str: 10, int: 10, agi: 10, maxHp: 100, maxMp: 30, phyAtk: 20, magAtk: 20, phyDef: 10, magDef: 10, crit: 0.05, dodge: 0.03 };
  }
  const p = stState.player.rpg;
  const b = p.baseStats;
  const prestigeMult = 1 + (p.prestige || 0) * 0.1;
  const t = p.talents || {};
  const eq = p.equipment || {};
  const wMult = 1 + ((eq.weapon?.enhanceLv || 0) * 0.08);
  const aMult = 1 + ((eq.armor?.enhanceLv || 0) * 0.08);
  const accStats = eq.accessory?.stats || {};

  let prefixAtkPct = 0, prefixDefPct = 0, prefixHpPct = 0, prefixMpFlat = 0;
  [eq.weapon, eq.armor, eq.accessory].forEach((it) => {
    if (it?.prefixBonus) {
      prefixAtkPct += it.prefixBonus.atkPct || 0;
      prefixDefPct += it.prefixBonus.defPct || 0;
      prefixHpPct += it.prefixBonus.hpPct || 0;
      prefixMpFlat += it.prefixBonus.mp || 0;
    }
  });

  const wAtk = Math.round((eq.weapon?.stats?.atk || 0) * wMult) + (accStats.atk || 0);
  const aDef = Math.round((eq.armor?.stats?.def || 0) * aMult) + (accStats.def || 0);
  const aHp = Math.round((eq.armor?.stats?.hp || 0) * aMult) + (accStats.hp || 0);
  const aMp = (accStats.mp || 0) + prefixMpFlat;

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

export function calcCombatPower(stateOverride) {
  const st = stats(stateOverride);
  const mainAtk = Math.max(st.phyAtk || 0, st.magAtk || 0);
  return Math.round(
    st.maxHp * 0.5 +
    st.maxMp * 0.8 +
    mainAtk * 4.5 +
    (st.phyDef + st.magDef) * 2.5 +
    (st.crit + st.dodge) * 800
  );
}

export function getMageBasicMpCost(stateOverride) {
  const stState = stateOverride || hooks?.state;
  const intVal = stState?.player?.rpg?.baseStats?.int || 10;
  return Math.max(1, Math.round(intVal * 0.05));
}

export function nextExp(level) {
  return Math.floor(40 * Math.pow(level, 1.55) + 30 * level);
}

function rollPotionTypeForFloor(floor) {
  const isHp = Math.random() < 0.62;
  if (floor >= 51) {
    const high = Math.random() < 0.68;
    return isHp ? (high ? 'hp_high' : 'hp_mid') : (high ? 'mp_high' : 'mp_mid');
  }
  if (floor >= 21) {
    const mid = Math.random() < 0.72;
    return isHp ? (mid ? 'hp_mid' : 'hp') : (mid ? 'mp_mid' : 'mp');
  }
  return isHp ? 'hp' : 'mp';
}

export function generateEquipment(floor, source = 'mob') {
  const luk = hooks?.state?.player?.rpg?.baseStats?.luk || 10;
  const rarity = rollBalancedRarity(floor, source, luk);

  const rMeta = getRarityMeta(rarity);
  const rarityMult = rMeta.mult;

  let mat = BASE_EQUIP_MATERIALS[0];
  for (const m of BASE_EQUIP_MATERIALS) {
    if (floor >= m.minF) mat = m;
  }

  const specialRate = source === 'rare_mob'
    ? Math.min(0.45, (DROP_RATES.specialPrefixRate || 0.05) * 4)
    : DROP_RATES.specialPrefixRate;
  const hasSpecialPrefix = Math.random() < specialRate;
  const chosenPrefix = hasSpecialPrefix ? pick(SPECIAL_PREFIXES) : null;
  const pfxZh = chosenPrefix ? chosenPrefix.zh : '';
  const pfxBonus = chosenPrefix ? { ...chosenPrefix.statBonus } : null;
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
    const hp = Math.max(10, Math.round((22 + floor * 11) * totalMult));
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
  const mp = Math.max(4, Math.round((7 + floor * 2) * totalMult));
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

// ==================== 拋物線側向跳字 ====================
export function floatText(x, y, text, kind = 'damage', customColor = null) {
  const d = hooks?.state?.dungeon;
  const c = document.getElementById('dungeonCanvas');
  if (!d || !c) return;
  const view = d.zoomOut ? VIEWPORT_CONFIG.wideView : VIEWPORT_CONFIG.normalView;
  const half = (view - 1) / 2;
  const rect = c.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const isOnPlayer = (x === d.player.x && y === d.player.y);
  const isBossUltHit = isOnPlayer && String(text).includes('💥 -');

  if (isBossUltHit) {
    triggerPlayerHitFeedback(true, false);
    spawnDeathBurstFx(d.player.x, d.player.y, '#ff1e42', true);
  }

  const finalKind = isBossUltHit ? 'player-hurt' : kind;
  const el = document.createElement('div');
  el.className = `float-number ${finalKind}`;
  el.textContent = text;

  if (customColor && finalKind !== 'player-hurt') {
    el.style.color = customColor;
    el.style.textShadow = '0 2px 6px rgba(0,0,0,0.95), 0 0 8px rgba(0,0,0,0.8)';
  }

  const tileW = rect.width / view;
  const tileH = rect.height / view;
  const vx = x - (d.player.x - half);
  const vy = y - (d.player.y - half);

  if (finalKind === 'player-hurt' || finalKind === 'shield-hit') {
    hurtSideToggle *= -1;
    const startOffsetX = hurtSideToggle * Math.max(20, tileW * 0.42);
    const arcX = hurtSideToggle * (32 + rand(20));
    const arcY = -(36 + rand(18));
    el.style.left = `${rect.left + (vx + 0.5) * tileW + startOffsetX}px`;
    el.style.top = `${rect.top + (vy + 0.48) * tileH}px`;
    el.style.setProperty('--arc-x', `${arcX}px`);
    el.style.setProperty('--arc-y', `${arcY}px`);
  } else {
    const spreadX = (Math.random() - 0.5) * 44;
    const arcY = -(48 + rand(20));
    el.style.left = `${rect.left + (vx + 0.5) * tileW}px`;
    el.style.top = `${rect.top + (vy + 0.22) * tileH}px`;
    el.style.setProperty('--arc-x', `${Math.round(spreadX)}px`);
    el.style.setProperty('--arc-y', `${arcY}px`);
  }

  document.body.appendChild(el);
  setTimeout(() => el.remove(), 960);
}

// 防止對 .dungeon-stage 永久殘留 filter / transform class
export function flashStage(kind = 'hit') {
  if (hooks?.state?.atbMode) {
    if (kind === 'hit' || kind === 'crit') {
      const vig = document.getElementById('hudDamageVignette');
      if (vig) {
        vig.classList.remove('active-blood', 'active-heavy', 'active-shield');
        void vig.offsetWidth;
        vig.classList.add(kind === 'crit' ? 'active-heavy' : 'active-blood');
      }
    }
    return;
  }
  const el = document.querySelector('.dungeon-stage');
  if (!el) return;
  el.classList.remove('flash-hit', 'flash-crit', 'flash-loot');
  void el.offsetWidth;
  el.classList.add(`flash-${kind}`);
  setTimeout(() => el.classList.remove('flash-hit', 'flash-crit', 'flash-loot'), 460);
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

export function createDungeon(floor) {
  const { state } = hooks;
  const isBrandNewRun = !state.dungeon;
  const isBoss = floor % 5 === 0;
  const size = isBoss ? DUNGEON_MAP_CONFIG.bossSize : DUNGEON_MAP_CONFIG.normalSize;
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const rooms = [];

  if (isBoss) {
    for (let y = 2; y < size - 2; y++) {
      for (let x = 2; x < size - 2; x++) grid[y][x] = 1;
    }
    rooms.push({ cx: Math.floor(size / 2), cy: size - 4, x: 2, y: 2, w: size - 4, h: size - 4 });
  } else {
    const targetRooms = DUNGEON_MAP_CONFIG.targetRooms;
    for (let attempt = 0; attempt < DUNGEON_MAP_CONFIG.roomAttempts && rooms.length < targetRooms; attempt++) {
      const w = 4 + rand(5), h = 4 + rand(5);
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

  // 先決定每層回城魔法陣座標（確保普通層層層必出，且不與起點或樓梯重疊）
  const midRoom = rooms[Math.floor(rooms.length / 2)] || startRoom;
  let portalX = isBoss ? Math.floor(size / 2) - 2 : midRoom.cx;
  let portalY = isBoss ? 5 : midRoom.cy;
  if (!isBoss) {
    if ((portalX === playerPos.x && portalY === playerPos.y) || (portalX === endRoom.cx && portalY === endRoom.cy)) {
      const altX = midRoom.x + 1;
      const altY = midRoom.y + 1;
      if (grid[altY]?.[altX] === 1) {
        portalX = altX;
        portalY = altY;
      } else if (grid[playerPos.y]?.[playerPos.x + 1] === 1) {
        portalX = playerPos.x + 1;
        portalY = playerPos.y;
      }
    }
  }

  const enemies = [];
  const chests = [];
  const groundDrops = [];
  let spawnedRareEnemy = null;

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
    const mobCount = 7 + Math.min(5, Math.floor(floor / 12));

    for (let i = 0; i < mobCount; i++) {
      const rm = rooms[1 + (i % Math.max(1, rooms.length - 1))] || endRoom;
      let mx = rm.x + rand(rm.w), my = rm.y + rand(rm.h);
      if ((mx === playerPos.x && my === playerPos.y) || enemies.some((e) => e.x === mx && e.y === my)) {
        mx = rm.cx; my = rm.cy;
        if (mx === playerPos.x && my === playerPos.y) continue;
      }
      const tpl = pick(mobPool);
      const isRare = rollIsRareForFloor(floor, enemies);
      const isElite = !isRare && floor >= BALANCE_CONFIG.eliteMinFloor && Math.random() < BALANCE_CONFIG.eliteChance;
      const lv = Math.max(1, floor + rand(3) - 1 + (isRare ? 4 : (isElite ? 2 : 0)));
      const calc = calcMonsterStatsForFloor(floor, tpl, { isElite, isRare });

      const mobObj = {
        id: `mob_${floor}_${i}_${rand(999)}`,
        mobId: tpl.id,
        isRare,
        rareMult: calc.rareMult,
        isElite,
        flying: !!tpl.flying,
        level: lv,
        x: mx,
        y: my,
        name: isRare ? `變異・${tpl.zh}` : tpl.zh,
        nameZh: isRare ? `變異・${tpl.zh}` : tpl.zh,
        nameEn: isRare ? `Mutant ${tpl.en}` : tpl.en,
        accent: isRare ? '#f43f5e' : tpl.accent,
        hp: calc.hp,
        maxHp: calc.hp,
        power: calc.power,
        icon: isRare ? '🌟' : '👾'
      };
      enemies.push(mobObj);
      if (isRare) spawnedRareEnemy = mobObj;
    }

    const chestCount = rollChestCountForFloor(floor);
    const candidateRooms = rooms.slice(1, -1).length ? rooms.slice(1, -1) : rooms.slice(1);
    for (let cIdx = 0; cIdx < chestCount && candidateRooms.length > 0; cIdx++) {
      const crm = candidateRooms[(cIdx * 2 + rand(candidateRooms.length)) % candidateRooms.length];
      const cx = crm.x + rand(crm.w);
      const cy = crm.y + rand(crm.h);
      if (grid[cy]?.[cx] !== 1) continue;
      if ((cx === playerPos.x && cy === playerPos.y) || (cx === endRoom.cx && cy === endRoom.cy)) continue;
      if (cx === portalX && cy === portalY) continue;
      if (chests.some((ch) => ch.x === cx && ch.y === cy)) continue;

      const tier = rollChestTierForFloor(floor);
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
      // 普通層每層必出回城魔法陣；BOSS 層於擊敗 BOSS 後開啟
      portal: { x: portalX, y: portalY, active: !isBoss && BALANCE_CONFIG.portalEveryNormalFloor !== false }
    },
    discovered: new Set(),
    cooldowns: state.dungeon?.cooldowns || {},
    bossDefeated: false,
    bossStunUntil: 0,
    zoomOut: state.dungeon?.zoomOut || false,
    runGold: state.dungeon?.runGold || 0,
    runExp: state.dungeon?.runExp || 0,
    runKills: state.dungeon?.runKills || 0
  };

  revealAround(playerPos.x, playerPos.y);
  resetAtbForNewFloor(isBrandNewRun);

  if (spawnedRareEnemy) {
    setTimeout(() => triggerRareMonsterWarning(spawnedRareEnemy), 120);
  }
}

function findNearbyDropTiles(originX, originY, count) {
  const d = hooks.state.dungeon;
  const offsets = [
    [0, 0], [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2], [-2, -1], [2, -1], [-2, 1], [2, 1]
  ];
  const ring1 = offsets.slice(1, 9).sort(() => Math.random() - 0.5);
  const ring2 = offsets.slice(9).sort(() => Math.random() - 0.5);
  const ordered = count === 1 ? [offsets[0], ...ring1] : [...ring1, offsets[0], ...ring2];

  const chosen = [];
  for (const [ox, oy] of ordered) {
    if (chosen.length >= count) break;
    const gx = originX + ox, gy = originY + oy;
    if (gx < 1 || gy < 1 || gx >= d.size - 1 || gy >= d.size - 1) continue;
    if (d.grid[gy]?.[gx] !== 1) continue;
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
  const gMult = DROP_RATES.goldValueMult || 0.15;

  for (let i = 0; i < count; i++) {
    if (i === 0) {
      const mult = chest.tier === 'gold' ? 3.5 : chest.tier === 'silver' ? 2.2 : 1.4;
      const amt = Math.max(2, Math.round((16 + d.floor * 6 + rand(12)) * mult * gMult));
      drops.push({ kind: 'gold', amount: amt });
    } else if (i === 1 && Math.random() < cfg.equipChance) {
      const src = chest.tier === 'gold' ? 'gold_chest' : chest.tier === 'silver' ? 'silver_chest' : 'mob';
      const eq = generateEquipment(d.floor, src);
      drops.push({ kind: 'equip', item: eq, rarity: eq.rarity, slot: eq.slot });
    } else if (Math.random() < 0.55) {
      const pType = rollPotionTypeForFloor(d.floor);
      drops.push({ kind: 'potion', potionType: pType });
    } else {
      const amt = Math.max(1, Math.round((12 + d.floor * 4 + rand(10)) * gMult));
      drops.push({ kind: 'gold', amount: amt });
    }
  }

  spawnDropsAround(chest.x, chest.y, drops);
  floatText(chest.x, chest.y, `✨ ${tx(cfg.zh, cfg.en)}！`, 'heal', cfg.particleCol);
  log(tx(`🎁 打開了【${cfg.zh}】，戰利品散落在四周地板！踏上去即可拾取！`, `🎁 Opened ${cfg.en}! Step on loot to pick up!`), 'gold');
  showToast(tx(`✨ 開啟${cfg.zh}！踏上地面光柱拾取`, `✨ Opened ${cfg.en}!`), 'loot');
  renderDungeon();
}

export function pickupGroundDropsAt(x, y) {
  const { state, tx, log, showToast, renderBelt, broadcastEvent } = hooks;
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
      const maxStack = meta.maxStack || 5;
      const existing = p.belt.find((b) => b.kind === 'item' && b.type === pType);

      if (existing) {
        if ((existing.qty || 1) >= maxStack) {
          remaining.push(g);
          showToast(tx(`${meta.icon}【${meta.nameZh}】攜帶數量已達上限 (${maxStack}/${maxStack})！`, `${meta.nameEn} max stack (${maxStack}/${maxStack}) reached!`), 'bad');
        } else {
          existing.qty = (existing.qty || 1) + 1;
          spawnPickupFx(x, y, meta.color);
          floatText(x, y, `+1 ${tx(meta.nameZh, meta.nameEn)}`, 'heal', meta.color);
          log(tx(`${meta.icon} 拾獲【${meta.nameZh}】（目前 ${existing.qty}/${maxStack}）！`, `Picked up ${meta.nameEn} (${existing.qty}/${maxStack})!`), 'good');
          renderBelt();
        }
      } else if (p.belt.length < 8) {
        p.belt.push({ kind: 'item', type: pType, qty: 1 });
        spawnPickupFx(x, y, meta.color);
        floatText(x, y, `+1 ${tx(meta.nameZh, meta.nameEn)}`, 'heal', meta.color);
        log(tx(`${meta.icon} 拾獲【${meta.nameZh}】（目前 1/${maxStack}）！`, `Picked up ${meta.nameEn} (1/${maxStack})!`), 'good');
        renderBelt();
      } else {
        remaining.push(g);
        showToast(tx('🎒 腰帶 8 格已滿！請先點擊道具使用或整理腰帶。', 'Belt full (8/8)! Free a slot to pick up.'), 'bad');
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

        if ((eq.rarity === 'gold' || eq.hasSpecialPrefix) && broadcastEvent) {
          broadcastEvent(`🟠 神裝降臨！在 ${d.floor}F 拾獲了 ${eq.name}！`);
        }
      } else {
        remaining.push(g);
        showToast(tx(`🎒 腰帶已滿 8 格！【${eq.name}】仍留在地上，點擊腰帶整理後再踏上拾取。`, 'Belt full! Item stays on floor.'), 'bad');
      }
    }
  }

  d.groundDrops = remaining;
}

export function levelUp() {
  const { state, tx, log, broadcastEvent } = hooks;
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

    if (p.level % 5 === 0 && broadcastEvent) {
      broadcastEvent(`🎉 等級突破！升上了 LV.${p.level}！`);
    }
  }
}

export function updateCooldowns() {
  const d = hooks?.state?.dungeon;
  if (!d?.cooldowns) return;
  Object.keys(d.cooldowns).forEach((k) => {
    d.cooldowns[k] = Math.max(0, d.cooldowns[k] - 1);
  });
  const p = hooks.state.player?.rpg;
  if (p?.job === 'MAGE' && p.talents?.A3) {
    const st = stats();
    p.mp = Math.min(st.maxMp, (p.mp ?? st.maxMp) + p.talents.A3 * 2);
  }
}

export function dealDamage(enemy, rawDmg, label) {
  const { state, tx, log, showToast, broadcastEvent } = hooks;
  const d = state.dungeon;
  const p = state.player.rpg;

  let dmg = rawDmg;
  if (enemy.isBoss && d.bossStunUntil && performance.now() < d.bossStunUntil) {
    dmg = Math.round(dmg * 1.25);
  }

  enemy.hp -= dmg;
  const isCrit = label.includes('爆擊') || label.includes('破盾') || label.includes('極限') || label.includes('超載');
  floatText(enemy.x, enemy.y, `${isCrit ? '💥 ' : ''}-${dmg}`, isCrit ? 'crit' : 'damage');
  flashStage(isCrit ? 'crit' : 'hit');
  log(tx(`${label} 對 Lv.${enemy.level || d.floor} ${enemy.name || enemy.nameZh} 造成 ${dmg} 傷害！`, `${label} dealt ${dmg} to Lv.${enemy.level || d.floor} ${enemy.nameEn || enemy.name}!`), 'good');

  if (enemy.hp <= 0) {
    const isBoss = !!enemy.isBoss || d.floor % 5 === 0;
    const isRare = !!enemy.isRare;
    d.enemies = d.enemies.filter((e) => e !== enemy);
    d.runKills++;

    if (p.job === 'WARRIOR' && p.talents?.B2) {
      const st = stats();
      const heal = Math.max(2, Math.round(st.maxHp * 0.08 * p.talents.B2));
      p.hp = Math.min(st.maxHp, (p.hp ?? st.maxHp) + heal);
    }

    const expMult = isRare
      ? (RARE_MONSTER_CONFIG.expMult || 5.0)
      : (enemy.isElite ? 1.8 : 1.0);
    const expGain = Math.round((isBoss ? (12 + 4 * Math.pow(d.floor, 1.25)) * 8 : (12 + 4 * Math.pow(d.floor, 1.25))) * expMult);
    d.runExp += expGain;
    p.exp += expGain;
    levelUp();

    spawnDeathBurstFx(enemy.x, enemy.y, isRare ? '#fde047' : (enemy.accent || (isBoss ? '#ff4f79' : '#50e0e1')), isBoss || isRare);

    const drops = [];
    const luk = p.baseStats?.luk || 10;
    const lukEquipBonus = Math.min(0.03, luk * 0.0008);
    const gMult = DROP_RATES.goldValueMult || 0.15;

    if (isBoss) {
      p.statsRecord.bossKills = (p.statsRecord.bossKills || 0) + 1;
      d.bossDefeated = true;
      d.bossStunUntil = 0;
      d.tiles.stairs.active = true;
      d.tiles.portal.active = true;

      if (!Array.isArray(p.clearedBossFloors)) p.clearedBossFloors = [];
      const firstTimeBoss = !p.clearedBossFloors.includes(d.floor) && d.floor > (p.highestClearedFloor || 0);
      if (!p.clearedBossFloors.includes(d.floor)) p.clearedBossFloors.push(d.floor);

      p.highestClearedFloor = Math.max(p.highestClearedFloor || 0, d.floor);
      p.maxUnlockedFloor = Math.min(100, Math.max(p.maxUnlockedFloor || 1, d.floor + 1));

      if (firstTimeBoss && broadcastEvent) {
        broadcastEvent(`🏆 首通捷報！首次擊破了 ${d.floor}F 守關首領【${enemy.nameZh}】！`);
      }

      const bossGold = Math.max(6, Math.round((25 + d.floor * 9) * 3 * gMult));
      drops.push({ kind: 'gold', amount: bossGold });
      drops.push({ kind: 'gold', amount: Math.max(4, Math.round(bossGold * 0.65)) });
      drops.push({ kind: 'potion', potionType: rollPotionTypeForFloor(d.floor) });
      const eq1 = generateEquipment(d.floor, 'boss');
      drops.push({ kind: 'equip', item: eq1, rarity: eq1.rarity, slot: eq1.slot });
      if (Math.random() < 0.45) {
        const eq2 = generateEquipment(d.floor, 'boss');
        drops.push({ kind: 'equip', item: eq2, rarity: eq2.rarity, slot: eq2.slot });
      }
      log(tx(`🏆 擊敗守關首領【${enemy.nameZh}】！已解鎖 ${Math.min(100, d.floor + 1)}F 出發點，快去拾取地上寶物！`, `🏆 Defeated Boss ${enemy.nameEn}!`), 'gold');
      showToast(tx(`🏆 首領擊破！已解鎖 ${Math.min(100, d.floor + 1)}F 傳送點！`, '🏆 Boss Defeated!'), 'loot');
    } else if (isRare) {
      // 變異稀有怪專屬：5 倍金錢 ＋ 必掉高階權重裝備 ＋ 額外 5 倍爆裝檢定 ＋ 全服捷報
      const totalRareGold = Math.max(10, Math.round((6 + d.floor * 3 + rand(6)) * gMult * (RARE_MONSTER_CONFIG.goldMult || 5.0)));
      const pile1 = Math.ceil(totalRareGold * 0.6);
      const pile2 = Math.max(2, totalRareGold - pile1);
      drops.push({ kind: 'gold', amount: pile1 });
      drops.push({ kind: 'gold', amount: pile2 });
      drops.push({ kind: 'potion', potionType: rollPotionTypeForFloor(d.floor) });

      const rareEq1 = generateEquipment(d.floor, 'rare_mob');
      drops.push({ kind: 'equip', item: rareEq1, rarity: rareEq1.rarity, slot: rareEq1.slot });

      const bonusEqRate = Math.min(0.75, ((DROP_RATES.mobEquipChance || 0.12) + lukEquipBonus) * (RARE_MONSTER_CONFIG.highTierLootMult || 5.0));
      if (Math.random() < bonusEqRate) {
        const rareEq2 = generateEquipment(d.floor, 'rare_mob');
        drops.push({ kind: 'equip', item: rareEq2, rarity: rareEq2.rarity, slot: rareEq2.slot });
      }

      flashStage('loot');
      log(tx(`🌟 奇蹟討伐！成功擊敗【${enemy.nameZh}】，獲得 5 倍經驗與滿地稀有秘寶！`, `🌟 Slain Rare Mutant ${enemy.nameEn}! 5x Gold & Rare Loot dropped!`), 'gold');
      showToast(tx('🌟 討伐變異稀有怪成功！快拾取 5 倍秘寶！', '🌟 Rare Mutant Defeated!'), 'loot');
      if (broadcastEvent) {
        broadcastEvent(`🌟 稀有狩獵！在 ${d.floor}F 成功討伐了變異稀有怪【${enemy.nameZh}】！`);
      }
    } else {
      if (Math.random() < DROP_RATES.mobGoldChance || enemy.isElite) {
        const goldAmt = Math.max(1, Math.round((6 + d.floor * 3 + rand(6)) * gMult * (enemy.isElite ? 2.2 : 1)));
        drops.push({ kind: 'gold', amount: goldAmt });
      }
      if (Math.random() < DROP_RATES.mobPotionChance * (enemy.isElite ? 2 : 1)) {
        drops.push({ kind: 'potion', potionType: rollPotionTypeForFloor(d.floor) });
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

  if (state.atbMode) {
    execHit(isCrit ? 1.55 : 1.0, isCrit ? '⚡爆擊' : '');
  } else if (isBoss || isCrit) {
    askQuiz(
      'attack',
      () => execHit(isCrit ? 1.65 : 1.1, isCrit ? '⚡爆擊共鳴' : '精準共鳴'),
      () => execHit(0.55 + (job === 'MAGE' && p.talents?.B3 ? p.talents.B3 * 0.1 : 0), '偏折')
    );
  } else {
    execHit(1.0);
  }
}

export function triggerActiveNormalAttack(preferredEnemy = null, forcedMageStyle = null) {
  const { state, tx, showToast } = hooks;
  if (!state.dungeon || !document.getElementById('modalLayer')?.classList.contains('hidden')) return;

  performAtbAction('attack', () => {
    const d = state.dungeon;
    if (!d) return;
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
  });
}

// 支援三階充能強化：0珠=0.65x, 1珠=⚡翠綠1.25x, 2珠=🔥紫電1.50x, 3珠=👑極限1.85x + CD-1
export function useSkill(skillId) {
  const { state, tx, log, showToast, askQuiz, renderAll, renderDungeon } = hooks;
  if (!state.dungeon || !document.getElementById('modalLayer')?.classList.contains('hidden')) return;

  performAtbAction('skill', () => {
    const job = state.player.rpg.job;
    const skill = (SKILLS[job] || []).find((s) => s[0] === skillId);
    if (!skill) return;
    const cd = state.dungeon.cooldowns[skillId] || 0;
    if (cd > 0) { showToast(tx('技能冷卻中', 'Skill on cooldown'), 'bad'); return; }
    if ((state.player.rpg.mp ?? 0) < skill[4]) {
      showToast(tx(`MP 不足（需 ${skill[4]} MP）！`, `Need ${skill[4]} MP!`), 'bad');
      return;
    }

    const runSkill = (orbTier = 0) => {
      const tier = typeof orbTier === 'boolean' ? (orbTier ? 1 : 0) : (Number(orbTier) || 0);
      const st = stats();
      const p = state.player.rpg;
      p.mp = Math.max(0, (p.mp ?? st.maxMp) - skill[4]);

      const baseCd = Number(skill[3]) || 2;
      state.dungeon.cooldowns[skillId] = tier >= 3 ? Math.max(1, baseCd - 1) : baseCd;

      const tierMult = tier === 3 ? 1.85 : tier === 2 ? 1.50 : tier === 1 ? 1.25 : 0.65;
      const tierTag = tier === 3 ? '👑極限共鳴' : tier === 2 ? '🔥紫電超載' : tier === 1 ? '⚡翠綠共鳴' : '';
      const burstCol = tier === 3 ? '#fde047' : tier === 2 ? '#e879f9' : '#34d399';

      if (skill[5] === 0) {
        if (skillId === 'm_6' || skillId === 'r_5') {
          const heal = Math.floor(st.maxHp * 0.28 * tierMult);
          p.hp = Math.min(st.maxHp, (p.hp ?? st.maxHp) + heal);
          spawnPickupFx(state.dungeon.player.x, state.dungeon.player.y, burstCol);
          floatText(state.dungeon.player.x, state.dungeon.player.y, `+${heal} HP`, 'heal', '#4ade80');
          log(tx(`${skill[1]}${tierTag ? `【${tierTag}】` : ''}回復了 ${heal} HP！`, `Restored ${heal} HP!`), 'good');
        } else {
          const shMult = 1 + (p.job === 'WARRIOR' && p.talents?.A1 ? p.talents.A1 * 0.20 : 0);
          p.shield = Math.floor(st.maxHp * 0.22 * tierMult * shMult);
          spawnPickupFx(state.dungeon.player.x, state.dungeon.player.y, burstCol);
          floatText(state.dungeon.player.x, state.dungeon.player.y, `+🛡${p.shield}`, 'shield-hit');
          log(tx(`${skill[1]}${tierTag ? `【${tierTag}】` : ''}展開了 ${p.shield} 點護盾！`, `Shield +${p.shield}!`), 'good');
        }
      } else {
        const range = job === 'WARRIOR' ? (skillId === 'w_7' ? 3 : 2) : (job === 'MAGE' ? 3 : 4);
        const targets = state.dungeon.enemies.filter((e) => Math.abs(e.x - state.dungeon.player.x) <= range && Math.abs(e.y - state.dungeon.player.y) <= range);
        const lvBonus = p.level >= 75 ? 1.3 : p.level >= 45 ? 1.15 : 1.0;
        const rSkillMult = 1 + (job === 'RANGER' && p.talents?.A1 ? p.talents.A1 * 0.12 : 0);
        const mult = (skill[5] / 100) * lvBonus * rSkillMult * tierMult;
        const base = job === 'MAGE' ? st.magAtk : st.phyAtk;
        const maxTargets = ['w_3', 'w_7', 'r_3', 'r_4', 'r_6', 'm_1', 'm_3', 'm_4', 'm_7'].includes(skillId) ? 5 : 1;

        const skillLabel = tier >= 2
          ? `💥${skill[1]}・${tierTag}`
          : (tier === 1 ? `⚡${skill[1]}・${tierTag}` : skill[1]);

        if (!targets.length) {
          log(tx(`${skill[1]} 施放，但射程（${range}格）內沒有敵人！`, `${skill[1]} missed (no target in range)!`), 'bad');
        }

        targets.slice(0, maxTargets).forEach((e) => {
          if (job !== 'WARRIOR') {
            spawnProjectileFx(state.dungeon.player.x, state.dungeon.player.y, e.x, e.y, job === 'RANGER' ? 'arrow' : 'magic');
          }
          if (tier >= 1) {
            spawnDeathBurstFx(e.x, e.y, burstCol, tier >= 3);
          }
          const dmg = Math.max(1, Math.floor(base * mult));
          dealDamage(e, dmg, skillLabel);
          if (skillId === 'w_4' && tier >= 1) {
            p.hp = Math.min(st.maxHp, p.hp + Math.floor(dmg * (0.22 + tier * 0.08)));
          }
        });
      }
      updateCooldowns();
      enemyTurn();
      renderAll();
      renderDungeon();
    };

    if (state.atbMode) {
      const orbTier = consumeResonanceOrb();
      runSkill(orbTier);
    } else {
      askQuiz('skill', () => runSkill(1), () => runSkill(0));
    }
  });
}

// ==================== 怪物行動與強化玩家受擊打擊感 ====================
export function enemyTurn(fromAtbTick = false) {
  if (hooks?.state?.atbMode && !fromAtbTick) return;
  const { state, tx, log, settleRun } = hooks;
  const d = state.dungeon;
  if (!d) return;
  if (d.bossStunUntil && performance.now() < d.bossStunUntil) return;

  const st = stats();
  const p = state.player.rpg;

  for (const e of [...d.enemies]) {
    const dist = Math.abs(e.x - d.player.x) + Math.abs(e.y - d.player.y);
    if (dist <= 1) {
      if (Math.random() < st.dodge) {
        floatText(d.player.x, d.player.y, '💨 MISS', 'heal', '#67e8f9');
        continue;
      }
      const wMit = p.job === 'WARRIOR' && p.talents?.A2 ? (1 - p.talents.A2 * 0.08) : 1;
      const rawDmg = Math.max(3, Math.floor(((e.power || 14) + rand(6) - st.phyDef * 0.25) * wMit));
      let dmg = rawDmg;
      let absorbed = 0;

      if (p.shield > 0) {
        absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed;
        dmg -= absorbed;
      }
      p.hp = (p.hp ?? st.maxHp) - dmg;

      if (dmg > 0) {
        const isHeavy = dmg >= st.maxHp * 0.16 || !!e.isBoss || !!e.isRare || !!e.isElite;
        triggerPlayerHitFeedback(isHeavy, false);
        spawnDeathBurstFx(d.player.x, d.player.y, '#ff2e55', false);
        floatText(d.player.x, d.player.y, `💔 -${dmg}`, 'player-hurt');
      } else if (absorbed > 0) {
        triggerPlayerHitFeedback(false, true);
        floatText(d.player.x, d.player.y, `🛡️ -${absorbed}`, 'shield-hit');
      }
    } else if (dist <= (e.isRare ? 10 : 8)) {
      const dx = Math.sign(d.player.x - e.x), dy = Math.sign(d.player.y - e.y);
      const cand = Math.abs(d.player.x - e.x) >= Math.abs(d.player.y - e.y)
        ? [[e.x + dx, e.y], [e.x, e.y + dy]]
        : [[e.x, e.y + dy], [e.x + dx, e.y]];
      for (const [nx, ny] of cand) {
        const chestBlocked = d.chests.some((c) => !c.opened && c.x === nx && c.y === ny);
        if (d.grid[ny]?.[nx] === 1 && !chestBlocked && !(nx === d.player.x && ny === d.player.y) && !d.enemies.some((o) => o !== e && o.x === nx && o.y === ny)) {
          e.x = nx;
          e.y = ny;
          break;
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

  performAtbAction(dir === 'wait' ? 'wait' : 'move', () => {
    const d = state.dungeon;
    if (!d) return;
    const nx = d.player.x + delta[0], ny = d.player.y + delta[1];

    const enemy = d.enemies.find((e) => e.x === nx && e.y === ny);
    if (enemy && dir !== 'wait') {
      triggerActiveNormalAttack(enemy, state.player.rpg.job === 'MAGE' ? state.mageAtkMode : null);
      return;
    }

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
      pickupGroundDropsAt(nx, ny);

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
      pickupGroundDropsAt(d.player.x, d.player.y);
    }

    updateCooldowns();
    enemyTurn();
    renderAll();
    renderDungeon();
  });
}
