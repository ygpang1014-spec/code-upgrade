// 밸런스 시뮬레이터: node tools/sim.js
// 사람이 가장 높은 보관 언어로 타이핑해서 번 돈으로 강화. 단계별 '처음 도달' 시각과 체류 시간 출력
const B = require('../js/balance.js');
// 수치 바꿔 보기: SIM_SET='{"LAB":{"p":40}}' node tools/sim.js
if (process.env.SIM_SET) { const o = JSON.parse(process.env.SIM_SET); for (const k in o) { if (typeof o[k] === 'object' && !Array.isArray(o[k])) Object.assign(B[k], o[k]); else B[k] = o[k]; } }
const TIX_PER = +(process.env.TIX_PER || 1);   // (가정) 하스켈 1개로 개발권 몇 장
const { LV, sellPrice, enhanceCost, backupCost, typeReward, SLOTS_TIERS, AIS, MASTER_MULT } = B;
const MAX = B.BASE_TOP;  // 최고 언어까지
function run(seed, useAI, master) {
  const rnd = mulberry(seed);
  let earned = 0; let t = 0, money = B.START_MONEY, lvl = 0, tier = 0; const stored = []; const first = { 0: 0 };
  const avgLen = 30, human = (len) => len / 3.5 + 1.5;
  const passed = new Set();
  const income = (dt) => { for (const s of stored) if (s.ai != null) { const a = AIS[s.ai]; money += typeReward(s.lvl) * B.HAND_MULT * (master && passed.has(s.lvl) ? MASTER_MULT : 1) * (1 - a.miss) * a.cps * a.mult / avgLen * dt; } };
  const work = () => { if (!stored.length) return false; const best = Math.max(...stored.map(s => s.lvl)); const dt = human(avgLen); t += dt; income(dt); money += typeReward(best) * B.HAND_MULT * (master && passed.has(best) ? MASTER_MULT : 1); return true; };
  let target = 0;
  while (t < 4 * 3600 && lvl < MAX) {
    const slots = SLOTS_TIERS[tier].slots;
    if (tier + 1 < SLOTS_TIERS.length && money > SLOTS_TIERS[tier + 1].price * 3) { money -= SLOTS_TIERS[tier + 1].price; tier++; }
    if (useAI) { const free = stored.filter(s => s.ai == null).sort((a, b) => b.lvl - a.lvl)[0];
      if (free) for (let i = AIS.length - 1; i >= 0; i--) if (AIS[i].price * 3 < money) { money -= AIS[i].price; free.ai = i; break; } }
    if (master) { // 같은 언어 3개 이상이면 시험(2개 소모), 합격 가정
      for (const L of new Set(stored.map(s => s.lvl))) if (!passed.has(L) && (L === 0 || passed.has(L - 1)) && stored.filter(s => s.lvl === L).length >= 3) {
        let n = 0; for (let k = stored.length - 1; k >= 0 && n < 2; k--) if (stored[k].lvl === L && stored[k].ai == null) { stored.splice(k, 1); n++; } passed.add(L); t += 40; }
    }
    if (lvl >= target) {
      if (stored.length < slots) stored.push({ lvl, ai: null });
      else { const low = stored.reduce((a, b) => b.lvl < a.lvl ? b : a); if (low.lvl < lvl) { money += sellPrice(low.lvl); low.lvl = lvl; } else money += sellPrice(lvl); }
      lvl = 0; const mx = Math.max(...stored.map(s => s.lvl)); target = Math.min(MAX, mx + 1);
      continue;
    }
    const c = enhanceCost(lvl), useB = LV[lvl].d > 0 && lvl >= 9 && money >= (c + backupCost(lvl)) * 2;
    const cost = c + (useB ? backupCost(lvl) : 0);
    if (money < cost) { if (!work()) target = lvl; continue; }
    money -= cost; t += 1; income(1);
    const r = rnd() * 100;
    if (r < LV[lvl].p) { lvl++; if (first[lvl] == null) first[lvl] = t; }
    else if (r < LV[lvl].p + LV[lvl].d && !useB) lvl = 0;
  }
  return first;
}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const [ai, master] of [[false, false], [true, false], [true, true]]) {
  const N = 20, avg = {};
  for (let s = 1; s <= N; s++) { const f = run(s * 7919, ai, master); for (let i = 1; i <= MAX; i++) (avg[i] ||= []).push(f[i] ?? Infinity); }
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  console.log(`\nAI=${ai} 시험=${master}  (중앙값, 분)`);
  let line = '', prev = 0;
  for (let i = 1; i <= MAX; i++) { const m = med(avg[i]); line += `${LV[i].name}:${isFinite(m) ? (m / 60).toFixed(0) : '-'}(+${isFinite(m) ? ((m - prev) / 60).toFixed(1) : '-'}) `; prev = m; }
  console.log(line);
}

