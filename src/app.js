// src/app.js — 1F/6F/11F...出發點、三階藥水(上限5支)、點擊道具詳情確認窗、RTDB全服戰報廣播與四大排行榜
import {
  PHY_CONFIG, CHEM_CONFIG, DEFAULT_RTDB_URL, ADMIN_DEFAULT, START_GOLD, VIEWPORT_CONFIG,
  DEMO_PRESETS, I18N, zoneFor, BOSSES, JOBS,
  STAT_GAIN, STAT_META, SKILLS, SKILL_UNLOCK_LV, TALENTS, ITEMS,
  EQUIP_ICON, CHAT_FILTER, FALLBACK_QUIZ, ASSET_PATHS
} from './gameData.js';

import {
  initDungeonLogic, stats, calcCombatPower, getMageBasicMpCost, nextExp, getRarityMeta,
  formatEquipNameHtml, equipSummary, generateEquipment, floatText,
  createDungeon, pickupGroundDropsAt, triggerActiveNormalAttack, useSkill, move
} from './dungeonLogic.js';

import {
  attachVisualEngine, renderDungeonAnimated, toggleMiniMapOverlay, HERO_SKINS, getHeroSkinDataUrl
} from './visualEngine.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  lang: localStorage.getItem('hoyu.lang') || 'zh',
  online: false,
  firebase: null,
  rosters: { phy: {}, chem: {}, lowerMap: {} },
  sid: '',
  teacher: false,
  teacherBossJump: false,
  player: null,
  dungeon: null,
  view: 'login',
  facility: 'dungeon',
  rankTab: 'floor', // 'floor' | 'cp' | 'level' | 'points'
  selectedFloor: 1,
  createJob: 'WARRIOR',
  createSkin: 1,
  mageAtkMode: 'magic',
  quizData: [...FALLBACK_QUIZ],
  quizTimerId: null,
  pending: null,
  confirmYes: null,
  confirmNo: null,
  leaderboard: [],
  chat: [],
  assets: {}
};

const tx = (zh, en) => (state.lang === 'zh' ? zh : (en || zh));
const isDemoSid = (sid) => Boolean(DEMO_PRESETS[String(sid || '').toLowerCase()]);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function hkWeek() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const y = now.getUTCFullYear();
  const jan1 = Date.UTC(y, 0, 1);
  const days = Math.floor((now.getTime() - jan1) / 86400000);
  return `${y}-W${String(Math.ceil((days + 1) / 7)).padStart(2, '0')}`;
}

// ==================== 預設角色結構與存檔工具 ====================
function defaultRpg() {
  return {
    job: null, skin: 1, avatar: null, avatarBanned: false,
    prestige: 0, level: 1, exp: 0,
    unspentStatPoints: 0, unspentTalentPoints: 0,
    maxUnlockedFloor: 1, highestClearedFloor: 0,
    clearedBossFloors: [],
    weeklyDiscountWeek: '', enrolledSubjects: ['PHY', 'CHEM'],
    baseStats: { hp: 100, mp: 30, str: 10, vit: 10, agi: 10, int: 10, spr: 10, luk: 10 },
    talents: { A1: 0, A2: 0, A3: 0, B1: 0, B2: 0, B3: 0 },
    unlockedSkills: [], equippedSkills: [null, null, null, null],
    equipment: { weapon: null, armor: null, accessory: null },
    inventory: [],
    belt: [
      { kind: 'item', type: 'hp', qty: 2 },
      { kind: 'item', type: 'mp', qty: 1 },
      { kind: 'item', type: 'escape', qty: 1 }
    ],
    statsRecord: { totalRuns: 0, bossKills: 0, quizCorrect: 0, quizTotal: 0 }
  };
}

function normalizeBelt(rawBelt) {
  if (!Array.isArray(rawBelt)) return defaultRpg().belt;
  return rawBelt
    .filter((x) => x && (x.kind === 'equip' || x.slot || (x.type && (x.qty ?? 1) > 0)))
    .slice(0, 8)
    .map((x) => {
      if (x.kind === 'equip' || x.slot) return { ...x, kind: 'equip' };
      const meta = ITEMS[x.type] || ITEMS.hp;
      const maxS = meta.maxStack || 5;
      return { kind: 'item', type: x.type, qty: Math.min(maxS, Math.max(1, Number(x.qty) || 1)) };
    });
}

function buildDemoAccount(demoKey) {
  const preset = DEMO_PRESETS[demoKey];
  const rpg = defaultRpg();
  rpg.job = preset.job;
  rpg.skin = preset.skin ?? 1;
  rpg.level = preset.level;
  rpg.baseStats = { ...JOBS[preset.job].stats };
  rpg.unspentStatPoints = (preset.level - 1) * 2;
  rpg.unspentTalentPoints = 2;
  rpg.maxUnlockedFloor = 26;
  rpg.highestClearedFloor = 25;
  rpg.clearedBossFloors = [5, 10, 15, 20, 25];
  const sks = SKILLS[preset.job]
    .filter((_, idx) => preset.level >= (SKILL_UNLOCK_LV[idx + 1] || 1))
    .map((s) => s[0]);
  rpg.unlockedSkills = sks;
  rpg.equippedSkills = [sks[0] || null, sks[1] || null, sks[2] || null, sks[3] || null];
  return {
    studentId: demoKey, name: preset.name, class: 'DEMO', num: '',
    points: 999, totalPointsEarned: 999, gold: 300, rpg
  };
}

function ensurePlayerShape(raw, sid) {
  const lower = String(sid || '').toLowerCase();
  if (!raw && DEMO_PRESETS[lower]) raw = buildDemoAccount(lower);
  const pts = Number(raw?.points) || 0;
  const totPts = Math.max(pts, Number(raw?.totalPointsEarned) || 0);
  const base = {
    studentId: sid,
    name: DEMO_PRESETS[lower]?.name || raw?.name || sid,
    class: raw?.class || '',
    num: raw?.num ?? '',
    cohort: raw?.cohort || '',
    lang: raw?.lang || state.lang,
    points: pts,
    totalPointsEarned: totPts,
    gold: Number(raw?.gold ?? START_GOLD),
    ...raw
  };
  base.totalPointsEarned = Math.max(Number(base.points) || 0, Number(base.totalPointsEarned) || 0);

  const defRpg = defaultRpg();
  base.rpg = {
    ...defRpg,
    ...(raw?.rpg || {}),
    skin: Number(raw?.rpg?.skin ?? 1),
    clearedBossFloors: Array.isArray(raw?.rpg?.clearedBossFloors) ? raw.rpg.clearedBossFloors : [],
    baseStats: { ...defRpg.baseStats, ...(raw?.rpg?.baseStats || {}) },
    talents: { ...defRpg.talents, ...(raw?.rpg?.talents || {}) },
    equipment: { ...defRpg.equipment, ...(raw?.rpg?.equipment || {}) },
    inventory: Array.isArray(raw?.rpg?.inventory) ? raw.rpg.inventory : [],
    belt: normalizeBelt(raw?.rpg?.belt),
    statsRecord: { ...defRpg.statsRecord, ...(raw?.rpg?.statsRecord || {}) }
  };

  if (base.rpg.job) {
    const unlocked = (SKILLS[base.rpg.job] || [])
      .filter((_, idx) => base.rpg.level >= (SKILL_UNLOCK_LV[idx + 1] || 1))
      .map((s) => s[0]);
    base.rpg.unlockedSkills = Array.from(new Set([...(base.rpg.unlockedSkills || []), ...unlocked]));
    if (!Array.isArray(base.rpg.equippedSkills) || base.rpg.equippedSkills.length !== 4) {
      base.rpg.equippedSkills = [unlocked[0] || null, unlocked[1] || null, unlocked[2] || null, unlocked[3] || null];
    }
  }
  return base;
}

function saveLocal() {
  if (!state.player || !state.sid) return;
  try {
    localStorage.setItem(`hoyu.rpg.${state.sid.toLowerCase()}`, JSON.stringify(state.player));
  } catch (e) {}
}

