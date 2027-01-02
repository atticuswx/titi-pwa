/* ==========================================================================
   提一提 · PWA
   Vanilla JS, zero dependencies. State lives in localStorage (this device only).
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Helpers & constants
   * ------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const LS_KEY = 'titi-pwa-v1';
  const DAILY_SETS = 3;
  const PROGRAM_WEEKS = 12;
  const PROGRAM_DAYS = 84;
  const DEFAULT_TRAIN_TIMES = ['10:00', '15:00', '20:00'];
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  const TIPS = [
    '发力时别憋气，全程自然呼吸。',
    '先完全松开，再休息几秒；恢复比硬撑更重要。',
    '通常 6–8 周开始有感觉，至少坚持 3 个月再评估。',
    '质量比数量重要：10 次做对，胜过 30 次夹臀憋气。',
    '喝水别等口渴：设好提醒，达标就停，不用硬灌。',
    '先完成新手 2 周，再考虑升到进阶或耐力。',
    '快速收放是加练，不替代每天 3 组慢收缩。'
  ];

  const PLANS = {
    beginner: {
      id: 'beginner', name: '新手', tag: '推荐', desc: '找到发力感 · 10 次',
      detail: '收 1″ · 保持 3″ · 放松 6″', tip: '找到发力感：像忍住排气，向内、向上提',
      obTip: '找到发力感 · 收 1″ / 保持 3″ / 放松 6″',
      contract: 1000, hold: 3000, relax: 6000, reps: 10, quick: false
    },
    advanced: {
      id: 'advanced', name: '进阶', tag: '', desc: '稳稳保持 · 10 次',
      detail: '收 1″ · 保持 5″ · 放松 8″', tip: '建议先完成新手 2 周，无不适再升级',
      obTip: '建议先完成新手 2 周 · 保持 5″',
      contract: 1000, hold: 5000, relax: 8000, reps: 10, quick: false
    },
    endurance: {
      id: 'endurance', name: '耐力', tag: '', desc: '挑战 8 秒保持 · 8 次',
      detail: '收 1″ · 保持 8″ · 放松 10″', tip: '用约七成力，保持动作不变形，别憋气',
      obTip: '建议先完成进阶 2 周 · 保持 8″',
      contract: 1000, hold: 8000, relax: 10000, reps: 8, quick: false
    },
    quick: {
      id: 'quick', name: '快速收放', tag: '加练', desc: '快速收放 · 12 次',
      detail: '收 1″ · 保持 1″ · 放松 2″', tip: '慢收缩之后再练，不替代每天 3 组慢收缩',
      obTip: '加练用，不替代每日 3 组慢收缩',
      contract: 1000, hold: 1000, relax: 2000, reps: 12, quick: true
    }
  };

  const pad2 = (n) => String(n).padStart(2, '0');
  const dateKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayKey = () => dateKey(new Date());
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const nowHM = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  const isShown = (sel) => { const el = $(sel); return !!el && el.classList.contains('show'); };

  function estLabel(plan) {
    const total = 3000 + plan.reps * (plan.contract + plan.hold + plan.relax);
    return `约 ${Math.max(1, Math.round(total / 60000))} 分钟`;
  }
  function fmtDuration(ms) {
    const total = Math.round(ms / 1000);
    const m = Math.floor(total / 60), s = total % 60;
    if (m <= 0) return `${s} 秒`;
    return s === 0 ? `${m} 分钟` : `${m} 分 ${pad2(s)} 秒`;
  }

  /* ------------------------------------------------------------------ *
   *  State (seeded demo data + localStorage persistence)
   * ------------------------------------------------------------------ */
  function seedState() {
    const now = new Date();
    const history = {};
    const sets = [2, 3, 1, 3, 3, 2];
    const quickSets = [0, 1, 0, 1, 0, 0];
    const mls = [1650, 1800, 1500, 2100, 1800, 1950];
    for (let i = 6; i >= 1; i--) {
      history[dateKey(addDays(now, -i))] = { sets: sets[6 - i], quickSets: quickSets[6 - i], ml: mls[6 - i] };
    }
    return {
      v: 1,
      onboarded: false,
      learned: false,
      dateKey: dateKey(now),
      programStart: null,
      today: { sets: 0, quickSets: 0, waterLog: [{ t: '08:15', ml: 200 }, { t: '09:40', ml: 200 }, { t: '11:20', ml: 200 }] },
      history,
      settings: { defaultPlan: 'beginner', trainingReminders: DEFAULT_TRAIN_TIMES.slice(), waterReminder: true, waterInterval: 2, waterGoal: 1800, sound: true, vibration: true, privacy: false },
      lastPlan: null
    };
  }

  let state;
  let storageOk = false;
  let storageError = '';
  let idbOk = false;
  let idbChecked = false;
  const LS_BACKUP_KEY = LS_KEY + '.bak';
  const IDB_NAME = 'titi-pwa';
  const IDB_STORE = 'kv';
  let idbPromise = null;

  function totalWater() {
    return (state.today.waterLog || []).reduce((a, b) => a + b.ml, 0);
  }

  function probeLocalStorage() {
    try {
      const k = '__titi_probe__';
      localStorage.setItem(k, '1');
      const ok = localStorage.getItem(k) === '1';
      localStorage.removeItem(k);
      storageOk = ok;
      if (!ok) storageError = 'readback failed';
    } catch (e) {
      storageOk = false;
      storageError = String((e && e.name) || e);
    }
    return storageOk;
  }

  function openIdb() {
    if (!idbPromise) {
      idbPromise = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) return reject(new Error('no indexedDB'));
        let req;
        try { req = indexedDB.open(IDB_NAME, 1); } catch (e) { return reject(e); }
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('idb open failed'));
        req.onblocked = () => reject(new Error('idb blocked'));
      });
      idbPromise.catch(() => { idbPromise = null; });
    }
    return idbPromise;
  }

  function idbSet(key, val) {
    return openIdb().then((db) => new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) { resolve(false); }
    })).catch(() => false);
  }

  function idbGet(key) {
    return openIdb().then((db) => new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const r = tx.objectStore(IDB_STORE).get(key);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(undefined);
      } catch (e) { resolve(undefined); }
    })).catch(() => undefined);
  }

  function idbDel(key) {
    return openIdb().then((db) => new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) { resolve(false); }
    })).catch(() => false);
  }

  async function checkIdb() {
    const ok = await idbSet('__probe__', Date.now());
    idbOk = ok;
    idbChecked = true;
    updateStorageUi();
    return ok;
  }

  function updateStorageUi() {
    const bad = idbChecked && !storageOk && !idbOk;
    const warn = $('#storageWarning');
    if (warn) warn.classList.toggle('hide', !bad);
    const obWarn = $('#obStorageWarn');
    if (obWarn) obWarn.classList.toggle('hide', !bad);
    const val = $('#storageVal');
    const hint = $('#storageHint');
    if (!val || !hint) return;
    if (!idbChecked) {
      val.textContent = '检查中';
      hint.textContent = '正在检查本机存储…';
    } else if (storageOk) {
      val.textContent = '正常';
      hint.textContent = '设置与进度已保存在本机；清除站点数据会丢失';
    } else if (idbOk) {
      val.textContent = '备用模式';
      hint.textContent = '主存储不可用，已改用 IndexedDB 保存';
    } else {
      val.textContent = '无法保存';
      hint.textContent = '当前窗口不允许保存本机数据，请换普通浏览器窗口';
    }
  }

  function save() {
    const json = JSON.stringify(state);
    try {
      localStorage.setItem(LS_KEY, json);
      localStorage.setItem(LS_BACKUP_KEY, json);
      storageOk = true;
    } catch (e) {
      storageOk = false;
      storageError = String((e && e.name) || e);
    }
    idbSet('state', json);
    updateStorageUi();
  }

  function readLocalState() {
    try {
      const a = localStorage.getItem(LS_KEY);
      if (a) return JSON.parse(a);
    } catch (e) { storageOk = false; }
    try {
      const b = localStorage.getItem(LS_BACKUP_KEY);
      if (b) return JSON.parse(b);
    } catch (e) { storageOk = false; }
    return null;
  }

  function normalizeState(raw) {
    state = raw;
    const rawSettings = state.settings || {};
    const migrated = {};
    if (rawSettings.trainingReminder !== undefined && !Array.isArray(rawSettings.trainingReminders)) {
      migrated.trainingReminders = rawSettings.trainingReminder ? [rawSettings.trainingReminder] : [];
    }
    state.settings = Object.assign(
      { defaultPlan: 'beginner', trainingReminders: DEFAULT_TRAIN_TIMES.slice(), waterReminder: true, waterInterval: 2, waterGoal: 1800, sound: true, vibration: true, privacy: false },
      rawSettings, migrated
    );
    delete state.settings.trainingReminder;
    if (!Array.isArray(state.settings.trainingReminders)) state.settings.trainingReminders = DEFAULT_TRAIN_TIMES.slice();
    state.settings.trainingReminders = state.settings.trainingReminders.filter((t) => typeof t === 'string').slice().sort();
    if (!PLANS[state.settings.defaultPlan] || PLANS[state.settings.defaultPlan].quick) state.settings.defaultPlan = 'beginner';
    if (!PLANS[state.lastPlan] || PLANS[state.lastPlan].quick) state.lastPlan = null;
    if (!state.today || !Array.isArray(state.today.waterLog)) state.today = { sets: 0, quickSets: 0, waterLog: [] };
    state.today.quickSets = state.today.quickSets || 0;
    state.learned = !!state.learned;
    if (!state.history || typeof state.history !== 'object') state.history = {};
    Object.keys(state.history).forEach((k) => { state.history[k].quickSets = state.history[k].quickSets || 0; });
    const tk = todayKey();
    if (state.dateKey !== tk) {
      const prevMl = (state.today.waterLog || []).reduce((a, b) => a + b.ml, 0);
      if (state.today.sets > 0 || state.today.quickSets > 0 || prevMl > 0) {
        state.history[state.dateKey] = { sets: state.today.sets || 0, quickSets: state.today.quickSets || 0, ml: prevMl };
      }
      state.dateKey = tk;
      state.today = { sets: 0, quickSets: 0, waterLog: [] };
      save();
    }
    if (!state.programStart) state.programStart = state.dateKey || tk;
    return state;
  }

  function load() {
    probeLocalStorage();
    const raw = readLocalState();
    if (raw && raw.v === 1) normalizeState(raw);
    else state = seedState();
  }

  function requestPersistentStorage() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        navigator.storage.persist().catch(() => {});
      }
    } catch (e) { /* optional */ }
  }

  // If localStorage was cleared (or unavailable) but IndexedDB still holds a saved profile, restore it.
  async function tryRestoreFromIdb() {
    const text = await idbGet('state');
    if (!text) return false;
    let raw = null;
    try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return false; }
    if (!raw || raw.v !== 1) return false;
    if (state && state.onboarded) return false;
    normalizeState(raw);
    if (!state.onboarded) return false;
    save();
    hideOnboarding();
    ob = null;
    setTab('today');
    renderAll();
    toast('已从本机备份恢复设置');
    return true;
  }

  // Plan used by Today's main CTA. "快速收放" is an add-on and never becomes the daily plan.
  function quickPlanId() {
    let id = state.lastPlan;
    if (!PLANS[id] || PLANS[id].quick) id = state.settings.defaultPlan;
    if (!PLANS[id] || PLANS[id].quick) id = 'beginner';
    return id;
  }

  function getStreak() {
    let d = new Date();
    let count = 0;
    const trainedOn = (dt) => {
      const k = dateKey(dt);
      if (k === state.dateKey) return ((state.today.sets || 0) + (state.today.quickSets || 0)) > 0;
      const h = state.history[k];
      return !!h && (((h.sets || 0) + (h.quickSets || 0)) > 0);
    };
    if (!trainedOn(d)) d = addDays(d, -1);
    for (let guard = 0; guard < 400; guard++) {
      if (trainedOn(d)) { count++; d = addDays(d, -1); } else break;
    }
    return count;
  }

  function last7() {
    const out = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = addDays(now, -i);
      const k = dateKey(d);
      const isToday = i === 0;
      const h = state.history[k] || { sets: 0, ml: 0 };
      out.push({
        key: k, week: WEEK[d.getDay()], isToday,
        sets: isToday ? (state.today.sets || 0) : h.sets,
        ml: isToday ? totalWater() : h.ml
      });
    }
    return out;
  }

  function programInfo() {
    let start = state.programStart ? new Date(state.programStart + 'T00:00:00') : new Date();
    if (isNaN(start.getTime())) start = new Date();
    const now = new Date();
    const s0 = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const n0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.floor((n0 - s0) / 86400000) + 1;
    const elapsed = clamp(diff, 1, PROGRAM_DAYS);
    const week = Math.min(PROGRAM_WEEKS, Math.ceil(elapsed / 7));
    return { week, elapsed, progress: elapsed / PROGRAM_DAYS };
  }

  /* ------------------------------------------------------------------ *
   *  Haptics & audio (honest fallbacks: WebAudio + Vibration API when available)
   * ------------------------------------------------------------------ */
  // Distinct vibration patterns per training phase (ms: vibrate / pause / vibrate ...).
  // Android Chrome/Edge (and most Chromium browsers) support navigator.vibrate; iOS Safari does not expose it.
  const VIB_PATTERNS = {
    start: [12],
    prepTick: [12],
    notification: [36, 50, 36],
    click: [16],
    directionDown: [90],
    rest: [20, 90, 20],
    success: [20, 40, 20, 40, 60]
  };
  function vibrationSupported() { return typeof navigator.vibrate === 'function'; }
  function currentVibrationHint() {
    if (!vibrationSupported()) return '当前浏览器不支持震动（iPhone Safari 暂不支持）';
    if (!state.settings.vibration) return '已关闭，开启后收、保持、放松、休息每个阶段都会震动';
    return '收、保持、放松、休息每个阶段都会震动';
  }

  const Haptic = {
    ctx: null,
    ensure() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!this.ctx && AC) this.ctx = new AC();
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { /* optional */ }
    },
    buzz(type) {
      if (!state.settings.vibration) return;
      try {
        if (typeof navigator.vibrate !== 'function') return;
        // Only vibrate after a real user gesture (avoids console noise before first tap).
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        navigator.vibrate(VIB_PATTERNS[type] || VIB_PATTERNS.prepTick);
      } catch (e) { /* ignore */ }
    },
    play(type, label, silent) {
      if (silent) return;
      // Vibration and sound are independent switches: vibration still fires when sound is off.
      this.buzz(type);
      if (!state.settings.sound) return;
      this.ensure();
      const ctx = this.ctx;
      if (!ctx) return;
      try {
        const t = ctx.currentTime + 0.006;
        if (type === 'click' || type === 'prepTick') this.tone(1600, 1200, 0.03, 0.055, 'triangle', t);
        else if (type === 'notification') { this.tone(300, 150, 0.12, 0.3, 'triangle', t); this.tone(110, 62, 0.16, 0.4, 'sine', t); this.tone(260, 140, 0.12, 0.2, 'triangle', t + 0.11); }
        else if (type === 'directionDown') this.tone(480, 190, 0.22, 0.2, 'sine', t);
        else if (type === 'rest') { this.tone(360, 360, 0.09, 0.14, 'sine', t); this.tone(300, 300, 0.12, 0.14, 'sine', t + 0.12); }
        else if (type === 'success') { this.tone(660, 660, 0.11, 0.13, 'sine', t); this.tone(990, 990, 0.19, 0.13, 'sine', t + 0.11); }
        else if (type === 'start') this.tone(520, 700, 0.1, 0.11, 'sine', t);
      } catch (e) { /* ignore */ }
    },
    tone(f1, f2, dur, peak, wave, t0) {
      const ctx = this.ctx; if (!ctx) return;
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.type = wave || 'sine';
      osc.frequency.setValueAtTime(f1, t0);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
  };

  /* ------------------------------------------------------------------ *
   *  UI state
   * ------------------------------------------------------------------ */
  const ui = { tab: 'today', chart: 'train', sheetOpen: false, alertOpen: false };
  let ob = null;
  let prepSelected = null;
  let lastSummary = null;
  let techStep = 0;
  let techNext = 'prep';
  let toastTimer = 0;
  let deferredInstall = null;
  let wakeLock = null;

  /* ------------------------------------------------------------------ *
   *  Training session engine
   * ------------------------------------------------------------------ */
  const Session = {
    active: false, paused: false, plan: null, planId: null,
    t: 0, total: 0, segs: [], events: [], evIdx: 0,
    raf: 0, lastTs: 0, speed: 1,
    lastPhaseKey: '', lastStroke: '', lastLive: ''
  };

  function buildTimeline(plan) {
    const segs = []; const events = [];
    segs.push({ phase: 'prep', start: 0, end: 3000, rep: -1 });
    events.push({ at: 0, type: 'start', label: '准备开始' });
    events.push({ at: 1000, type: 'prepTick', label: '准备 2 秒' });
    events.push({ at: 2000, type: 'prepTick', label: '准备 1 秒' });
    let t = 3000;
    for (let r = 0; r < plan.reps; r++) {
      segs.push({ phase: 'contract', start: t, end: t + plan.contract, rep: r });
      events.push({ at: t, type: 'notification', label: `第 ${r + 1} 次 · 收` });
      t += plan.contract;
      segs.push({ phase: 'hold', start: t, end: t + plan.hold, rep: r });
      const ticks = Math.ceil(plan.hold / 1000);
      for (let h = 0; h < ticks; h++) {
        events.push({ at: t + h * 1000, type: 'click', label: `保持 ${Math.max(1, Math.ceil((plan.hold - h * 1000) / 1000))} 秒` });
      }
      t += plan.hold;
      segs.push({ phase: 'relax', start: t, end: t + plan.relax, rep: r });
      events.push({ at: t, type: 'directionDown', label: `第 ${r + 1} 次 · 放松` });
      events.push({ at: t + Math.min(1000, plan.relax), type: 'rest', label: `第 ${r + 1} 次 · 休息` });
      t += plan.relax;
    }
    events.push({ at: t, type: 'success', label: '训练完成' });
    return { segs, events, total: t };
  }

  async function requestWakeLock() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
  }
  function releaseWakeLock() {
    try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignore */ }
    wakeLock = null;
  }

  function startSession(planId) {
    const plan = PLANS[planId] || PLANS.beginner;
    if (Session.raf) cancelAnimationFrame(Session.raf);
    hideOnboarding(); hideTechnique();
    closePrep(false); closeWater(); hideSummary(); closeSheet(); closeAlert(); closeNotif();
    Haptic.ensure();
    if (!plan.quick) state.lastPlan = plan.id;
    save();
    const tl = buildTimeline(plan);
    Session.active = true; Session.paused = false;
    Session.plan = plan; Session.planId = plan.id;
    Session.t = 0; Session.total = tl.total; Session.segs = tl.segs; Session.events = tl.events; Session.evIdx = 0;
    Session.speed = 1;
    Session.lastPhaseKey = ''; Session.lastStroke = 'url(#gradWarm)'; Session.lastLive = '准备开始';
    prepSelected = plan.id;

    $('#sessionFoot').textContent = `收 ${plan.contract / 1000}″ · 保持 ${plan.hold / 1000}″ · 放松 ${plan.relax / 1000}″`;
    $('#sessionPlanName').textContent = plan.quick ? '快速收放' : `${plan.name}方案`;
    const sh = $('#sessionHint');
    if (sh) {
      sh.textContent = !vibrationSupported()
        ? '当前浏览器不支持震动 · 轻点圆环暂停或继续'
        : (state.settings.vibration ? '每个阶段都有震动 · 轻点圆环暂停或继续' : '震动已关闭 · 轻点圆环暂停或继续');
    }
    $('#sessionStage').classList.remove('paused');
    $('#sessionStage').dataset.phase = 'prep';
    $('#phaseWord').textContent = '准备';
    $('#phaseNum').textContent = '3';
    $('#repCounter').textContent = `共 ${plan.reps} 次`;
    $('#ringLive').setAttribute('r', '88');
    $('#ringLive').setAttribute('stroke', 'url(#gradWarm)');
    Session.lastTs = performance.now();
    $('#session').classList.add('show');
    requestWakeLock();
    Session.raf = requestAnimationFrame(sessionFrame);
  }

  function sessionFrame(ts) {
    if (!Session.active) return;
    const dt = Math.min(90, Math.max(0, ts - Session.lastTs));
    Session.lastTs = ts;
    if (!Session.paused) {
      advanceSession(dt * Session.speed);
      if (!Session.active) return;
      renderSessionFrame();
    }
    Session.raf = requestAnimationFrame(sessionFrame);
  }

  function advanceSession(dtMs) {
    Session.t = Math.min(Session.total, Session.t + dtMs);
    while (Session.evIdx < Session.events.length && Session.events[Session.evIdx].at <= Session.t) {
      const ev = Session.events[Session.evIdx++];
      Haptic.play(ev.type, ev.label);
    }
    if (Session.t >= Session.total) finishSession();
  }

  function renderSessionFrame() {
    const t = Session.t;
    let seg = Session.segs[Session.segs.length - 1];
    for (let i = 0; i < Session.segs.length; i++) {
      if (t < Session.segs[i].end) { seg = Session.segs[i]; break; }
    }
    const remain = Math.max(0, seg.end - t);
    const u = clamp((t - seg.start) / (seg.end - seg.start), 0, 1);
    const num = Math.max(1, Math.ceil(remain / 1000));
    let word = '准备', r = 88, phaseAttr = seg.phase;

    if (seg.phase === 'prep') {
      word = '准备'; r = 88;
    } else if (seg.phase === 'contract') {
      word = '收'; r = 88 - (88 - 52) * easeInOutCubic(u);
    } else if (seg.phase === 'hold') {
      word = '保持'; r = 52 + 1.6 * Math.sin(2 * Math.PI * ((t - seg.start) / 1000));
    } else {
      const elapsed = t - seg.start;
      const openDur = Math.min(1000, seg.end - seg.start);
      if (elapsed < openDur) {
        word = '放松'; phaseAttr = 'relax';
        r = 52 + (88 - 52) * easeOutCubic(clamp(elapsed / openDur, 0, 1));
      } else {
        word = '休息'; phaseAttr = 'rest'; r = 88;
      }
    }

    const key = `${phaseAttr}|${seg.rep}|${num}`;
    if (key !== Session.lastPhaseKey) {
      Session.lastPhaseKey = key;
      $('#phaseWord').textContent = word;
      $('#phaseNum').textContent = String(num);
      $('#sessionStage').dataset.phase = phaseAttr;
      $('#repCounter').textContent = seg.phase === 'prep' ? `共 ${Session.plan.reps} 次` : `第 ${seg.rep + 1} / ${Session.plan.reps} 次`;
    }
    $('#ringLive').setAttribute('r', r.toFixed(2));
    const stroke = seg.phase === 'relax' ? 'url(#gradCool)' : 'url(#gradWarm)';
    if (stroke !== Session.lastStroke) {
      Session.lastStroke = stroke;
      $('#ringLive').setAttribute('stroke', stroke);
    }
  }

  function togglePause() {
    if (!Session.active) return;
    if (isShown('#alert') || isShown('#notif') || isShown('#sheet')) return;
    Session.paused = !Session.paused;
    Session.lastTs = performance.now();
    $('#sessionStage').classList.toggle('paused', Session.paused);
  }

  function finishSession() {
    if (!Session.active) return;
    const plan = Session.plan;
    Session.active = false; Session.paused = false;
    if (Session.raf) cancelAnimationFrame(Session.raf);
    Session.raf = 0;
    releaseWakeLock();
    $('#session').classList.remove('show');
    $('#sessionStage').classList.remove('paused');
    const durationMs = plan.reps * (plan.contract + plan.hold + plan.relax);
    if (plan.quick) state.today.quickSets = (state.today.quickSets || 0) + 1;
    else state.today.sets = (state.today.sets || 0) + 1;
    save();
    const info = {
      planId: plan.id, planName: plan.name, quick: !!plan.quick, reps: plan.reps, durationMs,
      sets: state.today.sets || 0, quickSets: state.today.quickSets || 0, goal: DAILY_SETS, streak: getStreak()
    };
    renderAll();
    showSummary(info);
  }

  function fastForwardSession() {
    if (!Session.active) startSession(quickPlanId());
    if (!Session.active) return;
    while (Session.evIdx < Session.events.length) {
      const ev = Session.events[Session.evIdx++];
      Haptic.play(ev.type, ev.label, ev.type !== 'success');
    }
    Session.t = Session.total;
    finishSession();
  }

  function stopSession() {
    if (Session.raf) cancelAnimationFrame(Session.raf);
    Session.raf = 0;
    Session.active = false; Session.paused = false;
    releaseWakeLock();
    const layer = $('#session'); if (layer) layer.classList.remove('show');
    const stage = $('#sessionStage'); if (stage) stage.classList.remove('paused');
  }

  /* ------------------------------------------------------------------ *
   *  Toast / Alert / Sheet
   * ------------------------------------------------------------------ */
  function toast(msg) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2100);
  }

  function openAlert({ title, body = '', buttons }) {
    $('#alertTitle').textContent = title;
    $('#alertBody').textContent = body || '';
    const box = $('#alertButtons'); box.innerHTML = '';
    buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'alert-btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '');
      btn.textContent = b.label;
      btn.addEventListener('click', () => { closeAlert(); if (b.action) b.action(); });
      box.appendChild(btn);
    });
    $('#alert').classList.add('show');
    ui.alertOpen = true;
  }
  function closeAlert() { const a = $('#alert'); if (a) a.classList.remove('show'); ui.alertOpen = false; }

  function openSheet(html, bind) {
    $('#sheetBody').innerHTML = html;
    $('#sheet').classList.add('show');
    ui.sheetOpen = true;
    $('#sheetCard').scrollTop = 0;
    if (bind) bind();
  }
  function closeSheet() { const s = $('#sheet'); if (s) s.classList.remove('show'); ui.sheetOpen = false; }

  const CHECK_SVG = '<svg class="ic opt-check"><use href="#i-check"/></svg>';

  function optionSheet({ title, sub = '', options, current, onPick }) {
    const html = `<div class="sheet-title">${title}</div>${sub ? `<div class="sheet-sub">${sub}</div>` : ''}` +
      options.map((o) => {
        const on = String(o.value) === String(current);
        return `<button type="button" class="sheet-opt${on ? ' on' : ''}" data-val="${o.value}"><span class="opt-text"><span class="opt-label">${o.label}</span>${o.sub ? `<span class="opt-sub">${o.sub}</span>` : ''}</span>${CHECK_SVG}</button>`;
      }).join('') +
      '<button type="button" class="sheet-done" data-close>完成</button>';
    openSheet(html, () => {
      $$('#sheetBody .sheet-opt').forEach((b) => b.addEventListener('click', () => onPick(b.dataset.val)));
      const done = $('#sheetBody .sheet-done'); if (done) done.addEventListener('click', closeSheet);
    });
  }

  function openPlanSheet() {
    const cur = state.settings.defaultPlan;
    optionSheet({
      title: '默认训练方案', sub: '「今日」的主按钮会使用这一档', current: cur,
      options: Object.values(PLANS).filter((p) => !p.quick).map((p) => ({ value: p.id, label: `${p.name}${p.tag ? ' · ' + p.tag : ''}`, sub: `${p.detail} · ${p.reps} 次` })),
      onPick: (v) => {
        if (!PLANS[v] || PLANS[v].quick) return;
        state.settings.defaultPlan = v; state.lastPlan = v; save();
        renderAll(); closeSheet();
        toast(`默认方案：${PLANS[v].name}`);
      }
    });
  }

  function openTrainRemindSheet() {
    const slots = [['10:00', '早', '起床后或早餐后'], ['15:00', '中', '午后提神时'], ['20:00', '晚', '晚饭后或睡前']];
    const cur = state.settings.trainingReminders.slice();
    openSheet(`<div class="sheet-title">训练提醒</div>
      <div class="sheet-sub">建议早 / 中 / 晚分开做，每次 2–3 分钟；每天最多 3 次</div>
      <button type="button" class="sheet-opt${cur.length === 0 ? ' on' : ''}" data-off="1"><span class="opt-text"><span class="opt-label">关闭全部提醒</span><span class="opt-sub">不提醒训练</span></span>${CHECK_SVG}</button>
      ${slots.map(([t, k, hint]) => `<button type="button" class="sheet-opt${cur.includes(t) ? ' on' : ''}" data-time="${t}"><span class="opt-text"><span class="opt-label">${k} · ${t}</span><span class="opt-sub">${hint}</span></span>${CHECK_SVG}</button>`).join('')}
      <button type="button" class="sheet-done" data-close>完成</button>`, () => {
      $$('#sheetBody [data-off]').forEach((b) => b.addEventListener('click', () => {
        state.settings.trainingReminders = []; save(); renderAll(); openTrainRemindSheet();
      }));
      $$('#sheetBody [data-time]').forEach((b) => b.addEventListener('click', () => {
        const v = b.dataset.time;
        const arr = state.settings.trainingReminders.slice();
        const i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        state.settings.trainingReminders = arr.sort();
        save(); renderAll(); openTrainRemindSheet();
      }));
      const done = $('#sheetBody .sheet-done');
      if (done) done.addEventListener('click', () => {
        closeSheet();
        const n = state.settings.trainingReminders.length;
        toast(n ? `训练提醒：每天 ${n} 次` : '训练提醒已关闭');
      });
    });
  }

  function openGoalSheet() {
    let temp = state.settings.waterGoal;
    openSheet(`<div class="sheet-title">每日饮水目标</div>
      <div class="sheet-sub">饮水量因人而异，默认值只是起点，可按体重、天气和活动量调整</div>
      <div class="sheet-stepper">
        <button type="button" class="step-btn" id="gsMinus" aria-label="减少"><svg class="ic"><use href="#i-minus"/></svg></button>
        <div class="step-val"><b id="gsVal">${fmt(temp)}</b><span>ml</span></div>
        <button type="button" class="step-btn" id="gsPlus" aria-label="增加"><svg class="ic"><use href="#i-plus"/></svg></button>
      </div>
      <div class="sheet-hint">1,200 – 3,000 ml · 每次 100 ml</div>
      <div class="sheet-actions"><button type="button" class="sheet-cancel" id="gsCancel">取消</button><button type="button" class="sheet-confirm" id="gsSave">保存</button></div>`, () => {
      const sync = () => {
        $('#gsVal').textContent = fmt(temp);
        $('#gsMinus').disabled = temp <= 1200;
        $('#gsPlus').disabled = temp >= 3000;
      };
      const change = (d) => { temp = clamp(temp + d * 100, 1200, 3000); sync(); };
      $('#gsMinus').addEventListener('click', () => change(-1));
      $('#gsPlus').addEventListener('click', () => change(1));
      $('#gsCancel').addEventListener('click', closeSheet);
      $('#gsSave').addEventListener('click', () => {
        state.settings.waterGoal = temp; save();
        renderAll(); closeSheet();
        toast(`饮水目标 ${fmt(temp)} ml`);
      });
      sync();
    });
  }

  function openWaterRemindSheet() {
    const s = state.settings;
    const cur = s.waterReminder ? String(s.waterInterval) : 'off';
    optionSheet({
      title: '喝水提醒', sub: '08:00–21:00 之间提醒 · 达标就停', current: cur,
      options: [
        { value: '1', label: '每 1 小时' }, { value: '1.5', label: '每 1.5 小时' },
        { value: '2', label: '每 2 小时' }, { value: '3', label: '每 3 小时' },
        { value: 'off', label: '关闭', sub: '不提醒喝水' }
      ],
      onPick: (v) => {
        if (v === 'off') s.waterReminder = false;
        else { s.waterReminder = true; s.waterInterval = Number(v); }
        save(); renderAll(); closeSheet();
        toast(v === 'off' ? '喝水提醒已关闭' : `每 ${v} 小时提醒喝水`);
      }
    });
  }

  function openCustomWaterSheet() {
    let val = 250;
    const presets = [150, 250, 350, 500];
    openSheet(`<div class="sheet-title">自定义饮水量</div>
      <div class="sheet-sub">按 50 ml 步进，或用滑块快速调整</div>
      <div class="sheet-stepper">
        <button type="button" class="step-btn" id="cwMinus" aria-label="减少 50 ml"><svg class="ic"><use href="#i-minus"/></svg></button>
        <div class="step-val"><b id="cwVal">250</b><span>ml</span></div>
        <button type="button" class="step-btn" id="cwPlus" aria-label="增加 50 ml"><svg class="ic"><use href="#i-plus"/></svg></button>
      </div>
      <div class="range-wrap"><input type="range" class="range" id="cwRange" min="50" max="1000" step="50" value="250" aria-label="自定义饮水量"></div>
      <div class="sheet-hint">范围 50 – 1,000 ml</div>
      <div class="sheet-presets" id="cwPresets">${presets.map((p) => `<button type="button" data-ml="${p}" class="${p === val ? 'on' : ''}">${p} ml</button>`).join('')}</div>
      <div class="sheet-actions"><button type="button" class="sheet-cancel" id="cwCancel">取消</button><button type="button" class="sheet-confirm" id="cwSave">记录 250 ml</button></div>`, () => {
      const sync = () => {
        $('#cwVal').textContent = fmt(val);
        $('#cwSave').textContent = `记录 ${fmt(val)} ml`;
        const range = $('#cwRange');
        range.value = String(val);
        range.style.setProperty('--fill', (((val - 50) / 950) * 100).toFixed(1) + '%');
        $$('#cwPresets button').forEach((b) => b.classList.toggle('on', Number(b.dataset.ml) === val));
      };
      const change = (d) => { val = clamp(val + d * 50, 50, 1000); sync(); };
      $('#cwMinus').addEventListener('click', () => change(-1));
      $('#cwPlus').addEventListener('click', () => change(1));
      $('#cwRange').addEventListener('input', (e) => { val = clamp(Number(e.target.value) || 50, 50, 1000); sync(); });
      $$('#cwPresets button').forEach((b) => b.addEventListener('click', () => { val = Number(b.dataset.ml); sync(); }));
      $('#cwCancel').addEventListener('click', closeSheet);
      $('#cwSave').addEventListener('click', () => { closeSheet(); addWater(val); });
      sync();
    });
  }

  /* ------------------------------------------------------------------ *
   *  Reminder preview (simulated notification sheet)
   * ------------------------------------------------------------------ */
  function showNotif(kind) {
    closeSheet(); closeAlert();
    const layer = $('#notif');
    layer.classList.toggle('warm', kind === 'train');
    const privacy = !!state.settings.privacy;
    const total = totalWater(), goal = state.settings.waterGoal;
    if (kind === 'water') {
      $('#notifTitle').textContent = '喝口水吧';
      $('#notifBody').textContent = privacy ? '有一条健康提醒' : (total >= goal ? '今天已达标，记得保持。' : `今天还差 ${fmt(goal - total)} ml，喝一杯正好。`);
      $('#notifActions').innerHTML = '<button type="button" class="notif-btn" data-act="log">喝了 200 ml</button><button type="button" class="notif-btn" data-act="snooze">30 分钟后</button><button type="button" class="notif-btn" data-act="mute">今天不再提醒</button>';
    } else {
      $('#notifTitle').textContent = '该提一提了';
      $('#notifBody').textContent = privacy ? '有一条健康提醒' : '2 分钟，给盆底放个假。';
      $('#notifActions').innerHTML = '<button type="button" class="notif-btn" data-act="start">开始训练</button><button type="button" class="notif-btn" data-act="skip">今天不练</button>';
    }
    layer.classList.add('show');
  }
  function closeNotif() { const n = $('#notif'); if (n) n.classList.remove('show'); }

  /* ------------------------------------------------------------------ *
   *  Render: Today / Records / Me / Water / Prep
   * ------------------------------------------------------------------ */
  function renderToday() {
    const now = new Date();
    $('#todayDate').textContent = `${now.getMonth() + 1}月${now.getDate()}日 周${WEEK[now.getDay()]}`;
    const sets = state.today.sets || 0;
    const quickSets = state.today.quickSets || 0;
    const streak = getStreak();
    const doneT = sets >= DAILY_SETS;
    const plan = PLANS[quickPlanId()] || PLANS.beginner;
    const prog = programInfo();

    $('#todayStreak').textContent = String(streak);
    $('#todayProgLabel').textContent = `第 ${prog.week} 周 / ${PROGRAM_WEEKS} 周`;
    $('#todayProgFill').style.width = (prog.progress * 100).toFixed(1) + '%';

    // training hero
    $('#todayPlanChip').textContent = `${plan.name}方案`;
    $('#todaySets').textContent = String(sets);
    const C = 2 * Math.PI * 29;
    const ring = $('#todayTrainRing');
    ring.style.strokeDasharray = C.toFixed(2);
    ring.style.strokeDashoffset = (C * (1 - Math.min(1, sets / DAILY_SETS))).toFixed(2);
    $('#todayRingBadge').classList.toggle('done', doneT);
    $$('#todayPockets i').forEach((p, i) => p.classList.toggle('on', i < sets));
    $('#todayTrainTitle').textContent = doneT ? '今日目标达成' : (sets === 0 ? '今天还没开始' : `已完成 ${sets} / ${DAILY_SETS} 组`);
    $('#todayTrainSub').textContent = doneT
      ? `已连续 ${streak} 天，明天继续保持`
      : (sets === 0 ? `${estLabel(plan)} · ${plan.detail}` : `${estLabel(plan)} · 再练一组刚刚好`);
    $('#startTrainLabel').textContent = sets === 0 ? '开始第一组' : (doneT ? '再来一组' : '再练一组');
    $('#startTrainSub').textContent = doneT ? '已完成' : estLabel(plan);
    $('#todayQuickRow').classList.toggle('hide', quickSets <= 0);
    $('#todayQuickCount').textContent = String(quickSets);

    // water hero
    const total = totalWater(), goal = state.settings.waterGoal;
    const doneW = total >= goal;
    $('#todayWaterTotal').textContent = fmt(total);
    $('#todayWaterGoalInline').textContent = ` / ${fmt(goal)} ml`;
    $('#todayWaterChip').textContent = doneW ? (total > goal ? `已达标 · 超出 ${fmt(total - goal)} ml` : '今日已达标') : `还差 ${fmt(goal - total)} ml`;
    $('#todayWaterChip').classList.toggle('mint', doneW);
    $('#todayWaterChip').classList.toggle('cool', !doneW);
    $('#todayWaterBar').style.width = (clamp(total / goal, 0, 1) * 100).toFixed(1) + '%';
    $('#todayWaterCard').classList.toggle('done', doneW);
    $('#todayDropBadge').classList.toggle('done', doneW);

    // tip of the day
    const idx = Math.abs(now.getFullYear() + now.getMonth() * 31 + now.getDate()) % TIPS.length;
    $('#todayTip').textContent = TIPS[idx];
  }

  function renderRecords() {
    const sets = state.today.sets || 0;
    const quickSets = state.today.quickSets || 0;
    const streak = getStreak();
    const prog = programInfo();
    const doneDays = prog.elapsed >= PROGRAM_DAYS;
    $('#programBadge').textContent = `第 ${prog.week} 周 / ${PROGRAM_WEEKS} 周`;
    $('#programFill').style.width = (prog.progress * 100).toFixed(1) + '%';
    $('#programNote').textContent = doneDays
      ? '12 周计划已完成 · 继续保持，把它变成长期习惯。'
      : `第 ${prog.elapsed} 天 · 通常 6–8 周开始有感觉，至少坚持 3 个月再评估。`;
    $('#streakNum').innerHTML = `${streak}<span>天</span>`;
    $('#streakSub').textContent = (sets > 0 || quickSets > 0) ? '今天已打卡，保持住' : '今天动一动就 +1';
    $('#recTodaySets').innerHTML = `${sets}<span>/ ${DAILY_SETS} 组</span>`;
    $('#recTodayQuick').textContent = `加练 ${quickSets} 组`;

    $$('#chartSeg button').forEach((b) => b.classList.toggle('on', b.dataset.chart === ui.chart));
    const days = last7();
    const isTrain = ui.chart === 'train';
    const vals = days.map((d) => (isTrain ? d.sets : d.ml));
    const max = isTrain ? Math.max(DAILY_SETS, ...vals) : Math.max(state.settings.waterGoal, ...vals);
    const bars = days.map((d, i) => {
      const v = vals[i];
      const h = Math.max(4, Math.round((v / max) * 104));
      const label = isTrain ? (v > 0 ? v : '') : (v > 0 ? (v / 1000).toFixed(1) : '');
      return `<div class="bar-col${d.isToday ? ' today' : ''}"><span class="bar-val">${label}</span><div class="bar" style="height:${h}px"></div></div>`;
    }).join('');
    const labels = days.map((d) => `<span class="bar-day${d.isToday ? ' today' : ''}">${d.isToday ? '今' : d.week}</span>`).join('');
    const chart = $('#chart');
    chart.dataset.kind = ui.chart;
    chart.innerHTML = `<div class="chart-bars">${bars}</div><div class="chart-days">${labels}</div>`;
    $('#chartUnit').textContent = isTrain ? '单位：组' : '单位：L';
    if (isTrain) {
      const total = vals.reduce((a, b) => a + b, 0);
      const hit = vals.filter((v) => v >= DAILY_SETS).length;
      $('#chartSummary').textContent = `近 7 天 · 共 ${total} 组 · 达标 ${hit} 天`;
    } else {
      const total = vals.reduce((a, b) => a + b, 0);
      const hit = vals.filter((v) => v >= state.settings.waterGoal).length;
      $('#chartSummary').textContent = `近 7 天 · 日均 ${fmt(Math.round(total / 7))} ml · 达标 ${hit} 天`;
    }
  }

  function renderMe() {
    const s = state.settings;
    const p = PLANS[s.defaultPlan] || PLANS.beginner;
    const prog = programInfo();
    $('#meWeekChip').textContent = `第 ${prog.week} 周`;
    $('#mePlanVal').textContent = p.name;
    $('#meGoalVal').textContent = `${fmt(s.waterGoal)} ml`;
    const nTrain = s.trainingReminders.length;
    $('#meTrainRemindVal').textContent = nTrain ? `每天 ${nTrain} 次` : '已关闭';
    $('#meWaterRemindVal').textContent = s.waterReminder ? `每 ${s.waterInterval} 小时` : '已关闭';
    $$('#view-me [data-toggle]').forEach((b) => b.classList.toggle('on', !!s[b.dataset.toggle]));
    const vh = $('#vibrationHint');
    if (vh) vh.textContent = currentVibrationHint();
    updateInstallRow();
    updateStorageUi();
  }

  function renderWater() {
    const total = totalWater(), goal = state.settings.waterGoal;
    const C = 2 * Math.PI * 48;
    const p = Math.min(1, total / goal);
    const ring = $('#waterRing');
    ring.style.strokeDasharray = C.toFixed(2);
    ring.style.strokeDashoffset = (C * (1 - p)).toFixed(2);
    const doneW = total >= goal;
    ring.setAttribute('stroke', doneW ? 'url(#gradMint)' : 'url(#gradWater)');
    $('#waterRingWrap').classList.toggle('done', doneW);
    $('#waterHero').classList.toggle('done', doneW);
    const totalTxt = fmt(total);
    $('#waterBig').textContent = totalTxt;
    $('#waterBig').classList.toggle('compact', totalTxt.length >= 6);
    $('#waterGoalSmall').textContent = fmt(goal);
    $('#waterStatus').textContent = doneW ? '今日已达标' : `还差 ${fmt(goal - total)} ml`;
    const n = state.today.waterLog.length;
    $('#waterNote').innerHTML = doneW && total > goal
      ? `<span>超出 ${fmt(total - goal)} ml</span><span>共 ${n} 笔</span>`
      : `<span>目标 ${fmt(goal)} ml</span><span>已记 ${n} 笔</span>`;
    $('#waterUndo').disabled = n === 0;
    $('#waterLogCount').textContent = `共 ${n} 笔`;
    const list = $('#waterLogList');
    if (!n) {
      list.innerHTML = '<div class="log-empty">今天还没有记录，喝一口从 +200 ml 开始</div>';
    } else {
      list.innerHTML = state.today.waterLog.slice().reverse().map((l) => `<div class="log-row"><span class="lt"><i class="dot"></i>${l.t}</span><b>+${fmt(l.ml)} ml</b></div>`).join('');
    }
  }

  function renderPrep() {
    const wrap = $('#planList');
    wrap.innerHTML = '';
    Object.values(PLANS).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plan-opt' + (p.id === prepSelected ? ' on' : '');
      b.dataset.plan = p.id;
      b.innerHTML = `<span class="plan-radio"></span><span class="plan-info"><span class="plan-name">${p.name}${p.tag ? ` <em>${p.tag}</em>` : ''}</span><span class="plan-desc">${p.desc}</span></span><span class="plan-meta">${p.reps} 次</span>`;
      wrap.appendChild(b);
    });
    const p = PLANS[prepSelected] || PLANS.beginner;
    $('#prepSumName').textContent = p.name;
    const tagEl = $('#prepSumTag');
    tagEl.textContent = p.tag || '';
    tagEl.style.display = p.tag ? '' : 'none';
    $('#prepSumDetail').textContent = p.detail;
    $('#planTip').textContent = p.tip;
    $('#prepEst').textContent = estLabel(p);
  }

  function renderAll() {
    renderToday();
    renderRecords();
    renderMe();
    renderWater();
    if (isShown('#prep')) renderPrep();
  }

  /* ------------------------------------------------------------------ *
   *  Water actions
   * ------------------------------------------------------------------ */
  function addWater(ml) {
    ml = Math.round(Number(ml) || 0);
    if (ml <= 0) return;
    const before = totalWater();
    const goal = state.settings.waterGoal;
    state.today.waterLog.push({ t: nowHM(), ml });
    save();
    Haptic.play('success', `记录饮水 +${ml} ml`);
    renderAll();
    const after = totalWater();
    if (before < goal && after >= goal) toast('今日饮水达标');
    else if (after > goal) toast(`已记录 ${ml} ml · 已达标`);
    else toast(`已记录 ${ml} ml`);
  }
  function undoWater() {
    if (!state.today.waterLog.length) return;
    const removed = state.today.waterLog.pop();
    save();
    Haptic.play('click', '撤销一笔饮水');
    renderAll();
    toast(`已撤销 +${removed.ml} ml`);
  }

  /* ------------------------------------------------------------------ *
   *  Tabs & navigation
   * ------------------------------------------------------------------ */
  function setTab(tab) {
    if (!['today', 'records', 'me'].includes(tab)) tab = 'today';
    ui.tab = tab;
    $$('.view').forEach((v) => v.classList.toggle('active', v.dataset.view === tab));
    $$('#tabbar .tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const view = $('#view-' + tab);
    if (view) view.scrollTop = 0;
  }

  function hideOnboarding() { $('#onboarding').classList.remove('show'); }
  function hideTechnique() { $('#technique').classList.remove('show'); }
  function closePrep(update = true) { $('#prep').classList.remove('show'); if (update) updateTabbarVisibility(); }
  function closeWater() { $('#water').classList.remove('show'); }
  function hideSummary() { $('#summary').classList.remove('show'); }
  function updateTabbarVisibility() { /* tabbar is always in flow; layers cover it */ }

  function openPrep(planId) {
    hideTechnique(); hideOnboarding(); closeWater(); hideSummary(); stopSession();
    closeSheet(); closeAlert(); closeNotif();
    setTab('today');
    prepSelected = PLANS[planId] ? planId : quickPlanId();
    if (!PLANS[prepSelected]) prepSelected = 'beginner';
    renderPrep();
    $('#prep').classList.add('show');
  }

  function beginTodayTraining() {
    if (Session.active) return;
    openPrep(quickPlanId());
    if (!state.learned) showTechnique('start');
  }

  function openWater() {
    hideTechnique(); hideOnboarding(); closePrep(false); hideSummary(); stopSession();
    closeSheet(); closeAlert(); closeNotif();
    setTab('today');
    renderWater();
    $('#water').classList.add('show');
  }

  function showSummary(info) {
    lastSummary = info;
    $('#summaryPrefix').textContent = info.quick ? '加练' : '完成';
    $('#summaryReps').textContent = String(info.reps);
    $('#summarySub').textContent = info.quick
      ? `${fmtDuration(info.durationMs)} · ${info.planName}`
      : `${fmtDuration(info.durationMs)} · ${info.planName}方案`;
    $('#summarySets').textContent = info.quick ? `慢收缩 ${info.sets} / ${info.goal} 组` : `${info.sets} / ${info.goal} 组`;
    let pockets = '';
    for (let i = 0; i < info.goal; i++) pockets += `<i class="${i < info.sets ? 'on' : ''}"></i>`;
    $('#summaryPockets').innerHTML = pockets;
    $('#summaryStreak').textContent = info.quick
      ? '加练不计入每日 3 组目标'
      : (info.sets >= info.goal ? `今日目标达成 · 已连续 ${info.streak} 天` : `已连续 ${info.streak} 天 · 保持得不错`);
    $('#summary').classList.add('show');
  }

  /* ------------------------------------------------------------------ *
   *  Onboarding
   * ------------------------------------------------------------------ */
  function ensureOb() {
    if (!ob) {
      const s = state.settings;
      ob = {
        step: 0,
        plan: (PLANS[s.defaultPlan] && !PLANS[s.defaultPlan].quick) ? s.defaultPlan : 'beginner',
        goal: s.waterGoal || 1800,
        trainOn: Array.isArray(s.trainingReminders) && s.trainingReminders.length > 0,
        trainTimes: (Array.isArray(s.trainingReminders) && s.trainingReminders.length) ? s.trainingReminders.slice() : DEFAULT_TRAIN_TIMES.slice(),
        waterOn: s.waterReminder !== false
      };
    }
    return ob;
  }

  function renderOnboarding() {
    ensureOb();
    $$('#onboarding .ob-step').forEach((s) => s.classList.toggle('active', Number(s.dataset.step) === ob.step));
    const list = $('#obPlanList');
    list.innerHTML = '';
    Object.values(PLANS).filter((p) => !p.quick).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plan-card' + (p.id === ob.plan ? ' on' : '');
      b.dataset.plan = p.id;
      b.innerHTML = `<span class="plan-radio"></span><span class="plan-info"><span class="plan-name">${p.name}${p.tag ? ` <em>${p.tag}</em>` : ''}</span><span class="plan-desc">${p.obTip}</span></span><span class="plan-meta">${p.reps} 次/组</span>`;
      list.appendChild(b);
    });
    $('#obGoalVal').textContent = fmt(ob.goal);
    $('#obGoalMinus').disabled = ob.goal <= 1200;
    $('#obGoalPlus').disabled = ob.goal >= 3000;
    $$('#obGoalPresets .preset-chip').forEach((b) => b.classList.toggle('on', Number(b.dataset.goal) === ob.goal));
    $('#obTrainSwitch').classList.toggle('on', ob.trainOn);
    $('#obWaterSwitch').classList.toggle('on', ob.waterOn);
    $$('#obTrainTimes button').forEach((c) => c.classList.toggle('on', ob.trainTimes.indexOf(c.dataset.time) >= 0));
    $('#obTrainTimes').classList.toggle('hide', !ob.trainOn);
    $('#obTrainSub').textContent = ob.trainOn ? `每天 ${ob.trainTimes.length} 次 · 每次 2–3 分钟` : '已关闭';
    $('#obWaterCard').classList.toggle('off', !ob.waterOn);
    const any = (ob.trainOn && ob.trainTimes.length > 0) || ob.waterOn;
    const primary = $('#obPrimary');
    primary.textContent = any ? '开启提醒' : '暂不提醒，直接进入';
    primary.classList.toggle('btn-warm', any);
    primary.classList.toggle('btn-ghost', !any);
    $$('#obPips i').forEach((pip, i) => pip.classList.toggle('on', i <= ob.step));
    const activeStep = $('#onboarding .ob-step.active');
    if (activeStep) activeStep.scrollTop = 0;
  }

  function showOnboarding(step) {
    ensureOb();
    ob.step = step || 0;
    hideTechnique(); stopSession(); closePrep(false); closeWater(); hideSummary(); closeSheet(); closeAlert(); closeNotif();
    setTab('today');
    $('#onboarding').classList.add('show');
    renderOnboarding();
  }

  function finishOnboarding(allowed) {
    ensureOb();
    const asked = (ob.trainOn && ob.trainTimes.length > 0) || ob.waterOn;
    const wasOnboarded = !!state.onboarded;
    state.onboarded = true;
    const mainPlan = (PLANS[ob.plan] && !PLANS[ob.plan].quick) ? ob.plan : 'beginner';
    state.settings.defaultPlan = mainPlan;
    state.lastPlan = mainPlan;
    state.settings.waterGoal = ob.goal;
    state.settings.trainingReminders = (allowed && ob.trainOn) ? ob.trainTimes.slice().sort() : [];
    state.settings.waterReminder = !!(allowed && ob.waterOn);
    if (!state.programStart || !wasOnboarded) state.programStart = todayKey();
    save();
    requestPersistentStorage();
    hideOnboarding();
    ob = null;
    setTab('today');
    renderAll();
    Haptic.play('success', allowed ? '设置完成 · 提醒已开启' : '设置完成');
    if (!storageOk && idbChecked && !idbOk) toast('注意：当前窗口无法保存数据');
    else if (!asked) toast('已进入，可随时在「我的」里开启提醒');
    else if (allowed) toast('提醒已开启');
    else toast('未开启通知，之后可在「我的」里重开');
  }

  /* ------------------------------------------------------------------ *
   *  Technique tutorial
   * ------------------------------------------------------------------ */
  function showTechnique(next) {
    if (Session.active) return;
    techNext = next || 'prep';
    techStep = 0;
    $('#techDone').textContent = techNext === 'start' ? '看完了，开始训练' : '看完了';
    $$('#technique .tech-step').forEach((s) => s.classList.toggle('active', Number(s.dataset.tstep) === techStep));
    $('#technique').classList.add('show');
  }
  function renderTechnique() {
    $$('#technique .tech-step').forEach((s) => s.classList.toggle('active', Number(s.dataset.tstep) === techStep));
  }
  function finishTechnique() {
    state.learned = true;
    save();
    const next = techNext;
    hideTechnique();
    if (next === 'start') {
      const planId = (typeof prepSelected === 'string' && PLANS[prepSelected]) ? prepSelected : quickPlanId();
      startSession(planId);
    }
  }

  /* ------------------------------------------------------------------ *
   *  Reset
   * ------------------------------------------------------------------ */
  function resetAll() {
    try { localStorage.removeItem(LS_KEY); localStorage.removeItem(LS_BACKUP_KEY); } catch (e) { /* ignore */ }
    idbDel('state');
    state = seedState();
    ob = null; prepSelected = null; lastSummary = null; ui.chart = 'train'; ui.tab = 'today';
    closeNotif(); closeSheet(); closeAlert(); hideSummary(); stopSession(); closePrep(false); closeWater(); hideTechnique(); hideOnboarding();
    renderAll();
    setTab('today');
    showOnboarding(0);
    toast('演示数据已重置');
  }

  /* ------------------------------------------------------------------ *
   *  PWA install / offline helpers
   * ------------------------------------------------------------------ */
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function updateInstallRow() {
    const el = $('#installVal'); if (!el) return;
    el.textContent = isStandalone() ? '已安装' : (deferredInstall ? '安装' : '查看方法');
  }
  async function handleInstallClick() {
    if (isStandalone()) { toast('你已经在「提一提」主屏幕应用里了'); return; }
    if (deferredInstall && (!navigator.userActivation || navigator.userActivation.isActive)) {
      try {
        deferredInstall.prompt();
        await deferredInstall.userChoice;
      } catch (e) { /* ignore */ }
      deferredInstall = null;
      updateInstallRow();
      return;
    }
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      openAlert({
        title: '添加到主屏幕',
        body: '1. 确认是用 iPhone 的 Safari 打开本页\n2. 点底部「分享」按钮\n3. 选择「添加到主屏幕」，再点「添加」\n\n如果在微信等 App 里打开，请先点右上角「在 Safari 中打开」。',
        buttons: [{ label: '知道了', primary: true }]
      });
    } else {
      openAlert({
        title: '安装到主屏幕',
        body: '在 Chrome / Edge 中：点地址栏右侧的安装图标，或浏览器菜单 →「安装提一提」/「添加到主屏幕」。\n\n手机安装需要 HTTPS 部署（GitHub Pages / Cloudflare Pages / Netlify 等）。',
        buttons: [{ label: '知道了', primary: true }]
      });
    }
  }

  /* ------------------------------------------------------------------ *
   *  Events
   * ------------------------------------------------------------------ */
  function bindEvents() {
    /* tabs */
    $('#tabbar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      setTab(b.dataset.tab);
    });
    $('#todayProgBtn').addEventListener('click', () => setTab('records'));

    /* today */
    $('#btnStartTraining').addEventListener('click', (e) => { e.stopPropagation(); beginTodayTraining(); });
    $('#btnQuickWater').addEventListener('click', (e) => { e.stopPropagation(); addWater(200); });
    $('#btnOpenWater').addEventListener('click', (e) => { e.stopPropagation(); openWater(); });
    $('#btnOpenWater2').addEventListener('click', (e) => { e.stopPropagation(); openWater(); });
    $('#todayWaterCard').addEventListener('click', () => openWater());

    /* records */
    $('#chartSeg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-chart]');
      if (!b) return;
      ui.chart = b.dataset.chart === 'water' ? 'water' : 'train';
      renderRecords();
    });

    /* me */
    $('#view-me').addEventListener('click', (e) => {
      const t = e.target.closest('[data-toggle]');
      if (t) {
        const k = t.dataset.toggle;
        state.settings[k] = !state.settings[k];
        if (k === 'sound' && state.settings.sound) { Haptic.ensure(); }
        save(); renderMe();
        if (k === 'sound') { toast(state.settings.sound ? '声音反馈已开启' : '声音反馈已关闭'); if (state.settings.sound) Haptic.play('click', '声音已开启'); }
        else if (k === 'vibration') {
          toast(state.settings.vibration ? '震动反馈已开启' : '震动反馈已关闭');
          if (state.settings.vibration) Haptic.buzz('notification');
        }
        else toast(state.settings.privacy ? '隐私提醒已开启' : '隐私提醒已关闭');
        return;
      }
      if (e.target.closest('#btnReset')) {
        openAlert({
          title: '重置全部数据？',
          body: '今日进度、饮水记录、设置和学习标记都会清空，并回到首次引导。此操作无法撤销。',
          buttons: [
            { label: '取消', primary: true },
            { label: '重置', danger: true, action: () => resetAll() }
          ]
        });
        return;
      }
      if (e.target.closest('#previewWater')) { showNotif('water'); return; }
      if (e.target.closest('#previewTrain')) { showNotif('train'); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a === 'plan') openPlanSheet();
        else if (a === 'goal') openGoalSheet();
        else if (a === 'trainRemind') openTrainRemindSheet();
        else if (a === 'waterRemind') openWaterRemindSheet();
        else if (a === 'technique') showTechnique('close');
        else if (a === 'welcome') { ob = null; showOnboarding(0); }
      }
    });
    $('#meInstallRow').addEventListener('click', handleInstallClick);

    /* onboarding */
    $('#obStart').addEventListener('click', () => { ensureOb(); ob.step = 1; renderOnboarding(); });
    $('#obBack1').addEventListener('click', () => { ensureOb(); ob.step = 0; renderOnboarding(); });
    $('#obNext').addEventListener('click', () => { ensureOb(); ob.step = 2; renderOnboarding(); });
    $('#obBack2').addEventListener('click', () => { ensureOb(); ob.step = 1; renderOnboarding(); });
    $('#obPlanList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-plan]');
      if (!b) return;
      ensureOb();
      if (PLANS[b.dataset.plan] && !PLANS[b.dataset.plan].quick) { ob.plan = b.dataset.plan; renderOnboarding(); }
    });
    const obGoalStep = (d) => { ensureOb(); ob.goal = clamp(ob.goal + d * 100, 1200, 3000); renderOnboarding(); };
    $('#obGoalMinus').addEventListener('click', () => obGoalStep(-1));
    $('#obGoalPlus').addEventListener('click', () => obGoalStep(1));
    $('#obGoalPresets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-goal]');
      if (!b) return;
      ensureOb(); ob.goal = clamp(Number(b.dataset.goal), 1200, 3000); renderOnboarding();
    });
    $('#obTrainSwitch').addEventListener('click', () => {
      ensureOb();
      ob.trainOn = !ob.trainOn;
      if (ob.trainOn && !ob.trainTimes.length) ob.trainTimes = DEFAULT_TRAIN_TIMES.slice();
      renderOnboarding();
    });
    $('#obWaterSwitch').addEventListener('click', () => { ensureOb(); ob.waterOn = !ob.waterOn; renderOnboarding(); });
    $('#obTrainTimes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-time]');
      if (!b) return;
      ensureOb();
      const t = b.dataset.time;
      const i = ob.trainTimes.indexOf(t);
      if (i >= 0) {
        if (ob.trainTimes.length <= 1) { toast('至少保留一个训练提醒时段'); return; }
        ob.trainTimes.splice(i, 1);
      } else {
        ob.trainTimes.push(t);
      }
      ob.trainTimes.sort();
      renderOnboarding();
    });
    $('#obPrimary').addEventListener('click', () => {
      ensureOb();
      if (!(ob.trainOn && ob.trainTimes.length) && !ob.waterOn) { finishOnboarding(false); return; }
      openAlert({
        title: '允许「提一提」发送提醒？',
        body: '用于训练提醒和喝水提醒，可随时在「我的」里更改。',
        buttons: [
          { label: '不允许', action: () => finishOnboarding(false) },
          { label: '允许', primary: true, action: () => finishOnboarding(true) }
        ]
      });
    });

    /* technique */
    $('#techNext').addEventListener('click', () => { techStep = 1; renderTechnique(); });
    $('#techBack').addEventListener('click', () => { techStep = 0; renderTechnique(); });
    $('#techSkip0').addEventListener('click', () => finishTechnique());
    $('#techDone').addEventListener('click', () => finishTechnique());

    /* prep */
    $('#prepBack').addEventListener('click', () => closePrep());
    $('#planList').addEventListener('click', (e) => {
      const b = e.target.closest('.plan-opt');
      if (!b) return;
      if (PLANS[b.dataset.plan]) { prepSelected = b.dataset.plan; renderPrep(); }
    });
    $('#btnBegin').addEventListener('click', () => {
      if (!state.learned) showTechnique('start');
      else startSession(prepSelected || quickPlanId());
    });

    /* water page */
    $('#waterBack').addEventListener('click', () => closeWater());
    $('#waterUndo').addEventListener('click', () => undoWater());
    $('#waterBtns').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ml]');
      if (!b) return;
      addWater(Number(b.dataset.ml));
    });
    $('#btnCustomWater').addEventListener('click', () => openCustomWaterSheet());

    /* summary */
    $('#btnAgain').addEventListener('click', () => {
      const id = lastSummary ? lastSummary.planId : quickPlanId();
      hideSummary();
      startSession(id);
    });
    $('#btnSummaryDone').addEventListener('click', () => { hideSummary(); closePrep(false); setTab('today'); });

    /* session */
    $('#sessionStage').addEventListener('click', () => togglePause());
    $('#btnSessionClose').addEventListener('click', () => {
      if (!Session.active) return;
      const wasPaused = Session.paused;
      Session.paused = true;
      Session.lastTs = performance.now();
      $('#sessionStage').classList.add('paused');
      openAlert({
        title: '结束本次训练？',
        body: '本次进度不会计入今天，已完成并计入的组数不受影响。',
        buttons: [
          { label: '继续训练', primary: true, action: () => {
              if (!wasPaused) { Session.paused = false; Session.lastTs = performance.now(); $('#sessionStage').classList.remove('paused'); }
            } },
          { label: '结束本次', danger: true, action: () => { stopSession(); closePrep(false); setTab('today'); toast('本次未计入'); } }
        ]
      });
    });

    /* overlays */
    $('#sheetBackdrop').addEventListener('click', closeSheet);
    $('#notifBackdrop').addEventListener('click', closeNotif);
    $('#notifDismiss').addEventListener('click', closeNotif);
    $('#notifActions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'log') { closeNotif(); addWater(200); }
      else if (act === 'snooze') { closeNotif(); toast('已设为 30 分钟后提醒'); }
      else if (act === 'mute') { closeNotif(); toast('今天不再提醒你喝水'); }
      else if (act === 'start') {
        closeNotif(); openPrep(quickPlanId());
        if (!state.learned) showTechnique('prep');
      }
      else if (act === 'skip') { closeNotif(); toast('今天不练，明天见'); }
    });

    /* keyboard (desktop convenience) */
    document.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (e.code === 'Space' && Session.active && !ui.alertOpen && !isShown('#notif') && !isShown('#sheet')) {
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        togglePause();
      } else if (e.key === 'Escape') {
        if (ui.alertOpen) return;
        if (ui.sheetOpen) closeSheet();
        else if (isShown('#notif')) closeNotif();
      }
    });

    /* PWA lifecycle */
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; updateInstallRow(); });
    window.addEventListener('appinstalled', () => { deferredInstall = null; updateInstallRow(); toast('已安装到主屏幕'); });
    window.addEventListener('offline', () => toast('已离线，仍可继续使用'));
    window.addEventListener('online', () => toast('已恢复联网'));
    if (window.matchMedia) {
      const mq = window.matchMedia('(display-mode: standalone)');
      if (mq.addEventListener) mq.addEventListener('change', updateInstallRow);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        save();
      } else if (document.visibilityState === 'visible' && Session.active && !wakeLock) {
        requestWakeLock();
      }
    });
    window.addEventListener('pagehide', () => { save(); });
  }

  /* ------------------------------------------------------------------ *
   *  Boot
   * ------------------------------------------------------------------ */
  function init() {
    load();
    ui.chart = 'train';
    renderAll();
    bindEvents();
    setTab('today');
    updateInstallRow();
    checkIdb();
    if (!state.onboarded) {
      showOnboarding(0);
      tryRestoreFromIdb();
    } else {
      requestPersistentStorage();
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* offline features unavailable (e.g. file://) */ });
      });
    }

    // debug / QA handle (harmless; used by automated smoke tests)
    window.__titi = {
      state: () => state, ui, Session, PLANS,
      startSession, fastForwardSession, stopSession, addWater, undoWater,
      setTab, openPrep, closePrep, openWater, closeWater,
      showTechnique, finishTechnique, showOnboarding, showNotif, closeNotif,
      openSheet, closeSheet, openAlert, closeAlert, programInfo, renderAll,
      isStandalone, tryRestoreFromIdb,
      storageInfo: () => ({ storageOk, storageError, idbOk, idbChecked })
    };
  }

  init();
})();
