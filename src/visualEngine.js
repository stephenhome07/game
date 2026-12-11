// src/visualEngine.js — 自動智能去背 + 60FPS 動態渲染引擎

const cellCache = new Map();
const trackers = new Map();
const fxList = [];
let loopStarted = false;
let engineRefs = null;

const HERO_COL = { WARRIOR: 0, RANGER: 1, MAGE: 2 };
const MOB_INDEX = {
  '水銀史萊姆': 0, '螺旋彈簧怪': 1, '音叉蝙蝠': 2,
  '試管毒菇': 3, '磁鐵魔偶': 4, '量子阿米巴': 5
};
const FLYING_KEYWORDS = ['蝙蝠', '阿米巴', '棱鏡', '蝠', '魔人', '熾天使', '惡魔', '死神', '金龍', '魔神'];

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

// 邊緣氾濫去背 (Flood-Fill Background Removal) + 自動裁邊置中
function cleanImageRegion(im, sx, sy, sw, sh, maxDim = 96, insetRatio = 0.03) {
  const padX = Math.floor(sw * insetRatio), padY = Math.floor(sh * insetRatio);
  const cropW = Math.max(1, sw - padX * 2), cropH = Math.max(1, sh - padY * 2);
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const w = Math.max(16, Math.round(cropW * scale));
  const h = Math.max(16, Math.round(cropH * scale));

  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, sx + padX, sy + padY, cropW, cropH, 0, 0, w, h);

  let imgData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch (e) {
    return { canvas: cv, bx: 0, by: 0, bw: w, bh: h };
  }

  const data = imgData.data;
  const palette = [];
  const addBorderSample = (x, y) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] < 20) return;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    if (minPaletteDist(r, g, b, palette) > 22 && palette.length < 10) {
      palette.push([r, g, b]);
    }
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
          visited[p] = 1;
          copy[i + 3] = 0;
          q[tail++] = p;
        }
      };

      for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
      for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }

      while (head < tail) {
        const p = q[head++];
        const x = p % w, y = (p / w) | 0;
        tryPush(x + 1, y); tryPush(x - 1, y);
        tryPush(x, y + 1); tryPush(x, y - 1);
      }

      // 柔化邊緣消除白邊/黑邊光暈
      let opaqueCount = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = y * w + x, i = p * 4;
          if (copy[i + 3] === 0) continue;
          const nearBg =
            (x > 0 && copy[i - 4 + 3] === 0) ||
            (x < w - 1 && copy[i + 4 + 3] === 0) ||
            (y > 0 && copy[i - w * 4 + 3] === 0) ||
            (y < h - 1 && copy[i + w * 4 + 3] === 0);
          if (nearBg) {
            const d = minPaletteDist(copy[i], copy[i + 1], copy[i + 2], palette);
            if (d < feather) {
              copy[i + 3] = Math.max(0, Math.floor(((d - threshold) / (feather - threshold)) * 255));
            }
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

  // 自動計算角色真實邊界，確保腳踩地板正中央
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
  const cleaned = cleanImageRegion(im, ix, iy, cellW, cellH, kind === 'bosses' ? 128 : 96, 0.035);
  cellCache.set(key, cleaned);
  return cleaned;
}

// 連登入畫面與城鎮介面的大圖也自動去背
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
    tr.hop = Math.sin(t * Math.PI) * 0.24;
    tr.tilt = Math.sin(t * Math.PI * 2) * 0.1;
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

