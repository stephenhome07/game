// src/atbBattle.js — 2倍極速戰鬥 ＋ 非戰鬥0.24秒流暢跑圖(兼容多人) ＋ 稀有怪再生警報 ＋ 三階充能飛行特效連動 ＋ BOSS反擊破盾
import { BOSSES, getMobsForFloor } from './gameData.js';
import {
  DUNGEON_MAP_CONFIG, SPEED_CONFIG, BALANCE_CONFIG,
  rollIsRareForFloor, calcMonsterStatsForFloor
} from './lootBalance.js';

const MAX_ORBS = 3;
const WRONG_CHARGE_CD_MS = 60000; // 答錯罰 1 分鐘 (60000ms) 充能冷卻
const BOSS_STUN_MS = 5000;        // 破盾成功暈眩 BOSS 5 秒

let hooks = null;
let rafId = null;
let lastTs = 0;
let inAtbExec = false;
let keyBound = false;

export const atbState = {
  progressMs: 1080,
  requiredMs: 950,
  orbs: 1,
  maxOrbs: MAX_ORBS,
  chargeCooldownUntil: 0,
  monsterAccumMs: 0,
  respawnAccumMs: 0,
  nextBossUltAt: 0,
  bossUltWarning: false,
  inCombatZone: false,
  queuedAction: null,
  lastFloor: null
};

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function calcAtbRequiredMs(agi = 10) {
  return Math.round(
    Math.max(
      SPEED_CONFIG.minAtbMs,
      SPEED_CONFIG.baseAtbMs / (1 + Math.max(0, agi) * SPEED_CONFIG.agiFactor)
    )
  );
}

// 檢查玩家周圍警戒範圍（預設 4 格）內是否有存活怪物（兼容單人與日後多人各自判定）
export function isPlayerInCombatZone(dungeon = hooks?.state?.dungeon) {
  if (!dungeon || !Array.isArray(dungeon.enemies) || !dungeon.enemies.length) return false;
  const r = SPEED_CONFIG.combatAlertRadius || 4;
  const px = dungeon.player.x;
  const py = dungeon.player.y;
  return dungeon.enemies.some(
    (e) => e.hp > 0 && Math.max(Math.abs(e.x - px), Math.abs(e.y - py)) <= r
  );
}

function isModalOpen() {
  const ml = document.getElementById('modalLayer');
  return Boolean(ml && !ml.classList.contains('hidden'));
}

function isDungeonActive() {
  const dv = document.getElementById('dungeonView');
  return Boolean(hooks?.state?.dungeon && dv && !dv.classList.contains('hidden'));
}

// 免改 app.js：呼叫原生 askQuiz 後自動注入「反擊BOSS / 充能答題」標題與自訂秒數
function openAtbQuiz(kind, onCorrect, onWrong, { titleLabel = '', durationMs = 12000 } = {}) {
  if (!hooks?.askQuiz) return;
  hooks.askQuiz(kind, onCorrect, onWrong);

  const subEl = document.getElementById('quizSubject');
  if (subEl && titleLabel) {
    subEl.textContent = `${titleLabel} ｜ ${subEl.textContent}`;
  }

  const st = hooks.state;
  if (durationMs && durationMs !== 12000 && st?.quizTimerId) {
    clearInterval(st.quizTimerId);
    const startAt = Date.now();
    const timerEl = document.getElementById('quizTimer');
    const barEl = document.getElementById('quizTimerBar');
    if (timerEl) timerEl.textContent = String(Math.ceil(durationMs / 1000));
    if (barEl) barEl.style.width = '100%';

    st.quizTimerId = setInterval(() => {
      if (!st.pending) {
        clearInterval(st.quizTimerId);
        st.quizTimerId = null;
        return;
      }
      const remain = Math.max(0, durationMs - (Date.now() - startAt));
      if (timerEl) timerEl.textContent = String(Math.ceil(remain / 1000));
      if (barEl) barEl.style.width = `${(remain / durationMs) * 100}%`;
      if (remain <= 0) {
        clearInterval(st.quizTimerId);
        st.quizTimerId = null;
        const pending = st.pending;
        st.pending = null;
        if (pending) {
          const rec = st.player?.rpg?.statsRecord;
          if (rec) rec.quizTotal = (rec.quizTotal || 0) + 1;
          const expTxt = st.lang === 'zh' ? (pending.q?.exp_zh || '') : (pending.q?.exp_en || pending.q?.exp_zh || '');
          hooks.showToast?.(hooks.tx(`⏰ 逾時未答！${expTxt}`, `⏰ Time up! ${expTxt}`), 'bad');
          document.getElementById('modalLayer')?.classList.add('hidden');
          document.getElementById('quizModal')?.classList.add('hidden');
          pending.onWrong?.();
        }
      }
    }, 100);
  }
}