async function cloudSave() {
  saveLocal();
  if (!state.player || isDemoSid(state.sid) || !state.firebase?.gameDb) return;
  const p = state.player;
  const cpVal = calcCombatPower();
  const totalPts = Math.max(Number(p.totalPointsEarned) || 0, Number(p.points) || 0);

  try {
    const { gameDb, doc, setDoc } = state.firebase;
    await setDoc(doc(gameDb, 'players', p.studentId), {
      studentId: p.studentId,
      name: p.name || p.studentId,
      class: p.class || '',
      num: p.num ?? '',
      cohort: p.cohort || '',
      lang: p.lang || state.lang,
      points: Number(p.points) || 0,
      totalPointsEarned: totalPts,
      gold: Number(p.gold) || 0,
      rpg: p.rpg,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    if (state.firebase.rtdb && state.firebase.rtdbRef && state.firebase.rtdbSet) {
      await state.firebase.rtdbSet(state.firebase.rtdbRef(state.firebase.rtdb, `leaderboard/${p.studentId}`), {
        sid: p.studentId,
        name: p.name || p.studentId,
        class: p.class || '',
        job: p.rpg.job || 'NOVICE',
        skin: p.rpg.skin || 0,
        level: p.rpg.level || 1,
        prestige: p.rpg.prestige || 0,
        floor: p.rpg.highestClearedFloor || 0,
        cp: cpVal,
        points: Number(p.points) || 0,
        totalPoints: totalPts,
        avatar: p.rpg.avatar || null,
        updatedAt: Date.now()
      });
    }
  } catch (e) {
    console.warn('Cloud save warning:', e.message);
  }
}

// ==================== 全服即時戰況廣播與留言板同步 ====================
async function pushChatOrBroadcast(entry, syncToCloud = true) {
  state.chat.push(entry);
  if (state.chat.length > 50) state.chat = state.chat.slice(-50);
  renderSideChat();
  if (state.view === 'town' && state.facility === 'tavern') renderFacility();

  if (!syncToCloud || isDemoSid(state.sid)) return;
  if (state.firebase?.rtdb && state.firebase.rtdbRef && state.firebase.rtdbSet) {
    try {
      await state.firebase.rtdbSet(state.firebase.rtdbRef(state.firebase.rtdb, 'worldChat/messages'), state.chat.slice(-45));
    } catch (e) {}
  }
  if (state.firebase?.gameDb) {
    try {
      const { gameDb, doc, setDoc } = state.firebase;
      await setDoc(doc(gameDb, 'meta', 'rpgChat'), { messages: state.chat.slice(-45) }, { merge: true });
    } catch (e) {}
  }
}

function broadcastEvent(messageText) {
  if (!state.player) return;
  const displayName = `${state.player.class ? state.player.class + ' ' : ''}${state.player.name}`;
  const entry = {
    sid: 'SYSTEM',
    isSystem: true,
    name: '📢 迷宮快報',
    text: `【${displayName}】${messageText}`,
    ts: Date.now()
  };
  pushChatOrBroadcast(entry, !isDemoSid(state.sid));
}

// ==================== 資源載入與 Firebase 連接 ====================
function preloadSprites() {
  Object.entries(ASSET_PATHS).forEach(([key, src]) => {
    const img = new Image();
    img.src = src;
    state.assets[key] = img;
  });
}

async function loadQuiz() {
  try {
    const res = await fetch('./battleQuiz.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length) state.quizData = data;
    }
  } catch (e) {}
}

async function setupFirebase() {
  const badge = $('#connectionBadge');
  try {
    const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js');
    const { getFirestore, doc, getDoc, setDoc, collection, getDocs } = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js');

    const getOrInit = (cfg, name) => getApps().find((a) => a.name === name) || initializeApp(cfg, name);
    const phyApp = getOrInit(PHY_CONFIG, 'hoyuPhysics');
    const chemApp = getOrInit(CHEM_CONFIG, 'hoyuChem');
    const phyDb = getFirestore(phyApp);
    const chemDb = getFirestore(chemApp);

    const loadRoster = async (db, key) => {
      try {
        const snap = await getDoc(doc(db, 'meta', 'studentRoster'));
        if (snap.exists()) {
          const map = snap.data()?.students || {};
          state.rosters[key] = map;
          Object.keys(map).forEach((id) => { state.rosters.lowerMap[id.toLowerCase()] = id; });
        }
      } catch (e) {}
    };
    await Promise.all([loadRoster(phyDb, 'phy'), loadRoster(chemDb, 'chem')]);

    let hubCfg = null;
    for (const db of [phyDb, chemDb]) {
      try {
        const snap = await getDoc(doc(db, 'meta', 'gameHubConfig'));
        if (snap.exists()) {
          const d = snap.data() || {};
          const candidate = d.config?.projectId ? d.config : (d.projectId ? d : null);
          if (candidate?.projectId && candidate?.apiKey) { hubCfg = candidate; break; }
        }
      } catch (e) {}
    }

    let gameDb = null, rtdb = null, rtdbRef = null, rtdbSet = null;
    if (hubCfg) {
      const hubApp = getOrInit({ ...hubCfg, databaseURL: hubCfg.databaseURL || DEFAULT_RTDB_URL }, 'hoyuGameHub');
      gameDb = getFirestore(hubApp);
      try {
        const chatSnap = await getDoc(doc(gameDb, 'meta', 'rpgChat'));
        if (chatSnap.exists() && Array.isArray(chatSnap.data()?.messages)) {
          state.chat = chatSnap.data().messages.slice(-50);
          renderSideChat();
        }
      } catch (e) {}

      try {
        const rtdbMod = await import('https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js');
        rtdb = rtdbMod.getDatabase(hubApp);
        rtdbRef = rtdbMod.ref;
        rtdbSet = rtdbMod.set;

        // 即時監聽四大排行榜資料
        rtdbMod.onValue(rtdbRef(rtdb, 'leaderboard'), (snap) => {
          const val = snap.val() || {};
          state.leaderboard = Object.values(val).filter((x) => x && !isDemoSid(x.sid));
          if (state.view === 'town' && state.facility === 'tavern') renderFacility();
        });

        // 即時監聽全服留言板與 BOSS／神裝／升級捷報！
        rtdbMod.onValue(rtdbRef(rtdb, 'worldChat/messages'), (snap) => {
          const arr = snap.val();
          if (Array.isArray(arr) && arr.length) {
            state.chat = arr.slice(-50);
            renderSideChat();
            if (state.view === 'town' && state.facility === 'tavern') renderFacility();
          }
        });
      } catch (e) {}
    }

    state.firebase = { phyDb, chemDb, gameDb, doc, getDoc, setDoc, collection, getDocs, rtdb, rtdbRef, rtdbSet };
    state.online = true;
    if (badge) {
      badge.textContent = gameDb ? 'FIREBASE READY' : 'FIREBASE (NO HUB)';
      badge.classList.remove('offline');
      badge.classList.add('online');
    }
  } catch (e) {
    if (badge) badge.textContent = 'LOCAL MODE';
  }
}

// ==================== 通知、彈窗與問答系統 ====================
function updateI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
  $$('[data-i18n]').forEach((el) => {
    const k = el.dataset.i18n;
    if (I18N[state.lang]?.[k]) el.textContent = I18N[state.lang][k];
  });
  if ($('#langToggle')) $('#langToggle').textContent = state.lang === 'zh' ? 'EN' : '中';
  if ($('#loginLang')) $('#loginLang').value = state.lang;
}

function setNotice(msg, kind = '') {
  const el = $('#loginNotice');
  if (!el) return;
  el.textContent = msg;
  el.style.color = kind === 'good' ? '#7cf29a' : '#ff7bb0';
}

function showToast(msg, kind = 'good') {
  let box = $('#toastContainer');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastContainer';
    box.style.cssText = 'position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:6px;pointer-events:none;align-items:center';
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  const borderCol = kind === 'loot' ? '#fbbf24' : kind === 'bad' ? '#ff6f91' : '#50e0e1';
  t.style.cssText = `background:rgba(6,17,30,0.95);border:2px solid ${borderCol};color:#eff8ff;padding:8px 16px;border-radius:6px;font-weight:700;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,0.65)`;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

function log(htmlOrText, kind = '') {
  const box = $('#battleLog');
  if (!box) return;
  const p = document.createElement('p');
  if (kind) p.className = kind;
  p.innerHTML = htmlOrText;
  box.prepend(p);
  while (box.children.length > 35) box.lastChild.remove();
}

function ensureCustomModal() {
  let card = $('#customModal');
  if (!card) {
    card = document.createElement('div');
    card.id = 'customModal';
    card.className = 'custom-modal-card panel hidden';
    card.style.cssText = 'max-width:680px;width:94vw;max-height:86vh;overflow-y:auto;padding:20px';
    $('#modalLayer')?.appendChild(card);
  }
  return card;
}

function openCustomModal(html) {
  const card = ensureCustomModal();
  $('#modalLayer')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  card.classList.remove('hidden');
  card.innerHTML = html;
}

function showStory(title, text) {
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#storyModal')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#storyTitle').textContent = title;
  $('#storyText').textContent = text;
}

function openConfirm(title, text, onYes, onNo = null) {
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#confirmModal')?.classList.remove('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  state.confirmYes = onYes;
  state.confirmNo = onNo;
}

function clearQuizTimer() {
  if (state.quizTimerId) {
    clearInterval(state.quizTimerId);
    state.quizTimerId = null;
  }
}

function closeModals() {
  clearQuizTimer();
  $('#modalLayer')?.classList.add('hidden');
  $('#quizModal')?.classList.add('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#customModal')?.classList.add('hidden');
}

function askQuiz(kind, onCorrect, onWrong = () => {}) {
  clearQuizTimer();
  const subjects = state.player?.rpg?.enrolledSubjects || ['PHY', 'CHEM'];
  const pool = state.quizData.filter((q) => subjects.includes(q.subject));
  const q = pick(pool.length ? pool : state.quizData);
  const opts = shuffle(q.options_zh.map((txt, idx) => ({
    text: state.lang === 'zh' ? txt : (q.options_en?.[idx] || txt),
    correct: idx === q.ans
  })));

  state.pending = { q, opts, onCorrect, onWrong };
  ensureCustomModal().classList.add('hidden');
  $('#modalLayer')?.classList.remove('hidden');
  $('#quizModal')?.classList.remove('hidden');
  $('#storyModal')?.classList.add('hidden');
  $('#confirmModal')?.classList.add('hidden');
  $('#quizSubject').textContent = `${q.subject} ｜ ${q.difficulty || 'CONCEPT'}`;
  $('#quizQuestion').textContent = state.lang === 'zh' ? q.q_zh : (q.q_en || q.q_zh);
  $('#quizExplanation').textContent = '';
  $('#quizOptions').innerHTML = opts
    .map((o, i) => `<button data-quiz-index="${i}">${String.fromCharCode(65 + i)}. ${escapeHtml(o.text)}</button>`)
    .join('');

  const totalMs = 12000;
  const startAt = Date.now();
  if ($('#quizTimer')) $('#quizTimer').textContent = '12';
  if ($('#quizTimerBar')) $('#quizTimerBar').style.width = '100%';

  state.quizTimerId = setInterval(() => {
    const remain = Math.max(0, totalMs - (Date.now() - startAt));
    if ($('#quizTimer')) $('#quizTimer').textContent = String(Math.ceil(remain / 1000));
    if ($('#quizTimerBar')) $('#quizTimerBar').style.width = `${(remain / totalMs) * 100}%`;
    if (remain <= 0) {
      clearQuizTimer();
      answerQuiz(-1);
    }
  }, 100);
}

function answerQuiz(idx) {
  clearQuizTimer();
  if (!state.pending) return;
  const { q, opts, onCorrect, onWrong } = state.pending;
  state.pending = null;
  const chosen = idx >= 0 ? opts[idx] : null;
  const rec = state.player.rpg.statsRecord;
  rec.quizTotal = (rec.quizTotal || 0) + 1;
  const expTxt = state.lang === 'zh' ? (q.exp_zh || '') : (q.exp_en || q.exp_zh || '');

  if (chosen?.correct) {
    rec.quizCorrect = (rec.quizCorrect || 0) + 1;
    showToast(tx('✅ 答對！理科共鳴全額發動！', '✅ Correct! Full Resonance!'), 'good');
    closeModals();
    onCorrect();
  } else {
    showToast(tx(idx < 0 ? `⏰ 逾時未答！${expTxt}` : `❌ 答錯！${expTxt}`, `❌ Wrong! ${expTxt}`), 'bad');
    closeModals();
    onWrong();
  }
}

// ==================== 登入驗證（同步讀取自習累積積分） ====================
function loginDemoByKey(demoKey) {
  const saved = localStorage.getItem(`hoyu.rpg.${demoKey}`);
  state.sid = demoKey;
  state.teacher = false;
  state.dungeon = null;
  state.facility = 'dungeon';
  state.player = ensurePlayerShape(saved ? JSON.parse(saved) : buildDemoAccount(demoKey), demoKey);
  const st = stats();
  state.player.rpg.hp = st.maxHp;
  state.player.rpg.mp = st.maxMp;
  saveLocal();
  showTown();
  showToast(tx(`已進入 ${DEMO_PRESETS[demoKey].name}`, `Switched to ${demoKey}`), 'loot');
}

async function login() {
  const rawSid = ($('#studentIdInput')?.value.trim() || '');
  const pin = ($('#pinInput')?.value.trim() || '');
  state.lang = $('#loginLang')?.value || state.lang;
  localStorage.setItem('hoyu.lang', state.lang);
  updateI18n();

  if (!rawSid) {
    setNotice(tx('請輸入學號（或輸入 demo / demo1 / demo2 測試三職業）', 'Enter Student ID or demo / demo1 / demo2'));
    return;
  }
  const lowerSid = rawSid.toLowerCase();
  if (DEMO_PRESETS[lowerSid]) { loginDemoByKey(lowerSid); return; }

  if (!state.online || !state.firebase) {
    setNotice(tx('正在連接雲端資料庫，請稍候 2 秒再試。', 'Connecting to Firebase, please retry.'));
    return;
  }

  setNotice(tx('正在驗證學號與 PIN…', 'Verifying Student ID & PIN...'), 'good');
  const { phyDb, chemDb, gameDb, doc, getDoc } = state.firebase;
  const exactSid = state.rosters.lowerMap[lowerSid] || rawSid;

  let stuDoc = null;
  let portalEarnedSum = 0;
  const subjects = [];
  if (state.rosters.phy[exactSid]) subjects.push('PHY');
  if (state.rosters.chem[exactSid]) subjects.push('CHEM');

  for (const [subCode, db] of [['PHY', phyDb], ['CHEM', chemDb]]) {
    try {
      const snap = await getDoc(doc(db, 'students', exactSid));
      if (snap.exists()) {
        const d = snap.data() || {};
        if (!subjects.includes(subCode) && d.active !== false) subjects.push(subCode);
        portalEarnedSum += Number(d.totalScore ?? d.points ?? d.xp ?? 0);
        if (!stuDoc || (d.pin && !stuDoc.pin)) stuDoc = { ...d, id: snap.id };
      }
    } catch (e) {}
  }

  if (!stuDoc) {
    setNotice(tx(`找不到學號「${rawSid}」，請檢查輸入。`, `Student ID "${rawSid}" not found.`));
    return;
  }
  const realPin = stuDoc.pin != null ? String(stuDoc.pin).trim() : '';
  if (!realPin) {
    setNotice(tx('你尚未設定 PIN，請先到物理或化學自習平台設定 4 位 PIN！', 'Please set up your PIN on the Physics/Chemistry portal first!'));
    return;
  }
  if (pin !== realPin) {
    setNotice(tx('PIN 碼不正確，請重新輸入。', 'Incorrect PIN.'));
    return;
  }

  let cloudData = null;
  if (gameDb) {
    try {
      const pSnap = await getDoc(doc(gameDb, 'players', exactSid));
      if (pSnap.exists()) cloudData = pSnap.data();
    } catch (e) {}
  }

  state.teacher = false;
  state.dungeon = null;
  state.facility = 'dungeon';
  state.sid = exactSid;
  localStorage.setItem('hoyu.lastSid', exactSid);
  state.player = ensurePlayerShape({
    ...cloudData,
    studentId: exactSid,
    name: stuDoc.name || cloudData?.name || exactSid,
    class: stuDoc.class || cloudData?.class || '',
    num: stuDoc.num ?? cloudData?.num ?? '',
    cohort: stuDoc.cohort || cloudData?.cohort || '',
    totalPointsEarned: Math.max(Number(cloudData?.totalPointsEarned) || 0, Number(cloudData?.points) || 0, portalEarnedSum)
  }, exactSid);
  state.player.rpg.enrolledSubjects = subjects.length ? subjects : ['PHY', 'CHEM'];

  const st = stats();
  state.player.rpg.hp = st.maxHp;
  state.player.rpg.mp = st.maxMp;
  await cloudSave();
  showTown();
}

// ==================== 畫面切換與迷宮結算 ====================
function showScreen(id) {
  ['loginScreen', 'gameScreen'].forEach((x) => $('#' + x)?.classList.add('hidden'));
  $('#' + id)?.classList.remove('hidden');
}

function showTown() {
  showScreen('gameScreen');
  $('#townView')?.classList.remove('hidden');
  $('#dungeonView')?.classList.add('hidden');
  toggleMiniMapOverlay(false);
  closeModals();
  state.view = 'town';
  renderAll();
  renderFacility();
}

function enterDungeonView() {
  showScreen('gameScreen');
  $('#townView')?.classList.add('hidden');
  $('#dungeonView')?.classList.remove('hidden');
  toggleMiniMapOverlay(false);
  state.view = 'dungeon';
  ensureAttackButtonUI();
  renderSideChat();
  renderAll();
  renderDungeon();
}

async function settleRun(died = false, usedEscape = false) {
  const d = state.dungeon;
  if (!d || !state.player) { showTown(); return; }
  const p = state.player.rpg;
  state.dungeon = null;

  if (died) {
    const keptGold = Math.floor((d.runGold || 0) * 0.5);
    state.player.gold = (state.player.gold || 0) + keptGold;
    p.belt = (p.belt || []).filter((b) => !b.lootedInRun);
    const st = stats();
    p.hp = st.maxHp; p.mp = st.maxMp; p.shield = 0;
    await cloudSave();
    showTown();
    showStory(
      tx('💀 實驗探索失敗', 'Expedition Failed'),
      tx(`你在 ${d.floor}F 力竭倒下，緊急撤離回城！保留了 50% 探索金幣（+${keptGold} G）與全部等級經驗，但遺失了腰帶內尚未帶回城的新戰利品。`, `Fell on ${d.floor}F! Kept +${keptGold} G and EXP, lost unbanked run loot.`)
    );
  } else {
    const gainedGold = d.runGold || 0;
    state.player.gold = (state.player.gold || 0) + gainedGold;
    const keptItems = [];
    let bankedCount = 0;
    for (const b of (p.belt || [])) {
      if (b.kind === 'equip') {
        const cleanEq = { ...b };
        delete cleanEq.lootedInRun;
        p.inventory.push(cleanEq);
        bankedCount++;
      } else {
        keptItems.push(b);
      }
    }
    p.belt = keptItems;
    const st = stats();
    p.hp = st.maxHp; p.mp = st.maxMp; p.shield = 0;
    await cloudSave();
    showTown();
    showStory(
      usedEscape ? tx('📜 脫出卷軸成功回城', 'Escaped Safely') : tx('💠 傳送陣安全結算', 'Expedition Complete'),
      tx(`成功帶回 +${gainedGold} G 金幣、+${d.runExp || 0} EXP，並將 ${bankedCount} 件新戰利品存入角色背包！`, `Banked +${gainedGold} G, +${d.runExp || 0} EXP, and ${bankedCount} equipment items!`)
    );
  }
}

async function winRun() {
  const d = state.dungeon;
  const p = state.player.rpg;
  p.highestClearedFloor = 100;
  p.maxUnlockedFloor = 100;
  broadcastEvent('👑 傳奇誕生！成功制霸 100F 終極首領【混沌熵增魔神】！');
  state.player.gold = (state.player.gold || 0) + (d?.runGold || 0) + 500;
  for (const b of (p.belt || [])) {
    if (b.kind === 'equip') {
      const cleanEq = { ...b };
      delete cleanEq.lootedInRun;
      p.inventory.push(cleanEq);
    }
  }
  p.belt = (p.belt || []).filter((b) => b.kind !== 'equip');
  state.dungeon = null;
  const st = stats();
  p.hp = st.maxHp; p.mp = st.maxMp;
  await cloudSave();
  showTown();
  showStory(
    tx('👑 制霸 100F 混沌熵增魔神！', '100F Entropy Overlord Cleared!'),
    tx('恭喜通關全部 100 層理科迷宮！額外獲得 +500 G 通關賞金，現在可於角色頁面進行「轉生 Prestige」永久提升全能力！', 'Cleared 100F! Earned +500 G bonus and unlocked Prestige!')
  );
}

// ==================== 穿戴裝備、配點與「點擊道具先顯示功能確認窗」 ====================
function equipItemFromSource(source, idx) {
  const p = state.player?.rpg;
  if (!p) return;
  const prevMaxHp = stats().maxHp;
  const list = source === 'belt' ? p.belt : p.inventory;
  const picked = list[idx];
  if (!picked || !picked.slot) return;

  const slotName = picked.slot;
  const oldEquip = p.equipment[slotName] || null;
  const cleanNew = { ...picked };
  delete cleanNew.kind;
  delete cleanNew.lootedInRun;

  list.splice(idx, 1);
  if (oldEquip) {
    if (source === 'belt') list.splice(idx, 0, { ...oldEquip, kind: 'equip' });
    else p.inventory.push(oldEquip);
  }
  p.equipment[slotName] = cleanNew;

  const newSt = stats();
  if (newSt.maxHp > prevMaxHp) p.hp = Math.min(newSt.maxHp, (p.hp ?? prevMaxHp) + (newSt.maxHp - prevMaxHp));
  else p.hp = Math.min(newSt.maxHp, p.hp ?? newSt.maxHp);

  cloudSave();
  renderAll();
  if (state.view === 'dungeon') renderDungeon();
  else renderFacility();
  showToast(tx(`⚡ 已裝備：${cleanNew.name}`, `Equipped: ${cleanNew.name}`), 'loot');
}

function applyStatPoint(k) {
  const p = state.player?.rpg;
  if (!p || p.unspentStatPoints <= 0) return false;
  const oldMaxHp = stats().maxHp;
  const oldMaxMp = stats().maxMp;
  p.baseStats[k] = (p.baseStats[k] || 0) + (STAT_GAIN[k] || 1);
  p.unspentStatPoints--;
  const newSt = stats();
  if (newSt.maxHp > oldMaxHp) p.hp = Math.min(newSt.maxHp, (p.hp ?? oldMaxHp) + (newSt.maxHp - oldMaxHp));
  if (newSt.maxMp > oldMaxMp) p.mp = Math.min(newSt.maxMp, (p.mp ?? oldMaxMp) + (newSt.maxMp - oldMaxMp));
  cloudSave();
  return true;
}

function openQuickStatModal() {
  const p = state.player?.rpg;
  if (!p) return;
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">QUICK STATS</span><h3>📊 迷宮內即時配點（剩餘：<span style="color:#fde047">${p.unspentStatPoints}</span>）</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">
      ${STAT_META.map(([k, label]) => `
        <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:7px 12px;border-radius:4px">
          <span>${label}：<b>${p.baseStats[k]}</b></span>
          <button class="ghost-button quick-add-stat-btn" data-stat="${k}" style="padding:4px 12px" ${p.unspentStatPoints > 0 ? '' : 'disabled'}>+${STAT_GAIN[k]}</button>
        </div>
      `).join('')}
    </div>
  `);
}

function openQuickEquipModal() {
  const p = state.player?.rpg;
  if (!p) return;
  const eq = p.equipment || {};
  const beltEquips = (p.belt || []).map((b, idx) => ({ b, idx })).filter((x) => x.b && (x.b.kind === 'equip' || x.b.slot));
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">QUICK EQUIP</span><h3>⚔️ 當前穿戴與腰帶新戰利品</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div style="margin:10px 0">
      ${['weapon', 'armor', 'accessory'].map((slot) => {
        const it = eq[slot];
        return `<div class="rarity-card-${getRarityMeta(it?.rarity).key}" style="background:#071522;padding:8px 10px;border-radius:4px;margin-bottom:6px">${EQUIP_ICON[slot]} ${it ? formatEquipNameHtml(it) + ` <small class="muted">${escapeHtml(equipSummary(it, tx))}</small>` : '<span class="muted">未裝備</span>'}</div>`;
      }).join('')}
    </div>
    <h4>🎒 腰帶內可替換裝備（共 ${beltEquips.length} 件）</h4>
    <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
      ${beltEquips.length ? beltEquips.map(({ b, idx }) => `
        <div class="rarity-card-${getRarityMeta(b.rarity).key}" style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px 10px;border-radius:4px">
          <div>${EQUIP_ICON[b.slot] || '🎁'} ${formatEquipNameHtml(b)}<br/><small class="muted">${escapeHtml(equipSummary(b, tx))}</small></div>
          <button class="primary-button" id="beltEquipNowBtn" data-idx="${idx}" style="padding:5px 10px;font-size:12px">穿戴</button>
        </div>
      `).join('') : '<p class="muted">腰帶內暫無未穿戴裝備。打開迷宮寶箱或擊敗怪物後踏上拾取吧！</p>'}
    </div>
  `);
}

function renderSideChat() {
  const box = $('#sideChat');
  if (!box) return;
  const recent = [...state.chat].slice(-18).reverse();
  box.innerHTML = recent.length
    ? recent.map((c) => `
      <div class="side-chat-line ${c.isSystem ? 'sys-broadcast' : ''}">
        <b style="color:${c.isSystem ? '#fbbf24' : '#50e0e1'}">${escapeHtml(c.name || '冒險者')}</b>
        <span>${escapeHtml(c.text || '')}</span>
      </div>
    `).join('')
    : `<div class="muted" style="font-size:11px">暫無戰報與留言，快去挑戰首領吧！</div>`;
}

async function sendChatMessage(inputSelector) {
  const inp = $(inputSelector);
  const raw = (inp?.value || '').trim().slice(0, 40);
  if (!raw || !state.player) return;
  if (CHAT_FILTER.some((bad) => raw.toLowerCase().includes(bad))) {
    alert(tx('留言包含不雅字眼，請保持友善交流！', 'Please keep chat friendly!'));
    return;
  }
  const displayName = `${state.player.class ? state.player.class + ' ' : ''}${state.player.name}`;
  const entry = { sid: state.sid, isSystem: false, name: displayName, text: raw, ts: Date.now() };
  inp.value = '';
  await pushChatOrBroadcast(entry, true);
}

function renderBelt() {
  const box = $('#beltSlots');
  if (!box || !state.player) return;
  const belt = state.player.rpg.belt || [];
  const cells = [];

  for (let i = 0; i < 8; i++) {
    const b = belt[i];
    if (!b) {
      cells.push(`<div class="belt-slot empty" title="${tx('空腰帶格', 'Empty Slot')}"></div>`);
      continue;
    }
    if (b.kind === 'equip' || b.slot) {
      const rMeta = getRarityMeta(b.rarity);
      const icon = EQUIP_ICON[b.slot] || '🎁';
      const star = b.hasSpecialPrefix ? `<span class="slot-prefix-star">✦</span>` : '';
      cells.push(`
        <button class="belt-slot rarity-${rMeta.key}" data-belt-idx="${i}" title="${escapeHtml(equipSummary(b, tx))}">
          ${star}
          <span>${icon}</span>
          <span class="slot-lbl" style="color:${rMeta.color}">${escapeHtml(b.shortName || '裝備')}</span>
          <span class="slot-tag">Lv${b.itemLv || 1}</span>
        </button>
      `);
    } else {
      const meta = ITEMS[b.type] || ITEMS.hp;
      const maxS = meta.maxStack || 5;
      cells.push(`
        <button class="belt-slot" data-belt-idx="${i}" title="${escapeHtml(tx(meta.nameZh, meta.nameEn))} (${b.qty}/${maxS})">
          <span>${meta.icon}</span>
          <span class="slot-lbl" style="color:${meta.color || '#eff8ff'}">${escapeHtml(tx(meta.shortZh || meta.nameZh, meta.nameEn))}</span>
          <span class="slot-tag">${b.qty || 1}/${maxS}</span>
        </button>
      `);
    }
  }
  box.innerHTML = cells.join('');
}

// 點擊腰帶道具或裝備：一律先彈出「功能說明與確認是否使用」視窗！
function onBeltSlotClick(idx) {
  const p = state.player?.rpg;
  if (!p) return;
  const b = p.belt[idx];
  if (!b) return;

  if (b.kind === 'equip' || b.slot) {
    const rMeta = getRarityMeta(b.rarity);
    const curEq = p.equipment?.[b.slot];
    openCustomModal(`
      <div class="section-heading compact">
        <div><span class="eyebrow">BELT EQUIPMENT</span><h3>🎒 腰帶裝備詳情</h3></div>
        <button class="ghost-button close-custom-modal">✕ 關閉</button>
      </div>
      <div class="feature-card rarity-card-${rMeta.key}" style="margin:12px 0;padding:14px;background:#071522">
        <div style="font-size:17px">${EQUIP_ICON[b.slot] || '🎁'} ${formatEquipNameHtml(b)}</div>
        <p style="margin:6px 0;color:#cbd5e1">${escapeHtml(equipSummary(b, tx))}</p>
        ${b.hasSpecialPrefix ? `<p style="margin:4px 0;color:#fde047;font-size:12px">✦ 稀有特別字頭加成（5% 極低機率觸發！）</p>` : ''}
        <small class="muted">目前穿戴：${escapeHtml(equipSummary(curEq, tx))}</small>
      </div>
      <div class="action-row" style="gap:10px;display:flex;flex-wrap:wrap">
        <button class="primary-button" id="beltEquipNowBtn" data-idx="${idx}">⚡ 確定穿戴替換</button>
        <button class="ghost-button danger-btn" id="beltDiscardBtn" data-idx="${idx}">🗑️ 丟棄此物（騰出腰帶格）</button>
        <button class="ghost-button close-custom-modal">取消</button>
      </div>
    `);
    return;
  }

  // 消耗品與守護道具：先顯示詳細功能與預計回復量，再詢問是否使用！
  const meta = ITEMS[b.type] || ITEMS.hp;
  const st = stats();
  const maxS = meta.maxStack || 5;
  const inDungeon = state.view === 'dungeon' && Boolean(state.dungeon);

  let effectPreview = '';
  if (meta.kindGroup === 'hp') {
    const heal = Math.max(15, Math.round(st.maxHp * meta.heal));
    effectPreview = `預計回復：<b style="color:#4ade80">+${heal} HP</b>（目前生命：${p.hp ?? st.maxHp} / ${st.maxHp}）`;
  } else if (meta.kindGroup === 'mp') {
    const rec = Math.max(10, Math.round(st.maxMp * meta.heal));
    effectPreview = `預計回復：<b style="color:#38bdf8">+${rec} MP</b>（目前魔力：${p.mp ?? st.maxMp} / ${st.maxMp}）`;
  } else if (meta.kindGroup === 'escape') {
    effectPreview = `效果：<b style="color:#fde047">100% 保留本局金幣與腰帶戰利品，立即安全回城！</b>`;
  } else {
    effectPreview = `狀態：<b style="color:#fbbf24">被動生效中（受到致命傷害時自動觸發復活）</b>`;
  }

  const canUseNow = inDungeon && !meta.passiveOnly;

  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">ITEM DETAILS</span><h3>${meta.icon} ${escapeHtml(tx(meta.nameZh, meta.nameEn))}</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div class="feature-card" style="margin:12px 0;padding:14px;background:#071522;border-left:4px solid ${meta.color || '#50e0e1'}">
      <p style="margin:0 0 8px;color:#eff8ff;line-height:1.6">${escapeHtml(tx(meta.descZh, meta.descEn))}</p>
      <p style="margin:4px 0;font-size:13px">${effectPreview}</p>
      <small class="muted">目前持有數量：<b>${b.qty || 1} / ${maxS}</b></small>
      ${!inDungeon && !meta.passiveOnly ? `<p style="margin:8px 0 0;color:#fbbf24;font-size:12px">💡 進入迷宮探索時即可點擊此道具使用。</p>` : ''}
    </div>
    <div class="action-row" style="gap:10px;display:flex;flex-wrap:wrap">
      ${canUseNow ? `<button class="primary-button" id="confirmUseBeltItemBtn" data-idx="${idx}">✅ 確定使用 1 個</button>` : ''}
      <button class="ghost-button danger-btn" id="discardOneBeltItemBtn" data-idx="${idx}">🗑️ 丟棄 1 個</button>
      <button class="ghost-button close-custom-modal">取消</button>
    </div>
  `);
}

function executeBeltItemUse(idx) {
  const p = state.player?.rpg;
  if (!p || state.view !== 'dungeon' || !state.dungeon) return;
  const b = p.belt[idx];
  if (!b || b.kind === 'equip') return;

  const meta = ITEMS[b.type] || ITEMS.hp;
  const st = stats();

  if (meta.kindGroup === 'hp') {
    const heal = Math.max(15, Math.round(st.maxHp * meta.heal));
    p.hp = Math.min(st.maxHp, (p.hp ?? st.maxHp) + heal);
    b.qty--;
    if (b.qty <= 0) p.belt.splice(idx, 1);
    closeModals();
    floatText(state.dungeon.player.x, state.dungeon.player.y, `+${heal} HP`, 'heal', '#4ade80');
    log(tx(`${meta.icon} 使用【${meta.nameZh}】回復了 ${heal} HP！`, `Used ${meta.nameEn}: +${heal} HP!`), 'good');
    pickupGroundDropsAt(state.dungeon.player.x, state.dungeon.player.y);
    renderAll();
    renderDungeon();
  } else if (meta.kindGroup === 'mp') {
    const rec = Math.max(10, Math.round(st.maxMp * meta.heal));
    p.mp = Math.min(st.maxMp, (p.mp ?? st.maxMp) + rec);
    b.qty--;
    if (b.qty <= 0) p.belt.splice(idx, 1);
    closeModals();
    floatText(state.dungeon.player.x, state.dungeon.player.y, `+${rec} MP`, 'heal', '#38bdf8');
    log(tx(`${meta.icon} 使用【${meta.nameZh}】回復了 ${rec} MP！`, `Used ${meta.nameEn}: +${rec} MP!`), 'good');
    pickupGroundDropsAt(state.dungeon.player.x, state.dungeon.player.y);
    renderAll();
    renderDungeon();
  } else if (meta.kindGroup === 'escape') {
    b.qty--;
    if (b.qty <= 0) p.belt.splice(idx, 1);
    closeModals();
    settleRun(false, true);
  }
}

// ==================== 普攻控制鈕與狀態列更新 ====================
function ensureAttackButtonUI() {
  const tc = $('.touch-controls');
  if (!tc) return;
  let wrap = $('#atkControlWrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'atkControlWrap';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;justify-content:center;min-width:132px';
    tc.insertBefore(wrap, $('#skillPad'));
  }
  updateAttackControlUI();
}

function updateAttackControlUI() {
  const wrap = $('#atkControlWrap');
  if (!wrap || !state.player?.rpg?.job) return;
  const job = state.player.rpg.job;

  if (job === 'MAGE') {
    const mpCost = getMageBasicMpCost();
    const isMag = state.mageAtkMode !== 'melee';
    wrap.innerHTML = `
      <button id="mageMagicAtkBtn" class="${isMag ? 'primary-button' : 'ghost-button'}" style="padding:7px;font-size:11px">🔮 魔彈(2格 -${mpCost}MP)[F]</button>
      <button id="mageMeleeAtkBtn" class="${!isMag ? 'primary-button' : 'ghost-button'}" style="padding:7px;font-size:11px">🪄 杖擊(1格 0MP)[G]</button>
    `;
  } else if (job === 'RANGER') {
    wrap.innerHTML = `<button id="activeAtkBtn" class="primary-button" style="padding:11px 10px;font-size:12px">🏹 射擊(3格)[F]</button>`;
  } else {
    wrap.innerHTML = `<button id="activeAtkBtn" class="primary-button" style="padding:11px 10px;font-size:12px">⚔️ 斬擊(1格)[F]</button>`;
  }
}

function renderSkillPad() {
  const pad = $('#skillPad');
  if (!pad || !state.player?.rpg) return;
  const p = state.player.rpg;
  const jobSkills = SKILLS[p.job] || [];
  const eq = p.equippedSkills || [null, null, null, null];

  pad.innerHTML = eq.map((sid, i) => {
    const s = jobSkills.find((x) => x[0] === sid);
    if (!s) return `<button class="skill-button" disabled><b>${i + 1}. 空槽</b><small>--</small></button>`;
    const cd = state.dungeon?.cooldowns?.[sid] || 0;
    const noMp = (p.mp ?? 0) < s[4];
    return `<button class="skill-button" data-skill-id="${sid}" ${cd > 0 || noMp ? 'disabled' : ''}><b>${i + 1}.${escapeHtml(tx(s[1], s[2]))}</b><small>MP ${s[4]}${cd ? ` CD:${cd}` : ''}</small></button>`;
  }).join('');
}

function renderAll() {
  if (!state.player) return;
  const p = state.player.rpg;
  const st = stats();
  const cp = calcCombatPower();
  p.hp = Math.min(st.maxHp, p.hp ?? st.maxHp);
  p.mp = Math.min(st.maxMp, p.mp ?? st.maxMp);

  const avEl = $('#playerAvatar');
  if (avEl) {
    avEl.title = tx('點擊上傳或更換像素頭像', 'Click to customize pixel avatar');
    if (p.avatar && String(p.avatar).startsWith('data:image/')) {
      avEl.innerHTML = `<img src="${p.avatar}" alt="avatar" />`;
    } else if (p.job) {
      avEl.innerHTML = `<img src="${getHeroSkinDataUrl(p.job, p.skin || 0, state.assets)}" alt="skin" />`;
    } else {
      avEl.textContent = '⚗️';
    }
  }

  if ($('#playerName')) {
    $('#playerName').textContent = `${state.player.class ? state.player.class + ' ' : ''}${state.player.name}` + (p.prestige ? ' ' + '⭐'.repeat(Math.min(5, p.prestige)) : '');
  }
  if ($('#playerMeta')) {
    $('#playerMeta').textContent = p.job
      ? `${tx(JOBS[p.job].zh, JOBS[p.job].en)} ・ LV.${p.level} ・ 戰力 ${cp} ・ 最高 ${p.highestClearedFloor || 0}F`
      : tx('新進研究員（請先創立職業）', 'New Researcher (Select Class)');
  }
  if ($('#townGreeting')) {
    $('#townGreeting').textContent = tx(`歡迎回到可譽實驗室，${state.player.name}`, `Welcome back, ${state.player.name}`);
  }

  const reqExp = nextExp(p.level);
  const hpPct = `${Math.min(100, Math.round((p.hp / Math.max(1, st.maxHp)) * 100))}%`;
  const mpPct = `${Math.min(100, Math.round((p.mp / Math.max(1, st.maxMp)) * 100))}%`;
  if ($('#hpBar'))  $('#hpBar').style.width  = hpPct;
  if ($('#hpFill')) $('#hpFill').style.width = hpPct;
  if ($('#hpText')) $('#hpText').textContent = `${p.hp} / ${st.maxHp}` + (p.shield ? ` (+${p.shield}🛡)` : '');

  if ($('#mpBar'))  $('#mpBar').style.width  = mpPct;
  if ($('#mpFill')) $('#mpFill').style.width = mpPct;
  if ($('#mpText')) $('#mpText').textContent = `${p.mp} / ${st.maxMp}`;

  if ($('#expText'))    $('#expText').textContent    = `${p.exp}/${reqExp}`;
  if ($('#goldText'))   $('#goldText').textContent   = state.player.gold || 0;
  if ($('#pointsText')) $('#pointsText').textContent = state.player.points || 0;

  const heroImg = $('#townHeroImage');
  if (heroImg) {
    if (p.job) {
      heroImg.src = getHeroSkinDataUrl(p.job, p.skin || 0, state.assets);
      heroImg.classList.add('skin-preview');
    } else {
      heroImg.src = './assets/sprites/hero-classes.png';
      heroImg.classList.remove('skin-preview');
    }
  }

  renderBelt();
  renderSkillPad();
  updateAttackControlUI();
}

function renderDungeon() {
  renderDungeonAnimated(state, zoneFor, BOSSES, tx, stats);
}

// ==================== 地下研究城五大設施介面 ====================
function renderFacility() {
  const panel = $('#townPanel') || $('#facilityPanel');
  if (!panel || !state.player) return;
  const p = state.player.rpg;

  const activeFac = state.facility === 'gate' ? 'dungeon' : state.facility;
  $$('[data-facility]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.facility === activeFac);
  });

  if (!p.job && activeFac !== 'characters') {
    const cJob = state.createJob || 'WARRIOR';
    const skins = HERO_SKINS[cJob] || [];
    const cSkin = Math.min(skins.length - 1, state.createSkin ?? 1);
    panel.innerHTML = `
      <div class="feature-card">
        <span class="eyebrow">CLASS & 27 PIXEL SKINS</span>
        <h2>✨ 選擇你的理科職業與專屬像素造型（共 27 款）</h2>
        <p class="muted">三大職業擁有截然不同的射程與戰鬥機制，創角後仍可隨時免費更換同職業的 9 款模樣！</p>
        <div class="action-row" style="display:flex;gap:10px;flex-wrap:wrap;margin:14px 0">
          ${Object.entries(JOBS).map(([jid, j]) => `
            <button class="${cJob === jid ? 'primary-button' : 'ghost-button'} pick-create-job" data-job="${jid}">
              ${j.icon} ${tx(j.zh, j.en)}
            </button>
          `).join('')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:10px;margin:14px 0">
          ${skins.map((sk) => `
            <button class="ghost-button pick-create-skin ${cSkin === sk.id ? 'active' : ''}" data-skin="${sk.id}" style="display:flex;flex-direction:column;align-items:center;padding:10px;border:${cSkin === sk.id ? '2px solid #50e0e1' : '1px solid #2a506d'}">
              <img src="${getHeroSkinDataUrl(cJob, sk.id, state.assets)}" alt="${sk.zh}" style="width:64px;height:64px;image-rendering:pixelated" />
              <small style="margin-top:6px;font-weight:700">${escapeHtml(tx(sk.zh, sk.en))}</small>
            </button>
          `).join('')}
        </div>
        <div style="margin-top:16px">
          <button class="primary-button" id="confirmCreateCharBtn" style="padding:12px 28px;font-size:16px">
            🚀 確認以【${tx(JOBS[cJob].zh, JOBS[cJob].en)} — ${tx(skins[cSkin]?.zh || '', skins[cSkin]?.en || '')}】開始冒險！
          </button>
        </div>
      </div>
    `;
    return;
  }

  // 1. 進入迷宮傳送門：標準出發樓層為 1F / 6F / 11F / 16F ... 96F（打爆 BOSS 後的下一層！）
  if (activeFac === 'dungeon') {
    const maxF = Math.max(1, p.maxUnlockedFloor || 1, (p.highestClearedFloor || 0) + 1);
    const checkpoints = [1];
    for (let f = 6; f <= Math.min(96, maxF); f += 5) {
      checkpoints.push(f);
    }
    if (state.teacher && state.teacherBossJump) {
      for (let bf = 5; bf <= 100; bf += 5) {
        if (!checkpoints.includes(bf)) checkpoints.push(bf);
      }
      checkpoints.sort((a, b) => a - b);
    }
    if (!checkpoints.includes(state.selectedFloor)) state.selectedFloor = checkpoints[checkpoints.length - 1];

    const discount = p.weeklyDiscountWeek !== hkWeek();
    const freeMode = state.teacher || isDemoSid(state.sid);
    const cost = freeMode ? 0 : (discount ? 5 : 10);
    const z = zoneFor(state.selectedFloor);

    panel.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">EXPEDITION GATE</span><h2>⛩️ 迷宮探索傳送門（${VIEWPORT_CONFIG.normalView}×${VIEWPORT_CONFIG.normalView} 像素視角）</h2></div>
        ${state.teacher ? `<button class="ghost-button" id="toggleTeacherBossJumpBtn" style="font-size:12px">${state.teacherBossJump ? '🔒 隱藏首領測試層' : '👹 顯示首領測試層'}</button>` : ''}
      </div>
      <div class="feature-card" style="margin-bottom:14px">
        <h3>📍 選擇出發樓層（每擊破 5F / 10F / 15F 首領，解鎖 6F / 11F / 16F 新區起點！）</h3>
        <p class="muted">目標區域：<b style="color:#50e0e1">${tx(z.zh, z.en)} (${z.min}F–${z.max}F)</b></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
          ${checkpoints.map((f) => `
            <button class="${state.selectedFloor === f ? 'primary-button' : 'ghost-button'} pick-floor-btn" data-floor="${f}">
              ${f}F ${f % 5 === 0 ? '👹' : ''}
            </button>
          `).join('')}
        </div>
        <p style="margin:10px 0;font-size:14px">
          🎫 入場消耗：<b style="color:#fde047">${cost} P 自習積分</b>
          ${discount && !freeMode ? '<span style="color:#4ade80">（✨ 本週首場半價優惠！）</span>' : ''}
          ${freeMode ? '<span style="color:#4ade80">（測試／教師免積分模式）</span>' : ''}
        </p>
        <button class="primary-button" id="startDungeonBtn" style="padding:12px 28px;font-size:16px">⚔️ 從 ${state.selectedFloor}F 出發探索</button>
      </div>
      <div class="feature-card">
        <h3>💡 冒險須知</h3>
        <ul class="muted" style="line-height:1.75;padding-left:18px;margin:6px 0;font-size:13px">
          <li><b>右上角浮動地圖：</b>進入迷宮後點擊畫面右上角 <b>[🗺️ MINI MAP]</b>（或按 <b>M</b> 鍵）即可隨時展開／收起探索地圖。</li>
          <li><b>三階藥水上限 5 支：</b>初級／中級／高級紅藍水<b>各自獨立計算，每種最多攜帶 5 支</b>；點擊腰帶道具可先檢視詳情再決定是否使用。</li>
          <li><b>雙層光柱與全服戰報：</b>地面裝備皆有鮮明稀有度光柱；首次擊破首領、拾獲【傳說】或 <span style="color:#fde047">✦5%特別字頭</span> 神裝將即時榮登全校戰況榜！</li>
        </ul>
      </div>
    `;
    return;
  }

  // 2. 角色配點與裝備
  if (activeFac === 'loadout') {
    const st = stats();
    const cp = calcCombatPower();
    const eq = p.equipment || {};
    const jobSkills = SKILLS[p.job] || [];
    const talents = TALENTS[p.job] || [];

    panel.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">CHARACTER & LOADOUT</span><h2>🎒 角色配點與裝備（⚡ 綜合戰力 CP：<span style="color:#fbbf24">${cp}</span>）</h2></div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px">
        <article class="feature-card">
          <h3>📊 戰鬥面板（剩餘配點：<span style="color:#fde047">${p.unspentStatPoints}</span>）</h3>
          <p class="muted" style="font-size:12px">物攻 ${st.phyAtk} ｜ 魔攻 ${st.magAtk} ｜ 物防 ${st.phyDef} ｜ 魔防 ${st.magDef} ｜ 爆擊 ${Math.round(st.crit * 100)}% ｜ 閃避 ${Math.round(st.dodge * 100)}%</p>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
            ${STAT_META.map(([k, label]) => `
              <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:6px 10px;border-radius:4px">
                <span>${label}：<b>${p.baseStats[k]}</b></span>
                <button class="ghost-button add-stat-btn" data-stat="${k}" style="padding:3px 10px" ${p.unspentStatPoints > 0 ? '' : 'disabled'}>+${STAT_GAIN[k]}</button>
              </div>
            `).join('')}
          </div>
        </article>

        <article class="feature-card">
          <h3>⚔️ 當前穿戴裝備</h3>
          ${['weapon', 'armor', 'accessory'].map((slot) => {
            const it = eq[slot];
            const rMeta = getRarityMeta(it?.rarity);
            return `
              <div class="rarity-card-${rMeta.key}" style="background:#071522;padding:10px;border-radius:5px;margin-bottom:8px">
                <div>${EQUIP_ICON[slot]} ${it ? formatEquipNameHtml(it) : '<span class="muted">未裝備</span>'}</div>
                ${it ? `<small style="color:#94a3b8">${escapeHtml(equipSummary(it, tx))}</small>` : ''}
              </div>
            `;
          }).join('')}

          <h4 style="margin:14px 0 8px">🎒 隨身裝備背包（共 ${p.inventory.length} 件）</h4>
          <div style="max-height:240px;overflow-y:auto;display:flex;flex-direction:column;gap:6px">
            ${p.inventory.length ? p.inventory.map((it, idx) => {
              const rMeta = getRarityMeta(it.rarity);
              const sellGold = Math.max(2, Math.round((it.itemLv || 1) * 1.5 * rMeta.rank));
              return `
                <div class="rarity-card-${rMeta.key}" style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px;border-radius:4px;gap:6px">
                  <div style="min-width:0">
                    <div style="font-size:13px">${EQUIP_ICON[it.slot] || '🎁'} ${formatEquipNameHtml(it)}</div>
                    <small class="muted">${escapeHtml(equipSummary(it, tx))}</small>
                  </div>
                  <div style="display:flex;gap:4px;flex-shrink:0">
                    <button class="primary-button inv-equip-btn" data-idx="${idx}" style="padding:4px 8px;font-size:12px">穿戴</button>
                    <button class="ghost-button inv-sell-btn" data-idx="${idx}" style="padding:4px 8px;font-size:12px">+${sellGold}G</button>
                  </div>
                </div>
              `;
            }).join('') : '<p class="muted">背包暫無備用裝備。探索迷宮開啟寶箱即可獲得！</p>'}
          </div>
        </article>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px;margin-top:14px">
        <article class="feature-card">
          <h3>📘 技能快捷欄（點擊切換裝備至 1–4 鍵）</h3>
          ${jobSkills.map((s, idx) => {
            const reqLv = SKILL_UNLOCK_LV[idx + 1] || 1;
            const unlocked = p.level >= reqLv || p.unlockedSkills.includes(s[0]);
            const eqIdx = p.equippedSkills.indexOf(s[0]);
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px 10px;border-radius:4px;margin-bottom:6px;opacity:${unlocked ? 1 : 0.48}">
                <div>
                  <b>${tx(s[1], s[2])}</b> <small style="color:#38bdf8">(MP ${s[4]})</small><br/>
                  <small class="muted">${s[3]} ${unlocked ? '' : `｜ 需 LV.${reqLv}`}</small>
                </div>
                ${unlocked ? `<button class="${eqIdx >= 0 ? 'primary-button' : 'ghost-button'} toggle-skill-btn" data-skill="${s[0]}" style="padding:4px 10px;font-size:12px">${eqIdx >= 0 ? `槽位 ${eqIdx + 1}` : '裝備'}</button>` : ''}
              </div>
            `;
          }).join('')}
        </article>

        <article class="feature-card">
          <h3>🌟 專精天賦（LV20 起每 5 級獲 1 點，剩餘：<span style="color:#fde047">${p.unspentTalentPoints || 0}</span>）</h3>
          ${talents.map(([tid, tName, tDesc]) => {
            const cur = p.talents?.[tid] || 0;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px 10px;border-radius:4px;margin-bottom:6px">
                <div><b>${tName}</b> <small style="color:#fde047">(Lv.${cur}/5)</small><br/><small class="muted">${tDesc}</small></div>
                <button class="ghost-button add-talent-btn" data-talent="${tid}" style="padding:4px 10px" ${(p.unspentTalentPoints > 0 && cur < 5) ? '' : 'disabled'}>升級</button>
              </div>
            `;
          }).join('')}
          ${p.highestClearedFloor >= 100 && p.level >= 80 && (p.prestige || 0) < 5 ? `
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid #2a506d">
              <button class="primary-button" id="prestigeBtn">⭐ 進行轉生 Prestige（全能力永久 +10%）</button>
            </div>
          ` : ''}
        </article>
      </div>
    `;
    return;
  }

  // 3. 商店與鐵匠（初／中／高級藥水獨立上限 5 支 ＋ 調整後物價）
  if (activeFac === 'shop') {
    const eq = p.equipment || {};
    const boxLv = Math.max(1, p.maxUnlockedFloor || 1);
    const boxCost = 90 + boxLv * 16;
    const shopKeys = ['hp', 'hp_mid', 'hp_high', 'mp', 'mp_mid', 'mp_high', 'escape'];

    panel.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">SUPPLY SHOP & BLACKSMITH</span><h2>🛒 實驗室補給商店與裝備鍛造</h2></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
        <article class="feature-card">
          <h3>🧪 購買探索道具（初／中／高級水獨立計算，上限各 5 支）</h3>
          ${shopKeys.map((k) => {
            const it = ITEMS[k];
            const curInBelt = p.belt.find((b) => b.kind === 'item' && b.type === k)?.qty || 0;
            const maxS = it.maxStack || 5;
            const full = curInBelt >= maxS;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px 10px;border-radius:5px;margin-bottom:6px">
                <div>
                  <span>${it.icon} <b style="color:${it.color}">${tx(it.nameZh, it.nameEn)}</b> <small class="muted">(${curInBelt}/${maxS})</small></span><br/>
                  <small class="muted">${it.heal ? `回復 ${Math.round(it.heal * 100)}% ${it.kindGroup.toUpperCase()}` : '100% 安全回城'}</small>
                </div>
                <button class="primary-button buy-item-btn" data-item="${k}" style="padding:6px 12px" ${full ? 'disabled' : ''}>
                  ${full ? '已滿' : `${it.cost} G`}
                </button>
              </div>
            `;
          }).join('')}
          <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:8px 10px;border-radius:5px;margin-bottom:8px">
            <div>
              <span>✚ <b style="color:#fbbf24">${tx(ITEMS.revive.nameZh, ITEMS.revive.nameEn)}</b> <small class="muted">(${p.belt.find((b) => b.kind === 'item' && b.type === 'revive')?.qty || 0}/3)</small></span><br/>
              <small class="muted">致命時自動回復 60% HP/MP</small>
            </div>
            <button class="ghost-button" id="buyRevivePtsBtn" style="padding:6px 12px;border-color:#fbbf24;color:#fde047">${ITEMS.revive.cost} P 兌換</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:10px;border-radius:5px;border:1px solid #38bdf8">
            <span>🎁 <b>未知理科研究盲盒 (Lv.${boxLv})</b><br/><small class="muted">有機會開出傳說裝與 5% 特別字頭！</small></span>
            <button class="primary-button" id="buyMysteryBoxBtn" data-cost="${boxCost}" style="padding:6px 12px">${boxCost} G 抽取</button>
          </div>
        </article>

        <article class="feature-card">
          <h3>🔨 鐵匠裝備強化（每級提升 +8% 基礎攻防血）</h3>
          ${['weapon', 'armor'].map((slot) => {
            const it = eq[slot];
            if (!it) return `<div style="background:#071522;padding:12px;border-radius:5px;margin-bottom:10px" class="muted">${EQUIP_ICON[slot]} 尚未穿戴${slot === 'weapon' ? '武器' : '戰甲'}</div>`;
            const lv = it.enhanceLv || 0;
            const cost = (lv + 1) * 45 + (it.itemLv || 1) * 10;
            return `
              <div class="rarity-card-${getRarityMeta(it.rarity).key}" style="background:#071522;padding:12px;border-radius:5px;margin-bottom:10px">
                <div>${EQUIP_ICON[slot]} ${formatEquipNameHtml(it)} <b style="color:#fde047">+${lv}</b></div>
                <small class="muted">${escapeHtml(equipSummary(it, tx))}</small>
                <div style="margin-top:8px">
                  <button class="primary-button enhance-eq-btn" data-slot="${slot}" data-cost="${cost}" ${lv >= 10 ? 'disabled' : ''}>
                    ${lv >= 10 ? '已達最高 +10' : `🔨 消耗 ${cost} G 強化至 +${lv + 1}`}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </article>
      </div>
    `;
    return;
  }

  // 4. 酒館：四大排行榜（樓層／綜合戰力／LV／積分）＋ 全服即時戰報留言板
  if (activeFac === 'tavern') {
    const basePool = state.leaderboard.length ? [...state.leaderboard] : [{
      sid: state.sid,
      name: state.player.name,
      class: state.player.class,
      job: p.job || 'WARRIOR',
      skin: p.skin || 0,
      level: p.level || 1,
      prestige: p.prestige || 0,
      floor: p.highestClearedFloor || 0,
      cp: calcCombatPower(),
      totalPoints: Math.max(Number(state.player.totalPointsEarned) || 0, Number(state.player.points) || 0),
      avatar: p.avatar || null
    }];

    const tab = state.rankTab || 'floor';
    const sorted = basePool.sort((a, b) => {
      if (tab === 'cp')     return (b.cp || 0) - (a.cp || 0) || (b.floor || 0) - (a.floor || 0);
      if (tab === 'level')  return (b.prestige || 0) - (a.prestige || 0) || (b.level || 0) - (a.level || 0) || (b.cp || 0) - (a.cp || 0);
      if (tab === 'points') return (b.totalPoints ?? b.points ?? 0) - (a.totalPoints ?? a.points ?? 0) || (b.floor || 0) - (a.floor || 0);
      return (b.floor || 0) - (a.floor || 0) || (b.cp || 0) - (a.cp || 0);
    }).slice(0, 30);

    const chats = [...state.chat].slice(-35).reverse();

    panel.innerHTML = `
      <div class="section-heading">
        <div><span class="eyebrow">RANKINGS & WORLD FEED</span><h2>🍺 四大理科英雄榜與全服即時戰況板</h2></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:14px">
        <article class="feature-card">
          <h3>🏅 全校四大排行榜</h3>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0 10px">
            <button class="${tab === 'floor' ? 'primary-button' : 'ghost-button'} rank-tab-btn" data-rtab="floor" style="padding:6px 4px;font-size:12px">🏔️ 樓層</button>
            <button class="${tab === 'cp' ? 'primary-button' : 'ghost-button'} rank-tab-btn" data-rtab="cp" style="padding:6px 4px;font-size:12px">⚔️ 戰力</button>
            <button class="${tab === 'level' ? 'primary-button' : 'ghost-button'} rank-tab-btn" data-rtab="level" style="padding:6px 4px;font-size:12px">🌟 等級</button>
            <button class="${tab === 'points' ? 'primary-button' : 'ghost-button'} rank-tab-btn" data-rtab="points" style="padding:6px 4px;font-size:12px">📚 積分</button>
          </div>
          <div style="max-height:340px;overflow-y:auto;display:flex;flex-direction:column;gap:6px">
            ${sorted.map((r, i) => {
              const av = r.avatar && String(r.avatar).startsWith('data:image/')
                ? `<img class="mini-avatar" src="${r.avatar}" alt=""/>`
                : `<img class="mini-avatar" src="${getHeroSkinDataUrl(r.job || 'WARRIOR', r.skin || 0, state.assets)}" alt=""/>`;
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
              const rightVal = tab === 'cp'
                ? `⚡ ${r.cp || 0} CP`
                : tab === 'level'
                  ? `${r.prestige ? '⭐'.repeat(Math.min(5, r.prestige)) + ' ' : ''}LV.${r.level || 1}`
                  : tab === 'points'
                    ? `📚 ${r.totalPoints ?? r.points ?? 0} P`
                    : `🏔️ ${r.floor || 0}F`;
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;background:#071522;padding:7px 10px;border-radius:4px">
                  <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    <b>${medal}</b> ${av} ${escapeHtml(r.class ? r.class + ' ' : '')}<b>${escapeHtml(r.name || r.sid)}</b>
                  </span>
                  <b style="color:#fde047;margin-left:6px;flex-shrink:0">${rightVal}</b>
                </div>
              `;
            }).join('')}
          </div>
        </article>

        <article class="feature-card">
          <h3>📢 全服即時戰況與交流板</h3>
          <p class="muted" style="font-size:12px;margin-bottom:6px">自動廣播全校首殺 BOSS、傳說／特別字頭神裝與等級突破捷報！</p>
          <div style="max-height:285px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;background:#050e18;padding:8px;border-radius:5px">
            ${chats.length ? chats.map((c) => `
              <div style="font-size:13px;padding:5px 7px;border-radius:4px;${c.isSystem ? 'background:linear-gradient(90deg,rgba(251,191,36,0.16),transparent);border-left:3px solid #fbbf24;color:#fef08a' : 'border-bottom:1px solid rgba(42,80,109,0.35)'}">
                <b style="color:${c.isSystem ? '#fbbf24' : '#50e0e1'}">${escapeHtml(c.name || '冒險者')}：</b>
                <span>${escapeHtml(c.text || '')}</span>
              </div>
            `).join('') : '<p class="muted">尚未有戰報或留言，快去挑戰首領搶下全服首通吧！</p>'}
          </div>
          <div style="margin-top:10px;display:flex;gap:8px">
            <input id="chatInput" maxlength="40" placeholder="輸入攻略心得（最多 40 字）…" style="flex:1;background:#071522;border:2px solid #2a506d;color:#eff8ff;padding:8px;border-radius:4px" />
            <button id="chatSendBtn" class="primary-button">送出</button>
          </div>
        </article>
      </div>
    `;
    return;
  }

  // 5. 角色衣櫃與帳號管理
  const skinList = HERO_SKINS[p.job || 'WARRIOR'] || [];
  const skinMeta = skinList[p.skin || 0];
  const skinPreview = p.avatar || (p.job ? getHeroSkinDataUrl(p.job, p.skin || 0, state.assets) : '');
  const acc = p.statsRecord?.quizTotal ? Math.round((p.statsRecord.quizCorrect / p.statsRecord.quizTotal) * 100) : 100;
  const showDemoSwitcher = isDemoSid(state.sid) || state.teacher;

  panel.innerHTML = `
    <div class="section-heading">
      <div><span class="eyebrow">APPEARANCE & ACCOUNT</span><h2>🎨 角色像素衣櫃（27 款造型）與帳號管理</h2></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
      <article class="feature-card">
        <div style="display:flex;gap:14px;align-items:center;margin-bottom:12px">
          <div style="width:76px;height:76px;flex:0 0 76px;border:2px solid #50e0e1;border-radius:8px;background:#071522;overflow:hidden;display:flex;align-items:center;justify-content:center">
            ${skinPreview ? `<img src="${skinPreview}" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated"/>` : '⚗️'}
          </div>
          <div>
            <b>${escapeHtml(state.player.name)}</b> (${p.job ? JOBS[p.job].zh : '未創角'} LV.${p.level})<br/>
            <small style="color:#ffc857">當前模樣：${skinMeta ? tx(skinMeta.zh, skinMeta.en) : '尚未選擇'}</small><br/>
            <small class="muted">戰力：${calcCombatPower()} CP ｜ 最高：${p.highestClearedFloor || 0}F ｜ 答對率：${acc}%</small>
          </div>
        </div>
        <div class="action-row" style="display:flex;gap:8px;flex-wrap:wrap">
          ${p.job ? `<button class="primary-button" id="openWardrobeBtn">🎨 更換角色模樣 (9 款)</button>` : ''}
          <button class="ghost-button" id="openAvatarStudioBtn">📷 上傳自訂像素頭像</button>
        </div>
      </article>

      <article class="feature-card">
        <h3>♻️ 刪除角色重練（100% 保留自習積分）</h3>
        <p class="muted">重練會將等級重置回 LV.1、初始金幣 ${START_GOLD} G 並重新從 <b>27 款像素造型</b>中挑選；自習平台賺取的 <b>${state.player.points} P 積分完全保留</b>！</p>
        <div class="action-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="ghost-button danger-btn" id="deleteRebuildCharBtn">🗑️ 刪除此角色重練</button>
          <button class="ghost-button" id="logoutSwitchBtn">🚪 登出切換帳號</button>
        </div>
      </article>

      ${showDemoSwitcher ? `
        <article class="feature-card">
          <h3>🧪 測試專用：一鍵切換三大職業試玩號</h3>
          <div class="action-row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button class="ghost-button switch-demo-btn" data-demo="demo">⚙️ demo (LV25 戰士)</button>
            <button class="ghost-button switch-demo-btn" data-demo="demo1">🏹 demo1 (LV25 弓手)</button>
            <button class="ghost-button switch-demo-btn" data-demo="demo2">⚗️ demo2 (LV25 法師)</button>
          </div>
          ${state.teacher ? `
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid #2a506d;display:flex;gap:8px;flex-wrap:wrap">
              <button class="primary-button" id="teacherUnlockAllBtn">🔓 解鎖至 96F 出發點</button>
              <button class="ghost-button" id="teacherGrantGoldBtn">💰 +1000 G 測試金</button>
            </div>
          ` : ''}
        </article>
      ` : ''}
    </div>
  `;
}

// ==================== 衣櫃與像素濾鏡頭像工作室 ====================
function openSkinSelectorModal() {
  const p = state.player?.rpg;
  if (!p?.job) return;
  const skins = HERO_SKINS[p.job] || [];
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">APPEARANCE WARDROBE</span><h3>🎨 選擇角色像素模樣（${JOBS[p.job].zh} 共 9 款）</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:10px;margin-top:12px">
      ${skins.map((sk) => `
        <button class="ghost-button pick-wardrobe-skin ${(p.skin || 0) === sk.id ? 'active' : ''}" data-skin="${sk.id}" style="display:flex;flex-direction:column;align-items:center;padding:10px;border:${(p.skin || 0) === sk.id ? '2px solid #50e0e1' : '1px solid #2a506d'}">
          <img src="${getHeroSkinDataUrl(p.job, sk.id, state.assets)}" alt="${sk.zh}" style="width:64px;height:64px;image-rendering:pixelated" />
          <small style="margin-top:6px;font-weight:700">${escapeHtml(tx(sk.zh, sk.en))}</small>
        </button>
      `).join('')}
    </div>
  `);
}

