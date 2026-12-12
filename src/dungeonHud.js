// src/dungeonHud.js — 修正完整版：正確掛載至 #dungeonView ＋ 受擊紅霧震屏回饋 ＋ 右側地圖/道具/配點/裝備欄
import { SKILLS } from './gameData.js';
import { toggleMiniMapOverlay } from './visualEngine.js';
import { atbState } from './atbBattle.js';

let hudRefs = null;
let statusExpanded = false;
let activeDrawer = null;
let mounted = false;
let lastSnapshotKey = '';

export function initDungeonHud(refs) {
  hudRefs = refs;
  ensureHudStylesheet();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountDungeonHudDom);
  } else {
    mountDungeonHudDom();
  }
}

function ensureHudStylesheet() {
  if (document.getElementById('hoyuHudOverlayCss')) return;
  const link = document.createElement('link');
  link.id = 'hoyuHudOverlayCss';
  link.rel = 'stylesheet';
  link.href = `./src/hudOverlay.css?v=${Date.now()}`;
  document.head.appendChild(link);
}

// 玩家受擊視覺回饋：邊緣鮮紅血霧 ＋ 鏡頭物理震動 ＋ 狀態膠囊閃紅
export function triggerPlayerHitFeedback(isHeavy = false, isShield = false) {
  const vig = document.getElementById('hudDamageVignette');
  const stage = document.querySelector('#dungeonView .dungeon-stage');
  const pill = document.getElementById('hudStatusPillBtn');

  if (vig) {
    vig.classList.remove('active-blood', 'active-heavy', 'active-shield');
    void vig.offsetWidth;
    vig.classList.add(isShield ? 'active-shield' : (isHeavy ? 'active-heavy' : 'active-blood'));
  }

  if (stage && !isShield) {
    stage.classList.remove('player-hurt-shake', 'player-heavy-shake');
    void stage.offsetWidth;
    stage.classList.add(isHeavy ? 'player-heavy-shake' : 'player-hurt-shake');
  }

  if (pill && !isShield) {
    pill.classList.add('pill-hurt-flash');
    setTimeout(() => pill.classList.remove('pill-hurt-flash'), 320);
  }
}

