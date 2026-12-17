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
    { name: '똥컴',         slots: 3,  price: 0 },
    { name: '중고 사무용 데스크탑',  slots: 5,  price: 800 },
    { name: '조립 데스크탑',         slots: 8,  price: 20000 },
    { name: '맥북 프로',             slots: 11, price: 400000 },
    { name: '학교 서버실',           slots: 15, price: 8000000 },
    { name: '슈퍼컴퓨터',            slots: 20, price: 150000000 },
  ];

  // 고용상점. cps = 초당 타자 수, miss = 코드를 망칠 확률
  // mult = 작업 퀄리티(돈 배율): 같은 코드를 내가 직접 쳤을 때(기본) 받는 돈의 몇 배를 받는지
  // 개성: 그록·코파일럿은 빠름, 딥시크·ChatGPT는 실수 적음, 클로드는 느린 대신 퀄리티 최고
  const AIS = [
    { id: 'simsimi', name: '심심이',      icon: 'ai/simsimi.png',     price: 40,      cps: 1.2, miss: 0.45, mult: 0.4,  tag: '대화는 잘함. 코딩은…' },
    { id: 'human',   name: '사람',        icon: 'ai/human.svg',       price: 120,     cps: 2.0, miss: 0.15, mult: 0.5,  tag: '동아리 후배. 피자 사주면 일함' },
    { id: 'zeta',    name: '제타',        icon: 'ai/zeta.ico',        price: 350,     cps: 2.6, miss: 0.30, mult: 0.6,  tag: '자꾸 롤플레이를 시작함' },
    { id: 'llama',   name: '라마',        icon: 'ai/meta.svg',        price: 1000,    cps: 3.2, miss: 0.18, mult: 0.7,  tag: '내 컴퓨터에서 돌아감. 팬 소리 주의' },
    { id: 'grok',    name: '그록',        icon: 'ai/x.svg',           price: 6000,    cps: 5.0, miss: 0.25, mult: 0.75, tag: '빠른데 주석에 드립을 침' },
    { id: 'deepseek',name: '딥시크',      icon: 'ai/deepseek.svg',    price: 15000,   cps: 4.5, miss: 0.06, mult: 0.8,  tag: '가성비. 실수가 거의 없음' },
    { id: 'gemini',  name: '제미나이',    icon: 'ai/googlegemini.svg',price: 50000,   cps: 6,   miss: 0.10, mult: 1.05, tag: '구글 검색도 같이 해 줌' },
    { id: 'gpt',     name: 'ChatGPT',     icon: 'ai/openai.svg',      price: 150000,  cps: 7,   miss: 0.06, mult: 1.25, tag: '"좋은 질문이에요!"' },
    { id: 'copilot', name: '코파일럿',    icon: 'ai/githubcopilot.svg',price: 500000, cps: 11,  miss: 0.08, mult: 1.2,  tag: 'Tab 키 누르는 맛. 제일 빠름' },
    { id: 'claude',  name: '클로드',      icon: 'ai/claude.svg',      price: 1500000, cps: 8,   miss: 0.03, mult: 1.8,  tag: '말이 좀 김. 대신 코드 퀄리티 최고' },
  ];

  // 확률 뚫기 이펙트가 나오는 성공 확률 (이하)
  const LUCKY_P = 20;
  // AI 안경: 시험에서 AI가 대신 쳐 줌. 매초 적발 확률, 적발되면 안경 1개 잃음
  // 가격 = 이번 판에서 도달한 가장 높은 언어의 강화 비용 절반 (최소 20원)
  const GLASSES = { cps: 6, blockSec: 1.2, catchChar: 0.07, catchBlock: 0.08, price: (bestLvl) => Math.max(20, Math.round(enhanceCost(bestLvl) * 0.5)) };

  // 초소형 카메라: 안경보다 덜 걸리고 조금 빠름. 테크트리로 해금. 가격은 안경의 2배
  const CAMERA = { cps: 8, blockSec: 0.9, catchChar: 0.015, catchBlock: 0.04, price: (bestLvl) => GLASSES.price(bestLvl) * 2 };
  // 스킵권: 숙달된 언어부터 시작. 값 = 01부터 그 언어까지 평균 강화비 (예전 '숙달 언어부터 시작'과 같은 값)
  const skipPrice = (lvl) => jumpCost(0, lvl);


  // 처음 갈 수 있는 마지막 단계(최고 언어). 그 뒤 언어는 업적으로 열림
  const BASE_TOP = 16;
  // 시작 언어까지 촤르륵 올라가는 연출 시간(ms)
  const CLIMB_MS = 1200;

  // ---------- 핵심기술 (회사 시스템) ----------
  // 하스켈(lvl)에 처음 도착하면 개발권을 살 수 있음. 개발권 값 = 하스켈 보관본 1개 (새 언어가 열려도 고정)
  // 연구: 비용 = 하스켈 강화 비용 × costMult. 성공 p%, 파괴 d%(개발권 사라짐), 나머지 실패(다시 도전)
  // grade = 개발권을 만든 언어별 연구 성공 시 핵심기술 수 (사용자 지정: 하스켈 1 · 브레인퍽·엄랭 2 · 혀엉 3 · 한국어 4)
  const LAB = { lvl: 16, p: 25, d: 15, costMult: 2, grade: { 16: 1, 17: 2, 18: 2, 19: 3, 20: 4 } };