export function initAtbBattle(cb) {
  hooks = cb;
  if (!keyBound) {
    keyBound = true;
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        triggerChargeOrbQuiz();
      }
    });
  }
  if (!rafId) {
    lastTs = performance.now();
    rafId = requestAnimationFrame(loopAtb);
  }
}

export function resetAtbForNewFloor(isNewRun = false) {
  const st = hooks?.stats ? hooks.stats() : { agi: 10 };
  atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);
  atbState.progressMs = atbState.requiredMs;
  atbState.monsterAccumMs = 0;
  atbState.respawnAccumMs = 0;
  atbState.queuedAction = null;
  if (isNewRun) {
    atbState.orbs = 1;
    atbState.chargeCooldownUntil = 0;
  }
  const d = hooks?.state?.dungeon;
  if (d) {
    d.bossStunUntil = 0;
    atbState.lastFloor = d.floor;
    atbState.inCombatZone = isPlayerInCombatZone(d);
    atbState.nextBossUltAt = (d.floor % 5 === 0)
      ? performance.now() + 10000 + Math.random() * 4500
      : 0;
  }
}

// 回傳消耗前的能量珠階數：0 = 無珠, 1 = 翠綠(1.25x), 2 = 紫電(1.50x), 3 = 金紅極限(1.85x + CD-1)
export function consumeResonanceOrb() {
  if (atbState.orbs > 0) {
    const tierUsed = atbState.orbs;
    atbState.orbs--;
    hooks?.onHudUpdate?.();
    return tierUsed;
  }
  return 0;
}

export function triggerChargeOrbQuiz() {
  if (!hooks || !isDungeonActive() || isModalOpen()) return;
  const { tx, showToast, log, floatText, state } = hooks;
  const now = performance.now();

  if (atbState.orbs >= MAX_ORBS) {
    showToast(tx('👑 理科能量珠已達三階極限 (3/3｜技能 1.85x + CD-1)！直接施放技能即可！', 'Resonance Orbs MAX (3/3 | 1.85x DMG)!'), 'good');
    return;
  }
  if (now < atbState.chargeCooldownUntil) {
    const sec = Math.ceil((atbState.chargeCooldownUntil - now) / 1000);
    showToast(tx(`🔒 充能冷卻中！請等 ${sec} 秒後再試。`, `Charge on cooldown (${sec}s)!`), 'bad');
    return;
  }

  openAtbQuiz(
    'charge',
    () => {
      atbState.orbs = Math.min(MAX_ORBS, atbState.orbs + 1);
      const tierLabel = atbState.orbs === 3
        ? '👑三階極限 ×1.85'
        : atbState.orbs === 2
          ? '🔥二階超載 ×1.50'
          : '⚡一階共鳴 ×1.25';
      const tierColor = atbState.orbs === 3 ? '#fde047' : atbState.orbs === 2 ? '#e879f9' : '#34d399';
      const px = state.dungeon?.player?.x || 0;
      const py = state.dungeon?.player?.y || 0;

      floatText(px, py, `⚛️ ${tierLabel}`, 'crit', tierColor);
      log(tx(
        `⚡ 充能成功！能量注入技能槽 ➔【${tierLabel}】（目前 ${atbState.orbs}/${MAX_ORBS} 珠）！`,
        `Charged Orb (${atbState.orbs}/${MAX_ORBS} -> ${tierLabel})!`
      ), 'gold');

      hooks.onHudUpdate?.();

      // 觸發由角色飛向右下角技能格的能量流光特效
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('hoyu:charge-orb-success', {
          detail: { orbs: atbState.orbs }
        }));
      });
    },
    () => {
      atbState.chargeCooldownUntil = performance.now() + WRONG_CHARGE_CD_MS;
      showToast(tx('❌ 充能答錯！不加能量珠，充能進入 60 秒冷卻！', '❌ Wrong! 60s charge cooldown!'), 'bad');
      log(tx('🔒 充能失敗，理科共鳴器過熱冷卻 60 秒！', 'Charge failed! 60s cooldown.'), 'bad');
      hooks.onHudUpdate?.();
    },
    { titleLabel: tx('⚡ 充能答題', '⚡ Charge Orb'), durationMs: 12000 }
  );
}

