// src/dungeonHud.js — iPad / 摺機專用懸浮 HUD：頂部收合狀態膠囊(含隊友預留位)、底部半透明 Gamepad、右側窄工具列
import { SKILLS, JOBS } from './gameData.js';
import { atbState } from './atbBattle.js';

let hudRefs = null;
let statusExpanded = false;
let activeDrawer = null; // 'belt' | 'log' | null
let mounted = false;

export function initDungeonHud(refs) {
  hudRefs = refs;
  mountDungeonHudDom();
}

function mountDungeonHudDom() {
  if (mounted) return;
  const stage = document.querySelector('#dungeonView .dungeon-stage');
  const layout = document.querySelector('#dungeonView .dungeon-layout');
  if (!stage || !layout) return;
  mounted = true;

  // 1. 左上角：收合式 HP/MP/EXP/能量珠 狀態膠囊（與右上角 MiniMap 對稱，並預留 3 人隊友位）
  const topCapsule = document.createElement('div');
  topCapsule.id = 'hudTopStatusWrap';
  topCapsule.innerHTML = `
    <button type="button" id="hudStatusPillBtn" class="hud-glass-pill" title="點擊展開/收起詳細狀態">
      <span id="hudPillJob">⚔️</span>
      <span id="hudPillLv" class="hud-pill-lv">LV.1</span>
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
      <!-- 預留第二階段：最多 2 名隊友即時迷你血條 -->
      <div id="hudCoopPartySlots" class="hud-coop-party hidden"></div>
    </div>
  `;
  stage.appendChild(topCapsule);

  // 2. 畫面下方：FF7 ATB 行動條 ＋ 左下十字鍵 ＋ 右下普攻/充能/4技能 Gamepad
  const gamepad = document.createElement('div');
  gamepad.id = 'hudGamepadOverlay';
  gamepad.innerHTML = `
    <div id="hudBossStatusBanner" class="hud-boss-status hidden"></div>

    <div class="hud-atb-center">
      <div class="hud-atb-header">
        <span id="hudAtbLabel">⚡ ATB 蓄力中</span>
        <span id="hudAtbOrbsLabel">⚛️ 能量珠 1/3</span>
      </div>
      <div class="hud-atb-track" id="hudAtbTrack">
        <div class="hud-atb-fill" id="hudAtbFill"></div>
      </div>
    </div>

    <div class="hud-pad-row">
      <!-- 左姆指：半透明十字 D-Pad -->
      <div class="hud-dpad" id="hudDpad">
        <button type="button" class="dpad-btn up" data-dir="up">▲</button>
        <button type="button" class="dpad-btn left" data-dir="left">◀</button>
        <button type="button" class="dpad-btn center" data-dir="wait" title="拾取/原地待機">●</button>
        <button type="button" class="dpad-btn right" data-dir="right">▶</button>
        <button type="button" class="dpad-btn down" data-dir="down">▼</button>
      </div>

      <!-- 右姆指：充能 ＋ 普攻 ＋ 4 技能鍵 -->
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

  // 3. 右方小直行（64px 工具列：道具腰帶、配點、裝備、戰報、視角、撤退）＋ 浮動抽屜
  const rightDock = document.createElement('aside');
  rightDock.id = 'hudRightMiniDock';
  rightDock.innerHTML = `
    <button type="button" class="dock-btn" data-dock="belt" id="dockBeltBtn">
      <i>🎒</i><span>道具</span><em id="dockBeltBadge" class="dock-badge">0/8</em>
    </button>
    <button type="button" class="dock-btn" data-dock="stat" id="dockStatBtn">
      <i>📊</i><span>配點</span><em id="dockStatBadge" class="dock-badge gold hidden">!</em>
    </button>
    <button type="button" class="dock-btn" data-dock="equip">
      <i>🛡️</i><span>裝備</span>
    </button>
    <button type="button" class="dock-btn" data-dock="log" id="dockLogBtn">
      <i>📜</i><span>戰報</span>
    </button>
    <button type="button" class="dock-btn" data-dock="zoom" id="dockZoomBtn">
      <i>🔍</i><span>視角</span>
    </button>
    <button type="button" class="dock-btn danger" data-dock="retreat">
      <i>🚪</i><span>撤退</span>
    </button>
  `;
  layout.appendChild(rightDock);

  // 浮動道具腰帶抽屜與戰報抽屜（直接承載原本的 #beltSlots 與 #battleLog，100% 保留原有功能！）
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

  // D-Pad 使用 pointerdown 消除 iPad Safari 點擊延遲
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
    else if (action === 'stat') hudRefs.openQuickStatModal?.();
    else if (action === 'equip') hudRefs.openQuickEquipModal?.();
    else if (action === 'zoom') {
      if (hudRefs.state.dungeon) {
        hudRefs.state.dungeon.zoomOut = !hudRefs.state.dungeon.zoomOut;
        hudRefs.renderDungeon?.();
      }
    } else if (action === 'retreat') {
      hudRefs.onEmergencyRetreat?.();
    }
  });
}

export function syncDungeonModeBodyClass() {
  const dv = document.getElementById('dungeonView');
  const inDungeon = Boolean(dv && !dv.classList.contains('hidden'));
  document.body.classList.toggle('in-dungeon-mode', inDungeon);
  if (!inDungeon) toggleDrawer(null);
}

export function flashAtbNotReady() {
  const track = document.getElementById('hudAtbTrack');
  if (!track) return;
  track.classList.remove('shake');
  void track.offsetWidth;
  track.classList.add('shake');
}

// 更新技能按鈕、頂部膠囊數值與右側紅點（在屬性/血量變化時呼叫）
export function refreshDungeonHudStatic() {
  if (!hudRefs?.state?.player) return;
  syncDungeonModeBodyClass();
  const { state, stats, nextExp, tx } = hudRefs;
  const p = state.player.rpg;
  const d = state.dungeon;
  const st = stats();

  const hpPct = Math.max(0, Math.min(100, Math.round(((p.hp ?? st.maxHp) / Math.max(1, st.maxHp)) * 100)));
  const mpPct = Math.max(0, Math.min(100, Math.round(((p.mp ?? st.maxMp) / Math.max(1, st.maxMp)) * 100)));
  const reqExp = nextExp(p.level);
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
  if (elLv) elLv.textContent = `LV.${p.level}`;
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

  // 法師魔彈/近戰切換小掣
  const mageBtn = document.getElementById('hudMageModeBtn');
  if (mageBtn) {
    mageBtn.classList.toggle('hidden', p.job !== 'MAGE');
    mageBtn.textContent = state.mageAtkMode === 'melee' ? tx('🦯近戰(0MP)', '🦯Melee') : tx('🔮魔彈', '🔮Bolt');
  }

  // 右側工具列徽章
  const beltBadge = document.getElementById('dockBeltBadge');
  if (beltBadge) beltBadge.textContent = `${(p.belt || []).length}/8`;
  const statBadge = document.getElementById('dockStatBadge');
  if (statBadge) {
    statBadge.classList.toggle('hidden', !(p.unspentStatPoints > 0));
    statBadge.textContent = p.unspentStatPoints;
  }

  // 渲染右下角 4 個 Gamepad 技能鍵
  const sGrid = document.getElementById('hudSkillsGrid');
  if (sGrid) {
    const jobSkills = SKILLS[p.job] || [];
    const eqSkills = p.equippedSkills || [null, null, null, null];
    const hasOrb = atbState.orbs > 0;

    sGrid.innerHTML = [0, 1, 2, 3].map((i) => {
      const sid = eqSkills[i];
      const sk = jobSkills.find((x) => x[0] === sid);
      if (!sid || !sk) {
        return `<button type="button" class="hud-skill-btn empty" disabled><small>${i + 1}</small><span>空槽</span></button>`;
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

// 每幀 60fps 輕量更新：ATB 進度條、1 分鐘充能冷卻倒數、BOSS 暈眩/大招警告
export function updateDungeonHudFrame(now) {
  const fill = document.getElementById('hudAtbFill');
  const label = document.getElementById('hudAtbLabel');
  const orbsLbl = document.getElementById('hudAtbOrbsLabel');
  const chargeBtn = document.getElementById('hudChargeBtn');
  const chargeTxt = document.getElementById('hudChargeBtnTxt');
  const bossBanner = document.getElementById('hudBossStatusBanner');
  if (!fill || !hudRefs?.state?.dungeon) return;

  const d = hudRefs.state.dungeon;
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

  // 充能鍵 60 秒罰時倒數顯示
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

  // BOSS 暈眩倒數或大招高危預警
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
