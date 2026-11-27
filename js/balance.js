// 밸런스 수치 (여기만 고치면 게임 전체에 반영됨)
// p = 성공 확률(%), d = 파괴 확률(%), 나머지 = 실패(단계 유지)
(function (root) {
  const LV = [
    { id: 'bin',    name: '01 실행파일',  icon: 'lang/exe.svg',        p: 95, d: 0 },
    { id: 'asm',    name: '어셈블리',      icon: 'lang/assembly.svg',   p: 90, d: 0 },
    { id: 'entry',  name: '엔트리',        icon: 'lang/entry.png',      p: 90, d: 0 },
    { id: 'scratch',name: '스크래치',      icon: 'lang/scratch.svg',    p: 85, d: 2 },
    { id: 'py',     name: '파이썬',        icon: 'lang/python.svg',     p: 80, d: 3 },
    { id: 'html',   name: 'HTML',          icon: 'lang/html.svg',       p: 80, d: 4 },
    { id: 'c',      name: 'C',             icon: 'lang/c.svg',          p: 75, d: 5 },
    { id: 'js',     name: '자바스크립트',  icon: 'lang/javascript.svg', p: 70, d: 6 },
    { id: 'java',   name: '자바',          icon: 'lang/java.svg',       p: 65, d: 8 },
    { id: 'cpp',    name: 'C++',           icon: 'lang/cpp.svg',        p: 60, d: 10 },
    { id: 'cs',     name: 'C#',            icon: 'lang/csharp.svg',     p: 55, d: 12 },
    { id: 'kt',     name: '코틀린',        icon: 'lang/kotlin.svg',     p: 50, d: 14 },
    { id: 'go',     name: 'Go',            icon: 'lang/go.svg',         p: 47, d: 16 },
    { id: 'swift',  name: '스위프트',      icon: 'lang/swift.svg',      p: 44, d: 18 },
    { id: 'ts',     name: '타입스크립트',  icon: 'lang/typescript.svg', p: 40, d: 20 },
    { id: 'rust',   name: '러스트',        icon: 'lang/rust.svg',       p: 36, d: 22 },
    { id: 'hs',     name: '하스켈',        icon: 'lang/haskell.svg',    p: 32, d: 25 },
    { id: 'bf',     name: '브레인퍽',      icon: 'lang/brainfuck.svg',  p: 28, d: 28 },
    { id: 'umm',    name: '엄랭',          icon: 'lang/umm.svg',        p: 24, d: 30 },
    { id: 'hyeong', name: '혀엉',          icon: 'lang/hyeong.svg',     p: 20, d: 33 },
    { id: 'ko',     name: '한국어',        icon: 'lang/i18n.svg',       p: 0,  d: 0 },
  ];

  const START_MONEY = 0;
  // 코드 한 개 칠 때 수익 (직접 작업 기준, 숙달 전)
  const baseReward  = (i) => i === 0 ? 3 : Math.round(2 * Math.pow(1.75, i));
  // 초·중반 수입 보너스: 01 실행파일 ×2 → 점점 줄어서 Go(12단계)부터 ×1
  const EARLY_BOOST = (i) => i >= 12 ? 1 : 1 + 2 * (12 - i) / 12;   // 01 ×3 → Go(12)부터 ×1
  const HAND_MULT = 2;   // 내가 직접 칠 때는 AI보다 2배
  const typeReward  = (i) => Math.round(baseReward(i) * EARLY_BOOST(i));
  // 강화 비용 = 그 단계 코드 몇 개 분량 (보너스 전 수입 기준: 01·어셈블리 2.5개, 엔트리 3.5개, 이후 4.5개 → 후반 7개)
  const enhanceCost = (i) => Math.round(baseReward(i) * (i < 2 ? 2.5 : i === 2 ? 3.5 : 4.5 + 0.12 * i));
  // 0부터 i까지 강화하는 데 드는 평균 비용 (파괴 제외)
  const cumCost = (i) => { let c = 0; for (let j = 0; j < i; j++) c += enhanceCost(j) / (LV[j].p / 100); return c; };
  // 판매가: 초반은 들인 돈의 절반 정도라 강화→판매로 날먹 불가. 실행파일은 판매 불가(0)
  const sellPrice   = (i) => i === 0 ? 0 : Math.round(cumCost(i) * Math.min(1.2, 0.45 + 0.04 * i));
  const backupCost  = (i) => Math.round(enhanceCost(i) * 1.5);   // git 백업 (파괴 방지)
  // 숙달(시험 합격)한 언어로 직접 작업하면 수익 배수
  const MASTER_MULT = 3;
  // 숙달한 언어부터 시작하는 비용 (판매로 되팔아 이득 못 보게 판매가보다 비싸게)
  const jumpCost    = (from, to) => Math.round(Math.max(cumCost(to) - cumCost(from), sellPrice(to) * 1.25));
  // 시험: 문제 수, 제한 시간(초) = 글자 수 / 기준 타속 + 여유
  const EXAM_FEE = 2;           // 그 언어 보관본 2개
  const EXAM_COUNT = 3;
  const EXAM_CPS = 2.2;
  const EXAM_BLOCK_SEC = 4;     // 블록 하나당
  const EXAM_SLACK = 6;         // 문제당 여유 시간

  // 보관함 = 컴퓨터
  const SLOTS_TIERS = [
    { name: '동아리방 똥컴',         slots: 3,  price: 0 },
    { name: '중고 사무용 데스크탑',  slots: 5,  price: 800 },
    { name: '조립 데스크탑',         slots: 8,  price: 20000 },
    { name: '맥북 프로',             slots: 11, price: 400000 },
    { name: '학교 서버실',           slots: 15, price: 8000000 },
    { name: '슈퍼컴퓨터',            slots: 20, price: 150000000 },
  ];

  // 고용상점. cps = 초당 타자 수, miss = 코드를 망칠 확률
  const AIS = [
    { id: 'simsimi', name: '심심이',      icon: 'ai/simsimi.png',     price: 40,       cps: 1.2, miss: 0.45, tag: '대화는 잘함. 코딩은…' },
    { id: 'human',   name: '사람',        icon: 'ai/human.svg',       price: 120,       cps: 2.0, miss: 0.15, tag: '동아리 후배. 피자 사주면 일함' },
    { id: 'zeta',    name: '제타',        icon: 'ai/zeta.ico',        price: 350,      cps: 2.6, miss: 0.30, tag: '자꾸 롤플레이를 시작함' },
    { id: 'llama',   name: '라마',        icon: 'ai/meta.svg',        price: 1000,      cps: 3.2, miss: 0.18, tag: '내 컴퓨터에서 돌아감. 팬 소리 주의' },
    { id: 'grok',    name: '그록',        icon: 'ai/x.svg',           price: 6000,     cps: 4.5, miss: 0.22, tag: '빠른데 주석에 드립을 침' },
    { id: 'deepseek',name: '딥시크',      icon: 'ai/deepseek.svg',    price: 15000,     cps: 5.5, miss: 0.12, tag: '가성비' },
    { id: 'gemini',  name: '제미나이',    icon: 'ai/googlegemini.svg',price: 50000,    cps: 7,   miss: 0.10, tag: '구글 검색도 같이 해 줌' },
    { id: 'gpt',     name: 'ChatGPT',     icon: 'ai/openai.svg',      price: 150000,    cps: 8.5, miss: 0.08, tag: '"좋은 질문이에요!"' },
    { id: 'copilot', name: '코파일럿',    icon: 'ai/githubcopilot.svg',price: 500000,  cps: 10,  miss: 0.07, tag: 'Tab 키 누르는 맛' },
    { id: 'claude',  name: '클로드',      icon: 'ai/claude.svg',      price: 1500000,   cps: 12,  miss: 0.04, tag: '말이 좀 김' },
  ];

  // 확률 뚫기 이펙트가 나오는 성공 확률 (이하)
  const LUCKY_P = 20;
  // AI 안경: 시험에서 AI가 대신 쳐 줌. 매초 적발 확률, 적발되면 안경 1개 잃음
  // 가격 = 이번 판에서 도달한 가장 높은 언어의 강화 비용 절반 (최소 20원)
  const GLASSES = { cps: 6, blockSec: 1.2, catchChar: 0.03, catchBlock: 0.08, price: (bestLvl) => Math.max(20, Math.round(enhanceCost(bestLvl) * 0.5)) };

  // 초소형 카메라: 안경보다 덜 걸리고 조금 빠름. 테크트리로 해금. 가격은 안경의 2배
  const CAMERA = { cps: 8, blockSec: 0.9, catchChar: 0.015, catchBlock: 0.04, price: (bestLvl) => GLASSES.price(bestLvl) * 2 };
  // 스킵권: 숙달된 언어부터 시작. 값 = 01부터 그 언어까지 평균 강화비 (예전 '숙달 언어부터 시작'과 같은 값)
  const skipPrice = (lvl) => jumpCost(0, lvl);

  // 가질 수 있는 돈의 최대치: 졸업 횟수로 늘어남. 1000만 → 2500만 → 5000만 → 1억 → 2.5억 → 5억 → 10억 …
  const moneyCap = (grads) => [1, 2.5, 5][grads % 3] * Math.pow(10, 7 + Math.floor(grads / 3));
  // 지갑(학점 상점): 돈을 넣어 두면 졸업할 때 다음 판 시작 돈으로 받음. 넣은 돈은 못 뺌
  const BANK_CAPS = [0, 1e6, 5e6, 2e7, 1e8, 5e8];

  // ---------- 졸업 (환생) ----------
  // 처음엔 +16까지만. 졸업 횟수 1, 5, 8, 15번째에 다음 언어가 하나씩 열림
  const GRAD_LVL = 16;
  const LANG_UNLOCK = [1, 5, 8, 15];
  // 학점 = 3 + 5 × log10(1 + 번 돈 / 10만): 적게 벌어도 꽤 받고, 많이 벌수록 덜 늘어남
  // 100만 → 8, 1000만 → 13, 1억 → 18, 10억 → 23
  const creditsFor = (earned) => 3 + Math.floor(5 * Math.log10(1 + Math.max(0, earned) / 100000));
  const TITLES = [[0, '신입생'], [1, '졸업생'], [2, '주니어 개발자'], [3, '시니어 개발자'], [5, '테크 리드'], [8, 'CTO']];

  // 학점 상점 1: 능력치 (자유 구매). costs[n] = n+1레벨로 올리는 값
  const UPGRADES = [
    { id: 'bank', name: '지갑', icon: 'wallet', color: '#d7ba7d', costs: [5, 10, 18, 28, 40], desc: (n) => '용량 ' + ['0원', '100만원', '500만원', '2000만원', '1억원', '5억원'][n] },
    { id: 'luck',  name: '성공 확률',   icon: 'sparkle',     color: '#23d18b', costs: [2, 4, 6, 8, 10], desc: (n) => `+${n}%` },
    { id: 'safe',  name: '파괴 감소',   icon: 'shield',      color: '#f14c4c', costs: [2, 4, 6, 8, 10], desc: (n) => `파괴 확률 −${n * 10}%` },
    { id: 'slots', name: '보관함',      icon: 'database',    color: '#3b8eea', costs: [3, 6, 9],        desc: (n) => `+${n}칸` },
    { id: 'work',  name: '직접 작업',   icon: 'edit',        color: '#4ec9b0', costs: [1, 2, 3, 4],     desc: (n) => `수입 +${n * 25}%` },
    { id: 'aispd', name: 'AI 속도',     icon: 'dashboard',   color: '#c586c0', costs: [1, 2, 3, 4, 5],  desc: (n) => `+${n * 10}%` },
    { id: 'libslot', name: '라이브러리 칸', icon: 'library', color: '#4fc1ff', costs: [4, 7, 10], desc: (n) => `장착 ${3 + n}칸` },
    { id: 'exam',  name: '시험 시간',   icon: 'watch',       color: '#ce9178', costs: [1, 2, 3],        desc: (n) => `+${n * 15}%` },
  ];

  // 학점 상점 2: 테크트리 (새 기능). 분야(lane)별로 따로 감. r/c = 분야 안의 줄/칸, span = 두 칸 가운데
  const LANES = [
    { id: 'forge', name: '강화',    icon: 'flame',  color: '#e8a33d' },
    { id: 'ai',    name: 'AI 진화', icon: 'hubot',  color: '#c586c0' },
    { id: 'item',  name: '아이템',  icon: 'package', color: '#4ec9b0' },
  ];
  const TECH = [
    { id: 'macro',       lane: 'forge', r: 0, c: 0, span: true, name: '자동 강화',  icon: 'debug-rerun',      cost: 3,  need: [],                         desc: '목표까지 알아서 강화' },
    { id: 'forge2',      lane: 'forge', r: 1, c: 0, name: '강화창 +1',  icon: 'split-horizontal', cost: 6,  need: ['macro'],                  desc: '두 언어를 따로 강화' },
    { id: 'synth',       lane: 'forge', r: 1, c: 1, name: '언어 합성',  icon: 'merge',            cost: 5,  need: ['macro'],                  desc: '같은 언어 3개 → 다음 단계 1개' },
    { id: 'evo_simsimi', lane: 'ai',    r: 0, c: 0, name: '심심이 진화', icon: 'flame',           cost: 2,  need: [],                         desc: '심심이(매운맛)' },
    { id: 'evo_human',   lane: 'ai',    r: 0, c: 1, name: '사람 진화',  icon: 'person',           cost: 3,  need: [],                         desc: '프로그래머' },
    { id: 'evo_zeta',    lane: 'ai',    r: 1, c: 0, name: '제타 진화',  icon: 'zap',              cost: 5,  need: ['evo_simsimi'],            desc: '제타(언리밋)' },
    { id: 'evo_copilot', lane: 'ai',    r: 1, c: 1, name: '코파일럿 진화', icon: 'copilot',     cost: 4,  need: ['evo_human'],              desc: '강화창에 장착' },
    { id: 'evo_claude',  lane: 'ai',    r: 2, c: 0, span: true, name: '클로드 진화', icon: 'hubot', cost: 10, need: ['evo_zeta', 'evo_copilot'], desc: '모델 선택 · 토큰' },
    { id: 'camera',      lane: 'item',  r: 0, c: 0, name: '초소형 카메라', icon: 'device-camera', cost: 3, need: [],                desc: '안경보다 덜 걸리고 빠름' },
    { id: 'hidden',      lane: 'end',   r: 0, c: 0, name: '???',        icon: 'question',         cost: 15, need: ['forge2', 'synth', 'evo_claude'], desc: '준비 중', soon: true },
  ];

  // 합성 성공 확률 = 그 단계 강화 성공 확률 + 20% (최대 95%)
  const synthChance = (i) => Math.min(95, LV[i].p + 20);

  // 진화 AI (테크트리로 해금). 가격은 모두 클로드급
  const EVOS = [
    { id: 'simsimi_hot', base: 'simsimi', unlock: 'evo_simsimi', name: '심심이(매운맛)', icon: 'ai/simsimi.png', price: 1200000,
      cps: 0, miss: 0, boost: 0.3, tag: '"야 아직도 안 끝났어?" 코딩은 안 하고 같은 컴퓨터 AI들을 독촉함',
      stat: '자기는 일 안 함 · 같은 컴퓨터의 다른 AI 속도 +30%씩' },
    { id: 'programmer', base: 'human', unlock: 'evo_human', name: '프로그래머', icon: 'ai/human.svg', price: 1500000,
      cps: 4, miss: 0.05, masterCps: 16, masterMiss: 0.01, masterMult: 2, awake: [60, 120],
      tag: '숙달된 언어에서는 괴물. 대신 가끔 야근 피로로 졸아요',
      stat: '숙달된 언어: 16타/초 · 실수 1% · 수입 ×2 / 그 외: 4타/초 · 1~2분마다 졸음' },
    { id: 'zeta_x', base: 'zeta', unlock: 'evo_zeta', name: '제타(언리밋)', icon: 'ai/zeta.ico', price: 1500000,
      cps: 40, miss: 0.55, banChance: 0.1, banSec: 15, tag: '필터를 풀었더니 손이 안 보일 만큼 빠름. 대신 규정 위반 투성이',
      stat: '속도 40타/초 · 규정 위반 55% · 가끔 계정 정지 15초' },
    { id: 'copilot_x', base: 'copilot', unlock: 'evo_copilot', name: '코파일럿(에이전트)', icon: 'ai/githubcopilot.svg', price: 1000000,
      cps: 10, miss: 0.05, forge: true, tag: '강화창에 장착해서 지금 떠 있는 언어로 일해요',
      stat: '강화창에 장착 · 10타/초 · 실수 5% · 강화창 수만큼만 고용' },
    { id: 'claude_x', base: 'claude', unlock: 'evo_claude', name: '클로드(모델 선택)', icon: 'ai/claude.svg', price: 2000000,
      tag: '모델을 고를 수 있어요. 좋은 모델일수록 토큰을 많이 먹고 조금 느려요',
      stat: '소넷 / 오퍼스 / 페이블 · 토큰 필요' },
  ];
  // 클로드 모델: tok = 글자 1개당 토큰, mult = 수입 배수
  const CLAUDE_MODELS = {
    sonnet: { name: '소넷',   cps: 14, miss: 0.02,  mult: 1.5, tok: 1 },
    opus:   { name: '오퍼스', cps: 11, miss: 0.005, mult: 4,   tok: 3 },
    fable:  { name: '페이블', cps: 8,  miss: 0,     mult: 10,  tok: 8 },
  };
  // 토큰 1만 개 가격 = 이번 판에서 도달한 가장 높은 언어의 코드 1개 수입 × 130 (최소 1000원)
  const tokenPackPrice = (bestLvl) => Math.max(1000, Math.round(typeReward(bestLvl) * 130));

  // ---------- 라이브러리 (부적) ----------
  // 열리는 조건: 졸업 3번
  const LIB_UNLOCK = { grads: 3 };
  const LIB_SLOTS = 3;                 // 처음 장착 칸 (학점 상점 '라이브러리 칸'으로 +3까지)
  const LIB_DRAW = { one: 2, ten: 18 }; // 뽑기 값 (학점)
  const LIB_MAX = 5;                   // 같은 걸 또 뽑으면 레벨업, 최대 5
  const RARITY = {
    common: { name: '일반', color: '#9d9d9d', rate: 65 },
    rare:   { name: '희귀', color: '#3b8eea', rate: 28 },
    legend: { name: '전설', color: '#e5c07b', rate: 7 },
  };
  // v = 레벨 1개당 효과
  const LIBS = [
    { id: 'numpy',      name: 'NumPy',      icon: 'numpy',      rar: 'common', v: 0.10, desc: (x) => `직접 작업 수입 +${pc(x)}` },
    { id: 'lodash',     name: 'lodash',     icon: 'lodash',     rar: 'common', v: 0.04, desc: (x) => `강화 비용 −${pc(x)}` },
    { id: 'pandas',     name: 'pandas',     icon: 'pandas',     rar: 'common', v: 0.10, desc: (x) => `판매가 +${pc(x)}` },
    { id: 'requests',   name: 'requests',   icon: 'python',     rar: 'common', v: 0.10, desc: (x) => `꺼져 있을 때 AI 수입 +${pc(x)}` },
    { id: 'babel',      name: 'Babel',      icon: 'babel',      rar: 'common', v: 0.30, desc: (x) => `엔트리·스크래치 수입 +${pc(x)}` },
    { id: 'react',      name: 'React',      icon: 'react',      rar: 'rare',   v: 0.06, desc: (x) => `AI 속도 +${pc(x)}` },
    { id: 'jquery',     name: 'jQuery',     icon: 'jquery',     rar: 'rare',   v: 0.06, desc: (x) => `파괴 확률 −${pc(x)}` },
    { id: 'express',    name: 'Express',    icon: 'express',    rar: 'rare',   v: 0.10, desc: (x) => `시험 시간 +${pc(x)}` },
    { id: 'docker',     name: 'Docker',     icon: 'docker',     rar: 'rare',   v: 0.10, desc: (x) => `git 백업 비용 −${pc(x)}` },
    { id: 'selenium',   name: 'Selenium',   icon: 'selenium',   rar: 'rare',   v: 0.08, desc: (x) => `안경·카메라 적발 −${pc(x)}` },
    { id: 'tensorflow', name: 'TensorFlow', icon: 'tensorflow', rar: 'legend', v: 0.10, desc: (x) => `AI 실수 −${pc(x)}` },
    { id: 'redux',      name: 'Redux',      icon: 'redux',      rar: 'legend', v: 1,    desc: (x) => `강화 실패할 때마다 다음 성공 확률 +${x}% (성공하면 초기화)` },
    { id: 'leftpad',    name: 'left-pad',   icon: 'npm',        rar: 'legend', v: 3,    desc: (x) => `20% 이하를 뚫으면 강화 비용 ×${x} 보너스` },
  ];
  function pc(x) { return Math.round(x * 100) + '%'; }

  // 무료 스킵: +N까지 스킵권 없이 무제한
  const FSKIP_COST = [2, 3, 4, 6, 8];
  for (let n = 1; n <= 5; n++) TECH.push({ id: 'fskip' + n, lane: 'item', r: n - 1, c: 1, name: '무료 스킵 +' + n, icon: 'debug-step-over', cost: FSKIP_COST[n - 1], need: n > 1 ? ['fskip' + (n - 1)] : [], desc: '+' + n + '까지 공짜·무제한' });

  const api = { moneyCap, BANK_CAPS, CAMERA, skipPrice, LIB_UNLOCK, LIB_SLOTS, LIB_DRAW, LIB_MAX, RARITY, LIBS, HAND_MULT, GRAD_LVL, LANG_UNLOCK, LANES, creditsFor, TITLES, UPGRADES, TECH, synthChance, EVOS, CLAUDE_MODELS, tokenPackPrice, LUCKY_P, GLASSES, LV, START_MONEY, sellPrice, enhanceCost, backupCost, typeReward, cumCost, jumpCost, MASTER_MULT, EXAM_FEE, EXAM_COUNT, EXAM_CPS, EXAM_BLOCK_SEC, EXAM_SLACK, SLOTS_TIERS, AIS };
  if (typeof module !== 'undefined') module.exports = api; else root.BAL = api;
})(this);