// 회사 매각: 받는 시드 = 핵심기술 수² × 시드 비율
const SEED_RATIO = [1, 1.5, 2, 3];
  // 핵심기술 보유 한도 (시드 상점 '기술 보유 한도' 단계별)
  const CORE_CAP = [1, 2, 4, 8, 16];
  // ---------- 시드 상점 (회사를 바꿔도 남는 영구 강화). vals[레벨], costs[레벨 → 다음] ----------
  // 한도(cap)·고용비(hire)만 끝이 있고 나머지는 레벨 제한 없음. val(레벨) = 효과, cost(레벨) = 다음 레벨 값 (null이면 최대)
  const geo = (a, r) => (n) => Math.round(a * Math.pow(r, n));
  const SEED_UP = [
    { id: 'cap',   name: '핵심기술 한도', icon: 'processor', color: '#4fc1ff', max: 4, val: n => CORE_CAP[n], cost: n => [1, 2, 8, 32][n], fmt: v => v + '개', rec: true, desc: '회사당 핵심기술 최대 수' },
    { id: 'ratio', name: '시드 비율',     icon: 'two-coins', color: '#8fd16a', max: Infinity, val: n => 1 + 0.5 * n, cost: geo(2, 5),   fmt: v => '×' + v, desc: '시드 = 핵심기술² × 비율' },
    { id: 'hand', diff: 1,  name: '손 수입',       icon: 'keyboard',  color: '#ce9178', max: Infinity, val: n => Math.pow(2, n), cost: geo(1, 4), fmt: v => '×' + fmtBig(v), desc: '직접 작업 수입' },
    { id: 'aispd', name: 'AI 속도',       icon: 'copilot',   color: '#c586c0', max: Infinity, val: n => Math.pow(1.5, n), cost: geo(2, 3.5), fmt: v => '×' + fmtBig(v), desc: 'AI 타자 속도' },
    { id: 'aitrain', name: 'AI 연수원', icon: 'mortar-board', color: '#9cdcfe', max: 5, val: n => 2 * n, cost: n => [2, 6, 20, 60, 200][n], fmt: v => v ? '스탯 ' + v + '번 유지' : '없음', desc: '매각해도 AI마다 먼저 찍은 스탯 유지' },
    { id: 'hire',  name: 'AI 고용비 할인', icon: 'tag',      color: '#e5c07b', max: 5, val: n => 15 * n, cost: n => [1, 5, 20, 80, 300][n], fmt: v => v ? '-' + v + '%' : '없음', desc: '고용상점 AI 가격' },
  ];
  // 시드 상점 숫자 보기 좋게 (×1.5, ×2.25, ×11.4, ×1,024)
  function fmtBig(v) { return v >= 100 ? Math.round(v).toLocaleString('ko-KR') : String(Math.round(v * 100) / 100); }
  const SEED_START_OLD = [3, 12, 50];   // 예전 '시작 언어' 값 (돌려줄 시드 계산용)

  // ---------- 업적: 진행(prog) · 해커(hack, 별 stars) · 히든(hidden) · 새 경험(exp) ----------
  // 순서와 상관없이 조건을 채우면 달성. 화면엔 종류마다 '달성한 것 중 가장 뒤 + 1칸'까지만 이름 공개
  // 진행 업적 보상은 다음 회사부터 적용
  const P = (id, name, cond, gain, x) => Object.assign({ id, kind: 'prog', name, cond, reward: gain.join(' · '), gain }, x);
  const H = (id, name, cond, stars) => ({ id, kind: 'hack', name, cond, stars, reward: '★' + stars, gain: ['해커 스타 ★' + stars] });
  // 보상 없는 진행 업적: 처음 해 보는 일 (지도에선 같은 크기, 달성하면 작은 알림)
  const X = (id, name, cond) => ({ id, kind: 'prog', mini: true, name, cond, reward: '', gain: [] });
  const ACH = [
    P('tut',     '첫 출근',          '튜토리얼 끝내기',                ['사람 1명 데리고 시작']),
    P('cert',    '자격증',           '처음으로 숙달',                  ['HTML까지 숙달하고 시작']),
    P('go',      '중급 개발자',       'Go 도달',                        ['컴퓨터 등급 유지']),
    P('sale1',   '첫 매각',          '회사 처음 매각',                 ['새 언어 +17', '해커톤 1차 (3개)', '데이터센터']),
    P('sale2',   '중견 기업',         '회사 2번 매각',                  ['새 언어 +18']),
    P('sale3',   '대기업',           '회사 3번 매각',                  ['새 언어 +19']),
    P('sale4',   '말로 코딩',         '회사 4번 매각',                  ['새 언어 +20 (마지막)']),
    P('hack1',   '해커톤 첫 우승',    '해커톤 1개 우승',                ['클로드 1명 데리고 시작', '해커톤 2차 (3개)']),
    P('perf2',   '성과급',           '연구 성과 1단계 구매',   ['AI 안경 3개 들고 시작']),
    P('dc1',     '데이터센터 I',      '연산력 누적 1만',                ['연산력 채굴 영구 ×2']),
    P('dc2',     '데이터센터 II',     '연산력 누적 10만',               ['연산력 채굴 영구 ×4']),
    P('dc3',     '데이터센터 III',    '연산력 누적 100만',              ['연산력 채굴 영구 ×8']),
    P('gpu3',    '데이터센터 확장',   '한 회사에서 GPU 3개 구매',       ['시작 언어 +2단계']),
    P('hack3',   '해커톤 단골',       '해커톤 3번 우승',                ['숙달 전부 유지', '해커톤 3차 (2개)']),
    P('sec',     '보안 강화',         'git 백업 50번 사용',             ['무료 git 백업 3회 들고 시작']),
    P('gpu5',    '하이퍼스케일',      '한 회사에서 GPU 5종 전부',       ['보급형 GPU 1개 꽂고 시작']),
    P('perf4',   '대량 생산',         '연구 성과 3단계 구매',   ['시작 언어 +4단계']),
    P('lab30',   '연구소 확장',       '연구 30번 성공',                 ['연산력 500 들고 시작']),
    P('poly',    '언어 박사',         '모든 언어 숙달',                 ['최고 언어 스킵권 2장 들고 시작']),
    P('hackAll', '해커톤 정복',       '해커톤 전부 우승',               ['AI 전부 유지']),
    P('fast15',  '스피드 경영',       '15분 안에 매각',                 ['최고 언어 스킵권 1장 더 들고 시작']),
    P('mine50',  '데이터센터 이사',   '한 회사에서 연산력 50만 채굴',   ['매각해도 연산력 25% 남김']),
    P('ext10',   '추출 장인',         '한 회사에서 기술 추출 10번',     ['시작 언어 +6단계']),
    P('rack3',   '랙 이전',          'GPU 5종 전부 구매 3번',          ['GPU 1개 골라서 유지']),
    P('rack5',   '데이터센터 이전',   'GPU 5종 전부 구매 5번',          ['GPU 전부 유지']),
    P('tok10',   'AI 트레이너',       'AI 한 종류 스탯 10번 다 찍기',   ['스탯 잭팟 확률 2배']),
    P('skill10', '인사팀',           '스킬 10번 뽑기 (누적)',          ['스킬 1개 들고 시작']),
    P('legend',  '전설의 직원',       '전설 스킬 뽑기',                 ['스킬 뽑기 토큰 10개 → 7개']),
    P('myth',    '창업 신화',         '한국어 도달 + 저장함 200개',     ['다음 장 준비 중'], { soon: true, mini: true }),
    // 해커 업적: 어려움, 보상은 스타 (라이브러리 레벨업에 씀)
    H('kb1', '키보드 워리어 I',   '분당 250타',                        1),
    H('kb2', '키보드 워리어 II',  '분당 350타',                        2),
    H('kb3', '키보드 워리어 III', '분당 450타',                        4),
    H('nt1', '무오타 I',          '오타 없이 코드 50개 연속',          2),
    H('nt2', '무오타 II',         '오타 없이 코드 200개 연속',         4),
    H('st1', '연속 성공 I',       '강화 15번 연속 성공',               1),
    H('st2', '연속 성공 II',      '강화 30번 연속 성공',               3),
    H('low3', '저확률 사냥꾼',    '성공 25% 이하 3번 연속 성공',        4),
    H('nobk', '노 백업 하스켈',   'git 백업 없이 하스켈 도달 (한 회사)', 4),
    H('noboom', '무파괴 회사',    '파괴 0번으로 매각',                 5),
    H('phoenix', '불사조',        '하스켈 파괴 후 10분 안에 다시 하스켈', 2),
    H('sp1', '스피드런 I',        '10분 안에 매각',                    2),
    H('sp2', '스피드런 II',       '5분 안에 매각',                     4),
    H('sp3', '스피드런 III',      '2분 안에 매각',                     8),
    H('first30', '첫 회사 30분 컷', '첫 회사를 30분 안에 매각',         5),
    H('bare', '맨손 경영',        'AI 없이 매각',                      5),
    H('cheap', '짠돌이',          '컴퓨터 안 사고 매각',               4),
    H('mini', '미니멀리스트',     '언어 보관 5번 이하로 매각',         3),
    H('nogpu', '노 GPU',          'GPU 없이 핵심기술 8개로 매각',      4),
    H('barehack', '맨몸 해커톤',  '라이브러리 없이 해커톤 우승',       3),
    H('lab3', '연구 대박',        '연구 3번 연속 성공',                3),
    H('lab100', '연구 장인',      '연구 100번 성공',                   3),
    H('boom4', '기술 폭발',       '연구 한 번에 핵심기술 4개 이상',    2),
    H('rich1', '억만장자',        '돈 1억',                            1),
    H('rich2', '조만장자',        '돈 1조',                            3),
    H('collect', '언어 수집가',   '모든 언어 보관',                    2),
    H('dream', '드림팀',          'AI 종류 전부 고용',                 2),
    H('ace5', '만점 연속',        '시험 만점 5번 연속',                3),
    H('jack3', '잭팟 연타',       '스탯 잭팟 3번 연속',                3),
    H('elite', '정예 부대',       '한 회사에서 AI 3종류 스탯 10번 다 찍기', 4),
    H('gold5', '금메달 수집가',  '해커톤 금메달 5개',                 3),
    H('hackfast', '해커톤 완벽',  '제한 시간 절반 안에 해커톤 우승',   3),
    // 히든: 달성 전엔 ???, 보상은 꾸미기
    { id: 'unlucky', kind: 'hidden', name: '불운의 개발자', cond: '하스켈 3번 연속 파괴', reward: '칭호: 불운의 개발자', gain: ['칭호: 불운의 개발자'] },
    { id: 'simlove', kind: 'hidden', name: '심심이 사랑',   cond: '심심이만 고용하고 매각', reward: '심심이 왕관', gain: ['심심이 왕관'] },
    { id: 'ace10',   kind: 'hidden', name: '만점 장인',     cond: '시험 만점 10번',        reward: '배경 화면: 별이 빛나는 밤', gain: ['배경 화면: 별이 빛나는 밤'] },
    // 새 경험: 보상 없음, 처음 해 보는 일마다
    X('e_boom', 'Segmentation fault', '첫 파괴'),
    X('e_hire', '페어 프로그래밍', '첫 AI 고용'),
    X('e_exam', '코딩 테스트', '첫 시험 응시'),
    X('e_bk', 'git commit -m "wip"', '첫 git 백업'),
    X('e_glass', '오픈북 시험', '첫 AI 안경'),
    X('e_caught', '부정행위 감지됨', '첫 안경 적발'),
    X('e_labfail', 'It works on my machine', '첫 연구 실패'),
    X('e_vault', 'Ctrl+S', '첫 저장'),
    X('e_desk', 'C:\\Users\\Desktop', '바탕화면 첫 방문'),
    X('e_seed', '시리즈 A', '시드 첫 구매'),
    X('e_co2', 'v2.0 출시', '두 번째 회사 세우기'),
    X('e_gpu', 'RTX ON', '첫 GPU'),
    X('e_full', '전기 요금 고지서', '첫 풀가동'),
    X('e_ext', '리버스 엔지니어링', '첫 기술 추출'),
    X('e_hack', '무박 2일', '첫 해커톤 참가'),
    X('e_lib', 'npm install', '라이브러리 첫 장착'),
    X('e_macro', 'while (true)', '강화 매크로 첫 사용'),
    X('e_union', 'git merge', '첫 언어 연립'),
    X('e_tok', '프롬프트 엔지니어링', 'AI에게 토큰 첫 사용'),
    X('e_skill', '인사 발령', '스킬 첫 뽑기'),
  ];
  const ACH_KINDS = [
    { k: 'prog',   name: '진행',    icon: 'trophy-cup', color: '#e5c07b' },
    { k: 'hack',   name: '해커',    icon: 'star-full',  color: '#c0c6cf' },
    { k: 'hidden', name: '히든',    icon: 'question',   color: '#c586c0' },
  ];
  // 진행 업적 지도 순서: 튜토리얼 → 첫 회사 → 첫 매각 뒤 처음 해 보는 것 → 회사를 거듭하며 (실제 플레이 순서)
  const PROG_ORDER = ['tut', 'e_boom', 'e_bk', 'e_hire', 'e_exam', 'cert', 'e_glass', 'e_caught',
    'go', 'e_tok', 'e_skill', 'e_labfail', 'e_vault', 'sale1', 'e_desk', 'e_seed', 'e_co2', 'e_macro', 'e_gpu', 'gpu3',
    'e_full', 'perf2', 'dc1', 'e_hack', 'hack1', 'e_lib', 'tok10', 'sale2', 'skill10', 'e_union', 'e_ext', 'dc2', 'sale3',
    'sec', 'legend', 'sale4', 'hack3', 'gpu5', 'perf4', 'lab30', 'dc3', 'poly', 'hackAll', 'fast15', 'mine50', 'ext10', 'rack3',
    'rack5', 'myth'];
  ACH.sort((a, b) => (a.kind === 'prog' ? PROG_ORDER.indexOf(a.id) : 999) - (b.kind === 'prog' ? PROG_ORDER.indexOf(b.id) : 999));
  // 업적 예전 번호(v4.0~4.1) → 새 id
  const ACH_OLD = { 1: 'tut', 3: 'cert', 6: 'go', 9: 'sale1', 10: 'sale2', 11: 'sale3', 17: 'sale4' };
  // 진행 업적 '시작 언어' 보상 (가장 높은 것 하나)
  const ACH_START = [['ext10', 6], ['perf4', 4], ['gpu3', 2]];
  const DC_MULT = [['dc3', 8], ['dc2', 4], ['dc1', 2]];

  // ---------- 데이터센터 (첫 매각 뒤 회사에서 열림). 매각하면 연산력·GPU 초기화 ----------
  const DC = {
    rate: 1,            // 기본 채굴: 연산력/초
    gpuBoost: 0.2,      // GPU 1개당 채굴 +20%
    fullMult: 3,        // 풀가동 배수
    // 풀가동 전기세(원/초), 산 GPU 수 0~5개. 설계 초안은 50/250/1천/5천/2.5만/10만 → 시뮬로 낮춤 (GPU 살 때쯤 수입의 40~60%)
    bill: [30, 150, 600, 2000, 6000, 15000],
    // n번째 GPU 값: [최고 언어보다 몇 단계 아래, 보관본 개수] (하스켈 기준 자바 2 → C# 2 → Go 2 → 타입스크립트 2 → 하스켈 1)
    gpuCost: [[8, 2], [6, 2], [4, 2], [2, 2], [0, 1]],
    extract: { base: 300, mult: 2 },   // 기술 추출: 개발권 1장, 쓸 때마다 2배
    perf: [2000, 10000, 50000],        // 연구 성과: 연구 성공 시 핵심기술 +1 → +2 → +3 (개발권 등급에 더함)
    keepPower: 0.25,                   // 데이터센터 이사: 매각해도 25% 남김
  };
  const GPUS = [
    { id: 'basic',   name: '보급형 GPU',       color: '#8fd16a', desc: '강화 비용 −10%',                    v: 0.1 },
    { id: 'gaming',  name: '게이밍 GPU',       color: '#f14c4c', desc: '직접 작업 수입 +50%',               v: 0.5 },
    { id: 'ws',      name: '워크스테이션 GPU', color: '#3b8eea', desc: 'AI 속도 +30%',                      v: 0.3 },
    { id: 'accel',   name: 'AI 가속기',        color: '#c586c0', desc: '연구 성공 확률 +10%p',              v: 10 },
    { id: 'quantum', name: '양자 코프로세서',  color: '#4fc1ff', desc: '연구 성공 시 25% 확률로 핵심기술 +1', v: 0.25 },
  ];
  // ---------- 해커톤: 규칙이 붙은 임시 회사. 시드 없음, 클리어하면 영구 보상. need = 열어 주는 진행 업적 ----------
  const HACK_NEED = { sale1: '첫 매각', hack1: '해커톤 첫 우승', hack3: '해커톤 단골', gacha: '해커 스타 뽑기' };
  // 난이도 → 라이브러리 등급. up[n] = Lv n → n+1 에 드는 해커 스타 (등급이 높을수록 조금 비쌈)
  const HACK_DIFF = {
    1: { name: '쉬움',   rar: '노멀', color: '#89d185', up: [0, 1, 2, 3, 5] },
    2: { name: '보통',   rar: '레어', color: '#4fc1ff', up: [0, 1, 2, 3, 5] },
    3: { name: '어려움', rar: '에픽', color: '#c586c0', up: [0, 2, 3, 5, 8] },
  };
  // 해커 스타 뽑기: 아직 안 열린 '뽑기' 해커톤 중 하나가 열림. 뽑을 때마다 비싸짐
  const HACK_GACHA = { base: 4, step: 2 };
  const HACKS = [
    { id: 'hand',     name: '손코딩 대회',   need: 'sale1', icon: 'keyboard',       color: '#ce9178', rule: 'AI 금지 · 오타 없이 연속으로 치면 콤보 (수입 최대 ×3)',                  goal: { lvl: 12 },  lib: 'vim', reward: '라이브러리 Vim', gain: ['라이브러리 Vim Lv1'] },
    { id: 'potato', diff: 1,   name: '똥컴', need: 'sale1',             color: '#3b8eea', rule: '보관함 3칸 · 가끔 "응답 없음" → 발로 차서(연타) 깨우기', icon: 'hx:desktop_computer',     goal: { lvl: 12 },  lib: 'lite', reward: '라이브러리 Lite', gain: ['라이브러리 Lite Lv1'] },
    { id: 'nobackup', diff: 2, name: '백업 없는 밤',  need: 'sale1', icon: 'git-commit',     color: '#f48771', rule: 'git 백업 금지 · 대신 USB 3개 (꽂아 두면 파괴 1번 막음)',                      goal: { lvl: 14 },  lib: 'undo', reward: '라이브러리 Undo', gain: ['라이브러리 Undo Lv1'] },
    { id: 'timer12', diff: 2,  name: '12시간 해커톤', need: 'hack1', icon: 'watch',          color: '#dcdcaa', rule: '제한 시간 12분 · 커피가 떨어지면 졸려서 화면이 흐려지고 성공 -15%p', limit: 720,          goal: { top: true }, lib: 'sprint', reward: '라이브러리 Sprint', gain: ['라이브러리 Sprint Lv1'] },
    { id: 'server', diff: 2,   name: '서버 다운',     need: 'hack1', icon: 'debug-disconnect', color: '#9cdcfe', rule: '직접 작업 금지 · 서버가 하나씩 꺼짐 → 클릭해서 재부팅 (꺼진 만큼 AI 수입↓)', goal: { lvl: 14 }, lib: 'daemon', reward: '라이브러리 Daemon', gain: ['라이브러리 Daemon Lv1'] },
    { id: 'bugbomb', diff: 3,  name: '버그 폭탄',     need: 'hack1', icon: 'bug',            color: '#f14c4c', rule: '버그가 기어 다님 · 버그 1마리마다 파괴 +3%p · 클릭해서 잡기',                       goal: { top: true }, lib: 'insure', reward: '라이브러리 Insurance', gain: ['라이브러리 Insurance Lv1'] },
    { id: 'nocheat', diff: 2,  name: '컨닝 금지',     need: 'hack3', icon: 'eye-closed',     color: '#c586c0', rule: '시험 중 감독관이 가끔 뒤돌아봄 · 볼 때 치면 시간 -5초 · AI 안경 금지',       goal: { pass: 5 },  lib: 'linter', reward: '라이브러리 Linter', gain: ['라이브러리 Linter Lv1'] },
    { id: 'race', diff: 3,     name: '기술 경쟁',     need: 'hack3', icon: 'beaker',         color: '#4fc1ff', rule: '연구가 타이밍 게임 · 바늘을 초록에 멈추면 확률 ×1.5, 밖이면 ×0.3 (한도 최소 2)', goal: { core: 2 }, lib: 'retry', reward: '라이브러리 Retry', gain: ['라이브러리 Retry Lv1'] },
    // ---- 새 요소가 나오는 해커톤 (그 해커톤에서만 보이는 것) ----
    { id: 'cat',    diff: 1, name: '사무실 고양이', need: 'hack1', icon: 'hx:cat',          color: '#e5c07b', rule: '고양이가 강화 버튼 위에 앉음 · 쓰다듬으면 비킴', goal: { lvl: 12 }, lib: 'catlib', reward: '라이브러리 고양이 집사', gain: ['라이브러리 고양이 집사 Lv1'] },
    { id: 'grumpy', diff: 2, name: '심술난 심심이', need: 'hack1', icon: 'hx:pouting_face', color: '#f14c4c', rule: '심심이 화가 다 차면 사고를 침 · 클릭해서 달래기', goal: { lvl: 14 }, lib: 'kindsim', reward: '라이브러리 친절한 심심이', gain: ['라이브러리 친절한 심심이 Lv1'] },
    { id: 'slot',   diff: 1, name: '슬롯머신 배포', need: 'hack3', icon: 'hx:slot_machine', color: '#e5c07b', rule: '강화 = 슬롯머신 · 화살표 2개면 성공, 3개면 2단계, 불꽃 2개면 파괴', goal: { lvl: 13 }, lib: 'casino', reward: '라이브러리 카지노', gain: ['라이브러리 카지노 Lv1'] },
    { id: 'heat',   diff: 2, name: '서버 과열',     need: 'hack3', icon: 'hx:fire',         color: '#ff8c42', rule: '강화할수록 서버가 뜨거워짐 · 뜨거울수록 성공↑ · 100도 넘으면 불', goal: { lvl: 14 }, lib: 'oclock', reward: '라이브러리 오버클럭', gain: ['라이브러리 오버클럭 Lv1'] },
    { id: 'hacker', diff: 3, name: '해킹 방어전',   need: 'hack3', icon: 'hx:ninja',        color: '#9cdcfe', rule: '해커 침입 · 명령어를 제한 시간 안에 쳐서 막기 · 못 막으면 털림', goal: { lvl: 16 }, lib: 'firewall', reward: '라이브러리 방화벽', gain: ['라이브러리 방화벽 Lv1'] },
    // ---- 해커 스타 뽑기로 여는 해커톤 ----
    { id: 'standup',  diff: 1, name: '스탠드업 미팅', need: 'gacha', icon: 'hx:spiral_calendar', color: '#dcdcaa', rule: '가끔 팀장 퀴즈 · 맞히면 보너스, 틀리면 AI 전원 10초 멈춤', goal: { lvl: 12 }, lib: 'minutes', reward: '라이브러리 회의록', gain: ['라이브러리 회의록 Lv1'] },
    { id: 'typo',     diff: 1, name: '오타 금지',     need: 'gacha', icon: 'hx:keyboard',        color: '#ce9178', rule: '직접 작업 중 오타 내면 그 코드 처음부터', goal: { lvl: 12 }, lib: 'autoc', reward: '라이브러리 Autocomplete', gain: ['라이브러리 Autocomplete Lv1'] },
    { id: 'outsrc',   diff: 2, name: '외주 마감',     need: 'gacha', icon: 'hx:briefcase',       color: '#4ec9b0', rule: '주문 카드가 옴 · 시간 안에 언어를 납품 · 놓치면 평판 -1, 0이면 실패', goal: { lvl: 14 }, lib: 'gig', reward: '라이브러리 외주 플랫폼', gain: ['라이브러리 외주 플랫폼 Lv1'] },
    { id: 'spaghetti', diff: 2, name: '스파게티 코드', need: 'gacha', icon: 'hx:spaghetti',      color: '#e5c07b', rule: '강화 성공하면 가끔 코드가 엉킴 · 줄 순서를 맞춰야 다음 강화', goal: { lvl: 14 }, lib: 'refactor', reward: '라이브러리 리팩터링', gain: ['라이브러리 리팩터링 Lv1'] },
    { id: 'chaos',    diff: 2, name: '랜덤 배포',     need: 'gacha', icon: 'hx:game_die',        color: '#c586c0', rule: '성공 확률이 계속 출렁임 (-20~+20%p) · 높을 때 눌러요', goal: { lvl: 14 }, lib: 'chaoslib', reward: '라이브러리 Chaos', gain: ['라이브러리 Chaos Lv1'] },
    { id: 'rival',    diff: 3, name: '경쟁사',       need: 'gacha', icon: 'hx:detective',       color: '#f14c4c', rule: '라이벌 회사보다 먼저 도착 · 라이벌은 AI를 빼 감 · 스팸으로 늦추기', goal: { lvl: 15 }, lib: 'spy', reward: '라이브러리 산업 스파이', gain: ['라이브러리 산업 스파이 Lv1'] },
    { id: 'blackout', diff: 3, name: '정전',         need: 'gacha', icon: 'hx:flashlight',      color: '#9cdcfe', rule: '가끔 정전 · 손전등만 보이고 AI 멈춤 · 대신 강화 성공 +15%p', goal: { lvl: 15 }, lib: 'ups', reward: '라이브러리 UPS 배터리', gain: ['라이브러리 UPS 배터리 Lv1'] },
  ];
  // ---------- 해커톤 라이브러리: 우승하면 Lv1. 바탕화면에서 최대 3개 장착, 해커 스타로 레벨업 ----------
  // Lv2~4는 Lv1과 Lv5 사이를 고르게
  const even = (a, b, d = 0) => [0, 1, 2, 3, 4].map(i => { const v = a + (b - a) * i / 4, k = Math.pow(10, d); return Math.round(v * k) / k; });
  const HLIBS = [
    { id: 'vim',     hack: 'hand',     name: 'Vim',       vals: even(2, 5, 2),  desc: v => '직접 친 코드 5개마다 1개 수입 ×' + v },
    { id: 'lite',    hack: 'potato',   name: 'Lite',      vals: even(2, 10),    desc: v => '보관함이 꽉 차 있으면 강화 성공 +' + v + '%p' },
    { id: 'undo',    hack: 'nobackup', name: 'Undo',      vals: even(20, 70),   desc: v => '파괴될 때 ' + v + '% 확률로 한 단계만 하락' },
    { id: 'sprint',  hack: 'timer12',  name: 'Sprint',    vals: even(2, 10),    desc: v => '회사 시작 후 ' + v + '분간 강화 비용 0' },
    { id: 'daemon',  hack: 'server',   name: 'Daemon',    vals: even(1.4, 3, 1), desc: v => '직접 안 칠 때 AI 수입 ×' + v },
    { id: 'insure',  hack: 'bugbomb',  name: 'Insurance', vals: even(20, 100),  desc: v => '파괴되면 판매가의 ' + v + '% 보험금' },
    { id: 'linter',  hack: 'nocheat',  name: 'Linter',    vals: even(20, 100),  desc: v => '시험 오타 ' + v + '% 자동 수정' },
    { id: 'catlib',  hack: 'cat',      name: '고양이 집사', vals: even(4, 2, 1), desc: v => v + '분마다 고양이가 강화창에서 낮잠 · 자는 동안 파괴 1번을 몸으로 막음' },
    { id: 'kindsim', hack: 'grumpy',   name: '친절한 심심이', vals: even(5, 2.5, 1), desc: v => '강화창 심심이가 ' + v + '분마다 선물 (돈·확률·백업 중 하나)' },
    { id: 'casino',  hack: 'slot',     name: '카지노',     vals: even(6, 3, 1), desc: v => v + '분마다 강화창에 공짜 슬롯 레버 · 파괴 없음' },
    { id: 'oclock',  hack: 'heat',     name: '오버클럭',   vals: even(8, 20),   desc: v => '강화할수록 서버 온도↑ · 뜨거울수록 성공 최대 +' + v + '%p · 넘치면 10초 식힘' },
    { id: 'firewall', hack: 'hacker',  name: '방화벽',     vals: even(6, 3, 1), desc: v => v + '분마다 해커 침입 · 명령어로 막으면 훔친 코드(최고 -2단계 언어) 획득' },
    { id: 'minutes', hack: 'standup',  name: '회의록',      vals: even(5, 2.5, 1), desc: v => v + '분마다 회의 퀴즈 · 맞히면 보너스 (틀려도 벌칙 없음)' },
    { id: 'autoc',   hack: 'typo',     name: 'Autocomplete', vals: even(3, 11),   desc: v => '직접 작업 코드 앞 ' + v + '글자 자동 입력' },
    { id: 'gig',     hack: 'outsrc',   name: '외주 플랫폼', vals: even(3, 6, 1),  desc: v => '3분마다 외주 주문 · 납품하면 판매가 ×' + v + ' (놓쳐도 벌칙 없음)' },
    { id: 'refactor', hack: 'spaghetti', name: '리팩터링',  vals: even(6, 3, 1),  desc: v => v + '분마다 스파게티 발견 · 풀면 다음 강화 확정 성공' },
    { id: 'chaoslib', hack: 'chaos',   name: 'Chaos',       vals: even(4, 12),    desc: v => '강화 성공 확률이 0~+' + v + '%p 사이로 출렁임' },
    { id: 'spy',     hack: 'rival',    name: '산업 스파이', vals: even(8, 4, 1),  desc: v => v + '분마다 기술 유출 현장 · 잡으면 개발권 1장' },
    { id: 'ups',     hack: 'blackout', name: 'UPS 배터리',  vals: even(10, 25),   desc: v => '4분마다 정전 · UPS 덕분에 멀쩡하고 15초간 강화 성공 +' + v + '%p' },
    { id: 'retry',   hack: 'race',     name: 'Retry',     vals: [5, 4, 4, 3, 2], cut: even(0, 50), desc: (v, lv) => '연구 ' + v + '번 연속 실패하면 다음은 확정 성공' + (lv > 1 ? ' · 연구비 -' + even(0, 50)[lv - 1] + '%' : '') },
  ];
  // ---------- AI 성장: 토큰으로 AI 종류마다 스탯 (회사마다 새로) + 토큰으로 스킬 뽑기 ----------
  // rolls = [오르는 %, 가중치]. 찍을 때마다 그 스탯의 다음 값이 다시 뽑힘. 15%는 잭팟 (노란색)
  // AI 토큰: 하나로 통일. 가격 = 지금 언어 강화비 × tokMult × (1 + tokStep × 산 개수)
  const AI_GROW = { max: 10, rolls: [[5, 55], [7, 25], [10, 13], [15, 7]], jack: 15, tokMult: 0.4, tokMin: 30, tokStep: 0.01, resetMult: 2, gacha: 10, gachaCheap: 7,
    stats: { spd: '속도', acc: '정확도', inc: '수입', tok: '토큰 수집' } };
  // AI별 [토큰 수집 % (코드 1개 완성할 때마다 쌓이는 양), 스탯 1번 찍는 데 드는 토큰]. 좋은 AI일수록 대체로 잘 모으고 스탯이 비쌈
  const AI_TOK = { simsimi: [2, 1], human: [3, 1], zeta: [6, 2], llama: [3, 2], grok: [5, 3], deepseek: [4, 3], gemini: [7, 4], gpt: [8, 5], copilot: [6, 6], claude: [10, 8],
    simsimi_hot: [5, 3], programmer: [9, 8], claude_x: [12, 9] };
  // 스킬: 내 컴퓨터에서 일하는 AI 자리에 붙임. rar 1 일반 · 2 희귀 · 3 전설
  const SKILL_RAR = { 1: { name: '일반', p: 70, color: '#c8c8c8' }, 2: { name: '희귀', p: 25, color: '#4fc1ff' }, 3: { name: '전설', p: 5, color: '#e5c07b' } };
  const SKILLS = [
    { id: 'fast',      rar: 1, name: '손이 빠름',     icon: 'zap',          desc: '속도 +20%' },
    { id: 'careful',   rar: 1, name: '꼼꼼함',       icon: 'check-all',    desc: '실수 -40%' },
    { id: 'money',     rar: 1, name: '돈 냄새',       icon: 'credit-card',  desc: '수입 +20%' },
    { id: 'coffee',    rar: 1, name: '커피 중독',     icon: 'coffee',       desc: '속도 +35% · 실수 +30%' },
    { id: 'night',     rar: 2, name: '야근체질',      icon: 'watch',        desc: '오래 일할수록 수입↑ (최대 +50%, 점점 느리게)' },
    { id: 'mood',      rar: 2, name: '분위기 메이커', icon: 'smiley',       desc: '양옆 자리 AI 속도 +15%' },
    { id: 'nerd',      rar: 2, name: '언어 덕후',     icon: 'book',         desc: '숙달한 언어에서 수입 +40%' },
    { id: 'collector', rar: 2, name: '토큰 수집가',   icon: 'gift',         desc: '토큰 수집 ×3' },
    { id: 'lucky',     rar: 3, name: '행운아',        icon: 'star-full',    desc: '코드 완성 시 8% 확률로 수입 ×10' },
    { id: 'genius',    rar: 3, name: '천재',          icon: 'lightbulb',    desc: '속도 +40% · 실수 -50% · 수입 +20%' },
    { id: 'midas',     rar: 3, name: '미다스의 손',   icon: 'symbol-event', desc: '수입 +60%' },
  ];
  const HLIB_UP = [0, 1, 2, 3, 5];   // HLIB_UP[n] = Lv n → Lv n+1 에 드는 해커 스타
  const HLIB_SLOTS = 3;
  const HLIB_IDLE = 5;               // Daemon: 마지막으로 직접 친 뒤 이 초가 지나면 '직접 안 침'
  // ---------- 사내 도구 자동화: 1초마다 확인해서 버튼 함수를 대신 부름 ----------
  const AUTO = { tick: 1, coDelay: 2500, coMin: [5, 10, 15, 20, 30], coN: [2, 4, 8, 16] };
  // ---------- 핵심기술 저장함: 누적 개수(n)마다 사내 도구 (매각해도 유지, 다음 회사부터 적용) ----------
  const VAULT_TOOLS = [
    { id: 'macro',    n: 1,   name: '강화 매크로',      icon: 'debug-rerun',      color: '#e8a33d', desc: '목표까지 알아서 강화' },
    { id: 'union',    n: 3,   name: '언어 연립',        icon: 'combine',          color: '#c586c0', desc: '같은 언어 2개 → 1칸 · AI 2명' },
    { id: 'resv',     n: 7,  name: '구매 예약',        icon: 'bookmark',         color: '#e5c07b', desc: '돈이 모이면 자동 구매' },
    { id: 'forge2',   n: 14,  name: '강화창 +1',        icon: 'split-horizontal', color: '#3b8eea', desc: '두 언어를 따로 강화' },
    { id: 'autosell', n: 25,  name: '자동 판매',        icon: 'credit-card',      color: '#8fd16a', desc: '보관함이 차면 낮은 언어 판매' },
    { id: 'autohire', n: 40,  name: '자동 고용',        icon: 'person-add',       color: '#9cdcfe', desc: 'AI 없는 칸에 자동 고용' },
    { id: 'macropre', n: 55,  name: '매크로 목표 예약', icon: 'pin',              color: '#e8a33d', desc: '지난 목표로 바로 시작' },
    { id: 'autoexam', n: 75, name: '자동 시험',        icon: 'mortar-board',     color: '#ce9178', desc: '3개 모이면 타이핑 없이 합격' },
    { id: 'autolab',  n: 100, name: '자동 연구',        icon: 'beaker',           color: '#4fc1ff', desc: '개발권·연구비 있으면 연구' },
    { id: 'autoco',   n: 140, name: '자동 매각',        icon: 'briefcase',        color: '#f14c4c', desc: '조건이 되면 저장·매각·새 회사' },
  ];
  const AI_SPEED = 1.2;   // 모든 AI 타자 속도 배수 (v4.5)
  const LANG_ACH = ['sale1', 'sale2', 'sale3', 'sale4'];   // 매각 1·2·3·4번째마다 최고 언어 +1 (+17 브레인퍽 → +20 한국어)

  // ---------- 예전 졸업 시스템 (꺼짐) ----------
  // 졸업·학점 상점·테크트리·라이브러리·진화 AI. 코드는 남겨 두고 LEGACY_GRAD로 끔 (나중에 보상으로 다시 쓸 것)
  const LEGACY_GRAD = false;
  const GRAD_LVL = BASE_TOP;
  const LANG_UNLOCK = [1, 5, 8, 15];
  // 학점 = 3 + 5 × log10(1 + 번 돈 / 10만): 적게 벌어도 꽤 받고, 많이 벌수록 덜 늘어남
  // 100만 → 8, 1000만 → 13, 1억 → 18, 10억 → 23
  const creditsFor = (earned) => 3 + Math.floor(5 * Math.log10(1 + Math.max(0, earned) / 100000));
  const TITLES = [[0, '신입생'], [1, '졸업생'], [2, '주니어 개발자'], [3, '시니어 개발자'], [5, '테크 리드'], [8, 'CTO']];

  // 학점 상점 1: 능력치 (자유 구매). costs[n] = n+1레벨로 올리는 값
  const UPGRADES = [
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
    { id: 'macro',       lane: 'forge', r: 0, c: 0, span: true, name: '강화 매크로',  icon: 'debug-rerun',      cost: 3,  need: [],                         desc: '목표까지 알아서 강화' },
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
    { id: 'simsimi_hot', base: 'simsimi', unlock: 'evo_simsimi', name: '심심이(매운맛)', icon: 'ai/simsimi.png', price: 30000,
      cps: 0, miss: 0, boost: 0.3, tag: '"야 아직도 안 끝났어?" 코딩은 안 하고 양옆 AI를 독촉함',
      stat: '자기는 일 안 함 · 보관함 양옆 칸 AI 속도 +30%' },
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

  const api = { AI_TOK, AI_GROW, SKILLS, SKILL_RAR, HACK_DIFF, HACK_GACHA, AI_SPEED, HLIBS, HLIB_UP, HLIB_SLOTS, HLIB_IDLE, AUTO, SEED_START_OLD, BASE_TOP, CLIMB_MS, VAULT_TOOLS, ACH_KINDS, ACH_OLD, ACH_START, DC_MULT, DC, GPUS, HACK_NEED, LEGACY_GRAD, LAB, CORE_CAP, SEED_RATIO, SEED_UP, ACH, LANG_ACH, HACKS, CAMERA, skipPrice, LIB_UNLOCK, LIB_SLOTS, LIB_DRAW, LIB_MAX, RARITY, LIBS, HAND_MULT, GRAD_LVL, LANG_UNLOCK, LANES, creditsFor, TITLES, UPGRADES, TECH, synthChance, EVOS, CLAUDE_MODELS, tokenPackPrice, LUCKY_P, GLASSES, LV, START_MONEY, sellPrice, enhanceCost, backupCost, typeReward, cumCost, jumpCost, MASTER_MULT, EXAM_FEE, EXAM_COUNT, EXAM_CPS, EXAM_BLOCK_SEC, EXAM_SLACK, SLOTS_TIERS, AIS };
  if (typeof module !== 'undefined') module.exports = api; else root.BAL = api;
})(this);
