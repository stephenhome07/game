// src/atbBattle.js — FF7 式 ATB 行動條、3 格理科能量珠(答錯罰1分鐘)、怪物慢速再生與 BOSS 15秒反擊破盾
import { BOSSES, ITEMS, getMobsForFloor } from './gameData.js';
import { DUNGEON_MAP_CONFIG } from './lootBalance.js';

const MAX_ORBS = 3;
const WRONG_CHARGE_CD_MS = 60000; // 答錯罰 1 分鐘 (60,000ms) 充能冷卻
const MONSTER_TICK_MS = 2000;     // 普通怪物每 2.0 秒一動
const BOSS_TICK_MS = 1650;        // BOSS 每 1.65 秒一動
const BOSS_STUN_MS = 5000;        // 破盾成功暈眩 BOSS 5 秒

let hooks = null;
let rafId = null;
let lastTs = 0;

export const atbState = {
  progressMs: 2400,
  requiredMs: 2100,
  orbs: 0,
  maxOrbs: MAX_ORBS,
  chargeCooldownUntil: 0,
  monsterAccumMs: 0,
  respawnAccumMs: 0,
  nextBossUltAt: 0,
  bossUltWarning: false,
  queuedAction: null,
  lastFloor: null
};

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function calcAtbRequiredMs(agi = 10) {
  // AGI=10 -> ~2.14s；AGI=45 -> ~1.56s；最快封頂 1.20s
  return Math.round(Math.max(1200, 2400 / (1 + Math.max(0, agi) * 0.012)));
}

function isModalOpen() {
  const ml = document.getElementById('modalLayer');
  return Boolean(ml && !ml.classList.contains('hidden'));
}

function isDungeonActive() {
  const dv = document.getElementById('dungeonView');
  return Boolean(hooks?.state?.dungeon && dv && !dv.classList.contains('hidden'));
}

export function initAtbBattle(cb) {
  hooks = cb;
  if (hooks?.state) hooks.state.atbMode = true;
  if (!rafId) {
    lastTs = performance.now();
    rafId = requestAnimationFrame(loopAtb);
  }
}

export function resetAtbForNewFloor(isNewRun = false) {
  const st = hooks?.stats ? hooks.stats() : { agi: 10 };
  atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);
  atbState.progressMs = atbState.requiredMs; // 入場滿 Bar 可即刻行第一步
  atbState.monsterAccumMs = 0;
  atbState.respawnAccumMs = 0;
  atbState.queuedAction = null;
  if (isNewRun) {
    atbState.orbs = 1; // 開局送 1 粒能量珠體驗爽感
    atbState.chargeCooldownUntil = 0;
  }
  const d = hooks?.state?.dungeon;
  if (d) {
    d.bossStunUntil = 0;
    atbState.lastFloor = d.floor;
    if (d.floor % 5 === 0) {
      // BOSS 每 12~18 秒（落於 10~20 秒區間）出一次大招
      atbState.nextBossUltAt = performance.now() + 12000 + Math.random() * 6000;
    } else {
      atbState.nextBossUltAt = 0;
    }
  }
}

// 供技能施放時自動呼叫：有珠扣 1 粒瞬發 100% 滿力；無珠返回 false 出基礎威力
export function consumeResonanceOrb() {
  if (atbState.orbs > 0) {
    atbState.orbs--;
    hooks?.onHudUpdate?.();
    return true;
  }
  return false;
}

