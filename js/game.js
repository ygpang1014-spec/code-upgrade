(() => {
'use strict';
const B = BAL;
const { LV, sellPrice, enhanceCost, backupCost, typeReward, jumpCost, SLOTS_TIERS, AIS } = B;
const MAX = LV.length - 1;
const SAVE_KEY = 'lang-upgrade-save-v2';
const OFFLINE_CAP = 2 * 3600;   // 꺼져 있던 시간은 최대 2시간까지
const OFFLINE_RATE = 0.5;       // 꺼져 있을 땐 AI가 절반만 벌어 옴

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
           lvl2: 0, fw: 0, tokens: 0, earned: 0, runBest: 0, meta: { credits: 0, grads: 0, up: {}, tech: {}, tips: {}, libs: {}, libEq: [], techSpent: 0 } };
}
function save() { S.t = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
let hadSave = false;
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); hadSave = !!raw;
    if (raw) {
      const d = JSON.parse(raw); S = Object.assign(newState(), d);
      // 예전 세이브: 이번 판 기록이 없으면 최고 기록으로
      if (d.runBest == null) S.runBest = d.sawKo ? MAX : (d.best ? d.best.lvl : 0);
      if (d.earned == null) S.earned = (d.best && d.best.total) || 0;
    }
  } catch (e) {}
  S.meta = Object.assign({ credits: 0, grads: 0, up: {}, tech: {}, tips: {}, libs: {}, libEq: [] }, S.meta);
  if (!S.meta.v2) {
    S.meta.v2 = 1; let back = 0;
    const OLD = { wallet: [2, 4, 6, 8], start: [1, 2, 3, 4, 5] };
    for (const k in OLD) { const n = S.meta.up[k] || 0; for (let i = 0; i < n; i++) back += OLD[k][i]; delete S.meta.up[k]; }
    if (back) { S.meta.credits += back; S.meta.refund = back; }
  }
  if (S.meta.bank == null) S.meta.bank = 0;
  if (S.meta.techSpent == null) S.meta.techSpent = B.TECH.filter(t => S.meta.tech[t.id]).reduce((a, t) => a + t.cost, 0);
  if (S.tier >= SLOTS_TIERS.length) S.tier = SLOTS_TIERS.length - 1;
  S.items = Object.assign({ glasses: 0, camera: 0, skip: {} }, S.items);
  if (!Array.isArray(S.cop)) S.cop = [false, false];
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
['success', 'fail', 'boom', 'boom2', 'click', 'key', 'buy', 'glitch', 'build', 'coin', 'drop', 'store'].forEach(n => {
  const a = new Audio(`assets/sfx/${n}.ogg`); a.preload = 'auto'; SFX[n] = a;
});
const VOL = { key: .25, glitch: .25, build: .35, coin: .45, boom2: .7 };
function play(n, rate = 1) {
  if (!S.sound || (n === 'key' && !S.keySound)) return;
  try { const a = SFX[n].cloneNode(); a.volume = VOL[n] ?? .6; a.playbackRate = rate; a.play().catch(() => {}); } catch (e) {}
}