function mountDungeonHudDom() {
  if (mounted) return;
  const layout = document.getElementById('dungeonView');
  const stage = document.querySelector('#dungeonView .dungeon-stage');
  if (!layout || !stage) return;
  mounted = true;

  // 0. 受擊全屏邊緣紅光血霧層
  const vignette = document.createElement('div');
  vignette.id = 'hudDamageVignette';
  stage.appendChild(vignette);

  // 1. 左上角：收合式 HP/MP/EXP/能量珠 狀態膠囊（預留 3 人隊友位）
  const topCapsule = document.createElement('div');
  topCapsule.id = 'hudTopStatusWrap';
  topCapsule.innerHTML = `
    <button type="button" id="hudStatusPillBtn" class="hud-glass-pill" title="點擊展開/收起詳細狀態">
      <span id="hudPillJob">⚔️</span>
      <span id="hudPillLv" class="hud-pill-lv">1F・LV.1</span>
      <span class="hud-mini-bar hp"><i id="hudPillHpFill"></i><em id="hudPillHpTxt">100%</em></span>
      <span class="hud-mini-bar mp"><i id="hudPillMpFill"></i><em id="hudPillMpTxt">100%</em></span>
      <span id="hudPillOrbs" class="hud-pill-orbs">⚛️ ●○○</span>
      <span id="hudPillCaret">▾</span>
    </button>
    <div id="hudStatusDetailCard" class="hud-status-dropdown hidden">
      <div class="hud-detail-row"><span>❤️ 生命 HP</span><b id="hudDetHp">100 / 100</b></div>
      <div class="hud-detail-row"><span>💧 魔力 MP</span><b id="hudDetMp">30 / 30</b></div>
      <div class="hud-detail-row"><span>⭐ 經驗 EXP</span><b id="hudDetExp">0 / 70</b></div>
      <div class="hud-exp-track"><i id="hudDetExpFill"></i></div>
      <div class="hud-detail-row muted-row"><span id="hudDetAtbInfo">⚡ 行動週期 2.1s</span><span id="hudDetRunLoot">🪙 0 G</span></div>
      <div id="hudCoopPartySlots" class="hud-coop-party hidden"></div>
    </div>
  `;
  stage.appendChild(topCapsule);

  // 2. 畫面下方：FF7 ATB 條 ＋ 半透明雙姆指 Gamepad
  const gamepad = document.createElement('div');
  gamepad.id = 'hudGamepadOverlay';
  gamepad.innerHTML = `
    <div id="hudBossStatusBanner" class="hud-boss-status hidden"></div>

    <div class="hud-atb-center">
      <div class="hud-atb-header">
        <span id="hudAtbLabel">⚡ 行動就緒 READY!</span>
        <span id="hudAtbOrbsLabel">⚛️ ●○○</span>
      </div>
      <div class="hud-atb-track" id="hudAtbTrack">
        <div class="hud-atb-fill ready" id="hudAtbFill"></div>
      </div>
    </div>

    <div class="hud-pad-row">
      <div class="hud-dpad" id="hudDpad">
        <button type="button" class="dpad-btn up" data-dir="up">▲</button>
        <button type="button" class="dpad-btn left" data-dir="left">◀</button>
        <button type="button" class="dpad-btn center" data-dir="wait" title="拾取/原地待機">●</button>
        <button type="button" class="dpad-btn right" data-dir="right">▶</button>
        <button type="button" class="dpad-btn down" data-dir="down">▼</button>
      </div>

      <div class="hud-right-cluster">
        <div class="hud-core-actions">
          <button type="button" id="hudChargeBtn" class="hud-action-btn charge-btn">
            <span class="btn-icon">⚡</span>
            <span id="hudChargeBtnTxt">充能</span>
          </button>
          <button type="button" id="hudMageModeBtn" class="hud-mage-toggle hidden">🔮魔彈</button>
          <button type="button" id="hudAttackBtn" class="hud-action-btn atk-btn">
            <span class="btn-icon">⚔️</span>
            <span>普攻</span>
          </button>
        </div>
        <div class="hud-skills-grid" id="hudSkillsGrid"></div>
      </div>
    </div>
  `;
  stage.appendChild(gamepad);

  // 3. 右方小直行（64px 工具列：道具、配點、裝備、地圖、視角、戰報、回城）
  const rightDock = document.createElement('aside');
  rightDock.id = 'hudRightMiniDock';
  rightDock.innerHTML = `
    <button type="button" class="dock-btn" data-dock="belt">
      <i>🎒</i><span>道具</span><em id="dockBeltBadge" class="dock-badge">0/8</em>
    </button>
    <button type="button" class="dock-btn" data-dock="stat">
      <i>📊</i><span>配點</span><em id="dockStatBadge" class="dock-badge gold hidden">!</em>
    </button>
    <button type="button" class="dock-btn" data-dock="equip">
      <i>🛡️</i><span>裝備</span>
    </button>
    <button type="button" class="dock-btn" data-dock="minimap">
      <i>🗺️</i><span>地圖</span>
    </button>
    <button type="button" class="dock-btn" data-dock="zoom">
      <i>🔍</i><span>視角</span>
    </button>
    <button type="button" class="dock-btn" data-dock="log">
      <i>📜</i><span>戰報</span>
    </button>
    <button type="button" class="dock-btn danger" data-dock="retreat">
      <i>🚪</i><span>回城</span>
    </button>
  `;
  layout.appendChild(rightDock);

  // 浮動道具腰帶與戰報抽屜（直接承載原本的 #beltSlots 與 #battleLog）
  const drawer = document.createElement('div');
  drawer.id = 'hudFloatingDrawer';
  drawer.className = 'hud-floating-drawer hidden';
  drawer.innerHTML = `
    <div class="hud-drawer-head">
      <b id="hudDrawerTitle">🎒 腰帶道具</b>
      <button type="button" id="hudDrawerCloseBtn" class="ghost-button" style="padding:2px 8px">✕</button>
    </div>
    <div id="hudBeltHost" class="hidden"></div>
    <div id="hudLogHost" class="hidden"></div>
  `;
  stage.appendChild(drawer);

  const origBelt = document.getElementById('beltSlots');
  const origLog = document.getElementById('battleLog');
  if (origBelt) document.getElementById('hudBeltHost').appendChild(origBelt);
  if (origLog) document.getElementById('hudLogHost').appendChild(origLog);

  bindHudEvents();
}