// 玩家點擊「⚡ 充能」主動答題儲珠
export function triggerChargeOrbQuiz() {
  if (!hooks || !isDungeonActive() || isModalOpen()) return;
  const { tx, showToast, askQuiz, log, floatText, state } = hooks;
  const now = performance.now();

  if (atbState.orbs >= MAX_ORBS) {
    showToast(tx('⚛️ 理科能量珠已儲滿 (3/3)！直接施放技能即可！', 'Resonance Orbs full (3/3)!'), 'good');
    return;
  }
  if (now < atbState.chargeCooldownUntil) {
    const sec = Math.ceil((atbState.chargeCooldownUntil - now) / 1000);
    showToast(tx(`🔒 充能冷卻中！請等 ${sec} 秒後再試。`, `Charge on cooldown (${sec}s)!`), 'bad');
    return;
  }

  askQuiz(
    'charge',
    () => {
      atbState.orbs = Math.min(MAX_ORBS, atbState.orbs + 1);
      const px = state.dungeon?.player?.x || 0;
      const py = state.dungeon?.player?.y || 0;
      floatText(px, py, `⚛️ 能量珠 ${atbState.orbs}/${MAX_ORBS}`, 'heal', '#c084fc');
      log(tx(`⚡ 充能成功！獲得 1 粒理科能量珠（目前 ${atbState.orbs}/${MAX_ORBS}）！`, `Charged 1 Orb (${atbState.orbs}/${MAX_ORBS})!`), 'gold');
      hooks.onHudUpdate?.();
    },
    () => {
      atbState.chargeCooldownUntil = performance.now() + WRONG_CHARGE_CD_MS;
      showToast(tx('❌ 充能答錯！不加能量珠，充能進入 60 秒冷卻！', '❌ Wrong! 60s charge cooldown!'), 'bad');
      log(tx('🔒 充能失敗，理科共鳴器過熱冷卻 60 秒！', 'Charge failed! 60s cooldown.'), 'bad');
      hooks.onHudUpdate?.();
    },
    {
      titleLabel: tx('⚡ 充能答題', '⚡ Charge Orb'),
      durationMs: 12000
    }
  );
}

// 包裝玩家所有需要消耗 ATB 行動條的動作（移動、普攻、技能）
export function performAtbAction(type, execFn) {
  if (!hooks || !isDungeonActive() || isModalOpen()) return;
  const d = hooks.state.dungeon;
  const st = hooks.stats();
  atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);

  if (atbState.progressMs < atbState.requiredMs) {
    // 差少少滿 Bar (≥65%) 允許預輸入緩衝，滿 Bar 瞬間自動執行
    if (atbState.progressMs / atbState.requiredMs >= 0.65) {
      atbState.queuedAction = { type, execFn };
    } else {
      hooks.onAtbNotReady?.();
    }
    return;
  }

  const prevX = d.player.x, prevY = d.player.y;
  const prevEnemyCount = d.enemies.length;
  const prevEnemyHpSum = d.enemies.reduce((s, e) => s + e.hp, 0);
  const prevOpenedChests = (d.chests || []).filter((c) => c.opened).length;
  const prevMp = hooks.state.player.rpg.mp;

  execFn();

  // 檢查是否真正發生有效行動（撞牆不浪費 ATB 條！）
  const curD = hooks.state.dungeon;
  if (!curD) return;
  const floorChanged = curD !== d;
  const moved = curD.player.x !== prevX || curD.player.y !== prevY;
  const combatHappened = curD.enemies.length !== prevEnemyCount ||
    curD.enemies.reduce((s, e) => s + e.hp, 0) !== prevEnemyHpSum ||
    hooks.state.player.rpg.mp !== prevMp;
  const chestOpened = (curD.chests || []).filter((c) => c.opened).length !== prevOpenedChests;

  if (floorChanged) {
    resetAtbForNewFloor(false);
  } else if (type === 'wait' || moved || combatHappened || chestOpened) {
    atbState.progressMs = 0;
    atbState.queuedAction = null;
    hooks.updateCooldowns?.();
  }
  hooks.onHudUpdate?.();
}

