// src/dungeonHud.js — Step 1C 穩定強化版：
// 修復長直版選單裁切 ＋ 摺機/iPad底欄避障 ＋ 根治WARNING閃退消失 ＋ 角色飛向技能三階充能特效
import { SKILLS } from './gameData.js';
import { toggleMiniMapOverlay } from './visualEngine.js';
import { atbState } from './atbBattle.js';

let hudRefs = null;
let statusExpanded = false;
let menuOpen = false;
let activeDrawer = null;
let mounted = false;
let viewportBound = false;
let lastSnapshotKey = '';
let seenBroadcastKeys = new Set();
let logPrependsNewest = null;
let shakeTimer = null;
let bottomLiftOn = localStorage.getItem('hoyu.hudBottomLift') === '1';

const ORB_TIER_FX = {
  1: {
    cls: 'orb-tier-1',
    tagZh: '⚡×1.25',
    tagEn: '⚡×1.25',
    color: '#34d399',
    glow: '0 0 16px #10b981, 0 0 28px #34d399'
  },
  2: {
    cls: 'orb-tier-2',
    tagZh: '🔥×1.50',
    tagEn: '🔥×1.50',
    color: '#e879f9',
    glow: '0 0 18px #a855f7, 0 0 32px #e879f9'
  },
  3: {
    cls: 'orb-tier-3',
    tagZh: '👑×1.85',
    tagEn: '👑×1.85',
    color: '#fde047',
    glow: '0 0 20px #f59e0b, 0 0 36px #f43f5e'
  }
};

export function initDungeonHud(refs) {
  hudRefs = refs;
  ensureHudStylesheet();
  bindVisualViewportSync();
  applyBottomLiftClass();

  window.addEventListener('hoyu:charge-orb-success', (e) => {
    const orbs = e?.detail?.orbs || atbState.orbs || 1;
    playChargeFlyToSkillsFx(orbs);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountDungeonHudDom);
  } else {
    mountDungeonHudDom();
  }
}

function applyBottomLiftClass() {
  document.body?.classList.toggle('hud-lift-bottom', bottomLiftOn);
  const btn = document.getElementById('dockBottomLiftBtn');
  if (btn) btn.classList.toggle('active-toggle', bottomLiftOn);
}

function ensureHudStylesheet() {
  if (document.getElementById('hoyuHudOverlayCss')) return;
  const link = document.createElement('link');
  link.id = 'hoyuHudOverlayCss';
  link.rel = 'stylesheet';
  link.href = `./src/hudOverlay.css?v=${Date.now()}`;
  document.head.appendChild(link);
}

// 精準計算真實可視高度（取 innerHeight、clientHeight 與 visualViewport 最小值，防止摺機/iPad 系統列遮擋）
function syncVisualViewport() {
  const vv = window.visualViewport;
  const docH = document.documentElement?.clientHeight || window.innerHeight;
  const rawH = vv ? Math.min(vv.height, window.innerHeight) : Math.min(window.innerHeight, docH);
  const vvTop = vv ? Math.max(0, vv.offsetTop) : 0;

  const root = document.documentElement;
  root.style.setProperty('--vvh', `${Math.round(rawH)}px`);
  root.style.setProperty('--vv-top', `${Math.round(vvTop)}px`);

  const wrap = document.getElementById('hudCanvasWrap');
  if (wrap && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
    const bestSquare = Math.max(160, Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight)));
    root.style.setProperty('--hud-canvas-size', `${bestSquare}px`);
  }
}

function bindVisualViewportSync() {
  if (viewportBound) return;
  viewportBound = true;
  syncVisualViewport();
  window.addEventListener('resize', syncVisualViewport, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(syncVisualViewport, 140), { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncVisualViewport, { passive: true });
    window.visualViewport.addEventListener('scroll', syncVisualViewport, { passive: true });
  }
}