function pixelateImageToDataUrl(img, pxGrid = 32) {
  const tiny = document.createElement('canvas');
  tiny.width = pxGrid; tiny.height = pxGrid;
  const tctx = tiny.getContext('2d');
  const s = Math.min(img.width, img.height);
  const sx = (img.width - s) / 2, sy = (img.height - s) / 2;
  tctx.drawImage(img, sx, sy, s, s, 0, 0, pxGrid, pxGrid);

  const idata = tctx.getImageData(0, 0, pxGrid, pxGrid);
  const d = idata.data, step = 32;
  for (let i = 0; i < d.length; i += 4) {
    d[i]     = Math.min(255, Math.round((d[i] * 1.08) / step) * step);
    d[i + 1] = Math.min(255, Math.round((d[i + 1] * 1.08) / step) * step);
    d[i + 2] = Math.min(255, Math.round((d[i + 2] * 1.08) / step) * step);
  }
  tctx.putImageData(idata, 0, 0);

  const out = document.createElement('canvas');
  out.width = 96; out.height = 96;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(tiny, 0, 0, pxGrid, pxGrid, 0, 0, 96, 96);
  let url = out.toDataURL('image/webp', 0.82);
  if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/jpeg', 0.84);
  return url;
}

function openAvatarModal() {
  if (!state.player?.rpg) return;
  if (state.player.rpg.avatarBanned && !state.teacher) {
    alert(tx('你的自訂頭像功能已被教師鎖定，目前只能使用角色像素圖示。', 'Custom avatar has been disabled by teacher.'));
    return;
  }
  const p = state.player.rpg;
  const fallbackImg = p.job ? getHeroSkinDataUrl(p.job, p.skin || 0, state.assets) : null;
  const cur = p.avatar || fallbackImg;
  openCustomModal(`
    <div class="section-heading compact">
      <div><span class="eyebrow">PIXEL AVATAR STUDIO</span><h3>📷 上傳頭像與像素風濾鏡</h3></div>
      <button class="ghost-button close-custom-modal">✕ 關閉</button>
    </div>
    <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:14px 0">
      <div style="width:96px;height:96px;border:3px solid #50e0e1;border-radius:8px;overflow:hidden;background:#071522;display:flex;align-items:center;justify-content:center">
        ${cur ? `<img src="${cur}" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated"/>` : '⚗️'}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <input type="file" id="avatarFileInput" accept="image/*" />
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ghost-button" id="clearCustomAvatarBtn">恢復職業預設像素圖</button>
        </div>
      </div>
    </div>
  `);
}

// ==================== 全局事件綁定 ====================
function bindEvents() {
  $('#loginButton')?.addEventListener('click', login);
  $('#pinInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
  $('#studentIdInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });

  $('#langToggle')?.addEventListener('click', () => {
    state.lang = state.lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem('hoyu.lang', state.lang);
    updateI18n();
    if (state.player) { renderAll(); if (state.view === 'town') renderFacility(); else renderDungeon(); }
  });

  $('#teacherButton')?.addEventListener('click', () => {
    const pwd = prompt(tx('請輸入教師管理密碼：', 'Enter Teacher Admin Password:'));
    if (!pwd) return;
    if (pwd.trim() === ADMIN_DEFAULT) {
      if (!state.player) loginDemoByKey('demo');
      state.teacher = true;
      showToast(tx('👩‍🏫 已啟用教師管理模式（免積分入場＋解鎖測試工具）！', 'Teacher Mode Enabled!'), 'loot');
      if (state.view === 'town') renderFacility();
    } else {
      alert(tx('教師密碼不正確。', 'Incorrect password.'));
    }
  });

  $('#playerAvatar')?.addEventListener('click', openAvatarModal);

  $('#mapButton')?.addEventListener('click', () => {
    if (!state.dungeon) return;
    state.dungeon.zoomOut = !state.dungeon.zoomOut;
    renderDungeon();
  });

  const onEmergencyRetreat = () => {
    if (!state.dungeon) return;
    openConfirm(
      tx('⚠️ 緊急撤退回城', 'Emergency Retreat'),
      tx('直接回城視為探索中斷，將損失 50% 本局金幣並遺失腰帶內新拾獲的未裝備戰利品（使用腰帶內的「📜 脫出卷軸」則可 100% 全額帶回！）。確定撤退？', 'Retreating loses 50% run gold and unbanked belt loot. Confirm?'),
      () => settleRun(true)
    );
  };
  $('#townButton')?.addEventListener('click', onEmergencyRetreat);
  $('#retreatButton')?.addEventListener('click', onEmergencyRetreat);

  $('#quickStat')?.addEventListener('click', openQuickStatModal);
  $('#quickEquip')?.addEventListener('click', openQuickEquipModal);
  $('#sideChatSend')?.addEventListener('click', () => sendChatMessage('#sideChatInput'));
  $('#sideChatInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChatMessage('#sideChatInput'); });

  $('#storyClose')?.addEventListener('click', closeModals);
  $('#confirmNo')?.addEventListener('click', () => {
    const fn = state.confirmNo;
    closeModals();
    if (fn) fn();
  });
  $('#confirmYes')?.addEventListener('click', () => {
    const fn = state.confirmYes;
    closeModals();
    if (fn) fn();
  });

  document.addEventListener('click', async (e) => {
    const target = e.target;

    const facBtn = target.closest('[data-facility]');
    if (facBtn) {
      if (!state.player) {
        showToast(tx('請先登入帳號（或輸入 demo / 0000 試玩）！', 'Please log in first!'), 'bad');
        return;
      }
      if (state.view === 'dungeon' && state.dungeon) {
        openSkinSelectorModal();
        return;
      }
      state.facility = facBtn.dataset.facility;
      showTown();
      return;
    }

    const rTabBtn = target.closest('.rank-tab-btn');
    if (rTabBtn) {
      state.rankTab = rTabBtn.dataset.rtab || 'floor';
      renderFacility();
      return;
    }

    if (target.id === 'toggleTeacherBossJumpBtn') {
      state.teacherBossJump = !state.teacherBossJump;
      renderFacility();
      return;
    }

    const mvBtn = target.closest('[data-move]');
    if (mvBtn) { move(mvBtn.dataset.move); return; }

    const skBtn = target.closest('[data-skill-id]');
    if (skBtn) { useSkill(skBtn.dataset.skillId); return; }

    const qzBtn = target.closest('[data-quiz-index]');
    if (qzBtn) { answerQuiz(Number(qzBtn.dataset.quizIndex)); return; }

    const beltBtn = target.closest('[data-belt-idx]');
    if (beltBtn) { onBeltSlotClick(Number(beltBtn.dataset.beltIdx)); return; }

    if (target.closest('.close-custom-modal')) { closeModals(); return; }

    if (target.id === 'confirmUseBeltItemBtn') {
      executeBeltItemUse(Number(target.dataset.idx));
      return;
    }
    if (target.id === 'discardOneBeltItemBtn') {
      const idx = Number(target.dataset.idx);
      const b = state.player?.rpg?.belt?.[idx];
      if (b) {
        const meta = ITEMS[b.type] || ITEMS.hp;
        b.qty = (b.qty || 1) - 1;
        if (b.qty <= 0) state.player.rpg.belt.splice(idx, 1);
        closeModals();
        await cloudSave();
        showToast(tx(`🗑️ 已丟棄 1 個 ${meta.nameZh}`, `Discarded 1 ${meta.nameEn}`), 'good');
        if (state.dungeon) {
          pickupGroundDropsAt(state.dungeon.player.x, state.dungeon.player.y);
          renderDungeon();
        }
        renderAll();
      }
      return;
    }

    if (target.id === 'activeAtkBtn') { triggerActiveNormalAttack(); return; }
    if (target.id === 'mageMagicAtkBtn') { state.mageAtkMode = 'magic'; updateAttackControlUI(); triggerActiveNormalAttack(null, 'magic'); return; }
    if (target.id === 'mageMeleeAtkBtn') { state.mageAtkMode = 'melee'; updateAttackControlUI(); triggerActiveNormalAttack(null, 'melee'); return; }

    const quickStatAdd = target.closest('.quick-add-stat-btn');
    if (quickStatAdd) {
      if (applyStatPoint(quickStatAdd.dataset.stat)) {
        renderAll();
        openQuickStatModal();
      }
      return;
    }

    if (target.id === 'beltEquipNowBtn') {
      const idx = Number(target.dataset.idx);
      closeModals();
      equipItemFromSource('belt', idx);
      if (state.dungeon) pickupGroundDropsAt(state.dungeon.player.x, state.dungeon.player.y);
      return;
    }
    if (target.id === 'beltDiscardBtn') {
      const idx = Number(target.dataset.idx);
      const removed = state.player.rpg.belt.splice(idx, 1)[0];
      closeModals();
      showToast(tx(`🗑️ 已丟棄 ${removed?.name || '物品'}，騰出了腰帶空間！`, 'Discarded item!'), 'good');
      if (state.dungeon) {
        pickupGroundDropsAt(state.dungeon.player.x, state.dungeon.player.y);
        renderDungeon();
      }
      renderAll();
      return;
    }

    const cJobBtn = target.closest('.pick-create-job');
    if (cJobBtn) { state.createJob = cJobBtn.dataset.job; renderFacility(); return; }

    const cSkinBtn = target.closest('.pick-create-skin');
    if (cSkinBtn) { state.createSkin = Number(cSkinBtn.dataset.skin); renderFacility(); return; }

    if (target.id === 'confirmCreateCharBtn') {
      const p = state.player.rpg;
      p.job = state.createJob || 'WARRIOR';
      p.skin = state.createSkin ?? 1;
      p.baseStats = { ...JOBS[p.job].stats };
      const firstSkill = SKILLS[p.job][0][0];
      p.unlockedSkills = [firstSkill];
      p.equippedSkills = [firstSkill, null, null, null];
      const st = stats();
      p.hp = st.maxHp; p.mp = st.maxMp;
      await cloudSave();
      state.facility = 'dungeon';
      renderAll();
      renderFacility();
      showToast(tx(`🎉 創立角色成功！歡迎加入 ${JOBS[p.job].zh}！`, 'Character Created!'), 'loot');
      return;
    }

    const flBtn = target.closest('.pick-floor-btn');
    if (flBtn) { state.selectedFloor = Number(flBtn.dataset.floor) || 1; renderFacility(); return; }

    if (target.id === 'startDungeonBtn') {
      const p = state.player.rpg;
      const discount = p.weeklyDiscountWeek !== hkWeek();
      const freeMode = state.teacher || isDemoSid(state.sid);
      const cost = freeMode ? 0 : (discount ? 5 : 10);
      if (!freeMode && state.player.points < cost) {
        alert(tx(`積分不足（需要 ${cost} P，目前 ${state.player.points} P）！請先回物理／化學自習平台完成課題練習賺取積分。`, `Not enough points (${cost} P required).`));
        return;
      }
      if (!freeMode) {
        state.player.points -= cost;
        if (discount) p.weeklyDiscountWeek = hkWeek();
      }
      p.statsRecord.totalRuns = (p.statsRecord.totalRuns || 0) + 1;
      const st = stats();
      p.hp = st.maxHp; p.mp = st.maxMp; p.shield = 0;
      await cloudSave();
      createDungeon(state.selectedFloor || 1);
      enterDungeonView();
      return;
    }

    const statBtn = target.closest('.add-stat-btn');
    if (statBtn) { if (applyStatPoint(statBtn.dataset.stat)) { renderAll(); renderFacility(); } return; }

    const invEqBtn = target.closest('.inv-equip-btn');
    if (invEqBtn) { equipItemFromSource('inv', Number(invEqBtn.dataset.idx)); return; }

    const invSellBtn = target.closest('.inv-sell-btn');
    if (invSellBtn) {
      const idx = Number(invSellBtn.dataset.idx);
      const it = state.player.rpg.inventory[idx];
      if (!it) return;
      const rMeta = getRarityMeta(it.rarity);
      const sellGold = Math.max(2, Math.round((it.itemLv || 1) * 1.5 * rMeta.rank));
      state.player.rpg.inventory.splice(idx, 1);
      state.player.gold = (state.player.gold || 0) + sellGold;
      await cloudSave();
      renderAll();
      renderFacility();
      showToast(tx(`🪙 出售獲得 +${sellGold} G！`, `Sold for +${sellGold} G!`), 'good');
      return;
    }

    const skToggle = target.closest('.toggle-skill-btn');
    if (skToggle) {
      const sid = skToggle.dataset.skill;
      const eq = state.player.rpg.equippedSkills;
      const curIdx = eq.indexOf(sid);
      if (curIdx >= 0) eq[curIdx] = null;
      else {
        const emptyIdx = eq.indexOf(null);
        if (emptyIdx >= 0) eq[emptyIdx] = sid;
        else eq[3] = sid;
      }
      await cloudSave();
      renderAll();
      renderFacility();
      return;
    }

    const talBtn = target.closest('.add-talent-btn');
    if (talBtn) {
      const tid = talBtn.dataset.talent;
      const p = state.player.rpg;
      if ((p.unspentTalentPoints || 0) > 0 && (p.talents[tid] || 0) < 5) {
        p.talents[tid] = (p.talents[tid] || 0) + 1;
        p.unspentTalentPoints--;
        await cloudSave();
        renderAll();
        renderFacility();
      }
      return;
    }

    if (target.id === 'prestigeBtn') {
      openConfirm(
        tx('⭐ 確認進行角色轉生', 'Confirm Prestige'),
        tx('轉生後等級重置回 LV.1，但永久獲得 +10% 全能力倍率與一顆榮譽星章，且保留所有裝備與金幣！確定轉生？', 'Reset level to LV.1 for permanent +10% all stats?'),
        async () => {
          const p = state.player.rpg;
          p.prestige = (p.prestige || 0) + 1;
          p.level = 1; p.exp = 0; p.unspentStatPoints = 0;
          p.baseStats = { ...JOBS[p.job].stats };
          const st = stats(); p.hp = st.maxHp; p.mp = st.maxMp;
          broadcastEvent(`⭐ 榮耀轉生！完成了第 ${p.prestige} 次轉生，全能力永久提升！`);
          await cloudSave();
          renderAll();
          renderFacility();
        }
      );
      return;
    }

    // 商店購買（嚴格檢查每種藥水獨立 5 支上限）
    const buyBtn = target.closest('.buy-item-btn');
    if (buyBtn) {
      const k = buyBtn.dataset.item;
      const meta = ITEMS[k];
      const maxS = meta.maxStack || 5;
      if ((state.player.gold || 0) < meta.cost) { showToast(tx('金幣不足！', 'Not enough gold!'), 'bad'); return; }
      const belt = state.player.rpg.belt;
      const existing = belt.find((b) => b.kind === 'item' && b.type === k);
      if (existing) {
        if ((existing.qty || 1) >= maxS) {
          showToast(tx(`${meta.nameZh} 攜帶量已達上限 (${maxS}/${maxS})！`, `Max stack (${maxS}/${maxS}) reached!`), 'bad');
          return;
        }
        existing.qty = (existing.qty || 1) + 1;
      } else if (belt.length < 8) {
        belt.push({ kind: 'item', type: k, qty: 1 });
      } else {
        showToast(tx('腰帶 8 格已滿！請先整理腰帶。', 'Belt full!'), 'bad');
        return;
      }
      state.player.gold -= meta.cost;
      await cloudSave();
      renderAll();
      renderFacility();
      showToast(tx(`✅ 已購買 ${meta.nameZh}！`, `Bought ${meta.nameEn}!`), 'good');
      return;
    }

    if (target.id === 'buyRevivePtsBtn') {
      const maxS = ITEMS.revive.maxStack || 3;
      if ((state.player.points || 0) < ITEMS.revive.cost) { showToast(tx('自習積分不足！', 'Not enough points!'), 'bad'); return; }
      const belt = state.player.rpg.belt;
      const existing = belt.find((b) => b.kind === 'item' && b.type === 'revive');
      if (existing) {
        if ((existing.qty || 1) >= maxS) {
          showToast(tx(`復活十字架已達攜帶上限 (${maxS}/${maxS})！`, `Max stack reached!`), 'bad');
          return;
        }
        existing.qty = (existing.qty || 1) + 1;
      } else if (belt.length < 8) {
        belt.push({ kind: 'item', type: 'revive', qty: 1 });
      } else {
        showToast(tx('腰帶 8 格已滿！', 'Belt full!'), 'bad');
        return;
      }
      state.player.points -= ITEMS.revive.cost;
      await cloudSave();
      renderAll();
      renderFacility();
      showToast(tx('✚ 成功兌換復活十字架！', 'Redeemed Revive Cross!'), 'loot');
      return;
    }

    if (target.id === 'buyMysteryBoxBtn') {
      const cost = Number(target.dataset.cost) || 150;
      if ((state.player.gold || 0) < cost) { showToast(tx('金幣不足！', 'Not enough gold!'), 'bad'); return; }
      state.player.gold -= cost;
      const eq = generateEquipment(Math.max(1, state.player.rpg.maxUnlockedFloor || 1), 'shop');
      state.player.rpg.inventory.push(eq);
      if (eq.rarity === 'gold' || eq.hasSpecialPrefix) {
        broadcastEvent(`🎁 盲盒奇蹟！在實驗室商店抽出了 ${eq.name}！`);
      }
      await cloudSave();
      renderAll();
      renderFacility();
      showToast(tx(`🎁 開出：${eq.name}（已放入角色背包）！`, `Unboxed: ${eq.name}!`), 'loot');
      return;
    }

    const enhBtn = target.closest('.enhance-eq-btn');
    if (enhBtn) {
      const slot = enhBtn.dataset.slot;
      const cost = Number(enhBtn.dataset.cost) || 100;
      const it = state.player.rpg.equipment?.[slot];
      if (!it || (it.enhanceLv || 0) >= 10) return;
      if ((state.player.gold || 0) < cost) { showToast(tx('強化金幣不足！', 'Not enough gold!'), 'bad'); return; }
      state.player.gold -= cost;
      it.enhanceLv = (it.enhanceLv || 0) + 1;
      if (it.enhanceLv === 10) {
        broadcastEvent(`🔨 神匠鍛造！成功將 ${it.name} 強化至最高 +10！`);
      }
      await cloudSave();
      renderAll();
      renderFacility();
      showToast(tx(`🔨 強化成功！${it.name} 升至 +${it.enhanceLv}！`, `Enhanced to +${it.enhanceLv}!`), 'loot');
      return;
    }

    if (target.id === 'chatSendBtn') { sendChatMessage('#chatInput'); return; }
    if (target.id === 'openWardrobeBtn') { openSkinSelectorModal(); return; }
    if (target.id === 'openAvatarStudioBtn') { openAvatarModal(); return; }

    const wardSkin = target.closest('.pick-wardrobe-skin');
    if (wardSkin) {
      state.player.rpg.skin = Number(wardSkin.dataset.skin) || 0;
      closeModals();
      await cloudSave();
      renderAll();
      if (state.view === 'town') renderFacility();
      showToast(tx('🎨 已更換角色像素模樣！', 'Skin updated!'), 'loot');
      return;
    }

    if (target.id === 'clearCustomAvatarBtn') {
      state.player.rpg.avatar = null;
      closeModals();
      await cloudSave();
      renderAll();
      if (state.view === 'town') renderFacility();
      return;
    }

    if (target.id === 'deleteRebuildCharBtn') {
      openConfirm(
        tx('♻️ 確認刪除角色重練', 'Rebuild Character'),
        tx(`確定將角色重置回未創角 LV.1 狀態？（初始金幣 ${START_GOLD} G，你的 ${state.player.points} P 自習積分將 100% 保留！）`, 'Reset character to LV.1? Self-study points are 100% kept!'),
        async () => {
          const keptPts = state.player.points || 0;
          const keptTotalPts = state.player.totalPointsEarned || 0;
          const keptSubs = state.player.rpg.enrolledSubjects || ['PHY', 'CHEM'];
          state.player.gold = START_GOLD;
          state.player.rpg = defaultRpg();
          state.player.rpg.enrolledSubjects = keptSubs;
          state.player.points = keptPts;
          state.player.totalPointsEarned = keptTotalPts;
          state.facility = 'dungeon';
          await cloudSave();
          renderAll();
          renderFacility();
        }
      );
      return;
    }

    if (target.id === 'logoutSwitchBtn') {
      state.player = null;
      state.dungeon = null;
      state.sid = '';
      showScreen('loginScreen');
      return;
    }

    const demoSw = target.closest('.switch-demo-btn');
    if (demoSw) { loginDemoByKey(demoSw.dataset.demo); return; }

    if (target.id === 'teacherUnlockAllBtn') {
      state.player.rpg.maxUnlockedFloor = 96;
      state.player.rpg.highestClearedFloor = 95;
      renderFacility();
      showToast('🔓 已解鎖 1F / 6F / 11F ... 96F 全部出發點！', 'loot');
      return;
    }
    if (target.id === 'teacherGrantGoldBtn') {
      state.player.gold = (state.player.gold || 0) + 1000;
      renderAll();
      showToast('💰 +1000 G 測試金幣！', 'loot');
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target?.id === 'avatarFileInput') {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          state.player.rpg.avatar = pixelateImageToDataUrl(img, 32);
          closeModals();
          await cloudSave();
          renderAll();
          if (state.view === 'town') renderFacility();
          showToast(tx('📷 像素風頭像已更新！', 'Pixel avatar updated!'), 'loot');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }
  });

  $('#dungeonCanvas')?.addEventListener('click', (e) => {
    const d = state.dungeon;
    if (!d || state.view !== 'dungeon' || !$('#modalLayer')?.classList.contains('hidden')) return;
    const cv = e.currentTarget;
    const rect = cv.getBoundingClientRect();
    const view = d.zoomOut ? VIEWPORT_CONFIG.wideView : VIEWPORT_CONFIG.normalView;
    const half = (view - 1) / 2;
    const vx = Math.floor(((e.clientX - rect.left) / rect.width) * view);
    const vy = Math.floor(((e.clientY - rect.top) / rect.height) * view);
    const gx = d.player.x - half + vx;
    const gy = d.player.y - half + vy;

    const dx = gx - d.player.x, dy = gy - d.player.y;
    if (dx === 0 && dy === 0) { move('wait'); return; }

    const clickedEnemy = d.enemies.find((en) => en.x === gx && en.y === gy);
    if (clickedEnemy) {
      const job = state.player.rpg.job || 'WARRIOR';
      const range = job === 'RANGER' ? 3 : (job === 'MAGE' ? (state.mageAtkMode === 'melee' ? 1 : 2) : 1);
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      if (dist <= range) {
        triggerActiveNormalAttack(clickedEnemy);
        return;
      }
    }

    const dir = Math.abs(dx) >= Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    move(dir);
  });

  // 鍵盤快速鍵（新增 M 鍵開關右上角 MINI MAP）
  window.addEventListener('keydown', (e) => {
    if (state.view !== 'dungeon' || !state.dungeon) return;
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    if (!$('#modalLayer')?.classList.contains('hidden')) {
      if (['1', '2', '3', '4', 'a', 'b', 'c', 'd'].includes(e.key.toLowerCase()) && state.pending) {
        const map = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
        answerQuiz(map[e.key.toLowerCase()]);
      }
      return;
    }

    const k = e.key.toLowerCase();
    if (k === 'm') { e.preventDefault(); toggleMiniMapOverlay(); return; }
    if (k === 'arrowup' || k === 'w') { e.preventDefault(); move('up'); }
    else if (k === 'arrowdown' || k === 's') { e.preventDefault(); move('down'); }
    else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); move('left'); }
    else if (k === 'arrowright' || k === 'd') { e.preventDefault(); move('right'); }
    else if (k === ' ') { e.preventDefault(); move('wait'); }
    else if (k === 'f') { e.preventDefault(); if (state.player.rpg.job === 'MAGE') state.mageAtkMode = 'magic'; updateAttackControlUI(); triggerActiveNormalAttack(); }
    else if (k === 'g' && state.player.rpg.job === 'MAGE') { e.preventDefault(); state.mageAtkMode = 'melee'; updateAttackControlUI(); triggerActiveNormalAttack(null, 'melee'); }
    else if (['1', '2', '3', '4'].includes(k)) {
      const sid = state.player?.rpg?.equippedSkills?.[Number(k) - 1];
      if (sid) useSkill(sid);
    }
  });
}

// ==================== 啟動初始化 ====================
function init() {
  preloadSprites();
  initDungeonLogic({
    state, tx, log, showToast, openConfirm, askQuiz,
    settleRun, winRun, renderAll, renderBelt, renderDungeon, broadcastEvent
  });
  attachVisualEngine(state, zoneFor, BOSSES, tx, stats);
  updateI18n();
  bindEvents();

  const lastSid = localStorage.getItem('hoyu.lastSid');
  if (lastSid && $('#studentIdInput')) $('#studentIdInput').value = lastSid;

  loadQuiz();
  setupFirebase();
}

init();