function toggleDrawer(kind) {
  const drawer = document.getElementById('hudFloatingDrawer');
  const beltHost = document.getElementById('hudBeltHost');
  const logHost = document.getElementById('hudLogHost');
  const title = document.getElementById('hudDrawerTitle');
  if (!drawer) return;

  if (activeDrawer === kind || !kind) {
    activeDrawer = null;
    drawer.classList.add('hidden');
    return;
  }
  activeDrawer = kind;
  drawer.classList.remove('hidden');
  beltHost.classList.toggle('hidden', kind !== 'belt');
  logHost.classList.toggle('hidden', kind !== 'log');
  title.textContent = kind === 'belt'
    ? hudRefs.tx('🎒 腰帶道具（點擊使用/穿戴）', '🎒 Belt Items')
    : hudRefs.tx('📜 即時戰鬥紀錄', '📜 Battle Log');
}

function bindHudEvents() {
  document.getElementById('hudStatusPillBtn')?.addEventListener('click', () => {
    statusExpanded = !statusExpanded;
    document.getElementById('hudStatusDetailCard')?.classList.toggle('hidden', !statusExpanded);
    const caret = document.getElementById('hudPillCaret');
    if (caret) caret.textContent = statusExpanded ? '▴' : '▾';
    refreshDungeonHudStatic();
  });

  document.getElementById('hudDrawerCloseBtn')?.addEventListener('click', () => toggleDrawer(null));

  document.getElementById('hudBeltHost')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-belt-idx]')) {
      toggleDrawer(null);
    }
  });

  document.getElementById('hudDpad')?.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-dir]');
    if (!btn) return;
    e.preventDefault();
    hudRefs?.onMove?.(btn.dataset.dir);
  });

  document.getElementById('hudAttackBtn')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    hudRefs?.onNormalAttack?.();
  });

  document.getElementById('hudChargeBtn')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    hudRefs?.onChargeOrb?.();
  });

  document.getElementById('hudMageModeBtn')?.addEventListener('click', () => {
    if (!hudRefs?.state) return;
    hudRefs.state.mageAtkMode = hudRefs.state.mageAtkMode === 'melee' ? 'magic' : 'melee';
    refreshDungeonHudStatic();
  });

  document.getElementById('hudSkillsGrid')?.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-hud-skill]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    const sid = btn.dataset.hudSkill;
    if (sid) hudRefs?.onUseSkill?.(sid);
  });

  document.getElementById('hudRightMiniDock')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dock]');
    if (!btn || !hudRefs) return;
    const action = btn.dataset.dock;
    if (action === 'belt') toggleDrawer('belt');
    else if (action === 'log') toggleDrawer('log');
    else if (action === 'minimap') toggleMiniMapOverlay();
    else if (action === 'stat') document.getElementById('quickStat')?.click();
    else if (action === 'equip') document.getElementById('quickEquip')?.click();
    else if (action === 'zoom') {
      if (hudRefs.state?.dungeon) {
        hudRefs.state.dungeon.zoomOut = !hudRefs.state.dungeon.zoomOut;
        hudRefs.renderDungeon?.();
      }
    } else if (action === 'retreat') {
      (document.getElementById('retreatButton') || document.getElementById('townButton'))?.click();
    }
  });
}

export function flashAtbNotReady() {
  const track = document.getElementById('hudAtbTrack');
  if (!track) return;
  track.classList.remove('shake');
  void track.offsetWidth;
  track.classList.add('shake');
}