// 非 BOSS 樓層：在遠離玩家 ≥9 格的房間慢慢再生怪物
function tryRespawnMonster() {
  const d = hooks?.state?.dungeon;
  if (!d || d.floor % 5 === 0) return;
  if (d.enemies.length >= DUNGEON_MAP_CONFIG.maxActiveMobs) return;

  const farRooms = (d.rooms || []).filter((rm) => {
    const dist = Math.abs(rm.cx - d.player.x) + Math.abs(rm.cy - d.player.y);
    return dist >= 9;
  });
  if (!farRooms.length) return;

  const rm = pick(farRooms);
  const mx = rm.x + rand(rm.w);
  const my = rm.y + rand(rm.h);
  if (d.grid[my]?.[mx] !== 1) return;
  if (Math.abs(mx - d.player.x) + Math.abs(my - d.player.y) < 9) return;
  if (d.enemies.some((e) => e.x === mx && e.y === my)) return;
  if ((d.chests || []).some((c) => !c.opened && c.x === mx && c.y === my)) return;

  const pool = getMobsForFloor(d.floor);
  if (!pool?.length) return;
  const tpl = pick(pool);
  const isElite = d.floor >= 4 && Math.random() < 0.10;
  const lv = Math.max(1, d.floor + rand(3) - 1 + (isElite ? 2 : 0));
  const baseHp = Math.round((26 + d.floor * 11) * (tpl.hpMult || 1) * (isElite ? 1.45 : 1));
  const basePow = Math.round((10 + d.floor * 2.5) * (tpl.atkMult || 1) * (isElite ? 1.2 : 1));

  d.enemies.push({
    id: `mob_re_${d.floor}_${Date.now()}_${rand(999)}`,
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

  hooks.log?.(hooks.tx('👾 迷宮深處傳來騷動，新的怪物現身了…', '👾 A new monster emerged in the distance...'));
}

// BOSS 每 12~18 秒發動全屏蓄力大招 -> 15 秒倒數答題破盾
function triggerBossUltimateCounter(now) {
  const { state, tx, askQuiz, log, showToast, floatText, dealDamage, flashStage, settleRun, renderAll, renderDungeon } = hooks;
  const d = state.dungeon;
  if (!d || d.floor % 5 !== 0 || d.bossDefeated) return;
  const boss = d.enemies.find((e) => e.isBoss) || d.enemies[0];
  if (!boss || boss.hp <= 0) return;

  const bossCfg = BOSSES[Math.min(BOSSES.length - 1, Math.floor(d.floor / 5) - 1)] || {};
  const bossName = tx(boss.nameZh || bossCfg.nameZh || boss.name, boss.nameEn || bossCfg.nameEn || boss.name);
  const gimmickName = boss.gimmick || bossCfg.gimmick || tx('毀滅共鳴波', 'Resonance Blast');

  flashStage?.('crit');
  showToast(tx(`⚠️ ${bossName} 正在蓄力施放【${gimmickName}】！限時 15 秒破盾！`, `⚠️ ${bossName} charging [${gimmickName}]! 15s to counter!`), 'bad');

  askQuiz(
    'boss_counter',
    () => {
      // 答對：斷招破盾 ＋ 反擊傷害 ＋ BOSS 暈眩 5 秒 ＋ 補滿玩家 ATB
      const st = hooks.stats();
      d.bossStunUntil = performance.now() + BOSS_STUN_MS;
      atbState.progressMs = atbState.requiredMs;
      atbState.nextBossUltAt = performance.now() + BOSS_STUN_MS + 12000 + Math.random() * 6000;

      const counterDmg = Math.max(10, Math.round(Math.max(st.phyAtk || 20, st.magAtk || 20) * 1.65));
      if (boss.hp > 0) {
        dealDamage(boss, counterDmg, tx('⚡破盾反擊', '⚡Shield Break'));
      }
      floatText(boss.x, boss.y, tx('💫 破盾暈眩 5秒！', '💫 STUNNED 5s!'), 'crit', '#fde047');
      log(tx(`🛡️ 反擊成功！完美破解【${gimmickName}】，${bossName} 陷入 5 秒暈眩（期間受傷 +25%）！`, `🛡️ Countered [${gimmickName}]! Boss stunned for 5s!`), 'gold');
      showToast(tx('⚡ 破盾成功！BOSS 暈眩 5 秒任打！', '⚡ Boss Stunned for 5s! Attack now!'), 'good');
      renderAll();
      renderDungeon();
      hooks.onHudUpdate?.();
    },
    () => {
      // 答錯或逾時：護盾破裂，承受 BOSS 大招傷害
      const st = hooks.stats();
      const p = state.player.rpg;
      atbState.nextBossUltAt = performance.now() + 12000 + Math.random() * 6000;

      let ultDmg = Math.max(12, Math.round(st.maxHp * 0.36));
      if (p.shield > 0) {
        const absorbed = Math.min(p.shield, ultDmg);
        p.shield -= absorbed;
        ultDmg -= absorbed;
      }
      p.hp = (p.hp ?? st.maxHp) - ultDmg;
      flashStage?.('hit');
      floatText(d.player.x, d.player.y, `💥 -${ultDmg}`, 'crit', '#ff4f79');
      log(tx(`💥 破盾失敗！【${bossName}】釋放「${gimmickName}」造成 ${ultDmg} 點重創！`, `💥 Counter failed! Took ${ultDmg} ultimate DMG!`), 'bad');

      if (p.hp <= 0) {
        const crossIdx = (p.belt || []).findIndex((x) => x.kind === 'item' && x.type === 'revive' && x.qty > 0);
        if (crossIdx >= 0) {
          p.belt[crossIdx].qty--;
          if (p.belt[crossIdx].qty <= 0) p.belt.splice(crossIdx, 1);
          p.hp = Math.round(st.maxHp * 0.6);
          p.mp = Math.round(st.maxMp * 0.6);
          log(tx('✚ 復活十字架發動！回復 60% HP/MP 繼續戰鬥！', '✚ Revive Cross activated!'), 'gold');
          hooks.renderBelt?.();
        } else {
          p.hp = 0;
          settleRun?.(true);
          return;
        }
      }
      renderAll();
      renderDungeon();
      hooks.onHudUpdate?.();
    },
    {
      titleLabel: tx(`🛡️ 反擊：${bossName} 的【${gimmickName}】`, `🛡️ Counter: ${bossName} [${gimmickName}]`),
      durationMs: 15000
    }
  );
}

function loopAtb(now) {
  const dt = Math.min(120, Math.max(0, now - lastTs));
  lastTs = now;

  if (hooks && isDungeonActive()) {
    const d = hooks.state.dungeon;
    if (atbState.lastFloor !== d.floor) {
      resetAtbForNewFloor(false);
    }

    // 彈出問題框或選單時暫停計時，避免答題中途被小怪偷襲致死
    if (!isModalOpen()) {
      const st = hooks.stats();
      atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);

      // 1. 推進玩家 ATB 行動條
      if (atbState.progressMs < atbState.requiredMs) {
        atbState.progressMs = Math.min(atbState.requiredMs, atbState.progressMs + dt);
      }
      if (atbState.progressMs >= atbState.requiredMs && atbState.queuedAction) {
        const act = atbState.queuedAction;
        atbState.queuedAction = null;
        performAtbAction(act.type, act.execFn);
      }

      // 2. 推進怪物定時行動 (BOSS 暈眩期間停止行動)
      const isBossFloor = d.floor % 5 === 0;
      const bossStunned = isBossFloor && d.bossStunUntil && now < d.bossStunUntil;
      if (!bossStunned) {
        const tickInterval = isBossFloor ? BOSS_TICK_MS : MONSTER_TICK_MS;
        atbState.monsterAccumMs += dt;
        if (atbState.monsterAccumMs >= tickInterval) {
          atbState.monsterAccumMs %= tickInterval;
          hooks.enemyTurn?.(true);
          hooks.renderAll?.();
          hooks.renderDungeon?.();
        }
      }

      // 3. 普通樓層慢速再生怪物
      if (!isBossFloor) {
        atbState.respawnAccumMs += dt;
        if (atbState.respawnAccumMs >= DUNGEON_MAP_CONFIG.respawnIntervalMs) {
          atbState.respawnAccumMs = 0;
          tryRespawnMonster();
        }
      }

      // 4. BOSS 大招蓄力觸發檢查（提前 2.5 秒顯示高危預警）
      if (isBossFloor && !d.bossDefeated && d.enemies.length > 0 && !bossStunned) {
        if (!atbState.nextBossUltAt) {
          atbState.nextBossUltAt = now + 13000;
        }
        atbState.bossUltWarning = (atbState.nextBossUltAt - now <= 2800 && atbState.nextBossUltAt > now);
        if (now >= atbState.nextBossUltAt) {
          atbState.bossUltWarning = false;
          triggerBossUltimateCounter(now);
        }
      } else {
        atbState.bossUltWarning = false;
      }
    }

    hooks.onFrameTick?.(now);
  }

  rafId = requestAnimationFrame(loopAtb);
}