// ---------- 회사 시스템: 회사 1~14 ----------
// 한 회사: 최고 언어(하스켈)까지 강화 → 하스켈 보관본으로 개발권 → 연구 → 핵심기술
// 핵심기술은 한도까지 모은 만큼(store)을 저장함에 넣고, 다시 한도까지 모아 매각. 받은 시드는 한도 → (나머지 중 싼 것) 순서로 삼
// 넣은 것: 강화창 +1(저장함 도구가 열리면 강화 2배 빠르게), 시드 상점, 진행 업적(사람 출근·HTML 숙달·컴퓨터 유지·연산력 채굴 배수·연구 30번 연산력), 데이터센터 기술 추출, 저장함 자동 시험
// 연산력: 연구 성과(연구 성공 시 핵심기술 +1→+2→+3, 개발권 등급에 더함)를 먼저, 남으면 기술 추출(이번 회사 최고 언어 등급)
// TIX_LV=18 node tools/sim.js → 개발권을 그 언어까지 올려서 만듦 (매각으로 열린 만큼만: 회사 2부터 +17, 3부터 +18 …)
// 안 넣은 것: 해커톤·라이브러리, GPU(대신 회사 2부터 GPU 3개 업적 = 시작 언어 +2로 가정), 풀가동
const STORE = process.argv[2] || 'cap';   // 회사마다 저장함에 넣는 개수: cap = 한도만큼, half = 한도의 절반
function runCompany(rnd, P) {
  const U = P.U, V = (id) => B.SEED_UP.find(x => x.id === id).val(U[id] || 0), A = (id) => P.ach.has(id);
  const cap = V('cap'), hand = V('hand'), spd = V('aispd'), disc = V('hire') / 100;
  const start = A('gpu3') ? 2 : 0, TOPL = Math.min(+(process.env.TIX_LV || B.LAB.lvl), B.LAB.lvl + Math.min(4, P.n - 1)), labCost = enhanceCost(B.LAB.lvl) * B.LAB.costMult, G = (l) => B.LAB.grade[l] || 1;
  const storeGoal = P.n === 1 ? 1 : STORE === 'half' ? Math.floor(cap / 2) : cap;
  const dcMul = A('dc3') ? 8 : A('dc2') ? 4 : A('dc1') ? 2 : 1, dcOn = A('sale1');
  let best = 0, t = 0, money = 0, lvl = start, tier = A('go') ? P.tier : 0, tix = [], core = 0, stored = 0, power = A('lab30') ? 500 : 0, ext = 0, ok = 0, perf = 0;
  const box = [], passed = new Set(A('cert') ? [0, 1, 2, 3, 4, 5] : []);
  const avgLen = 30, human = (len) => len / 3.5 + 1.5, VT = (id) => P.vault >= B.VAULT_TOOLS.find(x => x.id === id).n, examT = VT('autoexam') ? 0 : 40, step = VT('forge2') ? 0.5 : 1;   // 강화창 +1 = 강화 두 배 빠름
  const pass = (dt) => { t += dt; if (dcOn) { power += dcMul * dt; P.mined += dcMul * dt; }
    for (const s of box) if (s.ai != null) { const a = AIS[s.ai]; money += typeReward(s.lvl) * B.HAND_MULT * (passed.has(s.lvl) ? MASTER_MULT : 1) * (1 - a.miss) * a.cps * B.AI_SPEED * a.mult * spd / avgLen * dt; } };
  const work = () => { if (!box.length) return false; const best = Math.max(...box.map(s => s.lvl)); pass(human(avgLen)); money += typeReward(best) * B.HAND_MULT * hand * (passed.has(best) ? MASTER_MULT : 1); return true; };
  let freeHuman = A('tut') ? 1 : 0, target = start;
  while (t < 6 * 3600) {
    // 매각 / 저장
    if (core >= cap) { if (stored < storeGoal) { core--; stored++; continue; } break; }
    const slots = SLOTS_TIERS[tier].slots;
    if (tier + 1 < SLOTS_TIERS.length && money > SLOTS_TIERS[tier + 1].price * 3) { money -= SLOTS_TIERS[tier + 1].price; tier++; }
    const free = box.filter(s => s.ai == null).sort((a, b) => b.lvl - a.lvl)[0];
    if (free && freeHuman) { free.ai = 1; freeHuman = 0; }
    else if (free) for (let i = AIS.length - 1; i >= 0; i--) if (AIS[i].price * (1 - disc) * 3 < money) { money -= AIS[i].price * (1 - disc); free.ai = i; break; }
    for (const L of new Set(box.map(s => s.lvl))) if (!passed.has(L) && box.filter(s => s.lvl === L).length >= 3) {
      let n = 0; for (let k = box.length - 1; k >= 0 && n < 2; k--) if (box[k].lvl === L && box[k].ai == null) { box.splice(k, 1); n++; } passed.add(L); pass(examT); }
    // 기술 추출
    if (dcOn && perf < B.DC.perf.length && power >= B.DC.perf[perf]) { power -= B.DC.perf[perf]; perf++; }
    if (dcOn && (perf >= B.DC.perf.length || B.DC.extract.base * Math.pow(B.DC.extract.mult, ext) * 4 < B.DC.perf[perf]) && power >= B.DC.extract.base * Math.pow(B.DC.extract.mult, ext)) { power -= B.DC.extract.base * Math.pow(B.DC.extract.mult, ext); ext++; tix.push(G(Math.max(B.LAB.lvl, best))); }
    // 연구비가 있으면 연구, 없으면 하던 강화·작업 계속 (하스켈까지 왔으면 돈만 모음)
    if (tix.length && money < labCost && box.some(s => s.lvl === TOPL)) { work(); continue; }
    if (tix.length && money >= labCost) {
      money -= labCost; pass(1); const r = rnd() * 100;
      if (r < B.LAB.p) { core = Math.min(cap, core + tix.pop() + perf); ok++; } else if (r < B.LAB.p + B.LAB.d) tix.pop();
      continue;
    }
    if (lvl >= target) {
      if (lvl === TOPL && box.some(s => s.lvl === TOPL)) for (let k = 0; k < TIX_PER; k++) tix.push(G(TOPL));
      else if (box.length < slots) box.push({ lvl, ai: null });
      else { const low = box.reduce((a, b) => b.lvl < a.lvl ? b : a); if (low.lvl < lvl) { money += sellPrice(low.lvl); low.lvl = lvl; } else money += sellPrice(lvl); }
      lvl = start; if (start) pass(B.CLIMB_MS / 1000); const mx = Math.max(...box.map(s => s.lvl)); target = Math.min(TOPL, Math.max(start, mx + (mx >= TOPL ? 0 : 1)));
      continue;
    }
    const c = enhanceCost(lvl), useB = LV[lvl].d > 0 && lvl >= 9 && money >= (c + backupCost(lvl)) * 2;
    const cost = c + (useB ? backupCost(lvl) : 0);
    if (money < cost) { if (!work()) target = lvl; continue; }
    money -= cost; pass(step);
    const r = rnd() * 100;
    if (r < LV[lvl].p) { lvl++; best = Math.max(best, lvl); }
    else if (r < LV[lvl].p + LV[lvl].d && !useB) { lvl = start; if (start) pass(B.CLIMB_MS / 1000); }
  }
  P.tier = tier; P.researchOk += ok;
  return { t, core, stored };
}
{
  const NCO = 14, N = 9, rows = Array.from({ length: NCO }, () => ({ t: [], seed: [], vault: [], cap: [] }));
  const TOOLS = B.VAULT_TOOLS.map(x => [x.n, x.name]), reach = {};
  for (let s = 1; s <= N; s++) {
    const rnd = mulberry(s * 104729);
    const P = { U: {}, seeds: 0, vault: 0, ach: new Set(), mined: 0, tier: 0, researchOk: 0, n: 0 };
    for (let co = 0; co < NCO; co++) {
      P.n = co + 1;
      const capNow = B.SEED_UP[0].val(P.U.cap || 0);
      const r = runCompany(rnd, P);
      const gain = Math.floor(r.core * r.core * B.SEED_UP.find(u => u.id === 'ratio').val(P.U.ratio || 0));
      P.seeds += gain; P.vault += r.stored;
      Object.assign(rows[co], { t: rows[co].t.concat(r.t), seed: rows[co].seed.concat(gain), vault: rows[co].vault.concat(P.vault), cap: rows[co].cap.concat(capNow) });
      for (const [n] of TOOLS) if (P.vault >= n && !(reach[n] && reach[n][s])) (reach[n] = reach[n] || {})[s] = co + 1;
      // 업적 (회사가 끝난 뒤 다음 회사부터)
      const add = (id, c) => { if (c) P.ach.add(id); };
      add('tut', 1); add('cert', 1); add('go', 1); add('sale1', 1); add('gpu3', co >= 1);
      add('dc1', P.mined >= 1e4); add('dc2', P.mined >= 1e5); add('dc3', P.mined >= 1e6); add('lab30', P.researchOk >= 30);
      // 시드: 한도 먼저, 그다음 나머지 중 싼 것
      for (;;) {
        const cost = (id) => { const u = B.SEED_UP.find(x => x.id === id), lv = P.U[id] || 0; return lv < u.max ? u.cost(lv) : Infinity; };
        const pick = cost('cap') <= P.seeds ? 'cap' : ['hand', 'aispd', 'ratio', 'hire'].sort((a, b) => cost(a) - cost(b))[0];
        if (cost(pick) > P.seeds) break; P.seeds -= cost(pick); P.U[pick] = (P.U[pick] || 0) + 1;
      }
    }
  }
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  console.log('\n회사 1~' + NCO + ' (중앙값 ' + N + '번, 저장 방식: ' + STORE + ')');
  console.log('  회사 | 걸린 시간 | 누적     | 한도 | 받은 시드 | 저장함 누적');
  let cum = 0;
  rows.forEach((r, i) => { const m = med(r.t); cum += m;
    console.log('  ' + String(i + 1).padStart(4) + ' | ' + ((m / 60).toFixed(0) + '분').padStart(9) + ' | ' + (Math.floor(cum / 3600) + '시간 ' + String(Math.round(cum / 60) % 60).padStart(2) + '분').padStart(8) + ' | ' + String(med(r.cap)).padStart(4) + ' | ' + String(med(r.seed)).padStart(9) + ' | ' + String(med(r.vault)).padStart(6)); });
  console.log('\n  저장함 도구가 열리는 회사 (중앙값)');
  console.log('  ' + TOOLS.map(([n, name]) => { const v = Object.values(reach[n] || {}); return name + '(' + n + '): ' + (v.length >= N / 2 ? '회사 ' + med(v) : '14회사 안에 못 감'); }).join('\n  '));
}
