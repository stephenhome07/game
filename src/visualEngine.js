// src/visualEngine.js — 變異稀有怪(1.55倍體型＋霓虹雙光環＋異色濾鏡) ＋ 小地圖標示回城陣 ＋ 雙層光柱 ＋ 極速移動補間
import { VIEWPORT_CONFIG, RARITY_TIERS, CHEST_TIERS } from './gameData.js';
import {
  HERO_SKINS, getHeroSkinRenderable, getHeroSkinDataUrl,
  getMobPixelSprite, getZoneTileCanvas, getChestPixelSprite, getLootPixelSprite,
  getCleanSprite, cleanImageRegion
} from './pixelSprites.js';

export { HERO_SKINS, getHeroSkinRenderable, getHeroSkinDataUrl };

const trackers = new Map();
const fxList = [];
const particles = [];
const lightPillars = [];
const projectiles = [];
let loopStarted = false;
let styleInjected = false;
let miniMapOpen = false;
let engineRefs = null;

const FLYING_KEYWORDS = ['蝙蝠', '阿米巴', '棱鏡', '蝠', '電靈', '水母', '火精', '冰靈', '暗影', '夸克', '魔人', '熾天使', '惡魔', '死神', '金龍', '魔神'];

export function toggleMiniMapOverlay(forceState = null) {
  miniMapOpen = forceState != null ? Boolean(forceState) : !miniMapOpen;
  const pop = document.getElementById('floatingMiniMapPopover');
  const btn = document.getElementById('floatingMiniMapBtn');
  if (pop) pop.classList.toggle('hidden', !miniMapOpen);
  if (btn) btn.classList.toggle('active', miniMapOpen);
  if (engineRefs) updateHudDom(engineRefs.state, engineRefs.zoneFor, engineRefs.BOSSES, engineRefs.tx);
}

