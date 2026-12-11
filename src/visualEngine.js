// src/visualEngine.js — 9x9 大視角 + 腳下 HP/MP 條 + 遠程投射物飛行特效 + 頭像與小人去背動畫引擎

const cellCache = new Map();
const trackers = new Map();
const fxList = [];
const projectiles = [];
let loopStarted = false;
let styleInjected = false;
let engineRefs = null;

const HERO_COL = { WARRIOR: 0, RANGER: 1, MAGE: 2 };
const MOB_INDEX = {
  '水銀史萊姆': 0, '螺旋彈簧怪': 1, '音叉蝙蝠': 2,
  '試管毒菇': 3, '磁鐵魔偶': 4, '量子阿米巴': 5
};
const FLYING_KEYWORDS = ['蝙蝠', '阿米巴', '棱鏡', '蝠', '魔人', '熾天使', '惡魔', '死神', '金龍', '魔神'];

function injectEnhancementStyles() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
    .dungeon-layout { grid-template-columns: minmax(0, 1fr) 310px !important; align-items: start; }
    .dungeon-stage { padding: 8px !important; }
    .dungeon-stage canvas { width: min(100%, 760px) !important; height: auto !important; border-radius: 4px; cursor: crosshair; }
    #playerAvatar { cursor: pointer; overflow: hidden; position: relative; border: 2px solid #50e0e1; transition: .15s; }
    #playerAvatar:hover { transform: scale(1.06); box-shadow: 0 0 10px rgba(80,224,225,.5); }
    #playerAvatar img { width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; display: block; }
    .mini-avatar { width: 24px; height: 24px; border-radius: 4px; object-fit: cover; image-rendering: pixelated; vertical-align: middle; margin-right: 5px; border: 1px solid #39688c; background: #071522; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
    .belt-slots { display: grid !important; grid-template-columns: repeat(4, 1fr) !important; gap: 8px !important; margin-top: 8px; }
    .belt-slot {
      aspect-ratio: 1; border: 2px solid #2a506d; background: #071522; border-radius: 4px;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      position: relative; font-size: 24px; cursor: pointer; padding: 2px; transition: .15s;
    }
    .belt-slot:hover:not(.empty) { border-color: #50e0e1; transform: translateY(-1px); background: #0d2438; }
    .belt-slot.empty { border: 2px dashed rgba(42, 80, 109, 0.55); background: rgba(5, 12, 22, 0.55); cursor: default; }
    .belt-slot.empty::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: rgba(141, 170, 193, 0.14); }
    .belt-slot.rarity-blue { border-color: #38bdf8; box-shadow: inset 0 0 8px rgba(56, 189, 248, 0.28); }
    .belt-slot.rarity-purple { border-color: #c084fc; box-shadow: inset 0 0 10px rgba(192, 132, 252, 0.35); }
    .belt-slot.rarity-gold { border-color: #ffc857; box-shadow: inset 0 0 12px rgba(255, 200, 87, 0.45); }
    .belt-slot .slot-tag { position: absolute; bottom: 2px; right: 4px; font: 9px 'Press Start 2P', monospace; color: #ffc857; text-shadow: 1px 1px 0 #000; }
    .belt-slot .slot-lbl { font-size: 10px; color: #b7d0e2; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }
    .chat-box { max-height: 320px; overflow-y: auto; display: grid; gap: 8px; padding-right: 4px; }
    .side-chat { max-height: 190px !important; overflow-y: auto; display: grid; gap: 6px; }
    .chat-item { border-bottom: 1px solid rgba(42, 80, 109, 0.65); padding: 6px 2px; font-size: 12px; }
    .chat-meta { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 3px; }
    .chat-author { color: #50e0e1; font-weight: 700; font-size: 11px; display: flex; align-items: center; }
    .chat-time { color: #8daac1; font-size: 10px; white-space: nowrap; font-family: monospace; }
    .chat-body { color: #eff8ff; line-height: 1.45; word-break: break-word; white-space: pre-wrap; margin: 0; }
    .custom-modal-card { width: min(580px, 100%); max-height: 86vh; overflow-y: auto; padding: 22px; }
    .stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 8px; }
    .stat-line { display: flex; justify-content: space-between; align-items: center; background: #081726; border: 1px solid #234661; padding: 7px 10px; border-radius: 4px; }
    .equip-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #081726; border: 1px solid #234661; padding: 9px 11px; border-radius: 4px; margin-top: 7px; }
    .atk-main-btn { background: linear-gradient(180deg, #2a6f8e, #153c56) !important; border: 2px solid #50e0e1 !important; color: #fff !important; font-weight: 800; }
    .danger-btn { border-color: #ff5c7c !important; color: #ff8fa3 !important; }
    .danger-btn:hover { background: rgba(255, 79, 109, 0.18) !important; }
    @media (max-width: 900px) { .dungeon-layout { grid-template-columns: 1fr !important; } }
  `;
  document.head.appendChild(st);
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function minPaletteDist(r, g, b, palette) {
  let best = 999;
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    const d = colorDist(r, g, b, p[0], p[1], p[2]);
    if (d < best) best = d;
  }
  return best;
}

function cleanImageRegion(im, sx, sy, sw, sh, maxDim = 112, insetRatio = 0.03) {
  const padX = Math.floor(sw * insetRatio), padY = Math.floor(sh * insetRatio);
  const cropW = Math.max(1, sw - padX * 2), cropH = Math.max(1, sh - padY * 2);
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const w = Math.max(16, Math.round(cropW * scale));
  const h = Math.max(16, Math.round(cropH * scale));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, sx + padX, sy + padY, cropW, cropH, 0, 0, w, h);

  let imgData;
  try { imgData = ctx.getImageData(0, 0, w, h); } catch (e) { return { canvas: cv, bx: 0, by: 0, bw: w, bh: h }; }

  const data = imgData.data;
  const palette = [];
  const addBorderSample = (x, y) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] < 20) return;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    if (minPaletteDist(r, g, b, palette) > 22 && palette.length < 10) palette.push([r, g, b]);
  };

  for (let x = 0; x < w; x += 2) { addBorderSample(x, 0); addBorderSample(x, h - 1); }
  for (let y = 0; y < h; y += 2) { addBorderSample(0, y); addBorderSample(w - 1, y); }

  if (palette.length > 0) {
    const runFlood = (threshold, feather) => {
      const copy = new Uint8ClampedArray(data);
      const visited = new Uint8Array(w * h);
      const q = new Int32Array(w * h);
      let head = 0, tail = 0;

      const tryPush = (x, y) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const p = y * w + x;
        if (visited[p]) return;
        const i = p * 4;
        if (copy[i + 3] < 20 || minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette) <= threshold) {
          visited[p] = 1; copy[i + 3] = 0; q[tail++] = p;
        }
      };

      for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
      for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }

      while (head < tail) {
        const p = q[head++];
        const x = p % w, y = (p / w) | 0;
        tryPush(x + 1, y); tryPush(x - 1, y); tryPush(x, y + 1); tryPush(x, y - 1);
      }

      let opaqueCount = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = y * w + x, i = p * 4;
          if (copy[i + 3] === 0) continue;
          const nearBg =
            (x > 0 && copy[i - 4 + 3] === 0) || (x < w - 1 && copy[i + 4 + 3] === 0) ||
            (y > 0 && copy[i - w * 4 + 3] === 0) || (y < h - 1 && copy[i + w * 4 + 3] === 0);
          if (nearBg) {
            const d = minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette);
            if (d < feather) copy[i + 3] = Math.max(0, Math.floor(((d - threshold) / (feather - threshold)) * 255));
          }
          if (copy[i + 3] > 35) opaqueCount++;
        }
      }
      return { copy, opaqueCount };
    };

    let res = runFlood(46, 68);
    if (res.opaqueCount < w * h * 0.05) res = runFlood(24, 38);
    imgData.data.set(res.copy);
    ctx.putImageData(imgData, 0, 0);
  }

  let minX = w, minY = h, maxX = 0, maxY = 0, found = false;
  const finalData = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (finalData[(y * w + x) * 4 + 3] > 35) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }
  if (!found) return { canvas: cv, bx: 0, by: 0, bw: w, bh: h };
  return { canvas: cv, bx: minX, by: minY, bw: Math.max(1, maxX - minX + 1), bh: Math.max(1, maxY - minY + 1) };
}

function getCleanSprite(kind, index, im) {
  const cols = kind === 'hero' ? 3 : 5;
  const rows = kind === 'hero' ? 1 : 4;
  const safeIdx = ((index % (cols * rows)) + (cols * rows)) % (cols * rows);
  const key = `${kind}:${safeIdx}`;
  if (cellCache.has(key)) return cellCache.get(key);

  const cellW = im.naturalWidth / cols;
  const cellH = im.naturalHeight / rows;
  const ix = (safeIdx % cols) * cellW;
  const iy = Math.floor(safeIdx / cols) * cellH;
  const cleaned = cleanImageRegion(im, ix, iy, cellW, cellH, kind === 'bosses' ? 144 : 112, 0.035);
  cellCache.set(key, cleaned);
  return cleaned;
}

function cleanStaticUiImages() {
  document.querySelectorAll('.login-art img, #townHeroImage, .brand-emblem').forEach((img) => {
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

  const moveDur = 150;
  if (now - tr.moveStart < moveDur) {
    const t = (now - tr.moveStart) / moveDur;
    const ease = 1 - (1 - t) * (1 - t);
    tr.rx = tr.sx + (tr.tx - tr.sx) * ease;
    tr.ry = tr.sy + (tr.ty - tr.sy) * ease;
    tr.hop = Math.sin(t * Math.PI) * 0.22;
    tr.tilt = Math.sin(t * Math.PI * 2) * 0.09;
  } else {
    tr.rx = tr.tx; tr.ry = tr.ty;
    tr.hop = 0; tr.tilt = 0;
  }
  return tr;
}

function spawnAttackFx(x, y, job, now) {
  const color = job === 'MAGE' ? '#ff7bb0' : job === 'RANGER' ? '#50e0e1' : '#ffc857';
  fxList.push({ x, y, color, job: job || 'WARRIOR', start: now, dur: 260 });
}

// 弓箭與奧術魔彈遠程飛行特效
export function spawnProjectileFx(sx, sy, tx, ty, style = 'arrow') {
  const pTr = trackers.get('player');
  if (pTr) {
    if (tx < sx) pTr.flip = true;
    else if (tx > sx) pTr.flip = false;
  }
  projectiles.push({
    sx, sy, tx, ty,
    style, // 'arrow' | 'magic'
    start: performance.now(),
    dur: 170
  });
}

export function attachVisualEngine(state, zoneFor, BOSSES, tx, statsFn) {
  engineRefs = { state, zoneFor, BOSSES, tx, statsFn };
  injectEnhancementStyles();
  const cv = document.getElementById('dungeonCanvas');
  if (cv && cv.width < 720) { cv.width = 720; cv.height = 720; }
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

function updateHudDom(state, zoneFor, BOSSES, tx) {
  const d = state.dungeon;
  if (!d) return;
  const z = zoneFor(d.floor);
  const elFloor = document.getElementById('floorLabel');
  const elZone = document.getElementById('zoneLabel');
  const elProg = document.getElementById('floorProgress');
  const mapBtn = document.getElementById('mapButton');
  if (elFloor) elFloor.textContent = d.floor;
  if (elZone) elZone.textContent = tx(z.zh, z.en);
  if (elProg) elProg.textContent = Math.min(100, Math.floor(d.discovered.size / (d.size * d.size) * 100)) + '%';
  if (mapBtn) mapBtn.textContent = d.zoomOut ? tx('🔍 放大視角 (9×9)', 'Zoom In (9×9)') : tx('🗺️ 廣角視角 (13×13)', 'Zoom Out (13×13)');

  const b = document.getElementById('bossBanner');
  if (b) {
    if (d.floor % 5 === 0 && !d.bossDefeated && !d._bannerShown) d._bannerShown = Date.now();
    if (d.floor % 5 === 0 && !d.bossDefeated && Date.now() - d._bannerShown < 1800) {
      const boss = BOSSES[d.floor / 5 - 1];
      b.classList.remove('hidden');
      b.textContent = `⚠️ BOSS ${d.floor}F\n${tx(boss.nameZh, boss.nameEn)}\n【${boss.gimmick}】`;
    } else {
      b.classList.add('hidden');
    }
  }
  const rg = document.getElementById('runGold'), re = document.getElementById('runExp'), rk = document.getElementById('runKills');
  if (rg) rg.textContent = d.runGold;
  if (re) re.textContent = d.runExp;
  if (rk) rk.textContent = d.runKills;

  const cv = document.getElementById('minimap');
  if (cv) {
    const ctx = cv.getContext('2d'), s = cv.width / d.size;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < d.size; y++) {
      for (let x = 0; x < d.size; x++) {
        const seen = d.discovered.has(`${x},${y}`);
        ctx.fillStyle = seen ? (d.grid[y][x] ? '#24516b' : '#02070d') : '#06111c';
        ctx.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s));
      }
    }
    ctx.fillStyle = '#50e0e1';
    ctx.fillRect(d.player.x * s, d.player.y * s, Math.max(4, s), Math.max(4, s));
    d.enemies.forEach((e) => {
      ctx.fillStyle = '#ff6f91';
      ctx.fillRect(e.x * s, e.y * s, Math.max(3, s), Math.max(3, s));
    });
  }
}

function drawFrame(now) {
  const { state, zoneFor, statsFn } = engineRefs;
  const d = state.dungeon;
  if (!d) return;
  const c = document.getElementById('dungeonCanvas');
  if (!c) return;
  if (c.width < 720) { c.width = 720; c.height = 720; }
  const ctx = c.getContext('2d');

  const view = d.zoomOut ? 13 : 9;
  const half = (view - 1) / 2;
  const tile = c.width / view;
  ctx.clearRect(0, 0, c.width, c.height);

  const p = state.player?.rpg || {};
  const st = statsFn ? statsFn() : { maxHp: 100, maxMp: 30 };
  const job = p.job || 'WARRIOR';
  const pTr = syncEntity('player', d.player.x, d.player.y, p.hp ?? st.maxHp, now);

  const camX = pTr.rx - half, camY = pTr.ry - half;
  const z = zoneFor(d.floor);
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
  const atkRange = job === 'WARRIOR' ? 1 : 3;

  // 1. 迷宮地磚 + 遠程射程微光輔助提示
  const startX = Math.floor(camX) - 1, startY = Math.floor(camY) - 1;
  for (let gy = startY; gy <= startY + view + 2; gy++) {
    for (let gx = startX; gx <= startX + view + 2; gx++) {
      const px = (gx - camX) * tile, py = (gy - camY) * tile;
      const seen = d.discovered.has(`${gx},${gy}`);
      const walk = d.grid[gy]?.[gx] === 1;
      if (!seen) {
        ctx.fillStyle = '#02060c';
        ctx.fillRect(px, py, tile + 1, tile + 1);
        continue;
      }
      if (!walk) {
        ctx.fillStyle = '#071322';
        ctx.fillRect(px, py, tile + 1, tile + 1);
        if (d.grid[gy + 1]?.[gx] === 1) {
          ctx.fillStyle = '#14304b';
          ctx.fillRect(px, py + tile - 10, tile + 1, 10);
        }
        continue;
      }
      ctx.fillStyle = z.colors[0];
      ctx.fillRect(px, py, tile + 1, tile + 1);
      ctx.fillStyle = z.colors[1];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(px + 3, py + 3, tile - 6, tile - 6);
      ctx.globalAlpha = 1;

      if ((gx * 3 + gy * 5) % 9 === 0) {
        ctx.fillStyle = z.colors[2];
        ctx.globalAlpha = 0.35 + pulse * 0.45;
        ctx.fillRect(px + tile * 0.43, py + tile * 0.43, 5, 5);
        ctx.globalAlpha = 1;
      }

      // 弓手與法師 3 格射程微淡邊框提示
      const gridDist = Math.max(Math.abs(gx - d.player.x), Math.abs(gy - d.player.y));
      if (atkRange > 1 && gridDist >= 1 && gridDist <= atkRange) {
        ctx.strokeStyle = job === 'RANGER' ? 'rgba(80, 224, 225, 0.22)' : 'rgba(255, 123, 176, 0.22)';
      } else {
        ctx.strokeStyle = 'rgba(80, 224, 225, 0.1)';
      }
      ctx.lineWidth = 1;
      ctx.strokeRect(px, py, tile, tile);
    }
  }

  const inSight = (x, y) => Math.abs(x - d.player.x) <= 6 && Math.abs(y - d.player.y) <= 6;

  // 2. 傳送陣與下樓梯
  if (d.tiles.portal.active && inSight(d.tiles.portal.x, d.tiles.portal.y)) {
    const px = (d.tiles.portal.x - camX + 0.5) * tile;
    const py = (d.tiles.portal.y - camY + 0.5) * tile;
    ctx.save();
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
  if (d.tiles.stairs.active && inSight(d.tiles.stairs.x, d.tiles.stairs.y)) {
    const sx = (d.tiles.stairs.x - camX) * tile, sy = (d.tiles.stairs.y - camY) * tile;
    const pad = Math.floor(tile * 0.18);
    ctx.fillStyle = '#040b14';
    ctx.fillRect(sx + pad, sy + pad, tile - pad * 2, tile - pad * 2);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255, 200, 87, ${0.9 - i * 0.22})`;
      ctx.fillRect(sx + pad + 4 + i * 4, sy + pad + 5 + i * Math.floor(tile * 0.15), tile - (pad + 4 + i * 4) * 2, 5);
    }
  }

  // 3. 角色與怪物繪製器
  const drawAnimatedActor = (tr, kind, spriteIdx, fallbackIcon, scaleMult, isFlying, isBoss, hpRatio, isPlayer, inAtkRange) => {
    const basePx = (tr.rx - camX + 0.5) * tile;
    const basePy = (tr.ry - camY + (isPlayer ? 0.78 : 0.85)) * tile;

    let lx = 0, ly = 0;
    if (now < tr.lungeUntil) {
      const lt = 1 - (tr.lungeUntil - now) / 160;
      const punch = Math.sin(lt * Math.PI);
      lx = tr.lungeX * punch * tile * 0.36;
      ly = tr.lungeY * punch * tile * 0.36;
    }

    const wave = Math.sin(now * 0.0055 + tr.phase);
    const hoverPx = isFlying ? (7 + wave * 4.5) : 0;
    const hopPx = (tr.hop || 0) * tile;
    const squashX = isFlying ? 1 : (1 - wave * 0.045);
    const stretchY = isFlying ? 1 : (1 + wave * 0.065);
    const hurtShake = now < tr.hurtUntil ? Math.sin(now * 0.09) * 4.5 : 0;

    // 射程內可點擊鎖定準星環
    if (!isPlayer && inAtkRange) {
      ctx.save();
      ctx.translate(basePx, basePy - 3);
      ctx.scale(1, 0.45);
      ctx.strokeStyle = `rgba(255, 200, 87, ${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (isBoss) {
      ctx.save();
      ctx.translate(basePx, basePy - 4);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = `rgba(255, 111, 145, ${0.5 + pulse * 0.4})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const shadowScale = Math.max(0.55, 1 - (hoverPx + hopPx) / (tile * 1.1));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(basePx + lx, basePy - 2 + ly, tile * 0.31 * shadowScale * scaleMult, tile * 0.12 * shadowScale * scaleMult, 0, 0, Math.PI * 2);
    ctx.fill();

    const im = state.assets[kind];
    const targetSize = tile * 0.96 * scaleMult;
    ctx.save();
    ctx.translate(basePx + lx + hurtShake, basePy - hoverPx - hopPx + ly);
    ctx.rotate(tr.tilt || 0);
    ctx.scale((tr.flip ? -1 : 1) * squashX, stretchY);

    if (now < tr.hurtUntil) ctx.filter = 'brightness(2.4) saturate(1.6)';

    if (im && im.complete && im.naturalWidth > 0) {
      const sp = getCleanSprite(kind, spriteIdx, im);
      const aspect = sp.bw / sp.bh;
      let drawW = targetSize, drawH = targetSize;
      if (aspect > 1) drawH = targetSize / aspect;
      else drawW = targetSize * aspect;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sp.canvas, sp.bx, sp.by, sp.bw, sp.bh, -drawW / 2, -drawH, drawW, drawH);
    } else {
      ctx.font = `${Math.floor(targetSize * 0.78)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(fallbackIcon || '👾', 0, 0);
    }
    ctx.restore();

    if (isPlayer) {
      const curHp = Math.max(0, p.hp ?? st.maxHp);
      const curMp = Math.max(0, p.mp ?? st.maxMp);
      const pHpRatio = Math.max(0, Math.min(1, curHp / Math.max(1, st.maxHp)));
      const pMpRatio = Math.max(0, Math.min(1, curMp / Math.max(1, st.maxMp)));
      const barW = Math.round(tile * 0.84);
      const hpH = 6, mpH = 5;
      const bx = Math.round(basePx - barW / 2);
      const by = Math.round(basePy + 4);

      ctx.fillStyle = 'rgba(4, 10, 18, 0.92)';
      ctx.fillRect(bx - 2, by - 2, barW + 4, hpH + mpH + 5);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, by, barW, hpH);
      ctx.fillStyle = pHpRatio > 0.5 ? '#4ade80' : pHpRatio > 0.25 ? '#fbbf24' : '#ff4f6d';
      ctx.fillRect(bx, by, Math.round(barW * pHpRatio), hpH);

      if ((p.shield || 0) > 0) {
        ctx.strokeStyle = '#50e0e1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 1, by - 1, barW + 2, hpH + 2);
      }

      const mpY = by + hpH + 1;
      ctx.fillStyle = '#172554';
      ctx.fillRect(bx, mpY, barW, mpH);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, mpY, Math.round(barW * pMpRatio), mpH);
      return;
    }

    if (hpRatio != null && hpRatio < 1) {
      const bw = tile * (isBoss ? 1.15 : 0.78);
      const bh = isBoss ? 7 : 5;
      const bx = basePx - bw / 2;
      const by = basePy - targetSize - hoverPx - hopPx - 8;
      ctx.fillStyle = 'rgba(4, 10, 18, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = isBoss ? '#ff4f79' : '#7cf29a';
      ctx.fillRect(bx, by, bw * Math.max(0, hpRatio), bh);
    }
  };

  const actors = [];
  const isBossFloor = d.floor % 5 === 0;
  d.enemies.forEach((e, idx) => {
    const eid = e.id || (e._vid = e._vid || `boss_${d.floor}_${idx}`);
    const gDist = Math.max(Math.abs(e.x - d.player.x), Math.abs(e.y - d.player.y));
    const tr = syncEntity(eid, e.x, e.y, e.hp, now, () => {
      if (gDist <= 1) {
        pTr.lungeX = Math.sign(e.x - d.player.x);
        pTr.lungeY = Math.sign(e.y - d.player.y);
        pTr.lungeUntil = now + 165;
      }
      if (e.x < d.player.x) pTr.flip = true;
      else if (e.x > d.player.x) pTr.flip = false;
      spawnAttackFx(e.x, e.y, job, now);
    });
    if (!inSight(e.x, e.y)) return;
    const label = e.name || e.nameZh || '';
    const flying = FLYING_KEYWORDS.some((k) => label.includes(k));
    const spIdx = isBossFloor ? Math.max(0, Math.floor(d.floor / 5) - 1) : (MOB_INDEX[label] ?? (idx % 20));
    actors.push({
      y: tr.ry,
      draw: () => drawAnimatedActor(
        tr, isBossFloor ? 'bosses' : 'mobs', spIdx, e.icon || '👾',
        isBossFloor ? 1.35 : 1.0, flying, isBossFloor, e.hp / (e.maxHp || e.hp || 1), false, gDist <= atkRange
      )
    });
  });

  actors.push({
    y: pTr.ry,
    draw: () => drawAnimatedActor(pTr, 'hero', HERO_COL[job] ?? 0, '⚔️', 1.06, false, false, null, true, false)
  });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

  // 4. 繪製飛行弓箭與奧術魔彈軌跡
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
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.moveTo(14, 0); ctx.lineTo(4, -6); ctx.lineTo(4, 6);
      ctx.closePath();
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#ff7bb0');
      grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. 命中爆裂特效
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
}
