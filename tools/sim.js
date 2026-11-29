// 밸런스 시뮬레이터: node tools/sim.js
// 사람이 가장 높은 보관 언어로 타이핑해서 번 돈으로 강화. 단계별 '처음 도달' 시각과 체류 시간 출력
const B = require('../js/balance.js');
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

// ---------- 회사 시스템: 회사 1·2·3 (AI + 시험, 최고 언어 → 개발권 → 연구 → 한도 채우면 매각) ----------
// 시드는 한도 → 손 수입 → AI 속도 → 시드 비율 → 시작 언어 → 고용 할인 순으로 살 수 있는 만큼 삼
function runCompany(seed, U) {
  const rnd = mulberry(seed), V = (id) => { const u = B.SEED_UP.find(x => x.id === id); return u ? u.val(U[id] || 0) : 0; };
  const cap = V('cap'), hand = V('hand'), spd = V('aispd'), disc = V('hire') / 100, start = V('start');
  const TOPL = B.LAB.lvl, labCost = enhanceCost(TOPL) * B.LAB.costMult;   // 개발권·연구비는 하스켈 고정
  let t = 0, money = 0, lvl = start, tier = 0, tix = 0, core = 0; const stored = []; const passed = new Set();
  const avgLen = 30, human = (len) => len / 3.5 + 1.5;
  const income = (dt) => { for (const s of stored) if (s.ai != null) { const a = AIS[s.ai]; money += typeReward(s.lvl) * B.HAND_MULT * (passed.has(s.lvl) ? MASTER_MULT : 1) * (1 - a.miss) * a.cps * a.mult * spd / avgLen * dt; } };
  const work = () => { if (!stored.length) return false; const best = Math.max(...stored.map(s => s.lvl)); const dt = human(avgLen); t += dt; income(dt); money += typeReward(best) * B.HAND_MULT * hand * (passed.has(best) ? MASTER_MULT : 1); return true; };
  let target = start;
  while (t < 6 * 3600 && core < cap) {
    const slots = SLOTS_TIERS[tier].slots;
    if (tier + 1 < SLOTS_TIERS.length && money > SLOTS_TIERS[tier + 1].price * 3) { money -= SLOTS_TIERS[tier + 1].price; tier++; }
    const free = stored.filter(s => s.ai == null).sort((a, b) => b.lvl - a.lvl)[0];
    if (free) for (let i = AIS.length - 1; i >= 0; i--) if (AIS[i].price * (1 - disc) * 3 < money) { money -= AIS[i].price * (1 - disc); free.ai = i; break; }
    for (const L of new Set(stored.map(s => s.lvl))) if (!passed.has(L) && stored.filter(s => s.lvl === L).length >= 3) {
      let n = 0; for (let k = stored.length - 1; k >= 0 && n < 2; k--) if (stored[k].lvl === L && stored[k].ai == null) { stored.splice(k, 1); n++; } passed.add(L); t += 40; }
    // 개발권이 있으면 연구 (비용 = 하스켈 강화 비용 × costMult)
    if (tix > 0) {
      if (money < labCost) { if (!work()) break; continue; }
      money -= labCost; t += 1; income(1); const r = rnd() * 100;
      if (r < B.LAB.p) { core++; tix--; } else if (r < B.LAB.p + B.LAB.d) tix--;
      continue;
    }
    if (lvl >= target) {
      if (lvl === TOPL && stored.some(s => s.lvl === TOPL)) tix++;     // 최고 언어 보관본 → 개발권
      else if (stored.length < slots) stored.push({ lvl, ai: null });
      else { const low = stored.reduce((a, b) => b.lvl < a.lvl ? b : a); if (low.lvl < lvl) { money += sellPrice(low.lvl); low.lvl = lvl; } else money += sellPrice(lvl); }
      lvl = start; if (start) t += B.CLIMB_MS / 1000; const mx = Math.max(...stored.map(s => s.lvl)); target = Math.min(TOPL, Math.max(start, mx + (mx >= TOPL ? 0 : 1)));
      continue;
    }
    const c = enhanceCost(lvl), useB = LV[lvl].d > 0 && lvl >= 9 && money >= (c + backupCost(lvl)) * 2;
    const cost = c + (useB ? backupCost(lvl) : 0);
    if (money < cost) { if (!work()) target = lvl; continue; }
    money -= cost; t += 1; income(1);
    const r = rnd() * 100;
    if (r < LV[lvl].p) lvl++;
    else if (r < LV[lvl].p + LV[lvl].d && !useB) { lvl = start; if (start) t += B.CLIMB_MS / 1000; }
  }
  return { t, core };
}
{
  const order = ['cap', 'hand', 'aispd', 'ratio', 'hire'];
  const N = 15, res = [[], [], []]; let seedsLog = [];
  for (let s = 1; s <= N; s++) {
    const U = {}; let seeds = 0; const got = [];
    for (let co = 0; co < 3; co++) {
      const r = runCompany(s * 104729 + co, U); res[co].push(r.t);
      const ratio = B.SEED_UP.find(u => u.id === 'ratio').val(U.ratio || 0);
      const gain = Math.floor(r.core * r.core * ratio); seeds += gain; got.push(gain);
      for (let again = true; again;) { again = false; for (const id of order) { const u = B.SEED_UP.find(x => x.id === id), lv = U[id] || 0; const c = lv < u.max ? u.cost(lv) : null; if (c != null && seeds >= c) { seeds -= c; U[id] = lv + 1; again = true; break; } } }
    }
    if (s === 1) seedsLog = got;
  }
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  console.log('\n회사 시스템 (중앙값, 시드는 한도 → 손 수입 → AI 속도 → 비율 순으로 삼)');
  res.forEach((a, i) => console.log('  회사 ' + (i + 1) + ': ' + (med(a) / 60).toFixed(0) + '분'));
  console.log('  (1번 시뮬에서 받은 시드: ' + seedsLog.join(', ') + ')');
}
