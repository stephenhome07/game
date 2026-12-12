// src/lootBalance.js — 迷宮尺寸擴大、寶箱稀少化與樓層裝備品質硬上限 (Floor Cap)

export const DUNGEON_MAP_CONFIG = {
  normalSize: 39,      // 原為 27，擴大至 39x39 方便走位與日後 3 人組隊
  bossSize: 19,        // 原為 15，擴大至 19x19 方便拉打 BOSS
  targetRooms: 13,     // 原為 8，增加房間數
  roomAttempts: 90,
  maxActiveMobs: 9,    // 場上怪物數量上限（低於此數會慢慢再生）
  respawnIntervalMs: 22000 // 每 22 秒在遠離玩家處再生 1 隻怪
};

// 每層寶箱數量：30% 無寶箱、52% 1個、18% 2個（不再滿地寶箱）
export function rollChestCountForFloor(floor) {
  if (floor % 5 === 0) return 0; // BOSS 層不擺普通寶箱
  const r = Math.random();
  if (r < 0.30) return 0;
  if (r < 0.82) return 1;
  return 2;
}

// 寶箱外殼階級（1F-9F 絕不出黃金箱；銀箱亦大幅收緊）
export function rollChestTierForFloor(floor) {
  const r = Math.random();
  if (floor <= 9) {
    return r < 0.12 ? 'silver' : 'wood'; // 1-9F: 88% 木箱, 12% 銀箱, 0% 金箱
  }
  if (floor <= 24) {
    if (r < 0.04) return 'gold';         // 10-24F: 4% 金箱, 24% 銀箱, 72% 木箱
    if (r < 0.28) return 'silver';
    return 'wood';
  }
  if (floor <= 49) {
    if (r < 0.08) return 'gold';         // 25-49F: 8% 金箱, 32% 銀箱, 60% 木箱
    if (r < 0.40) return 'silver';
    return 'wood';
  }
  // 50F+ 深淵區
  if (r < 0.14) return 'gold';
  if (r < 0.52) return 'silver';
  return 'wood';
}

// 裝備品質生成（嚴格套用樓層上限 Floor Cap）
export function rollBalancedRarity(floor, source = 'mob', luk = 10) {
  const lukBonus = Math.min(0.06, luk * 0.0012);
  const r = Math.random();
  let rarity = 'white';

  if (source === 'boss' || source === 'gold_chest') {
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
    // 普通小怪掉落
    const floorFactor = Math.min(0.08, floor * 0.001);
    rarity = r < 0.005 + floorFactor * 0.25 ? 'gold'
      : r < 0.035 + floorFactor * 0.6 ? 'purple'
      : r < 0.15 + floorFactor ? 'blue'
      : r < 0.45 ? 'green' : 'white';
  }

  // ===== 嚴格樓層硬鎖 (Hard Floor Cap) =====
  if (floor <= 9) {
    // 1F–9F：最高只出藍裝（金、紫一律降階為藍或綠）
    if (rarity === 'gold' || rarity === 'purple') {
      rarity = Math.random() < 0.35 ? 'blue' : 'green';
    }
  } else if (floor <= 24) {
    // 10F–24F：最高紫裝（僅 20F BOSS 保留極低 2% 金裝驚喜）
    if (rarity === 'gold') {
      const allowRare20Boss = (floor === 20 && source === 'boss' && Math.random() < 0.18);
      if (!allowRare20Boss) rarity = 'purple';
    }
  }

  return rarity;
}