export function refreshDungeonHudStatic() {
  if (!mounted) mountDungeonHudDom();
  const state = hudRefs?.state;
  if (!state?.player) return;

  const p = state.player.rpg;
  const d = state.dungeon;
  const st = hudRefs.stats();
  const tx = hudRefs.tx;

  const hpPct = Math.max(0, Math.min(100, Math.round(((p.hp ?? st.maxHp) / Math.max(1, st.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round(((p.mp ?? st.maxMp) / Math.max(1, st.maxMp)) * 100)));
  const reqExp = hudRefs.nextExp(p.level);
  const expPct = Math.max(0, Math.min(100, Math.round(((p.exp || 0) / Math.max(1, reqExp)) * 100)));
  const orbDots = '●'.repeat(atbState.orbs) + '○'.repeat(Math.max(0, atbState.maxOrbs - atbState.orbs));

  const elJob = document.getElementById('hudPillJob');
  const elLv = document.getElementById('hudPillLv');
  const elHpFill = document.getElementById('hudPillHpFill');
  const elHpTxt = document.getElementById('hudPillHpTxt');
  const elMpFill = document.getElementById('hudPillMpFill');
  const elMpTxt = document.getElementById('hudPillMpTxt');
  const elOrbs = document.getElementById('hudPillOrbs');

  if (elJob) elJob.textContent = p.job === 'RANGER' ? '🏹' : p.job === 'MAGE' ? '🔮' : '🛡️';
  if (elLv) elLv.textContent = d ? `${d.floor}F・LV.${p.level}` : `LV.${p.level}`;
  if (elHpFill) elHpFill.style.width = `${hpPct}%`;
  if (elHpTxt) elHpTxt.textContent = `${hpPct}%`;
  if (elMpFill) elMpFill.style.width = `${mpPct}%`;
  if (elMpTxt) elMpTxt.textContent = `${mpPct}%`;
  if (elOrbs) elOrbs.textContent = `⚛️ ${orbDots}`;

  const detHp = document.getElementById('hudDetHp');
  const detMp = document.getElementById('hudDetMp');
  const detExp = document.getElementById('hudDetExp');
  const detExpFill = document.getElementById('hudDetExpFill');
  const detAtb = document.getElementById('hudDetAtbInfo');
  const detLoot = document.getElementById('hudDetRunLoot');

  if (detHp) detHp.textContent = `${p.hp ?? st.maxHp} / ${st.maxHp}` + (p.shield ? ` (+🛡${p.shield})` : '');
  if (detMp) detMp.textContent = `${p.mp ?? st.maxMp} / ${st.maxMp}`;
  if (detExp) detExp.textContent = `${p.exp || 0} / ${reqExp} (${expPct}%)`;
  if (detExpFill) detExpFill.style.width = `${expPct}%`;
  if (detAtb) detAtb.textContent = `⚡ ${(atbState.requiredMs / 1000).toFixed(2)}s/動 (AGI ${st.agi || 10})`;
  if (detLoot && d) detLoot.textContent = `🪙 +${d.runGold || 0} G ｜ 💀 ${d.runKills || 0}`;

  const mageBtn = document.getElementById('hudMageModeBtn');
  if (mageBtn) {
    mageBtn.classList.toggle('hidden', p.job !== 'MAGE');
    mageBtn.textContent = state.mageAtkMode === 'melee' ? tx('🦯近戰(0MP)', '🦯Melee') : tx('🔮魔彈', '🔮Bolt');
  }

  const beltBadge = document.getElementById('dockBeltBadge');
  if (beltBadge) beltBadge.textContent = `${(p.belt || []).length}/8`;
  const statBadge = document.getElementById('dockStatBadge');
  if (statBadge) {
    statBadge.classList.toggle('hidden', !(p.unspentStatPoints > 0));
    statBadge.textContent = p.unspentStatPoints;
  }

  const sGrid = document.getElementById('hudSkillsGrid');
  if (sGrid) {
    const jobSkills = SKILLS[p.job] || [];
    const eqSkills = p.equippedSkills || [null, null, null, null];
    const hasOrb = atbState.orbs > 0;

    sGrid.innerHTML = [0, 1, 2, 3].map((i) => {
      const sid = eqSkills[i];
      const sk = jobSkills.find((x) => x[0] === sid);
      if (!sid || !sk) {
        return `<button type="button" class="hud-skill-btn empty" disabled><span class="sk-key">${i + 1}</span><b class="sk-name">空槽</b></button>`;
      }
      const cd = d?.cooldowns?.[sid] || 0;
      const noMp = (p.mp ?? 0) < sk[4];
      const orbClass = hasOrb && !cd && !noMp ? 'orb-boosted' : '';
      return `
        <button type="button" class="hud-skill-btn ${orbClass}" data-hud-skill="${sid}" ${cd > 0 || noMp ? 'disabled' : ''}>
          <span class="sk-key">${i + 1}</span>
          <b class="sk-name">${tx(sk[1], sk[2])}</b>
          <small class="sk-meta">${cd > 0 ? `⏳CD:${cd}` : `💧${sk[4]}${hasOrb ? ' ⚡滿力' : ''}`}</small>
        </button>
      `;
    }).join('');
  }
}

export function updateDungeonHudFrame(now) {
  if (!mounted) mountDungeonHudDom();
  const dv = document.getElementById('dungeonView');
  const inDungeon = Boolean(dv && !dv.classList.contains('hidden') && hudRefs?.state?.dungeon);
  document.body.classList.toggle('in-dungeon-mode', inDungeon);
  if (!inDungeon) {
    if (activeDrawer) toggleDrawer(null);
    return;
  }

  const p = hudRefs.state.player?.rpg;
  const d = hudRefs.state.dungeon;
  if (p && d) {
    const snapKey = [
      d.floor, p.hp, p.mp, p.shield, p.level, p.exp, p.unspentStatPoints,
      (p.belt || []).length, atbState.orbs, hudRefs.state.mageAtkMode,
      hudRefs.state.lang, JSON.stringify(d.cooldowns || {}), (p.equippedSkills || []).join(',')
    ].join('|');
    if (snapKey !== lastSnapshotKey) {
      lastSnapshotKey = snapKey;
      refreshDungeonHudStatic();
    }
  }

  const fill = document.getElementById('hudAtbFill');
  const label = document.getElementById('hudAtbLabel');
  const orbsLbl = document.getElementById('hudAtbOrbsLabel');
  const chargeBtn = document.getElementById('hudChargeBtn');
  const chargeTxt = document.getElementById('hudChargeBtnTxt');
  const bossBanner = document.getElementById('hudBossStatusBanner');
  if (!fill || !d) return;

  const ratio = Math.min(1, atbState.progressMs / Math.max(1, atbState.requiredMs));
  fill.style.width = `${(ratio * 100).toFixed(1)}%`;
  fill.classList.toggle('ready', ratio >= 1);

  if (label) {
    label.textContent = ratio >= 1
      ? hudRefs.tx('⚡ 行動就緒 READY!', '⚡ READY!')
      : hudRefs.tx(`⏳ 行動蓄力 ${Math.round(ratio * 100)}%`, `⏳ ATB ${Math.round(ratio * 100)}%`);
  }
  const orbDots = '●'.repeat(atbState.orbs) + '○'.repeat(Math.max(0, atbState.maxOrbs - atbState.orbs));
  if (orbsLbl) orbsLbl.textContent = `⚛️ ${orbDots}`;

  if (chargeBtn && chargeTxt) {
    if (now < atbState.chargeCooldownUntil) {
      const remainSec = Math.ceil((atbState.chargeCooldownUntil - now) / 1000);
      chargeBtn.classList.add('cooldown');
      chargeTxt.textContent = `🔒 ${remainSec}s`;
    } else {
      chargeBtn.classList.remove('cooldown');
      chargeTxt.textContent = atbState.orbs >= atbState.maxOrbs ? '已滿' : '充能';
    }
  }

  if (bossBanner) {
    if (d.bossStunUntil && now < d.bossStunUntil) {
      const s = ((d.bossStunUntil - now) / 1000).toFixed(1);
      bossBanner.className = 'hud-boss-status stun';
      bossBanner.textContent = `💫 BOSS 破盾暈眩中 (${s}s) — 受傷 +25% 快輸出！`;
    } else if (atbState.bossUltWarning) {
      bossBanner.className = 'hud-boss-status danger';
      bossBanner.textContent = `⚠️ 高危能量反應！BOSS 即將施放大招，準備 15 秒反擊答題！`;
    } else {
      bossBanner.className = 'hud-boss-status hidden';
    }
  }
}