function injectEnhancementStyles() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
    .dungeon-layout { grid-template-columns: minmax(0, 1fr) 310px !important; align-items: start; }
    .dungeon-stage { padding: 8px !important; position: relative !important; }
    .dungeon-stage canvas#dungeonCanvas { width: min(100%, 760px) !important; height: auto !important; border-radius: 6px; cursor: crosshair; image-rendering: pixelated; }

    .minimap-panel { display: none !important; }
    .floating-minimap-btn {
      position: absolute; top: 16px; right: 16px; z-index: 25;
      background: rgba(6, 16, 28, 0.88); border: 2px solid #50e0e1; color: #eff8ff;
      padding: 6px 11px; border-radius: 6px; font-weight: 700; font-size: 12px;
      cursor: pointer; backdrop-filter: blur(4px); box-shadow: 0 4px 12px rgba(0,0,0,0.6);
      transition: .15s;
    }
    .floating-minimap-btn:hover, .floating-minimap-btn.active {
      background: #133954; border-color: #fbbf24; color: #fde047;
    }
    .floating-minimap-popover {
      position: absolute; top: 52px; right: 16px; z-index: 26;
      width: 218px; padding: 10px; border-radius: 8px;
      background: rgba(5, 13, 24, 0.94); border: 2px solid #50e0e1;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.82); backdrop-filter: blur(6px);
    }
    .floating-minimap-popover canvas {
      width: 194px !important; height: 194px !important; display: block;
      margin: 6px auto 4px; border: 1px solid #2a506d; background: #030912; image-rendering: pixelated;
    }

    .player-id { display: flex !important; align-items: center !important; gap: 10px !important; }
    #playerAvatar {
      width: 44px !important; height: 44px !important; min-width: 44px !important;
      flex: 0 0 44px !important; display: flex !important;
      align-items: center !important; justify-content: center !important;
      padding: 2px !important; margin: 0 !important; box-sizing: border-box !important;
      cursor: pointer; overflow: hidden; position: relative;
      border: 2px solid #50e0e1; border-radius: 4px; transition: .15s; background: #071522;
    }
    #playerAvatar:hover { transform: scale(1.06); box-shadow: 0 0 10px rgba(80, 224, 225, 0.5); }
    #playerAvatar img {
      width: 100% !important; height: 100% !important; max-width: 100% !important;
      object-fit: contain !important; object-position: center center !important;
      image-rendering: pixelated; display: block !important; margin: 0 !important;
    }

    .hero-cover { display: flex !important; align-items: center !important; justify-content: center !important; }
    .hero-cover img#townHeroImage.skin-preview {
      width: auto !important; height: 156px !important; max-width: 90% !important;
      object-fit: contain !important; object-position: center center !important;
      margin: 0 auto !important; display: block !important; image-rendering: pixelated !important;
    }

    .mini-avatar { width: 24px; height: 24px; border-radius: 4px; object-fit: contain; image-rendering: pixelated; vertical-align: middle; margin-right: 5px; border: 1px solid #39688c; background: #071522; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
    .belt-slots { display: grid !important; grid-template-columns: repeat(4, 1fr) !important; gap: 8px !important; margin-top: 8px; }
    .belt-slot {
      aspect-ratio: 1; border: 2px solid #2a506d; background: #071522; border-radius: 5px;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      position: relative; font-size: 22px; cursor: pointer; padding: 2px; transition: .15s;
    }
    .belt-slot:hover:not(.empty) { transform: translateY(-2px); filter: brightness(1.12); }
    .belt-slot.empty { border: 2px dashed rgba(42, 80, 109, 0.55); background: rgba(5, 12, 22, 0.55); cursor: default; }
    .belt-slot.empty::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: rgba(141, 170, 193, 0.14); }

    .belt-slot.rarity-white { border-color: #94a3b8; }
    .belt-slot.rarity-green { border-color: #4ade80; box-shadow: inset 0 0 8px rgba(74, 222, 128, 0.28); }
    .belt-slot.rarity-blue { border-color: #38bdf8; box-shadow: inset 0 0 10px rgba(56, 189, 248, 0.35); }
    .belt-slot.rarity-purple { border-color: #c084fc; box-shadow: inset 0 0 12px rgba(192, 132, 252, 0.42); }
    .belt-slot.rarity-gold { border-color: #fbbf24; box-shadow: inset 0 0 14px rgba(251, 191, 36, 0.55), 0 0 8px rgba(251, 191, 36, 0.3); }

    .rarity-card-white { border-left: 4px solid #94a3b8 !important; }
    .rarity-card-green { border-left: 4px solid #4ade80 !important; }
    .rarity-card-blue { border-left: 4px solid #38bdf8 !important; }
    .rarity-card-purple { border-left: 4px solid #c084fc !important; }
    .rarity-card-gold { border-left: 4px solid #fbbf24 !important; background: linear-gradient(90deg, rgba(251, 191, 36, 0.12), transparent) !important; }

    .belt-slot .slot-tag { position: absolute; bottom: 2px; right: 4px; font: 9px 'Press Start 2P', monospace; color: #ffc857; text-shadow: 1px 1px 0 #000; }
    .belt-slot .slot-prefix-star { position: absolute; top: 2px; left: 4px; font-size: 11px; color: #fde047; text-shadow: 0 0 4px #f59e0b; }
    .belt-slot .slot-lbl { font-size: 10px; font-weight: 700; max-width: 96%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 2px; }

    .side-chat-line.sys-broadcast {
      background: linear-gradient(90deg, rgba(251, 191, 36, 0.16), rgba(56, 189, 248, 0.06));
      border-left: 3px solid #fbbf24; padding: 4px 6px; border-radius: 3px; color: #fef08a;
    }
    @media (max-width: 920px) { .dungeon-layout { grid-template-columns: 1fr !important; } }
  `;
  document.head.appendChild(st);
}

function ensureFloatingMiniMapDom() {
  const stage = document.querySelector('.dungeon-stage');
  if (!stage || document.getElementById('floatingMiniMapBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'floatingMiniMapBtn';
  btn.type = 'button';
  btn.className = 'floating-minimap-btn';
  btn.innerHTML = '🗺️ MINI MAP <small id="floatMapPct">0%</small>';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMiniMapOverlay();
  });

  const pop = document.createElement('div');
  pop.id = 'floatingMiniMapPopover';
  pop.className = 'floating-minimap-popover hidden';
  pop.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px">
      <b style="color:#50e0e1">🗺️ 探索地圖 [M]</b>
      <button type="button" id="closeFloatMapBtn" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:14px">✕</button>
    </div>
    <canvas id="floatingMinimapCanvas" width="194" height="194"></canvas>
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;font-size:10px;color:#cbd5e1;margin-top:4px">
      <span>🔵你</span><span>💠回城</span><span>🟡寶箱</span><span>⚪樓梯</span><span>🌟稀有</span>
    </div>
  `;
  pop.addEventListener('click', (e) => e.stopPropagation());
  pop.querySelector('#closeFloatMapBtn')?.addEventListener('click', () => toggleMiniMapOverlay(false));

  stage.appendChild(btn);
  stage.appendChild(pop);
}

function cleanStaticUiImages() {
  document.querySelectorAll('.login-art img, .brand-emblem').forEach((img) => {
    if (img.dataset.cleaned === '1') return;
    const apply = () => {
      if (!img.naturalWidth || img.dataset.cleaned === '1') return;
      img.dataset.cleaned = '1';
      const cleaned = cleanImageRegion(img, 0, 0, img.naturalWidth, img.naturalHeight, 360, 0.01);
      try { img.src = cleaned.canvas.toDataURL('image/png'); } catch (e) {}
    };
    if (img.complete && img.naturalWidth) apply();
    else img.addEventListener('load', apply, { once: true });
  });
}

function syncEntity(id, x, y, hp, now, onDamaged) {
  let tr = trackers.get(id);
  if (!tr || Math.abs(tr.tx - x) + Math.abs(tr.ty - y) > 6) {
    tr = {
      rx: x, ry: y, sx: x, sy: y, tx: x, ty: y,
      moveStart: 0, flip: false, phase: Math.random() * Math.PI * 2,
      lastHp: hp, hurtUntil: 0, lungeX: 0, lungeY: 0, lungeUntil: 0
    };
    trackers.set(id, tr);
    return tr;
  }
  if (tr.tx !== x || tr.ty !== y) {
    if (x < tr.tx) tr.flip = true;
    else if (x > tr.tx) tr.flip = false;
    tr.sx = tr.rx; tr.sy = tr.ry;
    tr.tx = x; tr.ty = y;
    tr.moveStart = now;
  }
  if (hp != null && tr.lastHp != null && hp < tr.lastHp) {
    tr.hurtUntil = now + 200;
    if (onDamaged) onDamaged(tr);
  }
  tr.lastHp = hp;

  // 配合 0.24 秒極速跑圖，縮短移動補間至 110ms 令高速連走更乾脆利落
  const moveDur = 110;
  if (now - tr.moveStart < moveDur) {
    const t = (now - tr.moveStart) / moveDur;
    const ease = 1 - (1 - t) * (1 - t);
    tr.rx = tr.sx + (tr.tx - tr.sx) * ease;
    tr.ry = tr.sy + (tr.ty - tr.sy) * ease;
    tr.hop = Math.sin(t * Math.PI) * 0.20;
    tr.tilt = Math.sin(t * Math.PI * 2) * 0.08;
  } else {
    tr.rx = tr.tx; tr.ry = tr.ty;
    tr.hop = 0; tr.tilt = 0;
  }
  return tr;
}

function spawnAttackFx(x, y, job, now) {
  const color = job === 'MAGE' ? '#ff7bb0' : job === 'RANGER' ? '#50e0e1' : '#ffc857';
  fxList.push({ x, y, color, job: job || 'WARRIOR', start: now, dur: 230 });
}

export function spawnProjectileFx(sx, sy, tx, ty, style = 'arrow') {
  const pTr = trackers.get('player');
  if (pTr) {
    if (tx < sx) pTr.flip = true;
    else if (tx > sx) pTr.flip = false;
  }
  projectiles.push({ sx, sy, tx, ty, style, start: performance.now(), dur: 150 });
}

export function spawnChestOpenFx(x, y, tier = 'wood') {
  const now = performance.now();
  const cfg = CHEST_TIERS[tier] || CHEST_TIERS.wood;
  const colMain = cfg.particleCol || '#fde047';
  const colSub = tier === 'gold' ? '#ffffff' : tier === 'silver' ? '#e0f2fe' : '#fb923c';

  lightPillars.push({ x, y, color: colMain, start: now, dur: tier === 'gold' ? 980 : 720, wide: tier === 'gold' ? 1.4 : 1.05 });

  const count = tier === 'gold' ? 42 : 30;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
    const spd = 0.6 + Math.random() * 1.9;
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (0.6 + Math.random() * 0.9),
      gravity: 2.6,
      size: 4 + Math.floor(Math.random() * 5),
      color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? colMain : colSub),
      start: now,
      dur: 520 + Math.random() * 340
    });
  }
}

export function spawnDeathBurstFx(x, y, color = '#50e0e1', isBoss = false) {
  const now = performance.now();
  const count = isBoss ? 38 : 16;
  if (isBoss) lightPillars.push({ x, y, color, start: now, dur: 850, wide: 1.4 });
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 0.4 + Math.random() * (isBoss ? 2.2 : 1.3);
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.45,
      gravity: 2.0,
      size: isBoss ? 6 : 4,
      color: i % 3 === 0 ? '#ffffff' : color,
      start: now,
      dur: 380 + Math.random() * 260
    });
  }
}

export function spawnPickupFx(x, y, color = '#fde047') {
  const now = performance.now();
  for (let i = 0; i < 12; i++) {
    const ang = (Math.PI * 2 * i) / 12;
    particles.push({
      x, y,
      vx: Math.cos(ang) * 0.65,
      vy: -0.9 - Math.random() * 0.9,
      gravity: 0.4,
      size: 4,
      color: i % 2 === 0 ? '#ffffff' : color,
      start: now,
      dur: 360 + Math.random() * 160
    });
  }
}

function drawMinimapToCanvas(cv, d) {
  if (!cv || !d) return;
  const ctx = cv.getContext('2d');
  const s = cv.width / d.size;
  ctx.clearRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < d.size; y++) {
    for (let x = 0; x < d.size; x++) {
      const seen = d.discovered.has(`${x},${y}`);
      ctx.fillStyle = seen ? (d.grid[y][x] ? '#275978' : '#030811') : '#06111c';
      ctx.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s));
    }
  }
  (d.chests || []).forEach((ch) => {
    if (!ch.opened && d.discovered.has(`${ch.x},${ch.y}`)) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(ch.x * s, ch.y * s, Math.max(4, s), Math.max(4, s));
    }
  });
  (d.groundDrops || []).forEach((gd) => {
    if (d.discovered.has(`${gd.x},${gd.y}`)) {
      ctx.fillStyle = gd.kind === 'equip' ? '#c084fc' : '#fde047';
      ctx.fillRect(gd.x * s, gd.y * s, Math.max(3.5, s * 0.9), Math.max(3.5, s * 0.9));
    }
  });
  // 小地圖清楚標示回城魔法陣（青藍色）
  if (d.tiles.portal?.active && d.discovered.has(`${d.tiles.portal.x},${d.tiles.portal.y}`)) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(d.tiles.portal.x * s - 0.5, d.tiles.portal.y * s - 0.5, Math.max(4.8, s * 1.15), Math.max(4.8, s * 1.15));
  }
  if (d.tiles.stairs?.active && d.discovered.has(`${d.tiles.stairs.x},${d.tiles.stairs.y}`)) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(d.tiles.stairs.x * s, d.tiles.stairs.y * s, Math.max(4.5, s), Math.max(4.5, s));
  }
  d.enemies.forEach((e) => {
    if (d.discovered.has(`${e.x},${e.y}`)) {
      if (e.isRare) {
        ctx.fillStyle = Math.floor(performance.now() / 250) % 2 === 0 ? '#fde047' : '#f43f5e';
        ctx.fillRect(e.x * s - 1, e.y * s - 1, Math.max(5.5, s * 1.3), Math.max(5.5, s * 1.3));
      } else {
        ctx.fillStyle = '#ff6f91';
        ctx.fillRect(e.x * s, e.y * s, Math.max(3.5, s), Math.max(3.5, s));
      }
    }
  });
  ctx.fillStyle = '#50e0e1';
  ctx.fillRect(d.player.x * s, d.player.y * s, Math.max(4.5, s), Math.max(4.5, s));
}

