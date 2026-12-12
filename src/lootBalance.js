// src/lootBalance.js — 迷宮尺寸、ATB雙速設定、陡峭化樓層難度曲線、變異稀有怪與裝備品質硬上限(Floor Cap)

export const DUNGEON_MAP_CONFIG = {
  normalSize: 39,         // 39x39 迷宮（預留日後 3 人組隊走位空間）
  bossSize: 19,           // 19x19 BOSS 房
  targetRooms: 13,
  roomAttempts: 90,
  maxActiveMobs: 9,       // 場上怪物數量上限（低於此數會慢慢再生）
  respawnIntervalMs: 18000 // 配合節奏提速，每 18 秒在遠離玩家處再生 1 隻怪
};

// 速度與非戰鬥快跑設定（支援日後 GM 後台動態覆蓋，100% 兼容即時多人連線）
export const SPEED_CONFIG = {
  baseAtbMs: 1080,          // 原為 2400ms -> 提速逾 1 倍（LV1 約 0.95 秒一動）
  minAtbMs: 520,            // 原為 1200ms -> 高速角色極限約 0.52 秒
  agiFactor: 0.014,
  monsterTickMs: 1000,      // 原為 2000ms -> 小怪每 1.0 秒一動
  bossTickMs: 820,          // 原為 1650ms -> BOSS 每 0.82 秒一動
  outOfCombatMoveCost: 0.25,// 周圍無怪時行路僅扣 25% ATB（約 0.24 秒一步極速跑圖）
  combatAlertRadius: 4      // 4 格內有存活怪物即自動切回 100% ATB 戰鬥節奏
};

// 怪物樓層成長曲線與稀有怪設定（強化每層階梯，防止 LV1 直衝 3-4F）
export const BALANCE_CONFIG = {
  portalEveryNormalFloor: true, // 普通層每層必出回城魔法陣
  mobHpBase: 30,
  mobHpLinear: 15,
  mobHpPowExp: 1.65,
  mobHpPowMult: 4.5,
  mobAtkBase: 12,
  mobAtkLinear: 4.0,
  mobAtkPowExp: 1.45,
  mobAtkPowMult: 1.6,
  eliteChance: 0.12,
  eliteMinFloor: 3,
  eliteHpMult: 1.5,
  eliteAtkMult: 1.25
};

export const RARE_MONSTER_CONFIG = {
  lowFloorMax: 20,
  midFloorMax: 60,
  lowChance: 0.005,         // 1F–20F：0.5% 出現率
  midChance: 0.010,         // 21F–60F：1.0% 出現率
  highChance: 0.020,        // 61F–100F：2.0% 出現率
  minStatMult: 3.0,         // 低層能力 3 倍
  maxStatMult: 5.0,         // 高層能力 5 倍
  goldMult: 5.0,            // 金幣 5 倍
  expMult: 5.0,             // 經驗 5 倍
  highTierLootMult: 5.0,    // 高級寶物機率權重 5 倍
  maxConcurrentPerFloor: 1  // 同層最多同時存在 1 隻變異稀有怪
};

// 預留給 Step 2 教師 GM 後台熱更新數值之用
export function updateBalanceConfig(patch = {}) {
  if (patch.dungeonMap) Object.assign(DUNGEON_MAP_CONFIG, patch.dungeonMap);
  if (patch.speed) Object.assign(SPEED_CONFIG, patch.speed);
  if (patch.balance) Object.assign(BALANCE_CONFIG, patch.balance);
  if (patch.rare) Object.assign(RARE_MONSTER_CONFIG, patch.rare);
}

// 計算稀有怪隨樓層遞增之能力倍率（1F 為 3.0 倍 -> 60F+ 滿 5.0 倍）
export function calcRareStatMult(floor) {
  const t = Math.max(0, Math.min(1, (floor - 1) / 59));
  return +(RARE_MONSTER_CONFIG.minStatMult + t * (RARE_MONSTER_CONFIG.maxStatMult - RARE_MONSTER_CONFIG.minStatMult)).toFixed(2);
}

// 判定本次生成是否刷出「變異稀有怪」
export function rollIsRareForFloor(floor, existingEnemies = []) {
  if (floor % 5 === 0) return false; // BOSS 層不出普通稀有怪
  const activeRareCount = existingEnemies.filter((e) => e && e.isRare).length;
  if (activeRareCount >= RARE_MONSTER_CONFIG.maxConcurrentPerFloor) return false;

  const chance = floor <= RARE_MONSTER_CONFIG.lowFloorMax
    ? RARE_MONSTER_CONFIG.lowChance
    : floor <= RARE_MONSTER_CONFIG.midFloorMax
      ? RARE_MONSTER_CONFIG.midChance
      : RARE_MONSTER_CONFIG.highChance;

  return Math.random() < chance;
}