export function attachVisualEngine(state, zoneFor, BOSSES, tx) {
  engineRefs = { state, zoneFor, BOSSES, tx };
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

export function renderDungeonAnimated(state, zoneFor, BOSSES, tx) {
  if (!engineRefs) attachVisualEngine(state, zoneFor, BOSSES, tx);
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
  if (elFloor) elFloor.textContent = d.floor;
  if (elZone) elZone.textContent = tx(z.zh, z.en);
  if (elProg) elProg.textContent = Math.min(100, Math.floor(d.discovered.size / (d.size * d.size) * 100)) + '%';

  const b = document.getElementById('bossBanner');
  if (b) {
    // 改為只在進場首 2.2 秒短暫提示或隱藏遮擋，避免蓋住整個戰鬥畫面！
    if (d.floor % 5 === 0 && !d.bossDefeated && !d._bannerShown) {
      d._bannerShown = Date.now();
    }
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

  // 更新右上小地圖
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
    ctx.fillRect(d.player.x * s, d.player.y * s, Math.max(3, s), Math.max(3, s));
    d.enemies.forEach((e) => {
      ctx.fillStyle = '#ff6f91';
      ctx.fillRect(e.x * s, e.y * s, Math.max(2, s), Math.max(2, s));
    });
  }
}

function drawFrame(now) {
  const { state, zoneFor } = engineRefs;
  const d = state.dungeon;
  if (!d) return;
  const c = document.getElementById('dungeonCanvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  const view = 13, tile = Math.floor(c.width / view);
  ctx.clearRect(0, 0, c.width, c.height);

  const job = state.player?.rpg?.job || 'WARRIOR';
  const pTr = syncEntity('player', d.player.x, d.player.y, state.player?.rpg?.hp ?? 100, now);

  // 相機平滑跟隨玩家視覺座標
  const camX = pTr.rx - 6, camY = pTr.ry - 6;
  const z = zoneFor(d.floor);
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);

  // 1. 繪製動態環境地磚與立體牆壁陰影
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
          ctx.fillStyle = '#132b43';
          ctx.fillRect(px, py + tile - 8, tile + 1, 8);
        }
        continue;
      }
      ctx.fillStyle = z.colors[0];
      ctx.fillRect(px, py, tile + 1, tile + 1);
      ctx.fillStyle = z.colors[1];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.globalAlpha = 1;

      if ((gx * 3 + gy * 5) % 9 === 0) {
        ctx.fillStyle = z.colors[2];
        ctx.globalAlpha = 0.35 + pulse * 0.45;
        ctx.fillRect(px + tile * 0.42, py + tile * 0.42, 4, 4);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(80, 224, 225, 0.09)';
      ctx.strokeRect(px, py, tile, tile);
    }
  }

  const inSight = (x, y) => Math.abs(x - d.player.x) <= 6 && Math.abs(y - d.player.y) <= 6;

  // 2. 繪製動態旋轉傳送陣與下樓梯
  if (d.tiles.portal.active && inSight(d.tiles.portal.x, d.tiles.portal.y)) {
    const px = (d.tiles.portal.x - camX + 0.5) * tile;
    const py = (d.tiles.portal.y - camY + 0.5) * tile;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(now * 0.0025);
    ctx.strokeStyle = '#50e0e1';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-tile * 0.28, -tile * 0.28, tile * 0.56, tile * 0.56);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#a7ffff';
    ctx.strokeRect(-tile * 0.22, -tile * 0.22, tile * 0.44, tile * 0.44);
    ctx.restore();
  }
  if (d.tiles.stairs.active && inSight(d.tiles.stairs.x, d.tiles.stairs.y)) {
    const sx = (d.tiles.stairs.x - camX) * tile, sy = (d.tiles.stairs.y - camY) * tile;
    ctx.fillStyle = '#040b14';
    ctx.fillRect(sx + 9, sy + 9, tile - 18, tile - 18);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255, 200, 87, ${0.85 - i * 0.22})`;
      ctx.fillRect(sx + 11 + i * 3, sy + 12 + i * 7, tile - 22 - i * 6, 4);
    }
  }

  // 角色與怪物通用動態繪製器
  const drawAnimatedActor = (tr, kind, spriteIdx, fallbackIcon, scaleMult, isFlying, isBoss, hpRatio) => {
    const basePx = (tr.rx - camX + 0.5) * tile;
    const basePy = (tr.ry - camY + 0.86) * tile;

    // 衝刺偏移 (Attack Lunge)
    let lx = 0, ly = 0;
    if (now < tr.lungeUntil) {
      const lt = 1 - (tr.lungeUntil - now) / 160;
      const punch = Math.sin(lt * Math.PI);
      lx = tr.lungeX * punch * tile * 0.38;
      ly = tr.lungeY * punch * tile * 0.38;
    }

    // 呼吸與飛行懸浮計算
    const wave = Math.sin(now * 0.0055 + tr.phase);
    const hoverPx = isFlying ? (6 + wave * 4) : 0;
    const hopPx = (tr.hop || 0) * tile;
    const squashX = isFlying ? 1 : (1 - wave * 0.045);
    const stretchY = isFlying ? 1 : (1 + wave * 0.065);
    const hurtShake = now < tr.hurtUntil ? Math.sin(now * 0.09) * 4 : 0;

    // BOSS 腳下氣場光環
    if (isBoss) {
      ctx.save();
      ctx.translate(basePx, basePy - 4);
      ctx.scale(1, 0.5);
      ctx.strokeStyle = `rgba(255, 111, 145, ${0.45 + pulse * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, tile * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 腳底動態橢圓陰影
    const shadowScale = Math.max(0.55, 1 - (hoverPx + hopPx) / (tile * 1.1));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(basePx + lx, basePy - 2 + ly, tile * 0.3 * shadowScale * scaleMult, tile * 0.12 * shadowScale * scaleMult, 0, 0, Math.PI * 2);
    ctx.fill();

    // 繪製去背後的像素精靈
    const im = state.assets[kind];
    const targetSize = tile * 0.92 * scaleMult;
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
      ctx.font = `${Math.floor(targetSize * 0.75)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(fallbackIcon || '👾', 0, 0);
    }
    ctx.restore();

    // 怪物頭頂即時血條
    if (hpRatio != null && hpRatio < 1) {
      const bw = tile * (isBoss ? 1.15 : 0.76);
      const bh = isBoss ? 6 : 4;
      const bx = basePx - bw / 2;
      const by = basePy - targetSize - hoverPx - hopPx - 8;
      ctx.fillStyle = 'rgba(4, 10, 18, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = isBoss ? '#ff4f79' : '#7cf29a';
      ctx.fillRect(bx, by, bw * Math.max(0, hpRatio), bh);
    }
  };

  // 3. 繪製所有視野內怪物（按 Y 軸排序製造前後景深）
  const actors = [];
  const isBossFloor = d.floor % 5 === 0;
  d.enemies.forEach((e, idx) => {
    const eid = e.id || (e._vid = e._vid || `boss_${d.floor}_${idx}`);
    const tr = syncEntity(eid, e.x, e.y, e.hp, now, () => {
      // 怪物扣血時：自動觸發玩家朝怪物衝刺 + 刀光/魔法粒子！
      pTr.lungeX = Math.sign(e.x - d.player.x);
      pTr.lungeY = Math.sign(e.y - d.player.y);
      if (pTr.lungeX < 0) pTr.flip = true;
      else if (pTr.lungeX > 0) pTr.flip = false;
      pTr.lungeUntil = now + 165;
      spawnAttackFx(e.x, e.y, job, now);
    });
    if (!inSight(e.x, e.y)) return;
    const label = e.name || e.nameZh || '';
    const flying = FLYING_KEYWORDS.some((k) => label.includes(k));
    const spIdx = isBossFloor
      ? Math.max(0, Math.floor(d.floor / 5) - 1)
      : (MOB_INDEX[label] ?? (idx % 20));
    actors.push({
      y: tr.ry,
      draw: () => drawAnimatedActor(
        tr, isBossFloor ? 'bosses' : 'mobs', spIdx, e.icon || '👾',
        isBossFloor ? 1.32 : 0.96, flying, isBossFloor, e.hp / (e.maxHp || e.hp || 1)
      )
    });
  });

  // 加入玩家並按 Y 軸繪製
  actors.push({
    y: pTr.ry,
    draw: () => drawAnimatedActor(pTr, 'hero', HERO_COL[job] ?? 0, '⚔️', 1.04, false, false, null)
  });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

  // 4. 繪製揮砍劍氣／光電箭束／元素爆炸特效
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
    ctx.lineWidth = 4 * (1 - t * 0.5);
    if (fx.job === 'WARRIOR') {
      ctx.beginPath();
      ctx.arc(0, 0, tile * (0.28 + t * 0.35), -Math.PI * 0.75 + t, Math.PI * 0.35 + t);
      ctx.stroke();
    } else if (fx.job === 'RANGER') {
      for (let k = 0; k < 4; k++) {
        const ang = (Math.PI / 2) * k + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 4, Math.sin(ang) * 4);
        ctx.lineTo(Math.cos(ang) * tile * 0.55 * t, Math.sin(ang) * tile * 0.55 * t);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = fx.color;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 / 6) * k + t * 2;
        const r = tile * 0.5 * t;
        ctx.fillRect(Math.cos(ang) * r - 3, Math.sin(ang) * r - 3, 6, 6);
      }
    }
    ctx.restore();
  }
}
