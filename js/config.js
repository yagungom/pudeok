// ─────────────────────────────────────────────────────────────
//  푸덕! 새가 되어 설정 — 숫자만 바꿔서 규칙·난이도를 조절할 수 있어요
//  하늘 구간 5개(들판·바다·구름 위·노을 산·밤하늘)는 js/stages.js 에 있어요
// ─────────────────────────────────────────────────────────────

// 온라인 랭킹 (Supabase) — 와르르 캐치·뻥! 승부차기·딱! 홈런·꼼짝! 무궁화와 같은 프로젝트. 둘 다 비워두면 "우리 기기 기록"만 동작합니다.
// 키는 publishable(anon) 키: 원래 브라우저에 공개되는 값이고, 보안은 서버 쪽 RLS·검증 함수가 담당합니다.
// ⚠ service_role / secret 키는 절대 넣지 마세요. 처음 한 번 supabase/schema.sql 을 SQL Editor 에서 실행해야 켜집니다.
export const ONLINE = Object.freeze({
  SUPABASE_URL: 'https://hofykldrsauhmwepehnf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_JzCBAjrAhOgG9ZOqKhwz4Q_92R80GrW',
});

// 사람 인식 엔진·모델 (이 폴더에 같이 들어 있어 외부 서버를 부르지 않습니다)
export const PATHS = Object.freeze({
  BUNDLE: 'vendor/mediapipe/vision_bundle.mjs',
  WASM: 'vendor/mediapipe/wasm',
  SEG_MODEL: 'models/selfie_segmentation.tflite',
  POSE_MODELS: { full: 'models/pose_landmarker_full.task', lite: 'models/pose_landmarker_lite.task' },
});

// 카메라 모드 화면 (16:9 고정). 폰 모드는 폰 화면에 맞춰 늘어남 (짧은 쪽 = 720)
export const SCREEN = Object.freeze({ W: 1280, H: 720 });

// 카메라 속 사람을 화면 어디에 놓을지. 대기실은 크게, 나는 동안은 아래 가운데 작게 (하늘을 가리지 않게)
export const PERSON_VIEW = Object.freeze({ lobby: 0.9, fly: 0.46 });

export const MAX_PLAYERS = 2;   // 한 번에 나는 새 (카메라·폰 모두 1~2마리)
// 새 색. 왼쪽에 선 사람부터 차례로
export const PLAYER_COLORS = Object.freeze([
  { name: '하늘', main: '#4db8ff', dark: '#1f6fb0', light: '#d6efff', belly: '#fff6d8' },
  { name: '분홍', main: '#ff7eb6', dark: '#c23f7a', light: '#ffe0ee', belly: '#fff6d8' },
]);

export const RULES = Object.freeze({
  STAGES: 5,                 // 하늘 구간 5개 = 한 판
  COUNTDOWN_SEC: 3,
  INTRO_SEC: 2.6,            // 구간 소개 (팔 쉬는 시간)
  CLEAR_SEC: 3.2,            // 구간 끝 축하 (팔 쉬는 시간)
  RING_POINTS: 10,           // 고리 하나
  PERFECT_POINTS: 5,         // 고리 한가운데로 지나가면 더
  PERFECT_RATIO: 0.38,       // 고리 반지름의 이 비율 안이면 '한가운데'
  STAR_POINTS: 30,           // 금빛 별
  STARS_PER_STAGE: 3,
  TRAVEL_SEC: 2.8,           // 고리가 저 멀리서 내 앞까지 오는 시간
  ABSENT_PAUSE_MS: 2500,     // 카메라에 아무도 안 보이면 이 시간 뒤 잠깐 멈춤
  RETURN_MS: 800,            // 다시 보이고 이만큼 지나면 이어서
  STUN_SEC: 1.1,             // 먹구름에 부딪히면 이만큼 빙글빙글 (점수는 안 깎임)

  // 날기 (화면 좌표, 1초에)
  GRAVITY: 300,              // 아래로 끌어당김
  SINK_MAX: 150,             // 가만히 있으면 이 속도까지만 내려감 (활공)
  FLAP_UP: 300,              // 한 번 펄럭이면 위로 (펄럭임 크기에 따라 0.6~1.25배)
  RISE_MAX: 430,
  STEER: 520,                // 끝까지 기울이면 옆으로 가는 속도

  // 몸 인식 (카메라) — 단위는 '어깨 폭'. 아이·어른, 가까이·멀리 서도 같은 기준
  FLAP_STROKE: 0.55,         // 두 손이 이만큼 내려가면 펄럭 한 번
  FLAP_REARM: 0.25,          // 다시 이만큼 올라와야 다음 펄럭
  FLAP_MIN_SPEED: 1.6,       // 너무 천천히 내리는 건 펄럭이 아님 (어깨 폭/초)
  TILT_DEAD: 0.12,           // 이만큼은 기울여도 똑바로
  TILT_FULL: 0.55,           // 이만큼 기울이면 끝까지
  // 📱 폰 모드
  TOUCH_FOLLOW: 6,           // 손가락 쪽으로 따라가는 빠르기
});

// 난이도 (시작 화면에서 고름)
//  rings: 구간마다 고리 수 · every: 고리 간격(초) · radius: 고리 크기 · travel: 고리가 다가오는 시간 배수
//  gravity·sink: 내려가는 힘 배수 (작을수록 오래 떠 있음) · flap: 펄럭임 기준 배수 (작을수록 조금만 움직여도 펄럭)
//  help: 다음 고리 쪽으로 살살 끌어 줌(0~1) · storms: 먹구름이 나오는지 · oneArm: 한 팔만 보여도 펄럭 인정
export const MODES = Object.freeze({
  normal: { label: '일반', emoji: '🧑', rings: 14, every: 1.75, radius: 92, travel: 1, gravity: 1, sink: 1, flap: 1, help: 0, storms: true, oneArm: false, spread: 1 },
  kid: { label: '아기', emoji: '🍼', rings: 10, every: 2.4, radius: 128, travel: 1.25, gravity: 0.55, sink: 0.5, flap: 0.65, help: 0.45, storms: false, oneArm: true, spread: 0.6 },
});

// 인식 화질: 사람 분리 입력 크기 + 자세 인식 입력 크기·모델 (와르르 캐치와 같음)
export const QUALITY = Object.freeze({
  best: { segW: 384, segH: 216, poseW: 640, poseH: 360, pose: 'full', label: '최고 (정확, 최신 폰)' },
  high: { segW: 384, segH: 216, poseW: 512, poseH: 288, pose: 'lite', label: '고화질' },
  normal: { segW: 288, segH: 162, poseW: 448, poseH: 252, pose: 'lite', label: '표준' },
  low: { segW: 224, segH: 126, poseW: 384, poseH: 216, pose: 'lite', label: '절전' },
});