// 玩家受擊視覺回饋：僅震動 #hudCanvasWrap 畫布，絕不碰 .dungeon-stage，並在結束後清除 class
export function triggerPlayerHitFeedback(isHeavy = false, isShield = false) {
  const vig = document.getElementById('hudDamageVignette');
  const wrap = document.getElementById('hudCanvasWrap');
  const pill = document.getElementById('hudStatusPillBtn');

  if (vig) {
    vig.classList.remove('active-blood', 'active-heavy', 'active-shield');
    void vig.offsetWidth;
    vig.classList.add(isShield ? 'active-shield' : (isHeavy ? 'active-heavy' : 'active-blood'));
  }

  if (wrap && !isShield) {
    wrap.classList.remove('canvas-hurt-shake', 'canvas-heavy-shake');
    void wrap.offsetWidth;
    const cls = isHeavy ? 'canvas-heavy-shake' : 'canvas-hurt-shake';
    wrap.classList.add(cls);
    if (shakeTimer) clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => {
      wrap.classList.remove('canvas-hurt-shake', 'canvas-heavy-shake');
    }, 400);
  }

  if (pill && !isShield) {
    pill.classList.add('pill-hurt-flash');
    setTimeout(() => pill.classList.remove('pill-hurt-flash'), 320);
  }
}