// ---------- 계산 ----------
const isPassed = (lvl) => !!S.passed[LV[lvl].id];
const countSame = (lvl) => S.slots.filter(s => s.lvl === lvl).length;
const up = (id) => S.meta.up[id] || 0;
const hasTech = (id) => !!S.meta.tech[id];
// 라이브러리: 장착한 것만 효과 (레벨 × v)
const LIB_BY = Object.fromEntries(B.LIBS.map(l => [l.id, l]));
const libLv = (id) => S.meta.grads >= B.LIB_UNLOCK.grads && (S.meta.libEq || []).includes(id) ? (S.meta.libs[id] || 0) : 0;
const lib = (id) => libLv(id) * (LIB_BY[id] ? LIB_BY[id].v : 0);
const costOf = (i) => Math.round(enhanceCost(i) * (1 - lib('lodash')));
const sellOf = (i) => Math.round(sellPrice(i) * (1 + lib('pandas')));
const backupOf = (i) => Math.round(backupCost(i) * (1 - lib('docker')));
// 지금 갈 수 있는 마지막 단계: 처음 +16, 졸업 1·3·8·15번째에 하나씩
const TOP = () => Math.min(MAX, B.GRAD_LVL + B.LANG_UNLOCK.filter(n => S.meta.grads >= n).length);
const unlockAt = (i) => B.LANG_UNLOCK[i - B.GRAD_LVL - 1];
const forgeCount = () => hasTech('forge2') ? 2 : 1;
// 학점 능력치가 반영된 확률
const pOf = (i) => LV[i].p ? Math.min(100, LV[i].p + up('luck') + (S.pity || 0)) : 0;
const dOf = (i) => Math.round(LV[i].d * (1 - 0.1 * up('safe')) * (1 - lib('jquery')) * 10) / 10;
const pct = (x) => Math.round(x * 10) / 10 + '%';
const slotsMax = () => SLOTS_TIERS[S.tier].slots + up('slots');
const total = () => S.money + sellOf(S.lvl) + (hasTech('forge2') ? sellOf(S.lvl2) : 0) + S.slots.reduce((a, s) => a + sellOf(s.lvl), 0);
// 번 돈 (졸업 학점 계산용)
const walletCap = () => S.meta.noCap ? Infinity : B.moneyCap(S.meta.grads);
const bankCap = () => B.BANK_CAPS[up('bank')] || 0;
const freeSkip = () => { let n = 0; while (hasTech('fskip' + (n + 1))) n++; return n; };
let lastFullWarn = 0;
// 지갑에 돈 넣기. 넘치면 버려짐. 실제로 들어간 돈을 돌려줌
function addMoney(r) {
  const before = S.money; S.money = Math.max(S.money, Math.min(walletCap(), S.money + r));
  const got = S.money - before;
  if (got < r && Date.now() - lastFullWarn > 20000) { lastFullWarn = Date.now(); toast('지갑이 꽉 찼어요 · 졸업 › 학점 상점에서 지갑 키우기', true); }
  return got;
}
function earn(r) { S.earned += addMoney(r); }
// 이번 판 / 전체 최고 단계 갱신. 처음 발견이면 true
function reach(lvl) { if (lvl > S.runBest) S.runBest = lvl; if (lvl > S.best.lvl) { S.best.lvl = lvl; return true; } return false; }
const aiOwned = (id) => S.ais[id] || 0;
const aiUsed = (id) => S.slots.filter(s => s.ai === id).length;
const snipLen = (sn) => Array.isArray(sn) ? sn.length * 14 : sn.length;
const pool = (lvl) => SNIPPETS[LV[lvl].id];
function pickSnip(lvl, avoid) {
  const p = pool(lvl); let s;
  for (let i = 0; i < 5; i++) { s = p[Math.floor(Math.random() * p.length)]; if (s !== avoid) break; }
  return s;
}
// 직접 작업 수익 (숙달하면 배수)
const isBlockLang = (lvl) => LV[lvl].id === 'entry' || LV[lvl].id === 'scratch';
const workReward = (lvl) => typeReward(lvl) * (isPassed(lvl) ? B.MASTER_MULT : 1) * (isBlockLang(lvl) ? 1 + lib('babel') : 1);
// 내가 직접 칠 때 (학점 능력치 포함)
const handReward = (lvl) => workReward(lvl) * B.HAND_MULT * (1 + 0.25 * up('work')) * (1 + lib('numpy'));
const avgLen = (lvl) => { const p = pool(lvl); return p.reduce((x, s) => x + snipLen(s), 0) / p.length; };
// 슬롯에 붙은 AI의 지금 성능
function aiPerf(slot) {
  const a = aiById[slot.ai]; if (!a) return null;
  let cps = a.cps, miss = a.miss, mult = 1, tok = 0;
  if (a.id === 'programmer' && isPassed(slot.lvl)) { cps = a.masterCps; miss = a.masterMiss; mult = a.masterMult; }
  if (a.id === 'claude_x') { const m = CM[slot.model] || CM.sonnet; cps = m.cps; miss = m.miss; mult = m.mult; tok = m.tok; }
  const hot = a.id === 'simsimi_hot' ? 0 : S.slots.filter(x => x.ai === 'simsimi_hot').length;
  cps *= (1 + 0.1 * up('aispd')) * (1 + aiById.simsimi_hot.boost * hot) * (1 + lib('react'));
  miss *= 1 - lib('tensorflow');
  return { a, cps, miss, mult, tok };
}
function aiRate(slot, offline) {
  const f = aiPerf(slot); if (!f || !f.cps || slot.sleep) return 0;
  if (offline && (f.a.id === 'claude_x' || f.a.id === 'programmer')) return 0;
  return workReward(slot.lvl) * f.mult * (1 - f.miss) * f.cps / avgLen(slot.lvl);
}
const totalRate = (offline) => S.slots.reduce((a, s) => a + aiRate(s, offline), 0);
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
document.querySelectorAll('#activity button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
function show(v) {
  // 다른 화면으로 가면 떠 있던 안내는 그 화면에 다시 갈 때 보여 줌
  if (tipQ) { const st = tipQ.steps[tipQ.i]; if (st && st.view && st.view !== v) { const rest = tipQ.steps.slice(tipQ.i); tipQ = null; tipStep(); tipLater(rest); } }
  view = v;
  document.querySelectorAll('#activity button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('on', el.id === 'view-' + v));
  play('click');
  renderAll();
  if (v === 'pc') renderEditor();
  if (v === 'exam') renderExam();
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
  $('#fNext').textContent = !atTop ? '다음 단계: ' + (S.lvl + 1 <= S.best.lvl ? LV[S.lvl + 1].name : '???') : S.lvl < MAX ? '다음 언어는 졸업 ' + unlockAt(S.lvl + 1) + '번째에 열려요' : '최종 단계입니다';
  const P = pOf(S.lvl), D = dOf(S.lvl), f = Math.max(0, 100 - P - D);
  $('#oS').textContent = !atTop ? pct(P) : '-';
  $('#oF').textContent = !atTop ? pct(f) : '-';
  $('#oD').textContent = !atTop ? pct(D) : '-';
  $('#pCost').textContent = !atTop ? won(costOf(S.lvl)) : '-';
  $('#pSell').textContent = S.lvl === 0 ? '판매 불가' : won(sellOf(S.lvl));
  $('#pType').textContent = won(handReward(S.lvl));
  $('#pBackup').textContent = won(backupOf(S.lvl));
  const canBackup = L.d > 0 && !atTop;
  $('#backupRow').classList.toggle('disabled', !canBackup);
  $('#backupChk').disabled = !canBackup;
  const cost = costOf(S.lvl) + (canBackup && $('#backupChk').checked ? backupOf(S.lvl) : 0);
  $('#btnEnhance').disabled = busy || atTop || S.money < cost;
  const full = S.slots.length >= slotsMax();
  $('#btnStore').disabled = busy || full;
  setHTML($('#btnStore'), full ? '<i class="codicon codicon-save"></i> 보관함 꽉 참' : '<i class="codicon codicon-save"></i> 보관');
  $('#btnSell').disabled = busy || S.lvl === 0;
  $('#btnSell').title = S.lvl === 0 ? '01 실행파일은 팔 수 없어요' : '';
  // 스킵권 (아이템 상점에서 산 것)
  const fs = Math.min(freeSkip(), TOP());
  const opts = [...new Set(Object.keys(S.items.skip).map(Number).filter(i => S.items.skip[i] > 0).concat(Array.from({ length: fs }, (_, k) => k + 1)))].filter(i => i > S.lvl).sort((a, b) => a - b);
  $('#skipRow').hidden = !opts.length || busy;
  if (opts.length) {
    const sel = $('#skipSel'); const key = opts.map(i => i + ':' + (S.items.skip[i] || 0)).join(',') + '|' + S.lvl + '|' + fs;
    if (sel.dataset.k !== key) {
      const cur = +sel.value;
      sel.innerHTML = opts.map(i => '<option value="' + i + '">' + (i <= S.best.lvl ? LV[i].name : '???') + ' (+' + i + ') · ' + (i <= fs ? '무료' : S.items.skip[i] + '장') + '</option>').join('');
      sel.value = opts.includes(cur) ? cur : opts[opts.length - 1];
      sel.dataset.k = key;
    }
  }
  renderCop();
  // 자동 강화 매크로
  $('#macroRow').hidden = !hasTech('macro') || atTop;
  if (hasTech('macro') && !atTop) {
    const sel = $('#macroSel'); const key = S.lvl + '|' + S.best.lvl;
    if (sel.dataset.k !== key) {
      const cur = +sel.value; let h = '';
      for (let i = S.lvl + 1; i <= TOP(); i++) h += `<option value="${i}">${i <= S.best.lvl ? LV[i].name : '???'} (+${i})</option>`;
      sel.innerHTML = h; sel.value = cur > S.lvl ? cur : S.lvl + 1; sel.dataset.k = key;
    }
    sel.disabled = !!macro;
    setHTML($('#btnMacro'), macro ? '<i class="codicon codicon-debug-stop"></i> 멈춤' : '<i class="codicon codicon-debug-rerun"></i> 시작');
    $('#btnMacro').classList.toggle('danger', !!macro);
  }
  renderForgeTabs();
}
function renderForgeTabs() {
  const el = $('#forgeTabs'); const two = hasTech('forge2');
  const key = two + '|' + S.fw + '|' + S.lvl + '|' + S.lvl2;
  if (el.dataset.k === key) return; el.dataset.k = key;
  if (!two) { el.innerHTML = '<div class="tab on"><img src="assets/lang/console.svg" alt="">build.sh</div>'; return; }
  const lv = S.fw === 0 ? [S.lvl, S.lvl2] : [S.lvl2, S.lvl];
  el.innerHTML = [0, 1].map(i => `<div class="tab${S.fw === i ? ' on' : ' off'}" data-fw="${i}"><img src="assets/${LV[lv[i]].icon}" alt="">build${i ? 2 : ''}.sh <span class="muted">+${lv[i]}</span></div>`).join('');
  el.querySelectorAll('[data-fw]').forEach(t => t.onclick = () => switchForge(+t.dataset.fw));
}
function switchForge(i) {
  if (busy || i === S.fw) return;
  macroStop();
  [S.lvl, S.lvl2] = [S.lvl2, S.lvl]; S.fw = i;
  play('click'); save(); renderAll();
}
// --- 코파일럿(에이전트): 강화창에 장착 ---
const copRate = (lvl) => { const c = aiById.copilot_x; return workReward(lvl) * (1 - c.miss * (1 - lib('tensorflow'))) * c.cps * (1 + 0.1 * up('aispd')) * (1 + lib('react')) / avgLen(lvl); };
function renderCop() {
  const row = $('#copRow'); row.hidden = !hasTech('evo_copilot');
  if (row.hidden) return;
  const owned = aiOwned('copilot_x'), eq = S.cop.slice(0, forgeCount()).filter(Boolean).length, on = !!S.cop[S.fw];
  const ic = '<img src="assets/ai/githubcopilot.svg" alt="">';
  setHTML($('#copBody'), on ? ic + '<span class="nm">작업 중</span><span class="muted">' + won(copRate(S.lvl)) + '/초</span><button class="btn small" data-cop="off">빼기</button><div class="ai-line" id="copLine"></div>'
    : owned > eq ? ic + '<span class="muted">코파일럿(에이전트) 대기 ' + (owned - eq) + '명</span><button class="btn small primary" data-cop="on">장착</button>'
    : ic + '<span class="muted">코파일럿(에이전트)를 고용하면 여기에 장착해요</span>');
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
    w.pos += c.cps * (1 + 0.1 * up('aispd')) * (1 + lib('react')) * dt;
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
let macro = null; // { target, next }
function macroStart() {
  if (macro) { macroStop('직접 멈췄어요'); return; }
  const target = +$('#macroSel').value; if (!(target > S.lvl)) return;
  macro = { target, next: 0 }; play('click');
  log(`자동 강화 시작 → 목표 ${target <= S.best.lvl ? LV[target].name : '???'}(+${target})`, 'p');
  renderForge();
}
function macroStop(msg) {
  if (!macro) return;
  macro = null;
  if (msg) { log('자동 강화 끝: ' + msg, 'dim'); toast('자동 강화: ' + msg); }
  renderForge();
}
function macroTick(now) {
  if (!macro || busy || now < macro.next || exam) return;
  if (S.lvl >= macro.target) { macroStop(`목표 ${LV[macro.target].name}(+${macro.target}) 도착`); return; }
  const useB = $('#backupChk').checked && LV[S.lvl].d > 0;
  if (S.money < costOf(S.lvl) + (useB ? backupOf(S.lvl) : 0)) { macroStop('돈이 부족해서 멈췄어요'); return; }
  macro.next = now + 250;
  enhance();
}

function enhance() {
  if (busy || S.lvl >= TOP()) return;
  const useB = $('#backupChk').checked && LV[S.lvl].d > 0;
  const cost = costOf(S.lvl) + (useB ? backupOf(S.lvl) : 0);
  if (S.money < cost) { toast('돈이 부족해요. 내 컴퓨터에서 코드를 쳐서 벌어 오세요.', true); return; }
  S.money -= cost; S.stats.tries++;
  busy = true; renderForge(); renderStatus();
  const L = LV[S.lvl];
  log(`$ build --from ${L.id} --to ${S.lvl + 1 <= S.best.lvl ? LV[S.lvl + 1].id : '???'}` + (useB ? ' --backup' : ''), 'p');
  play('build');
  setTimeout(() => {
    busy = false;
    const r = Math.random() * 100, P = pOf(S.lvl), D = dOf(S.lvl);
    const card = $('#forgeCard'), icon = $('#fIcon');
    if (r < P) {
      S.lvl++; S.pity = 0;
      const isNew = reach(S.lvl);
      log(`Build succeeded. ${L.name} → ${LV[S.lvl].name} (+${S.lvl})`, 'ok');
      play('success'); retrigger(icon, 'pop'); retrigger(card, 'ok-flash');
      if (P <= B.LUCKY_P) { luckyEffect(P); if (lib('leftpad')) { const bonus = costOf(S.lvl - 1) * lib('leftpad'); earn(bonus); log('left-pad 보너스 +' + won(bonus), 'ok'); } }
      if (isNew) { log(`새 언어 발견: ${LV[S.lvl].name}  (시험 탭 도감에 추가됨)`, 'warn'); }
      if (S.lvl === MAX && !S.sawKo) { S.sawKo = true; macroStop(); setTimeout(koEnding, 900); }
      else if (S.lvl === TOP() && !S.sawTop) { S.sawTop = true; macroStop(); setTimeout(topReached, 900); }
    } else if (r < P + D) {
      S.stats.booms++; S.pity = 0;
      log(BOOM_MSGS[L.id], 'bad');
      if (useB) {
        log(`git reset --hard HEAD  →  백업 덕분에 ${L.name} 무사함`, 'warn');
        play('fail'); retrigger(card, 'shake');
      } else {
        log(`${L.name}(+${S.lvl})이(가) 날아갔습니다. 01 실행파일부터 다시 시작합니다.`, 'bad');
        play('boom'); play('boom2');
        retrigger(card, 'shake'); retrigger(card, 'boom-flash');
        icon.classList.add('dead');
        const sb = document.querySelector('.statusbar'); sb.classList.add('boom');
        busy = true;
        setTimeout(() => { busy = false; icon.classList.remove('dead'); sb.classList.remove('boom'); S.lvl = 0; save(); renderAll(); }, 700);
        save(); renderStatus(); tutEvent('enhance'); return;
      }
    } else {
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

function storeCurrent() {
  if (busy) return;
  if (S.slots.length >= slotsMax()) { toast('보관함이 꽉 찼어요. 컴퓨터를 바꾸거나 보관한 언어를 정리하세요.', true); return; }
  const L = LV[S.lvl];
  S.slots.push({ id: S.nextId++, lvl: S.lvl, ai: null });
  log(`cp ${L.id} ~/내컴퓨터/  →  ${L.name}(+${S.lvl}) 보관 완료`, 'ok');
  if (countSame(S.lvl) === B.EXAM_FEE && !isPassed(S.lvl)) log(`${L.name}이(가) ${B.EXAM_FEE}개 모였어요. 시험 탭에서 시험을 볼 수 있어요.`, 'dim');
  play('store'); S.lvl = 0; save(); renderAll();
  tutEvent('store');
}
function sellCurrent() {
  if (busy || S.lvl === 0) return;
  const p = sellOf(S.lvl);
  addMoney(p); log(`${LV[S.lvl].name}(+${S.lvl}) 판매  +${won(p)}`, 'ok');
  play('coin'); S.lvl = 0; save(); renderAll();
}
function useSkip() {
  if (busy) return;
  const to = +$('#skipSel').value;
  const free = to <= Math.min(freeSkip(), TOP());
  if ((!free && !(S.items.skip[to] > 0)) || to <= S.lvl) return;
  if (!free) S.items.skip[to]--;
  log('git checkout ' + LV[to].id + '  →  스킵권으로 ' + LV[to].name + '(+' + to + ')부터 시작', 'p');
  S.lvl = to; reach(to); play('buy'); retrigger($('#fIcon'), 'pop'); save(); renderAll();
}
function topReached() {
  modal('졸업할 수 있어요', '<b>' + LV[S.lvl].name + '(+' + S.lvl + ')</b>에 도착했어요.<br>졸업하면 <b>학점</b>을 받고, 졸업을 거듭하면 다음 언어가 열려요.',
    [{ t: '나중에' }, { t: '졸업하러 가기', primary: true, fn: () => { gradPage = 'reborn'; show('grad'); } }]);
}
function koEnding() {
  modal('축하합니다', `<p style="margin:0 0 8px">마지막 언어 <b>한국어</b>에 도착했어요.</p><p class="muted" style="margin:0 0 8px">이제 코드를 말로 짭니다.<br>"로그인 페이지 만들어 줘"</p><p style="margin:0">이제 <b>졸업</b>할 수 있어요. 졸업하면 학점을 받아요.</p>`,
    [{ t: '나중에' }, { t: '졸업하러 가기', primary: true, fn: () => show('grad') }]);
}

$('#btnEnhance').onclick = enhance;
$('#btnStore').onclick = storeCurrent;
$('#btnSell').onclick = sellCurrent;
$('#btnSkip').onclick = useSkip;
$('#copRow').addEventListener('click', e => { const b = e.target.closest('[data-cop]'); if (b) copToggle(b.dataset.cop === 'on'); });
$('#btnMacro').onclick = macroStart;
$('#backupChk').onchange = (e) => { play('click'); e.target.blur(); renderForge(); };
document.addEventListener('keydown', e => {
  if (view === 'forge' && e.code === 'Space' && !e.repeat && $('#modal').hidden && $('#lobby').hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); enhance(); }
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
  const paint = (v) => {
    let html = '';
    for (let i = 0; i < snip.length; i++) {
      const c = snip[i]; const shown = c === '\n' ? '↵\n' : esc(c);
      if (i < v.length) html += `<span class="${v[i] === c ? 't-ok' : 't-bad'}">${shown}</span>`;
      else if (i === v.length) html += `<span class="t-cur t-rest">${shown}</span>`;
      else html += `<span class="t-rest">${shown}</span>`;
    }
    pre.innerHTML = html;
  };
  let done = false;
  const check = () => {
    if (done) return;
    const v = ta.value.replace(/\r/g, ''); paint(v);
    if (v === snip) { done = true; ta.blur(); onDone(ta); }
  };
  paint('');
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
  setTimeout(() => ta.focus(), 0);
  return { step() { if (done) return; const v = ta.value.replace(/\r/g, ''); let k = 0; while (k < v.length && v[k] === snip[k]) k++; ta.value = snip.slice(0, k + 1); play('key'); check(); } };
}
function blockBox(container, blocks, isEntry, onDone) {
  const grid = document.createElement('div'); grid.className = 'blocks';
  const pal = document.createElement('div'); pal.className = 'blk-area palette'; pal.innerHTML = '<h4>블록 꾸러미</h4>';
  const scr = document.createElement('div'); scr.className = 'blk-area script'; scr.innerHTML = '<h4>' + (isEntry ? '블록 조립소' : '스크립트') + '</h4>';
  const hint = document.createElement('div'); hint.className = 'ed-hint'; hint.textContent = '블록을 위에서부터 순서대로 오른쪽으로 끌어 놓으세요';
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
    placed++; play('drop');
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
      <div class="slot-top"><img src="assets/${L.icon}" alt=""><div style="min-width:0"><div class="nm">${L.name}</div><div class="lv">+${s.lvl}</div></div></div>
      <div class="meta"><span class="master">${isPassed(s.lvl) ? '<i class="codicon codicon-workspace-trusted"></i> 숙달된 언어' : ''}</span><span>1개당 ${won(handReward(s.lvl))}</span></div>
      ${ai ? `<div class="ai-chip"><img src="assets/${ai.icon}" alt=""> ${ai.name} ${chipText(s, ai)}</div>${ai.id === 'claude_x' ? modelSelect(s) : ''}<div class="ai-line" data-line="${s.id}"></div>` : ''}
      <div class="acts">
        <button class="btn small" data-act="work"><i class="codicon codicon-edit"></i> 작업하기</button>
        ${ai ? '<button class="btn small" data-act="unai">AI 빼기</button>' : '<button class="btn small" data-act="ai"><i class="codicon codicon-copilot"></i> AI 붙이기</button>'}
        ${s.lvl === 0 ? '<button class="btn small" data-act="sell" title="01 실행파일은 팔 수 없어요">버리기</button>' : `<button class="btn small" data-act="sell">${won(sellOf(s.lvl))}에 판매</button>`}
        ${hasTech('synth') && s.lvl < TOP() && countSame(s.lvl) >= 3 ? '<button class="btn small" data-act="synth"><i class="codicon codicon-merge"></i> 3개 합성</button>' : ''}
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
    el.textContent = '아직 보관한 언어가 없어요. 강화 탭에서 보관을 눌러 보세요.';
    wrap.prepend(el);
  }
  updateAiLines();
}
function chipText(s, ai) {
  if (ai.id === 'simsimi_hot') return `독촉 중 <span class="muted">· 다른 AI +${Math.round(ai.boost * 100)}%</span>`;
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
    if (isNew) log(`새 언어 발견: ${LV[to].name}  (시험 탭 도감에 추가됨)`, 'warn');
    if (to === MAX && !S.sawKo) { S.sawKo = true; setTimeout(koEnding, 600); }
    else if (to === TOP() && !S.sawTop) { S.sawTop = true; setTimeout(topReached, 600); }
  } else {
    play('boom'); log(`merge 실패: ${L.name} 3개가 날아갔습니다`, 'bad');
    toast(`합성 실패. ${L.name} 3개가 날아갔어요`, true);
  }
  save(); renderAll(); renderEditor();
}
function removeSlot(id) {
  S.slots = S.slots.filter(x => x.id !== id); delete workers[id];
  if (editing && editing.slotId === id) editing = null;
}
function slotAction(id, act) {
  const s = S.slots.find(x => x.id === id); if (!s) return;
  if (act === 'work') { editing = { slotId: id, snip: pickSnip(s.lvl) }; play('click'); renderPC(); renderEditor(); tutEvent('work'); }
  else if (act === 'sell') {
    const L = LV[s.lvl], free = s.lvl === 0;
    modal(free ? '버리기' : '판매 확인', (free ? `<b>${L.name}</b>을(를) 버릴까요? (돈은 안 나와요)` : `<b>${L.name}(+${s.lvl})</b>을(를) <b>${won(sellOf(s.lvl))}</b>에 팔까요?`) + (s.ai ? `<br><span class="muted">붙어 있던 ${aiById[s.ai].name}은(는) 대기 상태가 돼요.</span>` : ''),
      [{ t: '취소' }, { t: free ? '버리기' : '판매', primary: true, fn: () => {
        addMoney(sellOf(s.lvl)); removeSlot(id);
        play(free ? 'drop' : 'coin'); save(); renderAll(); renderEditor();
      } }]);
  } else if (act === 'synth') {
    const L = LV[s.lvl];
    modal('언어 합성', `<b>${L.name}(+${s.lvl})</b> 3개를 합쳐서 <b>${s.lvl + 1 <= S.best.lvl ? LV[s.lvl + 1].name : '???'}(+${s.lvl + 1})</b> 1개로 만들어요.<br>
      성공 확률 <b>${B.synthChance(s.lvl)}%</b>. 실패하면 3개가 모두 날아가요.<br><span class="muted">AI가 안 붙은 것부터 써요.</span>`,
      [{ t: '취소' }, { t: '합성', primary: true, fn: () => synth(s.lvl) }]);
  } else if (act === 'unai') { s.ai = null; delete workers[id]; play('click'); save(); renderAll(); }
  else if (act === 'ai') pickAI(s);
}
function pickAI(slot) {
  const free = ALL_AIS.filter(a => !a.forge && aiOwned(a.id) - aiUsed(a.id) > 0);
  if (!free.length) {
    modal('AI 붙이기', '쉬고 있는 AI가 없어요. <b>고용상점</b>에서 먼저 고용하세요.', [{ t: '닫기' }, { t: '고용상점 가기', primary: true, fn: () => show('hire') }]);
    return;
  }
  const box = document.createElement('div');
  free.slice().reverse().forEach(a => {
    const row = document.createElement('div'); row.className = 'pick';
    row.innerHTML = `<img src="assets/${a.icon}" alt=""><span class="n">${a.name}</span><span class="muted">대기 ${aiOwned(a.id) - aiUsed(a.id)}명</span>`;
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
  if (!s) { editing = null; ed.innerHTML = '<div class="editor-empty">보관함에서 언어를 골라 <b>작업하기</b>를 누르면 여기서 코드를 칠 수 있어요.</div>'; return; }
  const L = LV[s.lvl];
  ed.innerHTML = `<div class="ed-head"><img src="assets/${L.icon}" alt=""><span class="fn">${L.name} (+${s.lvl})</span>
    ${isPassed(s.lvl) ? `<span class="master"><i class="codicon codicon-workspace-trusted"></i> 숙달 ×${B.MASTER_MULT}</span>` : ''}
    <span class="rw">+${won(handReward(s.lvl))}</span></div>`;
  inputBox(ed, s.lvl, editing.snip, (anchor) => {
    const r = handReward(s.lvl); earn(r);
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
  for (const s of S.slots) {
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
      if (s.awake <= 0) { s.sleep = true; delete workers[s.id]; log(`프로그래머가 ${LV[s.lvl].name} 앞에서 졸기 시작했어요. 작업하기로 깨우세요.`, 'warn'); if (view === 'pc') renderPC(); continue; }
    }
    w.pos += f.cps * dt;
    if (w.pos >= w.len) {
      if (Math.random() < f.miss) {
        const list = AI_MISS[a.id]; w.missMsg = list[Math.floor(Math.random() * list.length)];
        w.missUntil = now + 1500;
        if (a.id === 'zeta_x' && Math.random() < a.banChance) { w.missMsg = `⚠ 계정이 일시 정지되었습니다 (${a.banSec}초)`; w.missUntil = now + a.banSec * 1000; }
        if (view === 'pc') play('glitch');
      } else {
        const r = workReward(s.lvl) * f.mult; earn(r);
        if (view === 'pc') { const el = document.querySelector(`[data-line="${s.id}"]`); if (el) { const b = el.getBoundingClientRect(); floatText('+' + won(r), b.right - 70, b.top - 4); } }
        workers[s.id] = newJob(s);
      }
    }
  }
  copTick(now, dt);
  updateAiLines();
  macroTick(now);
  examTick();
  renderStatus();
  if (view === 'forge') renderForge();
  tutPosition();
}
function updateAiLines() {
  document.querySelectorAll('[data-line]').forEach(el => {
    const w = workers[el.dataset.line];
    const s = S.slots.find(x => x.id === +el.dataset.line);
    el.classList.toggle('zz', !!(s && s.sleep));
    if (s && s.sleep) { el.textContent = 'Zzz… 야근 피로로 조는 중 · [작업하기]로 코드를 쳐서 깨우세요'; return; }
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
  return Math.round(snips.reduce((a, s) => a + (Array.isArray(s) ? s.length * B.EXAM_BLOCK_SEC : s.length / B.EXAM_CPS) + B.EXAM_SLACK, 0) * (1 + 0.15 * up('exam')) * (1 + lib('express')));
}
function renderExam() {
  const box = $('#exam');
  if (exam) return renderExamRun();
  const found = S.best.lvl + 1;
  box.innerHTML = `<div class="exam-head">발견한 언어 <b style="color:var(--bright)">${found} / ${LV.length}</b> · 숙달 <b class="master">${Object.keys(S.passed).length}</b><br>
    발견한 언어는 아무거나 시험을 볼 수 있어요. 시험료는 그 언어 보관본 ${B.EXAM_FEE}개예요. 합격하면 그 언어 수입 ×${B.MASTER_MULT}(직접·AI 모두), 다음부터 그 언어에서 강화를 시작할 수 있어요.</div>`;
  const grid = document.createElement('div'); grid.className = 'dex';
  LV.forEach((L, i) => {
    const el = document.createElement('div');
    if (i > TOP() && i > S.best.lvl) {
      el.className = 'dex-item unknown';
      el.innerHTML = '<div class="q"><i class="codicon codicon-lock"></i></div><div class="body"><div class="t">???</div><div class="s">+' + i + ' · 졸업 ' + unlockAt(i) + '번째에 열려요</div></div>';
    } else if (i > S.best.lvl) {
      el.className = 'dex-item unknown';
      el.innerHTML = `<div class="q"><i class="codicon codicon-question"></i></div><div class="body"><div class="t">???</div><div class="s">+${i} · 아직 발견 못 함</div></div>`;
    } else if (isPassed(i)) {
      el.className = 'dex-item passed';
      el.innerHTML = `<img src="assets/${L.icon}" alt=""><div class="body"><div class="t">${L.name}</div><div class="s"><i class="codicon codicon-workspace-trusted"></i> 숙달된 언어</div></div>`;
    } else {
      const open = examUnlocked(i), have = countSame(i);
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
  modal(`${L.name} 시험`, `문제 <b>${B.EXAM_COUNT}개</b>를 <b>${limit}초</b> 안에 똑같이 쳐야 합격이에요.<br>
    시험료로 보관함의 <b>${L.name} ${B.EXAM_FEE}개</b>가 빠져요. 떨어져도 돌려받지 못해요.`,
    [{ t: '취소' }, { t: '시험 시작', primary: true, fn: () => startExam(lvl, snips, limit) }]);
}
function startExam(lvl, snips, limit) {
  if (countSame(lvl) < B.EXAM_FEE) return;
  // AI 안 붙은 것부터 시험료로 냄
  const mine = S.slots.filter(s => s.lvl === lvl).sort((a, b) => (a.ai ? 1 : 0) - (b.ai ? 1 : 0)).slice(0, B.EXAM_FEE);
  mine.forEach(s => removeSlot(s.id));
  exam = { lvl, snips, idx: 0, start: performance.now(), limit };
  play('build'); save(); renderAll(); renderExam();
}
const DEV = {
  glasses: { cfg: B.GLASSES, name: 'AI 안경', icon: 'eye', caught: '감독관: "학생, 그 안경 좀 벗어 볼래요?"' },
  camera:  { cfg: B.CAMERA,  name: '초소형 카메라', icon: 'device-camera', caught: '감독관: "그 단추… 카메라 아니에요?"' },
};
function devButtons() {
  return Object.entries(DEV).filter(([k]) => k === 'glasses' || hasTech('camera')).map(([k, d]) =>
    '<button class="btn small' + (exam.auto === k ? ' on' : '') + '" data-dev="' + k + '"' + (exam.auto !== k && S.items[k] < 1 ? ' disabled' : '') + '><i class="codicon codicon-' + d.icon + '"></i> ' + d.name + (exam.auto === k ? ' 끄기' : ' 쓰기') + ' (' + S.items[k] + '개)</button>').join('');
}
function renderExamRun() {
  const box = $('#exam'); const L = LV[exam.lvl];
  box.innerHTML = `<div class="exam-run"><div class="exam-top"><img src="assets/${L.icon}" alt=""><span class="t">${L.name} 시험</span>
    <span class="muted">문제 ${exam.idx + 1} / ${exam.snips.length}</span><span class="n time-left" id="examLeft"></span>
    ${devButtons()}
    <button class="btn small danger" id="examQuit">포기</button></div>
    <div class="timer" id="examTimer"><div></div></div><div class="glasses-note">${exam.auto ? '<i class="codicon codicon-copilot"></i> ' + DEV[exam.auto].name + '(으)로 AI가 대신 치는 중… 걸리면 1개를 잃어요' : ''}</div><div id="examInput"></div></div>`;
  document.querySelectorAll('#exam [data-dev]').forEach(b => b.onclick = () => {
    const k = b.dataset.dev;
    if (!exam || (exam.auto !== k && S.items[k] < 1)) return;
    exam.auto = exam.auto === k ? false : k; exam.acc = 0; exam.lastAuto = performance.now(); play('click');
    keepTyped(renderExamRun);
  });
  $('#examQuit').onclick = () => modal('시험 포기', '포기하면 불합격이에요. 시험료는 돌려받지 못해요.', [{ t: '계속 보기' }, { t: '포기', danger: true, fn: () => examEnd(false, '포기') }]);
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
    const now = performance.now(), dt = Math.min(1, (now - exam.lastAuto) / 1000); exam.lastAuto = now;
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
  const k = exam.auto, d = DEV[k]; S.items[k] = Math.max(0, S.items[k] - 1); exam.auto = false;
  play('boom'); log(d.caught + '  →  ' + d.name + ' 1개 압수', 'bad');
  toast(d.name + '을(를) 들켰어요. 1개 압수 (남은 ' + S.items[k] + '개)', true);
  save(); renderStatus();
  keepTyped(renderExamRun);
  retrigger($('#exam'), 'shake');
}
const SKIP_TIP = [
  { text: '처음 합격했어요! 이제 <b>스킵권</b>을 살 수 있어요.', go: true },
  { view: 'shop', el: '#skipItem', text: '① 여기서 숙달한 언어를 고르고 <b>사기</b>를 눌러요.' },
  { view: 'forge', el: '#fIcon', text: '② 스킵권이 있으면 강화창에 <b>스킵권</b> 줄이 생겨요.<br>언어를 고르고 <b>사용</b>을 누르면 01이 아니라 그 언어부터 시작해요.' },
];
function examEnd(pass, why) {
  if (!exam) return;
  const L = LV[exam.lvl]; const lvl = exam.lvl; exam = null;
  if (pass) {
    S.passed[L.id] = true;
    play('success'); setTimeout(() => play('coin', 1.3), 150);
    sparks(document.querySelector('#view-exam .tabs') || document.body, 40);
    modal('합격', `<b>${L.name}</b>을(를) 숙달했어요.<br><br>· ${L.name} 수입 ×${B.MASTER_MULT} (직접 작업, AI 둘 다)<br>· <b>스킵권</b>: 아이템 상점에서 사서 강화창에서 쓰면 ${L.name}부터 시작`, [{ t: '확인', primary: true, fn: () => { if (!S.meta.tips.skipTip) { S.meta.tips.skipTip = 1; save(); tipStart(SKIP_TIP); } } }]);
    log(`${L.name} 시험 합격. 숙달된 언어가 되었습니다.`, 'ok');
  } else {
    play('boom');
    modal('불합격', `<b>${L.name}</b> 시험에 떨어졌어요. (${why})<br><span class="muted">보관본 ${B.EXAM_FEE}개를 다시 모아서 도전하세요.</span>`, [{ t: '확인' }]);
  }
  save(); renderAll(); if (view === 'exam') renderExam();
}

// ---------- 아이콘 ----------
// game-icons.net 그림 (js/icons.js) 또는 codicon을 색 있는 네모 칸에
const giSvg = (n) => '<svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true"><path d="' + GI[n] + '"/></svg>';
const tile = (icon, color, big) => '<span class="tile' + (big ? ' big' : '') + '" style="--c:' + color + '">' + (GI[icon] ? giSvg(icon) : '<i class="codicon codicon-' + icon + '"></i>') + '</span>';

// ---------- 고용상점 ----------
const hireForm = {}; // 기본 AI id → true면 진화형을 보여 줌
function renderHire() {
  const list = $('#hireList'); list.innerHTML = '';
  AIS.forEach(base => {
    const evo = EVOS.find(e => e.base === base.id);
    const unlocked = !!evo && hasTech(evo.unlock);
    const showEvo = unlocked && hireForm[base.id];
    const a = showEvo ? evo : base;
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
      '<div class="st">' + (a.stat || ('속도 ' + a.cps + '타/초 · 실수 ' + Math.round(a.miss * 100) + '%')) + '</div>' + tok + '</div>' +
      sw + (own ? '<span class="own">보유 ' + own + ' (작업 ' + used + ')</span>' : '') +
      '<button class="btn buy" data-price="' + a.price + '">' + won(a.price) + '</button>';
    el.querySelectorAll('.form-sw button').forEach(b => b.onclick = () => {
      if (b.dataset.f === '1' && !unlocked) { toast('졸업 › 테크트리에서 ' + evo.name + '을(를) 열 수 있어요'); return; }
      hireForm[base.id] = b.dataset.f === '1'; play('click'); renderHire();
    });
    el.querySelectorAll('[data-tok]').forEach(b => b.onclick = () => {
      const n = +b.dataset.tok, p = +b.dataset.price; if (S.money < p) return;
      S.money -= p; S.tokens += 10000 * n; play('buy'); toast('토큰 ' + (n * 10000).toLocaleString('ko-KR') + '개 구입');
      for (const k in workers) if (workers[k].noTok) delete workers[k];
      save(); renderAll();
    });
    const btn = el.querySelector('.buy'); const full = a.forge && own >= forgeCount();
    if (full) { btn.removeAttribute('data-price'); btn.disabled = true; btn.textContent = '최대 ' + forgeCount() + '명'; btn.title = '강화창 수만큼만 고용할 수 있어요'; } else btn.disabled = S.money < a.price;
    btn.onclick = () => {
      if (S.money < a.price || (a.forge && aiOwned(a.id) >= forgeCount())) return;
      S.money -= a.price; S.ais[a.id] = own + 1; play('buy');
      toast(a.name + (a.forge ? ' 고용 완료 · 강화창에서 장착' : ' 고용 완료 · 내 컴퓨터에서 붙이기'));
      save(); renderAll();
    };
    list.appendChild(el);
  });
  list.querySelectorAll('[data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
}

// ---------- 아이템 상점 ----------
let shopSkipSel = null;
function renderShop() {
  const list = $('#shopList'); list.innerHTML = '';
  const sec = (name, icon, color, note) => { const h = document.createElement('div'); h.className = 'sec-head'; h.style.setProperty('--c', color); h.innerHTML = tile(icon, color) + '<b>' + name + '</b>' + (note ? '<span class="muted">' + note + '</span>' : ''); list.appendChild(h); };
  // 아이템
  sec('아이템', 'package', '#c586c0');
  const gp = B.GLASSES.price(S.runBest);
  const g = document.createElement('div'); g.className = 'item';
  g.innerHTML = tile('sunglasses', '#c586c0') + '<div class="body"><div class="t">AI 안경</div><div class="d">시험에서 AI가 대신 쳐 줘요 · 한 글자 칠 때마다 ' + B.GLASSES.catchChar * 100 + '% (블록 ' + B.GLASSES.catchBlock * 100 + '%) 확률로 걸리면 1개 잃음</div></div>' +
    '<span class="own">보유 ' + S.items.glasses + '개</span>';
  for (const n of [1, 5]) {
    const btn = document.createElement('button'); btn.className = 'btn'; btn.dataset.price = gp * n;
    btn.textContent = n + '개 ' + won(gp * n);
    btn.onclick = () => { if (S.money < gp * n) return; S.money -= gp * n; S.items.glasses += n; play('buy'); toast('AI 안경 ' + n + '개 (보유 ' + S.items.glasses + '개)'); save(); renderAll(); };
    g.appendChild(btn);
  }
  list.appendChild(g);
  // 초소형 카메라 (테크트리 해금)
  const cam = document.createElement('div');
  if (hasTech('camera')) {
    const cp = B.CAMERA.price(S.runBest);
    cam.className = 'item';
    cam.innerHTML = tile('device-camera', '#4ec9b0') + '<div class="body"><div class="t">초소형 카메라</div><div class="d">안경보다 덜 걸리고(글자마다 ' + B.CAMERA.catchChar * 100 + '%, 블록 ' + B.CAMERA.catchBlock * 100 + '%) 조금 빨라요</div></div><span class="own">보유 ' + S.items.camera + '개</span>';
    for (const n of [1, 5]) {
      const btn = document.createElement('button'); btn.className = 'btn'; btn.dataset.price = cp * n; btn.textContent = n + '개 ' + won(cp * n);
      btn.onclick = () => { if (S.money < cp * n) return; S.money -= cp * n; S.items.camera += n; play('buy'); toast('초소형 카메라 ' + n + '개 (보유 ' + S.items.camera + '개)'); save(); renderAll(); };
      cam.appendChild(btn);
    }
  } else {
    cam.className = 'item locked';
    cam.innerHTML = tile('device-camera', '#6b6b6b') + '<div class="body"><div class="t">초소형 카메라</div><div class="d">졸업 › 테크트리 › 아이템에서 열 수 있어요</div></div><span class="own"><i class="codicon codicon-lock"></i></span>';
  }
  list.appendChild(cam);
  // 스킵권: 숙달된 언어부터 시작
  sec('스킵권', 'debug-step-over', '#ce9178', '숙달된 언어부터 강화를 시작해요 · 강화창에서 사용');
  const passed = LV.map((l, i) => i).filter(i => i > 0 && isPassed(i));
  const sk = document.createElement('div'); sk.className = 'item'; sk.id = 'skipItem';
  if (!passed.length) {
    sk.innerHTML = tile('debug-step-over', '#6b6b6b') + '<div class="body"><div class="t">스킵권</div><div class="d">시험에 합격한 언어가 생기면 살 수 있어요</div></div>';
  } else {
    const have = Object.keys(S.items.skip).filter(i => S.items.skip[i] > 0).map(i => LV[i].name + ' ' + S.items.skip[i] + '장').join(' · ');
    sk.innerHTML = tile('debug-step-over', '#ce9178') + '<div class="body"><div class="t">스킵권</div><div class="d">' + (have ? '보유: ' + have : '보유 없음') + '</div></div>' +
      '<select id="skipBuySel">' + passed.map(i => '<option value="' + i + '">' + LV[i].name + ' (+' + i + ') · ' + won(B.skipPrice(i)) + '</option>').join('') + '</select>';
    const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = '사기';
    const sel = sk.querySelector('select');
    if (shopSkipSel != null && passed.includes(shopSkipSel)) sel.value = shopSkipSel; else sel.value = passed[passed.length - 1];
    const upd = () => { shopSkipSel = +sel.value; btn.dataset.price = B.skipPrice(+sel.value); btn.disabled = S.money < +btn.dataset.price; };
    sel.onchange = upd; upd();
    btn.onclick = () => { const i = +sel.value, p = B.skipPrice(i); if (S.money < p) return; S.money -= p; S.items.skip[i] = (S.items.skip[i] || 0) + 1; play('buy'); toast(LV[i].name + ' 스킵권 구입 · 강화창에서 사용'); save(); renderAll(); };
    sk.appendChild(btn);
  }
  list.appendChild(sk);
  // 지갑 / 컴퓨터: 한 단계씩
  const tiers = (arr, cur, mk, buy) => arr.forEach((t, i) => {
    const el = document.createElement('div'); el.className = 'item' + (i === cur ? ' owned' : '') + (i < cur ? ' locked' : '') + (i > cur + 1 ? ' far' : '');
    el.innerHTML = mk(t, i);
    if (i > cur) {
      const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = won(t.price);
      if (i === cur + 1) { btn.dataset.price = t.price; btn.onclick = () => { if (S.money < t.price) return; S.money -= t.price; buy(i, t); play('buy'); save(); renderAll(); }; }
      else { btn.disabled = true; btn.title = '앞 단계부터 사야 해요'; }
      el.appendChild(btn);
    }
    list.appendChild(el);
  });
  sec('컴퓨터', 'device-desktop', '#3b8eea', '보관함 칸 수');
  tiers(SLOTS_TIERS, S.tier, (t, i) => tile(i >= 4 ? 'server' : i >= 2 ? 'device-desktop' : 'vm', '#3b8eea') + '<div class="body"><div class="t">' + t.name + '</div><div class="d">보관함 ' + (t.slots + up('slots')) + '칸</div></div>',
    (i, t) => { S.tier = i; toast(t.name + ' · 보관함 ' + slotsMax() + '칸'); });
  list.querySelectorAll('[data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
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
      '<div class="rb-next"><span>지갑 → 다음 판 시작 돈 <b>' + won(Math.min(S.meta.bank || 0, B.moneyCap(S.meta.grads + 1))) + '</b></span><span>다음 판 최대 돈 <b>' + won(B.moneyCap(S.meta.grads + 1)) + '</b></span></div>' +
      '<div class="rb-cols"><div><div class="muted">처음으로</div><div class="chips">' + ['돈', '강화 중인 언어', '보관함', 'AI', '컴퓨터', '아이템', '숙달'].map(x => '<span class="chip">' + x + '</span>').join('') + '</div></div>' +
      '<div><div class="muted">남는 것</div><div class="chips">' + ['학점', '능력치', '테크트리', '지갑', '도감', '기록'].map(x => '<span class="chip keep">' + x + '</span>').join('') + '</div></div></div>' +
      '<button class="btn primary big-btn" id="btnGrad"' + (can ? '' : ' disabled') + '>' + (can ? '졸업하기' : '+' + TOP() + ' ' + LV[TOP()].name + '에 도착하면 졸업할 수 있어요') + '</button></div>';
  } else if (gradPage === 'shop') {
    h = head('학점 상점') + '<div class="up-grid">';
    for (const u of B.UPGRADES) {
      const n = up(u.id), max = u.costs.length, c = u.costs[n];
      h += '<div class="up-card" style="--c:' + u.color + '">' + tile(u.icon, u.color) + '<div class="up-name">' + u.name + '</div>' +
        '<div class="pips">' + Array.from({ length: max }, (_, k) => '<i class="' + (k < n ? 'on' : '') + '"></i>').join('') + '</div>' +
        '<div class="up-now">' + (n ? u.desc(n) : '없음') + (n < max ? ' <span class="muted">→ ' + u.desc(n + 1) + '</span>' : '') + '</div>' +
        (u.id === 'bank' && n ? bankBox() : '') +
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
  box.querySelectorAll('[data-bank]').forEach(b => b.onclick = () => {
    const room = bankCap() - S.meta.bank, amt = Math.floor(Math.min(room, S.money * +b.dataset.bank));
    if (amt <= 0) return;
    S.money -= amt; S.meta.bank += amt; play('coin'); log('지갑에 ' + won(amt) + ' 넣음 (지갑 ' + won(S.meta.bank) + ')', 'ok'); save(); renderAll();
  });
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
function bankBox() {
  const cap = bankCap(), b = S.meta.bank || 0, room = cap - b;
  return '<div class="bank"><div class="bank-bar"><div style="width:' + Math.min(100, b / cap * 100) + '%"></div></div>' +
    '<div class="bank-n"><b>' + won(b) + '</b> / ' + won(cap) + '</div>' +
    '<div class="bank-btns">' + [[0.1, '10%'], [0.5, '절반'], [1, '최대']].map(([f, t]) => '<button class="btn small" data-bank="' + f + '"' + (room <= 0 || S.money < 1 ? ' disabled' : '') + '>' + t + ' 넣기</button>').join('') + '</div>' +
    '<div class="muted bank-note">넣은 돈은 못 빼요 · 졸업하면 다음 판 시작 돈</div></div>';
}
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
  modal('졸업', '학점 <b>' + gain + '</b>을 받고 처음부터 다시 시작할까요?' + (S.meta.bank ? '<br>지갑의 <b>' + won(S.meta.bank) + '</b>으로 시작해요.' : '') + '<br><span class="muted">다음 판 최대 돈: ' + won(B.moneyCap(S.meta.grads + 1)) + '</span>',
    [{ t: '취소' }, { t: '졸업하기', primary: true, fn: () => {
      macro = null; exam = null; editing = null; for (const k in workers) delete workers[k];
      const meta = S.meta; const before = meta.credits, topBefore = TOP(); meta.credits += gain; meta.grads++;
      S = Object.assign(newState(), { sound: S.sound, keySound: S.keySound, best: S.best, stats: S.stats, meta, tut: -1 });
      const fromBank = Math.min(meta.bank || 0, B.moneyCap(meta.grads)); meta.bank = 0;
      S.money = fromBank;
      if (fromBank) setTimeout(() => log('지갑에서 ' + won(fromBank) + '을 받았어요', 'ok'), 50);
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
  const cap = walletCap();
  setHTML($('#sbMoney'), isFinite(cap) ? `${won(S.money)} <span class="cap">/ ${won(cap)}</span>` : won(S.money));
  $('#sbMoney').classList.toggle('full', S.money >= cap);
  $('#sbTotal').textContent = '총자산 ' + won(tot);
  const working = S.slots.filter(s => s.ai).length;
  setHTML($('#sbAi'), `<i class="codicon codicon-copilot"></i> AI ${working}명 작업 중`);
  setHTML($('#sbSlots'), `<i class="codicon codicon-database"></i> ${S.slots.length}/${slotsMax()}`);
  const title = exam ? `${LV[exam.lvl].name} 시험 중 — 언어 강화하기` : `${LV[S.lvl].name} +${S.lvl} — 언어 강화하기`;
  if ($('#tbTitle').textContent !== title) $('#tbTitle').textContent = title;
  const now = performance.now();
  if (now - lastListRender > 500) {
    lastListRender = now;
    if (view === 'hire') document.querySelectorAll('#hireList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
    if (view === 'shop') document.querySelectorAll('#shopList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
  }
}
function renderSettings() {
  $('#optSound').checked = S.sound; $('#optKey').checked = S.keySound;
  $('#bestInfo').textContent = `최고 단계 +${S.best.lvl} (${LV[S.best.lvl].name}) · 최고 총자산 ${won(S.best.total)} · 강화 ${S.stats.tries}번 · 폭발 ${S.stats.booms}번 · 확률 뚫기 ${S.stats.lucky}번`;
}
$('#optSound').onchange = e => { S.sound = e.target.checked; save(); };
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
    '<div class="dev-grid">' + num('money', '돈', Math.floor(S.money)) + num('credits', '학점', S.meta.credits) + num('grads', '졸업 횟수', S.meta.grads) +
    '<label>강화 단계<select data-dv="lvl">' + LV.map((l, i) => '<option value="' + i + '"' + (i === S.lvl ? ' selected' : '') + '>+' + i + ' ' + l.name + '</option>').join('') + '</select></label>' +
    num('glasses', 'AI 안경', S.items.glasses) + num('camera', '초소형 카메라', S.items.camera) + '</div>' +
    '<div class="dev-btns">' +
    '<button class="btn small" data-da="m1">돈 +1억</button><button class="btn small" data-da="nocap">지갑 무제한</button>' +
    '<button class="btn small" data-da="pass">모든 언어 숙달</button><button class="btn small" data-da="tech">테크트리 전부</button>' +
    '<button class="btn small" data-da="libs">라이브러리 전부 Lv.5</button><button class="btn small" data-da="ais">AI 전부 +1</button>' +
    '<button class="btn small" data-da="seen">모든 언어 발견</button></div>' +
    '<div class="muted">숫자를 바꾸고 다른 곳을 누르면 바로 적용돼요.</div>';
}
function devSet(k, v) {
  if (k === 'money') S.money = Math.max(0, v);
  else if (k === 'credits') S.meta.credits = Math.max(0, Math.floor(v));
  else if (k === 'grads') { S.meta.grads = Math.max(0, Math.floor(v)); checkLibUnlock(); }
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
  else if (a === 'nocap') S.meta.noCap = true;
  else if (a === 'pass') LV.forEach(l => S.passed[l.id] = true);
  else if (a === 'tech') B.TECH.filter(t => !t.soon).forEach(t => { S.meta.tech[t.id] = true; });
  else if (a === 'libs') { B.LIBS.forEach(l => S.meta.libs[l.id] = B.LIB_MAX); }
  else if (a === 'ais') ALL_AIS.forEach(x => S.ais[x.id] = aiOwned(x.id) + 1);
  else if (a === 'seen') S.best.lvl = LV.length - 1;
  play('click'); save(); renderAll(); renderDev(); toast('적용했어요');
});
$('#btnTut').onclick = () => { S.tut = 0; save(); show('forge'); tutShow(); };
function wipe() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  S = newState(); editing = null; exam = null; macro = null; for (const k in workers) delete workers[k];
  term.innerHTML = ''; intro(); show('forge'); renderEditor(); save();
}
$('#btnReset').onclick = () => { deleteRecord(); };
$('#btnShowCode').onclick = () => { if (myCode) showCode(); else cloudCreate(); };

function renderAll() {
  renderForge(); renderStatus();
  if (view === 'pc') renderPC();
  if (view === 'hire') renderHire();
  if (view === 'shop') renderShop();
  if (view === 'settings') renderSettings();
  if (view === 'grad') renderGrad();
  if (view === 'lib') renderLib();
  if (view === 'settings') { renderDev(); renderCodeInfo(); }
  renderLibNav();
  if (view === 'shop' || view === 'hire') document.querySelectorAll('#shopList [data-price], #hireList [data-price]').forEach(b => b.disabled = S.money < +b.dataset.price);
  if (view === 'exam' && !exam) renderExam();
}

// ---------- 튜토리얼 ----------
// wait: 이 이벤트가 오면 다음 단계로. 없으면 [다음] 버튼
const TUT = [
  { el: null, text: '<b>언어 강화하기</b>에 온 걸 환영해요.<br>강화할수록 언어가 바뀌어요. 01 실행파일에서 시작해요.' },
  { el: '#sbMoney', text: '<b>지금 가진 돈</b>이에요. 오른쪽은 가질 수 있는 <b>최대치</b>라서 넘치면 사라져요. 졸업할수록 늘어나요.<br>먼저 돈부터 벌어요.' },
  { el: '#btnStore', text: '돈은 <b>보관한 언어</b>로 코드를 쳐서 벌어요.<br>01 실행파일을 <b>보관</b>하세요.', wait: 'store' },
  { el: '#activity [data-view=pc]', text: '<b>내 컴퓨터</b>로 가요.', wait: 'view:pc' },
  { el: '#slots', text: '여기가 <b>보관함</b>이에요. 보관한 언어마다 칸이 하나씩 생겨요.' },
  { el: '#slots .slot [data-act=work]', text: '<b>작업하기</b>를 누르세요.', wait: 'work' },
  { el: '#editor', text: '위 코드를 아래 칸에 <b>똑같이</b> 치면 돈이 들어와요.<br>강화 비용만큼 모아 보세요.', wait: 'money', cond: () => S.money >= costOf(0), above: true },
  { el: '#activity [data-view=forge]', text: '돈이 모였어요. <b>강화</b>하러 가요.', wait: 'view:forge' },
  { el: '.odds', text: '<b>성공</b>하면 다음 언어, <b>실패</b>하면 그대로, <b>파괴</b>되면 01부터 다시예요.' },
  { el: '#btnEnhance', text: '<b>강화</b>를 누르세요. (Space 키도 돼요)', wait: 'enhance' },
  { el: '#backupRow', text: '파괴 확률이 생기면 강화 버튼 옆 <b>git 백업</b>을 켤 수 있어요. 돈이 더 들지만 파괴돼도 그대로예요.' },
  { el: '.btns', text: '<b>보관</b>: 내 컴퓨터에 넣고 돈 벌기 · <b>판매</b>: 바로 돈으로.<br>둘 다 하고 나면 01부터 다시 시작해요.' },
  { el: '#activity [data-view=exam]', text: '<b>시험</b>: 같은 언어 2개를 보관하면 볼 수 있어요.<br>합격하면 그 언어 수입 ×3, 스킵권도 살 수 있어요.' },
  { el: '#activity [data-view=hire]', text: '<b>고용상점</b>: AI를 고용해서 내 컴퓨터의 언어에 붙이면 알아서 돈을 벌어요.' },
  { el: '#activity [data-view=pc]', give: 'human', text: '첫 선물로 <b>사람</b> 1명을 공짜로 드렸어요.<br><b>내 컴퓨터</b>에서 보관한 언어의 <b>AI 붙이기</b>를 눌러 보세요.' },
  { el: '#activity [data-view=shop]', text: '<b>아이템 상점</b>: 시험을 대신 쳐 주는 <b>AI 안경</b>, 스킵권, 보관함을 늘리는 <b>컴퓨터</b>.' },
  { el: '#activity [data-view=grad]', text: '<b>졸업</b>: +' + B.GRAD_LVL + '까지 가면 졸업해서 <b>학점</b>을 받아요.<br>학점으로 능력치와 새 기능을 열어요.' },
  { el: '#sbTotal', text: '목표는 <b>총자산</b>을 늘리는 거예요. 그럼 시작해 볼까요?' },
];
function tutShow() {
  if (tipQ) return;
  const on = S.tut >= 0 && S.tut < TUT.length;
  $('#tutRing').hidden = !on; $('#tutBubble').hidden = !on;
  if (!on) return;
  const st = TUT[S.tut];
  if (st.give && !S.meta.gift) { S.meta.gift = 1; S.ais[st.give] = aiOwned(st.give) + 1; save(); play('buy'); renderAll(); }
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
    return;
  }
  const r = el.getBoundingClientRect(), pad = 4;
  ring.className = 'tut-ring';
  Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  let top = st.above || r.bottom + bh + 16 > vh ? r.top - bh - 12 : r.bottom + 12;
  if (top < 8) top = Math.min(vh - bh - 8, r.bottom + 12);
  let left = r.left + r.width / 2 - bw / 2;
  left = Math.max(8, Math.min(vw - bw - 8, left));
  Object.assign(bub.style, { left: left + 'px', top: top + 'px' });
}
function tutEvent(ev) {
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
  tipQ = { steps, i: 0 }; tipStep();
}
function tipStep() {
  const st = tipQ && tipQ.steps[tipQ.i];
  if (!st) { tipQ = null; $('#tutRing').hidden = true; $('#tutBubble').hidden = true; $('#tutSkip').textContent = '튜토리얼 건너뛰기'; $('#tutSkip').hidden = false; return; }
  if (st.view && view !== st.view) show(st.view);
  $('#tutRing').hidden = false; $('#tutBubble').hidden = false;
  $('#tutText').innerHTML = st.text;
  $('#tutNext').hidden = false; $('#tutNext').textContent = st.go ? '보러 가기' : '확인';
  $('#tutSkip').hidden = !st.go; $('#tutSkip').textContent = '나중에';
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
  log('언어 강화하기 v2.2', 'dim');
  log('강화할수록 언어가 바뀝니다. 다음 언어는 직접 강화해서 발견하세요.', 'dim');
  log('보관한 언어는 [내 컴퓨터]에서 코드를 쳐서 돈을 법니다. 01 실행파일은 팔 수 없어요.', 'dim');
  log('');
}
load();
intro();
// 꺼져 있던 동안 AI가 번 돈
const away = Math.min(OFFLINE_CAP, (Date.now() - S.t) / 1000);
const offline = Math.floor(totalRate(true) * away * OFFLINE_RATE * (1 + lib('requests')));
// 오래 비웠으면 프로그래머는 졸고 있음
if (away > 120) S.slots.forEach(s => { if (s.ai === 'programmer') s.sleep = true; });
if (offline > 0 && away > 30) {
  earn(offline);
  const m = Math.floor(away / 60);
  log(`자리 비운 ${m >= 60 ? Math.floor(m / 60) + '시간 ' + (m % 60) + '분' : m + '분'} 동안 AI들이 ${won(offline)}을 벌어 놨어요.`, 'ok');
}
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
  macro = null; exam = null; editing = null; for (const k in workers) delete workers[k];
  load(); hadSave = true; term.innerHTML = ''; intro(); show('forge'); renderEditor(); renderAll();
}
function deleteRecord() {
  modal('기록 삭제', (myCode ? '코드 <b>' + fmtCode(myCode) + '</b>와 ' : '') + '이 기록(졸업, 학점, 라이브러리 포함)이 <b>전부</b> 지워져요.' + (myCode ? '<br>다른 컴퓨터에서도 이 코드로 이어할 수 없게 돼요.' : '') + '<br>정말 지울까요?',
    [{ t: '취소' }, { t: '지우기', danger: true, fn: async () => {
      if (cloudOn && myCode) { try { await rpc('delete_save', { p_code: myCode }); } catch (e) { toast('서버에서 못 지웠어요 · 인터넷을 확인해 주세요', true); return; } }
      setCode(null); cloudLast = ''; wipe(); hadSave = false; toast('기록을 지웠어요'); renderLobby();
    } }]);
}
function renderCodeInfo() {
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
  $('#lbRecent').innerHTML = fresh ? '<div class="lb-empty">아직 기록이 없어요</div>' :
    '<div class="lb-row"><img src="assets/' + L.icon + '" alt=""><span>지금 강화 중</span><b>' + L.name + ' +' + S.lvl + '</b></div>' +
    '<div class="lb-row"><i class="codicon codicon-credit-card"></i><span>총자산</span><b>' + won(total()) + '</b></div>' +
    '<div class="lb-row"><i class="codicon codicon-mortar-board"></i><span>졸업</span><b>' + S.meta.grads + '번 · ' + gradTitle() + '</b></div>' +
    '<div class="lb-row"><i class="codicon codicon-pass"></i><span>숙달한 언어</span><b>' + Object.keys(S.passed).length + '개</b></div>' +
    (cloudOn ? '<div class="lb-row"><i class="codicon codicon-key"></i><span>저장 코드</span><span class="code-info"></span></div>' : '');
  renderCodeInfo();
  const seen = S.best.lvl;
  $('#lbCount').textContent = (seen + 1) + ' / ' + LV.length;
  $('#lbLadder').innerHTML = LV.map((l, i) => {
    const known = i <= seen, locked = i > TOP();
    return '<div class="lb-step' + (known ? '' : ' unknown') + (i === S.lvl && !fresh ? ' cur' : '') + '"><span class="n">+' + i + '</span>' +
      (known ? '<img src="assets/' + l.icon + '" alt="">' : '<i class="codicon codicon-' + (locked ? 'lock' : 'question') + '"></i>') +
      '<span class="nm">' + (known ? l.name : '???') + '</span>' + (isPassed(i) ? '<i class="codicon codicon-pass-filled ok" title="숙달"></i>' : '') + '</div>';
  }).join('');
}
// 로비 아이콘: 실제 로고를 칸마다 하나씩, 칸 안에서 위치·크기·기울기만 조금씩 다르게
const LIB_COLOR = { numpy: '#4dabcf', lodash: '#3492ff', pandas: '#e70488', python: '#3776ab', babel: '#f9dc3e', react: '#61dafb', jquery: '#1c8fd8',
  express: '#cccccc', docker: '#2496ed', selenium: '#43b02a', tensorflow: '#ff6f00', redux: '#764abc', npm: '#cb3837' };
function renderField() {
  let seed = 20261127; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const items = [];
  LV.forEach((l, i) => { if (i <= S.best.lvl) items.push({ img: 'assets/' + l.icon, name: l.name }); });
  AIS.forEach(a => items.push({ img: 'assets/' + a.icon, name: a.name }));
  B.LIBS.forEach(l => items.push({ si: l.icon, name: l.name }));
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  const rows = 3, cols = Math.ceil(items.length / rows);
  $('#lbField').innerHTML = items.map((it, k) => {
    const r = k % rows, c = Math.floor(k / rows);
    const size = 26 + Math.round(rnd() * 30);
    const x = (c + 0.15 + rnd() * 0.7) / cols * 100, y = (r + 0.15 + rnd() * 0.7) / rows * 100;
    const rot = Math.round(rnd() * 28 - 14), op = (0.45 + (size - 26) / 30 * 0.55).toFixed(2);
    const st = 'left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;--s:' + size + 'px;--r:' + rot + 'deg;opacity:' + op;
    return '<span class="lb-ic" style="' + st + (it.si ? ';color:' + LIB_COLOR[it.si] : '') + '" title="' + it.name + '">' +
      (it.si ? siSvg(it.si) : '<img src="' + it.img + '" alt="">') + '</span>';
  }).join('');
}
function openLobby() { renderLobby(); renderField(); $('#lobby').hidden = false; $('#tutRing').hidden = true; $('#tutBubble').hidden = true; }
let started = false;
function enterGame() {
  $('#lobby').hidden = true; play('click');
  if (!started) { started = true; checkLibUnlock(); if (S.meta.refund) { const r = S.meta.refund; delete S.meta.refund; save(); setTimeout(() => modal('바뀐 점', '<b>시작 자금</b>은 없어지고, <b>지갑</b>은 이제 돈을 넣어 두는 곳이 됐어요.<br>거기에 썼던 학점 <b>' + r + '</b>을 돌려드렸어요.', [{ t: '확인', primary: true }]), 300); } }
  tutShow();
}
$('#lbPlay').onclick = () => { if (cloudOn && !myCode) cloudCreate(enterGame); else enterGame(); };
$('#lbCode').onclick = askCode;
$('#lbDel').onclick = deleteRecord;
$('#lbNew').onclick = () => modal('새로 시작', '처음부터 새로 시작해요. 새 저장 코드가 생겨요.' + (myCode ? '<br><span class="muted">지금 코드(' + fmtCode(myCode) + ')의 기록은 온라인에 그대로 남아서, 나중에 그 코드로 다시 이어할 수 있어요.</span>' : '<br>이 컴퓨터의 기록은 지워져요.'), [{ t: '취소' }, { t: '새로 시작', danger: true, fn: () => { setCode(null); cloudLast = ''; wipe(); hadSave = false; cloudCreate(enterGame); } }]);
$('#lbTut').onclick = () => { S.tut = 0; save(); show('forge'); if (cloudOn && !myCode) cloudCreate(enterGame); else enterGame(); };
$('#lbSet').onclick = () => { show('settings'); $('#lobby').hidden = true; if (!started) { started = true; } };
$('#lbShow').onchange = (e) => { lobbyPref = e.target.checked; try { localStorage.setItem('lang-upgrade-lobby', lobbyPref ? '1' : '0'); } catch (er) {} };
$('#btnLobby').onclick = () => { save(); openLobby(); };

renderAll();
if (lobbyPref) openLobby(); else { $('#lobby').hidden = true; enterGame(); }
setInterval(tick, 100);
setInterval(save, 5000);
window.addEventListener('beforeunload', save);
if (/[?&]debug/.test(location.search)) window.__game = { get S() { return S; }, set S(v) { S = v; }, renderAll, show, tutShow, get exam() { return exam; }, get macro() { return macro; }, workers };
})();