export function performAtbAction(type, execFn) {
  if (!hooks || !isDungeonActive() || isModalOpen()) return;
  if (inAtbExec) {
    execFn();
    return;
  }

  const d = hooks.state.dungeon;
  const st = hooks.stats();
  atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);

  // 尚未儲滿時支援預輸入排隊（門檻放寬至 45%，連按方向鍵跑圖絲滑不漏鍵）
  if (atbState.progressMs < atbState.requiredMs) {
    if (atbState.progressMs / atbState.requiredMs >= 0.45) {
      atbState.queuedAction = { type, execFn };
    } else {
      hooks.onAtbNotReady?.();
    }
    return;
  }

  const wasOutOfCombat = !isPlayerInCombatZone(d);
  const prevX = d.player.x;
  const prevY = d.player.y;
  const prevEnemyCount = d.enemies.length;
  const prevEnemyHpSum = d.enemies.reduce((s, e) => s + e.hp, 0);
  const prevOpenedChests = (d.chests || []).filter((c) => c.opened).length;
  const prevMp = hooks.state.player.rpg.mp;
  const prevShield = hooks.state.player.rpg.shield || 0;

  inAtbExec = true;
  try {
    execFn();
  } finally {
    inAtbExec = false;
  }

  const curD = hooks.state.dungeon;
  if (!curD) return;
  const floorChanged = curD !== d;
  const moved = curD.player.x !== prevX || curD.player.y !== prevY;
  const combatHappened = curD.enemies.length !== prevEnemyCount
    || curD.enemies.reduce((s, e) => s + e.hp, 0) !== prevEnemyHpSum
    || hooks.state.player.rpg.mp !== prevMp
    || (hooks.state.player.rpg.shield || 0) !== prevShield;
  const chestOpened = (curD.chests || []).filter((c) => c.opened).length !== prevOpenedChests;
  const nowInCombat = isPlayerInCombatZone(curD);
  atbState.inCombatZone = nowInCombat;

  if (floorChanged) {
    resetAtbForNewFloor(false);
  } else if (combatHappened || chestOpened || type === 'wait') {
    // 攻擊、施放技能、開寶箱或原地待機：消耗完整 100% ATB
    atbState.progressMs = 0;
    atbState.queuedAction = null;
  } else if (moved) {
    // 純移動：若移動前後均不在怪物 4 格警戒圈內，僅消耗 25% ATB（約 0.24 秒即可連走下一步！）
    if (wasOutOfCombat && !nowInCombat) {
      const fastCost = Math.max(0.1, Math.min(1, SPEED_CONFIG.outOfCombatMoveCost ?? 0.25));
      atbState.progressMs = Math.round(atbState.requiredMs * (1 - fastCost));
    } else {
      atbState.progressMs = 0;
    }
    atbState.queuedAction = null;
  }
  hooks.onHudUpdate?.();
}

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

  const isRare = rollIsRareForFloor(d.floor, d.enemies);
  const isElite = !isRare && d.floor >= BALANCE_CONFIG.eliteMinFloor && Math.random() < BALANCE_CONFIG.eliteChance;
  const lv = Math.max(1, d.floor + rand(3) - 1 + (isRare ? 4 : (isElite ? 2 : 0)));
  const calc = calcMonsterStatsForFloor(d.floor, tpl, { isElite, isRare });

  const spawned = {
    id: `mob_re_${d.floor}_${Date.now()}_${rand(999)}`,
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

  d.enemies.push(spawned);

  if (isRare) {
    hooks.onRareMonsterSpawn?.(spawned);
  } else {
    hooks.log?.(hooks.tx('👾 迷宮深處傳來動靜，新的怪物現身了…', '👾 A new monster emerged in the distance...'));
  }
}