// 充能成功特效：由迷宮中央（玩家角色位置）射出能量流光飛入右下角 4 個技能格！
export function playChargeFlyToSkillsFx(orbCount = 1) {
  const canvas = document.getElementById('dungeonCanvas');
  const sGrid = document.getElementById('hudSkillsGrid');
  if (!canvas || !sGrid) return;

  const tierCfg = ORB_TIER_FX[Math.min(3, Math.max(1, orbCount))] || ORB_TIER_FX[1];
  const cRect = canvas.getBoundingClientRect();
  if (!cRect.width || !cRect.height) return;

  // 玩家角色永遠位於迷宮視角正中央
  const startX = cRect.left + cRect.width / 2;
  const startY = cRect.top + cRect.height / 2;

  // 1. 角色腳下爆開共鳴能量環
  const ring = document.createElement('div');
  ring.className = 'hud-charge-burst-ring';
  ring.style.left = `${startX}px`;
  ring.style.top = `${startY}px`;
  ring.style.border = `3px solid ${tierCfg.color}`;
  ring.style.boxShadow = tierCfg.glow;
  document.body.appendChild(ring);
  setTimeout(() => ring.remove(), 560);

  // 2. 向每個已裝備的技能掣（若全空則向第 1 格）發射弧線能量球
  const allBtns = Array.from(sGrid.querySelectorAll('.hud-skill-btn'));
  const targets = allBtns.filter((b) => !b.classList.contains('empty'));
  const finalTargets = targets.length ? targets : allBtns.slice(0, 1);

  finalTargets.forEach((btn, idx) => {
    const tRect = btn.getBoundingClientRect();
    const endX = tRect.left + tRect.width / 2;
    const endY = tRect.top + tRect.height / 2;

    const orbEl = document.createElement('div');
    orbEl.className = 'hud-flying-orb';
    orbEl.style.background = `radial-gradient(circle, #ffffff 0%, ${tierCfg.color} 55%, transparent 100%)`;
    orbEl.style.boxShadow = tierCfg.glow;
    document.body.appendChild(orbEl);

    // 二次貝茲曲線控制點（向上微彎拋射，充滿動感）
    const ctrlX = (startX + endX) * 0.5 + (idx % 2 === 0 ? 42 : -36);
    const ctrlY = Math.min(startY, endY) - (55 + idx * 14);
    const dur = 430 + idx * 55;
    const t0 = performance.now();

    const stepOrb = (now) => {
      const rawT = Math.min(1, (now - t0) / dur);
      const t = 1 - Math.pow(1 - rawT, 2.2); // Ease-out 加速衝入技能格
      const inv = 1 - t;
      const x = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
      const y = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;
      const sc = 0.85 + Math.sin(t * Math.PI) * 0.55;

      orbEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(2)})`;

      if (rawT < 1) {
        requestAnimationFrame(stepOrb);
      } else {
        orbEl.remove();
        btn.classList.remove('skill-charge-hit');
        void btn.offsetWidth;
        btn.classList.add('skill-charge-hit');
        setTimeout(() => btn.classList.remove('skill-charge-hit'), 450);
      }
    };
    requestAnimationFrame(stepOrb);
  });
}

function toggleRightMenu(forceState = null) {
  menuOpen = forceState != null ? Boolean(forceState) : !menuOpen;
  const dock = document.getElementById('hudRightMiniDock');
  const btn = document.getElementById('hudMenuToggleBtn');
  if (dock) dock.classList.toggle('collapsed', !menuOpen);
  if (btn) btn.classList.toggle('active', menuOpen);
}

function toggleDrawer(kind) {
  const drawer = document.getElementById('hudFloatingDrawer');
  const beltHost = document.getElementById('hudBeltHost');
  const title = document.getElementById('hudDrawerTitle');
  if (!drawer) return;

  if (activeDrawer === kind || !kind) {
    activeDrawer = null;
    drawer.classList.add('hidden');
    return;
  }
  activeDrawer = kind;
  drawer.classList.remove('hidden');
  beltHost?.classList.toggle('hidden', kind !== 'belt');
  if (title && hudRefs?.tx) {
    title.textContent = hudRefs.tx('🎒 腰帶道具（點擊使用/穿戴）', '🎒 Belt Items');
  }
}

function observeBattleLogAutoScroll(logEl) {
  if (!logEl || logEl.dataset.hudObserved === '1') return;
  logEl.dataset.hudObserved = '1';

  const obs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes.length > 0) {
        const added = m.addedNodes[0];
        if (logPrependsNewest === null && logEl.children.length > 1) {
          logPrependsNewest = (added === logEl.firstElementChild);
        }
        if (logPrependsNewest === false) {
          logEl.scrollTop = logEl.scrollHeight;
        } else {
          logEl.scrollTop = 0;
        }
      }
    }
  });
  obs.observe(logEl, { childList: true });
}

function syncWorldBroadcasts() {
  const chatArr = hudRefs?.state?.chat;
  if (!Array.isArray(chatArr) || !chatArr.length) return;

  const worldBar = document.getElementById('hudWorldBroadcastText');
  const worldWrap = document.getElementById('hudWorldBroadcastBar');
  const logEl = document.getElementById('battleLog');

  let latestSpecialText = '';
  let hasBrandNew = false;

  for (let i = 0; i < chatArr.length; i++) {
    const item = chatArr[i];
    if (!item) continue;
    const rawMsg = String(item.text || item.msg || item.message || item.content || '').trim();
    if (!rawMsg) continue;

    const isSpecial = Boolean(
      item.sys || item.isBroadcast || item.broadcast || item.kind === 'broadcast'
      || /^[🏆🟠🌟🎉👑📢⚡]/.test(rawMsg)
    );
    if (!isSpecial) continue;

    const sender = item.name && !rawMsg.includes(item.name) ? `【${item.name}】` : '';
    const formatted = `${sender}${rawMsg}`;
    const key = `${item.id || ''}|${item.ts || item.time || ''}|${formatted}`;
    latestSpecialText = formatted;

    if (!seenBroadcastKeys.has(key)) {
      const isInitialFill = seenBroadcastKeys.size === 0 && i < chatArr.length - 2;
      seenBroadcastKeys.add(key);

      if (!isInitialFill && logEl) {
        hasBrandNew = true;
        const line = document.createElement('div');
        line.className = 'log-entry hud-world-log-entry';
        line.textContent = `📢 全服：${formatted}`;
        if (logPrependsNewest === false) {
          logEl.appendChild(line);
          logEl.scrollTop = logEl.scrollHeight;
        } else {
          logEl.prepend(line);
          logEl.scrollTop = 0;
        }
      }
    }
  }

  if (latestSpecialText && worldBar && worldBar.textContent !== latestSpecialText) {
    worldBar.textContent = latestSpecialText;
    if (hasBrandNew && worldWrap) {
      worldWrap.classList.remove('flash-world');
      void worldWrap.offsetWidth;
      worldWrap.classList.add('flash-world');
    }
  }
}

function mountDungeonHudDom() {
  if (mounted) return;
  const layout = document.getElementById('dungeonView');
  const stage = document.querySelector('#dungeonView .dungeon-stage');
  const canvas = document.getElementById('dungeonCanvas');
  if (!layout || !stage || !canvas) return;
  mounted = true;

  // 0. 受擊全屏邊緣紅光血霧層
  const vignette = document.createElement('div');
  vignette.id = 'hudDamageVignette';
  stage.appendChild(vignette);

  // 1. 頂部安全狀態與選單列
  const topBarRow = document.createElement('div');
  topBarRow.id = 'hudTopBarRow';
  topBarRow.innerHTML = `
    <div id="hudTopStatusWrap">
      <button type="button" id="hudStatusPillBtn" class="hud-glass-pill" title="點擊展開/收起詳細狀態">
        <span id="hudPillJob">🛡️</span>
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
        <div class="hud-detail-row muted-row"><span id="hudDetAtbInfo">⚡ 0.95s/動</span><span id="hudDetRunLoot">🪙 0 G</span></div>
        <div id="hudCoopPartySlots" class="hud-coop-party hidden"></div>
      </div>
    </div>

    <div id="hudTopRightActions">
      <button type="button" id="hudMenuToggleBtn" class="hud-menu-toggle-btn" title="展開/收起工具選單">
        <span>☰ 選單</span>
        <em id="hudMenuAlertBadge" class="hud-menu-alert-badge hidden">!</em>
      </button>
    </div>
  `;

  // 2. 迷宮畫布彈性置中容器（BOSS 預警橫幅亦內嵌於此，不推擠按鍵）
  const canvasWrap = document.createElement('div');
  canvasWrap.id = 'hudCanvasWrap';
  canvasWrap.className = 'hud-canvas-wrap';
  stage.insertBefore(topBarRow, canvas);
  stage.insertBefore(canvasWrap, canvas);
  canvasWrap.appendChild(canvas);

  const bossBanner = document.createElement('div');
  bossBanner.id = 'hudBossStatusBanner';
  bossBanner.className = 'hud-boss-status hidden';
  canvasWrap.appendChild(bossBanner);

  // ResizeObserver：當容器高度變化時即時同步正方形畫布大小
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => syncVisualViewport());
    ro.observe(canvasWrap);
  }

  const floatMapBtn = document.getElementById('floatingMiniMapBtn');
  const rightActions = document.getElementById('hudTopRightActions');
  if (floatMapBtn && rightActions) {
    rightActions.insertBefore(floatMapBtn, rightActions.firstChild);
  }

  // 3. 右上角一鍵展開／隱藏工具選單（新增「⬆️ 底鍵避障」專治摺機/iPad 系統列）
  const rightDock = document.createElement('aside');
  rightDock.id = 'hudRightMiniDock';
  rightDock.className = 'collapsed';
  rightDock.innerHTML = `
    <button type="button" class="dock-btn" data-dock="belt">
      <i>🎒</i><span>腰帶道具</span><em id="dockBeltBadge" class="dock-badge">0/8</em>
    </button>
    <button type="button" class="dock-btn" data-dock="stat">
      <i>📊</i><span>屬性配點</span><em id="dockStatBadge" class="dock-badge gold hidden">!</em>
    </button>
    <button type="button" class="dock-btn" data-dock="equip">
      <i>🛡️</i><span>穿戴裝備</span>
    </button>
    <button type="button" class="dock-btn" data-dock="zoom">
      <i>🔍</i><span>視角縮放</span>
    </button>
    <button type="button" class="dock-btn ${bottomLiftOn ? 'active-toggle' : ''}" id="dockBottomLiftBtn" data-dock="bottomlift">
      <i>⬆️</i><span>底鍵避障</span>
    </button>
    <button type="button" class="dock-btn" data-dock="minimap">
      <i>🗺️</i><span>開關地圖</span>
    </button>
    <button type="button" class="dock-btn danger" data-dock="retreat">
      <i>🚪</i><span>緊急撤退回城</span>
    </button>
  `;
  stage.appendChild(rightDock);

  // 4. 浮動腰帶道具抽屜
  const drawer = document.createElement('div');
  drawer.id = 'hudFloatingDrawer';
  drawer.className = 'hud-floating-drawer hidden';
  drawer.innerHTML = `
    <div class="hud-drawer-head">
      <b id="hudDrawerTitle">🎒 腰帶道具（點擊使用/穿戴）</b>
      <button type="button" id="hudDrawerCloseBtn" class="ghost-button" style="padding:2px 8px">✕</button>
    </div>
    <div id="hudBeltHost"></div>
  `;
  stage.appendChild(drawer);

  // 5. 畫面下方：常駐戰報 ＋ ATB 行動條 ＋ 十字鍵與技能艙
  const gamepad = document.createElement('div');
  gamepad.id = 'hudGamepadOverlay';
  gamepad.innerHTML = `
    <div id="hudLiveFeedPanel">
      <div id="hudWorldBroadcastBar" title="全服即時特別消息">
        <span>📢</span>
        <span id="hudWorldBroadcastText">全服頻道連線中｜首殺BOSS、神裝、稀有怪與升等突破將即時廣播！</span>
      </div>
      <div id="hudLiveLogHost"></div>
    </div>

    <div class="hud-atb-center">
      <div class="hud-atb-header">
        <span id="hudAtbLabel">⚡ 行動就緒 READY!</span>
        <span id="hudAtbOrbsLabel">⚛️ ●○○</span>
      </div>
      <div class="hud-atb-track" id="hudAtbTrack">
        <div class="hud-atb-fill ready" id="hudAtbFill"></div>
      </div>
    </div>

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
  `;
  stage.appendChild(gamepad);

  const origBelt = document.getElementById('beltSlots');
  const origLog = document.getElementById('battleLog');
  if (origBelt) document.getElementById('hudBeltHost')?.appendChild(origBelt);
  if (origLog) {
    document.getElementById('hudLiveLogHost')?.appendChild(origLog);
    observeBattleLogAutoScroll(origLog);
  }

  bindHudEvents();
  applyBottomLiftClass();
  requestAnimationFrame(syncVisualViewport);
}

function bindHudEvents() {
  document.getElementById('hudStatusPillBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    statusExpanded = !statusExpanded;
    document.getElementById('hudStatusDetailCard')?.classList.toggle('hidden', !statusExpanded);
    const caret = document.getElementById('hudPillCaret');
    if (caret) caret.textContent = statusExpanded ? '▴' : '▾';
    refreshDungeonHudStatic();
  });

  document.getElementById('hudMenuToggleBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleRightMenu();
  });

  document.getElementById('dungeonCanvas')?.addEventListener('pointerdown', () => {
    if (menuOpen) toggleRightMenu(false);
    if (statusExpanded) {
      statusExpanded = false;
      document.getElementById('hudStatusDetailCard')?.classList.add('hidden');
      const caret = document.getElementById('hudPillCaret');
      if (caret) caret.textContent = '▾';
    }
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
    if (menuOpen) toggleRightMenu(false);
    hudRefs?.onMove?.(btn.dataset.dir);
  });

  document.getElementById('hudAttackBtn')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (menuOpen) toggleRightMenu(false);
    hudRefs?.onNormalAttack?.();
  });

  document.getElementById('hudChargeBtn')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (menuOpen) toggleRightMenu(false);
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
    if (menuOpen) toggleRightMenu(false);
    const sid = btn.dataset.hudSkill;
    if (sid) hudRefs?.onUseSkill?.(sid);
  });

  document.getElementById('hudRightMiniDock')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dock]');
    if (!btn || !hudRefs) return;
    const action = btn.dataset.dock;

    if (action === 'bottomlift') {
      bottomLiftOn = !bottomLiftOn;
      localStorage.setItem('hoyu.hudBottomLift', bottomLiftOn ? '1' : '0');
      applyBottomLiftClass();
      requestAnimationFrame(syncVisualViewport);
      return;
    }

    toggleRightMenu(false);
    if (action === 'belt') toggleDrawer('belt');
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
  const orbs = Math.max(0, Math.min(atbState.maxOrbs, atbState.orbs || 0));
  const orbDots = '●'.repeat(orbs) + '○'.repeat(Math.max(0, atbState.maxOrbs - orbs));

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
  if (elOrbs) elOrbs.textContent = `⚛️${orbDots}`;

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
  if (detAtb) detAtb.textContent = `⚡ ${(atbState.requiredMs / 1000).toFixed(2)}s/動 (跑圖${(atbState.requiredMs * 0.25 / 1000).toFixed(2)}s)`;
  if (detLoot && d) detLoot.textContent = `🪙 +${d.runGold || 0} G ｜ 💀 ${d.runKills || 0}`;

  const mageBtn = document.getElementById('hudMageModeBtn');
  if (mageBtn) {
    mageBtn.classList.toggle('hidden', p.job !== 'MAGE');
    mageBtn.textContent = state.mageAtkMode === 'melee' ? tx('🦯近戰(0MP)', '🦯Melee') : tx('🔮魔彈', '🔮Bolt');
  }

  const beltLen = (p.belt || []).length;
  const unspent = p.unspentStatPoints || 0;

  const beltBadge = document.getElementById('dockBeltBadge');
  if (beltBadge) beltBadge.textContent = `${beltLen}/8`;

  const statBadge = document.getElementById('dockStatBadge');
  if (statBadge) {
    statBadge.classList.toggle('hidden', !(unspent > 0));
    statBadge.textContent = unspent;
  }

  const menuAlert = document.getElementById('hudMenuAlertBadge');
  if (menuAlert) {
    if (unspent > 0) {
      menuAlert.className = 'hud-menu-alert-badge';
      menuAlert.textContent = `+${unspent}`;
    } else if (beltLen >= 8) {
      menuAlert.className = 'hud-menu-alert-badge full';
      menuAlert.textContent = '滿';
    } else {
      menuAlert.className = 'hud-menu-alert-badge hidden';
    }
  }

  const sGrid = document.getElementById('hudSkillsGrid');
  if (sGrid) {
    const jobSkills = SKILLS[p.job] || [];
    const eqSkills = p.equippedSkills || [null, null, null, null];
    const tierMeta = ORB_TIER_FX[orbs] || null;

    sGrid.innerHTML = [0, 1, 2, 3].map((i) => {
      const sid = eqSkills[i];
      const sk = jobSkills.find((x) => x[0] === sid);
      if (!sid || !sk) {
        return `<button type="button" class="hud-skill-btn empty" disabled><span class="sk-key">${i + 1}</span><b class="sk-name">${tx('空槽', 'Empty')}</b></button>`;
      }
      const cd = d?.cooldowns?.[sid] || 0;
      const noMp = (p.mp ?? 0) < sk[4];
      const tierCls = tierMeta && !cd && !noMp ? tierMeta.cls : '';
      const tierBadge = tierMeta && !cd && !noMp
        ? `<em class="sk-tier-tag">${tx(tierMeta.tagZh, tierMeta.tagEn)}</em>`
        : '';

      return `
        <button type="button" class="hud-skill-btn ${tierCls}" data-hud-skill="${sid}" ${cd > 0 || noMp ? 'disabled' : ''}>
          <span class="sk-key">${i + 1}</span>
          ${tierBadge}
          <b class="sk-name">${tx(sk[1], sk[2])}</b>
          <small class="sk-meta">${cd > 0 ? `⏳CD:${cd}` : `💧${sk[4]}${orbs === 3 ? ' 👑CD-1' : ''}`}</small>
        </button>
      `;
    }).join('');
  }
}

export function updateDungeonHudFrame(now) {
  if (!mounted) mountDungeonHudDom();
  const dv = document.getElementById('dungeonView');
  const inDungeon = Boolean(dv && !dv.classList.contains('hidden') && hudRefs?.state?.dungeon);
  const wasInDungeon = document.body.classList.contains('in-dungeon-mode');
  document.body.classList.toggle('in-dungeon-mode', inDungeon);

  if (!inDungeon) {
    if (activeDrawer) toggleDrawer(null);
    if (menuOpen) toggleRightMenu(false);
    return;
  }

  if (!wasInDungeon) {
    requestAnimationFrame(syncVisualViewport);
  }

  const floatMapBtn = document.getElementById('floatingMiniMapBtn');
  const rightActions = document.getElementById('hudTopRightActions');
  if (floatMapBtn && rightActions && floatMapBtn.parentElement !== rightActions) {
    rightActions.insertBefore(floatMapBtn, rightActions.firstChild);
  }

  syncWorldBroadcasts();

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

  const ratio = Math.max(0, Math.min(1, atbState.progressMs / Math.max(1, atbState.requiredMs)));
  const fastMode = !atbState.inCombatZone;
  fill.style.transform = `scaleX(${ratio.toFixed(3)})`;
  fill.classList.toggle('ready', ratio >= 1 && !fastMode);
  fill.classList.toggle('fast-ready', ratio >= 1 && fastMode);

  if (label) {
    if (ratio >= 1) {
      label.innerHTML = fastMode
        ? `<span class="fast-run-txt">${hudRefs.tx('🏃 極速跑圖 READY (0.24s/步)', '🏃 FAST RUN READY')}</span>`
        : hudRefs.tx('⚡ 戰鬥就緒 READY!', '⚡ COMBAT READY!');
    } else {
      label.textContent = hudRefs.tx(`⏳ 行動蓄力 ${Math.round(ratio * 100)}%`, `⏳ ATB ${Math.round(ratio * 100)}%`);
    }
  }

  const orbs = Math.max(0, Math.min(atbState.maxOrbs, atbState.orbs || 0));
  const tierHint = orbs === 3 ? '👑×1.85' : orbs === 2 ? '🔥×1.50' : orbs === 1 ? '⚡×1.25' : '';
  const orbDots = '●'.repeat(orbs) + '○'.repeat(Math.max(0, atbState.maxOrbs - orbs));
  if (orbsLbl) orbsLbl.textContent = `⚛️ ${orbDots} ${tierHint}`;

  if (chargeBtn && chargeTxt) {
    if (now < atbState.chargeCooldownUntil) {
      const remainSec = Math.ceil((atbState.chargeCooldownUntil - now) / 1000);
      chargeBtn.classList.add('cooldown');
      chargeBtn.classList.remove('maxed');
      chargeTxt.textContent = `🔒 ${remainSec}s`;
    } else {
      chargeBtn.classList.remove('cooldown');
      const isMax = orbs >= atbState.maxOrbs;
      chargeBtn.classList.toggle('maxed', isMax);
      chargeTxt.textContent = isMax ? hudRefs.tx('MAX!', 'MAX!') : hudRefs.tx('充能', 'Charge');
    }
  }

  if (bossBanner) {
    if (d.bossStunUntil && now < d.bossStunUntil) {
      const s = ((d.bossStunUntil - now) / 1000).toFixed(1);
      bossBanner.className = 'hud-boss-status stun';
      bossBanner.textContent = `💫 BOSS 破盾暈眩中 (${s}s) — 受傷+25% 快輸出！`;
    } else if (atbState.bossUltWarning) {
      bossBanner.className = 'hud-boss-status danger';
      bossBanner.textContent = `⚠️ 高危能量反應！BOSS 即將施放大招，準備 15 秒反擊答題！`;
    } else {
      bossBanner.className = 'hud-boss-status hidden';
    }
  }
}