function updateHudDom(state, zoneFor, BOSSES, tx) {
  const d = state.dungeon;
  if (!d) return;
  ensureFloatingMiniMapDom();

  const z = zoneFor(d.floor);
  const pct = Math.min(100, Math.floor((d.discovered.size / (d.size * d.size)) * 100)) + '%';
  const elFloor = document.getElementById('floorLabel');
  const elZone = document.getElementById('zoneLabel');
  const elProg = document.getElementById('floorProgress');
  const flPct = document.getElementById('floatMapPct');
  const mapBtn = document.getElementById('mapButton');
  if (elFloor) elFloor.textContent = d.floor;
  if (elZone) elZone.textContent = tx(z.zh, z.en);
  if (elProg) elProg.textContent = pct;
  if (flPct) flPct.textContent = pct;
  if (mapBtn) {
    const nV = VIEWPORT_CONFIG.normalView;
    const wV = VIEWPORT_CONFIG.wideView;
    mapBtn.textContent = d.zoomOut
      ? tx(`🔍 視角 ${nV}×${nV}`, `Zoom ${nV}×${nV}`)
      : tx(`🔍 視角 ${wV}×${wV}`, `Zoom ${wV}×${wV}`);
  }

  const b = document.getElementById('bossBanner');
  if (b) {
    if (d.floor % 5 === 0 && !d.bossDefeated && !d._bannerShown) d._bannerShown = Date.now();
    if (d.floor % 5 === 0 && !d.bossDefeated && Date.now() - d._bannerShown < 2000) {
      const boss = BOSSES[Math.min(BOSSES.length - 1, d.floor / 5 - 1)];
      b.classList.remove('hidden');
      b.textContent = `⚠️ BOSS ${d.floor}F\nLv.${boss.level || d.floor + 2} ${tx(boss.nameZh, boss.nameEn)}\n【${boss.gimmick}】`;
    } else {
      b.classList.add('hidden');
    }
  }
  const rg = document.getElementById('runGold'), re = document.getElementById('runExp'), rk = document.getElementById('runKills');
  if (rg) rg.textContent = d.runGold;
  if (re) re.textContent = d.runExp;
  if (rk) rk.textContent = d.runKills;

  if (miniMapOpen) {
    drawMinimapToCanvas(document.getElementById('floatingMinimapCanvas'), d);
  }
}

