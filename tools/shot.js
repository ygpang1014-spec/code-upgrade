// 헤드리스 크롬으로 게임을 띄워서 스크립트 실행 + 스크린샷 (개발용)
// node tools/shot.js <out-dir>
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const out = process.argv[2] || '.';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url = 'file:///' + path.resolve(__dirname, '../index.html').replace(/\\/g, '/') + '?debug';
const prof = path.join(out, 'chrome-prof');
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', '--window-size=1280,800', '--user-data-dir=' + prof, '--autoplay-policy=no-user-gesture-required', 'about:blank']);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  let ws; let id = 0; const pend = {}; const errors = [];
  for (let i = 0; i < 40; i++) { try { const r = await fetch('http://127.0.0.1:9333/json'); const j = await r.json(); const p = j.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch (e) {} await sleep(250); }
  await new Promise(r => ws.onopen = r);
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map(a => a.value || a.description).join(' ')); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
  const shot = async (name, w = 1280, h = 800) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 }); await sleep(300); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url }); await sleep(1500);
  await ev(`localStorage.clear(); location.reload()`); await sleep(1500);

  await shot('1-tut-welcome');
  await ev("document.querySelector('#tutNext').click()"); await sleep(300); await shot('2-tut-money');
  await ev("document.querySelector('#tutNext').click()"); await sleep(300); await shot('3-tut-store');
  console.log('SELL01 disabled', await ev("document.querySelector('#btnSell').disabled"));
  await ev("document.querySelector('#btnStore').click()"); await sleep(300);
  await ev("document.querySelector('[data-view=pc]').click()"); await sleep(300);
  await ev("document.querySelector('.slot [data-act=work]').click()"); await sleep(300);
  await shot('4-tut-type');
  // 01 코드를 강화 비용만큼 침
  console.log('TYPE', await ev(`(async()=>{ const S=__game.S; for(let k=0;k<10 && S.money<14;k++){ const ta=document.querySelector('#editor textarea'); const tgt=document.querySelector('#editor .target').innerText.replace(/↵/g,''); ta.value=tgt; ta.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,80)); } return 'money='+S.money+' tut='+S.tut; })()`));
  await sleep(200); await shot('5-tut-goforge');
  await ev("document.querySelector('[data-view=forge]').click()"); await sleep(300);
  await ev("document.querySelector('#btnEnhance').click()"); await sleep(800);
  await shot('6-tut-total');
  console.log('TUT', await ev("__game.S.tut"));
  await ev("document.querySelector('#tutSkip').click()");
  // 시험: 어셈블리 2개 + 01 합격 상태로
  await ev(`(()=>{ const S=__game.S; S.money=1e6; S.best.lvl=9; S.passed={bin:true}; S.slots=[{id:91,lvl:1,ai:null},{id:92,lvl:1,ai:null},{id:93,lvl:2,ai:null}]; S.tier=2; __game.renderAll(); })()`);
  await ev("document.querySelector('[data-view=exam]').click()"); await sleep(300); await shot('7-exam-dex');
  await ev("[...document.querySelectorAll('.dex-item button')][0].click()"); await sleep(200); await shot('8-exam-ask');
  await ev("[...document.querySelectorAll('.modal .btn')].pop().click()"); await sleep(300);
  await ev(`(()=>{ const ta=document.querySelector('#examInput textarea'); ta.value='mov'; ta.dispatchEvent(new Event('input')); })()`); await sleep(400);
  await shot('9-exam-run');
  console.log('EXAM', await ev(`(async()=>{ for(let k=0;k<3;k++){ const ta=document.querySelector('#examInput textarea'); const tgt=document.querySelector('#examInput .target').innerText.replace(/↵/g,''); ta.value=tgt; ta.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,120)); } return JSON.stringify(__game.S.passed)+' slots='+__game.S.slots.length; })()`));
  await sleep(300); await shot('10-exam-pass');
  await ev("document.querySelector('.modal .btn').click()");
  // 숙달 시작 + 확률 뚫기
  await ev(`(()=>{ const S=__game.S; S.passed.entry=true; S.passed.scratch=true; S.passed.py=true; S.passed.html=true; S.passed.c=true; S.passed.js=true; S.passed.java=true; S.passed.cpp=true; S.lvl=0; })()`);
  await ev("document.querySelector('[data-view=forge]').click()"); await sleep(300);
  await shot('11-forge-jump');
  await ev("document.querySelector('#btnJump').click()"); await sleep(300);
  console.log('JUMP lvl', await ev('__game.S.lvl'));
  await ev(`(()=>{ const S=__game.S; S.lvl=16; S.best.lvl=17; __game.renderAll(); window.__r=Math.random; Math.random=()=>0.1; document.querySelector('#btnEnhance').click(); })()`);
  await sleep(700); await shot('12-lucky'); await ev('Math.random=window.__r');
  await ev("document.querySelector('[data-view=pc]').click()"); await sleep(300); await shot('13-pc');
  await ev("document.querySelector('[data-view=shop]').click()"); await sleep(300); await shot('14-shop');
  console.log('ERRORS', JSON.stringify(errors));
  ws.close(); ch.kill();
  process.exit(0);
})().catch(e => { console.error(e); ch.kill(); process.exit(1); });