function triggerBossUltimateCounter() {
  const { state, tx, log, showToast, floatText, dealDamage, flashStage, settleRun, renderAll, renderDungeon } = hooks;
  const d = state.dungeon;
  if (!d || d.floor % 5 !== 0 || d.bossDefeated) return;
  const boss = d.enemies.find((e) => e.isBoss) || d.enemies[0];
  if (!boss || boss.hp <= 0) return;

  const bossCfg = BOSSES[Math.min(BOSSES.length - 1, Math.floor(d.floor / 5) - 1)] || {};
  const bossName = tx(boss.nameZh || bossCfg.nameZh || boss.name, boss.nameEn || bossCfg.nameEn || boss.name);
  const gimmickName = boss.gimmick || bossCfg.gimmick || tx('毀滅共鳴波', 'Resonance Blast');

  flashStage?.('crit');
  showToast(tx(`⚠️ ${bossName} 正在蓄力施放【${gimmickName}】！限時 15 秒破盾！`, `⚠️ ${bossName} charging [${gimmickName}]! 15s to counter!`), 'bad');

  openAtbQuiz(
    'boss_counter',
    () => {
      const st = hooks.stats();
      d.bossStunUntil = performance.now() + BOSS_STUN_MS;
      atbState.progressMs = atbState.requiredMs;
      atbState.nextBossUltAt = performance.now() + BOSS_STUN_MS + 10500 + Math.random() * 4500;

      const counterDmg = Math.max(10, Math.round(Math.max(st.phyAtk || 20, st.magAtk || 20) * 1.65));
      if (boss.hp > 0) {
        dealDamage(boss, counterDmg, tx('⚡破盾反擊', '⚡Shield Break'));
      }
      floatText(boss.x, boss.y, tx('💫 破盾暈眩5秒！', '💫 STUNNED 5s!'), 'crit', '#fde047');
      log(tx(`🛡️ 反擊成功！完美破解【${gimmickName}】，${bossName} 陷入 5 秒暈眩（期間受傷+25%）！`, `🛡️ Countered [${gimmickName}]! Boss stunned for 5s!`), 'gold');
      showToast(tx('⚡ 破盾成功！BOSS 暈眩 5 秒任打！', '⚡ Boss Stunned for 5s! Attack now!'), 'good');
      renderAll();
      renderDungeon();
      hooks.onHudUpdate?.();
    },
    () => {
      const st = hooks.stats();
      const p = state.player.rpg;
      atbState.nextBossUltAt = performance.now() + 10500 + Math.random() * 4500;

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

  if (hooks) {
    hooks.onFrameTick?.(now);

    if (isDungeonActive()) {
      const d = hooks.state.dungeon;
      if (atbState.lastFloor !== d.floor) {
        resetAtbForNewFloor(false);
      }

      if (!isModalOpen()) {
        const st = hooks.stats();
        atbState.requiredMs = calcAtbRequiredMs(st.agi || 10);
        atbState.inCombatZone = isPlayerInCombatZone(d);

        if (atbState.progressMs < atbState.requiredMs) {
          atbState.progressMs = Math.min(atbState.requiredMs, atbState.progressMs + dt);
        }
        if (atbState.progressMs >= atbState.requiredMs && atbState.queuedAction) {
          const act = atbState.queuedAction;
          atbState.queuedAction = null;
          performAtbAction(act.type, act.execFn);
        }

        const isBossFloor = d.floor % 5 === 0;
        const bossStunned = isBossFloor && d.bossStunUntil && now < d.bossStunUntil;
        if (!bossStunned) {
          const tickInterval = isBossFloor ? SPEED_CONFIG.bossTickMs : SPEED_CONFIG.monsterTickMs;
          atbState.monsterAccumMs += dt;
          if (atbState.monsterAccumMs >= tickInterval) {
            atbState.monsterAccumMs %= tickInterval;
            hooks.enemyTurn?.(true);
            hooks.renderAll?.();
            hooks.renderDungeon?.();
          }
        }

        if (!isBossFloor) {
          atbState.respawnAccumMs += dt;
          if (atbState.respawnAccumMs >= DUNGEON_MAP_CONFIG.respawnIntervalMs) {
            atbState.respawnAccumMs = 0;
            tryRespawnMonster();
          }
        }

        if (isBossFloor && !d.bossDefeated && d.enemies.length > 0 && !bossStunned) {
          if (!atbState.nextBossUltAt) {
            atbState.nextBossUltAt = now + 11000;
          }
          atbState.bossUltWarning = (atbState.nextBossUltAt - now <= 2800 && atbState.nextBossUltAt > now);
          if (now >= atbState.nextBossUltAt) {
            atbState.bossUltWarning = false;
            triggerBossUltimateCounter();
          }
        } else {
          atbState.bossUltWarning = false;
        }
      }
    }
  }

  rafId = requestAnimationFrame(loopAtb);
}