function drawFrame(now) {
  const { state, zoneFor, statsFn, tx } = engineRefs;
  const d = state.dungeon;
  if (!d) return;
  const c = document.getElementById('dungeonCanvas');
  if (!c) return;
  if (c.width < 792) { c.width = 792; c.height = 792; }
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const view = d.zoomOut ? VIEWPORT_CONFIG.wideView : VIEWPORT_CONFIG.normalView;
  const half = (view - 1) / 2;
  const tile = c.width / view;
  ctx.clearRect(0, 0, c.width, c.height);

  const p = state.player?.rpg || {};
  const st = statsFn ? statsFn() : { maxHp: 100, maxMp: 30 };
  const job = p.job || 'WARRIOR';
  const pTr = syncEntity('player', d.player.x, d.player.y, p.hp ?? st.maxHp, now);

  const camX = pTr.rx - half, camY = pTr.ry - half;
  const z = zoneFor(d.floor);
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);
  const atkRange = job === 'RANGER' ? 3 : (job === 'MAGE' ? (state.mageAtkMode === 'melee' ? 1 : 2) : 1);

  const startX = Math.floor(camX) - 1, startY = Math.floor(camY) - 1;
  for (let gy = startY; gy <= startY + view + 2; gy++) {
    for (let gx = startX; gx <= startX + view + 2; gx++) {
      const px = Math.floor((gx - camX) * tile);
      const py = Math.floor((gy - camY) * tile);
      const drawTileSize = Math.ceil(tile) + 1;
      const seen = d.discovered.has(`${gx},${gy}`);
      if (!seen) {
        ctx.fillStyle = '#02060c';
        ctx.fillRect(px, py, drawTileSize, drawTileSize);
        continue;
      }

      const walk = d.grid[gy]?.[gx] === 1;
      const hash = Math.abs((gx * 73856093) ^ (gy * 19349663));
      if (!walk) {
        const wVar = hash % 11 === 0 ? 1 : 0;
        const wallCv = getZoneTileCanvas(z.idx || 0, wVar, true);
        ctx.drawImage(wallCv, px, py, drawTileSize, drawTileSize);
        if (Math.abs(gx - d.player.x) > 7 || Math.abs(gy - d.player.y) > 7) {
          ctx.fillStyle = 'rgba(2, 6, 12, 0.42)';
          ctx.fillRect(px, py, drawTileSize, drawTileSize);
        }
        continue;
      }

      const fVar = hash % 13 === 0 ? 2 : (hash % 5 === 0 ? 1 : 0);
      const floorCv = getZoneTileCanvas(z.idx || 0, fVar, false);
      ctx.drawImage(floorCv, px, py, drawTileSize, drawTileSize);

      const gridDist = Math.max(Math.abs(gx - d.player.x), Math.abs(gy - d.player.y));
      if (atkRange > 1 && gridDist >= 1 && gridDist <= atkRange) {
        ctx.strokeStyle = job === 'RANGER' ? 'rgba(80, 224, 225, 0.30)' : 'rgba(255, 123, 176, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 1, py + 1, tile - 2, tile - 2);
      }

      if (Math.abs(gx - d.player.x) > 7 || Math.abs(gy - d.player.y) > 7) {
        ctx.fillStyle = 'rgba(2, 6, 12, 0.38)';
        ctx.fillRect(px, py, drawTileSize, drawTileSize);
      }
    }
  }

  const sightR = VIEWPORT_CONFIG.sightRadius || 7;
  const inSight = (x, y) => Math.abs(x - d.player.x) <= sightR && Math.abs(y - d.player.y) <= sightR;

  // 繪製回城魔法陣（只要已探索過即持續微光顯示，方便玩家找路回城）
  if (d.tiles.portal.active && (inSight(d.tiles.portal.x, d.tiles.portal.y) || d.discovered.has(`${d.tiles.portal.x},${d.tiles.portal.y}`))) {
    const px = (d.tiles.portal.x - camX + 0.5) * tile;
    const py = (d.tiles.portal.y - camY + 0.5) * tile;
    ctx.save();
    ctx.globalAlpha = inSight(d.tiles.portal.x, d.tiles.portal.y) ? 1 : 0.55;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, tile * (0.36 + pulse * 0.05), 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(px, py);
    ctx.rotate(now * 0.0025);
    ctx.strokeStyle = '#50e0e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(-tile * 0.29, -tile * 0.29, tile * 0.58, tile * 0.58);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#a7ffff';
    ctx.strokeRect(-tile * 0.22, -tile * 0.22, tile * 0.44, tile * 0.44);
    ctx.restore();
  }

  if (d.tiles.stairs.active && (inSight(d.tiles.stairs.x, d.tiles.stairs.y) || d.discovered.has(`${d.tiles.stairs.x},${d.tiles.stairs.y}`))) {
    const sx = (d.tiles.stairs.x - camX) * tile, sy = (d.tiles.stairs.y - camY) * tile;
    const pad = Math.floor(tile * 0.16);
    ctx.fillStyle = '#040b14';
    ctx.fillRect(sx + pad, sy + pad, tile - pad * 2, tile - pad * 2);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + pad, sy + pad, tile - pad * 2, tile - pad * 2);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255, 200, 87, ${0.95 - i * 0.22})`;
      ctx.fillRect(sx + pad + 4 + i * 3, sy + pad + 5 + i * Math.floor(tile * 0.16), tile - (pad + 4 + i * 3) * 2, 5);
    }
  }

  const actors = [];

  (d.chests || []).forEach((ch) => {
    if (!d.discovered.has(`${ch.x},${ch.y}`)) return;
    actors.push({
      y: ch.y - 0.05,
      draw: () => {
        const cx = (ch.x - camX + 0.5) * tile;
        const cy = (ch.y - camY + 0.84) * tile;
        const sp = getChestPixelSprite(ch.tier, ch.opened);
        const sz = tile * 0.78;
        const bounce = !ch.opened ? Math.abs(Math.sin(now * 0.004 + ch.x)) * 2.5 : 0;

        if (!ch.opened) {
          const glowCol = ch.tier === 'gold' ? 'rgba(251, 191, 36, 0.45)' : ch.tier === 'silver' ? 'rgba(56, 189, 248, 0.36)' : 'rgba(217, 119, 6, 0.28)';
          ctx.fillStyle = glowCol;
          ctx.beginPath();
          ctx.ellipse(cx, cy - 4, tile * 0.36, tile * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, cx - sz / 2, cy - sz - bounce, sz, sz);
      }
    });
  });

  (d.groundDrops || []).forEach((gd, gIdx) => {
    if (!inSight(gd.x, gd.y) && !d.discovered.has(`${gd.x},${gd.y}`)) return;
    actors.push({
      y: gd.y - 0.02,
      draw: () => {
        let gx = gd.x, gy = gd.y, arcH = 0;
        if (gd.spawnAt && now < gd.spawnAt) return;
        if (gd.spawnAt && now - gd.spawnAt < gd.bounceDur) {
          const t = (now - gd.spawnAt) / gd.bounceDur;
          gx = gd.sx + (gd.x - gd.sx) * t;
          gy = gd.sy + (gd.y - gd.sy) * t;
          arcH = Math.abs(Math.sin(t * Math.PI * 1.5)) * (1 - t * 0.35) * tile * 0.85;
        } else {
          arcH = (0.5 + 0.5 * Math.sin(now * 0.005 + gd.x * 2 + gd.y)) * 4;
        }

        const px = (gx - camX + 0.5) * tile;
        const py = (gy - camY + 0.82) * tile;

        const isEquip = gd.kind === 'equip';
        const rKey = isEquip ? (gd.rarity || 'white') : (gd.kind === 'gold' ? 'gold' : 'blue');
        const rMeta = RARITY_TIERS[rKey] || RARITY_TIERS.white;

        ctx.save();
        ctx.fillStyle = isEquip ? rMeta.glow : (gd.kind === 'gold' ? 'rgba(251, 191, 36, 0.35)' : 'rgba(96, 165, 250, 0.35)');
        ctx.beginPath();
        ctx.ellipse(px, py - 2, tile * (isEquip ? 0.33 : 0.24), tile * (isEquip ? 0.14 : 0.10), 0, 0, Math.PI * 2);
        ctx.fill();

        if (isEquip) {
          ctx.strokeStyle = rMeta.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(px, py - 2, tile * (0.26 + pulse * 0.08), tile * (0.11 + pulse * 0.03), 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalCompositeOperation = 'lighter';
          const hasPfx = Boolean(gd.item?.hasSpecialPrefix);
          const beamH = tile * ((rMeta.beamTiles || 1.1) + (hasPfx ? 0.45 : 0)) * (0.92 + pulse * 0.16);
          const outerW = Math.max(14, (rMeta.beamWidth || 16) * (tile / 64));
          const coreW = Math.max(5, outerW * 0.36);

          const outerGrad = ctx.createLinearGradient(px, py - 2, px, py - 2 - beamH);
          outerGrad.addColorStop(0, rMeta.color);
          outerGrad.addColorStop(0.55, rMeta.glow);
          outerGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = outerGrad;
          ctx.fillRect(px - outerW / 2, py - 2 - beamH, outerW, beamH);

          const coreGrad = ctx.createLinearGradient(px, py - 2, px, py - 2 - beamH * 0.9);
          coreGrad.addColorStop(0, '#ffffff');
          coreGrad.addColorStop(0.4, rMeta.color);
          coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = coreGrad;
          ctx.fillRect(px - coreW / 2, py - 2 - beamH * 0.9, coreW, beamH * 0.9);

          const moteCount = rMeta.rank >= 3 || hasPfx ? 4 : 2;
          for (let m = 0; m < moteCount; m++) {
            const prog = ((now * 0.0012 + m * 0.27 + gIdx * 0.19) % 1);
            const mx = px + Math.sin(now * 0.006 + m * 2) * (outerW * 0.28);
            const my = py - 6 - prog * (beamH * 0.85);
            ctx.globalAlpha = 1 - prog;
            ctx.fillStyle = m % 2 === 0 ? '#ffffff' : rMeta.color;
            ctx.fillRect(mx - 2, my - 2, 4, 4);
          }

          if (rMeta.rank >= 3 || hasPfx) {
            const starY = py - 4 - beamH * 0.86;
            const arm = (hasPfx ? 10 : 7) * (0.85 + pulse * 0.35);
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = hasPfx ? '#fde047' : '#ffffff';
            ctx.fillRect(px - arm, starY - 1.5, arm * 2, 3);
            ctx.fillRect(px - 1.5, starY - arm, 3, arm * 2);
          }
        }
        ctx.restore();

        const spKind = gd.kind === 'potion' ? (gd.potionType || 'hp') : gd.kind;
        const sp = getLootPixelSprite(spKind, gd.rarity || 'white', gd.slot || 'weapon');
        const sz = tile * 0.56;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, px - sz / 2, py - sz - arcH, sz, sz);
      }
    });
  });

  const drawAnimatedActor = (tr, actorObj, scaleMult, isFlying, isBoss, hpRatio, isPlayer, inAtkRange) => {
    const basePx = (tr.rx - camX + 0.5) * tile;
    const basePy = (tr.ry - camY + (isPlayer ? 0.78 : 0.85)) * tile;
    const isRare = Boolean(actorObj?.isRare);

    let lx = 0, ly = 0;
    if (now < tr.lungeUntil) {
      const lt = 1 - (tr.lungeUntil - now) / 160;
      const punch = Math.sin(lt * Math.PI);
      lx = tr.lungeX * punch * tile * 0.36;
      ly = tr.lungeY * punch * tile * 0.36;
    }

    const wave = Math.sin(now * 0.0055 + tr.phase);
    const hoverPx = isFlying ? (6 + wave * 4) : 0;
    const hopPx = (tr.hop || 0) * tile;
    const squashX = isFlying ? 1 : (1 - wave * 0.045);
    const stretchY = isFlying ? 1 : (1 + wave * 0.065);
    const hurtShake = now < tr.hurtUntil ? Math.sin(now * 0.09) * 4.5 : 0;

    if (!isPlayer && inAtkRange) {
      ctx.save();
      ctx.translate(basePx, basePy - 3);
      ctx.scale(1, 0.45);
      ctx.strokeStyle = `rgba(255, 200, 87, ${0.42 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 🌟 變異稀有怪專屬雙層霓虹紫金旋轉光環與升騰粒子
    if (isRare) {
      ctx.save();
      ctx.translate(basePx, basePy - 4);
      ctx.scale(1, 0.52);
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(0, 0, tile * (0.62 + pulse * 0.05), 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(now * 0.004);
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isBoss || actorObj?.isElite) {
      ctx.save();
      ctx.translate(basePx, basePy - 4);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = isBoss ? `rgba(255, 111, 145, ${0.5 + pulse * 0.4})` : `rgba(251, 191, 36, ${0.45 + pulse * 0.35})`;
      ctx.lineWidth = isBoss ? 3.5 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, tile * (isBoss ? 0.58 : 0.44), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const shadowScale = Math.max(0.55, 1 - (hoverPx + hopPx) / (tile * 1.1));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(basePx + lx, basePy - 2 + ly, tile * 0.31 * shadowScale * scaleMult, tile * 0.12 * shadowScale * scaleMult, 0, 0, Math.PI * 2);
    ctx.fill();

    const targetSize = tile * 0.92 * scaleMult;
    ctx.save();
    ctx.translate(basePx + lx + hurtShake, basePy - hoverPx - hopPx + ly);
    ctx.rotate(tr.tilt || 0);
    ctx.scale((tr.flip ? -1 : 1) * squashX, stretchY);

    if (now < tr.hurtUntil) {
      ctx.filter = 'brightness(2.4) saturate(1.6)';
    } else if (isRare) {
      // 稀有怪特殊幻彩突變色調（明顯異於一般小怪）
      const hueDeg = Math.round(135 + Math.sin(now * 0.004) * 45);
      ctx.filter = `hue-rotate(${hueDeg}deg) saturate(2.2) brightness(1.22) drop-shadow(0 0 6px #f43f5e)`;
    }

    if (isPlayer) {
      const sp = getHeroSkinRenderable(job, p.skin || 0, state.assets);
      const aspect = sp.bw / sp.bh;
      let drawW = targetSize, drawH = targetSize;
      if (aspect > 1) drawH = targetSize / aspect;
      else drawW = targetSize * aspect;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
    } else if (isBoss) {
      const im = state.assets?.bosses;
      const bossIdx = Math.max(0, Math.floor(d.floor / 5) - 1);
      if (im && im.complete && im.naturalWidth > 0) {
        const sp = getCleanSprite('bosses', bossIdx, im);
        const aspect = sp.bw / sp.bh;
        let drawW = targetSize, drawH = targetSize;
        if (aspect > 1) drawH = targetSize / aspect;
        else drawW = targetSize * aspect;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
      } else {
        const sp = getMobPixelSprite('m_neutron_arm');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -targetSize / 2, -targetSize, targetSize, targetSize);
      }
    } else {
      const sp = getMobPixelSprite(actorObj?.mobId || 'm_gear_slime');
      const aspect = sp.bw / sp.bh;
      let drawW = targetSize, drawH = targetSize;
      if (aspect > 1) drawH = targetSize / aspect;
      else drawW = targetSize * aspect;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
    }
    ctx.restore();

    if (isPlayer) {
      const curHp = Math.max(0, p.hp ?? st.maxHp);
      const curMp = Math.max(0, p.mp ?? st.maxMp);
      const bw = Math.max(38, tile * 0.70);
      const bx = basePx - bw / 2;
      const by = basePy + 3;
      ctx.fillStyle = 'rgba(4, 10, 18, 0.9)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 10);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(bx, by, bw * Math.min(1, curHp / Math.max(1, st.maxHp)), 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, by + 5, bw * Math.min(1, curMp / Math.max(1, st.maxMp)), 3);
    } else if (hpRatio != null && actorObj) {
      const bw = (isBoss || isRare) ? tile * 0.96 : tile * 0.68;
      const bh = (isBoss || isRare) ? 6 : 4.5;
      const bx = basePx - bw / 2;
      const by = basePy - targetSize - hoverPx - hopPx - 7;

      ctx.fillStyle = 'rgba(4, 10, 18, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = isRare ? '#e879f9' : (isBoss ? '#ff4f79' : (actorObj.isElite ? '#fbbf24' : '#7cf29a'));
      ctx.fillRect(bx, by, bw * Math.max(0, hpRatio), bh);

      const mLv = actorObj.level || d.floor;
      const mName = tx ? tx(actorObj.nameZh || actorObj.name, actorObj.nameEn || actorObj.name) : (actorObj.nameZh || actorObj.name || '');
      const prefix = isRare ? '🌟【稀有】' : (isBoss ? '👑 ' : (actorObj.isElite ? '⚡ ' : ''));
      const labelTxt = `${prefix}Lv.${mLv} ${mName}`;

      ctx.save();
      const fontSize = Math.max(10, Math.min(13, Math.round(tile * 0.175)));
      ctx.font = `700 ${fontSize}px "Segoe UI", "PingFang HK", "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const tw = ctx.measureText(labelTxt).width;
      const pillW = tw + 10, pillH = fontSize + 4;
      const lyTop = by - 3;

      ctx.fillStyle = isRare ? 'rgba(69, 10, 26, 0.92)' : 'rgba(4, 10, 20, 0.78)';
      ctx.fillRect(basePx - pillW / 2, lyTop - pillH, pillW, pillH);
      if (isRare) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(basePx - pillW / 2, lyTop - pillH, pillW, pillH);
      }
      ctx.fillStyle = isRare ? '#fde047' : (isBoss ? '#fda4af' : (actorObj.isElite ? '#fde047' : '#e2e8f0'));
      ctx.fillText(labelTxt, basePx, lyTop - 1);
      ctx.restore();
    }
  };

  const isBossFloor = d.floor % 5 === 0;
  d.enemies.forEach((e, idx) => {
    const eid = e.id || (e._vid = e._vid || `boss_${d.floor}_${idx}`);
    const gDist = Math.max(Math.abs(e.x - d.player.x), Math.abs(e.y - d.player.y));
    const tr = syncEntity(eid, e.x, e.y, e.hp, now, () => {
      if (gDist <= 1) {
        pTr.lungeX = Math.sign(e.x - d.player.x);
        pTr.lungeY = Math.sign(e.y - d.player.y);
        pTr.lungeUntil = now + 150;
      }
      if (e.x < d.player.x) pTr.flip = true;
      else if (e.x > d.player.x) pTr.flip = false;
      spawnAttackFx(e.x, e.y, job, now);
    });
    if (!inSight(e.x, e.y)) return;
    const label = e.name || e.nameZh || '';
    const flying = e.flying != null ? e.flying : FLYING_KEYWORDS.some((k) => label.includes(k));
    // 變異稀有怪放大至 1.55 倍（比精英及一般怪明顯大一截！）
    const scale = (e.isBoss || isBossFloor) ? 1.35 : (e.isRare ? 1.55 : (e.isElite ? 1.12 : 0.94));

    actors.push({
      y: tr.ry,
      draw: () => drawAnimatedActor(
        tr, e, scale, flying, !!(e.isBoss || isBossFloor),
        e.hp / (e.maxHp || e.hp || 1), false, gDist <= atkRange
      )
    });
  });

  actors.push({
    y: pTr.ry,
    draw: () => drawAnimatedActor(pTr, null, 1.02, false, false, null, true, false)
  });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

  for (let i = lightPillars.length - 1; i >= 0; i--) {
    const lp = lightPillars[i];
    const t = (now - lp.start) / lp.dur;
    if (t >= 1) { lightPillars.splice(i, 1); continue; }
    const cx = (lp.x - camX + 0.5) * tile;
    const cy = (lp.y - camY + 0.72) * tile;
    const alpha = Math.sin(t * Math.PI);
    const pw = tile * 0.65 * (lp.wide || 1) * (1 - t * 0.4);
    const ph = tile * 2.8 * (0.4 + t * 0.6);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.88;
    const grad = ctx.createLinearGradient(cx, cy, cx, cy - ph);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, lp.color);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - pw / 2, cy - ph, pw, ph);

    ctx.strokeStyle = lp.color;
    ctx.lineWidth = 3 * (1 - t);
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, tile * (0.25 + t * 1.35), tile * (0.12 + t * 0.62), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    const t = (now - pr.start) / pr.dur;
    if (t >= 1) { projectiles.splice(i, 1); continue; }
    const curX = (pr.sx + (pr.tx - pr.sx) * t - camX + 0.5) * tile;
    const curY = (pr.sy + (pr.ty - pr.sy) * t - camY + 0.45) * tile;
    const ang = Math.atan2(pr.ty - pr.sy, pr.tx - pr.sx);
    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(ang);
    if (pr.style === 'arrow') {
      ctx.strokeStyle = '#50e0e1';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(8, -3, 6, 6);
    } else {
      ctx.fillStyle = '#ff7bb0';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  for (let i = fxList.length - 1; i >= 0; i--) {
    const fx = fxList[i];
    const t = (now - fx.start) / fx.dur;
    if (t >= 1) { fxList.splice(i, 1); continue; }
    const cx = (fx.x - camX + 0.5) * tile;
    const cy = (fx.y - camY + 0.45) * tile;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 4.5 * (1 - t * 0.5);
    if (fx.job === 'WARRIOR') {
      ctx.beginPath();
      ctx.arc(0, 0, tile * (0.3 + t * 0.35), -Math.PI * 0.75 + t, Math.PI * 0.35 + t);
      ctx.stroke();
    } else if (fx.job === 'RANGER') {
      for (let k = 0; k < 4; k++) {
        const ang = (Math.PI / 2) * k + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 5, Math.sin(ang) * 5);
        ctx.lineTo(Math.cos(ang) * tile * 0.56 * t, Math.sin(ang) * tile * 0.56 * t);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = fx.color;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 / 6) * k + t * 2;
        const r = tile * 0.52 * t;
        ctx.fillRect(Math.cos(ang) * r - 4, Math.sin(ang) * r - 4, 7, 7);
      }
    }
    ctx.restore();
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    const t = (now - pt.start) / pt.dur;
    if (t >= 1) { particles.splice(i, 1); continue; }
    const dt = (now - pt.start) / 1000;
    const gx = pt.x + pt.vx * dt * 2.2;
    const gy = pt.y + pt.vy * dt * 2.2 + 0.5 * pt.gravity * dt * dt;
    const px = (gx - camX + 0.5) * tile;
    const py = (gy - camY + 0.55) * tile;
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    ctx.fillStyle = pt.color;
    const sz = Math.max(2, pt.size * (1 - t * 0.4));
    ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    ctx.restore();
  }
}

export function attachVisualEngine(state, zoneFor, BOSSES, tx, statsFn) {
  engineRefs = { state, zoneFor, BOSSES, tx, statsFn };
  injectEnhancementStyles();
  ensureFloatingMiniMapDom();
  const cv = document.getElementById('dungeonCanvas');
  if (cv && cv.width < 792) { cv.width = 792; cv.height = 792; }
  cleanStaticUiImages();
  if (loopStarted) return;
  loopStarted = true;

  const tick = (now) => {
    cleanStaticUiImages();
    if (engineRefs.state.dungeon && !document.getElementById('dungeonView')?.classList.contains('hidden')) {
      drawFrame(now);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function renderDungeonAnimated(state, zoneFor, BOSSES, tx, statsFn) {
  if (!engineRefs) attachVisualEngine(state, zoneFor, BOSSES, tx, statsFn);
  else if (statsFn) engineRefs.statsFn = statsFn;
  updateHudDom(state, zoneFor, BOSSES, tx);
  return true;
}
