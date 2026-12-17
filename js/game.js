(() => {
'use strict';
const B = BAL;
const { LV, sellPrice, enhanceCost, backupCost, typeReward, jumpCost, SLOTS_TIERS, AIS } = B;
const MAX = LV.length - 1;
const SAVE_KEY = 'lang-upgrade-save-v4';   // 회사 시스템 2차 개편 (v3 이전 기록은 옮기지 않고 초기화)
const OLD_KEYS = ['lang-upgrade-save-v2', 'lang-upgrade-save-v3'];
const LEGACY = B.LEGACY_GRAD;

const $ = (s) => document.querySelector(s);
const EVOS = B.EVOS, CM = B.CLAUDE_MODELS;
const ALL_AIS = AIS.concat(EVOS);
const aiById = Object.fromEntries(ALL_AIS.map(a => [a.id, a]));

// ---------- 상태 ----------
let S = newState();
function newState() {
  return { money: B.START_MONEY, lvl: 0, slots: [], tier: 0, ais: {}, nextId: 1, passed: {},
           best: { lvl: 0, total: 0 }, stats: { tries: 0, booms: 0, lucky: 0 }, sound: true, keySound: true,
           sawKo: false, sawTop: false, pity: 0, cop: [false, false], tut: 0, items: { glasses: 0, camera: 0, skip: {} }, t: Date.now(),
           lvl2: 0, fw: 0, tokens: 0, earned: 0, runBest: 0, ver: 3,
           coT: 0, desk: false, hack: null,   // coT = 이 회사에서 게임을 켜 둔 시간(초), desk = 매각하고 바탕화면에 있음
           // 핵심기술: tix = 가진 개발권, bench = 연구소에 올려 둔 개발권, core = 얻은 핵심기술
           dev: { tix: 0, tg: [], bench: false, core: 0 },
           achOn: {}, vaultOn: 0,   // vaultOn = 이번 회사에 적용 중인 저장함 개수 (회사 시작 때 복사)   // 이번 회사에 적용 중인 업적 (회사 시작 때 S.meta.ach를 복사. 도중에 달성한 건 다음 회사부터)
           dc: { power: 0, gpus: [], full: false, bought: 0, ext: 0, perf: 0, mined: 0, short: false },   // 데이터센터: 연산력, 꽂은 GPU, 풀가동, GPU 산 횟수, 기술 추출 횟수, 연구 성과 단계, 이번 회사 채굴량
           // co = 이번 회사 기록 (업적 판정용)
           co: { booms: 0, bk: 0, stores: 0, buyPc: false, hired: {}, aiEarn: {}, streak: 0, low: 0, labRow: 0, hsBoomAt: -1, freeBk: 0 },
           // meta = 회사를 바꿔도 남는 것. (credits~techSpent는 예전 졸업용, LEGACY가 꺼져 있으면 안 씀)
           meta: { tips: {}, stat: { researchOk: 0 }, coN: 1, seeds: 0, sales: 0, cos: [], ach: {}, seedUp: {}, deskPos: {}, wall: 'simsimi', hacks: 0, hackDone: {}, credits: 0, grads: 0, up: {}, tech: {}, libs: {}, libEq: [], techSpent: 0,
                   vault: 0, stars: 0, libLv: {}, libOn: [], nextTips: [], auto: autoDef() } };   // vault = 핵심기술 저장함 누적(매각해도 유지), stars = 해커 업적 스타, libLv = 해커톤 라이브러리 레벨
}
function save() { S.t = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
let hadSave = false;
function load() {
  try {
    // 예전(v2·v3) 기록은 옮기지 않음: 지우고 그 기록용 저장 코드도 지움
    if (OLD_KEYS.some(k => localStorage.getItem(k))) { OLD_KEYS.forEach(k => localStorage.removeItem(k)); localStorage.removeItem('lang-upgrade-code'); }
    const raw = localStorage.getItem(SAVE_KEY); hadSave = !!raw;
    if (raw) {
      const d = JSON.parse(raw); S = Object.assign(newState(), d);
    }
  } catch (e) {}
  S.meta = Object.assign({ credits: 0, grads: 0, up: {}, tech: {}, tips: {}, libs: {}, libEq: [] }, S.meta);
  if (S.meta.techSpent == null) S.meta.techSpent = B.TECH.filter(t => S.meta.tech[t.id]).reduce((a, t) => a + t.cost, 0);
  if (S.tier >= SLOTS_TIERS.length) S.tier = SLOTS_TIERS.length - 1;
  S.dev = Object.assign({ tix: 0, bench: false, core: 0 }, S.dev);
  if (S.dev.bench) { S.dev.tix++; S.dev.bench = false; }   // 예전 '올려 둔 개발권' → 개발권 1장 (이제 개발권 1장 = 연구 탭 1개)
  S.dev.tg = (S.dev.tg || []).slice(0, S.dev.tix); while (S.dev.tg.length < S.dev.tix) S.dev.tg.push(B.LAB.lvl);   // 개발권마다 만든 언어 (예전 것은 하스켈)
  S.meta.stat = Object.assign({ researchOk: 0 }, S.meta.stat);
  S.meta = Object.assign({ coN: 1, seeds: 0, sales: 0, cos: [], ach: {}, seedUp: {}, deskPos: {}, wall: 'simsimi', hacks: 0, hackDone: {}, vault: 0, stars: 0, libLv: {}, nextTips: [] }, S.meta);
  if (!S.achOn) S.achOn = {};
  S.dc = Object.assign({ power: 0, gpus: [], full: false, bought: 0, ext: 0, perf: 0, mined: 0, short: false }, S.dc);
  S.co = Object.assign({ booms: 0, bk: 0, stores: 0, buyPc: false, hired: {}, aiEarn: {}, streak: 0, low: 0, labRow: 0, hsBoomAt: -1, freeBk: 0 }, S.co);
  S.meta.flag = S.meta.flag || {}; S.meta.keep = S.meta.keep || {};
  // v4.3: 해커톤 보상 → 라이브러리 Lv1, 시드 상점 '시작 언어'는 빠지고 쓴 시드를 돌려줌
  S.meta.libOn = (S.meta.libOn || []).filter(id => B.HLIBS.some(l => l.id === id));
  for (const id of Object.keys(S.meta.hackDone || {})) { const h = B.HACKS.find(x => x.id === id); if (h && !S.meta.libLv[h.lib]) S.meta.libLv[h.lib] = 1; }
  if (S.meta.seedUp && S.meta.seedUp.start) { S.meta.seeds += B.SEED_START_OLD.slice(0, S.meta.seedUp.start).reduce((a, b) => a + b, 0); delete S.meta.seedUp.start; }
  const ad = autoDef(); S.meta.auto = S.meta.auto || {};
  for (const k in ad) S.meta.auto[k] = Object.assign(ad[k], S.meta.auto[k]);
  S.ver = 4;
  // 업적 예전 번호 → 새 id
  for (const o of [S.meta.ach, S.achOn]) for (const k of Object.keys(o)) if (/^\d+$/.test(k)) { const n = B.ACH_OLD[k]; if (n) o[n] = o[k]; delete o[k]; }
  S.meta.nextTips = (S.meta.nextTips || []).map(k => B.ACH_OLD[k] || k).filter(k => typeof k === 'string');
  S.items = Object.assign({ glasses: 0, camera: 0, skip: {} }, S.items);
  if (!Array.isArray(S.cop)) S.cop = [false, false];
  // 강화 매크로 설정: 강화창마다 따로 (macs[0] = build.sh, macs[1] = build2.sh)
  const md = { done: 'stop', up: 0, boom: 'go', money: 'stop', bk: 'chk', skip: 'off', target: 0 };
  if (!Array.isArray(S.meta.macs)) { const o = S.meta.mac || {}; S.meta.macs = [Object.assign({}, md, o), Object.assign({}, md, o)]; S.meta.macOpen = !!o.open; delete S.meta.mac; }
  S.meta.macs = [0, 1].map(i => Object.assign({}, md, S.meta.macs[i]));
  if (!LEGACY && S.ais.simsimi_hot) { S.ais.simsimi = (S.ais.simsimi || 0) + S.ais.simsimi_hot; delete S.ais.simsimi_hot; S.slots.forEach(s => { if (s.ai === 'simsimi_hot') s.ai = 'simsimi'; }); }
}

// ---------- 숫자 ----------
function won(n) {
  n = Math.floor(n);
  const a = Math.abs(n);
  if (a < 10000) return n.toLocaleString('ko-KR') + '원';
  const units = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
  for (const [v, u] of units) if (a >= v) {
    const x = n / v;
    return (x >= 100 ? Math.floor(x).toLocaleString('ko-KR') : x.toFixed(x >= 10 ? 1 : 2).replace(/\.?0+$/, '')) + u + '원';
  }
}

// ---------- 소리 ----------
const SFX = {};
['success', 'fail', 'boom', 'click', 'key', 'buy', 'glitch', 'build', 'coin', 'drop', 'store'].forEach(n => {
  const a = new Audio(`assets/sfx/${n}.wav`); a.preload = 'auto'; SFX[n] = a;
});
const VOL = { key: .25, glitch: .25, build: .45, coin: .45, success: .55, fail: .5, boom: .55 };
// 효과음 크기 (설정, 기기마다 저장) 0~1
let sfxVol = .7; try { const v = localStorage.getItem('lang-upgrade-vol'); if (v != null) sfxVol = Math.max(0, Math.min(1, +v)); } catch (e) {}
// 웹 오디오: 소리를 한 번만 풀어 두고 재생할 때마다 가볍게 꺼내 씀
// (오디오 태그를 매번 복제하면 아이패드 사파리에서 연타할 때 화면이 멈춤). 사파리도 읽는 wav
let actx = null; const SBUF = {};
// 조작 방식: PC / 패드 (기기마다 따로 저장, 로비·설정에서 고름)
let padMode = false; try { padMode = localStorage.getItem('lang-upgrade-input') === 'pad'; } catch (e) {}
try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
if (actx && location.protocol !== 'file:') {
  Object.keys(SFX).forEach(n => fetch(`assets/sfx/${n}.wav`).then(r => r.arrayBuffer())
    .then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no))).then(buf => { SBUF[n] = buf; }).catch(() => {}));
  const wake = () => { if (actx.state !== 'running') actx.resume().catch(() => {}); };
  document.addEventListener('pointerdown', wake, true); document.addEventListener('keydown', wake, true);
}
function play(n, rate = 1, vol = 1) {
  if (!S.sound || !sfxVol || (n === 'key' && !S.keySound)) return;
  try {
    const buf = SBUF[n], v = (VOL[n] ?? .6) * vol * sfxVol;
    if (buf) {
      if (actx.state !== 'running') actx.resume().catch(() => {});
      const s = actx.createBufferSource(), g = actx.createGain();
      s.buffer = buf; s.playbackRate.value = rate; g.gain.value = v;
      s.connect(g); g.connect(actx.destination); s.start(); return;
    }
    const a = SFX[n].cloneNode(); a.volume = Math.min(1, v); a.playbackRate = rate; a.play().catch(() => {});
  } catch (e) {}
}
// AI가 코드 하나 끝낼 때: 작은 동전 소리 (여럿이 일하면 겹쳐서 짤랑짤랑, 너무 붙으면 건너뜀)
let coinAt = 0;
function aiCoin() {
  const now = performance.now(); if (now - coinAt < 70) return; coinAt = now;
  play('coin', 1.25 + Math.random() * .35, .45);
}

// ---------- 계산 ----------
const isPassed = (lvl) => !!S.passed[LV[lvl].id];
const countSame = (lvl) => S.slots.filter(s => s.lvl === lvl && !s.sub).length;
// 시험료로 낼 수 있는 보관본 수 (연립 칸은 2개로 셈)
const examHave = (lvl) => S.slots.filter(s => s.lvl === lvl).reduce((a, s) => a + (s.sub ? 2 : 1), 0);
// 보관함 자리: 연립 칸은 AI 자리가 2개 (s.sub = 두 번째 자리)
const seats = () => { const r = []; for (const s of S.slots) { r.push(s); if (s.sub) r.push(s.sub); } return r; };
const itemDisc = () => 1;
const skipP = (i) => Math.round(B.skipPrice(i) * itemDisc());
// 예전 졸업의 학점 능력치 / 테크트리 (LEGACY가 꺼져 있으면 0 / 닫힘)
const up = (id) => LEGACY ? S.meta.up[id] || 0 : 0;
// 회사 시스템에서는 예전 테크트리 기능을 업적으로 엶
const FEAT = { forge2: 'forge2', macro: 'macro' };
const hasTech = (id) => LEGACY ? !!S.meta.tech[id] : FEAT[id] ? vaultHas(FEAT[id]) : false;
// 저장함 사내 도구: 회사 안에서는 그 회사를 시작할 때의 누적 개수 기준 (바탕화면에선 지금 개수)
const VT_BY = Object.fromEntries(B.VAULT_TOOLS.map(t => [t.id, t]));
const vaultN = () => S.desk ? S.meta.vault : S.hack ? 0 : S.vaultOn;
const vaultHas = (id) => vaultN() >= VT_BY[id].n;
// achGot = 달성함, achHas = 효과 적용 중. 회사 안에서는 그 회사를 시작할 때 달성해 둔 것만 적용 (바탕화면에선 다음 회사 기준)
function achGot(id) { return !!(S.meta.ach && S.meta.ach[id]); }
// 해커톤은 첫 회사와 같은 맨몸 상태: 업적 효과도 꺼짐
function achHas(id) { return achGot(id) && (S.desk || (!S.hack && !!S.achOn[id])); }
const SEED_BY = Object.fromEntries(B.SEED_UP.map(u => [u.id, u]));
const seedOwn = (id) => Math.min((S.meta.seedUp || {})[id] || 0, SEED_BY[id].max);       // 산 레벨
const seedLv = (id) => S.hack && !S.desk ? 0 : seedOwn(id);                               // 지금 적용 중 (해커톤 중엔 꺼짐)
const seedVal = (id) => SEED_BY[id].val(seedLv(id));
const seedCost = (id) => { const u = SEED_BY[id], n = seedOwn(id); return n < u.max ? u.cost(n) : null; };
// 해커톤 라이브러리: 장착한 것만, 해커톤 중엔 꺼짐
const HL_BY = Object.fromEntries(B.HLIBS.map(l => [l.id, l]));
const hlLv = (id) => S.meta.libLv[id] || 0;
const hlOn = (id) => !(S.hack && !S.desk) && hlLv(id) > 0 && S.meta.libOn.includes(id);
const hlib = (id) => hlOn(id) ? HL_BY[id].vals[hlLv(id) - 1] : 0;
const retryCut = () => hlOn('retry') ? HL_BY.retry.cut[hlLv('retry') - 1] : 0;
const sprintOn = () => !S.desk && !!hlib('sprint') && S.coT < hlib('sprint') * 60;
let handAt = -1e9;   // 마지막으로 직접 친 시각 (Daemon)
const daemonMul = () => hlib('daemon') && performance.now() - handAt > B.HLIB_IDLE * 1000 ? hlib('daemon') : 1;
const hirePrice = (a) => Math.round(a.price * (1 - seedVal('hire') / 100));
// 라이브러리: 장착한 것만 효과 (레벨 × v)
const LIB_BY = Object.fromEntries(B.LIBS.map(l => [l.id, l]));
const libLv = (id) => LEGACY && S.meta.grads >= B.LIB_UNLOCK.grads && (S.meta.libEq || []).includes(id) ? (S.meta.libs[id] || 0) : 0;
const lib = (id) => libLv(id) * (LIB_BY[id] ? LIB_BY[id].v : 0);
const costOf = (i) => freeLv(i) || sprintOn() ? 0 : Math.round(enhanceCost(i) * (1 - lib('lodash')) * (gpuOn('basic') ? 1 - GPU_BY.basic.v : 1));
const sellOf = (i) => freeLv(i) ? 0 : Math.round(sellPrice(i) * (1 + lib('pandas')));
const backupOf = (i) => S.co && S.co.freeBk > 0 ? 0 : Math.round(backupCost(i) * (1 - lib('docker')));
// 최고 언어 = 지금 갈 수 있는 마지막 단계. 처음 +16
const TOP = () => LEGACY ? Math.min(MAX, B.GRAD_LVL + B.LANG_UNLOCK.filter(n => S.meta.grads >= n).length) : Math.min(MAX, B.BASE_TOP + B.LANG_ACH.filter(achHas).length);
const unlockAt = (i) => B.LANG_UNLOCK[i - B.GRAD_LVL - 1];
// 핵심기술
const coreCap = () => Math.max(seedVal('cap'), hackRule('race') ? 2 : 0);
const labP = () => (B.LAB.p + (gpuOn('accel') ? GPU_BY.accel.v : 0)) * (hackRule('race') ? (S.hx && S.hx.raceMul || 0.5) : 1);
const labD = () => B.LAB.d;
const DEV_LV = B.LAB.lvl;   // 개발권 재료 = 하스켈 (새 언어가 열려도 고정)
const labCost = () => Math.round(enhanceCost(DEV_LV) * B.LAB.costMult * (1 - retryCut() / 100));
// 시작 언어: 이 단계 전까지는 강화 공짜·100% 성공, 판매가 0
const achStart = () => { const r = B.ACH_START.find(([id]) => achHas(id)); return r ? r[1] : 0; };
const startLv = () => Math.max(0, Math.min(achStart(), TOP() - 1));
// ---------- 데이터센터 ----------
const GPU_BY = Object.fromEntries(B.GPUS.map(g => [g.id, g]));
const gpuOn = (id) => !!(S.dc && S.dc.gpus.includes(id)) && !S.hack;
const dcOpen = () => achHas('sale1') && !S.hack && !S.desk;
const dcMult = () => { const r = B.DC_MULT.find(([id]) => achHas(id)); return r ? r[1] : 1; };
const dcBase = () => B.DC.rate * (1 + B.DC.gpuBoost * S.dc.gpus.length) * dcMult();
const dcBill = () => B.DC.bill[Math.min(S.dc.gpus.length, B.DC.bill.length - 1)];
const dcRate = () => dcBase() * (S.dc.full && !S.dc.short ? B.DC.fullMult : 1);
const extPrice = () => Math.round(B.DC.extract.base * Math.pow(B.DC.extract.mult, S.dc.ext));
// 개발권 등급: 만든 언어에 따라 연구 성공 시 핵심기술 수 + 연구 성과 보너스(더하기)
const tixCores = (lvl) => B.LAB.grade[lvl] || 1;
const tixLv = (i) => S.dev.tg && S.dev.tg[i] != null ? S.dev.tg[i] : DEV_LV;
function tixAdd(lvl) { S.dev.tix++; (S.dev.tg = S.dev.tg || []).push(lvl); }
function tixTake(i) { S.dev.tix--; if (S.dev.tg) S.dev.tg.splice(Math.max(0, Math.min(i, S.dev.tg.length - 1)), 1); }
// n번째 GPU 값: 최고 언어보다 d단계 아래 언어 n개
function gpuCost() { const c = B.DC.gpuCost[Math.min(S.dc.bought, B.DC.gpuCost.length - 1)]; return { lvl: Math.max(0, TOP() - c[0]), n: c[1] }; }
const plainCnt = (lvl) => S.slots.filter(s => s.lvl === lvl && !s.sub).length;
const freeLv = (i) => i < startLv();
const seedRatio = () => seedVal('ratio');
const seedFor = (core) => Math.floor(core * core * seedRatio());
const coName = (n) => '컴퍼니 ' + n;
const devOpen = () => S.sawTop || S.dev.tix > 0 || S.dev.bench || S.dev.core > 0;
const forgeCount = () => hasTech('forge2') ? 2 : 1;
// 학점 능력치가 반영된 확률
const pOf = (i) => freeLv(i) || (S.hx && S.hx.sure && i === S.lvl) ? 100 : LV[i].p ? Math.min(100, LV[i].p + up('luck') + (S.pity || 0) + liteP() + heatP() + chaosP() + darkP() - sleepP()) : 0;
const liteP = () => hlib('lite') && S.slots.length >= slotsMax() ? hlib('lite') : 0;
const dOf = (i) => freeLv(i) ? 0 : Math.min(90, Math.round(LV[i].d * (1 - 0.1 * up('safe')) * (1 - lib('jquery')) * 10) / 10 + (LV[i].d > 0 ? bugD() : 0));
const pctN = (x) => Math.round(x * 1000) / 10;
const pct = (x) => Math.round(x * 10) / 10 + '%';
const slotsMax = () => hackRule('potato') ? 3 : SLOTS_TIERS[S.tier].slots + up('slots');
const total = () => S.money + sellOf(S.lvl) + (hasTech('forge2') ? sellOf(S.lvl2) : 0) + S.slots.reduce((a, s) => a + sellOf(s.lvl) * (s.sub ? 2 : 1), 0);
const freeSkip = () => { let n = 0; while (hasTech('fskip' + (n + 1))) n++; return n; };
function addMoney(r) { S.money += r; return r; }
// 번 돈 (이번 회사에서 번 돈 합계)
function earn(r) { S.earned += addMoney(r); }
// 이번 판 / 전체 최고 단계 갱신. 처음 발견이면 true
function reach(lvl) { if (lvl > S.runBest) S.runBest = lvl; if (lvl > S.best.lvl) { S.best.lvl = lvl; return true; } return false; }
const aiOwned = (id) => S.ais[id] || 0;
const aiUsed = (id) => seats().filter(s => s.ai === id).length;
const snipLen = (sn) => Array.isArray(sn) ? sn.length * 14 : sn.length;
const pool = (lvl) => SNIPPETS[LV[lvl].id];
function pickSnip(lvl, avoid) {
  const p = pool(lvl); let s;
  for (let i = 0; i < 5; i++) { s = p[Math.floor(Math.random() * p.length)]; if (s !== avoid) break; }
  return s;
}
// 코드 1개당 수익 (직접·AI 공통): 기본 × HAND_MULT, 숙달하면 배수
const isBlockLang = (lvl) => LV[lvl].id === 'entry' || LV[lvl].id === 'scratch';
const workReward = (lvl) => typeReward(lvl) * B.HAND_MULT * (isPassed(lvl) ? B.MASTER_MULT : 1) * (isBlockLang(lvl) ? 1 + lib('babel') : 1);
// 내가 직접 칠 때만 붙는 것 (직접 작업 강화, numpy)
const handReward = (lvl) => workReward(lvl) * (1 + 0.25 * up('work')) * (1 + lib('numpy')) * seedVal('hand') * (gpuOn('gaming') ? 1 + GPU_BY.gaming.v : 1);
const avgLen = (lvl) => { const p = pool(lvl); return p.reduce((x, s) => x + snipLen(s), 0) / p.length; };
// 슬롯에 붙은 AI의 지금 성능
function aiPerf(slot) {
  const a = aiById[slot.ai]; if (!a) return null;
  let cps = a.cps, miss = a.miss, mult = a.mult ?? 1, tok = 0;
  if (a.id === 'programmer' && isPassed(slot.lvl)) { cps = a.masterCps; miss = a.masterMiss; mult = a.masterMult; }
  if (a.id === 'claude_x') { const m = CM[slot.model] || CM.sonnet; cps = m.cps; miss = m.miss; mult = m.mult; tok = m.tok; }
  const si = S.slots.indexOf(slot);
  const hot = a.id === 'simsimi_hot' || si < 0 ? 0 : [si - 1, si + 1].filter(j => S.slots[j] && S.slots[j].ai === 'simsimi_hot' && !S.slots[j].sleep).length;
  cps *= B.AI_SPEED * seedVal('aispd') * (gpuOn('ws') ? 1 + GPU_BY.ws.v : 1) * (1 + 0.1 * up('aispd')) * (1 + aiById.simsimi_hot.boost * hot) * (1 + lib('react'));
  miss *= 1 - lib('tensorflow');
  // AI 성장: 종류별 스탯
  const g = (k) => agSum(a.id, k);
  cps *= 1 + g('spd') / 100; miss /= 1 + g('acc') / 100; mult *= 1 + g('inc') / 100;
  // 스킬 (이 자리에 붙은 것)
  const k = slot.sk;
  if (k === 'fast') cps *= 1.2; else if (k === 'careful') miss *= 0.6; else if (k === 'money') mult *= 1.2;
  else if (k === 'coffee') { cps *= 1.35; miss = Math.min(0.95, miss * 1.3); }
  else if (k === 'night') mult *= 1 + 0.5 * (1 - Math.exp(-(slot.skT || 0) / 600));
  else if (k === 'nerd' && isPassed(slot.lvl)) mult *= 1.4;
  else if (k === 'genius') { cps *= 1.4; miss *= 0.5; mult *= 1.2; } else if (k === 'midas') mult *= 1.6;
  if (hackRule('server')) mult *= srvUp() / 3;
  if (si >= 0) cps *= 1 + 0.15 * [si - 1, si + 1].filter(j => S.slots[j] && S.slots[j].sk === 'mood' && S.slots[j].ai).length;
  return { a, cps, miss, mult, tok };
}
function aiRate(slot, offline) {
  const f = aiPerf(slot); if (!f || !f.cps || slot.sleep) return 0;
  if (offline && (f.a.id === 'claude_x' || f.a.id === 'programmer')) return 0;
  return workReward(slot.lvl) * f.mult * daemonMul() * (1 - f.miss) * f.cps / avgLen(slot.lvl);
}
const totalRate = (offline) => seats().reduce((a, s) => a + aiRate(s, offline), 0);
const awakeTime = () => { const [a, b] = aiById.programmer.awake; return a + Math.random() * (b - a); };

// ---------- UI 공통 ----------
function toast(msg, bad) {
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.innerHTML = `<i class="codicon codicon-${bad ? 'error' : 'info'}"></i><span></span>`;
  el.querySelector('span').textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}
function floatText(txt, x, y, color) {
  const el = document.createElement('div'); el.className = 'float'; el.textContent = txt;
  el.style.left = x + 'px'; el.style.top = y + 'px'; if (color) el.style.color = color;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
}
function retrigger(el, cls) {
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  clearTimeout((el._rt ||= {})[cls]);
  el._rt[cls] = setTimeout(() => el.classList.remove(cls), 1800);
}
function modal(title, bodyNode, buttons = [{ t: '닫기' }]) {
  const box = $('#modalBox'); box.innerHTML = ''; box.classList.remove('wide');
  const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
  const mb = document.createElement('div'); mb.className = 'mb';
  if (typeof bodyNode === 'string') mb.innerHTML = bodyNode; else mb.appendChild(bodyNode);
  box.appendChild(mb);
  const mf = document.createElement('div'); mf.className = 'mf';
  buttons.forEach(b => { const btn = document.createElement('button'); btn.className = 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '');
    btn.textContent = b.t; btn.onclick = () => { if (!b.keep) closeModal(); b.fn && b.fn(); }; mf.appendChild(btn); });
  box.appendChild(mf);
  $('#modal').hidden = false;
}
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
function sparks(el, n = 18, colors = ['#ffd700', '#23d18b', '#3b8eea', '#f14c4c']) {
  const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div'); s.className = 'spark'; s.style.background = colors[i % colors.length];
    s.style.left = cx + 'px'; s.style.top = cy + 'px'; document.body.appendChild(s);
    const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 110;
    s.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 },
               { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist + 40}px) rotate(${Math.random() * 360}deg)`, opacity: 0 }],
              { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove();
  }
}

// ---------- 화면 전환 ----------
let view = 'forge';
document.querySelectorAll('#activity button').forEach(b => b.addEventListener('click', () => b.dataset.view === 'desk' ? openPeek() : show(b.dataset.view)));
function show(v) {
  // 다른 화면으로 가면 떠 있던 안내는 그 화면에 다시 갈 때 보여 줌
  if (tipQ) { const st = tipQ.steps[tipQ.i]; if (st && st.view && st.view !== v) { const rest = tipQ.steps.slice(tipQ.i); tipQ = null; tipStep(); tipLater(rest); } }
  view = v;
  document.querySelectorAll('#activity button').forEach(b => b.classList.toggle('on', b.dataset.view === (v === 'lab' ? 'forge' : v)));
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'view-' + v));
  play('click');
  renderAll();
  if (v === 'pc') renderEditor();
  if (v === 'exam') renderExam();
  if (v === 'ach') renderAchView();
  tutEvent('view:' + v);
  tipPending(v);
}

// ---------- 터미널 ----------
const term = $('#term');
function log(text, cls = '') {
  const l = document.createElement('div'); l.className = 'l ' + cls; l.textContent = text;
  term.appendChild(l);
  while (term.children.length > 200) term.firstChild.remove();
  term.scrollTop = term.scrollHeight;
}

// ---------- 강화 ----------
let busy = false;
function setHTML(el, html) { if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } }
function renderForge() {
  const L = LV[S.lvl];
  $('#fLevel').textContent = '+' + S.lvl;
  const src = 'assets/' + L.icon; if (!$('#fIcon').src.endsWith(src)) $('#fIcon').src = src;
  $('#fName').textContent = L.name;
  const atTop = S.lvl >= TOP();
  $('#fNext').textContent = !atTop ? '다음 단계: ' + (S.lvl + 1 <= S.best.lvl ? LV[S.lvl + 1].name : '???') : S.lvl < MAX ? '다음 언어: 업적으로 해금' : '최종 단계';
  const P = pOf(S.lvl), D = dOf(S.lvl), f = Math.max(0, 100 - P - D);
  $('#oS').textContent = !atTop ? pct(P) : '-';
  $('#oF').textContent = !atTop ? pct(f) : '-';
  $('#oD').textContent = !atTop ? pct(D) : '-';
  $('#pCost').textContent = !atTop ? won(costOf(S.lvl)) : '-';
  $('#pSell').textContent = sellOf(S.lvl) ? won(sellOf(S.lvl)) : '판매 불가';
  $('#pType').textContent = won(handReward(S.lvl));
  $('#pBackup').textContent = won(backupOf(S.lvl));
  const canBackup = L.d > 0 && !atTop && !hackRule('nobackup');
  $('#backupRow').classList.toggle('disabled', !canBackup);
  $('#backupChk').disabled = !canBackup;
  const cost = costOf(S.lvl) + (canBackup && $('#backupChk').checked ? backupOf(S.lvl) : 0);
  $('#btnEnhance').disabled = busy || atTop || S.money < cost;
  const full = S.slots.length >= slotsMax();
  $('#btnStore').disabled = busy || full;
  setHTML($('#btnStore'), full ? '<i class="codicon codicon-save"></i> 보관함 꽉 참' : '<i class="codicon codicon-save"></i> 보관 <kbd>S</kbd>');
  $('#btnSell').disabled = busy || !sellOf(S.lvl);
  $('#btnSell').title = !sellOf(S.lvl) ? (S.lvl ? '시작 언어 전 단계 판매 불가' : '01 실행파일 판매 불가') : '';
  // 스킵권 (아이템 상점에서 산 것)
  const fs = Math.min(freeSkip(), TOP());
  const opts = [...new Set(skipKeys().concat(Array.from({ length: fs }, (_, k) => k + 1)))].filter(i => i > S.lvl).sort((a, b) => a - b);
  $('#skipRow').hidden = !opts.length || busy;
  if (opts.length) {
    const sel = $('#skipSel'); const key = opts.map(i => i + ':' + skipCnt(i)).join(',') + '|' + S.lvl + '|' + fs;
    if (sel.dataset.k !== key) {
      const cur = +sel.value;
      sel.innerHTML = opts.map(i => '<option value="' + i + '">' + (i <= S.best.lvl ? LV[i].name : '???') + ' (+' + i + ') · ' + (i <= fs ? '무료' : skipCnt(i) + '장') + '</option>').join('');
      sel.value = opts.includes(cur) ? cur : opts[opts.length - 1];
      sel.dataset.k = key;
    }
  }
  renderCop();
  renderDevRow();
  // 강화 매크로
  $('#macroRow').hidden = !hasTech('macro') || atTop;
  if (hasTech('macro') && !atTop) {
    // 목표 목록은 언어가 바뀌어도 그대로 (고른 목표 유지)
    const sel = $('#macroSel'); const key = S.best.lvl + '|' + TOP() + '|' + S.fw;
    if (sel.dataset.k !== key) {
      const cur = MS(S.fw).target || S.lvl + 1; let h = '';
      for (let i = 1; i <= TOP(); i++) h += `<option value="${i}">${i <= S.best.lvl ? LV[i].name : '???'} (+${i})</option>`;
      sel.innerHTML = h; sel.value = Math.min(cur, TOP()); sel.dataset.k = key;
    }
    const macro = macros[S.fw];
    if (macro && +sel.value !== macro.target) sel.value = macro.target;
    sel.disabled = !!macro;
    setHTML($('#btnMacro'), macro ? '<i class="codicon codicon-debug-stop"></i> 멈춤' : '<i class="codicon codicon-debug-rerun"></i> 시작');
    $('#btnMacro').classList.toggle('danger', !!macro);
    renderMacroOpts();
  }
  renderForgeTabs(); tokColRender();
}
function renderForgeTabs() {
  const two = hasTech('forge2'), inLab = view === 'lab';
  labI = Math.max(0, Math.min(labI, S.dev.tix - 1));
  const nLab = S.desk ? 0 : Math.max(S.dev.tix, inLab ? 1 : 0);
  const key = two + '|' + nLab + '|' + labI + '|' + inLab + '|' + (S.dev.tg || []).join(',') + '|' + S.fw + '|' + S.lvl + '|' + S.lvl2 + '|' + !!macros[0] + !!macros[1];
  const lv = S.fw === 0 ? [S.lvl, S.lvl2] : [S.lvl2, S.lvl];
  const builds = (two ? [0, 1] : [0]).map(i => `<div class="tab${!inLab && S.fw === i ? ' on' : ' off'}" data-fw="${i}"><img src="assets/${two ? LV[lv[i]].icon : 'lang/console.svg'}" alt="">build${i ? 2 : ''}.sh${two ? ` <span class="muted">+${lv[i]}</span>` : ''}${macros[i] ? '<i class="codicon codicon-sync codicon-modifier-spin tab-mac" title="강화 매크로 ' + (i + 1) + ' 실행 중"></i>' : ''}</div>`).join('');
  const html = builds + Array.from({ length: nLab }, (_, i) => `<div class="tab${inLab && labI === i ? ' on' : ' off'}" data-lab="${i}">${i < S.dev.tix ? '<img src="assets/' + LV[tixLv(i)].icon + '" alt="">' : '<i class="codicon codicon-beaker"></i>'}research${i ? i + 1 : ''}.sh</div>`).join('');
  for (const el of [$('#forgeTabs'), $('#labTabs')]) { if (el.dataset.k === key) continue; el.dataset.k = key; el.innerHTML = html; }
}
document.addEventListener('click', e => {
  const t = e.target.closest('#forgeTabs .tab, #labTabs .tab'); if (!t || t.classList.contains('on')) return;
  if (t.dataset.lab != null) { if (busy || labBusy) return; labI = +t.dataset.lab; if (view === 'lab') { play('click'); renderAll(); } else show('lab'); return; }
  if (t.dataset.fw == null || labBusy) return;
  const i = +t.dataset.fw; if (view === 'lab') show('forge'); if (i !== S.fw) switchForge(i);
});
function switchForge(i) {
  if (busy || i === S.fw) return;
  [S.lvl, S.lvl2] = [S.lvl2, S.lvl]; S.fw = i;   // 강화 매크로는 창마다 따로라서 탭을 바꿔도 계속 돎
  play('click'); save(); renderAll();
}
// --- 개발권 (강화창 오른쪽 위) ---
function renderDevRow() {
  const row = $('#devRow'); row.hidden = true;   // 개발권은 사면 위에 research.sh 탭이 생김
  if (row.hidden) return;
  const full = S.dev.core >= coreCap() && !S.dev.bench;
  const can = S.dev.bench || (S.dev.tix > 0 && !full);
  $('#devCount').textContent = S.dev.tix + '장' + (S.dev.bench ? ' · 연구 중 1' : '');
  const b = $('#btnDev2'); b.disabled = !can;
  b.textContent = S.dev.bench ? '연구 계속' : '사용';
  $('#devNote').textContent = full ? '핵심기술 한도 도달' : S.dev.bench ? '연구소에 올림' : S.dev.tix ? '연구소에서 사용' : '아이템 탭에서 구입';
  $('#devNote').classList.toggle('warn', full);
}
function useDev() {
  if (busy) return;
  if (!S.dev.bench) {
    if (S.dev.tix < 1 || S.dev.core >= coreCap()) return;
    tixTake(0); S.dev.bench = true; play('buy');
    log('개발권 사용 → 연구소에 올림', 'p');
  }
  save(); show('lab');
}

// --- 연구소 ---
let labBusy = false, labI = 0;   // labI = 지금 보고 있는 연구 탭 (개발권 1장 = 탭 1개)
function renderLab() {
  const T = DEV_LV, L = LV[T];
  $('#labCore').textContent = '핵심기술 ' + S.dev.core + ' / ' + coreCap();
  const tl = tixLv(labI), tc = tixCores(tl);
  setHTML($('#labSub'), S.dev.tix < 1 ? '재료: ' + (T <= S.best.lvl ? L.name : '???') + '(+' + T + ') 개발권' :
    LV[tl].name + ' 개발권 · 성공 시 핵심기술 <b>' + (tc + S.dc.perf) + '개</b>' + (S.dc.perf ? ' <span class="muted">(' + tc + ' + 연구 성과 ' + S.dc.perf + ')</span>' : ''));
  const p = labP(), d = labD();
  $('#lS').textContent = pct(p); $('#lF').textContent = pct(Math.max(0, 100 - p - d)); $('#lD').textContent = pct(d);
  $('#labCost').textContent = won(labCost());
  const full = S.dev.core >= coreCap();
  const btn = $('#btnResearch');
  let label = '<i class="codicon codicon-beaker"></i> 연구 <kbd>Space</kbd>', dis = labBusy || S.money < labCost();
  if (full) { label = '핵심기술 한도 도달'; dis = true; }
  else if (S.dev.tix < 1) { label = '개발권 없음'; dis = true; }
  setHTML(btn, label); btn.disabled = dis;
  $('#labIcon').classList.toggle('idle', S.dev.tix < 1);
}
function research(auto) {
  if (labBusy || (!auto && view !== 'lab')) return;
  if (S.dev.tix < 1 || S.dev.core >= coreCap()) return;
  const cost = labCost();
  if (S.money < cost) { toast('연구비 부족', true); return; }
  tutEvent('research');
  const ti = Math.max(0, Math.min(labI, S.dev.tix - 1)), tl = tixLv(ti);
  S.money -= cost; labBusy = true; play('build');
  const card = $('#labCard'), icon = $('#labIcon');
  icon.classList.add('working'); renderLab(); renderStatus();
  setTimeout(() => {
    labBusy = false; icon.classList.remove('working');
    const sure = hlib('retry') && (S.co.labFail || 0) >= hlib('retry');
    const r = sure ? 0 : Math.random() * 100, p = labP(), d = labD();
    if (sure) log('Retry: ' + S.co.labFail + '번 연속 실패 → 이번엔 확정 성공', 'p');
    if (r < p) {
      S.co.labFail = 0;
      let n = tixCores(tl) + S.dc.perf; if (gpuOn('quantum') && Math.random() < GPU_BY.quantum.v) n++;
      S.dev.core = Math.min(coreCap(), S.dev.core + n); tixTake(ti); S.meta.stat.researchOk++;
      xp('e_core'); S.co.labRow++; if (S.co.labRow >= 3) flag('lab3'); if (n >= 4) flag('boom4');
      log('연구 성공! 핵심기술 +' + n + ' → ' + S.dev.core + '개 (한도 ' + coreCap() + ')', 'ok');
      play('success'); setTimeout(() => play('coin', 1.3), 150);
      const st = $('#labStamp'); st.textContent = '핵심기술 획득!'; retrigger(st, 'show');
      retrigger(card, 'ok-flash'); sparks(icon, 40);
      if (S.dev.core >= coreCap()) toast('핵심기술 한도 도달');
      if (!S.meta.tips.vault && !S.hack) { S.meta.tips.vault = 1; setTimeout(() => { renderAll(); whenFxIdle(() => tipStart(VAULT_TUT)); }, 900); }
      else if (!S.meta.tips.sell && S.meta.vault && !S.hack) { S.meta.tips.sell = 1; setTimeout(() => { renderAll(); whenFxIdle(() => tipStart(SALE_TUT)); }, 900); }
    } else if (r < p + d) {
      tixTake(ti); S.co.labRow = 0; S.co.labFail = (S.co.labFail || 0) + 1; xp('e_labfail');
      log('연구 실패: 서버 폭발 → ' + LV[tl].name + ' 개발권 소멸', 'bad');
      play('boom'); retrigger(card, 'shake'); retrigger(card, 'boom-flash');
    } else {
      S.co.labRow = 0; S.co.labFail = (S.co.labFail || 0) + 1; xp('e_labfail');
      log('연구 실패 · 개발권 유지', 'warn');
      play('fail'); retrigger(card, 'shake');
    }
    save(); renderAll();
  }, 600);
}
function labTutorial() {
  tipStart([
    { view: 'forge', el: '#btnStore', text: '<b>하스켈</b>에 도착했어요!<br>먼저 <b>보관</b>해요. (S 키)', wait: 'store', done: () => S.lvl !== DEV_LV || S.slots.some(x => x.lvl === DEV_LV) || S.dev.tix > 0 },
    { el: '#activity [data-view=shop]', text: '<b>아이템</b> 탭으로 가요.', wait: 'view:shop', done: () => S.dev.tix > 0 || !S.slots.some(x => x.lvl === DEV_LV) },
    { view: 'shop', el: '#devItem', text: '<b>개발권</b>은 돈 대신 하스켈 1개로 사요.<br>사 봐요!', wait: 'buydev', done: () => S.dev.tix > 0 || !S.slots.some(x => x.lvl === DEV_LV) },
    { lock: true, view: 'lab', el: '#labTabs', text: '위에 <b>연구소</b> 창이 생겼어요!' },
    { lock: true, view: 'lab', el: '#labCard', text: '<b>연구비</b>를 내고 도전해요.<br>성공하면 <b>핵심기술 +1</b>.<br>git 백업은 못 써요.' },
  ]);
}

// =====================================================================
// 회사 시스템: 매각 · 바탕화면 · 시드 상점 · 업적 · 해커톤 · 영구 효과
// =====================================================================
const fmtTime = (sec) => { sec = Math.floor(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return h ? h + '시간 ' + m + '분' : m ? m + '분 ' + s + '초' : s + '초'; };
const DIMG = (n) => 'assets/desk/' + n + '.png';
const lvName = (i) => (i <= S.best.lvl ? LV[i].name : '???') + '(+' + i + ')';
const fmtX = (x) => '×' + (Math.round(x * 100) / 100);

// ---------- 해커톤 상태 ----------
const HACK_BY = Object.fromEntries(B.HACKS.map(h => [h.id, h]));
const HK = () => S.hack ? HACK_BY[S.hack.id] : null;
const hackRule = (id) => !!(S.hack && S.hack.id === id);     // 지금 이 해커톤 중인가
const hackWon = (id) => !!(S.meta.hackDone && S.meta.hackDone[id]);
const hackOpen = (h) => h.need === 'gacha' ? (S.meta.hackGacha || []).includes(h.id) : achHas(h.need);
const hDiff = (h) => B.HACK_DIFF[h.diff || 1];
const MEDAL = [{ n: '금', c: '#ffd700' }, { n: '은', c: '#c0c6cf' }, { n: '동', c: '#cd7f32' }];
function medalT(h) {
  if (h.limit) return [h.limit / 3, h.limit * 2 / 3];
  if (h.goal.pass) return [8 * 60, 14 * 60];
  if (h.goal.core) return [10 * 60, 16 * 60];
  const l = h.goal.lvl || 16, base = { 12: 6, 13: 7, 14: 9, 15: 11, 16: 13 }[l] || 13;
  return [base * 60 * (h.diff === 3 ? 1.3 : 1), base * 60 * 1.7 * (h.diff === 3 ? 1.3 : 1)].map(x => Math.round(x / 60) * 60);
}
const medalOf = (h, t) => { const [g, sv] = medalT(h); return t <= g ? 0 : t <= sv ? 1 : 2; };
const hackBest = (id) => { const d = S.meta.hackDone && S.meta.hackDone[id]; return d ? d.best ?? d.time : null; };
const medalIc = (m, big) => '<span class="medal m' + m + (big ? ' big' : '') + '" title="' + MEDAL[m].n + '메달">' + MEDAL[m].n + '</span>';
const diffChip = (h) => '<span class="hk-diff" style="--dc:' + hDiff(h).color + '">' + hDiff(h).name + '</span>';
const rarChip = (h) => '<span class="hk-rar" style="--dc:' + hDiff(h).color + '">' + hDiff(h).rar + '</span>';
const hlUp = (id, lv) => hDiff(HACK_BY[HL_BY[id].hack]).up[lv];
const hackGoalLvl = (h) => h.goal.top ? TOP() : h.goal.lvl;
function hackGoalText(h) {
  if (h.goal.pass) return '언어 ' + h.goal.pass + '개 숙달';
  if (h.goal.core) return '핵심기술 ' + h.goal.core + '개 만들기';
  return lvName(hackGoalLvl(h)) + ' 도달';
}
function hackProgress(h) {
  if (h.goal.pass) return Object.keys(S.passed).length + ' / ' + h.goal.pass;
  if (h.goal.core) return S.dev.core + ' / ' + h.goal.core;
  return '지금 최고 +' + S.runBest + ' / +' + hackGoalLvl(h);
}
function hackGoalMet(h) {
  if (h.goal.pass) return Object.keys(S.passed).length >= h.goal.pass;
  if (h.goal.core) return S.dev.core >= h.goal.core;
  return S.runBest >= hackGoalLvl(h);
}

// ---------- 회사 매각 ----------
function askSellCo() {
  if (S.dev.core < 1 || busy || labBusy || S.desk || S.hack) return;
  const seed = seedFor(S.dev.core), cap = coreCap(), capSeed = seedFor(cap);
  if (!S.meta.sales) { modal(coName(S.meta.coN) + ' 매각', '<p style="margin:0">회사를 팔고 나갑니다.</p>', [{ t: '취소' }, { t: '매각하기', danger: true, fn: sellCo }]); return; }
  modal(coName(S.meta.coN) + ' 매각',
    '<p style="margin:0"><b class="seed-txt">시드 ' + seed + '개</b> 받고 회사 종료' + (S.dev.core < cap ? '<br><span class="muted">한도(' + cap + '개)까지 모으면 시드 ' + capSeed + '</span>' : '') + '</p>',
    [{ t: '취소' }, { t: '매각하기', danger: true, fn: sellCo }]);
}
function sellCo() {
  if (S.dev.core < 1 || S.desk || S.hack) return;
  const seed = seedFor(S.dev.core), n = S.meta.coN;
  const snap = { n, core: S.dev.core, seed, time: Math.floor(S.coT), date: Date.now(), earned: Math.floor(S.earned), money: Math.floor(S.money),
    runBest: S.runBest, tier: S.tier, passed: Object.keys(S.passed).length, tries: S.stats.tries, booms: S.stats.booms,
    slots: S.slots.map(s => ({ lvl: s.lvl, ai: s.ai || null })) };
  S.meta.cos.push(snap); S.meta.seeds += seed; S.meta.sales++;
  S.meta.stat.maxCore = Math.max(S.meta.stat.maxCore || 0, S.dev.core);
  const F = (id, ok) => { if (ok) S.meta.flag[id] = 1; }, t = S.coT, earned = Object.keys(S.co.aiEarn), hired = Object.keys(S.co.hired);
  F('fast15', t <= 900); F('sp1', t <= 600); F('sp2', t <= 300); F('sp3', t <= 120); F('first30', n === 1 && t <= 1800);
  F('noboom', S.co.booms === 0); F('bare', !earned.length && !hired.length); F('cheap', !S.co.buyPc); F('mini', S.co.stores <= 5);
  F('nogpu', !S.dc.gpus.length && S.dev.core >= 8);
  F('simlove', hired.length === 1 && hired[0] === 'simsimi' && earned.every(k => k === 'simsimi'));
  S.meta.keep = { aiSt: JSON.parse(JSON.stringify(S.aiSt || {})), ais: Object.assign({}, S.ais), passed: Object.assign({}, S.passed), tier: S.tier, gpus: S.dc.gpus.slice(), power: Math.floor(S.dc.power), gpu1: S.meta.keepGpu };
  leaveRun();
  log(coName(n) + ' 매각 → 시드 ' + seed + '개', 'ok');
  const first = !S.meta.tips.desk;
  toDesktop('co' + n, coName(n), () => {
    toast(coName(n) + ' 폴더 생성 · 시드 +' + seed);
    if (first) { S.meta.tips.desk = 1; save(); whenFxIdle(() => tipStart(DESK_TUT)); }
    if (autoCoRun) { autoCoRun = false; autoSeeds(); toast('자동 매각 · 잠시 후 새 회사 (사내 도구에서 끄기)');
      setTimeout(() => whenFxIdle(() => { if (S.desk && !deskBusy && !peek && $('#lobby').hidden && S.meta.auto.co.on) startRun('new'); }), B.AUTO.coDelay); }
  });
}
// 지금 판(회사·해커톤)을 끝내고 바탕화면 상태로
function leaveRun() {
  macroStop(); exam = null; glassesFx('hide'); editing = null; for (const k in workers) delete workers[k];
  S.desk = true; save();
}
let deskBusy = false;
// 강화 화면이 작아져 창이 되고, 바탕화면 아이콘(key) 자리로 날아가 들어감
function toDesktop(key, title, after) {
  deskBusy = true;
  const app = $('#app');
  if (tipQ) { const rest = tipQ.steps.slice(tipQ.i); tipQ = null; tipLater(rest); }
  $('#tutRing').hidden = true; $('#tutBubble').hidden = true; $('#tutBlock').hidden = true;
  $('#tbTitle').textContent = title + ' — 언어 강화하기'; $('#hackBar').hidden = true;
  closeDeskWin(); renderDesk(); $('#desk').hidden = false;
  const ic = document.querySelector('.dk-ic[data-k="' + key + '"]'); if (ic) ic.style.visibility = 'hidden';
  app.classList.add('win'); void app.offsetWidth;
  play('store');
  const t = ic ? ic.querySelector('img').getBoundingClientRect() : { left: 40, top: 40, width: 48, height: 48 };
  const dx = (t.left + t.width / 2) - innerWidth / 2, dy = (t.top + t.height / 2) - innerHeight / 2;
  const end = Math.max(t.width / innerWidth, 0.03);
  const a1 = app.animate([{ transform: 'scale(1)', borderRadius: '0px' }, { transform: 'scale(.62)', borderRadius: '10px' }],
    { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
  a1.onfinish = () => setTimeout(() => {
    const a2 = app.animate([
      { transform: 'translate(0,0) scale(.62)', opacity: 1, borderRadius: '10px' },
      { transform: `translate(${dx * .55}px, ${dy * .55}px) scale(.22)`, opacity: 1, borderRadius: '16px', offset: .6 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: .2, borderRadius: '40px' }],
      { duration: 620, easing: 'cubic-bezier(.55,0,.3,1)', fill: 'forwards' });
    a2.onfinish = () => {
      app.hidden = true; app.classList.remove('win'); a1.cancel(); a2.cancel();
      if (ic) { ic.style.visibility = ''; retrigger(ic, 'land'); deskSelect(key); }
      play('drop'); deskBusy = false; xp('e_desk');
      achCheck(); after && after();
    };
  }, 250);
}
// 회사를 하는 중에 바탕화면 구경 (두 번째 회사부터). 보기만 하고 아무것도 못 바꿈
let peek = false;
const peekBar = document.createElement('div'); peekBar.className = 'peek-bar'; peekBar.hidden = true; $('#desk').prepend(peekBar);
function openPeek() {
  if (S.desk || deskBusy || busy) return;
  peek = true; macroStop(); play('click');
  peekBar.innerHTML = '<i class="codicon codicon-eye"></i><span><b>보기 전용</b> · ' + (S.hack ? '해커톤 · ' + HK().name : coName(S.meta.coN)) + ' 진행 중</span><button class="btn primary small" data-peek="back"><i class="codicon codicon-arrow-left"></i> 회사로 돌아가기</button>';
  peekBar.hidden = false; $('#desk').classList.add('peek');
  renderDesk(); $('#app').hidden = true; $('#desk').hidden = false; $('#hackBar').hidden = true;
}
function closePeek() {
  if (!peek) return;
  peek = false; closeDeskWin(); peekBar.hidden = true; $('#desk').classList.remove('peek');
  $('#desk').hidden = true; $('#app').hidden = false; renderHackBar(); renderAll(); play('click');
}
peekBar.addEventListener('click', e => { if (e.target.closest('[data-peek]')) closePeek(); });
const peekNo = (what) => { toast('보기 전용 · ' + what + '는 매각 후 가능', true); };
function showDesk() { peek = false; peekBar.hidden = true; $('#desk').classList.remove('peek'); renderDesk(); $('#app').hidden = true; $('#desk').hidden = false; $('#hackBar').hidden = true; }
// 새 판 시작 (회사 / 해커톤 공통): 아이콘(key)에서 창이 커지며 열림
function startRun(key, hack) {
  if (deskBusy) return;
  const keep = { meta: S.meta, best: S.best, sound: S.sound, keySound: S.keySound, stats: S.stats, tut: S.tut };
  S = newState();
  Object.assign(S, keep);
  if (hack) { S.hack = { id: hack.id }; xp('e_hack'); }
  else { S.meta.coN++; if (S.meta.coN === 2) xp('e_co2'); }
  S.achOn = Object.assign({}, S.meta.ach);   // 지금까지 달성한 업적이 이번 회사부터 적용
  const vPrev = S.meta.vaultTipAt || 0; S.vaultOn = S.meta.vault;
  if (!hack) { S.meta.vaultTipAt = S.vaultOn; for (const t of B.VAULT_TOOLS) if (t.n > vPrev && t.n <= S.vaultOn) tipLater(VAULT_TIPS[t.id] || autoTip(t)); }
  if (S.meta.sales) S.meta.tips.achRev = 1;
  if (!hack) for (const id of S.meta.nextTips.splice(0)) if (ACH_TIPS[id]) tipLater(ACH_TIPS[id]);
  startBonus(hack);
  if (hackRule('server')) S.ais.human = Math.max(1, S.ais.human || 0);
  if (hackRule('grumpy')) tipLater([{ view: 'forge', el: '#hxSim', text: '<b>심술난 심심이</b>예요. 화가 아래부터 빨갛게 차요.<br>다 차면 사고를 쳐요. <b>클릭</b>해서 달래요!' }]);
  if (hackRule('slot')) tipLater([{ view: 'forge', el: '#hxSlot', text: '이번엔 강화가 <b>슬롯머신</b>이에요.<br>화살표 2개면 +1, 3개면 <b>+2</b>, 별 3개는 잭팟!<br>불꽃 2개면 파괴돼요.' }]);
  if (hackRule('heat')) tipLater([{ view: 'forge', el: '#hxTherm', text: '강화할수록 <b>서버 온도</b>가 올라요.<br>뜨거울수록 성공 확률이 오르지만<br><b>100도</b>를 넘으면 불이 나요. 온도계 클릭 = 냉각팬' }]);
  if (hackRule('hacker')) tipLater([{ view: 'forge', el: '#btnEnhance', text: '가끔 <b>해커</b>가 침입해요.<br>뜨는 명령어를 시간 안에 똑같이 쳐서 막아요.<br>못 막으면 보관함 언어를 훔쳐 가요!' }]);
  const HTIP = {
    hand: ['#btnEnhance', '이번엔 AI 없이 <b>직접 작업</b>만!<br>오타 없이 연달아 치면 <b>콤보</b>가 쌓여 수입이 최대 ×3.<br>오타 내면 콤보가 끊겨요.'],
    potato: ['#btnEnhance', '<b>똥컴</b>은 가끔 "응답 없음"이 떠요.<br>기다리거나 <b>발로 차서</b>(연타) 깨워요.<br>멈춘 동안 AI도 쉬어요.'],
    nobackup: ['#hxUsb', 'git 백업 대신 <b>USB 3개</b>예요.<br>꽂아 두면 다음 파괴 1번을 막아 줘요.<br>언제 꽂을지가 중요해요!'],
    timer12: ['#hxCoffee', '<b>커피</b>가 계속 줄어요.<br>다 떨어지면 졸려서 화면이 흐려지고 성공 -15%p.<br>커피를 클릭해서 사요!'],
    server: ['#hxSrv', '<b>서버</b>가 가끔 하나씩 꺼져요.<br>꺼진 만큼 AI 수입이 줄어요.<br>꺼진 서버를 <b>3번 클릭</b>해서 재부팅!'],
    bugbomb: ['#btnEnhance', '강화창에 <b>버그</b>가 기어 다녀요.<br>1마리마다 파괴 확률 +3%p.<br><b>클릭</b>해서 잡아요!'],
    nocheat: ['#btnEnhance', '<b>시험</b> 때 감독관이 가끔 뒤돌아봐요.<br>보고 있을 때 치면 시간 -5초!<br>눈치 보면서 쳐요.'],
    race: ['#btnEnhance', '이번 <b>연구</b>는 타이밍 게임이에요.<br>바늘을 <b>초록</b>에 멈추면 확률 ×1.5,<br>빗나가면 ×0.3이에요.'], standup: ['#btnEnhance', '가끔 <b>스탠드업 미팅</b>이 열려요.<br>팀장 퀴즈를 맞히면 보너스,<br>틀리면 AI가 전부 10초 멈춰요. 상황을 잘 봐 두세요!'],
    typo: ['#btnEnhance', '이번엔 직접 작업 중 <b>오타</b>를 내면<br>그 코드를 <b>처음부터</b> 다시 쳐야 해요.'],
    outsrc: ['#hxOrders', '<b>외주 주문</b>이 와요. 시간 안에 그 단계 이상 언어를<br>보관함에서 <b>납품</b>하면 큰돈! 놓치면 평판 -1,<br>평판이 0이 되면 실패예요.'],
    spaghetti: ['#btnEnhance', '강화에 성공하면 가끔 코드가 <b>스파게티</b>처럼 엉켜요.<br>줄을 실행 순서대로 클릭해서 풀어야 다음 강화!'],
    chaos: ['#hxDice', '성공 확률이 계속 <b>출렁여요</b> (-20~+20%p).<br>숫자가 높을 때 강화하세요!'],
    rival: ['#hxRival', '<b>경쟁사</b>보다 먼저 도착해야 해요.<br>라이벌은 가끔 우리 AI를 빼 가요.<br><b>스팸</b>을 보내면 잠깐 멈춰요.'],
    blackout: ['#btnEnhance', '가끔 <b>정전</b>이 나요. 손전등(마우스) 주변만 보이고<br>AI가 멈춰요. 대신 정전 중 강화는 <b>+15%p</b>!'] };
  if (hack && HTIP[hack.id]) tipLater([{ view: 'forge', el: HTIP[hack.id][0], text: HTIP[hack.id][1] }]);
  if (hackRule('cat')) tipLater([{ view: 'forge', el: '#btnEnhance', text: '가끔 <b>고양이</b>가 강화 버튼 위에 앉아요.<br><b>쓰다듬어서</b>(클릭 4번) 비키게 해요.<br>오래 두면 커피를 쏟아요!' }]);
  editing = null; exam = null; macros[0] = macros[1] = null; for (const k in workers) delete workers[k];
  closeDeskWin(); save();
  term.innerHTML = ''; intro();
  if (hack) { log('해커톤 시작: ' + hack.name, 'warn'); log('규칙: ' + hack.rule + ' · 목표: ' + hackGoalText(hack), 'warn'); log('첫 회사와 같은 상태 · 업적·시드 상점·라이브러리·사내 도구 모두 꺼짐 · 시드 없음', 'dim'); }
  else {
    log(coName(S.meta.coN) + ' 설립 · ' + LV[startLv()].name + '부터 시작', 'ok');
    if (hlib('sprint')) log('Sprint: 처음 ' + hlib('sprint') + '분간 강화 비용 0원', 'p');
    S.co.macroPre = true;
  }
  const staff = Object.keys(S.ais).filter(k => S.ais[k] > 0).map(k => aiById[k].name + ' ' + S.ais[k] + '명').join(', ');
  if (staff) log(staff + ' 출근 · 내 컴퓨터에서 AI 붙이기', 'dim');
  deskBusy = true;
  const app = $('#app'), ic = document.querySelector('.dk-ic[data-k="' + key + '"] img');
  show('forge'); renderEditor(); renderHackBar();
  app.hidden = false; app.classList.add('win');
  const a = app.getBoundingClientRect(), t = ic ? ic.getBoundingClientRect() : { left: 40, top: 40, width: 48, height: 48 };
  app.style.transform = 'translate(' + ((t.left + t.width / 2) - (a.left + a.width / 2)) + 'px,' + ((t.top + t.height / 2) - (a.top + a.height / 2)) + 'px) scale(.03)'; app.style.opacity = '0';
  void app.offsetWidth;
  app.classList.add('grow'); app.style.transform = ''; app.style.opacity = '';
  play('build');
  setTimeout(() => { app.classList.remove('win', 'grow'); $('#desk').hidden = true; deskBusy = false; renderAll(); tipPending('forge'); }, 750);
}
// 진행 업적 보상: 회사(해커톤 포함)를 시작할 때 적용
function startBonus(hack) {
  const K = S.meta.keep || {}, A = achHas;
  if (!hackRule('hand')) {
    if (A('hackAll') && K.ais) S.ais = Object.assign({}, K.ais);   // AI 전부 유지
    else { if (A('tut')) S.ais.human = (S.ais.human || 0) + 1; if (A('hack1')) S.ais.claude = (S.ais.claude || 0) + 1; }
  }
  if (A('cert')) for (let i = 0; i <= 5; i++) S.passed[LV[i].id] = true;   // HTML까지 숙달
  if (A('hack3') && K.passed) Object.assign(S.passed, K.passed);            // 숙달 전부 유지
  if (A('go') && K.tier != null) S.tier = Math.min(K.tier, SLOTS_TIERS.length - 1);   // 컴퓨터 등급 유지
  if (A('perf2')) S.items.glasses += 3;
  if (A('sec')) S.co.freeBk = 3;
  if (!hack && A('skill10')) { const k = skRoll(); S.skInv = { [k.id]: 1 }; }
  if (!hack && seedVal('aitrain') && K.aiSt) for (const id in K.aiSt) { const lg = (K.aiSt[id].log || []).slice(0, seedVal('aitrain')); if (lg.length) agOf(id).log = lg.map(x => x.slice()); }
  S.items.topSkip = (A('poly') ? 2 : 0) + (A('fast15') ? 1 : 0);
  if (!hack) {
    if (A('rack5') && K.gpus) S.dc.gpus = K.gpus.slice();
    else if (A('rack3') && K.gpu1 && (K.gpus || []).includes(K.gpu1)) S.dc.gpus = [K.gpu1];
    if (A('gpu5') && !S.dc.gpus.includes('basic')) S.dc.gpus.push('basic');
    if (A('lab30')) S.dc.power += 500;
    if (A('mine50') && K.power) S.dc.power += Math.floor(K.power * B.DC.keepPower);
  }
}
function askNewCo() {
  const n = S.meta.coN + 1, st = startLv();
  const box = '<p style="margin:0 0 6px">돈 0원 · <b>' + (st ? lvName(st) : '01 실행파일') + '</b>부터 시작</p>' +
    '<div class="rb-cols" style="margin:10px 0 12px"><div><div class="muted">처음부터</div><div class="chips">' + ['돈', '보관함', 'AI', '컴퓨터', '아이템', '숙달', '핵심기술'].map(x => '<span class="chip">' + x + '</span>').join('') + '</div></div>' +
    '<div><div class="muted">그대로</div><div class="chips">' + ['도감', '시드', '시드 상점', '업적', '라이브러리', '저장함'].map(x => '<span class="chip keep">' + x + '</span>').join('') + '</div></div></div>' +
    '<div class="muted" style="margin-bottom:6px">적용되는 영구 효과</div>' + effectsHTML(true);
  modal(coName(n) + ' 시작', box, [{ t: '취소' }, { t: '시작하기', primary: true, fn: () => startRun('new') }]);
  $('#modalBox').classList.add('wide');
}

// ---------- 바탕화면 ----------
const DESK_APPS = [
  { k: 'new', name: '새 회사', img: 'factory_3d' },
  { k: 'seed', name: '시드 상점', img: 'seedling_3d' },
  { k: 'ach', name: '업적', img: 'trophy_3d' },
  { k: 'vault', name: '저장함', img: 'card_file_box_3d' },
  { k: 'hack', name: '해커톤', img: 'laptop_3d', lock: () => !achHas('sale1') },
  { k: 'lib', name: '라이브러리', img: 'books_3d', lock: () => !achHas('sale1') },
  { k: 'auto', name: '사내 도구', img: 'gear_3d', lock: () => !S.meta.vault },
];
const WALLS = [
  { id: 'simsimi', name: '파란 꽃', file: 'wall0.jpg' },
  { id: 'lake', name: '호수와 설산', file: 'wall1.jpg' },
  { id: 'stars', name: '별이 빛나는 밤', file: 'wall2.jpg', need: 'ace10' },
];
const wallOpen = (w) => !w.need || achHas(w.need);
const CELL_W = 84, CELL_H = 100, PAD = 6;
function deskItems() {
  return DESK_APPS.map(a => ({ k: a.k, name: a.name, img: DIMG(a.img), lock: a.lock && a.lock() }))
    .concat(S.meta.cos.map(c => ({ k: 'co' + c.n, name: coName(c.n), img: DIMG('file_folder_3d'), tip: '시드 ' + c.seed + '개 · 핵심기술 ' + c.core + '개 · ' + fmtTime(c.time) })));
}
function deskRows() { const h = $('#dkArea').clientHeight || (innerHeight - 48); return Math.max(3, Math.floor((h - PAD * 2) / CELL_H)); }
// 저장된 자리 → 비었으면 그 자리, 아니면 위에서부터 빈칸
function deskLayout(items) {
  const rows = deskRows(), used = {}, pos = {}, saved = S.meta.deskPos || {};
  const key = (c, r) => c + ',' + r;
  items.forEach(it => { const p = saved[it.k]; if (p && p[1] < rows && !used[key(p[0], p[1])]) { pos[it.k] = p; used[key(p[0], p[1])] = 1; } });
  let i = 0;
  items.forEach(it => { if (pos[it.k]) return; while (used[key(Math.floor(i / rows), i % rows)]) i++; pos[it.k] = [Math.floor(i / rows), i % rows]; used[key(pos[it.k][0], pos[it.k][1])] = 1; });
  return pos;
}
let deskSel = null;
function renderDesk() {
  const W = WALLS.find(w => w.id === S.meta.wall && wallOpen(w)) || WALLS[0];
  const d = $('#desk');
  d.style.backgroundImage = W.file ? 'url("assets/desk/' + W.file + '")' : '';
  d.classList.toggle('light', !!W.light); $('#dkWall').hidden = true;
  const items = deskItems(), pos = deskLayout(items);
  $('#dkIcons').innerHTML = items.map(it => '<div class="dk-ic' + (it.lock ? ' locked' : '') + (deskSel === it.k ? ' sel' : '') + '" tabindex="0" data-k="' + it.k + '" style="left:' + (PAD + pos[it.k][0] * CELL_W) + 'px;top:' + (PAD + pos[it.k][1] * CELL_H) + 'px"' + (it.tip ? ' title="' + it.tip + '"' : '') + '>' +
    '<span class="pic"><img src="' + it.img + '" alt="" draggable="false">' + (it.lock ? '<img class="ov" src="' + DIMG('locked_3d') + '" alt="">' : '') + '</span><span class="nm">' + it.name + '</span></div>').join('');
  renderTaskbar(); deskClock();
}
function deskSelect(k) { deskSel = k; document.querySelectorAll('.dk-ic').forEach(e => e.classList.toggle('sel', e.dataset.k === k)); }
function deskOpen(k) {
  if (deskBusy) return;
  if (k.startsWith('co')) { const c = S.meta.cos.find(x => 'co' + x.n === k); if (c) xp('e_folder'); if (c) openDeskWin(k, coName(c.n) + ' — 읽기 전용', DIMG('file_folder_3d'), coView(c)); return; }
  if (k === 'new') { if (peek) { peekNo('새 회사 차리기'); return; } askNewCo(); return; }
  if (k === 'seed') openDeskWin('seed', '시드 상점', DIMG('seedling_3d'), seedShopHTML());
  else if (k === 'ach') {
    openDeskWin('ach', '업적', DIMG('trophy_3d'), achPageHTML()); drawSnake($('#dkWinBody'));
    if (glitchOn() && S.meta.sales && !peek) { S.meta.tips.achRev = 1; save(); setTimeout(() => glReveal($('#dkWinBody'), () => tutEvent('open:ach')), 450); }
    else tutEvent('open:ach');
  }
  else if (k === 'vault') openDeskWin('vault', '핵심기술 저장함', DIMG('card_file_box_3d'), vaultHTML());
  else if (k === 'hack') openDeskWin('hack', '해커톤', DIMG('laptop_3d'), hackListHTML());
  else if (k === 'lib') openDeskWin('lib', '해커톤 라이브러리', DIMG('books_3d'), libHTML());
  else if (k === 'auto') openDeskWin('auto', '사내 도구 설정', DIMG('gear_3d'), autoSetHTML());
}
// 아이콘 끌어서 옮기기 (칸에 딱 맞춰짐, 겹치면 자리 바꿈)
let drag = null;
$('#dkIcons').addEventListener('pointerdown', e => {
  const ic = e.target.closest('.dk-ic'); if (!ic || deskBusy || e.button !== 0) return;
  deskSelect(ic.dataset.k); hideMenu();
  if (peek) { if (e.pointerType !== 'mouse') deskOpen(ic.dataset.k); return; }   // 보기 전용: 아이콘 못 옮김
  drag = { ic, k: ic.dataset.k, x: e.clientX, y: e.clientY, l: ic.offsetLeft, t: ic.offsetTop, moved: false, touch: e.pointerType !== 'mouse' };
  ic.setPointerCapture(e.pointerId);
});
$('#dkIcons').addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true; drag.ic.classList.add('drag');
  drag.ic.style.left = (drag.l + dx) + 'px'; drag.ic.style.top = (drag.t + dy) + 'px';
});
$('#dkIcons').addEventListener('pointerup', e => {
  if (!drag) return; const d = drag; drag = null; d.ic.classList.remove('drag');
  if (!d.moved) { if (d.touch) deskOpen(d.k); return; }
  const area = $('#dkArea'), rows = deskRows(), cols = Math.max(1, Math.floor((area.clientWidth - PAD * 2) / CELL_W));
  const c = Math.min(cols - 1, Math.max(0, Math.round((d.ic.offsetLeft - PAD) / CELL_W))), r = Math.min(rows - 1, Math.max(0, Math.round((d.ic.offsetTop - PAD) / CELL_H)));
  const pos = deskLayout(deskItems());
  const other = Object.keys(pos).find(k => k !== d.k && pos[k][0] === c && pos[k][1] === r);
  const np = Object.assign({}, pos);
  if (other) np[other] = pos[d.k];
  np[d.k] = [c, r];
  S.meta.deskPos = np; save(); play('click'); renderDesk();
});
$('#dkIcons').addEventListener('dblclick', e => { const ic = e.target.closest('.dk-ic'); if (ic) deskOpen(ic.dataset.k); });
$('#dkIcons').addEventListener('keydown', e => { const ic = e.target.closest('.dk-ic'); if (ic && e.key === 'Enter') deskOpen(ic.dataset.k); });
$('#dkArea').addEventListener('pointerdown', e => { if (e.target.id === 'dkArea' || e.target.id === 'dkIcons' || e.target.closest('#dkWall')) { deskSelect(null); hideMenu(); } });
// 오른쪽 클릭 메뉴
function hideMenu() { $('#dkMenu').hidden = true; }
$('#dkArea').addEventListener('contextmenu', e => {
  if (e.target.closest('.dk-win')) return;
  e.preventDefault(); if (deskBusy || peek) return;
  const m = $('#dkMenu'), cur = (WALLS.find(w => w.id === S.meta.wall && wallOpen(w)) || WALLS[0]).id;
  m.innerHTML = '<button data-m="sort"><i class="codicon codicon-layout"></i>아이콘 자동 정렬</button><button data-m="refresh"><i class="codicon codicon-refresh"></i>새로 고침</button><hr><div class="mh">배경 화면</div>' +
    WALLS.map(w => '<button data-m="wall:' + w.id + '"' + (wallOpen(w) ? '' : ' disabled') + '><i class="codicon codicon-' + (wallOpen(w) ? (cur === w.id ? 'check' : 'blank') : 'lock') + '"></i>' + w.name + (wallOpen(w) ? '' : ' <span class="muted">업적 보상</span>') + '</button>').join('');
  m.hidden = false;
  const a = $('#dkArea').getBoundingClientRect();
  m.style.left = Math.min(e.clientX - a.left, a.width - m.offsetWidth - 4) + 'px'; m.style.top = Math.min(e.clientY - a.top, a.height - m.offsetHeight - 4) + 'px';
});
$('#dkMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; const v = b.dataset.m; hideMenu();
  if (v === 'sort') { S.meta.deskPos = {}; save(); renderDesk(); }
  else if (v === 'refresh') { $('#dkIcons').style.opacity = 0; setTimeout(() => { renderDesk(); $('#dkIcons').style.opacity = ''; }, 120); }
  else if (v.startsWith('wall:')) { S.meta.wall = v.slice(5); save(); renderDesk(); }
  play('click');
});
// 작업 표시줄
function renderTaskbar() {
  const pins = [{ k: 'seed', img: 'seedling_3d', t: '시드 상점' }, { k: 'ach', img: 'trophy_3d', t: '업적' }, { k: 'vault', img: 'card_file_box_3d', t: '저장함' }];
  if (achHas('sale1')) pins.push({ k: 'hack', img: 'laptop_3d', t: '해커톤' }, { k: 'lib', img: 'books_3d', t: '라이브러리' });
  if (deskWin && !pins.some(p => p.k === deskWin.k)) pins.push({ k: deskWin.k, src: deskWin.icon, t: deskWin.title });
  setHTML($('#tkApps'), '<button class="tk-btn" data-tk="lobby" title="로비"><i class="codicon codicon-home"></i></button>' +
    pins.map(p => '<button class="tk-btn' + (deskWin && deskWin.k === p.k ? (deskWin.min ? ' run' : ' on') : '') + '" data-tk="' + p.k + '" title="' + p.t + '"><img src="' + (p.src || DIMG(p.img)) + '" alt=""></button>').join(''));
  $('#tkSeed').innerHTML = '<img src="' + DIMG('seedling_3d') + '" alt=""> 시드 <b>' + S.meta.seeds + '</b>';
}
$('#tkApps').addEventListener('click', e => {
  const b = e.target.closest('[data-tk]'); if (!b || deskBusy) return; const k = b.dataset.tk;
  if (k === 'lobby') { if (peek) closePeek(); save(); openLobby(); return; }
  if (deskWin && deskWin.k === k) { deskWin.min = !deskWin.min; $('#dkWin').hidden = deskWin.min; play('click'); renderTaskbar(); return; }
  deskOpen(k);
});
$('#tkSeed').onclick = () => deskOpen('seed');
function deskClock() { const d = new Date(); $('#tkClock').innerHTML = (d.getHours() < 12 ? '오전 ' : '오후 ') + ((d.getHours() + 11) % 12 + 1) + ':' + String(d.getMinutes()).padStart(2, '0') + '<br>' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
setInterval(() => { if (!$('#desk').hidden) deskClock(); }, 10000);
// 창
let deskWin = null;
function openDeskWin(k, title, icon, html) {
  const w = $('#dkWin'), fresh = !deskWin || w.hidden;
  deskWin = { k, title, icon, min: false };
  $('#dkWinIc').src = icon; $('#dkWinTitle').textContent = title; $('#dkWinBody').innerHTML = html; w.dataset.k = k;
  $('#dkWinHelp').hidden = !DESK_HELP[k]; helpBox.hidden = true;
  w.hidden = false;
  if (fresh && !w.classList.contains('max')) {
    const a = $('#dkArea'); const ww = Math.min(900, a.clientWidth - 24), wh = Math.min(620, a.clientHeight - 24);
    w.style.width = ww + 'px'; w.style.height = wh + 'px';
    w.style.left = Math.round((a.clientWidth - ww) / 2) + 'px'; w.style.top = Math.round((a.clientHeight - wh) / 2.4) + 'px';
    retrigger(w, 'open');
  }
  play('click'); renderTaskbar();
}
function refreshDeskWin() {
  if (!deskWin || $('#dkWin').hidden) return;
  const b = $('#dkWinBody'), st = b.scrollTop, k = deskWin.k;
  if (k === 'seed') b.innerHTML = seedShopHTML();
  else if (k === 'ach') { b.innerHTML = achPageHTML(); drawSnake(b); }
  else if (k === 'hack') b.innerHTML = hackListHTML();
  else if (k === 'vault') b.innerHTML = vaultHTML();
  else if (k === 'lib') b.innerHTML = libHTML();
  else if (k === 'auto') { if (!b.contains(document.activeElement) || document.activeElement === b) b.innerHTML = autoSetHTML(); }
  b.scrollTop = st;
}
function closeDeskWin() { deskWin = null; $('#dkWin').hidden = true; if ($('#tkApps')) renderTaskbar(); }
$('#dkWinX').onclick = closeDeskWin;
$('#dkWinMin').onclick = () => { if (deskWin) { deskWin.min = true; $('#dkWin').hidden = true; renderTaskbar(); } };
$('#dkWinMax').onclick = () => { const w = $('#dkWin'); w.classList.toggle('max'); $('#dkWinMax').innerHTML = '<i class="codicon codicon-chrome-' + (w.classList.contains('max') ? 'restore' : 'maximize') + '"></i>'; if (deskWin && deskWin.k === 'ach') drawSnake($('#dkWinBody'), true); };
$('#dkTb').addEventListener('dblclick', e => { if (!e.target.closest('button')) $('#dkWinMax').click(); });
let wdrag = null;
$('#dkTb').addEventListener('pointerdown', e => {
  const w = $('#dkWin'); if (e.target.closest('button') || w.classList.contains('max')) return;
  wdrag = { x: e.clientX, y: e.clientY, l: w.offsetLeft, t: w.offsetTop }; $('#dkTb').setPointerCapture(e.pointerId);
});
$('#dkTb').addEventListener('pointermove', e => {
  if (!wdrag) return; const w = $('#dkWin'), a = $('#dkArea');
  w.style.left = Math.min(a.clientWidth - 80, Math.max(80 - w.offsetWidth, wdrag.l + e.clientX - wdrag.x)) + 'px';
  w.style.top = Math.min(a.clientHeight - 32, Math.max(0, wdrag.t + e.clientY - wdrag.y)) + 'px';
});
$('#dkTb').addEventListener('pointerup', () => { wdrag = null; });
// 창 안 버튼 (시드 상점 사기 / 해커톤 도전)
$('#dkWinBody').addEventListener('click', e => {
  const su = e.target.closest('[data-su]'); if (su) { buySeedUp(su.dataset.su, su); return; }
  const hk = e.target.closest('[data-hack]'); if (hk) askHack(hk.dataset.hack);
  if (e.target.closest('[data-hkgacha]')) { hackGacha(); return; }
  const hs = e.target.closest('[data-hksel]'); if (hs && hs.dataset.hksel !== hkSel) { hkSel = hs.dataset.hksel; play('click'); refreshDeskWin(); }
  const le = e.target.closest('[data-libeq]'); if (le) libEquip(le.dataset.libeq);
  const lu = e.target.closest('[data-libup]'); if (lu) libUp(lu.dataset.libup, lu);
});
// ---------- 해커톤 라이브러리 (바탕화면에서만 장착·레벨업) ----------
function libHTML() {
  const on = S.meta.libOn, st = S.meta.stars || 0;
  const slot = (i) => { const id = on[i], L = id && HL_BY[id], h = L && HACK_BY[L.hack];
    return L ? '<div class="lb-slot on" style="--c:' + h.color + '">' + tile(h.icon, h.color) + '<div><b>' + L.name + '</b><span>Lv.' + hlLv(id) + '</span></div></div>' : '<div class="lb-slot"><i class="codicon codicon-add"></i><span>빈 칸</span></div>'; };
  let h = '<div class="grad lib-page"><div class="grad-top"><img class="vt-big" src="' + DIMG('books_3d') + '" alt=""><div><div class="muted">해커톤 라이브러리</div><div class="title-big">장착 ' + on.length + ' / ' + B.HLIB_SLOTS + '</div>' +
    '<div class="muted">해커톤 우승 보상 · 해커 스타로 레벨업 · 해커톤 중엔 꺼짐</div></div><span class="spacer"></span><div class="credit-box"><div class="muted">해커 스타</div><div class="credit huge star">★' + st + '</div></div></div>' +
    '<div class="lb-slots">' + [0, 1, 2].map(slot).join('') + '</div><div class="lb-list">';
  for (const L of B.HLIBS) {
    const k = HACK_BY[L.hack], lv = hlLv(L.id), own = lv > 0, eq = on.includes(L.id), c = hlUp(L.id, lv), max = lv >= 5;
    h += '<div class="lb-row' + (own ? '' : ' lock') + (eq ? ' eq' : '') + '" style="--c:' + k.color + '">' + tile(k.icon, own ? k.color : '#5a5a5a') +
      '<div class="lb-t"><div class="lb-n"><b>' + (own ? L.name : '???') + '</b>' + rarChip(k) + (own ? '<span class="lb-pips">' + [1, 2, 3, 4, 5].map(n => '<i class="' + (n <= lv ? 'on' : '') + '"></i>').join('') + '</span><span class="muted">Lv.' + lv + '</span>' : '') + '</div>' +
      (own ? '<div class="lb-d">' + L.desc(L.vals[lv - 1], lv) + (max ? '' : ' <span class="muted">→ Lv.' + (lv + 1) + ': ' + L.desc(L.vals[lv], lv + 1) + '</span>') + '</div>'
        : '<div class="lb-d muted">해커톤 ' + (hackOpen(k) ? k.name : '???') + ' 우승 시 획득</div>') + '</div>' +
      (own ? '<div class="lb-btns">' + (max ? '<span class="own">최대</span>' : '<button class="btn small" data-libup="' + L.id + '"' + (st < c ? ' disabled' : '') + '>★' + c + ' 레벨업</button>') +
        '<button class="btn small' + (eq ? '' : ' primary') + '" data-libeq="' + L.id + '"' + (!eq && on.length >= B.HLIB_SLOTS ? ' disabled title="3칸이 다 찼어요"' : '') + '>' + (eq ? '빼기' : '장착') + '</button></div>' : '<i class="codicon codicon-lock"></i>') + '</div>';
  }
  return h + '</div></div>';
}
function libEquip(id) {
  if (peek) { peekNo('라이브러리 장착'); return; }
  const on = S.meta.libOn; if (!hlLv(id)) return;
  if (on.includes(id)) on.splice(on.indexOf(id), 1);
  else { if (on.length >= B.HLIB_SLOTS) return; on.push(id); xp('e_lib'); }
  play('click'); save(); refreshDeskWin(); achCheck();
}
function libUp(id, btn) {
  if (peek) { peekNo('라이브러리 레벨업'); return; }
  const lv = hlLv(id), c = hlUp(id, lv); if (!lv || lv >= 5 || (S.meta.stars || 0) < c) return;
  S.meta.stars -= c; S.meta.libLv[id] = lv + 1; play('buy'); sparks(btn, 18, ['#d7dce3', '#fff']);
  toast(HL_BY[id].name + ' Lv.' + (lv + 1)); log('라이브러리 ' + HL_BY[id].name + ' Lv.' + (lv + 1) + ' (★' + c + ')', 'ok');
  save(); refreshDeskWin();
}
function coView(c) {
  const ai = (id) => aiById[id] ? '<img class="ai" src="assets/' + aiById[id].icon + '" alt="" title="' + aiById[id].name + '">' : '';
  const d = new Date(c.date);
  return '<div class="grad"><div class="grad-top"><img class="big-ic" src="' + DIMG('file_folder_3d') + '" alt=""><div><div class="muted">매각한 회사 · 읽기 전용</div><div class="title-big">' + coName(c.n) + '</div><div class="muted">' + d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '. 매각</div></div>' +
    '<span class="spacer"></span><div class="credit-box"><div class="muted">받은 시드</div><div class="credit huge seed">' + c.seed + '</div></div></div>' +
    '<div class="co-grid">' +
    '<div><span class="k">핵심기술</span><b>' + c.core + '개</b></div>' +
    '<div><span class="k">걸린 시간</span><b>' + fmtTime(c.time) + '</b></div>' +
    '<div><span class="k">번 돈</span><b>' + won(c.earned) + '</b></div>' +
    '<div><span class="k">최고 언어</span><b>' + LV[c.runBest].name + ' +' + c.runBest + '</b></div>' +
    '<div><span class="k">숙달한 언어</span><b>' + c.passed + '개</b></div>' +
    '<div><span class="k">강화 / 폭발</span><b>' + c.tries + ' / ' + c.booms + '</b></div>' +
    '<div><span class="k">컴퓨터</span><b>' + SLOTS_TIERS[c.tier].name + '</b></div>' +
    '</div>' +
    '<div class="sec-mini">보관함 (' + c.slots.length + '칸)</div><div class="co-slots">' +
    (c.slots.length ? c.slots.slice().sort((a, b) => b.lvl - a.lvl).map(s => '<span class="co-slot"><img src="assets/' + LV[s.lvl].icon + '" alt="">' + LV[s.lvl].name + ' <span class="muted">+' + s.lvl + '</span>' + ai(s.ai) + '</span>').join('') : '<span class="muted">없음</span>') + '</div></div>';
}

// ---------- 시드 상점 (예전 학점 상점 모양) ----------
function seedShopHTML() {
  let h = '<div class="grad"><div class="grad-top">' + tile('sprout', '#8fd16a', true) + '<div><div class="muted">시드 상점</div><div class="title-big">영구 강화</div><div class="muted">매각 시드로 구입 · 다음 회사·해커톤에 영구 적용</div></div>' +
    '<span class="spacer"></span><div class="credit-box"><div class="muted">시드</div><div class="credit huge seed">' + S.meta.seeds + '</div></div></div><div class="up-grid">';
  for (const u of B.SEED_UP) {
    const n = seedOwn(u.id), c = seedCost(u.id), fin = isFinite(u.max);
    h += '<div class="up-card" style="--c:' + u.color + '">' + '<div class="up-top">' + tile(u.icon, u.color) + (u.rec && c != null ? '<span class="rec">필수 강화 추천</span>' : '') + (fin ? '' : '<span class="up-lv">Lv.' + n + '</span>') + '</div>' +
      '<div class="up-name">' + u.name + '</div><div class="up-desc">' + u.desc + '</div>' +
      (fin ? '<div class="pips">' + Array.from({ length: u.max }, (_, k) => '<i class="' + (k < n ? 'on' : '') + '"></i>').join('') + '</div>' : '<div class="pips inf"><span>레벨 제한 없음</span></div>') +
      '<div class="up-now">지금 <b>' + u.fmt(u.val(n)) + '</b>' + (c != null ? ' <span class="muted">→ 다음</span> <b class="nx">' + u.fmt(u.val(n + 1)) + '</b>' : '') + '</div>' +
      (c != null ? '<button class="btn" data-su="' + u.id + '"' + (S.meta.seeds < c ? ' disabled' : '') + '>시드 ' + c.toLocaleString('ko-KR') + '</button>' : '<div class="maxed"><i class="codicon codicon-check"></i> 최대</div>') + '</div>';
  }
  return h + '</div></div>';
}
function buySeedUp(id, btn) {
  if (peek) { peekNo('시드 상점 구매'); return; }
  const u = SEED_BY[id], n = seedOwn(id), c = seedCost(id);
  if (c == null || S.meta.seeds < c) return;
  S.meta.seeds -= c; S.meta.seedUp[id] = n + 1; xp('e_seed'); play('buy'); sparks(btn, 20, ['#8fd16a', '#ffd700', '#fff']);
  toast(u.name + ': ' + u.fmt(u.val(n)) + ' → ' + u.fmt(u.val(n + 1)));
  log('시드 상점: ' + u.name + ' ' + u.fmt(u.val(n + 1)), 'ok');
  save(); refreshDeskWin(); renderTaskbar();
}

// ---------- 영구 효과 정리 (어디서 얻은 무엇인지) ----------
function effectList() {
  const R = [];
  const row = (icon, color, name, val, src, soon) => R.push({ icon, color, name, val, src, soon });
  const S1 = (id) => '시드 상점 Lv.' + seedLv(id);
  const LB = (id) => '라이브러리 ' + HL_BY[id].name + ' Lv.' + hlLv(id);
  const A = (id) => '업적 ' + achNo(id);
  const H = (id) => '해커톤 ' + HACK_BY[id].name;
  const src = (from, what) => '<span class="src"><b>' + from + '</b>' + (what ? ' - ' + what : '') + '</span>';
  // 숫자 효과: 출처를 모두 적고 합친 값
  const multi = (icon, color, name, parts, join) => { const p = parts.filter(Boolean); if (p.length) row(icon, color, name, join(p.map(x => x[0])), p.map(x => src(x[1], x[2])).join('')); };
  multi('processor', '#4fc1ff', '핵심기술 한도', [seedLv('cap') && [seedVal('cap'), S1('cap'), seedVal('cap') + '개']], v => v[0] + '개');
  multi('two-coins', '#8fd16a', '시드 비율', [seedLv('ratio') && [seedVal('ratio'), S1('ratio'), '×' + seedVal('ratio')]], v => '×' + v[0]);
  multi('keyboard', '#ce9178', '손 수입', [seedLv('hand') && [seedVal('hand'), S1('hand'), fmtX(seedVal('hand'))], hlOn('vim') && [1, LB('vim'), '5개마다 ×' + hlib('vim')]], () => fmtX(seedVal('hand')) + (hlOn('vim') ? ' · Vim' : ''));
  multi('copilot', '#c586c0', 'AI 속도', [seedLv('aispd') && [seedVal('aispd'), S1('aispd'), fmtX(seedVal('aispd'))]], v => fmtX(v.reduce((a, b) => a * b, 1)));
  multi('copilot', '#c586c0', 'AI 수입', [hlOn('daemon') && [hlib('daemon'), LB('daemon'), '직접 안 칠 때 ×' + hlib('daemon')]], v => '×' + v[0]);
  multi('mortar-board', '#9cdcfe', 'AI 성장', [seedLv('aitrain') && [1, S1('aitrain'), '스탯 ' + seedVal('aitrain') + '번 유지'], achHas('tok10') && [1, A('tok10'), '잭팟 확률 2배'], achHas('skill10') && [1, A('skill10'), '스킬 1개 들고 시작'], achHas('legend') && [1, A('legend'), '스킬 뽑기 토큰 2개']], v => v.length + '종');
  multi('tag', '#e5c07b', 'AI 고용비', [seedLv('hire') && [seedVal('hire'), S1('hire'), '-' + seedVal('hire') + '%']], v => '-' + v[0] + '%');
  const ast = achStart();
  multi('debug-step-over', '#3b8eea', '시작 언어', [ast && [ast, A(B.ACH_START.find(([id]) => achHas(id))[0]), '+' + ast]], v => '+' + Math.max(...v) + '부터');
  multi('person', '#9cdcfe', '시작할 때 직원', [achHas('hackAll') && [0, A('hackAll'), 'AI 전부 유지'], !achHas('hackAll') && achHas('tut') && [1, A('tut'), '사람 1명'], !achHas('hackAll') && achHas('hack1') && [1, A('hack1'), '클로드 1명']],
    v => achHas('hackAll') ? '지난 회사 그대로' : [achHas('tut') && '사람', achHas('hack1') && '클로드'].filter(Boolean).join(' · ') + ' 1명');
  multi('workspace-trusted', '#23d18b', '시작할 때 숙달', [achHas('cert') && [1, A('cert'), 'HTML까지'], achHas('hack3') && [2, A('hack3'), '전부 유지']], v => Math.max(...v) > 1 ? '지난 회사 그대로' : 'HTML까지');
  multi('vm', '#3b8eea', '컴퓨터 등급', [achHas('go') && [1, A('go'), '유지']], () => '유지');
  multi('package', '#c586c0', '시작 아이템', [achHas('perf2') && [1, A('perf2'), 'AI 안경 3개'], achHas('sec') && [1, A('sec'), '무료 git 백업 3회'], achHas('poly') && [2, A('poly'), '최고 언어 스킵권 2장'], achHas('fast15') && [1, A('fast15'), '최고 언어 스킵권 1장']], v => v.length + '종');
  multi('arrow-up', '#23d18b', '강화 성공 확률', [hlOn('lite') && [hlib('lite'), LB('lite'), '보관함 꽉 차면 +' + hlib('lite') + '%p']], v => '+' + v[0] + '%p');
  multi('history', '#f48771', '파괴될 때', [hlOn('undo') && [hlib('undo'), LB('undo'), hlib('undo') + '% 한 단계만'], hlOn('insure') && [hlib('insure'), LB('insure'), '보험금 ' + hlib('insure') + '%']], v => v.length > 1 ? 'Undo · 보험금' : hlOn('undo') ? hlib('undo') + '% 한 단계만 하락' : '보험금 ' + hlib('insure') + '%');
  multi('debug-start', '#dcdcaa', '강화 비용', [hlOn('sprint') && [hlib('sprint'), LB('sprint'), '처음 ' + hlib('sprint') + '분 0원']], v => '처음 ' + v[0] + '분 0원');
  multi('mortar-board', '#ce9178', '시험 오타', [hlOn('linter') && [hlib('linter'), LB('linter'), hlib('linter') + '% 자동 수정']], v => v[0] + '% 자동 수정');
  multi('beaker', '#4fc1ff', '연구', [hlOn('retry') && [hlib('retry'), LB('retry'), hlib('retry') + '연속 실패 → 확정 성공' + (retryCut() ? ' · 연구비 -' + retryCut() + '%' : '')]], v => v[0] + '연속 실패면 확정');
  multi('symbol-misc', '#e5c07b', '최고 언어', B.LANG_ACH.map((id, k) => achHas(id) && [1, A(id), '+' + (B.BASE_TOP + k + 1)]), v => '+' + (B.BASE_TOP + v.length));
  const dm = B.DC_MULT.find(([id]) => achHas(id));
  multi('server', '#4fc1ff', '연산력 채굴', [dm && [dm[1], A(dm[0]), '×' + dm[1]]], v => '×' + v[0]);
  multi('server', '#4fc1ff', '시작 연산력', [achHas('lab30') && [500, A('lab30'), '500'], achHas('mine50') && [25, A('mine50'), '지난 회사 25%']], v => v.length > 1 ? '500 + 25%' : v[0] === 500 ? '500' : '25%');
  multi('circuit-board', '#8fd16a', '시작 GPU', [achHas('gpu5') && [1, A('gpu5'), '보급형'], achHas('rack3') && [1, A('rack3'), '1개 유지'], achHas('rack5') && [5, A('rack5'), '전부 유지']], v => achHas('rack5') ? '전부 유지' : v.length + '개');
  // 기능
  if (achHas('sale1')) { row('device-desktop', '#3b6fb6', '해커톤', '열림', src(A('sale1'))); row('server', '#4fc1ff', '데이터센터', '열림', src(A('sale1'))); }
  for (const t of B.VAULT_TOOLS) if (vaultHas(t.id)) row(t.icon, t.soon ? '#777' : t.color, t.name, t.soon ? '준비 중' : '열림', src('저장함 ' + t.n + '개'), t.soon);
  return R;
}
const EFF_CAT = { '손 수입': '돈', 'AI 고용비': '돈', 'AI 속도': 'AI', 'AI 수입': 'AI', '강화 비용': '강화', '시험 오타': '보관함 · 시험', '연구': '연구 · 매각', '시작할 때 직원': 'AI', '시작할 때 숙달': '보관함 · 시험', '컴퓨터 등급': '보관함 · 시험', '시작 아이템': '보관함 · 시험',
  '연산력 채굴': '데이터센터', '시작 연산력': '데이터센터', '시작 GPU': '데이터센터',
  '강화 성공 확률': '강화', '파괴 확률': '강화', '파괴될 때': '강화', '시작 언어': '강화', '최고 언어': '강화', '보관함': '보관함 · 시험', '시험 시간': '보관함 · 시험',
  '핵심기술 한도': '연구 · 매각', '시드 비율': '연구 · 매각', '연구 성공 확률': '연구 · 매각' };
const EFF_ORDER = [['돈', 'credit-card'], ['AI', 'copilot'], ['강화', 'flame'], ['보관함 · 시험', 'database'], ['연구 · 매각', 'beaker'], ['데이터센터', 'server'], ['열린 기능', 'unlock']];
function effectsHTML(compact) {
  const R = effectList();
  if (!R.length) return '<div class="eff-empty">없음' + (S.meta.sales ? ' · 업적·시드 상점·해커톤·저장함에서 획득' : '') + '</div>';
  return '<div class="eff-wrap' + (compact ? ' compact' : '') + '">' + EFF_ORDER.map(([cat, ic]) => { const rs = R.filter(r => (EFF_CAT[r.name] || '열린 기능') === cat); return rs.length ? '<div class="eff-cat"><i class="codicon codicon-' + ic + '"></i>' + cat + '<span>' + rs.length + '</span></div>' + effRows(rs, compact) : ''; }).join('') + '</div>';
}
function effRows(R, compact) {
  return '<div class="eff' + (compact ? ' compact' : '') + '">' + R.map(r => '<div class="eff-row' + (r.soon ? ' soon' : '') + '">' + tile(r.icon, r.color) +
    '<div class="eff-body"><b>' + r.name + '</b><span class="eff-src">' + r.src + '</span></div><span class="eff-val">' + r.val + '</span></div>').join('') + '</div>';
}

// ---------- 업적 ----------
// 진행·해커·히든·새 경험. 조건이 상태로 보이는 건 여기, 그 순간에만 알 수 있는 건 flag(id)/xp(id)로 표시해 두고 F로 확인
const F = (id) => !!S.meta.flag[id];
const allLv = (o) => LV.every(l => o && o[l.id]);
const ACH_TEST = {
  tut: () => S.tut < 0 || S.tut >= TUT.length,
  cert: () => Object.keys(S.passed).length > 0,
  go: () => S.best.lvl >= 12,
  sale1: () => S.meta.sales >= 1, sale2: () => S.meta.sales >= 2, sale3: () => S.meta.sales >= 3, sale4: () => S.meta.sales >= 4,
  hack1: () => (S.meta.hacks || 0) >= 1, hack3: () => (S.meta.hacks || 0) >= 3, hackAll: () => (S.meta.hacks || 0) >= B.HACKS.length,
  perf2: () => S.dc.perf >= 1, perf4: () => S.dc.perf >= 3,
  dc1: () => (S.meta.stat.mined || 0) >= 1e4, dc2: () => (S.meta.stat.mined || 0) >= 1e5, dc3: () => (S.meta.stat.mined || 0) >= 1e6,
  gpu3: () => S.dc.bought >= 3, gpu5: () => S.dc.gpus.length >= B.GPUS.length,
  sec: () => (S.meta.stat.backups || 0) >= 50,
  lab30: () => S.meta.stat.researchOk >= 30,
  poly: () => LV.every(l => S.passed[l.id]),
  mine50: () => S.dc.mined >= 5e5, ext10: () => S.dc.ext >= 10,
  rack3: () => (S.meta.stat.gpuFull || 0) >= 3, rack5: () => (S.meta.stat.gpuFull || 0) >= 5,
  myth: () => S.best.lvl >= MAX && S.meta.vault >= 200,
  kb1: () => (S.meta.stat.cpm || 0) >= 250, kb2: () => (S.meta.stat.cpm || 0) >= 350, kb3: () => (S.meta.stat.cpm || 0) >= 450,
  nt1: () => (S.meta.stat.cleanBest || 0) >= 50, nt2: () => (S.meta.stat.cleanBest || 0) >= 200,
  st1: () => (S.meta.stat.streakBest || 0) >= 15, st2: () => (S.meta.stat.streakBest || 0) >= 30,
  lab100: () => S.meta.stat.researchOk >= 100,
  rich1: () => S.money >= 1e8, rich2: () => S.money >= 1e12,
  collect: () => LV.every((l, i) => (S.meta.stat.storedLv || {})[i]),
  dream: () => AIS.every(a => S.ais[a.id] > 0),
  ace5: () => (S.meta.stat.aceRow || 0) >= 5,
  unlucky: () => (S.meta.stat.hsBoomRow || 0) >= 3,
  ace10: () => (S.meta.stat.aceTotal || 0) >= 10,
};
// 업적 진행도 (마우스 올리면 보임)
function achProg(id) {
  const st = S.meta.stat, k = (n) => Math.floor(n).toLocaleString('ko-KR');
  const m = {
    sale1: '매각 ' + S.meta.sales + ' / 1번', sale2: '매각 ' + S.meta.sales + ' / 2번', sale3: '매각 ' + S.meta.sales + ' / 3번', sale4: '매각 ' + S.meta.sales + ' / 4번',
    hack1: '우승 ' + (S.meta.hacks || 0) + ' / 1', hack3: '우승 ' + (S.meta.hacks || 0) + ' / 3', hackAll: '우승 ' + (S.meta.hacks || 0) + ' / ' + B.HACKS.length,
    go: '최고 +' + S.best.lvl + ' / +12',
    dc1: '누적 ' + k(st.mined || 0) + ' / 1만', dc2: '누적 ' + k(st.mined || 0) + ' / 10만', dc3: '누적 ' + k(st.mined || 0) + ' / 100만',
    sec: 'git 백업 ' + (st.backups || 0) + ' / 50번', lab30: '연구 성공 ' + st.researchOk + ' / 30번', lab100: '연구 성공 ' + st.researchOk + ' / 100번',
    poly: '숙달 ' + Object.keys(S.passed).length + ' / ' + LV.length, rack3: 'GPU 5종 ' + (st.gpuFull || 0) + ' / 3번', rack5: 'GPU 5종 ' + (st.gpuFull || 0) + ' / 5번',
    myth: '저장함 ' + S.meta.vault + ' / 200개',
    kb1: '최고 분당 ' + (st.cpm || 0) + '타', kb2: '최고 분당 ' + (st.cpm || 0) + '타', kb3: '최고 분당 ' + (st.cpm || 0) + '타',
    nt1: '최고 연속 ' + (st.cleanBest || 0) + '개', nt2: '최고 연속 ' + (st.cleanBest || 0) + '개',
    st1: '최고 연속 ' + (st.streakBest || 0) + '번', st2: '최고 연속 ' + (st.streakBest || 0) + '번',
    collect: '보관한 언어 ' + Object.keys(st.storedLv || {}).length + ' / ' + LV.length, ace5: '지금 연속 ' + (st.aceRow || 0) + '번',
  };
  if (!S.desk) Object.assign(m, { mine50: '이번 회사 ' + k(S.dc.mined), ext10: '이번 회사 ' + S.dc.ext + ' / 10번', gpu3: '이번 회사 GPU ' + S.dc.bought + ' / 3개' });
  return m[id] || '';
}
// 진행 업적 보상이 기능을 열면, 다음 회사에서 처음 갈 때 심심이가 알려 줌
const ACH_TIPS = {
  tut: [{ view: 'pc', el: '#slots', text: '<b>사람</b> 1명이 출근했어요!<br>보관한 언어에 <b>AI 붙이기</b>를 눌러 봐요.' }],
  sale1: [{ view: 'forge', el: '#navDc', text: '<b>데이터센터</b>가 열렸어요!<br>연산력이 저절로 쌓여요.' }],
  hack1: [{ view: 'pc', el: '#slots', text: '<b>클로드</b>가 출근했어요!' }],
};
// 저장함 도구가 새로 열린 회사에서 처음 보여 줄 안내
const VAULT_TIPS = {
  macro: [{ view: 'forge', el: '#macroRow', text: '<b>강화 매크로</b>가 열렸어요!<br>목표를 고르고 시작하면 알아서 강화해요.<br>세부 동작은 오른쪽 위 <b>설정</b> 버튼에서.' }],
  union: [{ view: 'pc', el: '#slots', text: '같은 언어 2개면 <b>연립</b> 버튼이 생겨요.<br>한 칸에 <b>AI 2명</b>!' }],
  resv: [{ view: 'shop', el: '#shopList', text: '<b>구매 예약</b>이 열렸어요!<br>마우스를 올리고 <b>R</b> 키.<br>돈이 모이면 자동으로 사 줘요.' }],
  forge2: [{ view: 'forge', el: '#forgeTabs', text: '강화창이 <b>2개</b>가 됐어요!<br>위 탭으로 바꿔 가며 강화해요.' }],
};
const ACH_BY = Object.fromEntries(B.ACH.map(a => [a.id, a]));
const ACH_K = Object.fromEntries(B.ACH_KINDS.map(k => [k.k, k]));
const achList = (k) => B.ACH.filter(a => a.kind === k);
const achNo = (id) => achList(ACH_BY[id].kind).indexOf(ACH_BY[id]) + 1;
const achQ = [];
function achCheck() {
  if (deskBusy) return;
  let any = false;
  for (const a of B.ACH) {
    if (achGot(a.id)) continue;
    const test = ACH_TEST[a.id]; if (!(test ? test() : F(a.id))) continue;
    S.meta.ach[a.id] = Date.now(); any = true;
    if (a.mini) { expToast(a); continue; }
    if (a.kind === 'hack') S.meta.stars = (S.meta.stars || 0) + a.stars;
    if (a.id === 'unlucky') S.meta.title = '불운의 개발자';
    if (a.id === 'simlove') S.meta.crown = 1;
    if (ACH_TIPS[a.id]) S.meta.nextTips.push(a.id);   // 효과가 다음 회사부터라 안내도 다음 회사에서
    log((a.kind === 'prog' ? '업적' : ACH_K[a.kind].name + ' 업적') + ' 달성: ' + a.name + (a.reward ? ' → ' + (a.kind === 'prog' && glitchOn() && !glFree(a) ? scramble(a.reward) : a.reward) : ''), 'warn');
    achQ.push({ kind: 'ach', a });
  }
  if (any) { save(); fxNext(); renderAll(); if (view === 'ach') renderAchView(); if (!$('#desk').hidden) { renderDesk(); refreshDeskWin(); } crownFace(); }
}
// 새 경험: 작고 가볍게 (오른쪽 아래 잠깐)
const expBox = document.createElement('div'); expBox.className = 'exp-stack'; document.body.appendChild(expBox);
function expToast(a) {
  const el = document.createElement('div'); el.className = 'exp-toast';
  el.innerHTML = '<i class="codicon codicon-pass-filled"></i><div><span>업적 ' + achNo(a.id) + ' 달성 · ' + a.cond + '</span><b>' + a.name + '</b></div>';
  expBox.appendChild(el); while (expBox.children.length > 4) expBox.firstChild.remove();
  play('coin', 1.3); log('업적 달성: ' + a.name + ' (' + a.cond + ')', 'dim');
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 4200);
}
// 심심이 왕관 (히든 업적)
const SIMG = () => 'assets/ai/simsimi' + (S.meta.crown ? '_crown' : '') + '.svg';
function crownFace() { const f = $('#tutFace'), src = SIMG(); if (!f.src.endsWith(src)) f.src = src; }
// --- 업적 / 해커톤 달성 연출 (졸업 연출처럼, 누르면 넘어감) ---
let fxEl = null, fxTimer = 0, fxLock = 0;
function fxNext() {
  if (fxEl || !achQ.length) return;
  // 시험 중이거나 로비가 떠 있으면 끝난 뒤에 보여 줌
  if (exam || !$('#lobby').hidden) { clearTimeout(fxNext.t); fxNext.t = setTimeout(fxNext, 600); return; }
  const q = achQ.shift();
  const isHack = q.kind === 'hack', a = q.a, ak = isHack ? '' : a.kind, prog = ak === 'prog';
  const gain = a.gain && a.gain.length ? a.gain : a.reward ? [a.reward] : [];
  const el = fxEl = document.createElement('div'); el.className = 'ach-fx' + (isHack ? ' hack' : ' k-' + ak);
  const L = isHack ? [] : achList(ak), got = L.filter(x => achGot(x.id)).length;
  el.innerHTML = '<div class="fx-trophy">' + (isHack ? giSvg('laptop') : prog ? giSvg('trophy-cup') : '<i class="codicon codicon-' + ACH_K[ak].icon + '"></i>') + '</div>' +
    '<div class="fx-card"><div class="fx-kind">' + (isHack ? '해커톤 클리어' : prog ? '업적 ' + achNo(a.id) + ' 달성 · ' + got + ' / ' + L.length : ACH_K[ak].name + ' 업적 · ' + got + ' / ' + L.length) + '</div><div class="fx-name">' + a.name + '</div>' +
    '<div class="fx-cond"><i class="codicon codicon-pass"></i> ' + (isHack ? a.rule + ' · ' + hackGoalText(a) : a.cond) + '</div>' +
    '<div class="fx-gain"><div class="fx-gh">' + (isHack ? '영구 보상' : ak === 'hack' ? '해커 스타' : '얻은 것') + (gain.length && prog ? '<span class="fx-next">' + glA(a)('다음 회사부터 적용') + '</span>' : '') + '</div>' + (gain.length ? '' : '<div class="fx-g" style="animation-delay:.9s;opacity:.7">보상 없음</div>') + gain.map((g, i) => '<div class="fx-g" style="animation-delay:' + (0.9 + i * 0.18) + 's"><i class="codicon codicon-add"></i> ' + (prog ? glA(a)(g) : g) + (a.soon && (g.includes('준비') || a.soon === true || g.includes(a.soon)) ? ' <span class="soon">준비 중</span>' : '') + '</div>').join('') + '</div></div>' +
    '<div class="fx-skip">클릭 / Space로 넘기기' + (achQ.length ? ' · 남은 알림 ' + achQ.length + '개' : '') + '</div>';
  document.body.appendChild(el); fxLock = Date.now() + 900 + gain.length * 180 + 350;   // 글씨가 다 나올 때까지 못 넘김 (연타 방지)
  play('success'); setTimeout(() => play('coin', 1.25), 250);
  setTimeout(() => { if (fxEl === el) sparks(el.querySelector('.fx-trophy'), 36, ['#ffd700', '#e5c07b', '#fff', '#23d18b']); }, 700);
  el.onclick = fxEnd;
}
function fxEnd() {
  const el = fxEl; if (!el || el.classList.contains('out') || Date.now() < fxLock) return;
  clearTimeout(fxTimer); el.classList.add('out');
  setTimeout(() => { el.remove(); fxEl = null; fxNext(); }, 300);
}
document.addEventListener('keydown', e => { if (fxEl && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); e.stopImmediatePropagation(); fxEnd(); } }, true);
function whenFxIdle(fn) { const t = setInterval(() => { if (!fxEl && !achQ.length && !deskBusy) { clearInterval(t); fn(); } }, 250); }

// --- 업적 지도: 왼쪽 위에서 시작해 뱀처럼 꺾이며 내려옴 ---
let achTab = 'prog';
function achPageHTML() {
  const all = B.ACH.filter(a => achGot(a.id)).length;
  const tabs = B.ACH_KINDS.map(k => { const L = achList(k.k), n = L.filter(a => achGot(a.id)).length;
    return '<button class="ak-tab' + (achTab === k.k ? ' on' : '') + '" data-achtab="' + k.k + '" style="--c:' + k.color + '"><i class="codicon codicon-' + (k.k === 'prog' ? 'star-empty' : k.icon) + '"></i>' + k.name + '<span>' + n + ' / ' + L.length + '</span></button>'; }).join('');
  let body = '';
  const nEff = effectList().length;
  const effTab = '<button class="ak-tab ak-eff' + (achTab === 'eff' ? ' on' : '') + '" data-achtab="eff" style="--c:#23d18b"><i class="codicon codicon-pass-filled"></i>적용 중인 영구 효과<span>' + nEff + '</span></button>';
  if (achTab === 'prog') body = '<div class="snake" data-snake></div>';
  else if (achTab === 'eff') body = '<div class="muted eff-note">업적·시드 상점·해커톤 라이브러리·저장함에서 얻은 것 중 지금 회사에 적용된 것</div>' + effectsHTML();
  else body = '<div class="ak-grid k-' + achTab + '">' + achCards(achTab) + '</div>';
  return '<div class="grad ach-page"><div class="grad-top">' + tile('trophy-cup', '#e5c07b', true) + '<div><div class="muted">업적</div><div class="title-big">' + all + ' / ' + B.ACH.length + ' 달성</div>' +
    '<div class="muted ak-sub"><span class="ak-star"><i class="codicon codicon-star-full"></i> ' + (S.meta.stars || 0) + '</span>' + (S.meta.title ? ' · 칭호 <b>' + S.meta.title + '</b>' : '') + ' · 마우스를 올리면 상세 정보</div></div></div>' +
    '<div class="ak-tabs">' + tabs + effTab + '</div>' + body + '</div>';
}
// 해커·히든·새 경험 칸
function achCards(k) {
  const L = achList(k); let last = -1; L.forEach((a, i) => { if (achGot(a.id)) last = i; });
  return L.map((a, i) => {
    const ok = achGot(a.id), show = k === 'hidden' ? ok : ok || i <= last + 1;
    const right = k === 'hack' ? '<span class="ak-st">★' + a.stars + '</span>' : '';
    if (k === 'exp') return '<div class="ak-exp' + (ok ? ' own' : '') + '" data-ach="' + a.id + '"><i class="codicon codicon-circle-' + (ok ? 'filled' : 'outline') + '"></i><b>' + (show ? a.name : '???') + '</b><span>' + (show ? a.cond : '') + '</span></div>';
    return '<div class="ak-card' + (ok ? ' own' : '') + '" data-ach="' + a.id + '"><div class="ak-top"><i class="codicon codicon-' + ACH_K[k].icon + '"></i>' + right + '</div>' +
      '<div class="ak-name">' + (show ? a.name : '???') + '</div><div class="ak-cond">' + (show ? a.cond : k === 'hidden' ? '숨겨진 업적' : '이전 업적 달성 시 공개') + '</div>' +
      (k === 'hidden' && ok ? '<div class="ak-rew">' + a.reward + '</div>' : '') + '</div>';
  }).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-achtab]'); if (!b || b.dataset.achtab === achTab) return;
  achTab = b.dataset.achtab; play('click');
  if (b.closest('#dkWinBody')) refreshDeskWin(); else renderAchView();
});
function drawSnake(root, again) {
  const box = root.querySelector('[data-snake]'); if (!box) return;
  const L = achList('prog'); let last = -1; L.forEach((a, i) => { if (achGot(a.id)) last = i; });
  const cols = Math.max(2, Math.min(6, Math.floor((box.clientWidth + 24) / 176)));
  const rows = Math.ceil(L.length / cols);
  box.style.setProperty('--cols', cols);
  let h = '<svg class="snake-lines"></svg>';
  L.forEach((a, i) => {
    const r = Math.floor(i / cols), k = i % cols, c = r % 2 ? cols - 1 - k : k;
    const ok = achGot(a.id), next = !ok && i === last + 1, show = achShow(i, last);
    h += '<div class="sn-node ' + (ok ? 'own' : next ? 'next' : 'lock') + '" data-ach="' + a.id + '" style="grid-row:' + (r + 1) + ';grid-column:' + (c + 1) + '">' +
      '<div class="sn-top"><span class="sn-n">' + achNo(a.id) + '</span>' + (ok ? '<i class="codicon codicon-pass-filled"></i>' : next ? '<i class="codicon codicon-target"></i>' : '<i class="codicon codicon-lock"></i>') + '</div>' +
      '<div class="sn-name">' + (show ? a.name : '???') + '</div>' +
      '<div class="sn-r">' + (show ? (a.reward ? glA(a)(a.reward) : '<span class="sn-none">보상 없음</span>') : '이전 업적 달성 시 공개') + '</div></div>';
  });
  box.innerHTML = h;
  box.style.gridTemplateRows = 'repeat(' + rows + ', auto)';
  // 선: 같은 줄은 가로, 줄이 바뀌면 끝에서 세로로
  requestAnimationFrame(() => {
    const W = box.getBoundingClientRect(), svg = box.querySelector('svg');
    svg.setAttribute('width', W.width); svg.setAttribute('height', W.height);
    const nodes = [...box.querySelectorAll('.sn-node')]; let out = '';
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i].getBoundingClientRect(), b = nodes[i + 1].getBoundingClientRect();
      const st = achGot(L[i + 1].id) ? 'own' : achGot(L[i].id) || i === -1 ? 'open' : 'lock';
      let d;
      if (Math.floor(i / cols) === Math.floor((i + 1) / cols)) { const y = a.top + a.height / 2 - W.top; d = b.left > a.left ? 'M' + (a.right - W.left) + ',' + y + ' H' + (b.left - W.left) : 'M' + (a.left - W.left) + ',' + y + ' H' + (b.right - W.left); }
      else { const x = a.left + a.width / 2 - W.left; d = 'M' + x + ',' + (a.bottom - W.top) + ' V' + (b.top - W.top); }
      out += '<path class="ln ' + st + '" d="' + d + '"/>';
    }
    svg.innerHTML = out;
  });
}
// 이름 공개: 달성했거나 다음 1개. 첫 매각 전에는 매각 뒤 업적을 전부 가림
const ACH_SALE_I = achList('prog').findIndex(a => a.id === 'sale1');
const achShow = (i, last) => (achGot(achList('prog')[i].id) || i <= last + 1) && (S.meta.sales > 0 || i <= ACH_SALE_I);
// 첫 매각 전 업적 보상 글자: 깨진 것처럼 (▒▒ 회▓부터 ■■■). 첫 매각 뒤 바탕화면에서 업적을 처음 열면 풀림
const GL_CH = '▒▓■░█';
const glitchOn = () => !S.meta.tips.achRev;
function scramble(t) { let h = 7; return [...t].map((c, i) => { h = (h * 31 + c.charCodeAt(0) + i) % 997; return c === ' ' || c === '+' || h % 5 < 2 ? c : GL_CH[h % GL_CH.length]; }).join(''); }
const escA = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// 첫 매각 업적부터는 깨진 글자 없이 (그 뒤 업적은 어차피 ??? 로 가려짐)
const glFree = (a) => achList('prog').indexOf(a) >= ACH_SALE_I;
const glA = (a) => glFree(a) ? (t) => t : gl;
function gl(t) { return glitchOn() ? '<span class="gl" data-t="' + escA(t) + '">' + scramble(t) + '</span>' : t; }
// 가끔 한 글자씩 바뀜
const calm = matchMedia('(prefers-reduced-motion: reduce)');
setInterval(() => {
  if (document.hidden || calm.matches) return;
  for (const el of document.querySelectorAll('.gl:not(.rv)')) {
    if (Math.random() < 0.5 || !el.offsetParent) continue;
    const t = [...el.dataset.t], cur = [...el.textContent], k = Math.floor(Math.random() * t.length);
    if (t[k] === ' ') continue;
    cur[k] = Math.random() < 0.35 ? t[k] : GL_CH[Math.floor(Math.random() * GL_CH.length)];
    el.textContent = cur.join('');
  }
}, 260);
// 풀리는 연출: 왼쪽 글자부터 차례로 제대로 된 글자로
function glReveal(root, after) {
  const els = [...root.querySelectorAll('.gl')]; play('glitch');
  els.forEach(el => el.classList.add('rv'));
  const t0 = performance.now(), D = 1100;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / D);
    for (const el of els) { const t = [...el.dataset.t], n = Math.floor(t.length * p); el.textContent = t.map((c, i) => i < n || c === ' ' ? c : GL_CH[Math.floor(Math.random() * GL_CH.length)]).join(''); }
    if (p < 1) requestAnimationFrame(step); else { els.forEach(el => { el.outerHTML = el.dataset.t; }); after && after(); }
  };
  requestAnimationFrame(step);
}
// 업적 칸 툴팁
const hoverBox = document.createElement('div'); hoverBox.className = 'hover-box'; hoverBox.hidden = true; document.body.appendChild(hoverBox);
document.addEventListener('mouseover', e => {
  const n = e.target.closest && e.target.closest('[data-ach]'); if (!n) { hoverBox.hidden = true; return; }
  const a = ACH_BY[n.dataset.ach]; if (!a) return;
  const L = achList(a.kind); let last = -1; L.forEach((x, i) => { if (achGot(x.id)) last = i; });
  const i = L.indexOf(a), ok = achGot(a.id), show = a.kind === 'prog' ? achShow(i, last) : a.kind === 'hidden' ? ok : ok || i <= last + 1;
  const kn = a.kind === 'prog' ? '업적 ' + achNo(a.id) : ACH_K[a.kind].name + ' ' + achNo(a.id);
  if (!show) hoverBox.innerHTML = '<b>' + kn + ' · ???</b><div class="muted">' + (a.kind === 'hidden' ? '숨겨진 업적' : '이전 업적 달성 시 공개') + '</div>';
  else {
    const p = achProg(a.id);
    hoverBox.innerHTML = '<b>' + kn + ' · ' + a.name + '</b>' + (ok ? ' <span class="hv-ok">달성 ' + new Date(S.meta.ach[a.id]).toLocaleDateString('ko-KR') + '</span>' : '') +
      '<div class="hv-row"><span class="k">조건</span>' + a.cond + '</div>' +
      (p && !ok ? '<div class="hv-row"><span class="k">진행</span>' + p + '</div>' : '') +
      '<div class="hv-row"><span class="k">보상</span><span>' + (a.gain && a.gain.length ? a.gain.map(a.kind === 'prog' ? glA(a) : (x) => x).join('<br>') : '없음') + (a.soon ? ' <span class="soon">준비 중</span>' : '') + '</span></div>';
  }
  hoverBox.hidden = false;
  const r = n.getBoundingClientRect(), bw = hoverBox.offsetWidth, bh = hoverBox.offsetHeight;
  let top = r.bottom + 6; if (top + bh > innerHeight - 8) top = r.top - bh - 6;
  hoverBox.style.left = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2)) + 'px'; hoverBox.style.top = top + 'px';
});
// 회사 안 업적 탭
function renderAchView() { const b = $('#achView'); b.innerHTML = achPageHTML(); drawSnake(b); }
// 타자 기록 (직접 친 코드 1개마다). auto = AI 안경이 친 것
function typedStat(len, ms, typo, auto) {
  if (exam) { if (typo) exam.typo = true; if (auto) exam.usedAuto = true; }
  if (auto) return;
  const st = S.meta.stat;
  if (len >= 20 && ms > 500) st.cpm = Math.max(st.cpm || 0, Math.round(len / ms * 60000));
  st.clean = typo ? 0 : (st.clean || 0) + 1; st.cleanBest = Math.max(st.cleanBest || 0, st.clean);
}
window.addEventListener('resize', () => { if (view === 'ach' && !$('#app').hidden) renderAchView(); if (deskWin && deskWin.k === 'ach' && !$('#dkWin').hidden) drawSnake($('#dkWinBody')); });

// ---------- ? 설명 (첫 매각 뒤 새 기능들) ----------
const HELP = {
  ach: ['업적', '조건을 채우면 달성돼요.', '<b>진행</b> 업적 보상은 <b>다음 회사부터</b> 적용돼요.', '<b>해커</b> 업적은 어려운 대신 <b>해커 스타</b>를 줘요. 라이브러리 레벨업에 써요.', '<b>히든</b> 업적은 달성하기 전까지 ???로 보여요.'],
  seed: ['시드 상점', '회사를 <b>매각</b>하면 시드를 받아요.', '시드로 산 강화는 <b>영구</b>라서 다음 회사부터 계속 적용돼요.', '처음엔 <b>핵심기술 한도</b>를 올리는 게 좋아요. 한도가 크면 매각 때 시드를 훨씬 많이 받아요.'],
  hack: ['해커톤', '규칙이 붙은 <b>챌린지용 임시 회사</b>예요.', '돈 0원, 실행파일부터 시작해요. <b>첫 회사와 같은 맨몸 상태</b>라서 업적·시드 상점·라이브러리·사내 도구가 모두 꺼져요.', '목표를 달성하면 클리어. 언제든 포기할 수 있어요.', '난이도 <b>쉬움·보통·어려움</b>에 따라 보상 라이브러리가 <b>노멀·레어·에픽</b>이에요.', '<b>해커 스타 뽑기</b>로 숨은 해커톤을 열 수 있어요.', '시드는 없고, 해커톤마다 1번만 클리어할 수 있어요.'],
  lib: ['라이브러리', '해커톤을 클리어하면 얻는 <b>영구 능력</b>이에요.', '<b>3칸</b>까지 장착하면 회사에서 켜져요. 해커톤 중엔 꺼져요.', '해커 업적으로 모은 <b>해커 스타</b>로 Lv5까지 올려요.', '등급 <b>노멀·레어·에픽</b>: 높을수록 효과가 독특한 대신 레벨업 스타가 조금 더 들어요.'],
  vault: ['핵심기술 저장함', '회사 도중 <b>매각 탭</b>에서 핵심기술을 넣어 두는 곳이에요.', '넣은 개수가 쌓이면 <b>사내 도구(자동화)</b>가 하나씩 열려요. 다음 회사부터 적용돼요.', '넣은 핵심기술은 <b>꺼낼 수 없지만</b> 매각해도 사라지지 않아요.', '대신 넣은 만큼 이번 매각 시드가 줄어요. (시드 = 핵심기술²)'],
  auto: ['사내 도구', '저장함에 핵심기술이 쌓일수록 열리는 <b>자동화</b>예요.', '켜 두면 1초마다 알아서 해 줘요. (보관·시험·고용·연구 등)', '해커톤 중엔 꺼져요.'],
  ai: ['AI 성장', '<b>AI 토큰</b>은 아이템 상점에서 사거나, 일하는 AI가 모아요. 강화창 아래 <b>수령하기</b>를 눌러야 들어와요.', 'AI마다 <b>토큰 수집</b> 수치가 있어요. 좋은 AI일수록 대체로 잘 모아요.', '스탯 1번 = 토큰 몇 개. <b>좋은 AI일수록 더 많이</b> 들어요.', '토큰 1개 = AI 종류 하나의 <b>속도·정확도·수입</b> 중 하나 +%. 종류마다 <b>10번</b>까지.', '버튼에 적힌 숫자가 <b>다음에 오를 양</b>이에요. 찍을 때마다 다시 정해지고, <b style="color:#ffd700">노란색</b>은 잭팟!', '돈을 내면 스탯을 <b>초기화</b>하고 토큰을 돌려받아요.', '토큰 ' + B.AI_GROW.gacha + '개로 <b>스킬 뽑기</b>. 스킬은 내 컴퓨터에서 일하는 AI에 붙여요.', '회사를 매각하면 초기화돼요. (시드 상점 <b>AI 연수원</b>으로 일부 유지)'],
  dc: ['데이터센터', '회사 안에서 <b>연산력</b>을 계속 채굴해요.', '연산력으로 <b>기술 추출</b>(개발권)과 <b>연구 성과</b>(연구 성공 시 핵심기술 +)를 사요.', '<b>GPU</b>는 보관본 언어로 꽂고, 하나마다 효과가 있어요.', '<b>풀가동</b>은 채굴 ×3 대신 전기세가 나가요.', '연산력·GPU는 매각하면 초기화돼요. (업적으로 일부 유지)'],
  sale: ['회사 매각', '회사를 팔고 <b>새 회사</b>를 시작해요.', '받는 시드 = <b>핵심기술² × 시드 배수</b>. 그래서 한도까지 모으고 파는 게 이득이에요.', '저장함에 넣은 핵심기술은 시드 계산에서 빠져요.'],
};
const DESK_HELP = { seed: 'seed', ach: 'ach', vault: 'vault', hack: 'hack', lib: 'lib', auto: 'auto' };
const helpBtn = (k) => '<button class="help-q" data-help="' + k + '" title="설명">?</button>';
const helpBox = document.createElement('div'); helpBox.className = 'help-pop'; helpBox.hidden = true; document.body.appendChild(helpBox);
function helpShow(btn, k) {
  const h = HELP[k]; if (!h) return;
  if (!helpBox.hidden && helpBox.dataset.k === k) { helpBox.hidden = true; return; }
  helpBox.dataset.k = k; const lc = h[0].charCodeAt(h[0].length - 1), jo = lc >= 0xAC00 && lc <= 0xD7A3 && (lc - 0xAC00) % 28 ? '이란' : '란';
  helpBox.innerHTML = '<b class="hp-t">' + h[0] + jo + '?</b>' + h.slice(1).map(t => '<p>' + t + '</p>').join('');
  helpBox.hidden = false; play('click');
  const r = btn.getBoundingClientRect(), bw = helpBox.offsetWidth, bh = helpBox.offsetHeight;
  let top = r.bottom + 8; if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 8);
  helpBox.style.left = Math.max(8, Math.min(innerWidth - bw - 8, r.right - bw)) + 'px'; helpBox.style.top = top + 'px';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-help]');
  if (b) { e.stopPropagation(); helpShow(b, b.dataset.help === 'desk' ? DESK_HELP[deskWin && deskWin.k] : b.dataset.help); return; }
  if (!e.target.closest('.help-pop')) helpBox.hidden = true;
}, true);
window.addEventListener('resize', () => { helpBox.hidden = true; });

// ---------- 해커톤 ----------
let hkSel = null;
function hackListHTML() {
  if (!achHas('sale1')) return '<div class="soon-box"><img src="' + DIMG('locked_3d') + '" alt=""><b>잠김</b><br>첫 매각 시 해금</div>';
  const done = B.HACKS.filter(h => hackWon(h.id)).length;
  if (!hkSel || !HACK_BY[hkSel]) hkSel = (B.HACKS.find(h => hackOpen(h) && !hackWon(h.id)) || B.HACKS[0]).id;
  // 왼쪽 목록: 열리는 매각 횟수마다 묶음
  let L = '<div class="hk-side"><div class="hk-sum"><span>해커톤</span><b>' + done + ' / ' + B.HACKS.length + ' 클리어</b></div>';
  for (const need of [...new Set(B.HACKS.map(h => h.need))]) {
    const g = B.HACKS.filter(h => h.need === need), on = need === 'gacha' ? gachaOpen() : achHas(need);
    L += '<div class="hk-grp"><i class="codicon codicon-chevron-down"></i>' + B.HACK_NEED[need] + (on ? '' : ' <span class="muted">· 잠김</span>') + '<span class="n">' + g.filter(h => hackWon(h.id)).length + '/' + g.length + '</span></div>';
    if (need === 'gacha') L += gachaRowHTML(g);
    for (const k of g) {
      const open = hackOpen(k), won_ = hackWon(k.id);
      L += '<div class="hk-row' + (k.id === hkSel ? ' sel' : '') + (open ? '' : ' lock') + '" data-hksel="' + k.id + '">' + tile(k.icon, open ? k.color : '#5a5a5a') +
        '<div class="hk-rt"><b>' + (open ? k.name : '???') + ' ' + diffChip(k) + '</b><span>' + (open ? k.rule : k.need === 'gacha' ? '뽑기로 해금' : B.HACK_NEED[k.need] + ' 시 해금') + '</span></div>' +
        (won_ ? medalIc(S.meta.hackDone[k.id].medal ?? medalOf(k, hackBest(k.id))) : open ? '' : '<i class="codicon codicon-lock"></i>') + '</div>';
    }
  }
  L += '</div>';
  // 오른쪽 자세히
  const k = HACK_BY[hkSel], open = hackOpen(k), won_ = hackWon(k.id);
  let D = '<div class="hk-main"><div class="hk-how1"><img src="assets/hx/light_bulb.png" alt=""><span><b>해커톤이란?</b> 규칙이 붙은 챌린지 · 클리어하면 <b>라이브러리</b> 획득</span>' + helpBtn('hack') + '</div><div class="hk-hero">' + tile(k.icon, open ? k.color : '#5a5a5a', true) + '<div class="hk-ht"><div class="hk-name">' + (open ? k.name : '???') + '</div>' +
    '<div class="hk-meta">' + diffChip(k) + ' 해커톤 · ' + (k.need === 'gacha' ? '해커 스타 뽑기로 해금' : B.HACK_NEED[k.need] + ' 시 해금') + (k.limit ? ' · 제한 시간 ' + (k.limit / 60) + '분' : '') + '</div>';
  if (!open) D += '<div class="hk-state lock"><i class="codicon codicon-lock"></i> ' + (k.need === 'gacha' ? '해커 스타 뽑기에서 나오면 해금' : B.HACK_NEED[k.need] + ' 업적 달성 시 해금') + '</div></div></div>';
  else if (won_) { const b = hackBest(k.id), m = S.meta.hackDone[k.id].medal ?? medalOf(k, b);
    D += '<div class="hk-state ok">' + medalIc(m, true) + ' 최고 기록 <b>' + fmtTime(b) + '</b></div><button class="btn" data-hack="' + k.id + '"><i class="codicon codicon-debug-restart"></i> 다시 도전 (기록 갱신)</button></div></div>'; }
  else D += '<button class="btn primary" data-hack="' + k.id + '"><i class="codicon codicon-debug-start"></i> 도전하기</button></div></div>';
  D += '<div class="hk-tabs"><span class="on">자세히</span></div>';
  if (open) {
    D += '<table class="hk-tbl">' +
      '<tr><th><i class="codicon codicon-warning"></i> 규칙</th><td class="rule">' + k.rule + '</td></tr>' +
      '<tr><th><i class="codicon codicon-target"></i> 목표</th><td>' + hackGoalText(k) + '</td></tr>' +
      '<tr><th><i class="codicon codicon-gift"></i> 보상</th><td class="rew">' + hackRewardHTML(k) + '</td></tr>' +
      '<tr><th><i class="codicon codicon-watch"></i> 메달</th><td class="hk-medals">' + medalT(k).map((t, i) => medalIc(i) + ' ' + fmtTime(t) + ' 안').join(' · ') + ' · ' + medalIc(2) + ' 클리어 <span class="muted">· 첫 금메달 ★1</span></td></tr></table>';
  } else D += '<p class="muted hk-lockmsg">잠김</p>';
  D += '</div>';
  return '<div class="hk-wrap">' + L + D + '</div>';
}
// 해커톤 보상: 라이브러리 네모 그림 + 이름 + Lv1 효과
function hackRewardHTML(k) {
  const L = HL_BY[k.lib];
  return '<div class="hk-rlib" style="--c:' + k.color + '">' + tile(k.icon, k.color, true) + '<div><b>라이브러리 ' + L.name + ' 획득 ' + rarChip(k) + '</b>' + (k.soon ? ' <span class="soon">' + (k.soon === true ? '준비 중' : k.soon + ' 준비 중') + '</span>' : '') +
    '<span class="hk-reff">Lv1 · ' + L.desc(L.vals[0], 1) + '</span></div></div>';
}
// ---------- 해커 스타 뽑기 ----------
const gachaOpen = () => achHas('hack1');
const gachaPool = () => B.HACKS.filter(h => h.need === 'gacha' && !(S.meta.hackGacha || []).includes(h.id));
const gachaCost = () => B.HACK_GACHA.base + B.HACK_GACHA.step * (S.meta.hackGacha || []).length;
function gachaRowHTML(g) {
  const left = gachaPool().length, c = gachaCost(), st = S.meta.stars || 0;
  if (!gachaOpen()) return '<div class="hk-gacha lock"><i class="codicon codicon-lock"></i> 해커톤 첫 우승 시 뽑기 열림</div>';
  return '<div class="hk-gacha"><img src="assets/hx/game_die.png" alt=""><div><b>해커톤 뽑기</b><span>남은 ' + left + '개 · 보유 ★' + st + '</span></div>' +
    (left ? '<button class="btn small primary" data-hkgacha' + (st < c ? ' disabled' : '') + '>★' + c + ' 뽑기</button>' : '<span class="own">다 뽑음</span>') + '</div>';
}
function hackGacha() {
  if (peek) { peekNo('해커톤 뽑기'); return; }
  const pool = gachaPool(), c = gachaCost();
  if (!pool.length || (S.meta.stars || 0) < c) return;
  S.meta.stars -= c; const pick = pool[Math.floor(Math.random() * pool.length)];
  (S.meta.hackGacha = S.meta.hackGacha || []).push(pick.id); save();
  log('해커톤 뽑기 (★' + c + ') → ' + pick.name + ' 해금', 'ok');
  const all = B.HACKS.filter(h => h.need === 'gacha');
  modal('해커톤 뽑기', '<div class="gacha-reel" id="gachaReel"></div><div class="gacha-res" id="gachaRes"></div>', [{ t: '보러 가기', primary: true, fn: () => { hkSel = pick.id; refreshDeskWin(); } }]);
  const reel = $('#gachaReel'), res = $('#gachaRes'), btn = document.querySelector('#modalBox .mf .btn'); btn.disabled = true;
  const face = (h) => tile(h.icon, h.color, true) + '<b>' + h.name + '</b>';
  let i = 0, wait = 50; play('click');
  const spin = () => {
    const h = wait > 260 ? pick : all[i++ % all.length]; reel.innerHTML = face(h); retrigger(reel, 'tick');
    if (wait > 260) { reel.classList.add('done'); play('success'); sparks(reel, 26, [pick.color, '#fff', '#ffd700']); btn.disabled = false;
      res.innerHTML = diffChip(pick) + ' <span>' + pick.rule + '</span><br><span class="muted">보상: 라이브러리 ' + HL_BY[pick.lib].name + ' ' + rarChip(pick) + '</span>'; return; }
    wait *= 1.16; setTimeout(spin, wait);
  };
  spin(); refreshDeskWin();
}
function askHack(id) {
  if (peek) { peekNo('해커톤 도전'); return; }
  const k = HACK_BY[id]; if (!k || !hackOpen(k) || deskBusy) return;
  const again = hackWon(id), [mg, ms] = medalT(k);
  modal('해커톤: ' + k.name,
    '<div class="hk-line rule"><span class="k">규칙</span>' + k.rule + '</div><div class="hk-line"><span class="k">목표</span>' + hackGoalText(k) + '</div>' + (again ? '<div class="hk-line"><span class="k">기록</span>최고 ' + fmtTime(hackBest(id)) + ' ' + medalIc(medalOf(k, hackBest(id))) + ' <span class="muted">· 금 ' + fmtTime(mg) + ' · 은 ' + fmtTime(ms) + '</span></div>' : '<div class="hk-line rew"><span class="k">보상</span>' + hackRewardHTML(k) + '</div>') +
    '<p class="muted" style="margin:12px 0 0">돈 0원 · 실행파일부터 시작하는 임시 회사<br><b>첫 회사와 같은 상태</b> · 업적·시드 상점·라이브러리·사내 도구 모두 꺼짐<br>시드 없음</p>',
    [{ t: '취소' }, { t: again ? '다시 도전' : '도전', primary: true, fn: () => startRun('hack', k) }]);
}
function renderHackBar() {
  const bar = $('#hackBar'), k = HK(); bar.hidden = !k || S.desk;
  if (bar.hidden) return;
  const left = k.limit ? Math.max(0, k.limit - S.coT) : 0;
  setHTML(bar, '<i class="codicon codicon-shield"></i><b>해커톤 · ' + k.name + '</b><span class="hb-sep"></span><span><span class="k">규칙</span> ' + k.rule + '</span><span class="hb-sep"></span><span><span class="k">목표</span> ' + hackGoalText(k) + ' <span class="muted">(' + hackProgress(k) + ')</span></span>' +
    (k.limit ? '<span class="hb-sep"></span><span class="hb-time' + (left < 60 ? ' low' : '') + '"><i class="codicon codicon-watch"></i> ' + Math.floor(left / 60) + ':' + String(Math.floor(left % 60)).padStart(2, '0') + '</span>' : '') +
    hxBarInfo() + '<span class="spacer"></span><button class="btn small" data-hb="quit">포기</button>');
}
$('#hackBar').addEventListener('click', e => { if (e.target.closest('[data-hb=quit]')) modal('해커톤 포기', '바탕화면으로 복귀 · 보상 없음', [{ t: '계속하기' }, { t: '포기', danger: true, fn: () => hackEnd(false, '포기') }]); });
function hackTick() {
  const k = HK(); if (!k || S.desk || deskBusy || busy) return;
  if (hackGoalMet(k)) { hackEnd(true); return; }
  if (k.limit && S.coT >= k.limit) hackEnd(false, '시간 초과');
}
function hackEnd(win, why) {
  const k = HK(); if (!k) return;
  const t = Math.floor(S.coT);
  if (win) {
    const prev = S.meta.hackDone[k.id], pb = prev ? prev.best ?? prev.time : null, m = medalOf(k, t);
    S.meta.hackDone[k.id] = { date: prev ? prev.date : Date.now(), time: prev ? prev.time : t, best: pb == null ? t : Math.min(pb, t), medal: Math.min(prev && prev.medal != null ? prev.medal : 2, m) };
    if (m === 0 && !(prev && prev.gold)) { S.meta.hackDone[k.id].gold = 1; S.meta.stars = (S.meta.stars || 0) + 1; log('금메달 첫 달성 · 해커 스타 ★1', 'ok'); }
    else if (prev && prev.gold) S.meta.hackDone[k.id].gold = 1;
    if (Object.values(S.meta.hackDone).filter(d => d.medal === 0).length >= 5) flag('gold5');
    if (prev) {
      log('해커톤 ' + k.name + ' 기록 ' + fmtTime(t) + ' (' + MEDAL[m].n + ')' + (pb != null && t < pb ? ' · 최고 기록 갱신! (' + fmtTime(pb) + ' → ' + fmtTime(t) + ')' : ' · 최고 ' + fmtTime(pb)), 'ok');
      leaveRun(); S.hack = null; hxClose(); save();
      toDesktop('hack', '해커톤 · ' + k.name, () => { toast((pb != null && t < pb ? '최고 기록 갱신! ' : '클리어 ') + fmtTime(t) + ' · ' + MEDAL[m].n + '메달'); if (deskWin == null) deskOpen('hack'); });
      return;
    }
    S.meta.hacks = Object.keys(S.meta.hackDone).length;
    if (!S.meta.libOn.length) flag('barehack');
    if (!S.meta.libLv[k.lib]) { S.meta.libLv[k.lib] = 1; if (S.meta.libOn.length < B.HLIB_SLOTS) { S.meta.libOn.push(k.lib); xp('e_lib'); } }
    if (k.limit && t <= k.limit / 2) flag('hackfast');
    log('해커톤 클리어: ' + k.name + ' (' + fmtTime(t) + ') → ' + k.reward, 'ok');
    achQ.unshift({ kind: 'hack', a: Object.assign({}, k, { gain: k.gain }) });
  } else log('해커톤 ' + k.name + ' 끝: ' + why, 'bad');
  leaveRun(); S.hack = null; hxClose(); save();
  const go = () => toDesktop('hack', '해커톤 · ' + k.name, () => {
    if (!win) toast('해커톤 실패 (' + why + ') · 재도전 가능', true);
    if (deskWin == null) deskOpen('hack');
  });
  if (win) { fxNext(); whenFxIdle(go); } else go();
}

// ---------- AI 성장: 토큰 · 스탯 · 스킬 ----------
const SK_BY = Object.fromEntries(B.SKILLS.map(k => [k.id, k]));
const AG = B.AI_GROW;
function agRoll() {
  const R = AG.rolls.map(([v, w]) => [v, v === AG.jack && achHas('tok10') ? w * 2 : w]), tot = R.reduce((a, x) => a + x[1], 0);
  let r = Math.random() * tot; for (const [v, w] of R) if ((r -= w) < 0) return v; return R[0][0];
}
function agOf(id) {
  S.aiSt = S.aiSt || {};
  const g = S.aiSt[id] || (S.aiSt[id] = { log: [] });
  g.next = g.next || {}; for (const k in AG.stats) if (!g.next[k]) g.next[k] = agRoll();
  return g;
}
const agSum = (id, k) => { const g = S.aiSt && S.aiSt[id]; return g ? g.log.reduce((a, x) => a + (x[0] === k ? x[1] : 0), 0) : 0; };
const tokOf = (id) => B.AI_TOK[id] || [3, 2];
const agCost = (id) => tokOf(id)[1];
const tokHave = () => { if (S.aiTok) { S.tok = (S.tok || 0) + Object.values(S.aiTok).reduce((a, b) => a + b, 0); delete S.aiTok; } return S.tok || 0; };
const tokPrice = (k) => Math.max(AG.tokMin, Math.round(B.enhanceCost(Math.max(S.lvl, 1)) * AG.tokMult)) * (1 + AG.tokStep * ((S.tokBuy || 0) + (k || 0)));
const tokPriceN = (n) => { let t = 0; for (let i = 0; i < n; i++) t += tokPrice(i); return Math.round(t); };
const skCost = () => achHas('legend') ? AG.gachaCheap : AG.gacha;
// 코드 1개 완성할 때마다 쌓이는 토큰 (수령해야 들어옴)
const tokRate = (s) => { const a = aiById[s.ai]; return a ? tokOf(a.id)[0] / 100 * (1 + agSum(a.id, 'tok') / 100) * (s.sk === 'collector' ? 3 : 1) : 0; };
function tokGet(n) {
  tokHave(); S.tok += n;
  if (!S.meta.tips.tok) { S.meta.tips.tok = 1;
    tipLater([{ view: 'hire', el: '.ag-tg', text: '<b>AI 토큰</b>으로 AI 스탯을 올려요.<br><b>스탯</b> 버튼을 누르면 펼쳐져요. 좋은 AI일수록 1번에 토큰이 많이 들어요.<br>버튼 숫자 = <b>다음에 오를 양</b>, <b style="color:#ffd700">노란색</b>은 잭팟!' },
      { view: 'hire', el: '#tabSkill', text: '<b>AI 스킬</b> 창에서 토큰 ' + skCost() + '개로 <b>스킬 뽑기</b>를 해요.<br>스킬은 <b>내 컴퓨터</b>에서 일하는 AI에 붙여요.' }]); }
  if (view === 'hire') renderHire();
}
function tokMade() {
  if (view === 'forge') flyTo($('#fIcon'), $('#tokCol .tok-ic'), TOK_SVG);
  if (!S.meta.tips.tokCol) { S.meta.tips.tokCol = 1; tipLater([{ view: 'forge', el: '#tokCol', text: '일하는 AI가 <b>AI 토큰</b>을 모았어요!<br><b>수령하기</b>를 눌러야 들어와요.' }]); }
}
function tokClaim() {
  const n = Math.floor(S.tokPend || 0); if (n < 1) return;
  S.tokPend -= n; const from = $('#tokCol .tok-ic'), to = document.querySelector('#activity [data-view=hire]');
  for (let i = 0; i < Math.min(n, 6); i++) setTimeout(() => flyTo(from, to, TOK_SVG), i * 70);
  tokGet(n); play('buy'); toast('AI 토큰 +' + n + ' (보유 ' + tokHave() + ')'); log('AI 토큰 수령 +' + n, 'ok'); save(); renderAll();
}
function tokColRender() {
  const el = $('#tokCol'); if (!el) return;
  const pend = S.tokPend || 0, n = Math.floor(pend), working = !hackRule('hand') && seats().some(x => x.ai && !x.sleep);
  el.hidden = !working && n < 1;
  if (el.hidden) return;
  const html = '<span class="tok-ic">' + TOK_SVG + '</span><span class="tok-t">AI 토큰 수집 <b>' + n + '개</b><span class="tok-bar"><i style="width:' + Math.round((pend - n) * 100) + '%"></i></span></span><span class="muted">보유 ' + tokHave() + '</span>' +
    '<button class="btn small primary" id="btnTokClaim"' + (n < 1 ? ' disabled' : '') + '>수령하기</button>';
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
}
function agUse(id, k, btn) {
  const g = agOf(id), c = agCost(id); if (tokHave() < c || g.log.length >= AG.max) return;
  S.tok -= c; const v = g.next[k], jack = v >= AG.jack; g.log.push([k, v]); g.next[k] = agRoll(); xp('e_tok');
  S.co.jackRun = jack ? (S.co.jackRun || 0) + 1 : 0; if (S.co.jackRun >= 3) flag('jack3');
  if (g.log.length >= AG.max) { flag('tok10'); const full = Object.values(S.aiSt).filter(x => x.log.length >= AG.max).length; if (full >= 3) flag('elite'); }
  log(aiById[id].name + ' ' + AG.stats[k] + ' +' + v + '%' + (jack ? ' (잭팟!)' : ''), jack ? 'warn' : 'ok');
  play(jack ? 'success' : 'buy'); if (btn) sparks(btn, jack ? 26 : 10, jack ? ['#ffd700', '#fff', '#ffb000'] : ['#4fc1ff', '#fff']);
  if (jack) toast('잭팟! ' + aiById[id].name + ' ' + AG.stats[k] + ' +' + v + '%');
  save(); renderAll(); achCheck();
}
function agReset(id) {
  const g = agOf(id), a = aiById[id], c = hirePrice(a) * AG.resetMult; if (!g.log.length || S.money < c) return;
  const back = g.log.length * agCost(id);
  modal(a.name + ' 스탯 초기화', '스탯 ' + g.log.length + '번을 지우고 AI 토큰 ' + back + '개를 돌려받아요.<br>비용 <b>' + won(c) + '</b>', [{ t: '취소' }, { t: '초기화', danger: true, fn: () => {
    if (S.money < c) return; S.money -= c; tokGet(back); g.log = []; log(a.name + ' 스탯 초기화 (-' + won(c) + ')', 'warn'); play('click'); save(); renderAll(); } }]);
}
function agHTML(a) {
  const g = agOf(a.id), n = g.log.length, c = agCost(a.id), t = tokHave(), full = n >= AG.max;
  const btn = (k) => { const v = g.next[k], jack = v >= AG.jack, cur = agSum(a.id, k);
    return '<button class="ag-b' + (jack ? ' jack' : '') + '" data-ag="' + a.id + '" data-agk="' + k + '"' + (t < c || full ? ' disabled' : '') + '><span>' + AG.stats[k] + (cur ? ' <i>+' + cur + '%</i>' : '') + '</span><b>+' + v + '%</b></button>'; };
  return '<div class="ag"><div class="ag-l"><span class="ag-tok">' + TOK_SVG + ' 1번에 <b>' + c + '개</b> <span class="muted">보유 ' + t + '</span></span><span class="ag-pips">' + Array.from({ length: AG.max }, (_, i) => '<i class="' + (i < n ? (g.log[i][1] >= AG.jack ? 'j' : 'on') : '') + '"></i>').join('') + '</span><span class="muted">' + n + '/' + AG.max + '</span></div>' +
    '<div class="ag-btns">' + Object.keys(AG.stats).map(btn).join('') + '</div>' +
    (n ? '<button class="btn small ag-reset" data-agreset="' + a.id + '" title="토큰을 돌려받아요">초기화 ' + won(hirePrice(a) * AG.resetMult) + '</button>' : '') + '</div>';
}
// 스킬 뽑기
function skRoll() {
  const tot = Object.values(B.SKILL_RAR).reduce((a, r) => a + r.p, 0); let r = Math.random() * tot, rar = 1;
  for (const k in B.SKILL_RAR) if ((r -= B.SKILL_RAR[k].p) < 0) { rar = +k; break; }
  const pool = B.SKILLS.filter(x => x.rar === rar); return pool[Math.floor(Math.random() * pool.length)];
}
function skDraw(times) {
  times = times || 1; const c = skCost() * times; if (tokHave() < c) return;
  S.tok -= c; S.skInv = S.skInv || {};
  const got = [];
  for (let i = 0; i < times; i++) { const k = skRoll(); got.push(k); S.skInv[k.id] = (S.skInv[k.id] || 0) + 1; if (k.rar === 3) flag('legend'); }
  S.meta.stat.skDraw = (S.meta.stat.skDraw || 0) + times; xp('e_skill'); if (S.meta.stat.skDraw >= 10) flag('skill10');
  const top = Math.max(...got.map(k => k.rar)), card = (k) => { const R = B.SKILL_RAR[k.rar]; return '<div class="sk-res r' + k.rar + '" style="--c:' + R.color + '">' + tile(k.icon, R.color, true) + '<span class="sk-rar">' + R.name + '</span><b>' + k.name + '</b><span>' + k.desc + '</span></div>'; };
  log('스킬 뽑기 ' + times + '회 → ' + got.map(k => k.name).join(', '), top === 3 ? 'warn' : 'ok');
  modal(times > 1 ? '스킬 뽑기 ' + times + '회' : '스킬 뽑기', times > 1 ? '<div class="sk-res10">' + got.map((k, i) => '<div class="sk-mini r' + k.rar + '" style="--c:' + B.SKILL_RAR[k.rar].color + ';animation-delay:' + i * 60 + 'ms">' + tile(k.icon, B.SKILL_RAR[k.rar].color) + '<b>' + k.name + '</b><span>' + B.SKILL_RAR[k.rar].name + '</span></div>').join('') + '</div>' : card(got[0]), [{ t: '확인', primary: true }]);
  const box = document.querySelector('.sk-res, .sk-res10'); play(top === 3 ? 'success' : 'buy'); if (box) sparks(box, top === 3 ? 40 : 16, top === 3 ? ['#ffd700', '#fff', '#ffb000'] : [B.SKILL_RAR[top].color, '#fff']);
  if (!S.meta.tips.skill) { S.meta.tips.skill = 1; tipLater([{ view: 'pc', el: '.sk-add', text: '뽑은 스킬은 여기 <b>+ 스킬</b>로<br>일하는 AI 자리에 붙여요. 빼면 다시 돌아와요.' }]); }
  save(); renderAll(); achCheck();
}
let hireSub = 'shop';
const agOpen = {};
const agShow = (a) => !a.forge && !hackRule('hand') && (aiOwned(a.id) || (S.aiSt && S.aiSt[a.id] && S.aiSt[a.id].log.length));
// AI 스킬 창: 왼쪽 뽑기 · 오른쪽 스킬 도감(가진 개수 / 붙인 개수)
function skillPageHTML() {
  const inv = S.skInv || {}, c = skCost(), t = tokHave(), R = B.SKILL_RAR;
  const on = {}; seats().forEach(x => { if (x.sk) on[x.sk] = (on[x.sk] || 0) + 1; });
  const kinds = B.SKILLS.filter(k => inv[k.id] > 0 || on[k.id]).length;
  const odds = '<div class="skp-odds">' + Object.values(R).map(r => '<i style="flex:' + r.p + ';background:' + r.color + '"></i>').join('') + '</div><div class="skp-oddl">' + Object.values(R).map(r => '<span><b style="color:' + r.color + '">' + r.name + '</b> ' + r.p + '%</span>').join('') + '</div>';
  const left = '<div class="skp-gacha"><div class="skp-tok"><span class="skp-tokic">' + TOK_SVG + '</span><div><small>보유 AI 토큰</small><b>' + t.toLocaleString('ko-KR') + '</b></div></div>' +
    '<button class="skp-btn" id="skGacha" data-n="1"' + (t < c ? ' disabled' : '') + '><b>1회 뽑기</b><span>' + TOK_SVG + ' ' + c + '</span></button>' +
    '<button class="skp-btn ten" id="skGacha10" data-n="10"' + (t < c * 10 ? ' disabled' : '') + '><b>10회 뽑기</b><span>' + TOK_SVG + ' ' + c * 10 + '</span></button>' +
    odds + '<p class="skp-note">같은 스킬도 또 나와요. 내 컴퓨터에서 일하는 AI 자리에 붙여요.</p></div>';
  const card = (k) => { const r = R[k.rar], n = inv[k.id] || 0, o = on[k.id] || 0, has = n + o > 0;
    return '<div class="skc' + (has ? '' : ' none') + '" style="--c:' + r.color + '">' + tile(k.icon, r.color) + '<div class="skc-b"><b>' + k.name + '</b><small>' + k.desc + '</small></div>' +
      '<div class="skc-n">' + (has ? '<b>' + n + '</b><small>' + (o ? '붙임 ' + o : '보유') + '</small>' : '<small>없음</small>') + '</div></div>'; };
  const right = '<div class="skp-dex"><div class="skp-dh"><b>스킬 도감</b><span class="muted">' + kinds + ' / ' + B.SKILLS.length + '종 · 붙인 스킬 ' + Object.values(on).reduce((a, b) => a + b, 0) + '개</span></div>' +
    [3, 2, 1].map(rr => '<div class="skp-rar" style="--c:' + R[rr].color + '"><span>' + R[rr].name + '</span></div><div class="skp-grid">' + B.SKILLS.filter(k => k.rar === rr).map(card).join('') + '</div>').join('') + '</div>';
  return '<div class="skp2">' + left + right + '</div>';
}
function skChip(x) {
  if (x.sk && SK_BY[x.sk]) { const k = SK_BY[x.sk], R = B.SKILL_RAR[k.rar]; return '<span class="sk-on" style="--c:' + R.color + '" title="' + k.desc + '"><i class="codicon codicon-' + k.icon + '"></i>' + k.name + '<button data-skoff="' + x.id + '" title="스킬 빼기">×</button></span>'; }
  return Object.values(S.skInv || {}).some(n => n > 0) ? '<button class="sk-add" data-skadd="' + x.id + '">+ 스킬</button>' : '';
}
function skOff(x) { if (!x || !x.sk) return; S.skInv = S.skInv || {}; S.skInv[x.sk] = (S.skInv[x.sk] || 0) + 1; x.sk = null; x.skT = 0; }
function skPick(seatId) {
  const x = seats().find(o => String(o.id) === String(seatId)); if (!x) return;
  const inv = S.skInv || {}, own = B.SKILLS.filter(k => inv[k.id] > 0);
  modal('스킬 붙이기 · ' + aiById[x.ai].name, '<div class="sk-pick">' + own.map(k => { const R = B.SKILL_RAR[k.rar]; return '<button class="sk-it" data-skput="' + k.id + '" style="--c:' + R.color + '">' + tile(k.icon, R.color) + '<span><b>' + k.name + '</b><small>' + k.desc + '</small></span><em>×' + inv[k.id] + '</em></button>'; }).join('') + '</div>', [{ t: '취소' }]);
  document.querySelectorAll('[data-skput]').forEach(b => b.onclick = () => { const id = b.dataset.skput; if (!(inv[id] > 0)) return; skOff(x); S.skInv[id]--; x.sk = id; x.skT = 0; closeModal(); play('buy'); log(aiById[x.ai].name + '에게 스킬 ' + SK_BY[id].name, 'ok'); save(); renderAll(); });
}
function shopTokRow(list) {
  const el = document.createElement('div'); el.className = 'item'; el.id = 'tokItem';
  el.innerHTML = tile('tok', '#4fc1ff') + '<div class="body"><div class="t">AI 토큰 <span class="muted">보유 ' + tokHave() + '</span></div><div class="d">AI 스탯 올리기 · 스킬 뽑기 · 살수록 조금씩 비싸짐</div></div>';
  [1, 10, 100].forEach(n => { const pr = tokPriceN(n), b = document.createElement('button'); b.className = 'btn'; b.dataset.price = pr; b.textContent = n + '개 ' + won(pr); b.disabled = S.money < pr;
    b.onclick = () => { const q = tokPriceN(n); if (S.money < q) return; S.money -= q; S.tokBuy = (S.tokBuy || 0) + n; play('buy'); toast('AI 토큰 +' + n + ' (보유 ' + (tokHave() + n) + ')'); tokGet(n); save(); renderAll(); };
    el.appendChild(b); });
  list.appendChild(el);
}
let shopTokSel = null;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ag]'); if (b) { agUse(b.dataset.ag, b.dataset.agk, b); return; }
  const r = e.target.closest('[data-agreset]'); if (r) { agReset(r.dataset.agreset); return; }
  const tg = e.target.closest('[data-agtg]'); if (tg) { agOpen[tg.dataset.agtg] = !agOpen[tg.dataset.agtg]; play('click'); renderHire(); return; }
  const hs = e.target.closest('[data-hsub]'); if (hs) { if (hireSub !== hs.dataset.hsub) { hireSub = hs.dataset.hsub; play('click'); renderHire(); tutEvent('hsub:' + hireSub); } return; }
  const es = e.target.closest('[data-esub]'); if (es) { examSub = es.dataset.esub; play('click'); renderExam(); return; }
  const gb = e.target.closest('#skGacha, #skGacha10'); if (gb) { if (!gb.disabled) skDraw(+gb.dataset.n); return; }
  if (e.target.closest('#btnTokClaim')) { tokClaim(); return; }
  const a = e.target.closest('[data-skadd]'); if (a) { e.stopPropagation(); skPick(a.dataset.skadd); return; }
  const o = e.target.closest('[data-skoff]'); if (o) { e.stopPropagation(); const x = seats().find(q => String(q.id) === o.dataset.skoff); if (x) { skOff(x); play('click'); save(); renderAll(); } }
}, true);

// ---------- 해커톤 이벤트: 그 해커톤에서만 나오는 새 요소 + 라이브러리(착한 버전) ----------
// 상태는 S.hx (회사마다 새로). 강화창(#forgeCard) 위에 그림을 얹어서 보여줌
const hxS = () => S.hx || (S.hx = {});
let slotSpin = false;
const rnd = (a, b) => a + Math.random() * (b - a);
const HX = {
  cat: { first: 15, gap: [25, 45], pets: 4, wait: 15, spill: 0.15 },
  grumpy: { rate: 2.4, fail: 6, boom: 15, calm: 6, cd: 0.3, after: 30 },
  heat: { add: 10, decay: 2, fan: 12, after: 50, libAdd: 7, libDecay: 3, cool: 10 },
  hacker: { first: 25, gap: [30, 50], limit: 14, libLimit: 16 },
  standup: { first: 30, gap: [50, 80], limit: 10, stop: 10 },
  outsrc: { first: 10, gap: [30, 50], limit: [40, 60], rep: 3, max: 2, pay: 4, libGap: 180, libLimit: 60 },
  spaghetti: { p: 0.3 },
  chaos: { every: 1.5 },
  rival: { gap: [40, 58], spam: 15, spamCd: 25, steal: 4 },
  blackout: { first: 30, gap: [40, 60], len: 12, p: 15, libGap: 240, libLen: 15 },
};
// 출렁이는 확률 (랜덤 배포 / Chaos)
function chaosP() { const h = S.hx; return h && (hackRule('chaos') || hlOn('chaoslib')) ? h.chaos || 0 : 0; }
// 정전 / UPS: 정전 중 강화 성공 보너스
function darkP() { const h = S.hx; if (!h || !(h.dark > 0)) return 0; return hackRule('blackout') ? HX.blackout.p : hlOn('ups') ? hlib('ups') : 0; }
const aiFrozen = () => !!(S.hx && (S.hx.aiStop > 0 || (S.hx.dark > 0 && hackRule('blackout')) || (S.hx.frz && hackRule('potato'))));
const sleepP = () => hackRule('timer12') && S.hx && S.hx.coffee != null && S.hx.coffee <= 0 ? 15 : 0;
const bugD = () => hackRule('bugbomb') && S.hx && S.hx.bugs ? 3 * S.hx.bugs.length : 0;
const comboMul = () => hackRule('hand') && S.hx ? 1 + 0.25 * (S.hx.combo || 0) : 1;
const srvUp = () => (S.hx && S.hx.srv ? S.hx.srv.filter(Boolean).length : 3);
HX.old = { frz: [25, 40], frzLen: 12, kicks: 8, coffee: 90, srv: [15, 25], srvHits: 3, bug: [4, 7], bugMax: 8, look: [3, 6], turn: 0.8, see: [1.5, 2.5] };
const heatOn = () => hackRule('heat') || hlOn('oclock');
// 서버 온도 보너스 %p: 해커톤은 5도마다 +1 (최대 +20), 오버클럭은 온도 비례로 최대 Lv 값
function heatP() { if (!heatOn()) return 0; const h = hxS(); if (h.cool > 0) return 0; const t = Math.min(100, h.heat || 0); return hackRule('heat') ? Math.floor(t / 5) : Math.floor(t / 100 * hlib('oclock')); }
const hxBox = document.createElement('div'); hxBox.id = 'hxLayer';
hxBox.innerHTML = '<div class="hx-cat" id="hxCat" hidden><img src="assets/hx/cat.png" alt="고양이" draggable="false"><span class="hx-tag" id="hxCatT"></span></div>' +
  '<div class="hx-col l"><div class="hx-sim" id="hxSim" hidden><div class="hx-face"><img id="hxSimImg" alt="심심이" draggable="false"><i class="hx-fill" id="hxSimFill"></i></div><span class="hx-tag" id="hxSimT"></span></div>' +
  '<div class="hx-therm" id="hxTherm" hidden title="클릭 = 냉각팬"><img src="assets/hx/thermometer.png" alt=""><div class="ht-bar"><i id="hxHeat"></i><b class="ht-mark"></b></div><span class="hx-tag" id="hxHeatT"></span><span class="ht-fan"><i class="codicon codicon-sync"></i> 냉각팬</span></div>' +
  '<div class="hx-coffee" id="hxCoffee" hidden><img src="assets/hx/hot_beverage.png" alt=""><div class="ht-bar h"><i id="hxCoffeeV"></i></div><span class="hx-tag" id="hxCoffeeT"></span></div>' +
  '<div class="hx-srv" id="hxSrv" hidden></div>' +
  '<div class="hx-dice" id="hxDice" hidden><img src="assets/hx/game_die.png" alt=""><b id="hxDiceV"></b><span class="hx-tag">성공 확률 출렁임</span></div></div>' +
  '<div class="hx-col r"><div class="hx-slot" id="hxSlot" hidden><div class="hs-top"><img src="assets/hx/slot_machine.png" alt=""><b id="hxSlotT">슬롯머신</b></div><div class="hs-reels"><i></i><i></i><i></i></div><button class="btn small primary" id="hxLever">레버 당기기</button><div class="hs-pay"><span><i class="codicon codicon-arrow-up"></i>×2 +1</span><span><i class="codicon codicon-arrow-up"></i>×3 +2</span><span><i class="codicon codicon-star-full"></i>×3 잭팟</span><span class="bad"><i class="codicon codicon-flame"></i>×2 파괴</span></div></div>' +
  '<div class="hx-usb" id="hxUsb" hidden></div><div class="hx-rival" id="hxRival" hidden></div><div class="hx-orders" id="hxOrders" hidden></div><div class="hx-spy" id="hxSpy" hidden><img src="assets/hx/detective.png" alt=""><b>기술 유출 현장!</b><span id="hxSpyT"></span></div><button class="btn small hx-tangle" id="hxTangleBtn" hidden><img src="assets/hx/spaghetti.png" alt=""> 스파게티 발견 · 풀기</button></div>' +
  '<div class="hx-puzzle" id="hxPuzzle" hidden></div><div class="hx-bugs" id="hxBugs"></div>';
$('#forgeCard').appendChild(hxBox);
let hxAcc = 0;
function hxTick(dt) {
  if (S.desk || !$('#lobby').hidden) return;
  if ((hxAcc += dt) < 0.2) return;
  const d = hxAcc; hxAcc = 0;
  const h = hxS(), t = S.coT;
  // 사무실 고양이
  if (hackRule('cat')) {
    if (h.catNext == null) h.catNext = t + HX.cat.first;
    if (!h.cat && t >= h.catNext) { h.cat = { at: t, pets: 0 }; log('고양이가 들어와서 강화 버튼 위에 앉았어요. 쓰다듬어서 비키게 하기', 'warn'); if (view !== 'forge') toast('강화창에 고양이가 왔어요!', true); }
    if (h.cat && t - h.cat.at >= HX.cat.wait) {
      const lost = Math.floor(S.money * HX.cat.spill); S.money -= lost;
      log('고양이가 심심해서 커피를 쏟았어요. 돈 -' + won(lost), 'bad'); toast('고양이가 커피를 쏟았어요 · -' + won(lost), true); play('fail'); catGo();
    }
  } else if (hlOn('catlib') && !h.nap) {
    if (h.napNext == null) h.napNext = t + hlib('catlib') * 60;
    if (t >= h.napNext) { h.nap = true; log('고양이 집사: 고양이가 강화창에 와서 낮잠. 자는 동안 파괴 1번을 막아 줘요', 'p'); }
  }
  // 심술난 심심이: 화가 아래부터 빨갛게 참
  if (hackRule('grumpy')) {
    h.anger = Math.min(100, (h.anger || 0) + HX.grumpy.rate * d);
    if (h.anger >= 100) grumpyBlow();
  } else if (hlOn('kindsim') && !h.gift) {
    h.joy = Math.min(100, (h.joy || 0) + 100 / (hlib('kindsim') * 60) * d);
    if (h.joy >= 100) { h.gift = true; log('친절한 심심이: 선물이 준비됐어요. 강화창 심심이 클릭!', 'p'); }
  }
  // 서버 온도: 천천히 식음
  if (heatOn()) {
    if (h.cool > 0) h.cool = Math.max(0, h.cool - d);
    h.heat = Math.max(0, (h.heat || 0) - (hackRule('heat') ? HX.heat.decay : HX.heat.libDecay) * d);
  }
  // 카지노: 가끔 공짜 레버
  if (!hackRule('slot') && hlOn('casino') && !h.lever) {
    if (h.leverNext == null) h.leverNext = t + hlib('casino') * 60;
    if (t >= h.leverNext) { h.lever = true; log('카지노: 강화창에 공짜 슬롯 레버가 생겼어요', 'p'); }
  }
  // 해커 침입
  const hk = hackRule('hacker'), fw = !hk && hlOn('firewall');
  if ((hk || fw) && !h.hk) {
    if (h.hkNext == null) h.hkNext = t + (hk ? HX.hacker.first : hlib('firewall') * 60);
    if (t >= h.hkNext) { if (exam || !$('#modal').hidden || !$('#tutBubble').hidden) h.hkNext = t + 5; else hackerIn(); }
  }
  if (h.hk) hackerTick();
  // 스탠드업 미팅 / 회의록
  const su = hackRule('standup'), mn = !su && hlOn('minutes');
  if (h.aiStop > 0) h.aiStop = Math.max(0, h.aiStop - d);
  if ((su || mn) && !h.quiz && !h.hk) {
    if (h.qNext == null) h.qNext = t + (su ? HX.standup.first : hlib('minutes') * 60);
    if (t >= h.qNext) { if (exam || !$('#modal').hidden || !$('#tutBubble').hidden) h.qNext = t + 5; else quizIn(); }
  }
  if (h.quiz) { h.quiz.left -= d; const b = $('#qzBar'); if (b) b.style.width = Math.max(0, h.quiz.left / HX.standup.limit * 100) + '%'; if (h.quiz.left <= 0) quizOut(-1); }
  // 외주 주문
  const os = hackRule('outsrc'), gg = !os && hlOn('gig');
  if (os || gg) {
    h.orders = h.orders || []; if (os && h.rep == null) h.rep = HX.outsrc.rep;
    if (h.oNext == null) h.oNext = t + (os ? HX.outsrc.first : HX.outsrc.libGap);
    if (t >= h.oNext && h.orders.length < (os ? HX.outsrc.max : 1)) { orderNew(gg); h.oNext = t + (os ? rnd(...HX.outsrc.gap) : HX.outsrc.libGap); }
    for (const o of h.orders.slice()) { o.left -= d; if (o.left <= 0) orderMiss(o); }
  }
  // 리팩터링: 가끔 스파게티 발견
  if (!hackRule('spaghetti') && hlOn('refactor') && !h.tangleOpt && !h.sure) {
    if (h.tNext == null) h.tNext = t + hlib('refactor') * 60;
    if (t >= h.tNext) { h.tangleOpt = true; log('리팩터링: 스파게티 코드 발견! 풀면 다음 강화 확정 성공', 'p'); }
  }
  // 랜덤 배포 / Chaos: 확률이 출렁임
  if (hackRule('chaos') || hlOn('chaoslib')) {
    if ((h.chaosT = (h.chaosT || 0) - d) <= 0) {
      h.chaosT = HX.chaos.every;
      h.chaos = hackRule('chaos') ? Math.round(rnd(-20, 20)) : Math.round(rnd(0, hlib('chaoslib')));
      if (view === 'forge' && !busy) renderForge();
    }
  }
  // 경쟁사
  if (hackRule('rival')) rivalTick(d, t);
  else if (hlOn('spy')) {
    if (h.spy) { h.spy.left -= d; if (h.spy.left <= 0) { h.spy = null; h.spyNext = t + hlib('spy') * 60; log('산업 스파이: 놓쳤어요', 'dim'); } }
    else { if (h.spyNext == null) h.spyNext = t + hlib('spy') * 60; if (t >= h.spyNext) { h.spy = { left: 8 }; log('산업 스파이: 기술 유출 현장! 강화창에서 클릭해서 잡기', 'p'); } }
  }
  // ---- 기존 해커톤 새 요소 ----
  const O = HX.old;
  if (hackRule('potato')) {
    if (h.frz) { h.frz.left -= d; if (h.frz.left <= 0) frzEnd('기다렸더니 겨우 돌아왔어요'); }
    else { if (h.frzNext == null) h.frzNext = t + rnd(...O.frz); if (t >= h.frzNext && !exam) frzStart(); }
  }
  if (hackRule('timer12')) {
    if (h.coffee == null) h.coffee = 100;
    const was = h.coffee > 0; h.coffee = Math.max(0, h.coffee - 100 / O.coffee * d);
    if (was && h.coffee <= 0) { log('커피가 떨어졌어요… 졸려서 화면이 흐려져요 (성공 -15%p)', 'bad'); toast('졸음! 커피 사기', true); }
    $('#app').classList.toggle('sleepy', h.coffee <= 0);
  }
  if (hackRule('server')) {
    h.srv = h.srv || [1, 1, 1]; h.srvHit = h.srvHit || [0, 0, 0];
    if (h.srvNext == null) h.srvNext = t + rnd(...O.srv);
    if (t >= h.srvNext) { const up = [0, 1, 2].filter(i => h.srv[i]); if (up.length) { const i = up[Math.floor(Math.random() * up.length)]; h.srv[i] = 0; h.srvHit[i] = 0; log('서버 ' + (i + 1) + '번 다운! 클릭해서 재부팅', 'bad'); if (view !== 'forge') toast('서버 다운! 강화창에서 재부팅', true); } h.srvNext = t + rnd(...O.srv); }
  }
  if (hackRule('bugbomb')) {
    h.bugs = h.bugs || [];
    if (h.bugNext == null) h.bugNext = t + 3;
    if (t >= h.bugNext) { if (h.bugs.length < O.bugMax) h.bugs.push({ id: (h.bugId = (h.bugId || 0) + 1), x: rnd(8, 88), y: rnd(10, 80), r: Math.floor(rnd(0, 360)) }); h.bugNext = t + rnd(...O.bug); if (view === 'forge' && !busy) renderForge(); }
  }
  if (hackRule('nocheat')) proctorTick(d); else proctorBox.hidden = true;
  // 정전 / UPS
  const bo = hackRule('blackout'), up_ = !bo && hlOn('ups');
  if (bo || up_) {
    if (h.dark > 0) { h.dark = Math.max(0, h.dark - d); if (!h.dark) { h.darkNext = t + (bo ? rnd(...HX.blackout.gap) : HX.blackout.libGap); log(bo ? '전기가 돌아왔어요' : 'UPS: 전기 복구', 'dim'); darkFx(); if (view === 'forge' && !busy) renderForge(); } }
    else { if (h.darkNext == null) h.darkNext = t + (bo ? HX.blackout.first : HX.blackout.libGap);
      if (t >= h.darkNext) { h.dark = bo ? HX.blackout.len : HX.blackout.libLen; log(bo ? '정전! 손전등만 보여요 · AI 멈춤 · 대신 강화 성공 +' + HX.blackout.p + '%p' : 'UPS: 정전이지만 멀쩡해요 · ' + HX.blackout.libLen + '초간 강화 성공 +' + hlib('ups') + '%p', bo ? 'bad' : 'p'); if (bo) play('boom'); darkFx(); if (view === 'forge' && !busy) renderForge(); } }
  }
  hxRender();
}
function hxClose() { frzBox.hidden = proctorBox.hidden = needleBox.hidden = true; ndl = null; $('#app').classList.remove('sleepy'); $('#hxBugs').innerHTML = ''; quizBox.hidden = hackBox.hidden = darkBox.hidden = true; hackBox.innerHTML = ''; $('#hxPuzzle').hidden = true; $('#forgeCard').classList.remove('ups'); }
function hxRender() {
  const h = hxS(), cat = $('#hxCat'), sim = $('#hxSim'), card = $('#forgeCard');
  const showCat = !!(h.cat || h.nap);
  cat.hidden = !showCat;
  if (showCat) {
    cat.classList.toggle('nap', !h.cat);
    if (h.cat) {
      const b = $('#btnEnhance').getBoundingClientRect(), c = card.getBoundingClientRect();
      cat.style.left = (b.left - c.left + card.scrollLeft + b.width / 2) + 'px'; cat.style.top = (b.top - c.top + card.scrollTop + b.height) + 'px';
      const left = Math.max(0, Math.ceil(HX.cat.wait - (S.coT - h.cat.at)));
      $('#hxCatT').textContent = '쓰다듬기 ' + h.cat.pets + '/' + HX.cat.pets + ' · ' + left + '초';
      cat.classList.toggle('angry', left <= 5);
    } else { cat.style.left = cat.style.top = ''; $('#hxCatT').textContent = '쿨쿨 · 파괴 1번 막음'; cat.classList.remove('angry'); }
  }
  const grumpy = hackRule('grumpy'), kind = !grumpy && hlOn('kindsim');
  sim.hidden = !(grumpy || kind);
  if (!sim.hidden) {
    const img = $('#hxSimImg'), src = SIMG(); if (!img.src.endsWith(src)) img.src = src;
    sim.classList.toggle('kind', kind); sim.classList.toggle('ready', kind && !!h.gift);
    const v = grumpy ? h.anger || 0 : h.joy || 0;
    $('#hxSimFill').style.height = v + '%';
    sim.classList.toggle('hot', grumpy && v >= 75);
    $('#hxSimT').textContent = grumpy ? (v >= 75 ? '폭발 직전!' : '화 ' + Math.floor(v) + '%') : h.gift ? '선물!' : '선물까지 ' + Math.floor(v) + '%';
  }
  const th = $('#hxTherm'); th.hidden = !heatOn();
  if (!th.hidden) {
    const v = Math.min(100, h.heat || 0);
    $('#hxHeat').style.height = v + '%'; th.classList.toggle('hot', v >= 85 && !h.cool); th.classList.toggle('cool', h.cool > 0);
    $('#hxHeatT').textContent = h.cool > 0 ? '식는 중 ' + Math.ceil(h.cool) + '초' : Math.floor(v) + '도 · 성공 +' + heatP() + '%p';
  }
  const dc = $('#hxDice'), chaosOn = hackRule('chaos') || hlOn('chaoslib'); dc.hidden = !chaosOn;
  if (chaosOn) { const v = h.chaos || 0; $('#hxDiceV').textContent = (v >= 0 ? '+' : '') + v + '%p'; dc.className = 'hx-dice ' + (v > 5 ? 'up' : v < -5 ? 'down' : ''); }
  rivalRender(); ordersRender(); oldRender();
  const sp = $('#hxSpy'); sp.hidden = !h.spy; if (h.spy) $('#hxSpyT').textContent = '클릭해서 잡기 · ' + Math.ceil(h.spy.left) + '초';
  $('#hxTangleBtn').hidden = !h.tangleOpt || !!h.tangle;
  const sl = $('#hxSlot'), slotHack = hackRule('slot'); sl.hidden = !(slotHack || h.lever || slotSpin);
  if (!sl.hidden) {
    $('#hxSlotT').textContent = slotHack ? '슬롯머신' : '공짜 레버';
    const lb = $('#hxLever'); lb.disabled = busy || S.lvl >= TOP() || (slotHack && S.money < costOf(S.lvl));
    lb.textContent = slotHack ? '레버 (' + won(costOf(S.lvl)) + ')' : '공짜로 당기기';
  }
}
function catGo() { const h = hxS(); h.cat = null; h.catNext = S.coT + rnd(...HX.cat.gap); hxRender(); }
function catPet(el) {
  const h = hxS(); if (!h.cat) return;
  h.cat.pets++; play('click'); retrigger(el, 'pet'); sparks(el, 6, ['#ff7eb6', '#ffd1e3']);
  if (h.cat.pets >= HX.cat.pets) { log('고양이가 만족하고 나갔어요', 'ok'); catGo(); } else hxRender();
}
// 파괴를 고양이가 막는가 (고양이 집사 낮잠 중)
function hxRes(r) { const h = hxS(); h.lastRes = r; if (h.sure) h.sure = false; }
function napSave() { const h = hxS(); if (!h.nap) return false; h.nap = false; h.napNext = S.coT + hlib('catlib') * 60; return true; }
function grumpyCalm(el) {
  const h = hxS(), now = performance.now(); if (now - (h.calmAt || 0) < HX.grumpy.cd * 1000) return;
  h.calmAt = now; h.anger = Math.max(0, (h.anger || 0) - HX.grumpy.calm); play('click'); retrigger(el, 'pet'); hxRender();
}
function grumpyAdd(k) { if (hackRule('grumpy')) { const h = hxS(); h.anger = Math.min(100, (h.anger || 0) + HX.grumpy[k]); } }
function grumpyBlow() {
  const h = hxS(); h.anger = HX.grumpy.after;
  const ev = [];
  const ais = seats().filter(x => x.ai && x.ai !== 'simsimi');
  if (ais.length) ev.push(() => { const x = ais[Math.floor(Math.random() * ais.length)], a = aiById[x.ai];
    S.ais[x.ai] = Math.max(0, aiOwned(x.ai) - 1); S.ais.simsimi = aiOwned('simsimi') + 1; x.ai = 'simsimi'; delete workers[x.id];
    return a.name + '을(를) 심심이로 바꿔 버렸어요'; });
  if (S.items.glasses > 0) ev.push(() => { const n = S.items.glasses; S.items.glasses = 0; return 'AI 안경 ' + n + '개를 신고해서 압수당했어요'; });
  if (S.lvl > 0 && !busy) ev.push(() => { S.lvl--; return '강화 중인 언어를 한 단계 망가뜨렸어요 (' + LV[S.lvl].name + ')'; });
  if (S.money > 0) ev.push(() => { const l = Math.floor(S.money * 0.2); S.money -= l; return '돈 ' + won(l) + '을 용돈으로 가져갔어요'; });
  if (!ev.length) return;
  const msg = '심술난 심심이: ' + ev[Math.floor(Math.random() * ev.length)]();
  log(msg, 'bad'); toast(msg, true); play('boom');
  retrigger($('#hxSim'), 'blow'); retrigger($('.statusbar'), 'boom');
  save(); renderAll();
}
function kindGift(el) {
  const h = hxS(); if (!h.gift) return;
  h.gift = false; h.joy = 0;
  const g = [
    () => { const m = Math.max(50, costOf(S.lvl) * 5); earn(m); return '용돈 ' + won(m); },
    () => { S.pity = (S.pity || 0) + 10; return '다음 강화 성공 +10%p'; },
    () => { S.co.freeBk = (S.co.freeBk || 0) + 2; return 'git 백업 2번 무료'; },
  ];
  const msg = g[Math.floor(Math.random() * g.length)]();
  log('친절한 심심이의 선물: ' + msg, 'ok'); toast('심심이 선물 · ' + msg); play('success'); sparks(el, 22, ['#23d18b', '#ffd700', '#fff']);
  save(); renderAll(); hxRender();
}
// ---- 서버 과열 ----
function heatAdd() {
  if (!heatOn()) return; const h = hxS(); if (h.cool > 0) return;
  h.heat = (h.heat || 0) + (hackRule('heat') ? HX.heat.add : HX.heat.libAdd);
  if (h.heat <= 100) return;
  if (hackRule('heat')) {
    h.heat = HX.heat.after;
    const top = S.slots.slice().sort((a, b) => b.lvl - a.lvl)[0];
    let msg;
    if (S.slots.length) { const x = S.slots[Math.floor(Math.random() * S.slots.length)]; msg = '서버에 불! 보관함의 ' + LV[x.lvl].name + '(+' + x.lvl + ')이(가) 타 버렸어요'; removeSlot(x.id); }
    else { const l = Math.floor(S.money * 0.2); S.money -= l; msg = '서버에 불! 수리비 ' + won(l); }
    log(msg, 'bad'); toast(msg, true); play('boom'); retrigger($('#hxTherm'), 'blow'); retrigger($('.statusbar'), 'boom');
  } else { h.heat = 100; h.cool = HX.heat.cool; log('오버클럭: 너무 뜨거워서 ' + HX.heat.cool + '초 식힘', 'warn'); }
}
function heatFan(el) { const h = hxS(), now = performance.now(); if (now - (h.fanAt || 0) < 250) return; h.fanAt = now; h.heat = Math.max(0, (h.heat || 0) - HX.heat.fan); play('click'); retrigger(el, 'pet'); hxRender(); renderForge(); }
// ---- 슬롯머신 ----
// 릴 하나가 '화살표'일 확률 q: 3개 중 2개 이상이 나올 확률(3q²-2q³)이 원래 성공 확률과 같게
const inv3 = (P) => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; (3 * m * m - 2 * m * m * m < P ? lo = m : hi = m); } return lo; };
const SLOT_IC = { up: 'arrow-up', x: 'close', boom: 'flame', star: 'star-full' };
function slotPull(free) {
  if (busy || slotSpin || S.lvl >= TOP()) return;
  const cost = free ? 0 : costOf(S.lvl);
  if (S.money < cost) { toast('돈 부족 · 내 컴퓨터에서 벌기', true); return; }
  if (free) { hxS().lever = false; hxS().leverNext = S.coT + hlib('casino') * 60; }
  S.money -= cost; S.stats.tries++; busy = slotSpin = true; renderForge(); renderStatus();
  const L = LV[S.lvl], q = inv3(pOf(S.lvl) / 100), b = free ? 0 : inv3(dOf(S.lvl) / 100), st = Math.max(0, Math.min(0.06, 1 - q - b));
  const one = () => { const r = Math.random(); return r < q ? 'up' : r < q + b ? 'boom' : r < q + b + st ? 'star' : 'x'; };
  const R = [one(), one(), one()], reels = [...document.querySelectorAll('#hxSlot .hs-reels i')], keys = Object.keys(SLOT_IC);
  hxRender(); play('build');
  reels.forEach(r => { r.className = 'spin'; r.innerHTML = ''; });
  const roll = setInterval(() => reels.forEach(r => { if (r.classList.contains('spin')) r.innerHTML = '<i class="codicon codicon-' + SLOT_IC[keys[Math.floor(Math.random() * 4)]] + '"></i>'; }), 70);
  R.forEach((v, i) => setTimeout(() => { reels[i].className = 's-' + v; reels[i].innerHTML = '<i class="codicon codicon-' + SLOT_IC[v] + '"></i>'; play('click', 1.3); }, 380 + i * 260));
  setTimeout(() => {
    clearInterval(roll); busy = slotSpin = false;
    const n = (k) => R.filter(v => v === k).length, card = $('#forgeCard'), icon = $('#fIcon');
    let up = n('star') === 3 ? 2 : n('up') === 3 ? 2 : n('up') >= 2 ? 1 : 0;
    if (up) {
      up = Math.min(up, TOP() - S.lvl); const from = S.lvl; S.lvl += up; S.pity = 0;
      let isNew = false; for (let l = from + 1; l <= S.lvl; l++) isNew = reach(l) || isNew;
      if (n('star') === 3) { const m = costOf(from) * 10; earn(m); log('잭팟! 별 3개 → +' + up + '단계 · 보너스 ' + won(m), 'ok'); sparks(card, 30, ['#ffd700', '#fff']); }
      else log((up > 1 ? '화살표 3개! ' : '') + L.name + ' → ' + LV[S.lvl].name + ' (+' + S.lvl + ')', 'ok');
      play('success'); retrigger(icon, 'pop'); retrigger(card, 'ok-flash');
      if (isNew) log('새 언어 발견: ' + LV[S.lvl].name + '  (도감 추가)', 'warn');
      if (S.lvl >= DEV_LV && !S.sawTop) { S.sawTop = true; setTimeout(topReached, 900); }
    } else if (n('boom') >= 2) {
      S.stats.booms++; S.pity = 0; log('불꽃 2개… ' + L.name + '(+' + S.lvl + ')이(가) 날아갔습니다.', 'bad');
      play('boom'); retrigger(card, 'shake'); retrigger(card, 'boom-flash'); S.lvl = 0;
    } else { log('꽝 · ' + L.name + ' 그대로', 'warn'); play('fail'); }
    save(); renderAll(); hxRender();
  }, 380 + 2 * 260 + 220);
}
// ---- 해킹 방어전 ----
const HACK_CMDS = ['sudo kill -9 4721', 'iptables -A INPUT -j DROP', 'passwd -l root', 'rm -rf /tmp/.evil', 'ssh-keygen -R evil.io', 'chmod 600 ~/.ssh/id_rsa', 'ufw deny from 6.6.6.6', 'git reset --hard HEAD', 'systemctl stop backdoor', 'netstat -tulpn | grep 1337', 'pkill -f miner.sh', 'shutdown -r now'];
const hackBox = document.createElement('div'); hackBox.className = 'hx-hack'; hackBox.hidden = true; document.body.appendChild(hackBox);
function hackerIn() {
  const h = hxS(), fw = !hackRule('hacker');
  const cmd = HACK_CMDS[Math.floor(Math.random() * HACK_CMDS.length)];
  h.hk = { cmd, left: fw ? HX.hacker.libLimit : HX.hacker.limit, fw };
  hackBox.innerHTML = '<div class="hh-top"><img src="assets/hx/ninja.png" alt=""><div><b>침입 감지!</b><span>' + (fw ? '방화벽: 막으면 훔친 코드 획득' : '아래 명령어를 쳐서 막기 · 못 막으면 털림') + '</span></div><span class="hh-t" id="hhT"></span></div><div class="hh-bar"><i id="hhBar"></i></div><div class="hh-in" id="hhIn"></div>';
  hackBox.hidden = false; play('fail'); retrigger(hackBox, 'in');
  log('침입 감지! 명령어 ' + cmd + ' 입력해서 막기', 'bad');
  typingBox($('#hhIn'), cmd, () => hackerOut(true));
  setTimeout(() => { const ta = hackBox.querySelector('textarea'); if (ta && !padMode) ta.focus(); }, 30);
}
function hackerTick() {
  const h = hxS(), k = h.hk; k.left -= 0.2;
  const lim = k.fw ? HX.hacker.libLimit : HX.hacker.limit, t = $('#hhT'), b = $('#hhBar');
  if (t) t.textContent = Math.max(0, Math.ceil(k.left)) + '초'; if (b) b.style.width = Math.max(0, k.left / lim * 100) + '%';
  if (k.left <= 0) hackerOut(false);
}
function hackerOut(ok) {
  const h = hxS(), k = h.hk; if (!k) return;
  h.hk = null; h.hkNext = S.coT + (k.fw ? hlib('firewall') * 60 : rnd(...HX.hacker.gap));
  hackBox.hidden = true; hackBox.innerHTML = ''; if (kbCur) padKbHide();
  let msg;
  if (ok) {
    if (k.fw) {
      const l = Math.max(1, Math.min(TOP(), S.runBest - 2));
      if (S.slots.length < slotsMax()) { S.slots.push({ id: S.nextId++, lvl: l, ai: null }); msg = '해커를 막고 훔친 코드 ' + LV[l].name + '(+' + l + ') 획득!'; }
      else { const m = sellOf(l) * 2; earn(m); msg = '해커를 막았어요 · 보관함이 꽉 차서 훔친 코드를 팔아 ' + won(m); }
    } else msg = '해커를 막았어요!';
    log(msg, 'ok'); toast(msg); play('success');
  } else if (k.fw) { msg = '해커가 도망갔어요'; log(msg, 'dim'); }
  else {
    const top = S.slots.slice().sort((a, b) => b.lvl - a.lvl)[0];
    if (top) { msg = '해커가 보관함의 ' + LV[top.lvl].name + '(+' + top.lvl + ')을(를) 훔쳐 갔어요'; removeSlot(top.id); }
    else { const l = Math.floor(S.money * 0.25); S.money -= l; msg = '해커가 돈 ' + won(l) + '을 털어 갔어요'; }
    log(msg, 'bad'); toast(msg, true); play('boom'); retrigger($('.statusbar'), 'boom');
  }
  save(); renderAll();
}
// ---- 스탠드업 미팅 / 회의록: 지금 상태로 퀴즈 ----
const quizBox = document.createElement('div'); quizBox.className = 'hx-quiz'; quizBox.hidden = true; document.body.appendChild(quizBox);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function quizMake() {
  const h = hxS(), Q = [];
  const near = (n) => shuffle([...new Set([n, n + 1, Math.max(0, n - 1), n + 2])]).slice(0, 3).concat(n).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
  Q.push(() => { const others = shuffle(LV.filter((_, i) => i !== S.lvl && i <= Math.max(S.best.lvl, 3)).map(l => l.name)).slice(0, 2); return { q: '지금 강화창에 있는 언어는?', a: LV[S.lvl].name, o: others }; });
  Q.push(() => { const n = S.slots.length; return { q: '보관함에 언어가 몇 개?', a: n + '개', o: near(n).filter(v => v !== n).slice(0, 2).map(v => v + '개') }; });
  Q.push(() => { const n = seats().filter(x => x.ai).length; return { q: '지금 일하는 AI는 몇 명?', a: n + '명', o: near(n).filter(v => v !== n).slice(0, 2).map(v => v + '명') }; });
  if (h.lastRes) Q.push(() => ({ q: '방금 강화 결과는?', a: h.lastRes, o: ['성공', '실패', '파괴'].filter(v => v !== h.lastRes) }));
  if (S.slots.length) Q.push(() => { const top = Math.max(...S.slots.map(x => x.lvl)); return { q: '보관함에서 제일 높은 언어는?', a: LV[top].name, o: shuffle(LV.filter((_, i) => i !== top && i <= Math.max(S.best.lvl, 3)).map(l => l.name)).slice(0, 2) }; });
  const r = Q[Math.floor(Math.random() * Q.length)]();
  return { q: r.q, a: r.a, opts: shuffle([r.a, ...r.o]) };
}
function quizIn() {
  const h = hxS(), z = quizMake(), su = hackRule('standup');
  h.quiz = Object.assign(z, { left: HX.standup.limit, su });
  quizBox.innerHTML = '<div class="qz-top"><img src="assets/hx/spiral_calendar.png" alt=""><div><b>' + (su ? '스탠드업 미팅!' : '회의록') + '</b><span>' + (su ? '팀장: 맞히면 보너스, 틀리면 AI 전원 ' + HX.standup.stop + '초 멈춤' : '맞히면 보너스 · 틀려도 괜찮아요') + '</span></div></div>' +
    '<div class="qz-q">' + z.q + '</div><div class="qz-opts">' + z.opts.map((o, i) => '<button class="btn" data-qz="' + i + '">' + o + '</button>').join('') + '</div><div class="hh-bar"><i id="qzBar"></i></div>';
  quizBox.hidden = false; retrigger(quizBox, 'in'); play('click');
}
function quizOut(i) {
  const h = hxS(), z = h.quiz; if (!z) return;
  h.quiz = null; quizBox.hidden = true; h.qNext = S.coT + (z.su ? rnd(...HX.standup.gap) : hlib('minutes') * 60);
  const ok = i >= 0 && z.opts[i] === z.a;
  if (ok) { const m = Math.max(30, costOf(S.lvl) * (z.su ? 3 : 5)); earn(m); log('회의 퀴즈 정답! 보너스 ' + won(m), 'ok'); toast('정답 · +' + won(m)); play('success'); }
  else if (z.su) { h.aiStop = HX.standup.stop; const m = (i < 0 ? '시간 초과' : '오답') + ' (정답: ' + z.a + ') · AI 전원 ' + HX.standup.stop + '초 멈춤'; log('회의 퀴즈 ' + m, 'bad'); toast(m, true); play('fail'); }
  else log('회의 퀴즈 ' + (i < 0 ? '시간 초과' : '오답') + ' (정답: ' + z.a + ')', 'dim');
  save(); renderAll();
}
quizBox.addEventListener('click', e => { const b = e.target.closest('[data-qz]'); if (b) quizOut(+b.dataset.qz); });
// ---- 외주 마감 / 외주 플랫폼 ----
function orderNew(lib) {
  const h = hxS(), top = Math.max(1, S.runBest), l = Math.max(1, top - Math.floor(rnd(0, 3)));
  h.orders.push({ id: (h.oId = (h.oId || 0) + 1), lvl: l, left: lib ? HX.outsrc.libLimit : Math.round(rnd(...HX.outsrc.limit)), max: 0, lib });
  h.orders[h.orders.length - 1].max = h.orders[h.orders.length - 1].left;
  log('외주 주문: ' + LV[l].name + '(+' + l + ') 이상 1개 납품', 'warn');
}
function orderGive(id) {
  const h = hxS(), o = (h.orders || []).find(x => x.id === id); if (!o) return;
  const c = S.slots.filter(x => x.lvl >= o.lvl && !x.ai).sort((a, b) => a.lvl - b.lvl)[0] || S.slots.filter(x => x.lvl >= o.lvl).sort((a, b) => a.lvl - b.lvl)[0];
  if (!c) { toast('보관함에 ' + LV[o.lvl].name + '(+' + o.lvl + ') 이상이 없어요', true); return; }
  const m = Math.round(sellOf(c.lvl) * (o.lib ? hlib('gig') : HX.outsrc.pay));
  removeSlot(c.id); earn(m); h.orders = h.orders.filter(x => x !== o);
  log('외주 납품: ' + LV[c.lvl].name + '(+' + c.lvl + ') → ' + won(m), 'ok'); toast('납품 완료 · +' + won(m)); play('buy');
  save(); renderAll();
}
function orderMiss(o) {
  const h = hxS(); h.orders = h.orders.filter(x => x !== o);
  if (o.lib) { log('외주 주문을 놓쳤어요', 'dim'); return; }
  h.rep = Math.max(0, h.rep - 1); log('외주 마감 놓침 · 평판 ' + h.rep, 'bad'); toast('마감 놓침 · 평판 -1', true); play('fail');
  if (h.rep <= 0) setTimeout(() => hackEnd(false, '평판 0'), 300);
}
function ordersRender() {
  const h = hxS(), el = $('#hxOrders'), on = hackRule('outsrc') || hlOn('gig'); el.hidden = !on || (!hackRule('outsrc') && !(h.orders || []).length);
  if (el.hidden) return;
  const os = hackRule('outsrc');
  setHTML(el, '<div class="ho-top"><img src="assets/hx/briefcase.png" alt=""><b>외주 주문</b>' + (os ? '<span class="ho-rep">' + '♥'.repeat(h.rep || 0) + '<i>' + '♥'.repeat(HX.outsrc.rep - (h.rep || 0)) + '</i></span>' : '') + '</div>' +
    ((h.orders || []).map(o => { const has = S.slots.some(x => x.lvl >= o.lvl);
      return '<div class="ho-card' + (o.left < 10 ? ' low' : '') + '"><div><b>' + LV[o.lvl].name + '(+' + o.lvl + ')</b> 이상 1개<span>' + Math.ceil(o.left) + '초 · 판매가 ×' + (o.lib ? hlib('gig') : HX.outsrc.pay) + '</span></div><button class="btn small' + (has ? ' primary' : '') + '" data-order="' + o.id + '"' + (has ? '' : ' disabled') + '>납품</button><i class="ho-bar" style="width:' + (o.left / o.max * 100) + '%"></i></div>'; }).join('') || '<div class="muted ho-none">다음 주문 대기 중</div>'));
}
// ---- 스파게티 코드 / 리팩터링: 줄 순서 맞추기 ----
const TANGLES = [
  ['function main() {', '  let sum = 0;', '  for (const x of list) sum += x;', '  return sum;', '}'],
  ['if (user) {', '  login(user);', '} else {', '  showError();', '}'],
  ['const res = await fetch(url);', 'const data = await res.json();', 'render(data);', 'save(data);'],
  ['def hello():', '    name = input()', '    print("hi", name)', 'hello()'],
  ['#include <stdio.h>', 'int main() {', '  printf("hello");', '  return 0;', '}'],
  ['try {', '  build();', '} catch (e) {', '  rollback();', '}'],
];
function tangleStart(opt) {
  const h = hxS(), lines = TANGLES[Math.floor(Math.random() * TANGLES.length)];
  let order; do order = shuffle(lines.map((_, i) => i)); while (order.every((v, i) => v === i));
  h.tangle = { lines, order, got: 0, opt };
  tangleRender(); log(opt ? '리팩터링 시작: 줄을 순서대로 클릭' : '코드가 스파게티처럼 엉켰어요! 줄을 순서대로 클릭해야 다음 강화', opt ? 'p' : 'bad');
}
function tangleRender() {
  const h = hxS(), z = h.tangle, el = $('#hxPuzzle'); el.hidden = !z; if (!z) return;
  el.innerHTML = '<div class="tp-top"><img src="assets/hx/spaghetti.png" alt=""><div><b>' + (z.opt ? '리팩터링' : '스파게티 코드!') + '</b><span>위에서부터 실행되는 순서대로 줄을 클릭</span></div></div>' +
    '<div class="tp-lines">' + z.order.map(i => '<button class="tp-line' + (i < z.got ? ' ok' : '') + '" data-tl="' + i + '"' + (i < z.got ? ' disabled' : '') + '>' + (i < z.got ? '<b>' + (i + 1) + '</b>' : '<b></b>') + '<code>' + z.lines[i].replace(/</g, '&lt;') + '</code></button>').join('') + '</div>';
}
function tangleClick(i, el) {
  const h = hxS(), z = h.tangle; if (!z) return;
  if (i === z.got) { z.got++; play('click', 1.2); if (z.got >= z.lines.length) { h.tangle = null; $('#hxPuzzle').hidden = true;
      if (z.opt) { h.tangleOpt = false; h.sure = true; h.tNext = S.coT + hlib('refactor') * 60; log('리팩터링 완료! 다음 강화 확정 성공', 'ok'); toast('리팩터링 완료 · 다음 강화 100%'); }
      else log('스파게티를 다 풀었어요', 'ok');
      play('success'); renderAll(); return; } }
  else { z.got = 0; retrigger($('#hxPuzzle'), 'shake'); play('fail', 1.2); }
  tangleRender();
}
// ---- 경쟁사 ----
function rivalTick(d, t) {
  const h = hxS(); if (h.rv == null) { h.rv = 0; h.rvNext = t + rnd(...HX.rival.gap); h.spamCd = 0; }
  if (h.spamCd > 0) h.spamCd = Math.max(0, h.spamCd - d);
  if (h.rvStun > 0) { h.rvStun = Math.max(0, h.rvStun - d); h.rvNext += d; return; }
  if (t >= h.rvNext) {
    h.rv++; h.rvNext = t + rnd(...HX.rival.gap);
    log('경쟁사가 ' + LV[h.rv].name + '(+' + h.rv + ')에 도착했어요', 'warn');
    if (h.rv % HX.rival.steal === 0) { const ais = seats().filter(x => x.ai); if (ais.length) { const x = ais[Math.floor(Math.random() * ais.length)], a = aiById[x.ai]; S.ais[x.ai] = Math.max(0, aiOwned(x.ai) - 1); skOff(x); x.ai = null; delete workers[x.id];
      const m = '경쟁사가 우리 ' + a.name + '을(를) 스카우트해 갔어요'; log(m, 'bad'); toast(m, true); play('fail'); renderAll(); } }
    if (h.rv >= HK().goal.lvl && S.runBest < HK().goal.lvl) setTimeout(() => hackEnd(false, '경쟁사가 먼저 도착'), 300);
  }
}
function rivalSpam() {
  const h = hxS(), c = costOf(S.lvl) * 2; if (h.spamCd > 0) return;
  if (S.money < c) { toast('스팸 보낼 돈 부족 (' + won(c) + ')', true); return; }
  S.money -= c; h.spamCd = HX.rival.spamCd; h.rvStun = HX.rival.spam; log('경쟁사에 스팸 메일 폭탄! ' + HX.rival.spam + '초간 멈춤 (-' + won(c) + ')', 'ok'); play('buy'); renderAll();
}
function rivalRender() {
  const h = hxS(), el = $('#hxRival'); el.hidden = !hackRule('rival'); if (el.hidden) return;
  const g = HK().goal.lvl, me = S.runBest, rv = h.rv || 0, c = costOf(S.lvl) * 2;
  setHTML(el, '<div class="rv-top"><img src="assets/hx/detective.png" alt=""><b>경쟁사</b>' + (h.rvStun > 0 ? '<span class="rv-stun">스팸 처리 중 ' + Math.ceil(h.rvStun) + '초</span>' : '') + '</div>' +
    '<div class="rv-row"><span>우리</span><div class="rv-bar me"><i style="width:' + Math.min(100, me / g * 100) + '%"></i></div><b>+' + me + '</b></div>' +
    '<div class="rv-row"><span>라이벌</span><div class="rv-bar"><i style="width:' + Math.min(100, rv / g * 100) + '%"></i></div><b>+' + rv + '</b></div>' +
    '<button class="btn small" data-rvspam' + (h.spamCd > 0 || S.money < c ? ' disabled' : '') + '><i class="codicon codicon-mail"></i> ' + (h.spamCd > 0 ? '다시 ' + Math.ceil(h.spamCd) + '초' : '스팸 보내기 ' + won(c)) + '</button>');
}
// ---- 정전: 손전등 ----
const darkBox = document.createElement('div'); darkBox.className = 'hx-dark'; darkBox.hidden = true; document.body.appendChild(darkBox);
document.addEventListener('pointermove', e => { if (!darkBox.hidden) { darkBox.style.setProperty('--x', e.clientX + 'px'); darkBox.style.setProperty('--y', e.clientY + 'px'); } }, { passive: true });
function darkFx() { const on = hxS().dark > 0 && hackRule('blackout') && !S.desk; darkBox.hidden = !on; $('#forgeCard').classList.toggle('ups', hxS().dark > 0 && !hackRule('blackout')); }
// ---- 기존 해커톤 새 요소: 똥컴 응답 없음 · 커피 · 서버 · 버그 · USB · 감독관 · 바늘 · 콤보 ----
const frzBox = document.createElement('div'); frzBox.className = 'hx-frz'; frzBox.hidden = true; document.body.appendChild(frzBox);
function frzStart() {
  const h = hxS(); h.frz = { left: HX.old.frzLen, kicks: 0 };
  frzBox.innerHTML = '<div class="fz-win"><div class="fz-tb"><img src="assets/hx/desktop_computer.png" alt="">똥컴.exe (응답 없음)</div><div class="fz-body"><p>똥컴이 응답하지 않습니다.</p><p class="muted">기다리면 ' + HX.old.frzLen + '초 뒤 돌아와요. 발로 차면 더 빨라요.</p><div class="fz-kick"><i id="fzBar"></i></div></div><div class="fz-btns"><button class="btn primary" data-kick>발로 차기 (연타)</button></div></div>';
  frzBox.hidden = false; play('fail'); log('똥컴 응답 없음! AI도 멈췄어요', 'bad');
}
function frzEnd(msg) { const h = hxS(); h.frz = null; h.frzNext = S.coT + rnd(...HX.old.frz); frzBox.hidden = true; log(msg, 'ok'); play('success'); renderAll(); }
frzBox.addEventListener('click', e => {
  if (!e.target.closest('[data-kick]')) return; const h = hxS(); if (!h.frz) return;
  h.frz.kicks++; play('click', 0.7); retrigger(frzBox.querySelector('.fz-win'), 'shake');
  const b = $('#fzBar'); if (b) b.style.width = (h.frz.kicks / HX.old.kicks * 100) + '%';
  if (h.frz.kicks >= HX.old.kicks) frzEnd('쾅! 발로 찼더니 똥컴이 깨어났어요');
});
function usbSave() { const h = hxS(); if (!hackRule('nobackup') || !h.usbOn || !(h.usb > 0)) return false; h.usb--; h.usbOn = false; return true; }
function oldRender() {
  const h = hxS();
  const cf = $('#hxCoffee'); cf.hidden = !hackRule('timer12');
  if (!cf.hidden) { const v = h.coffee ?? 100, c = Math.max(30, costOf(S.lvl) * 3); $('#hxCoffeeV').style.height = v + '%'; cf.classList.toggle('empty', v <= 0); $('#hxCoffeeT').textContent = v <= 0 ? '졸음! 커피 ' + won(c) : '커피 ' + Math.ceil(v) + '%'; cf.dataset.price = c; }
  const sv = $('#hxSrv'); sv.hidden = !hackRule('server');
  if (!sv.hidden) setHTML(sv, '<span class="hx-tag">서버 · AI 수입 ×' + Math.round(srvUp() / 3 * 100) / 100 + '</span><div class="sv-rack">' + [0, 1, 2].map(i => '<button class="sv' + (h.srv && !h.srv[i] ? ' down' : '') + '" data-srv="' + i + '"><i></i>' + (h.srv && !h.srv[i] ? '재부팅 ' + (h.srvHit[i] || 0) + '/' + HX.old.srvHits : 'SRV-' + (i + 1)) + '</button>').join('') + '</div>');
  const us = $('#hxUsb'); us.hidden = !hackRule('nobackup');
  if (!us.hidden) { const n = h.usb ?? 3; setHTML(us, '<div class="ho-top"><img src="assets/hx/floppy_disk.png" alt=""><b>USB 백업</b><span class="muted">' + n + '개</span></div>' + (n ? '<button class="btn small' + (h.usbOn ? ' primary' : '') + '" data-usb>' + (h.usbOn ? '꽂혀 있음 · 다음 파괴 막음' : 'USB 꽂기') + '</button>' : '<span class="muted">다 썼어요</span>')); }
  const bz = $('#hxBugs'), bugs = hackRule('bugbomb') ? h.bugs || [] : [];
  const ids = new Set(bugs.map(b => String(b.id)));
  bz.querySelectorAll('[data-bug]').forEach(el => { if (!ids.has(el.dataset.bug)) el.remove(); });
  for (const b of bugs) if (!bz.querySelector('[data-bug="' + b.id + '"]')) bz.insertAdjacentHTML('beforeend', '<img class="hx-bug" data-bug="' + b.id + '" src="assets/hx/bug.png" alt="버그" draggable="false" style="left:' + b.x + '%;top:' + b.y + '%;--r:' + b.r + 'deg;animation-delay:-' + (b.id % 5) + 's">');
}
function hxBarInfo() {
  const h = S.hx || {};
  if (hackRule('hand')) return '<span class="hb-sep"></span><span class="hb-combo' + (h.combo ? ' on' : '') + '">콤보 ' + (h.combo || 0) + ' · 수입 ×' + comboMul() + '</span>';
  if (hackRule('bugbomb')) return '<span class="hb-sep"></span><span>버그 ' + (h.bugs || []).length + '마리 · 파괴 +' + bugD() + '%p</span>';
  return '';
}
// 감독관 (컨닝 금지): 뒤돌아 있음 → 돌아보는 중 → 보고 있음
const proctorBox = document.createElement('div'); proctorBox.className = 'hx-proctor'; proctorBox.hidden = true; document.body.appendChild(proctorBox);
function proctorTick(d) {
  const h = hxS(); if (!exam || view !== 'exam') { proctorBox.hidden = true; h.pc = null; return; }
  const O = HX.old; if (!h.pc) h.pc = { ph: 'back', t: rnd(...O.look) };
  h.pc.t -= d;
  if (h.pc.t <= 0) h.pc = h.pc.ph === 'back' ? { ph: 'turn', t: O.turn } : h.pc.ph === 'turn' ? { ph: 'look', t: rnd(...O.see) } : { ph: 'back', t: rnd(...O.look) };
  const T = { back: ['뒤돌아 있음', '지금 쳐요!'], turn: ['돌아보는 중…', '멈출 준비!'], look: ['보고 있음!', '치면 -5초'] }[h.pc.ph];
  proctorBox.hidden = false; proctorBox.className = 'hx-proctor ' + h.pc.ph;
  setHTML(proctorBox, '<img src="assets/hx/eyes.png" alt=""><div><b>감독관 ' + T[0] + '</b><span>' + T[1] + '</span></div>');
}
let caughtAt = 0;
document.addEventListener('input', e => proctorCatch(e), true);
document.addEventListener('pointerdown', e => { if (e.target.closest('#examInput .blk, #examInput button')) proctorCatch(e); }, true);
function proctorCatch(e) {
  if (!hackRule('nocheat') || !exam || !e.target.closest || !e.target.closest('#examInput')) return;
  const h = hxS(); if (!h.pc || h.pc.ph !== 'look' || performance.now() - caughtAt < 1000) return;
  caughtAt = performance.now(); exam.limit -= 5; toast('감독관한테 걸렸다! 시간 -5초', true); play('fail'); retrigger(proctorBox, 'shake'); log('컨닝 의심 · 시험 시간 -5초', 'bad');
}
// 바늘 (기술 경쟁)
const needleBox = document.createElement('div'); needleBox.className = 'hx-needle'; needleBox.hidden = true; document.body.appendChild(needleBox);
let ndl = null;
function needleStart() {
  if (labBusy || ndl || S.dev.tix < 1 || S.dev.core >= coreCap()) return;
  if (S.money < labCost()) { toast('연구비 부족', true); return; }
  const z = rnd(10, 72), w = 18;
  ndl = { z, w, t0: performance.now() };
  needleBox.innerHTML = '<div class="nd-win"><b>기술 경쟁 · 타이밍 연구</b><span class="muted">바늘이 초록에 있을 때 멈추기 (Space)</span><div class="nd-bar"><i class="nd-zone" style="left:' + z + '%;width:' + w + '%"></i><i class="nd-pin" id="ndPin"></i></div><button class="btn primary" data-ndstop>멈추기</button></div>';
  needleBox.hidden = false; play('click');
  const step = () => { if (!ndl) return; const ph = ((performance.now() - ndl.t0) / 1100) % 2; ndl.x = (ph < 1 ? ph : 2 - ph) * 100; const pin = $('#ndPin'); if (pin) pin.style.left = ndl.x + '%'; requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function needleStop() {
  if (!ndl) return; const ok = ndl.x >= ndl.z && ndl.x <= ndl.z + ndl.w;
  hxS().raceMul = ok ? 1.5 : 0.3; ndl = null; needleBox.hidden = true;
  log(ok ? '타이밍 성공! 이번 연구 확률 ×1.5' : '타이밍 실패… 이번 연구 확률 ×0.3', ok ? 'ok' : 'warn'); toast(ok ? '초록! 확률 ×1.5' : '빗나감 · 확률 ×0.3', !ok);
  research();
}
needleBox.addEventListener('click', e => { if (e.target.closest('[data-ndstop]')) needleStop(); });
document.addEventListener('keydown', e => { if (ndl && e.code === 'Space') { e.preventDefault(); e.stopPropagation(); needleStop(); } }, true);
hxBox.addEventListener('click', e => {
  const bg = e.target.closest('[data-bug]'); if (bg) { const h = hxS(); h.bugs = (h.bugs || []).filter(b => String(b.id) !== bg.dataset.bug); play('click', 1.5); sparks(bg, 8, ['#8bc34a', '#cddc39']); bg.remove(); renderForge(); return; }
  const sv = e.target.closest('[data-srv]'); if (sv) { const h = hxS(), i = +sv.dataset.srv; if (h.srv && !h.srv[i]) { h.srvHit[i]++; play('click'); if (h.srvHit[i] >= HX.old.srvHits) { h.srv[i] = 1; log('서버 ' + (i + 1) + '번 재부팅 완료', 'ok'); } hxRender(); } return; }
  if (e.target.closest('[data-usb]')) { const h = hxS(); if (h.usb == null) h.usb = 3; h.usbOn = !h.usbOn && h.usb > 0; play('click'); hxRender(); return; }
  const cf = e.target.closest('#hxCoffee'); if (cf) { const h = hxS(), c = +cf.dataset.price; if ((h.coffee ?? 100) > 60) { toast('아직 커피가 남아 있어요'); return; } if (S.money < c) { toast('커피 살 돈 부족', true); return; } S.money -= c; h.coffee = 100; $('#app').classList.remove('sleepy'); log('커피 한 잔 (-' + won(c) + ') · 정신이 번쩍', 'ok'); play('buy'); renderAll(); return; }
  const tl = e.target.closest('[data-tl]'); if (tl) { tangleClick(+tl.dataset.tl, tl); return; }
  if (e.target.closest('#hxTangleBtn')) { tangleStart(true); hxRender(); return; }
  const od = e.target.closest('[data-order]'); if (od) { orderGive(+od.dataset.order); return; }
  if (e.target.closest('[data-rvspam]')) { rivalSpam(); return; }
  if (e.target.closest('#hxSpy') && hxS().spy) { const h = hxS(); h.spy = null; h.spyNext = S.coT + hlib('spy') * 60; tixAdd(DEV_LV); log('산업 스파이: 유출범을 잡고 개발권 1장 획득!', 'ok'); toast('개발권 +1'); play('success'); save(); renderAll(); return; }
  if (e.target.closest('#hxLever')) { slotPull(!hackRule('slot')); return; }
  const th = e.target.closest('#hxTherm'); if (th) { heatFan(th); return; }
  const c = e.target.closest('#hxCat'); if (c && hxS().cat) { catPet(c); return; }
  const m = e.target.closest('#hxSim'); if (m) { if (hackRule('grumpy')) grumpyCalm(m); else kindGift(m); }
});

// ---------- 처음 바탕화면에 왔을 때 안내 ----------
const DESK_TUT = [
  { lock: true, el: '.dk-ic[data-k^="co"]', text: '회사를 팔았어요! 수고했어요.<br>판 회사는 <b>폴더</b>로 남아요.<br>더블클릭하면 기록을 볼 수 있어요.' },
  { lock: true, el: '.dk-ic[data-k="seed"]', text: '<b>시드</b>는 여기 <b>시드 상점</b>에서 써요.<br>산 건 다음 회사부터 계속 적용돼요.<br>처음엔 <b>핵심기술 한도</b> 추천!' },
  { el: '.dk-ic[data-k="ach"]', text: '<b>업적</b>을 더블클릭해서 열어 봐요.', wait: 'open:ach' },
  { lock: true, el: '.dk-ic[data-k="vault"]', text: '아까 넣은 핵심기술은 <b>저장함</b>에 쌓여요.<br>쌓일수록 <b>사내 도구</b>가 열려요.<br>매각해도 안 사라져요.' },
  { lock: true, el: '.dk-ic[data-k="hack"]', text: '<b>해커톤</b>: 첫 회사처럼 맨몸으로 하는 짧은 도전.<br>우승하면 <b>라이브러리</b>를 받아요.' },
  { lock: true, el: '.dk-ic[data-k="new"]', text: '준비되면 <b>새 회사</b>를 더블클릭!<br>아이콘은 끌어서 옮기고,<br>오른쪽 클릭으로 배경도 바꿔요.' },
];
// ---------- 사내 도구 자동화 ----------
// 1초마다 조건을 보고, 플레이어가 누르던 버튼 함수를 대신 부름. 해커톤 중엔 꺼짐 (vaultHas가 거짓)
function autoDef() {
  return { sell: { on: false, below: B.LAB.lvl }, hire: { on: false, floor: 0 }, macropre: { on: true }, exam: { on: false },
    lab: { on: false, dev: true, ext: false, floor: 0 }, co: { on: false, cond: 'cap', n: 4, min: 15, store: 1, seed: false, order: ['cap', 'ratio', 'hand', 'aispd', 'hire'] } };
}
const AUTO_TOOL = { sell: 'autosell', hire: 'autohire', macropre: 'macropre', exam: 'autoexam', lab: 'autolab', co: 'autoco' };
const autoOn = (k) => vaultHas(AUTO_TOOL[k]) && !!S.meta.auto[k].on;
const autoTip = (t) => [{ view: 'auto', el: '#as-' + t.id, text: '<b>' + t.name + '</b> 도구가 열렸어요!<br>여기 <b>사내 도구</b> 탭에서 켜면 알아서 해요.' }];
let autoAcc = 0, autoCoRun = false;
function autoTick() {
  if (S.hack || S.desk || deskBusy || exam || !$('#lobby').hidden || !$('#modal').hidden) return;
  if (autoOn('exam')) autoExam();
  if (autoOn('sell') && S.slots.length >= slotsMax()) autoSell();
  if (autoOn('hire')) autoHire();
  if (autoOn('lab')) autoLab();
  if (autoOn('macropre') && S.co.macroPre && vaultHas('macro')) autoMacro();
  if (autoOn('co') && !peek && !tipQ) autoCo();
}
// 자동 판매: 보관함이 차면 정한 단계 아래 중 가장 낮은 언어 (AI 없는 것부터)
function autoSell() {
  if (busy) return;
  const c = S.slots.filter(s => s.lvl < S.meta.auto.sell.below).sort((a, b) => a.lvl - b.lvl || (a.ai ? 1 : 0) - (b.ai ? 1 : 0) || (a.sub ? 1 : 0) - (b.sub ? 1 : 0))[0];
  if (!c) return;
  const p = sellOf(c.lvl) * (c.sub ? 2 : 1); addMoney(p); removeSlot(c.id); if (p) xp('e_sell');
  log('[자동 판매] ' + LV[c.lvl].name + '(+' + c.lvl + ')' + (c.sub ? ' ×2' : '') + '  +' + won(p), 'dim');
  save(); renderAll(); if (view === 'pc') renderEditor();
}
// 자동 시험: 시험료만큼 모이면 타이핑 없이 합격
function autoExam() {
  for (let i = 0; i <= S.best.lvl; i++) {
    if (isPassed(i) || !examUnlocked(i) || examHave(i) < B.EXAM_FEE) continue;
    payExam(i); S.passed[LV[i].id] = true; xp('e_exam');
    log('[자동 시험] ' + LV[i].name + ' 합격 (보관본 ' + B.EXAM_FEE + '개)', 'ok'); toast(LV[i].name + ' 자동 합격'); play('success');
    save(); renderAll(); if (view === 'exam') renderExam(); if (view === 'pc') renderEditor();
    return;
  }
}
// 자동 고용: AI 없는 자리(높은 언어부터)에 쉬는 AI, 없으면 살 수 있는 가장 좋은 AI
function autoHire() {
  if (hackRule('hand')) return;
  const seat = seats().filter(x => !x.ai).sort((a, b) => b.lvl - a.lvl)[0]; if (!seat) return;
  let a = ALL_AIS.filter(x => !x.forge && x.id !== 'simsimi_hot' && aiOwned(x.id) - aiUsed(x.id) > 0).sort((x, y) => y.price - x.price)[0];
  if (!a) {
    const room = S.money - S.meta.auto.hire.floor;
    a = AIS.filter(x => !x.forge && hirePrice(x) <= room).sort((x, y) => y.price - x.price)[0];
    if (!a) return;
    const p = hirePrice(a); S.money -= p; S.ais[a.id] = aiOwned(a.id) + 1; S.co.hired[a.id] = 1; xp('e_hire');
    log('[자동 고용] ' + a.name + '  -' + won(p), 'dim');
  }
  seat.ai = a.id; delete workers[seat.id]; seat.sleep = false; seat.awake = awakeTime();
  if (a.id === 'claude_x' && !seat.model) seat.model = 'sonnet';
  log('[자동 고용] ' + a.name + ' → ' + LV[seat.lvl].name + '(+' + seat.lvl + ')', 'dim');
  save(); renderAll();
}
// 자동 연구: 개발권(옵션: 하스켈로 사기 / 기술 추출)이 있고 돈 ≥ 연구비 + 하한이면 연구
function autoLab() {
  const L = S.meta.auto.lab;
  if (labBusy || busy) return;
  if (L.ext && dcOpen() && S.dc.power >= extPrice()) { buyExtract(true); return; }
  if (S.dev.core >= coreCap()) return;
  if (S.dev.tix < 1 && L.dev && S.sawTop && S.slots.some(x => x.lvl === DEV_LV && !x.sub)) { buyDev(true); return; }
  if (S.dev.tix >= 1 && S.money - labCost() >= L.floor) research(true);
}
// 매크로 목표 예약: 회사 시작 때 한 번, 시작 언어까지 올라간 뒤 지난 목표로
function autoMacro() {
  if (busy || climbing || macros[0] || tipQ || startLv() > S.lvl) return;
  S.co.macroPre = false;
  const t = MS(0).target; if (!(t > S.lvl) || t > TOP()) return;
  macroGo(0, t, '목표 예약');
}
// 자동 매각: 조건이 되면 정한 개수만큼 저장함에 넣고 매각
function autoCo() {
  const C = S.meta.auto.co, core = S.dev.core;
  if (busy || labBusy || core < 1 || fxEl || achQ.length) return;
  const ok = C.cond === 'n' ? core >= Math.min(C.n, coreCap()) : C.cond === 'min' ? S.coT >= C.min * 60 : core >= coreCap();
  if (!ok) return;
  for (let k = Math.min(C.store, core - 1); k > 0; k--) vaultStore(null);
  log('[자동 매각] 저장함에 ' + Math.min(C.store, core - 1) + '개 · 핵심기술 ' + S.dev.core + '개로 매각', 'p');
  autoCoRun = true; sellCo();
}
// 매각 뒤 시드: 순서대로 살 수 있는 것부터 (앞에 있는 게 먼저)
function autoSeeds() {
  if (!S.meta.auto.co.seed) return;
  const got = [];
  for (let again = true; again;) {
    again = false;
    for (const id of S.meta.auto.co.order) { const c = seedCost(id); if (c != null && S.meta.seeds >= c) { S.meta.seeds -= c; S.meta.seedUp[id] = seedOwn(id) + 1; got.push(SEED_BY[id].name); again = true; break; } }
  }
  if (got.length) { xp('e_seed'); log('[자동 매각] 시드 상점: ' + got.join(', '), 'ok'); save(); renderTaskbar(); }
}
// 설정 화면 (VS Code 설정 느낌: 검색 + 항목별 체크박스·입력칸)
let asQ = '';
function autoSetHTML() {
  const A = S.meta.auto, get = (p) => p.split('.').reduce((o, k) => o[k], A);
  const chk = (p, label, dis) => '<label class="as-chk"><input type="checkbox" data-as="' + p + '"' + (get(p) ? ' checked' : '') + (dis ? ' disabled' : '') + '><span>' + label + '</span></label>';
  const sel = (p, opts, dis) => '<select data-as="' + p + '"' + (dis ? ' disabled' : '') + '>' + opts.map(([v, t]) => '<option value="' + v + '"' + (String(get(p)) === String(v) ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
  const num = (p, dis) => '<input type="number" min="0" step="1000" data-as="' + p + '" value="' + get(p) + '"' + (dis ? ' disabled' : '') + '><span class="muted as-won">' + won(get(p)) + '</span>';
  const row = (label, ctl) => '<div class="as-row"><span>' + label + '</span>' + ctl + '</div>';
  const item = (k, body) => { const t = VT_BY[AUTO_TOOL[k]], open = vaultHas(t.id);
    return '<div class="as-item' + (open ? '' : ' lock') + '" id="as-' + t.id + '" data-q="' + (t.name + ' ' + t.desc).toLowerCase() + '">' +
      '<div class="as-t">' + tile(t.icon, open ? t.color : '#5a5a5a') + '<span class="as-cat">사내 도구:</span><b>' + t.name + '</b>' + (open ? '' : '<span class="as-lock"><i class="codicon codicon-lock"></i> 저장함 ' + t.n + '개에서 열림</span>') + '</div>' +
      '<div class="as-body">' + body(!open) + '</div></div>'; };
  const lvOpts = []; for (let i = 1; i <= TOP(); i++) lvOpts.push([i, lvName(i) + ' 아래만']);
  const order = A.co.order.concat(B.SEED_UP.map(u => u.id).filter(id => !A.co.order.includes(id)));
  const mt = MS(0).target;
  return '<div class="as-wrap"><div class="as-search"><i class="codicon codicon-search"></i><input type="search" class="as-q" placeholder="사내 도구 검색" value="' + asQ + '"></div>' +
    '<div class="as-head">사내 도구 <span class="muted">저장함 ' + vaultN() + '개 · 해커톤 중엔 꺼짐 · 1초마다 확인</span></div>' +
    item('sell', d => chk('sell.on', '보관함이 차면 가장 낮은 언어를 판매', d) + row('판매할 언어', sel('sell.below', lvOpts, d))) +
    item('hire', d => chk('hire.on', 'AI 없는 언어에 쉬는 AI를 붙이고, 없으면 살 수 있는 가장 좋은 AI를 고용', d) + row('돈 하한 (이만큼은 남김)', num('hire.floor', d))) +
    item('macropre', d => chk('macropre.on', '회사를 시작하면 강화 매크로가 지난 목표로 바로 시작', d) + '<div class="as-note muted">지난 목표: ' + (mt ? lvName(mt) : '없음') + '</div>') +
    item('exam', d => chk('exam.on', '같은 언어 ' + B.EXAM_FEE + '개가 모이면 시험료를 내고 타이핑 없이 합격', d)) +
    item('lab', d => chk('lab.on', '개발권이 있고 돈이 연구비 이상이면 연구', d) + chk('lab.dev', '개발권이 없으면 ' + (S.best.lvl >= DEV_LV ? LV[DEV_LV].name : '???') + ' 보관본으로 자동 구매', d) +
      chk('lab.ext', '연산력이 모이면 기술 추출', d) + row('돈 하한 (연구비 말고 남길 돈)', num('lab.floor', d))) +
    item('co', d => chk('co.on', '조건이 되면 저장하고 매각 → 새 회사', d) +
      row('조건', sel('co.cond', [['cap', '핵심기술 한도 가득'], ['n', '핵심기술 N개'], ['min', 'M분 지남']], d) + (A.co.cond === 'n' ? sel('co.n', B.AUTO.coN.map(n => [n, n + '개'])) : A.co.cond === 'min' ? sel('co.min', B.AUTO.coMin.map(n => [n, n + '분'])) : '')) +
      row('회사마다 저장함에 넣을 개수', sel('co.store', [0, 1, 2, 3, 4, 5].map(n => [n, n + '개']), d)) +
      chk('co.seed', '매각 후 시드 자동 구매 (위에서부터)', d) +
      '<div class="as-order">' + order.map((id, i) => { const u = SEED_BY[id], on = A.co.order.includes(id);
        return '<div class="as-ord' + (on ? '' : ' off') + '"><input type="checkbox" data-asuse="' + id + '"' + (on ? ' checked' : '') + (d ? ' disabled' : '') + '>' + tile(u.icon, on ? u.color : '#5a5a5a') + '<span>' + u.name + '</span>' +
          (on && i > 0 ? '<button class="btn small" data-asup="' + id + '" title="위로"' + (d ? ' disabled' : '') + '><i class="codicon codicon-arrow-up"></i></button>' : '') + '</div>'; }).join('') + '</div>') +
    '</div>';
}
function asFilter(root) {
  if (!root) return; const q = asQ.trim().toLowerCase();
  root.querySelectorAll('.as-item').forEach(el => { el.hidden = !!q && !(el.dataset.q + ' ' + el.textContent.toLowerCase()).includes(q); });
}
let asLast = '';
function renderAutoSet(force) {
  const b = $('#autoSet'); if (!b || (!force && b.contains(document.activeElement) && document.activeElement !== document.body)) return;
  const h = autoSetHTML(); if (h === asLast && b.innerHTML) return;
  asLast = h; b.innerHTML = h; asFilter(b);
}
function autoRefresh() { asLast = ''; if (view === 'auto') renderAutoSet(true); if (deskWin && deskWin.k === 'auto') { $('#dkWinBody').innerHTML = autoSetHTML(); asFilter($('#dkWinBody')); } }
document.addEventListener('change', e => {
  const el = e.target.closest('[data-as]');
  if (el) {
    const ks = el.dataset.as.split('.'), o = S.meta.auto[ks[0]];
    o[ks[1]] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Math.floor(+el.value || 0)) : isNaN(+el.value) ? el.value : +el.value;
    if (ks[1] === 'on' && el.checked) log('사내 도구 켬: ' + VT_BY[AUTO_TOOL[ks[0]]].name, 'dim');
    play('click'); save(); autoRefresh(); return;
  }
  const u = e.target.closest('[data-asuse]');
  if (u) { const L = S.meta.auto.co.order, id = u.dataset.asuse; if (u.checked) { if (!L.includes(id)) L.push(id); } else L.splice(L.indexOf(id), 1); play('click'); save(); autoRefresh(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-asup]'); if (!b || b.disabled) return;
  const L = S.meta.auto.co.order, i = L.indexOf(b.dataset.asup); if (i > 0) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; play('click'); save(); autoRefresh(); }
});
document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('as-q')) { asQ = e.target.value; asFilter(e.target.closest('.as-wrap')); } });

// ---------- 데이터센터 ----------
// 연산력은 켜 둔 동안만 쌓임. 풀가동이면 전기세를 내고 ×3 (돈이 모자라면 잠깐 기본 속도)
function dcTick(dt) {
  if (!dcOpen()) return;
  if (S.dc.full) { const bill = dcBill() * dt; if (S.money >= bill) { S.money -= bill; S.dc.short = false; } else S.dc.short = true; }
  const g = dcRate() * dt;
  S.dc.power += g; S.dc.mined += g; S.meta.stat.mined = (S.meta.stat.mined || 0) + g;
  if (view === 'dc') dcLive();
}
const fmtN = (n) => won(n).replace(/원$/, '');
// GPU 꽂기: n번째 구매 값 = 최고 언어보다 몇 단계 아래 보관본 몇 개 (AI 안 붙은 것부터)
function buyGpu(id) {
  if (!dcOpen() || S.dc.gpus.includes(id)) return;
  const c = gpuCost(); if (plainCnt(c.lvl) < c.n) return;
  S.slots.filter(s => s.lvl === c.lvl && !s.sub).sort((a, b) => (a.ai ? 1 : 0) - (b.ai ? 1 : 0)).slice(0, c.n).forEach(s => removeSlot(s.id));
  S.dc.gpus.push(id); S.dc.bought++; xp('e_gpu');
  if (S.dc.gpus.length >= B.GPUS.length && !S.dc.allFive) { S.dc.allFive = true; S.meta.stat.gpuFull = (S.meta.stat.gpuFull || 0) + 1; }
  if (!S.meta.keepGpu) S.meta.keepGpu = id;
  play('build'); setTimeout(() => play('success', 1.2), 250);
  log('GPU 장착: ' + GPU_BY[id].name + ' (' + LV[c.lvl].name + ' ' + c.n + '개)', 'ok');
  dcFresh = id; save(); renderAll();
}
function dcFull(on) { S.dc.full = on; S.dc.short = false; if (on) xp('e_full'); play('click'); save(); renderAll(); }
// 기술 추출로 나오는 개발권 = 이번 회사에서 도착한 가장 높은 언어 (하스켈 아래면 하스켈)
const extLv = () => Math.max(DEV_LV, Math.min(S.runBest || 0, MAX));
function buyExtract(quiet) {
  const p = extPrice(); if (S.dc.power < p) return;
  const tl = extLv(); S.dc.power -= p; S.dc.ext++; tixAdd(tl); xp('e_ext'); xp('e_dev');
  if (quiet) { log('[자동 연구] 기술 추출 → ' + LV[tl].name + ' 개발권 +1 (연산력 ' + fmtN(p) + ')', 'dim'); save(); renderAll(); return; }
  play('buy'); log('기술 추출 → ' + LV[tl].name + ' 개발권 +1 (연산력 ' + fmtN(p) + ')', 'ok'); toast(LV[tl].name + ' 개발권 +1 (보유 ' + S.dev.tix + '장)');
  labI = S.dev.tix - 1; save(); show('lab');
}
function buyPerf() {
  const p = B.DC.perf[S.dc.perf]; if (p == null || S.dc.power < p) return;
  S.dc.power -= p; S.dc.perf++; xp('e_perf');
  play('buy'); log('연구 성과 → 연구 성공 시 핵심기술 +' + S.dc.perf, 'ok'); save(); renderAll();
}
let dcFresh = null;
function renderDC() {
  const box = $('#dcView'); if (!box) return;
  const g = S.dc.gpus, c = gpuCost(), have = plainCnt(c.lvl), full = g.length >= B.GPUS.length;
  const cn = (c.lvl <= S.best.lvl ? LV[c.lvl].name : '???') + '(+' + c.lvl + ')';
  // 서버 랙: 위에서부터 꽂은 순서대로
  let rack = '';
  for (let i = 0; i < B.GPUS.length; i++) {
    const id = g[i], G = id && GPU_BY[id];
    rack += G ? '<div class="bay on' + (dcFresh === id ? ' fresh' : '') + '" style="--c:' + G.color + '"><span class="bay-n">' + String(i + 1).padStart(2, '0') + '</span><span class="bay-card"><b>' + G.name + '</b><span class="bay-leds">' + '<i></i>'.repeat(8) + '</span></span><span class="bay-fan"></span></div>'
      : '<div class="bay empty"><span class="bay-n">' + String(i + 1).padStart(2, '0') + '</span><span class="bay-vent"></span><span class="muted">빈 슬롯</span></div>';
  }
  dcFresh = null;
  const bill = dcBill();
  const keepPick = achHas('rack3') && !achHas('rack5') && g.length;
  const rows = B.GPUS.map(G => { const on = g.includes(G.id);
    return '<div class="item dc-gpu' + (on ? ' dc-on' : '') + '">' + tile('circuit-board', on ? G.color : '#6b6b6b') + '<div class="body"><div class="t">' + G.name + '</div><div class="d">채굴 +' + Math.round(B.DC.gpuBoost * 100) + '% · ' + G.desc + '</div></div>' +
      (on ? (keepPick ? '<button class="btn small' + (S.meta.keepGpu === G.id ? ' primary' : '') + '" data-keep="' + G.id + '" title="다음 회사에 가져갈 GPU (랙 이전)"><i class="codicon codicon-pin"></i> ' + (S.meta.keepGpu === G.id ? '유지' : '유지로') + '</button>' : '<span class="own">장착됨</span>')
        : '<button class="btn" data-gpu="' + G.id + '"' + (have < c.n ? ' disabled' : '') + '><img src="assets/' + LV[c.lvl].icon + '" alt=""> ' + c.n + '개로 꽂기</button>') + '</div>'; }).join('');
  const ep = extPrice(), pp = B.DC.perf[S.dc.perf];
  setHTML(box, '<div class="dc-wrap"><div class="dc-left"><div class="rack' + (S.dc.full && !S.dc.short ? ' hot' : '') + '"><div class="rack-top"><span>RACK-01</span><span class="rack-pw"><i></i>' + (S.dc.full ? (S.dc.short ? '전력 부족' : '풀가동') : '가동') + '</span></div>' + rack + '<div class="rack-foot"></div></div></div>' +
    '<div class="dc-right">' +
    '<div class="dc-stat"><div><div class="muted">연산력</div><div class="dc-num" id="dcPow">' + fmtN(S.dc.power) + '</div></div><div class="dc-rate"><span id="dcRate">+' + dcRate().toFixed(1) + '/초</span></div></div>' +
    '<div class="mine" id="dcMine">' + MINE_SVG + '<div class="mine-cap"><b data-mt>채굴 중</b></div></div>' +
    '<label class="dc-full' + (S.dc.full ? ' on' : '') + '"><input type="checkbox" id="dcFullChk"' + (S.dc.full ? ' checked' : '') + '><span class="sw"></span><span><b>풀가동</b> 채굴 ×' + B.DC.fullMult + '</span><span class="dc-bill' + (S.dc.short ? ' short' : '') + '" id="dcBill">전기세 ' + won(bill) + '/초' + (S.dc.short ? ' · 돈 부족' : '') + '</span></label>' +
    '<div class="sec-head" style="--c:#8fd16a">' + tile('circuit-board', '#8fd16a') + '<b>GPU</b><span class="muted">' + g.length + ' / ' + B.GPUS.length + (full ? ' · 전부 장착' : ' · 다음 값 ' + cn + ' ' + c.n + '개 (내 컴퓨터에 ' + have + '개)') + '</span></div>' + rows +
    '<div class="sec-head" style="--c:#4fc1ff">' + tile('server', '#4fc1ff') + '<b>연산력 상점</b><span class="muted">이번 회사 동안</span></div>' +
    '<div class="item">' + tile('beaker', '#4fc1ff') + '<div class="body"><div class="t">기술 추출</div><div class="d">' + LV[extLv()].name + ' 개발권 1장 (핵심기술 ' + tixCores(extLv()) + '개) · 이번 회사 최고 언어 · 쓸 때마다 2배</div></div><button class="btn" data-dcb="ext" data-pw="' + ep + '"' + (S.dc.power < ep ? ' disabled' : '') + '>' + fmtN(ep) + '</button></div>' +
    '<div class="item">' + tile('processor', '#e5c07b') + '<div class="body"><div class="t">연구 성과</div><div class="d">연구 성공 시 핵심기술 ' + (S.dc.perf ? '+' + S.dc.perf : '+0') + (pp != null ? ' → <b>+' + (S.dc.perf + 1) + '</b>' : ' (최대)') + '</div></div>' +
      (pp != null ? '<button class="btn" data-dcb="perf" data-pw="' + pp + '"' + (S.dc.power < pp ? ' disabled' : '') + '>' + fmtN(pp) + '</button>' : '<span class="own">최대</span>') + '</div>' +
    '</div></div>');
}
// ---------- 채굴 연출: 드릴이 땅을 두두두 파고, 흙이 튀고, 광석이 나오면 연산력 +N이 위 숫자로 ----------
const MINE_SVG = '<svg class="mine-svg" viewBox="0 0 400 120" aria-hidden="true"><defs>' +
  '<linearGradient id="mgG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3626"/><stop offset="1" stop-color="#1f1610"/></linearGradient>' +
  '<clipPath id="mgBit"><path d="M190 80 L210 80 L200 108 Z"/></clipPath></defs>' +
  '<rect x="0" y="80" width="400" height="40" fill="url(#mgG)"/>' +
  '<path d="M0 94 Q100 90 200 95 T400 92 M0 108 Q120 104 240 109 T400 106" stroke="#5a4432" stroke-width="1.5" fill="none"/>' +
  '<g><circle cx="60" cy="100" r="3" fill="#4fc1ff"/><circle cx="118" cy="88" r="2.5" fill="#8fd16a"/><circle cx="290" cy="101" r="3" fill="#e5c07b"/><circle cx="345" cy="88" r="2.5" fill="#4fc1ff"/><circle cx="250" cy="113" r="2" fill="#c586c0"/><circle cx="150" cy="112" r="2" fill="#e5c07b"/></g>' +
  '<ellipse cx="200" cy="81" rx="16" ry="3.5" fill="#120c08"/>' +
  '<g class="mg-rig">' +
    '<path d="M168 80 L189 22 M232 80 L211 22 M176 58 L224 58 M181 44 L219 44" stroke="#6e6e6e" stroke-width="4" stroke-linecap="round" fill="none"/>' +
    '<rect x="180" y="6" width="40" height="22" rx="3" fill="#2d2d2d" stroke="#5a5a5a"/><rect x="185" y="11" width="18" height="3" rx="1" fill="#444"/><rect x="185" y="17" width="18" height="3" rx="1" fill="#444"/>' +
    '<circle class="mg-led" cx="212" cy="14" r="3"/>' +
    '<rect x="196.5" y="28" width="7" height="54" fill="#8a8a8a"/>' +
    '<g clip-path="url(#mgBit)"><rect x="188" y="78" width="24" height="32" fill="#c8c8c8"/><path class="mg-spin" d="M186 66 L214 74 M186 74 L214 82 M186 82 L214 90 M186 90 L214 98 M186 98 L214 106 M186 106 L214 114 M186 114 L214 122" stroke="#6a6a6a" stroke-width="3"/></g>' +
  '</g></svg>';
const mine = { t: 0, last: 0, dust: 0 };
function mineSpawn(el, svg, big, color) {
  const r = svg.getBoundingClientRect(), k = r.width / 400, box = el.getBoundingClientRect();
  const x0 = r.left - box.left + 200 * k, y0 = r.top - box.top + 80 * k;
  const p = document.createElement('i'); p.className = 'mg-p' + (big ? ' big' : '');
  if (color) { p.style.background = color; p.style.color = color; }
  p.style.left = x0 + 'px'; p.style.top = y0 + 'px'; el.appendChild(p);
  const dx = (Math.random() * 2 - 1) * (big ? 30 : 70) * k, up = (big ? 50 : 22 + Math.random() * 34) * k;
  p.animate([{ transform: 'translate(-50%,-50%) translate(0,0) rotate(0deg)', opacity: 1 },
             { transform: `translate(-50%,-50%) translate(${dx * 0.6}px,${-up}px) rotate(${dx * 4}deg)`, opacity: 1, offset: 0.45 },
             { transform: `translate(-50%,-50%) translate(${dx}px,${big ? -up * 0.8 : 2 * k}px) rotate(${dx * 8}deg)`, opacity: big ? 0 : 0.2 }],
            { duration: big ? 700 : 420 + Math.random() * 200, easing: 'cubic-bezier(.3,.7,.6,1)' }).onfinish = () => p.remove();
}
function mineFrame(now) {
  requestAnimationFrame(mineFrame);
  const dt = mine.last ? Math.min(0.1, (now - mine.last) / 1000) : 0; mine.last = now;
  const el = view === 'dc' && !$('#app').hidden && document.getElementById('dcMine'); if (!el) return;
  const svg = el.querySelector('svg'), rate = dcRate(), hot = S.dc.full && !S.dc.short, on = rate > 0;
  el.classList.toggle('hot', hot); el.classList.toggle('idle', !on);
  const mt = el.querySelector('[data-mt]'), txt = !on ? '멈춤' : hot ? '풀가동으로 채굴 중' : '채굴 중'; if (mt.textContent !== txt) mt.textContent = txt;
  if (!on || calm.matches || !svg) return;
  // 흙: 계속 튐 (풀가동이면 더 많이)
  mine.dust += dt * (hot ? 28 : 12);
  while (mine.dust >= 1) { mine.dust--; if (el.querySelectorAll('.mg-p').length < 40) mineSpawn(el, svg, false, Math.random() < 0.15 ? '#a07a52' : null); }
  // 광석: 몇 초마다 하나 나오고 연산력 숫자로 날아감
  const blockSec = hot ? 0.9 : 2.2; mine.t += dt / blockSec;
  if (mine.t >= 1) {
    mine.t = 0;
    const gc = S.dc.gpus.length ? GPU_BY[S.dc.gpus[Math.floor(Math.random() * S.dc.gpus.length)]].color : '#4fc1ff';
    mineSpawn(el, svg, true, gc);
    const pw = $('#dcPow');
    if (pw) {
      const r = svg.getBoundingClientRect(), k = r.width / 400, t = pw.getBoundingClientRect();
      const f = document.createElement('div'); f.className = 'mine-fly'; f.textContent = '+' + fmtN(rate * blockSec); f.style.color = gc;
      const sx = r.left + 200 * k + 14, sy = r.top + 40 * k;
      Object.assign(f.style, { left: sx + 'px', top: sy + 'px' }); document.body.appendChild(f);
      f.animate([{ transform: 'translate(0,8px)', opacity: 0 }, { transform: 'translate(0,-6px)', opacity: 1, offset: 0.35 },
                 { transform: `translate(${t.left + 30 - sx}px, ${t.top + 8 - sy}px) scale(.85)`, opacity: 0 }],
                { duration: 900, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => { f.remove(); retrigger(pw, 'got'); };
    }
  }
}
requestAnimationFrame(mineFrame);
// 숫자만 자주 바꿈 (버튼을 다시 그리면 누르는 중에 사라져서)
function dcLive() {
  const p = $('#dcPow'); if (!p) return;
  p.textContent = fmtN(S.dc.power); $('#dcRate').textContent = '+' + dcRate().toFixed(1) + '/초';
  document.querySelectorAll('#dcView [data-pw]').forEach(b => b.disabled = S.dc.power < +b.dataset.pw);
  const short = S.dc.full && S.dc.short, bl = $('#dcBill');
  if (bl.classList.contains('short') !== short) renderDC();
}
$('#dcView').addEventListener('click', e => {
  const t = e.target.closest('[data-gpu],[data-dcb],[data-keep]'); if (!t || t.disabled) return;
  if (t.dataset.gpu) buyGpu(t.dataset.gpu);
  else if (t.dataset.dcb === 'ext') buyExtract();
  else if (t.dataset.dcb === 'perf') buyPerf();
  else if (t.dataset.keep) { S.meta.keepGpu = t.dataset.keep; play('click'); save(); renderDC(); }
});
$('#dcView').addEventListener('change', e => { if (e.target.id === 'dcFullChk') dcFull(e.target.checked); });

// ---------- 회사 매각 탭 ----------
const SALE_TUT = [
  { lock: true, view: 'lab', el: '#navSale', text: '핵심기술이 또 생겼어요!<br>이제 <b>매각</b> 탭에서 회사를 팔 수 있어요.' },
  { lock: true, view: 'sale', el: '#btnSaleGo', text: '준비되면 여기서 <b>매각</b>.' },
];
// 첫 핵심기술: 저장함에 하나 넣어 보기 (어떻게 되는지는 첫 매각 뒤에)
const VAULT_TUT = [
  { el: '#navSale', text: '핵심기술을 만들었어요!<br><b>매각</b> 탭으로 가 봐요.', wait: 'view:sale', done: () => S.meta.vault > 0 || S.dev.core < 1 },
  { view: 'sale', el: '#coreCells', text: '만든 핵심기술은 여기 칸에 쌓여요.<br>칸 수가 지금 가질 수 있는 최대예요.' },
  { view: 'sale', el: '#btnVaultGo', text: '<b>저장함</b>에 하나 넣어 봐요.<br>넣으면 어떻게 되는지는 나중에 알려 줄게요.', wait: 'vault', done: () => S.meta.vault > 0 || S.dev.core < 1 },
];
function saleDot() {
  const b = $('#navSale'); let d = b.querySelector('.dot'); const core = S.dev.core, full = core >= 1 && core >= coreCap();
  if (!core) { if (d) d.remove(); b.classList.remove('ready'); return; }
  if (!d) { d = document.createElement('span'); d.className = 'dot'; b.appendChild(d); }
  d.textContent = core; b.classList.toggle('ready', full);
}
const saleOpen = () => devOpen() && !S.hack && !S.desk;
function renderSale() {
  const box = $('#saleView'); if (!box) return;
  if (!S.meta.sales) { renderSale1(box); return; }
  const core = S.dev.core, cap = coreCap(), seed = seedFor(core), r = seedRatio(), full = core >= cap;
  const say = core < 1 ? '핵심기술을 먼저 만들어요.<br>연구소에서 연구!'
    : full ? '핵심기술을 최대까지 모았어요!<br>더 해도 얻을 게 없으니 <b>지금 팔아도 돼요.</b>'
    : '핵심기술을 ' + (cap - core) + '개 더 만들 수 있어요.<br>다 모으면 시드 <b>' + seedFor(cap) + '</b>개!';
  const can = core >= 1 && !busy && !labBusy;
  setHTML(box, '<div class="grad sale-page"><div class="grad-top">' + tile('briefcase', '#e5c07b', true) +
    '<div><div class="muted">회사 매각</div><div class="title-big">' + coName(S.meta.coN) + '</div><div class="muted">' + fmtTime(S.coT) + ' 운영</div></div>' +
    '<span class="spacer"></span><div class="credit-box"><div class="muted">받을 시드</div><div class="credit huge seed">' + seed + '</div></div></div>' +
    '<div class="sale-cols"><div class="sale-wrap">' +
    coreBoxHTML() +
    '<div class="sale-main" id="saleCalc"><div class="sale-k">회사 매각 시 받는 시드</div>' +
    '<div class="sale-f">(보유 핵심기술 수)² × (시드 배수)</div>' +
    '<div class="sale-n">' + core + '² × ' + r + ' = <b>' + seed + '</b></div></div>' +
    '<div class="sale-say"><img src="' + SIMG() + '" alt="심심이"><div class="sale-bub">' + say + '</div></div>' +
    '<button class="hub-btn sale-go' + (full && can ? ' ready' : '') + '" id="btnSaleGo"' + (can ? '' : ' disabled') + '>' + tile('briefcase', '#8fd16a', true) +
    '<div class="sg-t"><b>' + (core < 1 ? '핵심기술 1개 이상 필요' : coName(S.meta.coN) + ' 매각') + '</b><span>' + (core < 1 ? '연구소에서 핵심기술 만들기' : '시드 ' + seed + '개 받기') + '</span></div>' +
    (full && can ? '<em>매각 추천</em>' : '') + '</button></div>' + vaultSideHTML(false) + '</div></div>');
}
// 첫 회사: 회사를 팔고 나간다는 것만 (시드·다음 회사·바탕화면은 비밀)
function renderSale1(box) {
  const core = S.dev.core, can = core >= 1 && !busy && !labBusy;
  setHTML(box, '<div class="grad sale-page"><div class="grad-top">' + tile('briefcase', '#e5c07b', true) +
    '<div><div class="muted">회사 매각</div><div class="title-big">' + coName(S.meta.coN) + '</div><div class="muted">' + fmtTime(S.coT) + ' 운영</div></div></div>' +
    '<div class="sale-cols"><div class="sale-wrap">' + coreBoxHTML() +
    '<div class="sale-say"><img src="' + SIMG() + '" alt="심심이"><div class="sale-bub">' + (core < 1 ? '핵심기술이 있어야 팔 수 있어요.<br>연구소에서 연구!' : '회사를 팔고 나갑니다.') + '</div></div>' +
    '<button class="hub-btn sale-go' + (can ? ' ready' : '') + '" id="btnSaleGo"' + (can ? '' : ' disabled') + '>' + tile('briefcase', '#8fd16a', true) +
    '<div class="sg-t"><b>' + (core < 1 ? '핵심기술 1개 이상 필요' : coName(S.meta.coN) + ' 매각') + '</b><span>' + (core < 1 ? '연구소에서 핵심기술 만들기' : '보유 핵심기술 ' + core + '개') + '</span></div></button>' +
    '</div>' + vaultSideHTML(true) + '</div></div>');
}
// 매각 탭: 왼쪽 위 보유 핵심기술 칸 (한도만큼, 가진 만큼 채움)
let vaultPick = 1, vaultNew = 0;
function coreBoxHTML() {
  const core = S.dev.core, cap = coreCap(), full = core >= 1 && core >= cap;
  return '<div class="core-have"><div class="ch-top"><span class="muted">보유 핵심기술</span><span class="ch-n"><b>' + core + '</b> / ' + cap + (full ? ' <span class="sale-full">최대</span>' : '') + '</span></div>' +
    '<div class="core-cells" id="coreCells">' + Array.from({ length: Math.max(cap, core) }, (_, i) => '<i class="cc' + (i < core ? ' on' : '') + '">' + (i < core ? giSvg('processor') : '') + '</i>').join('') + '</div></div>';
}
// 매각 탭 오른쪽 옆: 저장함. 개수 골라 넣기 + 넣은 만큼 아래에 쌓임
function vaultSideHTML(first) {
  const core = S.dev.core, n = S.meta.vault, next = B.VAULT_TOOLS.find(t => t.n > n);
  vaultPick = Math.max(1, Math.min(vaultPick, core || 1));
  const lock = S.hack || core < 1 || busy || labBusy, SHOW = 60;
  const stack = Array.from({ length: Math.min(n, SHOW) }, (_, i) => '<i class="vs' + (i >= Math.min(n, SHOW) - vaultNew ? ' new' : '') + '" style="--d:' + Math.max(0, i - (Math.min(n, SHOW) - vaultNew)) * 60 + 'ms">' + giSvg('processor') + '</i>').join('');
  vaultNew = 0;
  return '<aside class="sale-side"><div class="core-vault"><div class="cv-top"><img src="' + DIMG('card_file_box_3d') + '" alt=""><div><span class="muted">핵심기술 저장함</span><b>' + n + '개</b></div></div>' +
    (first ? '' : '<div class="cv-desc">넣어 두면 영구 사내 도구가 열려요' + (next ? '<br><span class="muted">다음 도구까지 ' + (next.n - n) + '개</span>' : '') + '</div>') +
    '<div class="cv-pick"><button class="btn small" data-vp="-1"' + (lock || vaultPick <= 1 ? ' disabled' : '') + '><i class="codicon codicon-remove"></i></button><b id="vaultPickN">' + (core < 1 ? 0 : vaultPick) + '</b>' +
    '<button class="btn small" data-vp="1"' + (lock || vaultPick >= core ? ' disabled' : '') + '><i class="codicon codicon-add"></i></button><button class="btn small" data-vp="max"' + (lock || vaultPick >= core ? ' disabled' : '') + '>전부</button></div>' +
    '<button class="btn primary" id="btnVaultGo"' + (lock ? ' disabled' : '') + '><i class="codicon codicon-archive"></i> ' + (core < 1 ? 0 : vaultPick) + '개 넣기</button>' +
    '<div class="vault-stack" id="vaultStack">' + (n ? stack + (n > SHOW ? '<span class="vs-more">+' + (n - SHOW) + '</span>' : '') : '<span class="muted">비어 있음</span>') + '</div></div></aside>';
}
// 핵심기술 저장: 하나씩, 다시 꺼낼 수 없음. 한도 칸이 비어서 다시 연구 가능
function vaultStore(from, n = 1) {
  if (S.dev.core < 1 || S.hack || S.desk || busy || labBusy) return;
  n = Math.max(1, Math.min(n, S.dev.core));
  S.dev.core -= n; S.meta.vault += n; S.coVault = (S.coVault || 0) + n; xp('e_vault'); if (S.meta.sales) xp('e_vault2');
  log('mv core' + (n > 1 ? ' ×' + n : '') + ' ~/저장함/  →  저장함 ' + S.meta.vault + '개', 'ok');
  play('store');
  // 첫 회사엔 바탕화면 탭이 없으니 매각 탭으로, 그 뒤로는 바탕화면 탭으로 날아감
  const stackEl = $('#vaultStack'), to = stackEl && stackEl.offsetParent ? stackEl : S.meta.sales ? $('#btnPeek') : $('#navSale');
  // 칸에서 빠지는 핵심기술이 저장함 더미로 날아감 (다시 그리기 전에 한꺼번에)
  const cells = [...document.querySelectorAll('#coreCells .cc.on')].slice(-n).reverse();
  if (cells.length) cells.slice(0, 8).forEach(c => flyTo(c, to, giSvg('processor'))); else flyTo(from, to, giSvg('processor'));
  vaultNew = n;
  save(); renderAll(); tutEvent('vault');
}
// 저장함 창 (바탕화면)
function vaultHTML() {
  const n = S.meta.vault, next = B.VAULT_TOOLS.find(t => t.n > n);
  return '<div class="grad vault-page"><div class="grad-top"><img class="vt-big" src="' + DIMG('card_file_box_3d') + '" alt="">' +
    '<div><div class="muted">핵심기술 저장함</div><div class="title-big">' + n + '개</div><div class="muted">' + (next ? '다음 도구까지 ' + (next.n - n) + '개' : '모든 도구 열림') + '</div></div></div>' +
    '<div class="win-line">회사 도중 핵심기술을 넣어 두면 <b>영구 사내 도구(자동화)</b>가 하나씩 열려요</div>' +
    '<div class="vt-list">' + B.VAULT_TOOLS.map(t => { const on = n >= t.n;
      return '<div class="vt-row' + (on ? ' on' : '') + '"><span class="vt-n">' + t.n + '</span>' + tile(t.icon, on ? t.color : '#5a5a5a') +
        '<div class="vt-t"><b>' + t.name + '</b><span>' + t.desc + '</span></div>' +
        (on ? (t.soon ? '<span class="soon">준비 중</span>' : '<i class="codicon codicon-pass-filled ok"></i>') : '<i class="codicon codicon-lock"></i>') + '</div>'; }).join('') + '</div>' +
    '<div class="vt-foot muted">회사 도중 매각 탭에서 넣기 · 꺼낼 수 없음 · 도구는 다음 회사부터</div></div>';
}
$('#saleView').addEventListener('click', e => {
  if (e.target.closest('#btnSaleGo')) { askSellCo(); return; }
  const v = e.target.closest('[data-vp]'); if (v && !v.disabled) { vaultPick = v.dataset.vp === 'max' ? S.dev.core : vaultPick + +v.dataset.vp; play('click'); renderSale(); return; }
  const g = e.target.closest('#btnVaultGo'); if (g && !g.disabled) { const n = vaultPick; vaultPick = 1; vaultStore(g, n); }
});

// --- 코파일럿(에이전트): 강화창에 장착 ---
const copRate = (lvl) => { const c = aiById.copilot_x; return workReward(lvl) * (1 - c.miss * (1 - lib('tensorflow'))) * c.cps * B.AI_SPEED * (1 + 0.1 * up('aispd')) * (1 + lib('react')) / avgLen(lvl); };
function renderCop() {
  const row = $('#copRow'); row.hidden = !hasTech('evo_copilot');
  if (row.hidden) return;
  const owned = aiOwned('copilot_x'), eq = S.cop.slice(0, forgeCount()).filter(Boolean).length, on = !!S.cop[S.fw];
  const ic = '<img src="assets/ai/githubcopilot.svg" alt="">';
  setHTML($('#copBody'), on ? ic + '<span class="nm">작업 중</span><span class="muted">' + won(copRate(S.lvl)) + '/초</span><button class="btn small" data-cop="off">빼기</button><div class="ai-line" id="copLine"></div>'
    : owned > eq ? ic + '<span class="muted">코파일럿(에이전트) 대기 ' + (owned - eq) + '명</span><button class="btn small primary" data-cop="on">장착</button>'
    : ic + '<span class="muted">코파일럿(에이전트) 고용 시 여기 장착</span>');
}
function copToggle(on) {
  if (on) { const eq = S.cop.slice(0, forgeCount()).filter(Boolean).length; if (aiOwned('copilot_x') <= eq) return; S.cop[S.fw] = true; }
  else S.cop[S.fw] = false;
  delete workers['f' + S.fw]; play(on ? 'buy' : 'click'); save(); renderForge();
}
function copTick(now, dt) {
  const c = aiById.copilot_x;
  for (let i = 0; i < forgeCount(); i++) {
    if (!S.cop[i]) continue;
    const lvl = i === S.fw ? S.lvl : S.lvl2, key = 'f' + i;
    let w = workers[key];
    if (!w || w.lvl !== lvl) w = workers[key] = Object.assign(newJob({ lvl }), { lvl });
    if (w.missUntil) { if (now >= w.missUntil) delete workers[key]; continue; }
    w.pos += c.cps * B.AI_SPEED * (1 + 0.1 * up('aispd')) * (1 + lib('react')) * dt;
    if (w.pos >= w.len) {
      if (Math.random() < c.miss * (1 - lib('tensorflow'))) { const l = AI_MISS.copilot; w.missMsg = l[Math.floor(Math.random() * l.length)]; w.missUntil = now + 1500; }
      else {
        const r = workReward(lvl); earn(r); delete workers[key];
        if (view === 'forge' && i === S.fw) { const el = $('#copRow'); if (el && !el.hidden) { const b = el.getBoundingClientRect(); floatText('+' + won(r), b.right - 80, b.top - 6); } }
      }
    }
  }
  const cl = $('#copLine'); if (cl) {
    const w = workers['f' + S.fw];
    if (!w) cl.textContent = ''; else if (w.missUntil) { cl.classList.add('miss'); cl.textContent = w.missMsg; }
    else { cl.classList.remove('miss'); cl.textContent = w.text.slice(0, Math.floor(w.pos / w.len * w.text.length)).replace(/\n/g, ' ↵ ').slice(-40) + '▌'; }
  }
}
// --- 매크로 ---
// 강화 매크로: 강화창마다 하나씩 (macros[0] = build.sh, macros[1] = build2.sh). 두 개가 동시에 돌아감
const macros = [null, null]; // { target, next, wait, hold, cnt, st: 이번 기록 }
const wl = (w) => w === S.fw ? S.lvl : S.lvl2;                  // 창 w의 지금 언어
const setWl = (w, v) => { if (w === S.fw) S.lvl = v; else S.lvl2 = v; };
const MS = (w) => S.meta.macs[w];
const macName = (w) => hasTech('forge2') ? '강화 매크로 ' + (w + 1) : '강화 매크로';
const wTag = (w) => hasTech('forge2') ? '[build' + (w ? '2' : '') + '.sh] ' : '';
const anyMacro = () => macros.some(Boolean);
// ----- 구매 예약: 하나만. 돈이 모이면 자동으로 삼 (강화 매크로는 그동안 돈을 안 씀) -----
const resvOn = () => !LEGACY && vaultHas('resv');
function resvInfo(r) {
  if (!r) return null;
  if (r.k === 'ai') { const a = aiById[r.id]; return a && { name: a.name + ' 고용', price: hirePrice(a), ok: !hackRule('hand'), buy: () => { S.ais[a.id] = aiOwned(a.id) + 1; S.co.hired[a.id] = 1; xp('e_hire'); } }; }
  if (r.k === 'glasses') { const p = Math.round(B.GLASSES.price(S.runBest) * itemDisc()); return { name: 'AI 안경 1개', price: p, ok: true, buy: () => { S.items.glasses++; } }; }
  if (r.k === 'skip') return { name: LV[r.i].name + ' 스킵권', price: skipP(r.i), ok: isPassed(r.i), buy: () => { S.items.skip[r.i] = (S.items.skip[r.i] || 0) + 1; } };
  if (r.k === 'pc') { const t = SLOTS_TIERS[r.tier]; return t && { name: t.name, price: Math.round(t.price * itemDisc()), ok: r.tier === S.tier + 1 && !hackRule('potato'), buy: () => { S.tier = r.tier; S.co.buyPc = true; xp('e_pc'); } }; }
  return null;
}
const resvSame = (a, b) => !!a && !!b && a.k === b.k && a.id === b.id && a.i === b.i && a.tier === b.tier;
function resvToggle(r) {
  if (resvSame(S.resv, r)) { S.resv = null; toast('구매 예약 취소'); }
  else { S.resv = r; const f = resvInfo(r); toast('구매 예약: ' + f.name + ' · ' + won(f.price)); log('구매 예약: ' + f.name + ' (' + won(f.price) + ')', 'p'); }
  play('click'); save(); renderAll();
}
function resvTick() {
  const f = resvInfo(S.resv); if (!S.resv) return;
  if (!f || !f.ok) { toast('구매 예약 취소 (구매 불가)', true); S.resv = null; save(); renderAll(); return; }
  if (S.money < f.price || busy) return;
  S.money -= f.price; f.buy(); S.resv = null;
  play('buy'); log('구매 예약 완료: ' + f.name + '  -' + won(f.price), 'ok'); toast(f.name + ' 구매 완료');
  save(); renderAll();
}
// 상점 줄: 마우스를 올리고 R 키 → 구매 예약 (한 번 더 누르면 취소)
function buyKeyMark(list) {
  list.querySelectorAll('.item').forEach(row => {
    if (row.querySelector('.buy-key') || !row.querySelector(':scope > button.btn')) return;
    const t = document.createElement('span'); t.className = 'buy-key'; t.innerHTML = '<kbd>S</kbd> 구입';
    const tag = row.querySelector(':scope > .resv-tag'), body = row.querySelector(':scope > .body');
    if (tag) tag.before(t); else if (body) body.after(t); else row.appendChild(t);
  });
}
function resvMark(row, r) {
  row.dataset.resv = JSON.stringify(r);
  const old = row.querySelector('.resv-tag'); if (old) old.remove();
  const t = document.createElement('span'); const on = resvSame(S.resv, r);
  t.className = 'resv-tag' + (on ? ' on' : '');
  t.innerHTML = on ? '<i class="codicon codicon-bookmark"></i> 예약됨 <kbd>R</kbd> 취소' : '<kbd>R</kbd> 구매 예약';
  const body = row.querySelector(':scope > .body'); if (body) body.after(t); else row.appendChild(t);
}
document.addEventListener('keydown', e => {
  if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !resvOn()) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !$('#modal').hidden || !$('#lobby').hidden || S.desk || peek) return;
  const row = [...document.querySelectorAll('[data-resv]')].find(el => el.matches(':hover')); if (!row) return;
  e.preventDefault(); resvToggle(JSON.parse(row.dataset.resv));
});
const MAC_TXT = { done: { stop: '멈춤', store: '보관하고 다시', sell: '판매하고 다시' }, boom: { go: '계속', stop: '멈춤' }, money: { stop: '멈춤', wait: '기다림' }, bk: { chk: '체크한 대로', on: '항상', off: '안 씀' } };
function renderMacroOpts() {
  const M = MS(S.fw), macro = macros[S.fw];
  $('#macroTitle').textContent = macName(S.fw);
  $('#macroOpts').hidden = !S.meta.macOpen; $('#macroGear').classList.toggle('on', !!S.meta.macOpen);
  document.querySelectorAll('#macroOpts [data-mo]').forEach(s => { if (s.value !== String(M[s.dataset.mo])) s.value = M[s.dataset.mo]; });
  $('#macroOpts .sub').hidden = M.done !== 'store';
  const st = macro && macro.st;
  setHTML($('#macroNote'), st
    ? '<b>' + (macro.hold ? '<i class="codicon codicon-bookmark"></i> 구매 예약 먼저 · 돈 모으는 중' : macro.wait ? '<i class="codicon codicon-loading codicon-modifier-spin"></i> 돈 모이는 중' : '<i class="codicon codicon-sync codicon-modifier-spin"></i> 강화 중') + '</b>' +
      (M.done === 'store' && M.up ? ' · 목표 ' + lvName(macro.target) + ' 보관 ' + macro.cnt + '/' + M.up : '') + '<br>시도 ' + st.tries + ' · 성공 ' + st.ok + ' · 파괴 ' + st.boom +
      (st.stored ? ' · 보관 ' + st.stored : '') + (st.sold ? ' · 판매 ' + st.sold : '') + (st.skips ? ' · 스킵권 ' + st.skips : '') + '<br>쓴 돈 ' + won(st.spent) + (st.got ? ' · 판매로 번 돈 ' + won(st.got) : '')
    : '도착하면 <b>' + MAC_TXT.done[M.done] + (M.done === 'store' && M.up ? ' (' + M.up + '개마다 다음 언어)' : '') + '</b> · 파괴되면 <b>' + MAC_TXT.boom[M.boom] + '</b> · 돈 부족 <b>' + MAC_TXT.money[M.money] + '</b>' + (M.skip === 'on' ? ' · 스킵권 <b>사용</b>' : ''));
}
$('#sbResv').onclick = () => { if (S.resv) { S.resv = null; toast('구매 예약 취소'); play('click'); save(); renderAll(); } };
$('#macroGear').onclick = () => { S.meta.macOpen = !S.meta.macOpen; play('click'); save(); renderMacroOpts(); };
$('#macroSel').onchange = (e) => { MS(S.fw).target = +e.target.value; save(); };
$('#macroOpts').addEventListener('change', e => { const s = e.target.closest('[data-mo]'); if (!s) return; MS(S.fw)[s.dataset.mo] = s.dataset.mo === 'up' ? +s.value : s.value; s.blur(); play('click'); save(); renderForge(); });
function macroStart() {
  xp('e_macro');
  const w = S.fw;
  if (macros[w]) { macroStop('직접 멈춤', w); return; }
  const target = +$('#macroSel').value;
  if (!(target > S.lvl)) { toast('목표가 지금 언어(+' + S.lvl + ') 이하', true); return; }
  macroGo(w, target); play('click');
}
function macroGo(w, target, why) {
  MS(w).target = target;
  macros[w] = { target, next: 0, wait: false, hold: false, cnt: 0, st: { tries: 0, ok: 0, boom: 0, stored: 0, sold: 0, skips: 0, spent: 0, got: 0 } };
  log((why ? '[' + why + '] ' : '') + macName(w) + ' 시작 → 목표 ' + lvName(target), 'p');
  renderForge();
}
// w 없이 부르면 둘 다 멈춤
function macroStop(msg, w) {
  if (w == null) { macroStop(msg, 0); macroStop(msg, 1); return; }
  const m = macros[w]; if (!m) return;
  const st = m.st; macros[w] = null;
  if (msg) { log(macName(w) + ' 끝: ' + msg + ' (시도 ' + st.tries + ' · 성공 ' + st.ok + ' · 파괴 ' + st.boom + (st.stored ? ' · 보관 ' + st.stored : '') + (st.sold ? ' · 판매 ' + st.sold : '') + ')', 'dim'); toast(macName(w) + ': ' + msg); }
  renderForge();
}
function macroTick(now) {
  macroTickW(0, now);
  if (hasTech('forge2')) macroTickW(1, now);
}
// 창이 보이는 쪽이면 강화 애니메이션, 뒤쪽(다른 탭)이면 바로 결과만
const backupFor = (w, l) => LV[l].d > 0 && !hackRule('nobackup') && (MS(w).bk === 'chk' ? $('#backupChk').checked : MS(w).bk === 'on');
function bestSkip(l, target) {
  for (let i = target - 1; i > l; i--) { if (i <= Math.min(freeSkip(), TOP())) return { i, free: true }; if (skipCnt(i) > 0) return { i, free: false }; }
  return null;
}
function macroTickW(w, now) {
  const m = macros[w]; if (!m || now < m.next || exam) return;
  const act = w === S.fw; if (act && busy) return;
  const M = MS(w), l = wl(w);
  if (l >= m.target) {
    S.meta.stat.macroGoal = 1;
    const nm = LV[l].name + '(+' + l + ')';
    if (M.done === 'store') {
      if (S.slots.length >= slotsMax() && autoOn('sell')) autoSell();
      if (S.slots.length >= slotsMax()) { macroStop('보관함 꽉 참 (' + nm + ' 도착)', w); return; }
      storeW(w); m.st.stored++; m.cnt++;
      if (M.up && m.cnt >= M.up && m.target < TOP()) {
        m.target++; m.cnt = 0; M.target = m.target;
        log(macName(w) + ': ' + nm + ' ' + M.up + '개 보관 → 목표를 ' + lvName(m.target) + '(으)로', 'p');
      }
      m.next = now + 500; renderForge(); return;
    }
    if (M.done === 'sell' && l > 0) { const p = sellOf(l); sellW(w); m.st.sold++; m.st.got += p; m.next = now + 500; renderForge(); return; }
    macroStop('목표 ' + nm + ' 도착', w); return;
  }
  // 구매 예약이 있으면 그것부터: 살 때까지 강화에 돈을 안 씀
  if (S.resv) { resvTick(); if (S.resv) { if (!m.hold) { m.hold = true; renderForge(); } m.next = now + 400; return; } }
  if (m.hold) { m.hold = false; renderForge(); }
  // 스킵권: 목표보다 낮은 단계 중 가장 높은 걸로 건너뜀
  if (M.skip === 'on') { const sk = bestSkip(l, m.target); if (sk) { skipW(w, sk); m.st.skips++; m.next = now + 300; renderForge(); return; } }
  const useB = backupFor(w, l);
  if (act && M.bk !== 'chk') $('#backupChk').checked = useB;
  if (S.money < costOf(l) + (useB ? backupOf(l) : 0)) {
    if (M.money === 'wait') { if (!m.wait) { m.wait = true; renderForge(); } m.next = now + 400; return; }
    macroStop('돈 부족', w); return;
  }
  if (m.wait) m.wait = false;
  if (act) {
    m.next = now + 250;
    const before = S.money; enhance();
    if (busy) { m.st.tries++; m.st.spent += before - S.money; }
  } else { m.next = now + 600; bgEnhance(w, useB, m); }
}
// 뒤쪽 창 강화: 애니메이션 없이 결과만 (성공·파괴만 터미널에 적음)
function bgEnhance(w, useB, m) {
  const l = wl(w), L = LV[l], cost = costOf(l) + (useB ? backupOf(l) : 0);
  S.money -= cost; S.stats.tries++; m.st.tries++; m.st.spent += cost;
  const r = Math.random() * 100, P = pOf(l), D = dOf(l);
  enhStat(l, P, r < P ? 'ok' : r < P + D ? (useB ? 'saved' : 'boom') : 'fail', useB);
  if (r < P) {
    setWl(w, l + 1); m.st.ok++;
    const isNew = reach(l + 1);
    log(wTag(w) + 'Build succeeded. ' + L.name + ' → ' + LV[l + 1].name + ' (+' + (l + 1) + ')', 'ok');
    if (isNew) log('새 언어 발견: ' + LV[l + 1].name + '  (도감 추가)', 'warn');
    if (l + 1 >= DEV_LV && !S.sawTop) { S.sawTop = true; macroStop(); setTimeout(topReached, 600); }
  } else if (r < P + D) {
    S.stats.booms++;
    if (useB) { log(wTag(w) + 'git reset --hard HEAD  →  백업 덕분에 ' + L.name + ' 무사함', 'warn'); S.meta.stat.saves = (S.meta.stat.saves || 0) + 1; }
    else {
      const fallTo = undoTo(l); insure(l);
      setWl(w, fallTo); m.st.boom++;
      log(wTag(w) + L.name + '(+' + l + ')이(가) 날아갔습니다. ' + (fallTo ? LV[fallTo].name + '(+' + fallTo + ')까지만 내려갑니다.' : '실행파일부터 다시.'), 'bad');
      if (MS(w).boom === 'stop') macroStop(L.name + '(+' + l + ') 파괴', w);
    }
  }
  save();
}
function storeW(w) {
  if (w === S.fw) { storeCurrent(); return; }
  S.slots.push({ id: S.nextId++, lvl: S.lvl2, ai: null }); storedStat(S.lvl2);
  log(wTag(w) + 'cp ' + LV[S.lvl2].id + ' ~/내컴퓨터/  →  ' + LV[S.lvl2].name + '(+' + S.lvl2 + ') 보관 완료', 'ok');
  S.lvl2 = 0; save(); renderAll();
}
function sellW(w) {
  if (w === S.fw) { sellCurrent(); return; }
  const p = sellOf(S.lvl2); addMoney(p); xp('e_sell'); log(wTag(w) + LV[S.lvl2].name + '(+' + S.lvl2 + ') 판매  +' + won(p), 'ok');
  S.lvl2 = 0; save(); renderAll();
}
function skipW(w, sk) {
  if (!sk.free) skipTake(sk.i); xp('e_skip');
  setWl(w, sk.i); reach(sk.i);
  log(wTag(w) + 'git checkout ' + LV[sk.i].id + '  →  스킵권으로 ' + LV[sk.i].name + '(+' + sk.i + ')부터' + (sk.free ? '' : ' (남은 ' + skipCnt(sk.i) + '장)'), 'p');
  if (w === S.fw) retrigger($('#fIcon'), 'pop');
  save(); renderAll();
}

// 강화 한 번의 결과 기록 (업적용). from = 강화 전 단계, p = 성공 확률
function enhStat(from, p, res, useB) {
  const st = S.meta.stat, co = S.co;
  xp('e_enh'); if (useB) { xp('e_bk'); st.backups = (st.backups || 0) + 1; co.bk++; if (co.freeBk > 0) co.freeBk--; }
  if (res === 'ok') { co.streak++; st.streakBest = Math.max(st.streakBest || 0, co.streak); } else co.streak = 0;
  if (p <= 25) { co.low = res === 'ok' ? co.low + 1 : 0; if (co.low >= 3) flag('low3'); }
  if (from === DEV_LV) { if (res === 'ok') st.hsBoomRow = 0; else if (res === 'boom') st.hsBoomRow = (st.hsBoomRow || 0) + 1; }
  if (res === 'boom') { co.booms++; xp('e_boom'); if (from >= DEV_LV) co.hsBoomAt = S.coT; }
  if (res === 'ok' && from + 1 === DEV_LV) {
    if (!co.bk) flag('nobk');
    if (co.hsBoomAt >= 0 && S.coT - co.hsBoomAt <= 600) flag('phoenix');
  }
}
function flag(id) { S.meta.flag[id] = 1; }
// Undo: 파괴될 때 확률로 한 단계만 하락 / Insurance: 판매가 일부를 보험금으로
const undoTo = (l) => hlib('undo') && l > 1 && Math.random() * 100 < hlib('undo') ? l - 1 : 0;
function insure(l) { const p = Math.round(sellOf(l) * hlib('insure') / 100); if (p > 0) { earn(p); log('Insurance: 보험금 +' + won(p), 'ok'); } }
function xp(id) { if (!S.meta.flag[id]) S.meta.flag[id] = 1; }
function enhance() {
  if (busy || S.lvl >= TOP()) return;
  if (hxS().cat) { toast('고양이가 강화 버튼 위에 앉아 있어요 · 쓰다듬기', true); retrigger($('#hxCat'), 'pet'); return; }
  if (hackRule('slot')) { slotPull(false); return; }
  if (hxS().frz) { toast('똥컴이 응답하지 않아요 · 발로 차기!', true); return; }
  if (hxS().tangle) { toast('엉킨 코드부터 풀어야 해요', true); retrigger($('#hxPuzzle'), 'shake'); return; }
  const useB = $('#backupChk').checked && LV[S.lvl].d > 0 && !hackRule('nobackup');
  const cost = costOf(S.lvl) + (useB ? backupOf(S.lvl) : 0);
  if (S.money < cost) { toast('돈 부족 · 내 컴퓨터에서 벌기', true); return; }
  S.money -= cost; S.stats.tries++;
  busy = true; renderForge(); renderStatus();
  const L = LV[S.lvl];
  const P0 = pOf(S.lvl); heatAdd();
  log(wTag(S.fw) + `$ build --from ${L.id} --to ${S.lvl + 1 <= S.best.lvl ? LV[S.lvl + 1].id : '???'}` + (useB ? ' --backup' : ''), 'p');
  play('build');
  setTimeout(() => {
    busy = false;
    const r = Math.random() * 100, P = P0, D = dOf(S.lvl);
    const card = $('#forgeCard'), icon = $('#fIcon');
    if (r < P) {
      enhStat(S.lvl, P, 'ok', useB);
      S.lvl++; S.pity = 0; if (macros[S.fw]) macros[S.fw].st.ok++; hxRes('성공');
      if (hackRule('spaghetti') && S.lvl < TOP() && Math.random() < HX.spaghetti.p) setTimeout(() => { if (S.hack && !hxS().tangle) tangleStart(false); }, 500);
      const isNew = reach(S.lvl);
      log(`Build succeeded. ${L.name} → ${LV[S.lvl].name} (+${S.lvl})`, 'ok');
      play('success'); retrigger(icon, 'pop'); retrigger(card, 'ok-flash');
      if (P <= B.LUCKY_P) { luckyEffect(P); if (lib('leftpad')) { const bonus = costOf(S.lvl - 1) * lib('leftpad'); earn(bonus); log('left-pad 보너스 +' + won(bonus), 'ok'); } }
      if (isNew) { log(`새 언어 발견: ${LV[S.lvl].name}  (도감 추가)`, 'warn'); }
      if (S.lvl === MAX && !S.sawKo) { S.sawKo = true; macroStop(); setTimeout(koEnding, 900); }
      else if (S.lvl >= DEV_LV && !S.sawTop) { S.sawTop = true; macroStop(); setTimeout(topReached, 900); }
    } else if (r < P + D && !(!useB && (napSave() ? (log('자고 있던 고양이가 몸으로 막았어요! 파괴 → 실패 (고양이 집사)', 'ok'), true) : usbSave() ? (log('USB로 백업해 둔 덕분에 살았어요! 파괴 → 실패 (남은 USB ' + hxS().usb + '개)', 'ok'), true) : false))) {
      S.stats.booms++; S.pity = 0; grumpyAdd('boom'); hxRes('파괴');
      enhStat(S.lvl, P, useB ? 'saved' : 'boom', useB);
      log(BOOM_MSGS[L.id], 'bad');
      if (useB) {
        log(`git reset --hard HEAD  →  백업 덕분에 ${L.name} 무사함`, 'warn');
        S.meta.stat.saves = (S.meta.stat.saves || 0) + 1;
        play('fail'); retrigger(card, 'shake');
      } else {
        const fallTo = undoTo(S.lvl); insure(S.lvl);
        if (macros[S.fw]) { macros[S.fw].st.boom++; if (MS(S.fw).boom === 'stop') macroStop(L.name + '(+' + S.lvl + ') 파괴', S.fw); }
        log(`${L.name}(+${S.lvl})이(가) 날아갔습니다. ` + (fallTo ? `운 좋게 ${LV[fallTo].name}(+${fallTo})까지만 내려갑니다. (Undo)` : '실행파일부터 다시 시작합니다.'), 'bad');
        play('boom');
        retrigger(card, 'shake'); retrigger(card, 'boom-flash');
        icon.classList.add('dead');
        const sb = document.querySelector('.statusbar'); sb.classList.add('boom');
        busy = true;
        setTimeout(() => { busy = false; icon.classList.remove('dead'); sb.classList.remove('boom'); S.lvl = fallTo; save(); renderAll(); }, 700);
        save(); renderStatus(); tutEvent('enhance'); return;
      }
    } else {
      enhStat(S.lvl, P, 'fail', useB); grumpyAdd('fail'); hxRes('실패');
      log('Build failed: ' + FAIL_MSGS[Math.floor(Math.random() * FAIL_MSGS.length)], 'warn');
      if (lib('redux')) { S.pity = (S.pity || 0) + lib('redux'); log('Redux: 다음 성공 확률 +' + S.pity + '%', 'dim'); }
      play('fail');
    }
    save(); renderAll(); tutEvent('enhance');
  }, 420);
}

// 낮은 확률을 뚫었을 때
function luckyEffect(p) {
  S.stats.lucky++;
  const card = $('#forgeCard'), icon = $('#fIcon'), stamp = $('#stamp');
  stamp.textContent = `${pct(p)} 뚫음!`;
  retrigger(stamp, 'show'); retrigger(card, 'lucky');
  sparks(icon, 40);
  setTimeout(() => play('coin', 1.3), 120);
  log(`★ 성공 확률 ${pct(p)}를 뚫었습니다`, 'warn');
  {
    retrigger(document.getElementById('app'), 'jackpot');
    setTimeout(() => { sparks(icon, 30); play('success', 1.25); }, 350);
  }
}

// 시작 언어: 강화창이 그 전 단계면 공짜·100%로 한 번에 촤르륵 올라감 (1초 남짓)
let climbing = false;
function climbCheck() {
  const st = startLv(); if (!st) return;
  if (S.lvl2 < st && hasTech('forge2')) { S.lvl2 = st; reach(st); }
  if (climbing || busy || S.lvl >= st || exam || deskBusy || !$('#desk').hidden) return;
  climbing = busy = true;
  const from = S.lvl, step = Math.min(160, Math.round(B.CLIMB_MS / (st - from)));
  log(wTag(S.fw) + '$ build --from ' + LV[from].id + ' --to ' + LV[st].id + ' --fast  (시작 언어)', 'p');
  const go = () => {
    if (S.desk) { climbing = busy = false; return; }
    S.lvl++; reach(S.lvl); play('key', 1 + S.lvl * 0.04);
    retrigger($('#fIcon'), 'pop'); renderForge();
    if (S.lvl < st) { setTimeout(go, step); return; }
    climbing = busy = false; play('success'); retrigger($('#forgeCard'), 'ok-flash');
    log('Build succeeded. → ' + LV[st].name + ' (+' + st + ')', 'ok');
    save(); renderAll();
  };
  setTimeout(go, step);
}
function storedStat(lvl) { S.co.stores++; xp('e_store'); const m = S.meta.stat.storedLv = S.meta.stat.storedLv || {}; m[lvl] = 1; }
function storeCurrent() {
  if (busy && !climbing) return;
  if (busy) { setTimeout(storeCurrent, 150); return; }   // 시작 언어로 올라가는 중이면 끝나고 보관
  if (S.slots.length >= slotsMax()) { toast('보관함 꽉 참 · 컴퓨터 업그레이드 또는 정리', true); tutEvent('store'); return; }
  const L = LV[S.lvl];
  S.slots.push({ id: S.nextId++, lvl: S.lvl, ai: null }); storedStat(S.lvl);
  log(`cp ${L.id} ~/내컴퓨터/  →  ${L.name}(+${S.lvl}) 보관 완료`, 'ok');
  if (view === 'forge') flyToPC($('#fIcon'));
  if (countSame(S.lvl) === B.EXAM_FEE && !isPassed(S.lvl)) log(`${L.name} ${B.EXAM_FEE}개 · 시험 가능`, 'dim');
  play('store'); S.lvl = 0; save(); renderAll();
  tutEvent('store');
}
// 보관: 언어 아이콘이 왼쪽 '내 컴퓨터' 탭으로 날아감
function flyToPC(from) { flyTo(from, document.querySelector('#activity [data-view=pc]')); }
function flyTo(from, to, src) {
  if (!from || !to || !from.offsetParent || !to.offsetParent) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const f = document.createElement(src ? 'div' : 'img'); f.className = 'fly-ic' + (src ? ' core' : ''); if (src) f.innerHTML = src; else f.src = from.src;
  const sz = Math.min(a.width, 96); Object.assign(f.style, { left: a.left + a.width / 2 - sz / 2 + 'px', top: a.top + a.height / 2 - sz / 2 + 'px', width: sz + 'px', height: sz + 'px' });
  document.body.appendChild(f);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 },
             { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 60}px) scale(.75)`, opacity: 1, offset: 0.4 },
             { transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: .85 }],
            { duration: 600, easing: 'cubic-bezier(.45,.05,.55,.95)' }).onfinish = () => { f.remove(); retrigger(to, 'got'); };
}
function sellCurrent() {
  if (busy || !sellOf(S.lvl)) return;
  const p = sellOf(S.lvl);
  addMoney(p); xp('e_sell'); log(`${LV[S.lvl].name}(+${S.lvl}) 판매  +${won(p)}`, 'ok');
  play('coin'); S.lvl = 0; save(); renderAll();
}
// 최고 언어 스킵권: 쓰는 순간 숙달한 가장 높은 언어로
const topPassed = () => { for (let i = MAX; i > 0; i--) if (isPassed(i)) return i; return 0; };
const skipCnt = (i) => (S.items.skip[i] || 0) + (i && i === topPassed() ? S.items.topSkip || 0 : 0);
const skipKeys = () => { const k = Object.keys(S.items.skip).map(Number).filter(i => S.items.skip[i] > 0); if (S.items.topSkip > 0 && topPassed()) k.push(topPassed()); return k; };
function skipTake(i) { if (S.items.skip[i] > 0) S.items.skip[i]--; else S.items.topSkip--; }
function useSkip() {
  if (busy) return;
  const to = +$('#skipSel').value;
  const free = to <= Math.min(freeSkip(), TOP());
  if ((!free && !(skipCnt(to) > 0)) || to <= S.lvl) return;
  if (!free) skipTake(to); xp('e_skip');
  log('git checkout ' + LV[to].id + '  →  스킵권으로 ' + LV[to].name + '(+' + to + ')부터 시작', 'p');
  S.lvl = to; reach(to); play('buy'); retrigger($('#fIcon'), 'pop'); save(); renderAll();
}
function topReached() {
  if (!LEGACY) { achCheck(); renderForge(); if (!S.meta.tips.lab) { S.meta.tips.lab = 1; save(); whenFxIdle(labTutorial); } return; }
  modal('졸업할 수 있어요', '<b>' + LV[S.lvl].name + '(+' + S.lvl + ')</b>에 도착했어요.<br>졸업하면 <b>학점</b>을 받고, 졸업을 거듭하면 다음 언어가 열려요.',
    [{ t: '나중에' }, { t: '졸업하러 가기', primary: true, fn: () => { gradPage = 'reborn'; show('grad'); } }]);
}
function koEnding() {
  if (!LEGACY) return;
  modal('축하합니다', `<p style="margin:0 0 8px">마지막 언어 <b>한국어</b>에 도착했어요.</p><p class="muted" style="margin:0 0 8px">이제 코드를 말로 짭니다.<br>"로그인 페이지 만들어 줘"</p><p style="margin:0">이제 <b>졸업</b>할 수 있어요. 졸업하면 학점을 받아요.</p>`,
    [{ t: '나중에' }, { t: '졸업하러 가기', primary: true, fn: () => show('grad') }]);
}

$('#btnEnhance').onclick = enhance;
$('#btnStore').onclick = storeCurrent;
$('#btnSell').onclick = sellCurrent;
$('#btnSkip').onclick = useSkip;
$('#btnDev2').onclick = useDev;
$('#btnResearch').onclick = () => { if (hackRule('race')) needleStart(); else research(); };
$('#btnLabBack').onclick = () => show('forge');
$('#copRow').addEventListener('click', e => { const b = e.target.closest('[data-cop]'); if (b) copToggle(b.dataset.cop === 'on'); });
$('#btnMacro').onclick = macroStart;
$('#backupChk').onchange = (e) => { play('click'); e.target.blur(); renderForge(); };
document.addEventListener('keydown', e => {
  if (peek && e.key === 'Escape' && $('#dkWin').hidden) { closePeek(); return; }
  if (S.desk || peek) return;
  const free = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && $('#modal').hidden && $('#lobby').hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (view === 'forge' && e.code === 'KeyS' && free) { e.preventDefault(); const tutOn = S.tut >= 0 && S.tut < TUT.length && !tipQ; if (!$('#btnStore').disabled && (!tutOn || TUT[S.tut].wait === 'store')) storeCurrent(); return; }
  if (view === 'pc' && (e.code === 'KeyW' || e.code === 'KeyA') && free) {
    const slot = [...document.querySelectorAll('#slots .slot[data-id]')].find(el => el.matches(':hover')); if (!slot) return;
    const b = e.code === 'KeyW' ? slot.querySelector('[data-act=work]') : slot.querySelector('[data-act=ai]') || slot.querySelector('[data-act=ai2]');
    if (b && !b.disabled) { e.preventDefault(); b.click(); } return;
  }
  if ((view === 'shop' || view === 'hire') && e.code === 'KeyS' && free) {
    const row = [...document.querySelectorAll('#shopList .item, #hireList .item')].find(el => el.matches(':hover'));
    const b = row && row.querySelector(':scope > button.btn:not([disabled])');
    if (b) { e.preventDefault(); b.click(); } return;
  }
  if (view === 'forge' && e.code === 'Space' && free) { e.preventDefault(); enhance(); }
  else if (view === 'lab' && e.code === 'Space' && !e.repeat && $('#modal').hidden && $('#lobby').hidden && !tipQ) { e.preventDefault(); research(); }
});

// ---------- 타자 / 블록 입력 (작업과 시험이 같이 씀) ----------
// container에 입력 UI를 그리고, 다 맞히면 onDone(anchorEl) 호출
function typingBox(container, snip, onDone) {
  const pre = document.createElement('pre'); pre.className = 'target';
  const ta = document.createElement('textarea'); ta.className = 'typein';
  ta.rows = Math.min(6, snip.split('\n').length + 1);
  ta.spellcheck = false; ta.autocomplete = 'off'; ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocorrect', 'off');
  const hint = document.createElement('div'); hint.className = 'ed-hint'; hint.textContent = 'Tab = 들여쓰기 · 붙여넣기 금지';
  container.append(pre, ta, hint);
  const esc = (c) => c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c;
  // 마지막 글자가 아직 조합 중인 한글이면 (안 → 아, ㅇ) 틀린 걸로 치지 않음
  const pend = (v, i) => i === v.length - 1 && v[i] !== snip[i] && hgPrefix(v[i], snip[i], snip[i + 1]);
  const paint = (v) => {
    let html = '';
    for (let i = 0; i < snip.length; i++) {
      const c = snip[i]; const shown = c === '\n' ? '↵\n' : esc(c);
      if (i < v.length && !pend(v, i)) html += `<span class="${v[i] === c ? 't-ok' : 't-bad'}">${shown}</span>`;
      else if (i === v.length || (i < v.length && pend(v, i))) html += `<span class="t-cur t-rest">${shown}</span>`;
      else html += `<span class="t-rest">${shown}</span>`;
    }
    pre.innerHTML = html;
  };
  let done = false, t0 = 0, typo = false, auto = false, last = 0, cbroke = false;
  const work = !!container.closest('#editor'), lint = !!container.closest('#exam');
  const check = () => {
    if (done) return;
    let v = ta.value.replace(/\r/g, '');
    if (work) handAt = performance.now();
    // Linter: 방금 친 글자가 틀렸으면 확률로 고쳐 줌
    if (lint && !auto && v.length === last + 1 && v.length <= snip.length && v[v.length - 1] !== snip[v.length - 1] && Math.random() * 100 < hlib('linter')) {
      v = v.slice(0, -1) + snip[v.length - 1]; ta.value = v; retrigger(pre, 'lint');
    }
    last = v.length; paint(v);
    if (!t0 && v.length) t0 = performance.now();
    for (let i = 0; i < v.length && !typo; i++) if (v[i] !== snip[i] && !pend(v, i)) typo = true;
    if (typo && work && hackRule('hand') && !cbroke) { cbroke = true; if ((hxS().combo || 0) > 0) toast('오타! 콤보 끊김', true); hxS().combo = 0; }
    if (typo && work && hackRule('typo')) { ta.value = ''; v = ''; typo = false; last = 0; paint(''); retrigger(pre, 'shake'); play('fail', 1.3); toast('오타! 처음부터', true); return; }
    if (v === snip && work && hackRule('hand') && !typo) hxS().combo = Math.min(8, (hxS().combo || 0) + 1);
    if (v === snip) { done = true; ta.blur(); if (kbCur === ctl) padKbHide(); typedStat(snip.length, performance.now() - t0, typo, auto); onDone(ta); }
    else if (kbCur === ctl) padKbAuto();
  };
  // 패드 모드: 화면 키보드 대신 게임 키보드 (입력 칸을 누르면 아래에서 올라옴)
  const ctl = { ta, snip, check, done: () => done };
  if (padMode) {
    ta.readOnly = true; ta.setAttribute('inputmode', 'none');
    ta.addEventListener('click', () => padKbShow(ctl));
    setTimeout(() => { if (ta.isConnected && !done) padKbShow(ctl); }, 0);
  }
  paint('');
  if (work && hlib('autoc')) { const n = Math.min(hlib('autoc'), snip.length - 1); if (n > 0) { ta.value = snip.slice(0, n); last = n; paint(ta.value); } }
  ta.addEventListener('paste', e => e.preventDefault());
  ta.addEventListener('drop', e => e.preventDefault());
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const i = ta.selectionStart; let n = 0;
      while (snip[i + n] === ' ') n++;
      ta.setRangeText(' '.repeat(n || 4), i, ta.selectionEnd, 'end');
      check();
    } else if (!e.isComposing && e.key.length === 1) play('key');
  });
  ta.addEventListener('input', check);
  ta.addEventListener('compositionend', check);
  if (!padMode) setTimeout(() => ta.focus(), 0);
  return { step() { if (done) return; auto = true; const v = ta.value.replace(/\r/g, ''); let k = 0; while (k < v.length && v[k] === snip[k]) k++; ta.value = snip.slice(0, k + 1); play('key'); check(); } };
}
// ---------- 한글 조합 (패드 키보드) ----------
const HG_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', HG_JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', HG_JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const HG_VV = { 'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ' };
const HG_CC = { 'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ', 'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ' };
const HG_UNVV = Object.fromEntries(Object.entries(HG_VV).map(([k, v]) => [v, k])), HG_UNCC = Object.fromEntries(Object.entries(HG_CC).map(([k, v]) => [v, k]));
const hgSyl = (c) => !!c && c >= '가' && c <= '힣';
const hgSplit = (c) => { const k = c.charCodeAt(0) - 0xAC00; return [Math.floor(k / 588), Math.floor(k % 588 / 28), k % 28]; };
const hgJoin = (a, b, c = 0) => String.fromCharCode(0xAC00 + a * 588 + b * 28 + c);
// 글자를 자모로 풀기 (겹받침·겹모음도 낱자로)
function hgJamo(c) {
  if (!c) return '';
  if (!hgSyl(c)) return HG_UNVV[c] || HG_UNCC[c] || c;
  const [a, b, j] = hgSplit(c), V = HG_JUNG[b], J = j ? HG_JONG[j] : '';
  return HG_CHO[a] + (HG_UNVV[V] || V) + (HG_UNCC[J] || J);
}
// 조합 중인 글자 c가 목표 글자(다음 글자 첫 자음이 받침처럼 붙은 경우 포함)로 가는 중인지
function hgPrefix(c, want, next) {
  if (!c || !want || !(hgSyl(c) || HG_CHO.includes(c) || HG_JUNG.includes(c))) return false;
  const a = hgJamo(c), b = hgJamo(want) + (hgSyl(next) ? HG_CHO[hgSplit(next)[0]] : '');
  return hgSyl(want) && b.startsWith(a) && a.length < b.length;
}
function hgAdd(v, j) {
  const last = v.slice(-1), head = v.slice(0, -1), isV = HG_JUNG.includes(j);
  if (hgSyl(last)) {
    const [a, b, c] = hgSplit(last);
    if (!isV) {
      if (!c) { const k = HG_JONG.indexOf(j); if (k > 0) return head + hgJoin(a, b, k); }
      else { const cc = HG_CC[HG_JONG[c] + j]; if (cc) return head + hgJoin(a, b, HG_JONG.indexOf(cc)); }
      return v + j;
    }
    if (c) {   // 받침이 다음 글자로 넘어감
      const jc = HG_JONG[c], pair = HG_UNCC[jc];
      if (pair) return head + hgJoin(a, b, HG_JONG.indexOf(pair[0])) + hgJoin(HG_CHO.indexOf(pair[1]), HG_JUNG.indexOf(j));
      return head + hgJoin(a, b) + hgJoin(HG_CHO.indexOf(jc), HG_JUNG.indexOf(j));
    }
    const vv = HG_VV[HG_JUNG[b] + j]; if (vv) return head + hgJoin(a, HG_JUNG.indexOf(vv));
    return v + j;
  }
  if (isV && last && HG_CHO.includes(last)) return head + hgJoin(HG_CHO.indexOf(last), HG_JUNG.indexOf(j));
  return v + j;
}
function hgBack(v) {
  const last = v.slice(-1), head = v.slice(0, -1);
  if (!hgSyl(last)) return head;
  const [a, b, c] = hgSplit(last);
  if (c) { const p = HG_UNCC[HG_JONG[c]]; return head + hgJoin(a, b, p ? HG_JONG.indexOf(p[0]) : 0); }
  const p = HG_UNVV[HG_JUNG[b]]; if (p) return head + hgJoin(a, HG_JUNG.indexOf(p[0]));
  return head + HG_CHO[a];
}

// ---------- 패드 키보드: 코드에 실제로 나오는 글자만 ----------
const KB_NEED = new Set();
for (const list of Object.values(SNIPPETS)) for (const s of list) if (typeof s === 'string') for (const c of s) { KB_NEED.add(c); for (const j of hgJamo(c)) KB_NEED.add(j); }
const KB_EN = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KB_KO = ['ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ', 'ㅋㅌㅊㅍㅠㅜㅡ'];
const KB_KO_SH = { 'ㅂ': 'ㅃ', 'ㅈ': 'ㅉ', 'ㄷ': 'ㄸ', 'ㄱ': 'ㄲ', 'ㅅ': 'ㅆ', 'ㅐ': 'ㅒ', 'ㅔ': 'ㅖ' };
const KB_SYM = [...'1234567890()[]{}<>=+-*/%;:,."\'_!?&|#\\^~@$`'].filter(c => KB_NEED.has(c));
let kbCur = null, kbKo = false, kbShift = false;
const kbEl = document.createElement('div'); kbEl.className = 'pad-kb'; kbEl.id = 'padKb'; kbEl.hidden = true; document.body.appendChild(kbEl);
function padKbRender() {
  const esc = (c) => c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === '"' ? '&quot;' : c;
  const key = (c) => { const ch = kbKo ? (kbShift && KB_KO_SH[c]) || c : kbShift ? c.toUpperCase() : c;
    return KB_NEED.has(ch) ? '<button data-k="' + esc(ch) + '">' + esc(ch) + '</button>' : '<button class="off" disabled></button>'; };
  const rows = (kbKo ? KB_KO : KB_EN).map((r, i) => '<div class="kb-row">' +
    (i === 2 ? '<button class="w15' + (kbShift ? ' on' : '') + '" data-f="shift"><i class="codicon codicon-arrow-up"></i></button>' : '') +
    [...r].map(key).join('') + (i === 2 ? '<button class="w15" data-f="back"><i class="codicon codicon-arrow-left"></i></button>' : '') + '</div>').join('');
  kbEl.innerHTML = '<div class="kb-main">' + rows +
    '<div class="kb-row"><button class="w15" data-f="lang">' + (kbKo ? '한 · <span>A</span>' : 'A · <span>한</span>') + '</button><button class="w15" data-f="tab">Tab</button>' +
    '<button class="w4" data-k=" ">space</button><button class="w15" data-f="enter">↵</button><button class="w15" data-f="hide"><i class="codicon codicon-chevron-down"></i></button></div></div>' +
    '<div class="kb-sym" style="grid-template-columns:repeat(' + Math.ceil(KB_SYM.length / 4) + ',1fr)">' + KB_SYM.map(c => '<button data-k="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>';
}
function padKbShow(c) {
  if (!padMode || !c || c.done()) return;
  kbCur = c; kbShift = false; padKbAuto(true);
  kbEl.hidden = false; document.body.classList.add('kb-open');
  document.body.style.setProperty('--kbh', kbEl.offsetHeight + 'px');
  setTimeout(() => c.ta.scrollIntoView({ block: 'nearest' }), 30);
}
function padKbHide() { kbCur = null; kbEl.hidden = true; document.body.classList.remove('kb-open'); }
// 다음에 칠 글자가 한글이면 한글, 영어면 영어 자판으로
function padKbAuto(force) {
  if (!kbCur) return;
  const v = kbCur.ta.value, s = kbCur.snip, i = v.length && hgPrefix(v[v.length - 1], s[v.length - 1], s[v.length]) ? v.length - 1 : v.length;
  const c = s[i], ko = hgSyl(c) ? true : /[A-Za-z]/.test(c || '') ? false : kbKo;
  if (ko !== kbKo || force) { kbKo = ko; padKbRender(); }
}
// 자모: 보통은 앞 글자와 조합, 그러면 코드와 어긋나고 따로 쓰면 맞을 때만 따로 (냐 + ㅋ → 냐ㅋ)
function kbJamo(v, k) {
  const s = kbCur.snip, ok = (x) => s.startsWith(x) || (s.startsWith(x.slice(0, -1)) && hgPrefix(x.slice(-1), s[x.length - 1], s[x.length]));
  const a = hgAdd(v, k), b = v + k;
  return ok(a) || !ok(b) ? a : b;
}
function kbType(fn) {
  const c = kbCur; if (!c || c.done()) return;
  c.ta.value = fn(c.ta.value.replace(/\r/g, '')); play('key'); c.check();
  if (kbShift && kbCur === c) { kbShift = false; padKbRender(); }
}
kbEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); e.preventDefault(); if (!b || b.disabled) return;
  b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90);
  if (b.dataset.k != null) { const k = b.dataset.k; kbType(v => HG_CHO.includes(k) || HG_JUNG.includes(k) ? kbJamo(v, k) : v + k); return; }
  const f = b.dataset.f;
  if (f === 'shift') { kbShift = !kbShift; padKbRender(); }
  else if (f === 'lang') { kbKo = !kbKo; kbShift = false; padKbRender(); }
  else if (f === 'back') { const c = kbCur; if (c && !c.done()) { c.ta.value = hgBack(c.ta.value); play('key'); c.check(); } }
  else if (f === 'enter') kbType(v => v + '\n');
  else if (f === 'tab') kbType(v => { let n = 0; while (kbCur.snip[v.length + n] === ' ') n++; return v + ' '.repeat(n || 4); });
  else if (f === 'hide') padKbHide();
});
// 패드: 구매 예약은 R 키 대신 표시를 눌러서
document.addEventListener('click', e => { const t = padMode && e.target.closest('.resv-tag'); const row = t && t.closest('[data-resv]'); if (row) { e.stopPropagation(); resvToggle(JSON.parse(row.dataset.resv)); } }, true);
// 입력 칸이 사라지면 (다른 탭, 시험 끝) 키보드도 내림
setInterval(() => { if (kbCur && (!kbCur.ta.isConnected || !kbCur.ta.offsetParent)) padKbHide(); }, 300);

function blockBox(container, blocks, isEntry, onDone) {
  const grid = document.createElement('div'); grid.className = 'blocks';
  const pal = document.createElement('div'); pal.className = 'blk-area palette'; pal.innerHTML = '<h4>블록 꾸러미</h4>';
  const scr = document.createElement('div'); scr.className = 'blk-area script'; scr.innerHTML = '<h4>' + (isEntry ? '블록 조립소' : '스크립트') + '</h4>';
  const hint = document.createElement('div'); hint.className = 'ed-hint'; hint.textContent = '위에서부터 순서대로 오른쪽에 끌어 놓기';
  grid.append(pal, scr); container.append(grid, hint);
  let placed = 0;
  const order = blocks.map((b, i) => i).sort(() => Math.random() - .5);
  const mk = (b, i) => { const el = document.createElement('div'); el.className = `blk c-${b.c}` + (i === 0 ? ' hat' : ''); el.textContent = b.t; el.dataset.i = i; return el; };
  order.forEach(i => { const el = mk(blocks[i], i); pal.appendChild(el); el.addEventListener('pointerdown', e => drag(e, el, i)); });
  function drag(e, el, idx) {
    e.preventDefault();
    const r = el.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const g = el.cloneNode(true); g.classList.add('ghost'); g.style.width = r.width + 'px';
    document.body.appendChild(g); el.style.opacity = '.3'; play('click');
    const inside = (ev) => { const sr = scr.getBoundingClientRect(); return ev.clientX > sr.left && ev.clientX < sr.right && ev.clientY > sr.top && ev.clientY < sr.bottom; };
    const move = (ev) => { g.style.left = ev.clientX - dx + 'px'; g.style.top = ev.clientY - dy + 'px'; scr.classList.toggle('hot', inside(ev)); };
    move(e);
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      g.remove(); el.style.opacity = ''; scr.classList.remove('hot');
      if (!inside(ev) || !el.isConnected) return;
      if (idx !== placed) { play('fail'); retrigger(scr, 'shake'); return; }
      put(el, idx);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }
  function put(el, idx) {
    placed++; play('drop'); if (container.closest('#editor')) handAt = performance.now();
    el.remove(); const p = mk(blocks[idx], idx); p.classList.add('placed'); scr.appendChild(p);
    if (placed >= blocks.length) onDone(scr);
  }
  return { step() { if (placed >= blocks.length) return; const el = pal.querySelector(`[data-i="${placed}"]`); if (el) put(el, placed); } };
}
function inputBox(container, lvl, snip, onDone) {
  if (Array.isArray(snip)) return blockBox(container, snip, LV[lvl].id === 'entry', onDone);
  return typingBox(container, snip, onDone);
}

// ---------- 내 컴퓨터 ----------
let editing = null;   // { slotId, snip }
const workers = {};   // slotId -> AI 작업 상태

function renderPC() {
  $('#pcName').textContent = SLOTS_TIERS[S.tier].name;
  $('#pcSlots').textContent = `${S.slots.length} / ${slotsMax()}칸`;
  $('#pcRate').textContent = `AI 수익 ${won(totalRate())}/초` + (aiOwned('claude_x') ? ` · 토큰 ${Math.floor(S.tokens).toLocaleString('ko-KR')}개` : '');
  const wrap = $('#slots'); wrap.innerHTML = '';
  S.slots.forEach(s => {
    const L = LV[s.lvl];
    const el = document.createElement('div'); el.className = 'slot' + (editing && editing.slotId === s.id ? ' sel' : ''); el.dataset.id = s.id;
    const ai = aiById[s.ai];
    el.innerHTML = `
      <div class="slot-top"><img src="assets/${L.icon}" alt=""><div style="min-width:0"><div class="nm">${L.name}${s.sub ? ' <span class="union-tag" title="같은 언어 2개를 합친 칸 · AI 2명">연립 ×2</span>' : ''}</div><div class="lv">+${s.lvl}</div></div></div>
      <div class="meta"><span class="master">${isPassed(s.lvl) ? '<i class="codicon codicon-workspace-trusted"></i> 숙달된 언어' : ''}</span><span>1개당 ${won(handReward(s.lvl))}</span></div>
      ${seatHTML(s, s.sub ? 1 : 0)}${s.sub ? seatHTML(s.sub, 2) : ''}
      <div class="acts">
        <button class="btn small" data-act="work"${hackRule('server') ? ' disabled title="해커톤 규칙: 직접 작업 금지"' : ''}><i class="codicon codicon-edit"></i> 작업하기<kbd class="hk">W</kbd></button>
        ${ai ? '<button class="btn small" data-act="unai">AI 빼기' + (s.sub ? ' 1' : '') + '</button>' : '<button class="btn small" data-act="ai"><i class="codicon codicon-copilot"></i> AI 붙이기' + (s.sub ? ' 1' : '') + '<kbd class="hk">A</kbd></button>'}
        ${s.sub ? (aiById[s.sub.ai] ? '<button class="btn small" data-act="unai2">AI 빼기 2</button>' : '<button class="btn small" data-act="ai2"><i class="codicon codicon-copilot"></i> AI 붙이기 2' + (ai ? '<kbd class="hk">A</kbd>' : '') + '</button>') : ''}
        ${s.lvl === 0 ? '<button class="btn small" data-act="sell" title="01 실행파일 판매 불가">버리기</button>' : `<button class="btn small" data-act="sell">${won(sellOf(s.lvl) * (s.sub ? 2 : 1))}에 판매</button>`}
        ${canUnion(s) ? '<button class="btn small" data-act="union" title="같은 언어 2개를 한 칸으로 · AI 2명"><i class="codicon codicon-combine"></i> 연립</button>' : ''}
        ${s.sub ? '<button class="btn small" data-act="split" title="다시 2칸으로 나누기"><i class="codicon codicon-split-horizontal"></i> 분리</button>' : ''}
        ${LEGACY && hasTech('synth') && s.lvl < TOP() && countSame(s.lvl) >= 3 ? '<button class="btn small" data-act="synth"><i class="codicon codicon-merge"></i> 3개 합성</button>' : ''}
      </div>`;
    if (s.sleep) el.classList.add('asleep');
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => slotAction(s.id, b.dataset.act));
    const ms = el.querySelector('select.model');
    if (ms) ms.onchange = () => { s.model = ms.value; delete workers[s.id]; play('click'); save(); renderPC(); };
    wrap.appendChild(el);
  });
  for (let i = S.slots.length; i < slotsMax(); i++) {
    const el = document.createElement('div'); el.className = 'slot empty'; el.textContent = '빈 칸'; wrap.appendChild(el);
  }
  if (!S.slots.length) {
    const el = document.createElement('div'); el.className = 'muted'; el.style.gridColumn = '1/-1';
    el.textContent = '보관한 언어 없음 · 강화 탭에서 보관(S)';
    wrap.prepend(el);
  }
  updateAiLines();
}
// AI 자리 하나 (연립 칸이면 1번·2번 자리)
function seatHTML(x, n) {
  const ai = aiById[x.ai];
  if (!ai) return n ? '<div class="seat-empty"><span class="sn">' + n + '</span>빈 AI 자리</div>' : '';
  return '<div class="ai-chip">' + (n ? '<span class="sn">' + n + '</span>' : '') + '<img src="assets/' + ai.icon + '" alt=""> ' + ai.name + ' ' + chipText(x, ai) + skChip(x) + '</div>' + (ai.id === 'claude_x' ? modelSelect(x) : '') + '<div class="ai-line" data-line="' + x.id + '"></div>';
}
const canUnion = (s) => !LEGACY && vaultHas('union') && !s.sub && S.slots.some(o => o !== s && !o.sub && o.lvl === s.lvl);
function chipText(s, ai) {
  if (ai.id === 'simsimi_hot') return `독촉 중 <span class="muted">· 양옆 AI +${Math.round(ai.boost * 100)}%</span>`;
  if (s.sleep) return '<span class="zz">졸고 있음</span>';
  return `작업 중 <span class="muted">· ${won(aiRate(s))}/초</span>`;
}
function modelSelect(s) {
  return `<select class="model">${Object.entries(CM).map(([k, m]) => `<option value="${k}"${(s.model || 'sonnet') === k ? ' selected' : ''}>${m.name} · 수입 ×${m.mult} · 토큰 ${m.tok}/글자</option>`).join('')}</select>`;
}
function synth(lvl) {
  if (countSame(lvl) < 3 || lvl >= TOP()) return;
  const use = S.slots.filter(x => x.lvl === lvl).sort((a, b) => (a.ai ? 1 : 0) - (b.ai ? 1 : 0)).slice(0, 3);
  use.forEach(x => removeSlot(x.id));
  const L = LV[lvl], to = lvl + 1;
  if (Math.random() * 100 < B.synthChance(lvl)) {
    const isNew = reach(to);
    S.slots.push({ id: S.nextId++, lvl: to, ai: null });
    play('success'); log(`merge ${L.id} ×3 → ${LV[to].name}(+${to}) 합성 성공`, 'ok');
    toast(`합성 성공: ${LV[to].name}(+${to})`);
    if (isNew) log(`새 언어 발견: ${LV[to].name}  (도감 추가)`, 'warn');
    if (to === MAX && !S.sawKo) { S.sawKo = true; setTimeout(koEnding, 600); }
    else if (to >= DEV_LV && !S.sawTop) { S.sawTop = true; setTimeout(topReached, 600); }
  } else {
    play('boom'); log(`merge 실패: ${L.name} 3개가 날아갔습니다`, 'bad');
    toast(`합성 실패. ${L.name} 3개가 날아갔어요`, true);
  }
  save(); renderAll(); renderEditor();
}
function removeSlot(id) {
  const o = S.slots.find(x => x.id === id); if (o) { skOff(o); if (o.sub) skOff(o.sub); } if (o && o.sub) delete workers[o.sub.id];
  S.slots = S.slots.filter(x => x.id !== id); delete workers[id];
  if (editing && editing.slotId === id) editing = null;
}
function slotAction(id, act) {
  const s = S.slots.find(x => x.id === id); if (!s) return;
  if (act === 'work' && hackRule('server')) { toast('해커톤 규칙: 직접 작업 금지 · AI만 일해요', true); return; }
  if (act === 'work') { editing = { slotId: id, snip: pickSnip(s.lvl) }; play('click'); renderPC(); renderEditor(); tutEvent('work'); }
  else if (act === 'sell') {
    const L = LV[s.lvl], free = s.lvl === 0;
    modal(free ? '버리기' : '판매 확인', (free ? `<b>${L.name}</b> 버리기 (0원)` : `<b>${L.name}(+${s.lvl})</b> → <b>${won(sellOf(s.lvl) * (s.sub ? 2 : 1))}</b>`) + (s.sub ? '<br><span class="muted">연립 칸 · 2개 값</span>' : '') + (s.ai || (s.sub && s.sub.ai) ? '<br><span class="muted">붙은 AI → 대기</span>' : ''),
      [{ t: '취소' }, { t: free ? '버리기' : '판매', primary: true, fn: () => {
        addMoney(sellOf(s.lvl) * (s.sub ? 2 : 1)); removeSlot(id); if (!free) xp('e_sell');
        play(free ? 'drop' : 'coin'); save(); renderAll(); renderEditor();
      } }]);
  } else if (act === 'synth') {
    const L = LV[s.lvl];
    modal('언어 합성', `<b>${L.name}(+${s.lvl})</b> 3개를 합쳐서 <b>${s.lvl + 1 <= S.best.lvl ? LV[s.lvl + 1].name : '???'}(+${s.lvl + 1})</b> 1개로 만들어요.<br>
      성공 확률 <b>${B.synthChance(s.lvl)}%</b>. 실패하면 3개가 모두 날아가요.<br><span class="muted">AI가 안 붙은 것부터 써요.</span>`,
      [{ t: '취소' }, { t: '합성', primary: true, fn: () => synth(s.lvl) }]);
  } else if (act === 'unai') { skOff(s); s.ai = null; delete workers[id]; play('click'); save(); renderAll(); }
  else if (act === 'ai') pickAI(s);
  else if (act === 'ai2' && s.sub) pickAI(s.sub);
  else if (act === 'unai2' && s.sub) { skOff(s.sub); s.sub.ai = null; delete workers[s.sub.id]; play('click'); save(); renderAll(); }
  else if (act === 'union' && canUnion(s)) {
    const cand = S.slots.filter(x => x !== s && !x.sub && x.lvl === s.lvl);
    if (cand.length === 1) { doUnion(s, cand[0]); return; }
    // 여러 개면 고르기: 몇 번째 칸인지 + 붙은 AI
    const box = document.createElement('div');
    cand.forEach(o => {
      const a = aiById[o.ai], row = document.createElement('div'); row.className = 'pick';
      row.innerHTML = '<img src="assets/' + LV[o.lvl].icon + '" alt=""><span class="n">' + (S.slots.indexOf(o) + 1) + '번 칸 · ' + LV[o.lvl].name + '</span><span class="muted">' + (a ? a.name + ' 붙어 있음 (같이 이동)' : 'AI 없음') + '</span>';
      row.onclick = () => { closeModal(); doUnion(s, o); };
      box.appendChild(row);
    });
    modal((S.slots.indexOf(s) + 1) + '번 칸과 연립할 언어', box, [{ t: '취소' }]);
  } else if (act === 'split' && s.sub) {
    if (S.slots.length >= slotsMax()) { toast('보관함 꽉 참 · 분리 불가', true); return; }
    const b = s.sub; delete s.sub;
    S.slots.splice(S.slots.indexOf(s) + 1, 0, { id: b.id, lvl: b.lvl, ai: b.ai, sleep: b.sleep, awake: b.awake, model: b.model });
    log(LV[s.lvl].name + '(+' + s.lvl + ') 연립 분리 → 2칸', 'dim'); play('click'); save(); renderAll();
  }
}
// 같은 언어 o를 s 칸의 2번 자리로 (붙어 있던 AI도 같이 옴)
function doUnion(s, o) {
  if (!s || !o || s.sub || o.sub || s.lvl !== o.lvl || !S.slots.includes(o)) return;
  s.sub = { id: o.id, lvl: o.lvl, ai: o.ai, sleep: o.sleep, awake: o.awake, model: o.model };
  S.slots = S.slots.filter(x => x !== o);
  if (editing && editing.slotId === o.id) editing.slotId = s.id;
  xp('e_union'); log('git merge  →  ' + LV[s.lvl].name + '(+' + s.lvl + ') 2개 연립 · AI 2명 자리 · 보관함 1칸 비움', 'ok');
  play('success'); toast('연립 완료 · 보관함 1칸 확보'); save(); renderAll(); renderEditor();
}
function pickAI(slot) {
  const free = ALL_AIS.filter(a => !a.forge && aiOwned(a.id) - aiUsed(a.id) > 0);
  if (!free.length) {
    modal('AI 붙이기', '쉬는 AI 없음 · <b>고용상점</b>에서 고용', [{ t: '닫기' }, { t: '고용상점 가기', primary: true, fn: () => show('hire') }]);
    return;
  }
  const box = document.createElement('div');
  free.slice().reverse().forEach(a => {
    const row = document.createElement('div'); row.className = 'pick';
    row.innerHTML = `<img src="assets/${a.icon}" alt=""><span class="n">${a.name}</span><span class="muted">수입 ${Math.round((a.mult ?? 1) * 100)}% · 대기 ${aiOwned(a.id) - aiUsed(a.id)}명</span>`;
    row.onclick = () => {
      slot.ai = a.id; delete workers[slot.id]; slot.sleep = false; slot.awake = awakeTime();
      if (a.id === 'claude_x' && !slot.model) slot.model = 'sonnet';
      closeModal(); play('buy'); save(); renderAll();
    };
    box.appendChild(row);
  });
  modal(`${LV[slot.lvl].name}(+${slot.lvl})에 붙일 AI`, box, [{ t: '취소' }]);
}
function renderEditor() {
  const ed = $('#editor');
  const s = editing && S.slots.find(x => x.id === editing.slotId);
  if (!s) { editing = null; ed.innerHTML = '<div class="editor-empty">보관함 <b>작업하기</b> → 여기서 코드 입력</div>'; return; }
  const L = LV[s.lvl];
  ed.innerHTML = `<div class="ed-head"><img src="assets/${L.icon}" alt=""><span class="fn">${L.name} (+${s.lvl})</span>
    ${isPassed(s.lvl) ? `<span class="master"><i class="codicon codicon-workspace-trusted"></i> 숙달 ×${B.MASTER_MULT}</span>` : ''}
    <span class="rw">+${won(handReward(s.lvl))}</span></div>`;
  inputBox(ed, s.lvl, editing.snip, (anchor) => {
    S.co.handN = (S.co.handN || 0) + 1;
    const vim = hlib('vim') && S.co.handN % 5 === 0, r = handReward(s.lvl) * (vim ? hlib('vim') : 1) * comboMul(); earn(r);
    if (vim) log('Vim: 이번 코드 수입 ×' + hlib('vim'), 'dim');
    if (s.sleep) {
      s.sleep = false; s.awake = awakeTime(); delete workers[s.id];
      log(`프로그래머가 깼어요. "아… 잠깐 눈만 감았어요"`, 'ok'); toast('프로그래머를 깨웠어요');
      if (view === 'pc') renderPC();
    }
    const rect = anchor.getBoundingClientRect();
    floatText('+' + won(r), rect.left + rect.width / 2 - 30, rect.top);
    play('coin');
    editing = { slotId: s.id, snip: pickSnip(s.lvl, editing.snip) };
    save(); renderStatus(); renderForge();
    tutEvent('money');
    setTimeout(renderEditor, 0);
  });
}

// --- AI 자동 작업 ---
function newJob(slot) {
  const snip = pickSnip(slot.lvl);
  const text = Array.isArray(snip) ? snip.map(b => '[' + b.t + ']').join(' ') : snip;
  return { text, len: snipLen(snip), pos: 0, missUntil: 0, missMsg: '' };
}
let lastTick = performance.now();
function tick() {
  const now = performance.now(); const dt = Math.min(1, (now - lastTick) / 1000); lastTick = now;
  if ((tick.n = (tick.n || 0) + 1) % 10 === 0 && $('#lobby').hidden) achCheck();
  if (S.desk) { tutPosition(); return; }
  if (document.hidden) return;   // 다른 탭을 보는 동안은 AI도 회사 시간도 멈춤
  if ($('#lobby').hidden) { S.coT += dt; dcTick(dt); }
  climbCheck();
  if (S.hack) { hackTick(); renderHackBar(); if (S.desk) return; }
  hxTick(dt);
  if ((autoAcc += dt) >= B.AUTO.tick) { autoAcc = 0; autoTick(); if (S.desk) return; }
  for (const s of seats()) {
    if (aiFrozen()) break;
    const f = aiPerf(s); if (!f) continue;
    const a = f.a;
    if (a.id === 'simsimi_hot') { // 독촉 담당: 일은 안 하고 말만
      const w = workers[s.id];
      if (!w || now >= w.next) workers[s.id] = { hot: HOT_MSGS[Math.floor(Math.random() * HOT_MSGS.length)], next: now + 2600 };
      continue;
    }
    if (s.sleep) continue;
    const w = workers[s.id] || (workers[s.id] = newJob(s));
    if (w.missUntil) { if (now >= w.missUntil) workers[s.id] = newJob(s); continue; }
    if (a.id === 'claude_x' && !w.paid) { // 코드 시작할 때 토큰 냄
      const need = Math.ceil(w.len * f.tok);
      if (S.tokens < need) { w.noTok = true; continue; }
      S.tokens -= need; w.paid = true; w.noTok = false;
    }
    if (a.id === 'programmer') {
      if (s.awake == null) s.awake = awakeTime();
      s.awake -= dt;
      if (s.awake <= 0) { s.sleep = true; delete workers[s.id]; log(`프로그래머가 ${LV[s.lvl].name} 앞에서 졸음 · 작업하기로 깨우기`, 'warn'); if (view === 'pc') renderPC(); continue; }
    }
    w.pos += f.cps * dt;
    if (s.sk === 'night') s.skT = (s.skT || 0) + dt;
    if (w.pos >= w.len) {
      if (Math.random() < f.miss) {
        const list = AI_MISS[a.id]; w.missMsg = list[Math.floor(Math.random() * list.length)];
        w.missUntil = now + 1500;
        if (a.id === 'zeta_x' && Math.random() < a.banChance) { w.missMsg = `⚠ 계정이 일시 정지되었습니다 (${a.banSec}초)`; w.missUntil = now + a.banSec * 1000; }
        if (view === 'pc') play('glitch');
      } else {
        let r = workReward(s.lvl) * f.mult * daemonMul(); if (s.sk === 'lucky' && Math.random() < 0.08) { r *= 10; if (view === 'pc') toast('행운아! ' + a.name + ' 수입 ×10'); }
        earn(r); S.co.aiEarn[a.id] = 1;
        { const b0 = Math.floor(S.tokPend || 0); S.tokPend = (S.tokPend || 0) + tokRate(s); if (Math.floor(S.tokPend) > b0) tokMade(); }
        if (view === 'pc') { aiCoin(); const el = document.querySelector(`[data-line="${s.id}"]`); if (el) { const b = el.getBoundingClientRect(); floatText('+' + won(r), b.right - 70, b.top - 4); } }
        workers[s.id] = newJob(s);
      }
    }
  }
  copTick(now, dt);
  updateAiLines();
  if (S.resv && !anyMacro()) resvTick();
  macroTick(now);
  examTick();
  renderStatus();
  if (view === 'forge') renderForge();
  tutPosition();
}
function updateAiLines() {
  document.querySelectorAll('[data-line]').forEach(el => {
    const w = workers[el.dataset.line];
    const s = seats().find(x => x.id === +el.dataset.line);
    el.classList.toggle('zz', !!(s && s.sleep));
    if (s && s.sleep) { el.textContent = 'Zzz… 조는 중 · [작업하기]로 깨우기'; return; }
    if (!w) { el.textContent = ''; return; }
    if (w.hot) { el.classList.remove('miss'); el.textContent = w.hot; return; }
    if (w.noTok) { el.classList.add('miss'); el.textContent = '토큰 부족 · 고용상점 클로드 진화형에서 사기'; return; }
    if (w.missUntil) { el.classList.add('miss'); el.textContent = w.missMsg; return; }
    el.classList.remove('miss');
    const typed = w.text.slice(0, Math.floor(w.pos / w.len * w.text.length)).replace(/\n/g, ' ↵ ');
    el.textContent = typed.slice(-34) + '▌';
  });
}

// ---------- 시험 ----------
let exam = null; // { lvl, snips, idx, start, limit }
const examUnlocked = (i) => i <= S.best.lvl;
function examLimit(snips) {
  return Math.round(snips.reduce((a, s) => a + (Array.isArray(s) ? s.length * B.EXAM_BLOCK_SEC : s.length / B.EXAM_CPS) + B.EXAM_SLACK, 0) * (1 + 0.15 * up('exam')) * (1 + lib('express')) * 1);
}
let examSub = 'exam';
function renderExam() {
  if (exam) examSub = 'exam';
  document.querySelectorAll('[data-esub]').forEach(t => t.classList.toggle('on', t.dataset.esub === examSub));
  $('#tabBook').classList.toggle('dis', !!exam); $('#exam').hidden = examSub !== 'exam'; $('#examBook').hidden = examSub !== 'book';
  if (examSub === 'book') { renderBook(); return; }
  const box = $('#exam');
  if (exam) return renderExamRun();
  const found = S.best.lvl + 1;
  box.innerHTML = `<div class="exam-head">발견한 언어 <b style="color:var(--bright)">${found} / ${LV.length}</b> · 숙달 <b class="master">${Object.keys(S.passed).length}</b><br>
    시험료 보관본 ${B.EXAM_FEE}개 · 합격 시 수입 ×${B.MASTER_MULT}(직접·AI) · 스킵권 구입 가능</div>`;
  const grid = document.createElement('div'); grid.className = 'dex';
  LV.forEach((L, i) => {
    const el = document.createElement('div');
    if (i > TOP() && i > S.best.lvl) {
      el.className = 'dex-item unknown';
      el.innerHTML = '<div class="q"><i class="codicon codicon-lock"></i></div><div class="body"><div class="t">???</div><div class="s">+' + i + ' · 업적으로 해금</div></div>';
    } else if (i > S.best.lvl) {
      el.className = 'dex-item unknown';
      el.innerHTML = `<div class="q"><i class="codicon codicon-question"></i></div><div class="body"><div class="t">???</div><div class="s">+${i} · 미발견</div></div>`;
    } else if (isPassed(i)) {
      el.className = 'dex-item passed';
      el.innerHTML = `<img src="assets/${L.icon}" alt=""><div class="body"><div class="t">${L.name}</div><div class="s"><i class="codicon codicon-workspace-trusted"></i> 숙달된 언어</div></div>`;
    } else {
      const open = examUnlocked(i), have = examHave(i);
      el.className = 'dex-item';
      el.innerHTML = `<img src="assets/${L.icon}" alt=""><div class="body"><div class="t">${L.name}</div>
        <div class="s">시험료 보관본 ${have} / ${B.EXAM_FEE}개</div></div>`;
      if (open) {
        const btn = document.createElement('button'); btn.className = 'btn small'; btn.textContent = '시험 보기';
        btn.disabled = have < B.EXAM_FEE; btn.onclick = () => askExam(i);
        el.appendChild(btn);
      }
    }
    grid.appendChild(el);
  });
  box.appendChild(grid);
}
function askExam(lvl) {
  const L = LV[lvl];
  const snips = []; const p = pool(lvl).slice().sort(() => Math.random() - .5);
  for (let i = 0; i < B.EXAM_COUNT; i++) snips.push(p[i % p.length]);
  const limit = examLimit(snips);
  modal(`${L.name} 시험`, `문제 <b>${B.EXAM_COUNT}개</b> · 제한 <b>${limit}초</b><br>
    시험료 <b>${L.name} ${B.EXAM_FEE}개</b> (연립 칸 1개 가능) · 불합격 시 환불 없음`,
    [{ t: '취소' }, { t: '시험 시작', primary: true, fn: () => startExam(lvl, snips, limit) }]);
}
function startExam(lvl, snips, limit) {
  if (examHave(lvl) < B.EXAM_FEE) return;
  // 낱개(AI 안 붙은 것부터)로 먼저 내고, 모자라면 연립 칸 1개 (= 2개)
  payExam(lvl);
  exam = { lvl, snips, idx: 0, start: performance.now(), limit }; xp('e_exam');
  play('build'); save(); renderAll(); renderExam();
}
function payExam(lvl) {
  const singles = S.slots.filter(s => s.lvl === lvl && !s.sub).sort((a, b) => (a.ai ? 1 : 0) - (b.ai ? 1 : 0));
  const duals = S.slots.filter(s => s.lvl === lvl && s.sub).sort((a, b) => (a.ai ? 1 : 0) + (a.sub.ai ? 1 : 0) - (b.ai ? 1 : 0) - (b.sub.ai ? 1 : 0));
  const mine = []; let need = B.EXAM_FEE;
  while (need >= 2 && duals.length && singles.length < need) { mine.push(duals.shift()); need -= 2; }
  mine.push(...singles.slice(0, need));
  mine.forEach(s => removeSlot(s.id));
}
const DEV = {
  glasses: { cfg: B.GLASSES, name: 'AI 안경', icon: 'eye', caught: '감독관: "학생, 그 안경 좀 벗어 볼래요?"' },
  camera:  { cfg: B.CAMERA,  name: '초소형 카메라', icon: 'device-camera', caught: '감독관: "그 단추… 카메라 아니에요?"' },
};
function devButtons() {
  return Object.entries(DEV).filter(([k]) => k === 'glasses' || hasTech('camera')).map(([k, d]) =>
    '<button class="btn small' + (exam.auto === k ? ' on' : '') + '" data-dev="' + k + '"' + (exam.auto !== k && (S.items[k] < 1 || hackRule('nocheat')) ? ' disabled' : '') + (hackRule('nocheat') ? ' title="해커톤 규칙: AI 안경 금지"' : '') + '><i class="codicon codicon-' + d.icon + '"></i> ' + d.name + (exam.auto === k ? ' 끄기' : ' 쓰기') + ' (' + S.items[k] + '개)</button>').join('');
}
// ---------- 시험 교재: 언어 도감 + 그 언어 코드 보기·연습 ----------
const LANG_INFO = [
  ['컴퓨터가 진짜로 읽는 말', '0과 1', ['모든 프로그램은 결국 0과 1(기계어)로 바뀌어서 실행돼요.', '8개 묶음(1바이트)으로 글자 하나를 나타낼 수 있어요. 01000001 = A']],
  ['1940년대 말', '기계어에 이름 붙이기', ['MOV, ADD 같은 짧은 단어로 기계어를 적는 언어예요.', '게임 「롤러코스터 타이쿤」은 거의 전부 어셈블리로 만들어졌어요.']],
  ['한국', '블록 코딩 교육', ['한국에서 만든 블록 코딩 플랫폼이에요.', '학교 정보 수업에서 많이 써요. 블록을 끼워 맞추면 코드가 돼요.']],
  ['2007 · MIT 미디어랩', '블록 코딩', ['고양이 마스코트가 유명한 블록 코딩 언어예요.', '전 세계 아이들이 만든 작품이 수천만 개 넘게 공유돼 있어요.']],
  ['1991 · 귀도 반 로섬', '읽기 쉬운 언어', ['이름은 뱀이 아니라 영국 코미디 「몬티 파이썬」에서 따왔어요.', '들여쓰기가 문법이에요. 칸이 틀리면 에러!']],
  ['1991 · 팀 버너스리', '웹페이지 뼈대', ['사실 프로그래밍 언어가 아니라 마크업 언어예요.', '"HTML도 프로그래밍 언어냐?"는 개발자들의 단골 논쟁거리.']],
  ['1972 · 데니스 리치', '운영체제를 만든 언어', ['유닉스 운영체제를 만들려고 태어났어요.', '리눅스 커널도 대부분 C로 쓰여 있어요.']],
  ['1995 · 브렌던 아이크', '웹 브라우저 언어', ['첫 버전을 단 10일 만에 만들었대요.', '이름만 비슷할 뿐 자바와는 거의 관계없어요.']],
  ['1995 · 제임스 고슬링', '어디서나 실행', ['원래 이름은 오크(Oak)였어요.', '「한 번 쓰면 어디서나 실행」이 목표. 마인크래프트 자바 에디션도 자바!']],
  ['1985 · 비야네 스트롭스트룹', 'C에 클래스 더하기', ['처음 이름은 "C with Classes"였어요.', '++는 "1 더하기" 연산자. C보다 한 단계 위라는 뜻이에요.']],
  ['2000 · 마이크로소프트', '게임·윈도우 앱', ['이름은 음악의 샵(#)에서 왔어요. 반음 올림!', '유니티 게임 엔진에서 쓰는 언어예요.']],
  ['2011 · 젯브레인스', '안드로이드 앱', ['이름은 러시아의 코틀린 섬에서 따왔어요.', '구글이 안드로이드 앱 개발에 가장 먼저 권하는 언어예요.']],
  ['2009 · 구글', '서버를 빠르고 단순하게', ['마스코트는 땅다람쥐 "고퍼"예요.', '만든 사람 중 켄 톰프슨은 유닉스를 만든 전설의 개발자예요.']],
  ['2014 · 애플', '아이폰 앱', ['아이폰·맥 앱을 만드는 언어예요.', '변수 이름에 이모지도 쓸 수 있어요. let 🐶 = "멍"']],
  ['2012 · 마이크로소프트', '타입 있는 자바스크립트', ['자바스크립트에 "타입"을 붙여서 실수를 미리 잡아 줘요.', 'C#을 만든 아네르스 하일스베르가 설계에 참여했어요.']],
  ['2006 · 그레이든 호어', '빠르고 안전하게', ['마스코트는 게 "페리스"예요.', '개발자 설문 "가장 사랑받는 언어" 1위를 여러 해 했어요.']],
  ['1990 · 연구자 위원회', '순수 함수형', ['수학자 하스켈 커리의 이름을 땄어요.', '변수 값을 바꿀 수 없어요. 대신 함수로 다 해결!']],
  ['1993 · 우르반 뮐러', '난해한 언어', ['명령어가 > < + - . , [ ] 딱 8개뿐이에요.', 'Hello World 하나 찍는 데도 기호가 한가득.']],
  ['한국 인터넷 밈', '난해한 언어', ['한국 인터넷 밈에서 태어난 장난 언어예요.', '"어", "엄" 같은 글자 몇 개로만 코드를 써요.']],
  ['한국', '난해한 언어', ['"형", "항", "핫" 같은 글자와 점·하트로 코드를 써요.', '읽다 보면 누군가를 애타게 부르는 것 같아요.']],
  ['AI 시대', '말로 코딩', ['AI한테 말로 시키면 코드가 나오는 시대예요.', '결국 가장 강력한 프로그래밍 언어는… 한국어?']],
];
let bookSel = 0, bookPr = null;
function renderBook() {
  const box = $('#examBook'), seen = (i) => i <= S.best.lvl;
  if (!seen(bookSel)) bookSel = 0;
  const L = LV[bookSel], I = LANG_INFO[bookSel] || ['', '', []], codes = pool(bookSel) || [];
  const side = '<div class="bk-side">' + LV.map((l, i) => '<button class="bk-row' + (i === bookSel ? ' sel' : '') + (seen(i) ? '' : ' lock') + '" data-bk="' + i + '"' + (seen(i) ? '' : ' disabled') + '>' + (seen(i) ? '<img src="assets/' + l.icon + '" alt="">' : '<i class="codicon codicon-lock"></i>') + '<span>' + (seen(i) ? l.name : '???') + '</span><em>+' + i + '</em>' + (isPassed(i) ? '<i class="codicon codicon-pass-filled ok"></i>' : '') + '</button>').join('') + '</div>';
  const show = (c) => Array.isArray(c) ? c.map(b => '[' + b.t + ']').join('\n') : c;
  let main = '<div class="bk-main"><div class="bk-hero"><img src="assets/' + L.icon + '" alt=""><div><div class="bk-name">' + L.name + ' <span class="muted">+' + bookSel + '</span>' + (isPassed(bookSel) ? ' <span class="master">숙달</span>' : '') + '</div><div class="bk-meta">' + I[0] + ' · ' + I[1] + '</div></div></div>' +
    '<ul class="bk-facts">' + I[2].map(t => '<li>' + t + '</li>').join('') + '</ul>' +
    '<div class="bk-h">이 언어의 코드 <span class="muted">' + codes.length + '개 · 작업·시험에 나오는 것 · 연습은 수입 없음</span></div>' +
    '<div class="bk-codes">' + codes.map((c, i) => '<div class="bk-code' + (bookPr && bookPr.i === i ? ' on' : '') + '"><pre>' + show(c).replace(/</g, '&lt;') + '</pre><button class="btn small" data-bkpr="' + i + '"><i class="codicon codicon-edit"></i> 쳐 보기</button>' + (bookPr && bookPr.i === i ? '<div class="bk-pr" id="bkPr"></div>' : '') + '</div>').join('') + '</div></div>';
  box.innerHTML = '<div class="bk-wrap">' + side + main + '</div>';
  if (bookPr) {
    const el = $('#bkPr'); if (!el) { bookPr = null; return; }
    if (bookPr.res) { el.innerHTML = '<div class="bk-res"><i class="codicon codicon-pass-filled"></i> 완료 · ' + bookPr.res + ' <button class="btn small" data-bkpr="' + bookPr.i + '">다시</button></div>'; return; }
    const t0 = performance.now(), snip = codes[bookPr.i], len = Array.isArray(snip) ? snip.length : snip.length;
    inputBox(el, bookSel, snip, () => { const sec = (performance.now() - t0) / 1000; bookPr.res = Array.isArray(snip) ? sec.toFixed(1) + '초' : sec.toFixed(1) + '초 · 분당 ' + Math.round(len / sec * 60) + '타'; play('success'); renderBook(); });
    setTimeout(() => { const ta = el.querySelector('textarea'); if (ta && !padMode) ta.focus(); }, 0);
  }
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-bk]'); if (r && !r.disabled) { bookSel = +r.dataset.bk; bookPr = null; play('click'); renderBook(); return; }
  const pr = e.target.closest('[data-bkpr]'); if (pr) { bookPr = { i: +pr.dataset.bkpr }; play('click'); renderBook(); }
});
function renderExamRun() {
  const box = $('#exam'); const L = LV[exam.lvl];
  box.innerHTML = `<div class="exam-run"><div class="exam-top"><img src="assets/${L.icon}" alt=""><span class="t">${L.name} 시험</span>
    <span class="muted">문제 ${exam.idx + 1} / ${exam.snips.length}</span><span class="n time-left" id="examLeft"></span>
    ${devButtons()}
    <button class="btn small danger" id="examQuit">포기</button></div>
    <div class="timer" id="examTimer"><div></div></div><div class="glasses-note">${exam.auto ? '<i class="codicon codicon-copilot"></i> ' + DEV[exam.auto].name + ' 자동 입력 중 · 적발 시 1개 압수' : ''}</div><div id="examInput"></div></div>`;
  document.querySelectorAll('#exam [data-dev]').forEach(b => b.onclick = () => {
    const k = b.dataset.dev;
    if (!exam || (exam.auto !== k && (S.items[k] < 1 || hackRule('nocheat')))) return;
    exam.auto = exam.auto === k ? false : k; exam.acc = 0; exam.lastAuto = performance.now(); play('click');
    glassesFx(exam.auto ? 'on' : 'hide');
    keepTyped(renderExamRun);
  });
  $('#examQuit').onclick = () => modal('시험 포기', '포기 = 불합격 · 시험료 환불 없음', [{ t: '계속 보기' }, { t: '포기', danger: true, fn: () => examEnd(false, '포기') }]);
  exam.ctl = inputBox($('#examInput'), exam.lvl, exam.snips[exam.idx], () => {
    if (!exam) return;
    play('success');
    exam.idx++;
    if (exam.idx >= exam.snips.length) examEnd(true);
    else setTimeout(renderExamRun, 0);
  });
  examTick();
}
function examTick() {
  if (!exam) return;
  const left = exam.limit - (performance.now() - exam.start) / 1000;
  if (left <= 0) { examEnd(false, '시간 초과'); return; }
  if (exam.auto && exam.ctl) {
    const now = performance.now(), dt = exam.pauseUntil && now < exam.pauseUntil ? 0 : Math.min(1, (now - exam.lastAuto) / 1000); exam.lastAuto = now;
    const isBlk = Array.isArray(exam.snips[exam.idx]);
    const cfg = DEV[exam.auto].cfg;
    exam.acc += dt * (isBlk ? 1 / cfg.blockSec : cfg.cps);
    while (exam && exam.auto && exam.acc >= 1) { exam.acc -= 1; const idx = exam.idx;
      // 한 타(블록은 한 개) 칠 때마다 걸릴 확률
      if (Math.random() < (isBlk ? cfg.catchBlock : cfg.catchChar) * (1 - lib('selenium'))) { caughtGlasses(); return; }
      exam.ctl.step(); if (!exam || exam.idx !== idx) break; }
    if (!exam) return;
  }
  const t = $('#examTimer'); if (!t) return;
  t.firstChild.style.width = (left / exam.limit * 100) + '%';
  t.classList.toggle('low', left < 10);
  $('#examLeft').textContent = left.toFixed(1) + '초';
}
// 다시 그려도 치던 글자는 남게
function keepTyped(fn) {
  const old = $('#examInput .typein'); const v = old ? old.value : null;
  fn();
  const ta = $('#examInput .typein'); if (ta && v != null) { ta.value = v; ta.dispatchEvent(new Event('input')); }
}
function caughtGlasses() {
  const k = exam.auto, d = DEV[k]; S.items[k] = Math.max(0, S.items[k] - 1); xp('e_caught');
  play('boom'); log(d.caught + '  →  ' + d.name + ' 1개 압수', 'bad');
  glassesFx('off', '들켰다! 1개 압수');
  if (S.items[k] > 0) {
    // 남은 안경이 있으면 잠깐 뒤 새 걸로 다시 씀
    exam.pauseUntil = performance.now() + 1100;
    toast(d.name + ' 1개 압수 · 새 것 착용 (남은 ' + S.items[k] + '개)', true);
    setTimeout(() => { if (exam && exam.auto === k) { play('click'); glassesFx('on'); } }, 1000);
  } else {
    exam.auto = false;
    toast(d.name + ' 적발 · 1개 압수 (남은 0개)', true);
  }
  save(); renderStatus();
  keepTyped(renderExamRun);
  retrigger($('#exam'), 'shake');
}
// 안경 착용 효과: 시험 화면 오른쪽 위에 안경이 내려와 붙고, 걸리면 날아감
const glFx = document.createElement('div'); glFx.className = 'gl-fx'; glFx.hidden = true; $('#view-exam').appendChild(glFx);
function glassesFx(state, msg) {
  const k = exam && exam.auto ? exam.auto : 'glasses';
  glFx.innerHTML = giSvg('sunglasses') + '<div><b>' + (msg || DEV[k].name + ' 착용 중') + '</b><span>' + (state === 'on' ? '자동 입력 중 · 남은 ' + S.items[k] + '개' : state === 'off' ? '감독관에게 적발' : '') + '</span></div>';
  glFx.hidden = state === 'hide'; glFx.className = 'gl-fx ' + state;
  $('#exam').classList.toggle('wearing', state === 'on');
  if (state === 'off') setTimeout(() => { if (glFx.classList.contains('off')) { glFx.hidden = true; } }, 650);
}
const SKIP_TIP = [
  { text: '첫 합격 축하해요!<br>이제 <b>스킵권</b>을 살 수 있어요.', go: true },
  { view: 'shop', el: '#skipItem', text: '숙달한 언어를 고르고 <b>사기</b>.' },
  { view: 'forge', el: '#fIcon', text: '스킵권이 있으면 강화창에 <b>스킵권</b> 칸이 생겨요.<br>실행파일 대신 그 언어부터 시작!' },
];
function examEnd(pass, why) {
  if (!exam) return;
  const L = LV[exam.lvl]; const lvl = exam.lvl, perfect = pass && !exam.typo && !exam.usedAuto; exam = null; glassesFx('hide');
  const st = S.meta.stat; st.aceRow = perfect ? (st.aceRow || 0) + 1 : 0; if (perfect) st.aceTotal = (st.aceTotal || 0) + 1;
  if (pass) {
    S.passed[L.id] = true;
    play('success'); setTimeout(() => play('coin', 1.3), 150);
    sparks(document.querySelector('#view-exam .tabs') || document.body, 40);
    modal('합격', `<b>${L.name}</b> 숙달<br><br>· 수입 ×${B.MASTER_MULT} (직접·AI)<br>· <b>스킵권</b> 구입 가능 → ${L.name}부터 시작`, [{ t: '확인', primary: true, fn: () => { if (!S.meta.tips.skipTip) { S.meta.tips.skipTip = 1; save(); tipStart(SKIP_TIP); } } }]);
    log(`${L.name} 시험 합격. 숙달된 언어가 되었습니다.`, 'ok');
  } else {
    play('boom');
    modal('불합격', `<b>${L.name}</b> 불합격 (${why})<br><span class="muted">보관본 ${B.EXAM_FEE}개 모아서 재도전</span>`, [{ t: '확인' }]);
  }
  save(); renderAll(); if (view === 'exam') renderExam();
}

// ---------- 아이콘 ----------
// game-icons.net 그림 (js/icons.js) 또는 codicon을 색 있는 네모 칸에
const giSvg = (n) => '<svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="' + GI[n] + '"/></svg>';
const TOK_SVG = '<svg class="tok-svg" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 1.5l9.1 5.25v10.5L12 22.5l-9.1-5.25V6.75zM8.6 8.6v6.8h6.8V8.6z"/></svg>';
const tile = (icon, color, big) => icon === 'tok' ? '<span class="tile' + (big ? ' big' : '') + '" style="--c:' + color + '">' + TOK_SVG + '</span>' : '<span class="tile' + (big ? ' big' : '') + (icon.startsWith('hx:') ? ' img' : '') + '" style="--c:' + color + '">' + (icon.startsWith('hx:') ? '<img src="assets/hx/' + icon.slice(3) + '.png" alt="">' : GI[icon] ? giSvg(icon) : '<i class="codicon codicon-' + icon + '"></i>') + '</span>';
$('#labIcon').innerHTML = giSvg('processor');
$('#achNavPath').setAttribute('d', GI['trophy-cup']);

// ---------- 고용상점 ----------
const hireForm = {}; // 기본 AI id → true면 진화형을 보여 줌
function renderHire() {
  const sub = hireSub === 'skill' && !hackRule('hand') ? 'skill' : 'shop';
  document.querySelectorAll('[data-hsub]').forEach(t => t.classList.toggle('on', t.dataset.hsub === sub));
  $('#tabSkill').hidden = hackRule('hand'); $('#hireList').hidden = sub !== 'shop'; $('#hireSkill').hidden = sub !== 'skill';
  if (sub === 'skill') { setHTML($('#hireSkill'), skillPageHTML()); return; }
  const list = $('#hireList'); list.innerHTML = '';
  AIS.forEach(base => {
    const evo = LEGACY ? EVOS.find(e => e.base === base.id) : null;
    const unlocked = !!evo && LEGACY && hasTech(evo.unlock);
    const showEvo = unlocked && hireForm[base.id];
    const a = showEvo ? evo : base, hp = hirePrice(a);
    const el = document.createElement('div'); el.className = 'item hire' + (showEvo ? ' evo' : '');
    if (evo) el.dataset.evo = base.id;
    const own = aiOwned(a.id), used = aiUsed(a.id);
    const sw = evo ? '<div class="form-sw"><button data-f="0" class="' + (showEvo ? '' : 'on') + '">기본형</button><button data-f="1" class="' + (showEvo ? 'on' : '') + (unlocked ? '' : ' locked') + '">' + (unlocked ? giSvg('dna1') : '<i class="codicon codicon-lock"></i>') + ' 진화형</button></div>' : '';
    let tok = '';
    if (showEvo && a.id === 'claude_x') {
      const tp = B.tokenPackPrice(S.runBest);
      tok = '<div class="tok">' + giSvg('processor') + ' 토큰 <b>' + Math.floor(S.tokens).toLocaleString('ko-KR') + '</b>개' +
        '<button class="btn small" data-tok="1" data-price="' + tp + '">+1만 개 · ' + won(tp) + '</button>' +
        '<button class="btn small" data-tok="10" data-price="' + tp * 10 + '">+10만 개 · ' + won(tp * 10) + '</button></div>';
    }
    el.innerHTML = '<img src="assets/' + a.icon + '" alt="">' +
      '<div class="body"><div class="t">' + a.name + (showEvo ? ' <span class="evo-tag">진화</span>' : '') + '</div><div class="d">' + a.tag + '</div>' +
      '<div class="st">' + (a.stat || ('속도 ' + Math.round(a.cps * B.AI_SPEED * 10) / 10 + '타/초 · 실수 ' + Math.round(a.miss * 100) + '% · <b class="q">수입 ' + Math.round((a.mult ?? 1) * 100) + '%</b>')) + (a.forge ? '' : ' · <span class="tc">토큰 수집 ' + tokOf(a.id)[0] + '%</span>') + '</div>' + tok + '</div>' +
      sw + (agShow(a) ? '<button class="btn small ag-tg' + (agOpen[a.id] ? ' on' : '') + '" data-agtg="' + a.id + '">' + TOK_SVG + ' 스탯 ' + agOf(a.id).log.length + '/' + B.AI_GROW.max + ' <b>· 1번 ' + agCost(a.id) + '개</b> <i class="codicon codicon-chevron-' + (agOpen[a.id] ? 'up' : 'down') + '"></i></button>' : '') + (own ? '<span class="own">보유 ' + own + ' (작업 ' + used + ')</span>' : '') +
      '<button class="btn buy" data-price="' + hp + '">' + (hp < a.price ? '<s class="muted">' + won(a.price) + '</s> ' : '') + won(hp) + '</button>';
    el.querySelectorAll('.form-sw button').forEach(b => b.onclick = () => {
      if (b.dataset.f === '1' && !unlocked) { toast(LEGACY ? '졸업 › 테크트리에서 ' + evo.name + '을(를) 열 수 있어요' : '업적 "첫 매각" 시 해금'); return; }
      hireForm[base.id] = b.dataset.f === '1'; play('click'); renderHire();
    });
    el.querySelectorAll('[data-tok]').forEach(b => b.onclick = () => {
      const n = +b.dataset.tok, p = +b.dataset.price; if (S.money < p) return;
      S.money -= p; S.tokens += 10000 * n; play('buy'); toast('토큰 ' + (n * 10000).toLocaleString('ko-KR') + '개 구입');
      for (const k in workers) if (workers[k].noTok) delete workers[k];
      save(); renderAll();
    });
    const btn = el.querySelector('.buy'); const full = a.forge && own >= forgeCount();
    if (full) { btn.removeAttribute('data-price'); btn.disabled = true; btn.textContent = '최대 ' + forgeCount() + '명'; btn.title = '강화창 수만큼만 고용 가능'; } else btn.disabled = S.money < hp;
    btn.onclick = () => {
      if (S.money < hp || (a.forge && aiOwned(a.id) >= forgeCount())) return;
      S.money -= hp; S.ais[a.id] = own + 1; S.co.hired[a.id] = 1; xp('e_hire'); play('buy');
      toast(a.name + (a.forge ? ' 고용 · 강화창에서 장착' : ' 고용 · 내 컴퓨터에서 붙이기'));
      save(); renderAll();
    };
    if (resvOn() && !hackRule('hand') && !a.forge) resvMark(el, { k: 'ai', id: a.id });
    list.appendChild(el);
    if (agShow(a) && agOpen[a.id]) list.insertAdjacentHTML('beforeend', agHTML(a));
  });
  buyKeyMark(list);
  list.insertAdjacentHTML('afterbegin', '<div class="hire-note"><b>수입 %</b> = 직접 작업 대비 수입</div>');
  list.querySelectorAll('[data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
  if (hackRule('hand')) { list.querySelectorAll('.buy').forEach(b => { b.removeAttribute('data-price'); b.disabled = true; b.title = '해커톤 규칙: AI 고용 금지'; });
    list.insertAdjacentHTML('afterbegin', '<div class="rule-note"><i class="codicon codicon-shield"></i> 해커톤 규칙: AI 고용·사용 금지</div>'); }
}

// ---------- 아이템 상점 ----------
// 개발권 사기: 고른 언어(하스켈 이상) 보관본 1개를 냄 (AI 안 붙은 것부터). 높은 언어일수록 핵심기술 많이
function buyDev(quiet, T = DEV_LV) {
  const s = S.slots.filter(x => x.lvl === T && !x.sub).sort((a, b) => (a.ai ? 1 : 0) - (b.ai ? 1 : 0))[0];
  if (!s) return;
  removeSlot(s.id); tixAdd(T); xp('e_dev');
  if (quiet) { log('[자동 연구] 개발권 구입 (' + LV[T].name + ' 1개)', 'dim'); save(); renderAll(); return; }
  play('buy'); log(LV[T].name + ' 개발권 구입 (보관본 1개 · 핵심기술 ' + tixCores(T) + '개)', 'ok'); toast(LV[T].name + ' 개발권 +1 (보유 ' + S.dev.tix + '장)');
  labI = S.dev.tix - 1; save(); tutEvent('buydev'); if (view !== 'lab') show('lab'); else renderAll();
}
let shopSkipSel = null;
function renderShop() {
  const list = $('#shopList'); list.innerHTML = '';
  const sec = (name, icon, color, note) => { const h = document.createElement('div'); h.className = 'sec-head'; h.style.setProperty('--c', color); h.innerHTML = tile(icon, color) + '<b>' + name + '</b>' + (note ? '<span class="muted">' + note + '</span>' : ''); list.appendChild(h); };
  // 아이템
  sec('아이템', 'package', '#c586c0');
  const gp = Math.round(B.GLASSES.price(S.runBest) * itemDisc());
  const g = document.createElement('div'); g.className = 'item';
  g.innerHTML = tile('sunglasses', '#c586c0') + '<div class="body"><div class="t">AI 안경</div><div class="d">시험 자동 입력 · 글자마다 ' + pctN(B.GLASSES.catchChar) + '% (블록 ' + pctN(B.GLASSES.catchBlock) + '%) 적발 시 1개 압수</div></div>' +
    '<span class="own">보유 ' + S.items.glasses + '개</span>';
  for (const n of [1, 5]) {
    const btn = document.createElement('button'); btn.className = 'btn'; btn.dataset.price = gp * n;
    btn.textContent = n + '개 ' + won(gp * n);
    btn.onclick = () => { if (S.money < gp * n) return; S.money -= gp * n; S.items.glasses += n; xp('e_glass'); play('buy'); toast('AI 안경 ' + n + '개 (보유 ' + S.items.glasses + '개)'); save(); renderAll(); };
    g.appendChild(btn);
  }
  if (resvOn()) resvMark(g, { k: 'glasses' });
  list.appendChild(g);
  // 초소형 카메라 (예전 테크트리 해금, LEGACY 꺼지면 안 보임)
  const cam = document.createElement('div');
  if (!LEGACY) { /* 안 보임 */ } else if (hasTech('camera')) {
    const cp = Math.round(B.CAMERA.price(S.runBest) * itemDisc());
    cam.className = 'item';
    cam.innerHTML = tile('device-camera', '#4ec9b0') + '<div class="body"><div class="t">초소형 카메라</div><div class="d">안경보다 덜 걸리고(글자마다 ' + pctN(B.CAMERA.catchChar) + '%, 블록 ' + pctN(B.CAMERA.catchBlock) + '%) 조금 빨라요</div></div><span class="own">보유 ' + S.items.camera + '개</span>';
    for (const n of [1, 5]) {
      const btn = document.createElement('button'); btn.className = 'btn'; btn.dataset.price = cp * n; btn.textContent = n + '개 ' + won(cp * n);
      btn.onclick = () => { if (S.money < cp * n) return; S.money -= cp * n; S.items.camera += n; play('buy'); toast('초소형 카메라 ' + n + '개 (보유 ' + S.items.camera + '개)'); save(); renderAll(); };
      cam.appendChild(btn);
    }
  } else {
    cam.className = 'item locked';
    cam.innerHTML = tile('device-camera', '#6b6b6b') + '<div class="body"><div class="t">초소형 카메라</div><div class="d">졸업 › 테크트리 › 아이템에서 열 수 있어요</div></div><span class="own"><i class="codicon codicon-lock"></i></span>';
  }
  if (LEGACY) list.appendChild(cam);
  if (!hackRule('hand')) shopTokRow(list);
  // 스킵권: 숙달된 언어부터 시작
  sec('이용권', 'debug-step-over', '#ce9178', '스킵권 · 개발권');
  const passed = LV.map((l, i) => i).filter(i => i > 0 && isPassed(i));
  const sk = document.createElement('div'); sk.className = 'item'; sk.id = 'skipItem';
  if (!passed.length) {
    sk.innerHTML = tile('debug-step-over', '#6b6b6b') + '<div class="body"><div class="t">스킵권</div><div class="d">시험 합격 언어가 생기면 구입 가능</div></div>';
  } else {
    const have = Object.keys(S.items.skip).filter(i => S.items.skip[i] > 0).map(i => LV[i].name + ' ' + S.items.skip[i] + '장').join(' · ');
    sk.innerHTML = tile('debug-step-over', '#ce9178') + '<div class="body"><div class="t">스킵권</div><div class="d">' + (have ? '보유: ' + have : '보유 없음') + '</div></div>' +
      '<select id="skipBuySel">' + passed.map(i => '<option value="' + i + '">' + LV[i].name + ' (+' + i + ') · ' + won(skipP(i)) + '</option>').join('') + '</select>';
    const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = '사기';
    const sel = sk.querySelector('select');
    if (shopSkipSel != null && passed.includes(shopSkipSel)) sel.value = shopSkipSel; else sel.value = passed[passed.length - 1];
    const upd = () => { shopSkipSel = +sel.value; btn.dataset.price = skipP(+sel.value); btn.disabled = S.money < +btn.dataset.price; };
    sel.onchange = upd; upd();
    btn.onclick = () => { const i = +sel.value, p = skipP(i); if (S.money < p) return; S.money -= p; S.items.skip[i] = (S.items.skip[i] || 0) + 1; play('buy'); toast(LV[i].name + ' 스킵권 구입'); save(); renderAll(); };
    sk.appendChild(btn);
    if (resvOn()) { resvMark(sk, { k: 'skip', i: +sel.value }); sel.addEventListener('change', () => resvMark(sk, { k: 'skip', i: +sel.value })); }
  }
  list.appendChild(sk);
  // 개발권: 값 = 최고 언어 보관본 1개
  const T = DEV_LV, tn = T <= S.best.lvl ? LV[T].name : '???';
  const dv = document.createElement('div'); dv.className = 'item'; dv.id = 'devItem';
  if (!S.sawTop) {
    dv.className = 'item locked';
    dv.innerHTML = tile('processor', '#6b6b6b') + '<div class="body"><div class="t">개발권</div><div class="d">' + tn + '(+' + T + ') 도달 시 구입 가능</div></div><span class="own"><i class="codicon codicon-lock"></i></span>';
  } else {
    // 하스켈 ~ 지금 열린 최고 언어 중 도착해 본 것만. 첫 줄은 #devItem (튜토리얼이 가리킴)
    for (let L = T; L <= Math.min(TOP(), MAX); L++) {
      if (L > T && L > S.best.lvl) break;
      const have = countSame(L), row = L === T ? dv : document.createElement('div');
      if (L !== T) row.className = 'item dev-sub';
      row.innerHTML = tile('processor', ['#4fc1ff', '#8fd16a', '#8fd16a', '#e5c07b', '#c586c0'][L - T] || '#4fc1ff') + '<div class="body"><div class="t">' + LV[L].name + ' 개발권 <span class="dev-g">핵심기술 ' + tixCores(L) + '개</span></div><div class="d">값: <b>' + LV[L].name + '(+' + L + ') 보관본 1개</b> · 내 컴퓨터에 ' + have + '개</div></div>' + (L === T ? '<span class="own">보유 ' + S.dev.tix + '장</span>' : '');
      const btn = document.createElement('button'); btn.className = 'btn'; btn.disabled = have < 1;
      btn.innerHTML = '<img src="assets/' + LV[L].icon + '" alt=""> ' + LV[L].name + ' 1개로 사기';
      btn.onclick = () => buyDev(false, L); row.appendChild(btn);   // buyDev(event)면 quiet로 읽혀 튜토리얼 신호가 안 갔음
      list.appendChild(row);
    }
  }
  if (!dv.parentNode) list.appendChild(dv);
  // 지갑 / 컴퓨터: 한 단계씩
  const tiers = (arr, cur, mk, buy) => arr.forEach((t, i) => {
    const el = document.createElement('div'); el.className = 'item' + (i === cur ? ' owned' : '') + (i < cur ? ' locked' : '') + (i > cur + 1 ? ' far' : '');
    el.innerHTML = mk(t, i);
    if (i > cur) {
      const tp = Math.round(t.price * itemDisc());
      const btn = document.createElement('button'); btn.className = 'btn'; btn.innerHTML = (tp < t.price ? '<s class="muted">' + won(t.price) + '</s> ' : '') + won(tp);
      if (i === cur + 1 && !hackRule('potato')) { btn.dataset.price = tp; btn.onclick = () => { if (S.money < tp) return; S.money -= tp; buy(i, t); play('buy'); save(); renderAll(); }; }
      else { btn.disabled = true; btn.title = hackRule('potato') ? '해커톤 규칙: 컴퓨터 못 바꿈' : '앞 단계 먼저 구입'; }
      el.appendChild(btn);
      if (resvOn() && arr === SLOTS_TIERS && i === cur + 1 && !hackRule('potato')) resvMark(el, { k: 'pc', tier: i });
    }
    list.appendChild(el);
  });
  sec('컴퓨터', 'device-desktop', '#3b8eea', hackRule('potato') ? '해커톤 규칙: 보관함 3칸 고정' : '보관함 칸 수');
  tiers(SLOTS_TIERS, S.tier, (t, i) => tile(i >= 4 ? 'server' : i >= 2 ? 'device-desktop' : 'vm', '#3b8eea') + '<div class="body"><div class="t">' + t.name + '</div><div class="d">보관함 ' + (t.slots + up('slots')) + '칸</div></div>',
    (i, t) => { S.tier = i; S.co.buyPc = true; xp('e_pc'); toast(t.name + ' · 보관함 ' + slotsMax() + '칸'); });
  list.querySelectorAll('[data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
  buyKeyMark(list);
}

// ---------- 졸업 / 학점 상점 / 테크트리 ----------
let gradPage = 'home';
function gradTitle() { let t = B.TITLES[0][1]; for (const [n, name] of B.TITLES) if (S.meta.grads >= n) t = name; return t; }
const techOpen = (t) => !hasTech(t.id) && !t.soon && t.need.every(hasTech);
function renderGrad() {
  const box = $('#grad'); const M = S.meta;
  const can = S.runBest >= TOP(), gain = B.creditsFor(S.earned);
  const head = (title) => '<div class="sub-head"><button class="btn small" data-page="home"><i class="codicon codicon-arrow-left"></i> 뒤로</button><b>' + title + '</b><span class="spacer"></span><span class="muted">학점</span> <b class="credit big">' + M.credits + '</b></div>';
  let h = '';
  if (gradPage === 'home') {
    const nOpen = B.TECH.filter(t => techOpen(t) && M.credits >= t.cost).length;
    const nUp = B.UPGRADES.filter(u => u.costs[up(u.id)] != null && M.credits >= u.costs[up(u.id)]).length;
    h = '<div class="grad-top">' + tile('graduate-cap', '#c586c0', true) + '<div><div class="muted">칭호</div><div class="title-big">' + gradTitle() + '</div><div class="muted">졸업 ' + M.grads + '번</div></div>' +
      '<span class="spacer"></span><div class="credit-box"><div class="muted">학점</div><div class="credit huge">' + M.credits + '</div></div></div>' +
      '<div class="hub" id="gradHub">' +
      '<button class="hub-btn reborn' + (can ? ' ready' : '') + '" data-page="reborn">' + tile('graduate-cap', '#c586c0', true) + '<b>졸업</b><span>' + (can ? '지금 졸업하면 학점 ' + gain : '+' + TOP() + ' 도착하면 가능') + '</span>' + (can ? '<em>졸업 가능</em>' : '') + '</button>' +
      '<button class="hub-btn" data-page="shop">' + tile('shop', '#e5c07b', true) + '<b>학점 상점</b><span>능력치 올리기</span>' + (nUp ? '<em>살 수 있음 ' + nUp + '</em>' : '') + '</button>' +
      '<button class="hub-btn" data-page="tree">' + tile('skills', '#3b8eea', true) + '<b>테크트리</b><span>새 기능 열기</span>' + (nOpen ? '<em>열 수 있음 ' + nOpen + '</em>' : '') + '</button>' +
      '</div>' + gradRoad();
  } else if (gradPage === 'reborn') {
    const pctDone = Math.min(100, Math.round(S.runBest / TOP() * 100));
    h = head('졸업') + '<div class="reborn-page">' +
      '<div class="rb-prog"><div class="muted">이번 판 최고 단계</div><div class="bar"><div style="width:' + pctDone + '%"></div></div><div><b>' + LV[S.runBest].name + '</b> +' + S.runBest + ' / +' + TOP() + '</div></div>' +
      '<div class="rb-gain"><span class="muted">받을 학점</span><span class="credit huge">' + gain + '</span><span class="muted">번 돈 ' + won(S.earned) + '</span></div>' +
      '<div class="rb-cols"><div><div class="muted">처음으로</div><div class="chips">' + ['돈', '강화 중인 언어', '보관함', 'AI', '컴퓨터', '아이템', '숙달'].map(x => '<span class="chip">' + x + '</span>').join('') + '</div></div>' +
      '<div><div class="muted">남는 것</div><div class="chips">' + ['학점', '능력치', '테크트리', '도감', '기록'].map(x => '<span class="chip keep">' + x + '</span>').join('') + '</div></div></div>' +
      '<button class="btn primary big-btn" id="btnGrad"' + (can ? '' : ' disabled') + '>' + (can ? '졸업하기' : '+' + TOP() + ' ' + LV[TOP()].name + '에 도착하면 졸업할 수 있어요') + '</button></div>';
  } else if (gradPage === 'shop') {
    h = head('학점 상점') + '<div class="up-grid">';
    for (const u of B.UPGRADES) {
      const n = up(u.id), max = u.costs.length, c = u.costs[n];
      h += '<div class="up-card" style="--c:' + u.color + '">' + tile(u.icon, u.color) + '<div class="up-name">' + u.name + '</div>' +
        '<div class="pips">' + Array.from({ length: max }, (_, k) => '<i class="' + (k < n ? 'on' : '') + '"></i>').join('') + '</div>' +
        '<div class="up-now">' + (n ? u.desc(n) : '없음') + (n < max ? ' <span class="muted">→ ' + u.desc(n + 1) + '</span>' : '') + '</div>' +
        (n < max ? '<button class="btn" data-up="' + u.id + '"' + (M.credits < c ? ' disabled' : '') + '>학점 ' + c + '</button>' : '<div class="maxed">최대</div>') + '</div>';
    }
    h += '</div>';
  } else {
    h = head('테크트리') + '<div class="tree-wrap" id="treeWrap"><svg class="tree-lines" id="treeLines"></svg><div class="lanes">';
    const node = (t, color) => {
      const own = hasTech(t.id), open = techOpen(t);
      const st = own ? 'own' : t.soon ? 'soon' : open ? 'open' : 'lock';
      return '<div class="node ' + st + (t.span ? ' span' : '') + '" data-id="' + t.id + '" style="--c:' + color + ';grid-row:' + (t.r + 1) + (t.span ? '' : ';grid-column:' + (t.c + 1)) + '">' +
        '<div class="nt">' + tile(own ? 'check' : t.icon, own ? '#23d18b' : open ? color : '#6b6b6b') + '<div><b>' + t.name + '</b><div class="nd">' + t.desc + '</div></div></div>' +
        (own ? '<div class="nb">해금됨</div>' : t.soon ? '<div class="nb">준비 중</div>' : '<button class="btn small' + (open ? ' primary' : '') + '" data-tech="' + t.id + '"' + (open && M.credits >= t.cost ? '' : ' disabled') + '>' + (open ? '' : '<i class="codicon codicon-lock"></i> ') + '학점 ' + t.cost + '</button>') + '</div>';
    };
    const lane = (L) => '<div class="lane" style="--c:' + L.color + '"><div class="lane-head">' + tile(L.icon, L.color) + '<b>' + L.name + '</b></div><div class="lane-grid">' +
        B.TECH.filter(t => t.lane === L.id).map(t => node(t, L.color)).join('') + '</div></div>';
    const side = ['item'];
    for (const L of B.LANES.filter(L => !side.includes(L.id))) {
      h += '<div class="lane" style="--c:' + L.color + '"><div class="lane-head">' + tile(L.icon, L.color) + '<b>' + L.name + '</b></div><div class="lane-grid">' +
        B.TECH.filter(t => t.lane === L.id).map(t => node(t, L.color)).join('') + '</div></div>';
    }
    h += '</div><div class="lane-end">' + B.TECH.filter(t => t.lane === 'end').map(t => node(t, '#9d9d9d')).join('') + '</div>';
    h += '<div class="lanes side">' + B.LANES.filter(L => side.includes(L.id)).map(lane).join('') + '</div></div>';
  }
  box.innerHTML = h;
  box.querySelectorAll('[data-page]').forEach(b => b.onclick = () => { gradPage = b.dataset.page; play('click'); renderGrad(); box.scrollTop = 0; });
  if ($('#btnGrad')) $('#btnGrad').onclick = graduate;
  box.querySelectorAll('[data-up]').forEach(b => b.onclick = () => {
    const u = B.UPGRADES.find(x => x.id === b.dataset.up), n = up(u.id), c = u.costs[n];
    if (c == null || M.credits < c) return;
    M.credits -= c; M.up[u.id] = n + 1; play('buy'); toast(u.name + ' Lv.' + (n + 1) + ' · ' + u.desc(n + 1));
    save(); renderAll();
  });
  box.querySelectorAll('[data-tech]').forEach(b => b.onclick = () => {
    const t = B.TECH.find(x => x.id === b.dataset.tech);
    if (!techOpen(t) || M.credits < t.cost) return;
    M.credits -= t.cost; M.tech[t.id] = true; M.techSpent = (M.techSpent || 0) + t.cost; play('success'); sparks(b, 24);
    log('테크트리 해금: ' + t.name, 'ok');
    save(); renderAll();
    if (TECH_TIPS[t.id]) tipStart([{ text: '<b>' + t.name + '</b> 해금!', go: true }].concat(TECH_TIPS[t.id]));
    if (!tipQ) checkLibUnlock(); else setTimeout(checkLibUnlock, 100);
  });
  if (gradPage === 'tree') drawTreeLines();
}
// 테크트리 연결선: 앞 칸 아래 → 다음 칸 위
function drawTreeLines() {
  const wrap = $('#treeWrap'), svg = $('#treeLines'); if (!wrap || !svg) return;
  const W = wrap.getBoundingClientRect();
  svg.setAttribute('width', W.width); svg.setAttribute('height', W.height);
  let out = '';
  for (const t of B.TECH) for (const n of t.need) {
    const a = wrap.querySelector('[data-id="' + n + '"]'), b = wrap.querySelector('[data-id="' + t.id + '"]'); if (!a || !b) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const x1 = ra.left + ra.width / 2 - W.left, y1 = ra.bottom - W.top, x2 = rb.left + rb.width / 2 - W.left, y2 = rb.top - W.top;
    const dy = Math.max(14, (y2 - y1) / 2);
    const st = hasTech(t.id) ? 'own' : hasTech(n) ? 'open' : 'lock';
    const color = st === 'own' ? '#23d18b' : st === 'open' ? getComputedStyle(b).getPropertyValue('--c').trim() || '#3b8eea' : '#7a7a7a';
    out += '<path class="ln ' + st + '" stroke="' + color + '" d="M' + x1 + ',' + y1 + ' C' + x1 + ',' + (y1 + dy) + ' ' + x2 + ',' + (y2 - dy) + ' ' + x2 + ',' + (y2 - 6) + '"/>' +
      '<path class="arrow" fill="' + color + '" d="M' + (x2 - 6) + ',' + (y2 - 9) + ' L' + (x2 + 6) + ',' + (y2 - 9) + ' L' + x2 + ',' + y2 + 'Z"/>';
  }
  svg.innerHTML = out;
}
window.addEventListener('resize', () => { if (view === 'grad' && gradPage === 'tree') drawTreeLines(); });
// 졸업 횟수로 열리는 것 (학점 아님): 세로 줄
function gradRoad() {
  const M = S.meta;
  const ms = B.LANG_UNLOCK.map((n, k) => ({ n, lang: B.GRAD_LVL + 1 + k }))
    .concat([{ n: B.LIB_UNLOCK.grads, lib: true }]).sort((a, b) => a.n - b.n);
  const next = ms.find(m => M.grads < m.n);
  let h = '<div class="road"><div class="road-head"><b>졸업 횟수로 열리는 것</b><span class="muted">지금 ' + M.grads + '번 졸업</span></div><div class="road-list">';
  for (const m of ms) {
    const done = M.grads >= m.n, cur = m === next;
    const nm = m.lib ? '라이브러리 탭' : (S.best.lvl >= m.lang ? LV[m.lang].name : '???');
    const ic = m.lib ? tile('library', done ? '#4fc1ff' : '#6b6b6b') : tile('symbol-misc', done ? '#e5c07b' : '#6b6b6b');
    h += '<div class="road-item' + (done ? ' done' : '') + (cur ? ' cur' : '') + '"><div class="road-dot">' + (done ? '<i class="codicon codicon-check"></i>' : m.n) + '</div>' +
      '<div class="road-n">' + m.n + '번째 졸업</div>' + ic + '<div class="road-body"><b>' + nm + '</b><span class="muted">' + (m.lib ? '학점으로 뽑는 부적' : '새 언어 · +' + m.lang) + '</span></div>' +
      (done ? '<span class="road-st ok">열림</span>' : cur ? '<span class="road-st">' + (m.n - M.grads) + '번 남음</span>' : '') + '</div>';
  }
  return h + '</div></div>';
}
// 졸업 이펙트: 학사모가 크게 지나가고 몇 번째 졸업 / 칭호 / 학점
function gradFx(n, title, before, gain, newTop) {
  const el = document.createElement('div'); el.className = 'grad-fx';
  el.innerHTML = '<div class="fx-cap">' + giSvg('graduate-cap') + '</div>' +
    '<div class="fx-card"><div class="fx-n">' + n + '번째 졸업</div><div class="fx-title">' + title + '</div>' +
    '<div class="fx-cr">학점 <b>' + before + '</b> <span class="fx-plus">+' + gain + '</span></div>' +
    (newTop ? '<div class="fx-new">새 언어가 열렸어요 · +' + newTop + '</div>' : '') + '</div>';
  document.body.appendChild(el);
  setTimeout(() => { const p = el.querySelector('.fx-cr b'); if (p) p.textContent = before + gain; el.querySelector('.fx-plus').classList.add('done'); }, 1700);
  setTimeout(() => el.remove(), 3500);
}
function graduate() {
  if (S.runBest < TOP()) return;
  const gain = B.creditsFor(S.earned);
  modal('졸업', '학점 <b>' + gain + '</b>을 받고 처음부터 다시 시작할까요?',
    [{ t: '취소' }, { t: '졸업하기', primary: true, fn: () => {
      macros[0] = macros[1] = null; exam = null; editing = null; for (const k in workers) delete workers[k];
      const meta = S.meta; const before = meta.credits, topBefore = TOP(); meta.credits += gain; meta.grads++;
      S = Object.assign(newState(), { sound: S.sound, keySound: S.keySound, best: S.best, stats: S.stats, meta, tut: -1 });
      term.innerHTML = ''; intro();
      log(meta.grads + '번째 졸업 · 학점 +' + gain + ' (지금 ' + meta.credits + ') · ' + gradTitle(), 'ok');
      play('success'); setTimeout(() => play('coin', 1.3), 150);
      gradPage = 'home'; save(); show('grad'); renderEditor();
      const newTop = TOP() > topBefore ? TOP() : 0;
      if (newTop) log('새 언어가 열렸어요: +' + newTop, 'warn');
      gradFx(meta.grads, gradTitle(), before, gain, newTop);
      setTimeout(checkLibUnlock, 3600);
      if (meta.grads === 1) setTimeout(() => tipStart([{ view: 'grad', el: '#gradHub', text: '졸업 축하해요! <b>학점</b>으로<br>· <b>학점 상점</b>: 능력치 올리기<br>· <b>테크트리</b>: 새 기능 열기' }]), 3500);
    } }]);
}

// ---------- 라이브러리 ----------
const libUnlocked = () => S.meta.grads >= B.LIB_UNLOCK.grads;
const libSlots = () => B.LIB_SLOTS + up('libslot');
const siSvg = (n) => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + SI[n] + '"/></svg>';
function checkLibUnlock() {
  if (S.meta.libOpen || !libUnlocked()) return;
  S.meta.libOpen = true; save(); renderLibNav();
  tipStart([{ text: '<b>라이브러리</b> 해금!', go: true }, { view: 'lib', el: '#libDraw', text: '학점으로 <b>뽑기</b>를 해서 라이브러리를 모으고, <b>장착</b>하면 효과가 생겨요.' }]);
}
function renderLibNav() { const b = $('#activity [data-view=lib]'); if (b) b.classList.toggle('locked', !libUnlocked()); }
function libCard(L, extra, atLv) {
  const lv = atLv || S.meta.libs[L.id] || 0, R = B.RARITY[L.rar], eq = (S.meta.libEq || []).includes(L.id);
  if (!lv && !extra) return '<div class="lib-card unknown"><div class="lib-ic"><i class="codicon codicon-question"></i></div><div class="lib-nm">???</div><div class="lib-rar">' + R.name + '</div></div>';
  return '<div class="lib-card r-' + L.rar + (eq ? ' eq' : '') + '" data-lib="' + L.id + '" style="--c:' + R.color + '">' + (extra || '') +
    '<div class="lib-ic">' + siSvg(L.icon) + '</div><div class="lib-nm">' + L.name + '</div>' +
    '<div class="lib-rar">' + R.name + ' · Lv.' + Math.max(1, lv) + '/' + B.LIB_MAX + '</div><div class="lib-ef">' + L.desc(L.v * Math.max(1, lv)) + '</div></div>';
}
function renderLib() {
  const box = $('#lib'); const M = S.meta;
  if (!libUnlocked()) {
    box.innerHTML = '<div class="lib-locked">' + tile('library', '#4fc1ff', true) + '<b>라이브러리는 아직 잠겨 있어요</b>' +
      '<div class="cond"><span>졸업하기</span><b>' + Math.min(M.grads, B.LIB_UNLOCK.grads) + ' / ' + B.LIB_UNLOCK.grads + '번</b></div></div>';
    return;
  }
  const eq = M.libEq || (M.libEq = []), n = libSlots();
  let h = '<div class="sub-head">' + tile('library', '#4fc1ff') + '<b>라이브러리</b><span class="spacer"></span><span class="muted">학점</span> <b class="credit big">' + M.credits + '</b></div>';
  h += '<div class="lib-sec"><b>장착</b><span class="muted">' + eq.length + ' / ' + n + '칸 · 누르면 빼기</span></div><div class="lib-slots">';
  for (let i = 0; i < 6; i++) {
    if (i < eq.length) h += libCard(LIB_BY[eq[i]]);
    else if (i < n) h += '<div class="lib-card empty">빈 칸</div>';
    else h += '<div class="lib-card lockslot"><i class="codicon codicon-lock"></i><span>학점 상점에서 칸 늘리기</span></div>';
  }
  h += '</div><div class="lib-draw" id="libDraw">' + tile('gift', '#e5c07b', true) +
    '<div class="body"><b>뽑기</b><div class="rates">' + Object.values(B.RARITY).map(r => '<span style="color:' + r.color + '">' + r.name + ' ' + r.rate + '%</span>').join(' · ') + '</div><div class="muted">같은 걸 또 뽑으면 레벨업 (최대 ' + B.LIB_MAX + ')</div></div>' +
    '<button class="btn primary" data-draw="1"' + (M.credits < B.LIB_DRAW.one ? ' disabled' : '') + '>1번 · 학점 ' + B.LIB_DRAW.one + '</button>' +
    '<button class="btn primary" data-draw="10"' + (M.credits < B.LIB_DRAW.ten ? ' disabled' : '') + '>10번 · 학점 ' + B.LIB_DRAW.ten + '</button></div>';
  const owned = B.LIBS.filter(L => M.libs[L.id]).length;
  h += '<div class="lib-sec"><b>보유</b><span class="muted">' + owned + ' / ' + B.LIBS.length + ' · 누르면 장착</span></div><div class="lib-grid">' + B.LIBS.map(L => libCard(L)).join('') + '</div>';
  box.innerHTML = h;
  box.querySelectorAll('.lib-card[data-lib]').forEach(c => c.onclick = () => {
    const id = c.dataset.lib, k = eq.indexOf(id);
    if (k >= 0) eq.splice(k, 1);
    else if (eq.length >= n) { toast('장착 칸이 꽉 찼어요 · 먼저 하나를 빼세요', true); return; }
    else eq.push(id);
    play('click'); save(); renderAll();
  });
  box.querySelectorAll('[data-draw]').forEach(b => b.onclick = () => libDraw(+b.dataset.draw));
}
function libDraw(n) {
  const M = S.meta, cost = n === 10 ? B.LIB_DRAW.ten : B.LIB_DRAW.one;
  if (M.credits < cost) return;
  M.credits -= cost;
  const res = [];
  for (let i = 0; i < n; i++) {
    let r = Math.random() * 100, rar = 'common';
    for (const [k, v] of Object.entries(B.RARITY)) { if (r < v.rate) { rar = k; break; } r -= v.rate; }
    const pool = B.LIBS.filter(L => L.rar === rar), L = pool[Math.floor(Math.random() * pool.length)];
    const lv = M.libs[L.id] || 0;
    let tag;
    if (!lv) tag = 'NEW'; else if (lv < B.LIB_MAX) tag = 'Lv.' + (lv + 1); else { tag = '최대 · 학점 +1'; M.credits += 1; }
    M.libs[L.id] = Math.min(B.LIB_MAX, lv + 1);
    res.push({ L, tag, lv: M.libs[L.id] });
  }
  play('success'); save(); renderAll();
  const wrap = document.createElement('div'); wrap.className = 'draw-res' + (n === 1 ? ' one' : '');
  setTimeout(() => $('#modalBox').classList.toggle('wide', n > 1), 0);
  wrap.innerHTML = res.map((x, i) => '<div class="pop" style="animation-delay:' + (i * 0.12) + 's">' + libCard(x.L, '<em class="tag">' + x.tag + '</em>', x.lv) + '</div>').join('');
  modal(n === 1 ? '뽑기 결과' : '10번 뽑기 결과', wrap, [{ t: '확인', primary: true }]);
  if (res.some(x => x.L.rar === 'legend')) setTimeout(() => { play('coin', 1.3); sparks($('#modalBox'), 40, ['#e5c07b', '#ffd700', '#fff']); }, 400);
}

// ---------- 상태바 ----------
let lastListRender = 0;
function renderStatus() {
  const tot = total();
  if (tot > S.best.total) S.best.total = tot;
  setHTML($('#sbMoney'), won(S.money));
  $('#sbTotal').textContent = '총자산 ' + won(tot);
  { const f = resvInfo(S.resv), sr = $('#sbResv'); sr.hidden = !f;
    if (f) setHTML(sr, '<i class="codicon codicon-bookmark"></i> 예약 ' + f.name + ' · ' + Math.min(100, Math.floor(S.money / f.price * 100)) + '%'); }
  const sc = $('#sbCore'); sc.hidden = !devOpen();
  if (!sc.hidden) setHTML(sc, giSvg('processor') + ' 핵심기술 ' + S.dev.core + ' / ' + coreCap() + (S.dev.tix ? ' · 개발권 ' + S.dev.tix + '장' : ''));
  const working = S.slots.filter(s => s.ai).length;
  setHTML($('#sbAi'), `<i class="codicon codicon-copilot"></i> AI ${working}명 작업 중`);
  setHTML($('#sbSlots'), `<i class="codicon codicon-database"></i> ${S.slots.length}/${slotsMax()}`);
  const title = (exam ? `${LV[exam.lvl].name} 시험 중` : `${LV[S.lvl].name} +${S.lvl}`) + ` — ${S.hack ? '해커톤 · ' + HK().name : coName(S.meta.coN)}`;
  if ($('#tbTitle').textContent !== title) $('#tbTitle').textContent = title;
  const now = performance.now();
  if (now - lastListRender > 500) {
    lastListRender = now;
    if (view === 'hire') document.querySelectorAll('#hireList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
    if (view === 'shop') document.querySelectorAll('#shopList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
    if (view === 'lab' && !labBusy) renderLab();
  }
}
function renderSettings() {
  $('#optSound').checked = S.sound; $('#optKey').checked = S.keySound;
  $('#bestInfo').textContent = `최고 단계 +${S.best.lvl} (${LV[S.best.lvl].name}) · 최고 총자산 ${won(S.best.total)} · 강화 ${S.stats.tries}번 · 폭발 ${S.stats.booms}번 · 확률 뚫기 ${S.stats.lucky}번`;
}
$('#optSound').onchange = e => { S.sound = e.target.checked; save(); };
$('#optVol').value = Math.round(sfxVol * 100); $('#optVolN').textContent = Math.round(sfxVol * 100) + '%';
$('#optVol').oninput = e => { sfxVol = e.target.value / 100; $('#optVolN').textContent = e.target.value + '%'; try { localStorage.setItem('lang-upgrade-vol', sfxVol); } catch (er) {} };
$('#optVol').onchange = () => play('success');
$('#optKey').onchange = e => { S.keySound = e.target.checked; save(); };
// --- 개발자 모드 (테스트용) ---
// 비밀번호는 SHA-256으로만 저장 (공개해도 비번이 안 보이게)
const DEV_HASH = 'f5108009a390749660ab71df4021480885dc18a9d7dfa577286c0f745732abb6';
async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
let devOn = false; try { devOn = localStorage.getItem('lang-upgrade-dev') === '1'; } catch (e) {}
function renderDev() {
  $('#devLogin').hidden = devOn; const p = $('#devPanel'); p.hidden = !devOn;
  if (!devOn || p.contains(document.activeElement)) return;
  const num = (k, label, v) => '<label>' + label + '<input type="number" data-dv="' + k + '" value="' + v + '"></label>';
  p.innerHTML = '<div class="dev-head"><i class="codicon codicon-debug"></i> <b>개발자 모드</b><span class="spacer"></span><button class="btn small" data-da="off">끄기</button></div>' +
    '<div class="dev-grid">' + num('money', '돈', Math.floor(S.money)) +
    '<label>강화 단계<select data-dv="lvl">' + LV.map((l, i) => '<option value="' + i + '"' + (i === S.lvl ? ' selected' : '') + '>+' + i + ' ' + l.name + '</option>').join('') + '</select></label>' +
    num('glasses', 'AI 안경', S.items.glasses) + num('camera', '초소형 카메라', S.items.camera) + '</div>' +
    '<div class="dev-btns">' +
    '<button class="btn small" data-da="m1">돈 +1억</button>' +
    '<button class="btn small" data-da="pass">모든 언어 숙달</button><button class="btn small" data-da="ais">AI 전부 +1</button>' +
    '<button class="btn small" data-da="seen">모든 언어 발견</button>' +
    '<button class="btn small" data-da="core">핵심기술 +1</button><button class="btn small" data-da="tix">개발권 +1</button><button class="btn small" data-da="seed">시드 +10</button><button class="btn small" data-da="ach">업적 전부</button><button class="btn small" data-da="sale">매각 횟수 +1</button></div>' +
    '<div class="muted">숫자를 바꾸고 다른 곳을 누르면 바로 적용돼요.</div>';
}
function devSet(k, v) {
  if (k === 'money') S.money = Math.max(0, v);
  else if (k === 'lvl') { S.lvl = Math.min(LV.length - 1, Math.max(0, v)); reach(S.lvl); }
  else if (k === 'glasses' || k === 'camera') S.items[k] = Math.max(0, Math.floor(v));
  save(); renderAll();
}
$('#btnDev').onclick = async () => {
  if (await sha256($('#devPw').value) !== DEV_HASH) { toast('비밀번호가 달라요', true); return; }
  devOn = true; try { localStorage.setItem('lang-upgrade-dev', '1'); } catch (e) {}
  $('#devPw').value = ''; play('success'); toast('개발자 모드 켜짐'); renderDev();
};
$('#devPw').onkeydown = (e) => { if (e.key === 'Enter') $('#btnDev').click(); };
$('#devPanel').addEventListener('change', (e) => { const el = e.target.closest('[data-dv]'); if (el) { el.blur(); devSet(el.dataset.dv, +el.value); } });
$('#devPanel').addEventListener('click', (e) => {
  const b = e.target.closest('[data-da]'); if (!b) return; const a = b.dataset.da;
  if (a === 'off') { devOn = false; try { localStorage.removeItem('lang-upgrade-dev'); } catch (e) {} }
  else if (a === 'm1') S.money += 1e8;
  else if (a === 'pass') LV.forEach(l => S.passed[l.id] = true);
  else if (a === 'tech') B.TECH.filter(t => !t.soon).forEach(t => { S.meta.tech[t.id] = true; });
  else if (a === 'libs') { B.LIBS.forEach(l => S.meta.libs[l.id] = B.LIB_MAX); }
  else if (a === 'ais') AIS.forEach(x => S.ais[x.id] = aiOwned(x.id) + 1);
  else if (a === 'seen') S.best.lvl = LV.length - 1;
  else if (a === 'core') { S.dev.core = Math.min(coreCap(), S.dev.core + 1); S.sawTop = true; }
  else if (a === 'tix') { tixAdd(DEV_LV); S.sawTop = true; }
  else if (a === 'seed') S.meta.seeds += 10;
  else if (a === 'sale') S.meta.sales++;
  else if (a === 'ach') B.ACH.forEach(x => { if (!achGot(x.id)) S.meta.ach[x.id] = Date.now(); });
  play('click'); save(); renderAll(); renderDev(); toast('적용했어요');
});
$('#btnTut').onclick = () => { S.tut = 0; save(); show('forge'); tutShow(); };
function wipe() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  S = newState(); load(); editing = null; exam = null;   // load(): 빠진 칸(meta.flag 등) 채움 macros[0] = macros[1] = null; for (const k in workers) delete workers[k];
  closeDeskWin(); $('#desk').hidden = true; $('#app').hidden = false;
  term.innerHTML = ''; intro(); show('forge'); renderEditor(); save();
}
$('#btnReset').onclick = () => { deleteRecord(); };
$('#btnShowCode').onclick = () => { if (myCode) showCode(); else cloudCreate(); };

function renderAll() {
  renderForge(); renderStatus();
  $('#btnPeek').hidden = S.desk || S.meta.sales < 1;
  if (view === 'pc') renderPC();
  if (view === 'hire') renderHire();
  if (view === 'shop') renderShop();
  if (view === 'settings') renderSettings();
  if (view === 'auto') renderAutoSet();
  $('#navAuto').hidden = !S.meta.vault; if (view === 'auto' && !S.meta.vault && !S.desk) show('forge');
  if (view === 'lab') renderLab();
  $('#navDc').hidden = !dcOpen(); if (view === 'dc') { if (dcOpen()) renderDC(); else if (!S.desk) show('forge'); }
  $('#navSale').hidden = !saleOpen(); saleDot(); $('#saleHelp').hidden = !S.meta.sales; if (view === 'sale') { if (saleOpen()) renderSale(); else if (!S.desk) show('forge'); }
  if (view === 'grad') renderGrad();
  if (view === 'lib') renderLib();
  if (view === 'settings') { renderDev(); renderCodeInfo(); }
  if (LEGACY) renderLibNav();
  if (view === 'shop' || view === 'hire') document.querySelectorAll('#shopList [data-price], #hireList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
  if (view === 'exam' && !exam) renderExam();
}

// ---------- 튜토리얼 ----------
// wait: 이 이벤트가 오면 다음 단계로. 없으면 [다음] 버튼
const TUT = [
  { el: null, text: '안녕하세요! 저는 <b>심심이</b>예요.<br>언어를 <b>강화</b>하면 더 좋은 언어로 바뀌어요.<br><b>01 실행파일</b>부터 시작!' },
  { el: '#sbMoney', text: '여기가 <b>가진 돈</b>이에요.<br>강화엔 돈이 들어요. 먼저 벌어 봐요!' },
  { el: '#btnStore', text: '돈은 <b>보관한 언어</b>로 벌어요.<br>01 실행파일을 <b>보관</b>해 봐요. (S 키)', wait: 'store' },
  { el: '#activity [data-view=pc]', text: '잘했어요! <b>내 컴퓨터</b>로 가요.', wait: 'view:pc' },
  { el: '#slots', text: '여기가 <b>보관함</b>이에요.<br>보관한 언어가 한 칸씩 들어가요.' },
  { el: '#slots .slot [data-act=work]', text: '<b>작업하기</b>를 눌러요.', wait: 'work', done: () => !!editing },
  { el: '#editor', text: '위 코드를 <b>똑같이</b> 치면 돈이 들어와요.<br>강화비만큼 모아 봐요!', wait: 'money', cond: () => S.money >= costOf(0), done: () => S.money >= costOf(0), above: true },
  { el: '#activity [data-view=forge]', text: '돈이 모였어요! <b>강화</b>하러 가요.', wait: 'view:forge' },
  { el: '.odds', text: '<b>파괴</b>되면 실행파일부터 다시예요.<br>두근두근하죠?' },
  { el: '#btnEnhance', text: '<b>강화</b>를 눌러요. (Space)', wait: 'enhance' },
  { el: '#backupRow', text: '파괴가 무서우면 <b>git 백업</b>.<br>돈이 더 들지만 파괴돼도 안전해요.' },
  { el: '.btns', text: '<b>보관</b>은 내 컴퓨터로, <b>판매</b>는 바로 돈으로.<br>둘 다 실행파일부터 다시 시작해요.' },
  { el: '#activity [data-view=exam]', text: '<b>시험</b>: 같은 언어 ' + B.EXAM_FEE + '개로 응시.<br>합격하면 그 언어 수입 ×' + B.MASTER_MULT + '!' },
  { el: '#activity [data-view=hire]', text: '<b>고용</b>: AI가 대신 코드를 쳐요.<br>저도 거기 있어요. 일은 좀 못하지만요.' },
  { el: '#activity [data-view=shop]', text: '<b>아이템</b>: AI 안경, 스킵권, 컴퓨터 등.' },
  { el: '#activity [data-view=ach]', text: '<b>업적</b>: 처음 해 보는 일마다 달성.<br>보상이 붙은 업적도 있어요.' },
  { el: null, text: '목표는 <b>최고 언어(+' + B.BASE_TOP + ')</b>에서 <b>핵심기술</b>을 만들어<br><b>회사를 매각</b>하는 거예요. 화이팅!' },
];
// 기다리는 단계인데 이미 해 둔 상태면 (먼저 눌렀거나, 매크로·자동이 해 줬거나) 그 단계는 건너뜀
function stepDone(st) {
  if (!st || !st.wait) return false;
  if (st.done) return !!st.done();
  return st.wait.startsWith('view:') && view === st.wait.slice(5) && $('#app') && !$('#app').hidden;
}
function tutShow() {
  if (tipQ) return;
  while (S.tut >= 0 && S.tut < TUT.length && stepDone(TUT[S.tut])) S.tut++;
  if (S.tut >= TUT.length) S.tut = -1;
  const on = S.tut >= 0 && S.tut < TUT.length;
  $('#tutRing').hidden = !on; $('#tutBubble').hidden = !on;
  if (!on) return;
  const st = TUT[S.tut];
  $('#tutText').innerHTML = st.text;
  $('#tutNext').hidden = !!st.wait;
  $('#tutNext').textContent = S.tut === TUT.length - 1 ? '시작하기' : '다음';
  tutPosition();
}
function tutPosition() {
  const st = tipQ ? tipQ.steps[tipQ.i] : (S.tut >= 0 && S.tut < TUT.length ? TUT[S.tut] : null);
  if (!st) return;
  const ring = $('#tutRing'), bub = $('#tutBubble');
  const el = st.el && document.querySelector(st.el);
  const vw = innerWidth, vh = innerHeight, bw = bub.offsetWidth, bh = bub.offsetHeight;
  if (!el || !el.offsetParent) {
    ring.className = 'tut-ring center'; Object.assign(ring.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px' });
    Object.assign(bub.style, { left: (vw - bw) / 2 + 'px', top: (vh - bh) / 2 + 'px' });
    tutFace(bub, (vw - bw) / 2, vw, bw); return;
  }
  const r = el.getBoundingClientRect(), pad = 4;
  ring.className = 'tut-ring';
  Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  let top = st.above || r.bottom + bh + 16 > vh ? r.top - bh - 12 : r.bottom + 12;
  if (top < 8) top = Math.min(vh - bh - 8, r.bottom + 12);
  let left = r.left + r.width / 2 - bw / 2;
  left = Math.max(8, Math.min(vw - bw - 8, left));
  left = tutFace(bub, left, vw, bw);
  if (bub.classList.contains('face-t') && top < 80) top = Math.min(vh - bh - 8, r.bottom + 80);
  Object.assign(bub.style, { left: left + 'px', top: top + 'px' });
}
// 심심이 얼굴: 말풍선 밖 왼쪽(공간 없으면 오른쪽, 좁은 화면은 위)
function tutFace(bub, left, vw, bw) {
  const FW = 104; let side = 'l';
  if (vw < 600) side = 't';
  else if (left < FW + 8) { if (left + bw + FW + 8 <= vw) side = 'r'; else left = Math.min(vw - bw - 8, FW + 8); }
  bub.classList.toggle('face-r', side === 'r'); bub.classList.toggle('face-t', side === 't');
  return left;
}
function tutEvent(ev) {
  if (tipQ) { const t = tipQ.steps[tipQ.i]; if (t && t.wait === ev) { tipQ.i++; tipStep(); return; } }
  if (!(S.tut >= 0 && S.tut < TUT.length)) return;
  const st = TUT[S.tut];
  if (st.wait !== ev) return;
  if (st.cond && !st.cond()) return;
  S.tut++; save(); setTimeout(tutShow, 50);
}
$('#tutNext').onclick = () => { if (tipQ) { tipQ.i++; play('click'); tipStep(); return; } S.tut++; if (S.tut >= TUT.length) S.tut = -1; save(); play('click'); tutShow(); };
$('#tutSkip').onclick = () => {
  if (tipQ) { // 나중에: 그 화면에 처음 들어갈 때 다시 보여 줌
    const rest = tipQ.steps.slice(tipQ.i + 1);
    tipQ = null; tipStep(); tipLater(rest); return;
  }
  S.tut = -1; save(); tutShow(); };
window.addEventListener('resize', tutPosition);
// --- 짧은 안내 (튜토리얼 말풍선 재사용) ---
let tipQ = null; // { steps: [{ view, el, text, go }], i }
const TECH_TIPS = {
  macro:  [{ view: 'forge', el: '#macroRow', text: '목표를 고르고 <b>시작</b>을 누르면 알아서 강화해요.' }],
  forge2: [{ view: 'forge', el: '#forgeTabs', text: '위 탭을 눌러 <b>두 번째 강화창</b>으로 바꿔요.' }],
  synth:  [{ view: 'pc', el: '#slots', text: '같은 언어가 3개 모이면 <b>3개 합성</b> 버튼이 생겨요.' }],
};
for (const e of EVOS) TECH_TIPS[e.unlock] = [{ view: 'hire', el: '[data-evo="' + e.base + '"] .form-sw', text: '<b>진화형</b>을 누르면 ' + e.name + '을(를) 고용할 수 있어요.' }];
TECH_TIPS.evo_copilot.push({ view: 'forge', el: '#copRow', text: '고용한 코파일럿은 여기서 <b>장착</b>해요. 지금 떠 있는 언어로 돈을 벌어요.' });
TECH_TIPS.fskip1 = [{ view: 'forge', el: '#skipRow', text: '강화창 왼쪽 위 <b>스킵권</b>에서 +1부터 <b>공짜</b>로 바로 시작할 수 있어요. 무제한이에요.' }];
TECH_TIPS.camera = [{ view: 'shop', el: '#shopList', text: '아이템 상점에서 <b>초소형 카메라</b>를 살 수 있어요. 시험에서 안경 옆에 버튼이 생겨요.' }];
// 그 화면에 들어갈 때 보여 줄 안내 (여러 개면 이어 붙임)
function tipLater(steps) {
  const rest = steps.filter(x => !x.go); if (!rest.length || !rest[0].view) return;
  const k = "pending:" + rest[0].view; S.meta.tips[k] = (S.meta.tips[k] || []).concat(rest); save();
}
function tipStart(steps) {
  if (S.tut >= 0 && S.tut < TUT.length) { tipLater(steps); return; }
  if (tipQ) { tipQ.steps.push(...steps); return; }   // 이미 안내 중이면 뒤에 이어서
  tipQ = { steps, i: 0 }; tipStep();
}
function tipStep() {
  while (tipQ && stepDone(tipQ.steps[tipQ.i])) tipQ.i++;
  const st = tipQ && tipQ.steps[tipQ.i];
  if (!st) { tipQ = null; $('#tutRing').hidden = true; $('#tutBubble').hidden = true; $('#tutBlock').hidden = true; $('#tutSkip').textContent = '튜토리얼 건너뛰기'; $('#tutSkip').hidden = false; tutShow(); return; }
  if (st.view && view !== st.view) show(st.view);
  $('#tutRing').hidden = false; $('#tutBubble').hidden = false;
  $('#tutText').innerHTML = st.text;
  $('#tutNext').hidden = !!st.wait; $('#tutNext').textContent = st.go ? '보러 가기' : '확인';
  $('#tutSkip').hidden = !(st.go || st.wait) || st.lock; $('#tutSkip').textContent = '나중에';
  $('#tutBlock').hidden = !st.lock;
  setTimeout(tutPosition, 30);
}
function tipPending(v) {
  const k = 'pending:' + v, steps = S.meta.tips[k];
  if (!steps || tipQ) return;
  delete S.meta.tips[k]; save();
  setTimeout(() => tipStart(steps), 150);
}

// ---------- 시작 ----------
function intro() {
  log('언어 강화하기 v4.13', 'dim');
  log('강화할수록 언어 변화 · 다음 언어는 직접 발견', 'dim');
  log('보관한 언어 → [내 컴퓨터]에서 코드 입력으로 수익', 'dim');
  log('');
}
load();
intro();
// 꺼져 있던 동안은 아무것도 안 함 (오프라인 진행 없음): 끈 시점부터 그대로 이어서
// ---------- 저장 코드 (온라인, Supabase) ----------
const cloudOn = typeof CLOUD !== 'undefined' && !!(CLOUD.url && CLOUD.key);
const CODE_KEY = 'lang-upgrade-code';
let myCode = null; try { myCode = localStorage.getItem(CODE_KEY); } catch (e) {}
let cloudLast = '', cloudAt = 0, cloudErr = false;
const fmtCode = (c) => c ? c.slice(0, 4) + '-' + c.slice(4) : '';
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map(x => A[x % A.length]).join(''); }
async function rpc(name, args, keep) {
  const r = await fetch(CLOUD.url.replace(/\/$/, '') + '/rest/v1/rpc/' + name, { method: 'POST', keepalive: !!keep,
    headers: { apikey: CLOUD.key, Authorization: 'Bearer ' + CLOUD.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(name + ' ' + r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
function setCode(c) { myCode = c; try { if (c) localStorage.setItem(CODE_KEY, c); else localStorage.removeItem(CODE_KEY); } catch (e) {} }
async function cloudSave(keep) {
  if (!cloudOn || !myCode) return;
  save(); const data = JSON.stringify(S);
  if (data === cloudLast && !keep) return;
  try { await rpc('put_save', { p_code: myCode, p_data: JSON.parse(data) }, keep); cloudLast = data; cloudAt = Date.now(); if (cloudErr) { cloudErr = false; toast('온라인 저장이 다시 돼요'); } }
  catch (e) { if (!cloudErr) { cloudErr = true; toast('온라인 저장 실패 · 인터넷을 확인해 주세요 (이 컴퓨터엔 저장돼요)', true); } }
  renderCodeInfo();
}
// 새 코드를 만들어 지금 기록을 올리고 코드를 보여 줌
async function cloudCreate(then) {
  if (!cloudOn) { then && then(); return; }
  save();
  for (let i = 0; i < 5; i++) {
    const c = newCode();
    try {
      const ok = await rpc('create_save', { p_code: c, p_data: S });
      if (ok) { setCode(c); cloudLast = JSON.stringify(S); cloudAt = Date.now(); showCode(then); return; }
    } catch (e) { toast('온라인 저장 코드를 못 만들었어요 · 이 컴퓨터에만 저장돼요', true); then && then(); return; }
  }
  toast('온라인 저장 코드를 못 만들었어요 · 잠시 뒤 다시 해 주세요', true);
  then && then();
}
function showCode(then) {
  modal('저장 코드', '<div class="code-big">' + fmtCode(myCode) + '</div><p>이 코드를 <b>적어 두세요.</b><br>다른 컴퓨터에서도 로비의 <b>코드로 이어하기</b>에 넣으면 이어서 할 수 있어요.</p><p class="muted">코드를 알면 누구나 이 기록으로 할 수 있으니 친구에게 알려 주지 마세요.</p>',
    [{ t: '복사', fn: () => { try { navigator.clipboard.writeText(fmtCode(myCode)); toast('복사했어요'); } catch (e) {} showCode(then); } }, { t: '적어 뒀어요', primary: true, fn: () => then && then() }]);
}
function askCode() {
  const box = document.createElement('div');
  box.innerHTML = '<p>저장 코드를 넣으세요.</p><input class="code-in" id="codeIn" maxlength="9" placeholder="ABCD-1234" autocomplete="off" spellcheck="false"><div class="code-msg" id="codeMsg"></div>';
  const go = async () => {
    const c = normCode($('#codeIn').value); const msg = $('#codeMsg');
    if (c.length !== 8) { msg.textContent = '코드는 8글자예요'; return; }
    msg.textContent = '찾는 중…';
    try {
      const data = await rpc('get_save', { p_code: c });
      if (!data) { msg.textContent = '그런 코드가 없어요'; return; }
      if (!(data.ver >= 3)) { msg.textContent = '예전 버전 기록이라 불러올 수 없어요'; return; }
      if (myCode && myCode !== c) await cloudSave();
      closeModal(); loadData(data); setCode(c); cloudLast = JSON.stringify(S); cloudAt = Date.now();
      toast('코드 ' + fmtCode(c) + ' 기록을 불러왔어요'); enterGame();
    } catch (e) { msg.textContent = '연결이 안 돼요. 인터넷을 확인해 주세요'; }
  };
  modal('코드로 이어하기', box, [{ t: '취소' }, { t: '이어하기', primary: true, keep: true, fn: go }]);
  setTimeout(() => { const i = $('#codeIn'); if (i) { i.focus(); i.onkeydown = e => { if (e.key === 'Enter') go(); }; } }, 30);
}
function loadData(data) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
  macros[0] = macros[1] = null; exam = null; editing = null; for (const k in workers) delete workers[k];
  load(); hadSave = true; term.innerHTML = ''; intro(); show('forge'); renderEditor(); renderAll();
}
function deleteRecord() {
  modal('기록 삭제', (myCode ? '코드 <b>' + fmtCode(myCode) + '</b>와 ' : '') + '이 기록 <b>전부</b> 삭제' + (myCode ? '<br>다른 컴퓨터에서도 이 코드로 이어할 수 없게 돼요.' : '') + '<br>정말 지울까요?',
    [{ t: '취소' }, { t: '지우기', danger: true, fn: async () => {
      if (cloudOn && myCode) { try { await rpc('delete_save', { p_code: myCode }); } catch (e) { toast('서버에서 못 지웠어요 · 인터넷을 확인해 주세요', true); return; } }
      setCode(null); cloudLast = ''; wipe(); hadSave = false; toast('기록을 지웠어요'); renderLobby();
    } }]);
}
function renderCodeInfo() {
  const cr = $('#codeRow'); if (cr) cr.hidden = !cloudOn;   // 서버 설정(js/cloud.js)이 없으면 저장 코드 줄을 숨김
  const t = !cloudOn ? '' : !myCode ? '<span class="muted">아직 없음</span>' :
    '<b class="code-txt">' + fmtCode(myCode) + '</b> <button class="link-btn" data-copycode>복사</button> <span class="muted">' + (cloudErr ? '· 저장 실패' : cloudAt ? '· 온라인에 저장됨' : '') + '</span>';
  document.querySelectorAll('.code-info').forEach(el => setHTML(el, t));
}
document.addEventListener('click', e => { if (e.target.closest('[data-copycode]')) { try { navigator.clipboard.writeText(fmtCode(myCode)); toast('복사했어요'); } catch (er) {} } });
if (cloudOn) {
  setInterval(() => cloudSave(), 20000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cloudSave(true); });
  window.addEventListener('pagehide', () => cloudSave(true));
}

// 예전 졸업 탭 (LEGACY 꺼지면 숨김)
if (!LEGACY) ['grad', 'lib'].forEach(v => { const b = $('#activity [data-view=' + v + ']'); if (b) b.hidden = true; });

// ---------- 로비 ----------
let lobbyPref = true; try { lobbyPref = localStorage.getItem('lang-upgrade-lobby') !== '0'; } catch (e) {}
function renderLobby() {
  const fresh = !hadSave && S.best.lvl === 0 && S.money === 0;
  $('#lbPlayText').textContent = fresh ? '시작하기' : '이어하기';
  $('#lbNew').hidden = fresh;
  $('#lbCode').hidden = !cloudOn; $('#lbDel').hidden = fresh && !myCode;
  $('#lbCodeRow').hidden = !cloudOn || fresh;
  $('#lbShow').checked = lobbyPref;
  const L = LV[S.lvl];
  $('#lbRecent').innerHTML = fresh ? '<div class="lb-empty">기록 없음</div>' :
    '<div class="lb-row"><i class="codicon codicon-briefcase"></i><span>지금 회사</span><b>' + (S.desk ? '바탕화면' : S.hack ? '해커톤 · ' + HK().name : coName(S.meta.coN)) + '</b></div>' +
    (S.desk ? '' : '<div class="lb-row"><img src="assets/' + L.icon + '" alt=""><span>지금 강화 중</span><b>' + L.name + ' +' + S.lvl + '</b></div>') +
    (S.meta.seeds || S.meta.sales ? '<div class="lb-row">' + giSvg('sprout').replace('<svg', '<svg width="16" height="16" style="color:#8bc34a"') + '<span>시드</span><b>' + S.meta.seeds + '개 · 매각 ' + S.meta.sales + '번</b></div>' : '') +
    '<div class="lb-row"><i class="codicon codicon-credit-card"></i><span>총자산</span><b>' + won(total()) + '</b></div>' +
    '<div class="lb-row"><i class="codicon codicon-pass"></i><span>숙달한 언어</span><b>' + Object.keys(S.passed).length + '개</b></div>' +
    (cloudOn ? '<div class="lb-row"><i class="codicon codicon-key"></i><span>저장 코드</span><span class="code-info"></span></div>' : '');
  renderCodeInfo();
}
// 로비 오른쪽: 지금 강화 중인 언어 (강화창 축소판) + 강화 순서 칸
function renderField() {
  const fresh = !hadSave && S.best.lvl === 0 && S.money === 0;
  const L = LV[S.lvl], bl = S.best.lvl;
  const head = S.desk ? '바탕화면' : S.hack ? '해커톤 · ' + HK().name : coName(S.meta.coN);
  const body = S.desk
    ? '<img class="lc-ic" src="' + DIMG('file_folder_3d') + '" alt=""><div class="lc-lv">매각 ' + S.meta.sales + '번</div><div class="lc-nm">바탕화면</div><div class="lc-sub">새 회사 · 해커톤</div>'
    : '<div class="lc-lv">+' + S.lvl + '</div><img class="lc-ic" src="assets/' + L.icon + '" alt=""><div class="lc-nm">' + L.name + '</div>' +
      '<div class="lc-sub">' + (fresh ? '기록 없음' : '최고 기록 ' + LV[bl].name + ' +' + bl) + '</div>';
  $('#lbCard').innerHTML = '<div class="lc-tabs"><span class="on"><img src="assets/lang/console.svg" alt="">build.sh</span><span class="co">' + head + '</span></div>' +
    '<div class="lc-body">' + body + '</div>';
}
function openLobby() { if (!$('#dkWin').hidden) closeDeskWin(); renderLobby(); renderField(); $('#lobby').hidden = false; $('#tutRing').hidden = true; $('#tutBubble').hidden = true; }
let started = false;
function enterGame() {
  $('#lobby').hidden = true; play('click');
  if (!started) { started = true; if (LEGACY) checkLibUnlock(); }
  if (S.desk) { showDesk(); return; }
  $('#desk').hidden = true; $('#app').hidden = false; renderHackBar();
  tutShow();
}
$('#lbPlay').onclick = () => { if (cloudOn && !myCode) cloudCreate(enterGame); else enterGame(); };
$('#lbCode').onclick = askCode;
$('#lbDel').onclick = deleteRecord;
$('#lbNew').onclick = () => modal('새로 시작', '처음부터 새로 시작해요. 새 저장 코드가 생겨요.' + (myCode ? '<br><span class="muted">지금 코드(' + fmtCode(myCode) + ')의 기록은 온라인에 그대로 남아서, 나중에 그 코드로 다시 이어할 수 있어요.</span>' : '<br>이 컴퓨터의 기록은 지워져요.'), [{ t: '취소' }, { t: '새로 시작', danger: true, fn: () => { setCode(null); cloudLast = ''; wipe(); hadSave = false; cloudCreate(enterGame); } }]);
$('#lbTut').onclick = () => { S.tut = 0; save(); show('forge'); if (cloudOn && !myCode) cloudCreate(enterGame); else enterGame(); };
$('#lbSet').onclick = () => { show('settings'); $('#lobby').hidden = true; if (!started) { started = true; } };
function setPad(on) {
  padMode = on; try { localStorage.setItem('lang-upgrade-input', on ? 'pad' : 'pc'); } catch (e) {}
  document.body.classList.toggle('pad', on);
  document.querySelectorAll('[data-input]').forEach(b => b.classList.toggle('on', (b.dataset.input === 'pad') === on));
  if (!on) padKbHide();
  if (view === 'pc' && !$('#app').hidden) renderEditor();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-input]'); if (b && (b.dataset.input === 'pad') !== padMode) { setPad(b.dataset.input === 'pad'); play('click'); } });
setPad(padMode);
$('#lbShow').onchange = (e) => { lobbyPref = e.target.checked; try { localStorage.setItem('lang-upgrade-lobby', lobbyPref ? '1' : '0'); } catch (er) {} };
$('#btnLobby').onclick = () => { save(); openLobby(); };

renderAll();
if (lobbyPref) openLobby(); else { $('#lobby').hidden = true; enterGame(); }
setInterval(tick, 100);
// 기다리는 안내 단계가 다른 길로 이미 이뤄졌으면 (AI 수입으로 돈이 모였다든지) 알아서 다음으로
setInterval(() => {
  if (!$('#lobby').hidden || $('#tutBubble').hidden) return;
  if (tipQ) { if (stepDone(tipQ.steps[tipQ.i])) tipStep(); }
  else if (S.tut >= 0 && S.tut < TUT.length && stepDone(TUT[S.tut])) { tutShow(); save(); }
}, 400);
setInterval(save, 5000);
window.addEventListener('beforeunload', save);
if (/[?&]debug/.test(location.search)) window.__game = { get busy() { return busy + ':' + climbing; },  hxS, hxRender, enhance, HACK_BY, get view() { return view; }, get S() { return S; }, set S(v) { S = v; }, renderAll, show, tutShow, sellCo, startRun, hackEnd, achCheck, achHas, achGot, hlib, libEquip, libUp, autoTick, autoSeeds, buyGpu, dcFull, buyExtract, buyPerf, dcRate, vaultStore, buyDev, storeCurrent, research, deskOpen, askSellCo, vaultHas, get tipQ() { return tipQ; }, labCost, startLv, pOf, sellOf, TOP, costOf, fxEnd, renderDesk, get fx() { return fxEl; }, get exam() { return exam; }, get macro() { return macros[S.fw]; }, macros, doUnion, workers };
})();