// 統一計算怪物血量與攻擊力（指數＋線性複合曲線，確保 1F 需練等才可穩上 3F）
export function calcMonsterStatsForFloor(floor, tpl = {}, { isElite = false, isRare = false } = {}) {
  const rawHp = BALANCE_CONFIG.mobHpBase
    + floor * BALANCE_CONFIG.mobHpLinear
    + Math.pow(floor, BALANCE_CONFIG.mobHpPowExp) * BALANCE_CONFIG.mobHpPowMult;

  const rawPow = BALANCE_CONFIG.mobAtkBase
    + floor * BALANCE_CONFIG.mobAtkLinear
    + Math.pow(floor, BALANCE_CONFIG.mobAtkPowExp) * BALANCE_CONFIG.mobAtkPowMult;

  let hpMult = tpl.hpMult || 1;
  let atkMult = tpl.atkMult || 1;
  let rareMult = 1;

  if (isRare) {
    rareMult = calcRareStatMult(floor);
    hpMult *= rareMult;
    atkMult *= rareMult;
  } else if (isElite) {
    hpMult *= BALANCE_CONFIG.eliteHpMult;
    atkMult *= BALANCE_CONFIG.eliteAtkMult;
  }

  return {
    hp: Math.max(12, Math.round(rawHp * hpMult)),
    power: Math.max(5, Math.round(rawPow * atkMult)),
    rareMult
  };
}

// 每層寶箱數量：30% 無寶箱、52% 1個、18% 2個
export function rollChestCountForFloor(floor) {
  if (floor % 5 === 0) return 0;
  const r = Math.random();
  if (r < 0.30) return 0;
  if (r < 0.82) return 1;
  return 2;
}

// 寶箱外殼階級
export function rollChestTierForFloor(floor) {
  const r = Math.random();
  if (floor <= 9) {
    return r < 0.12 ? 'silver' : 'wood';
  }
  if (floor <= 24) {
    if (r < 0.04) return 'gold';
    if (r < 0.28) return 'silver';
    return 'wood';
  }
  if (floor <= 49) {
    if (r < 0.08) return 'gold';
    if (r < 0.40) return 'silver';
    return 'wood';
  }
  if (r < 0.14) return 'gold';
  if (r < 0.52) return 'silver';
  return 'wood';
}

// 裝備品質生成（支援 rare_mob 5 倍高階寶物權重，並保留合理樓層硬上限）
export function rollBalancedRarity(floor, source = 'mob', luk = 10) {
  const lukBonus = Math.min(0.06, luk * 0.0012);
  const r = Math.random();
  let rarity = 'white';

  if (source === 'rare_mob') {
    // 變異稀有怪專屬：高級寶物機率 5 倍大爆發（最低必出綠／藍裝以上）
    const boost = RARE_MONSTER_CONFIG.highTierLootMult || 5.0;
    const floorFactor = Math.min(0.08, floor * 0.001);
    const goldCut = Math.min(0.42, (0.012 + floorFactor * 0.35 + lukBonus * 0.4) * boost);
    const purpleCut = Math.min(0.78, goldCut + (0.055 + floorFactor * 0.6) * boost);
    const blueCut = Math.min(0.96, purpleCut + 0.28);
    rarity = r < goldCut ? 'gold' : r < purpleCut ? 'purple' : r < blueCut ? 'blue' : 'green';
  } else if (source === 'boss' || source === 'gold_chest') {
    const legCut = 0.08 + Math.min(0.12, floor * 0.0018) + lukBonus * 0.4;
    const epiCut = legCut + 0.32;
    rarity = r < legCut ? 'gold' : r < epiCut ? 'purple' : r < 0.78 ? 'blue' : 'green';
  } else if (source === 'silver_chest') {
    rarity = r < 0.03 + lukBonus * 0.3 ? 'gold'
      : r < 0.18 ? 'purple'
      : r < 0.55 ? 'blue' : 'green';
  } else if (source === 'shop') {
    rarity = r < 0.04 ? 'gold' : r < 0.15 ? 'purple' : r < 0.42 ? 'blue' : r < 0.76 ? 'green' : 'white';
  } else {
    const floorFactor = Math.min(0.08, floor * 0.001);
    rarity = r < 0.005 + floorFactor * 0.25 ? 'gold'
      : r < 0.035 + floorFactor * 0.6 ? 'purple'
      : r < 0.15 + floorFactor ? 'blue'
      : r < 0.45 ? 'green' : 'white';
  }

  // ===== 樓層硬鎖 (Hard Floor Cap) =====
  if (floor <= 9) {
    if (source === 'rare_mob') {
      // 1F–9F 若幸運擊殺 0.5% 變異稀有怪：最高可破例獲得紫裝驚喜，金裝則轉為頂階紫／藍裝
      if (rarity === 'gold') rarity = Math.random() < 0.45 ? 'purple' : 'blue';
    } else if (rarity === 'gold' || rarity === 'purple') {
      rarity = Math.random() < 0.35 ? 'blue' : 'green';
    }
  } else if (floor <= 24) {
    if (rarity === 'gold') {
      const allowSpecialGold = (floor === 20 && source === 'boss' && Math.random() < 0.18)
        || (source === 'rare_mob' && Math.random() < 0.25);
      if (!allowSpecialGold) rarity = 'purple';
    }
  }

  return rarity;
}
