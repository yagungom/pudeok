// 하늘 구간 5개 — 구간마다 하늘·땅 색, 지나가는 풍경(이 중에서 골라 나옴), 고리 길 모양, 먹구름 수
//  id 는 하늘 그림 파일 이름 (assets/sky/<id>.webp)
//  path: 고리 길 모양 — gentle(살랑) · wave(물결) · zigzag(지그재그) · updown(오르락내리락) · mix(섞기)
//  storms: 일반 모드에서 구간마다 나오는 먹구름 수 (아기 모드는 0)
//  key·tempo: 배경 음악 조·빠르기
export const STAGES = Object.freeze([
  {
    id: 'meadow', name: '꽃 들판', tip: '팔을 펄럭펄럭! 고리 속으로 쏙~',
    sky: ['#6cc4ff', '#cdeeff'], ground: ['#7fd46b', '#4fae4a'], stripe: 'rgba(255,255,255,0.13)',
    scenery: ['tree', 'tree', 'bush'], path: 'gentle', storms: 0, key: 0, tempo: 112,
  },
  {
    id: 'sea', name: '반짝 바다', tip: '양팔을 기울이면 옆으로 날아요',
    sky: ['#5ab2f5', '#d9f3ff'], ground: ['#3aa6e0', '#1d78bd'], stripe: 'rgba(255,255,255,0.22)',
    scenery: ['island'], path: 'wave', storms: 0, key: 2, tempo: 116,
  },
  {
    id: 'cloud', name: '구름 위', tip: '먹구름은 피해요! 찌릿찌릿',
    sky: ['#3f8fe8', '#bfe2ff'], ground: ['#f4f8ff', '#cfdcf2'], stripe: 'rgba(160,185,225,0.28)',
    scenery: ['puff'], path: 'zigzag', storms: 2, key: 5, tempo: 120,
  },
  {
    id: 'sunset', name: '노을 산', tip: '높이 낮게, 오르락내리락!',
    sky: ['#ff8a5c', '#ffd59e'], ground: ['#8d5aa8', '#5d3a7a'], stripe: 'rgba(255,220,180,0.14)',
    scenery: ['peak'], path: 'updown', storms: 3, key: 7, tempo: 124,
  },
  {
    id: 'night', name: '별빛 밤하늘', tip: '마지막 구간! 별을 모아요',
    sky: ['#141a4a', '#3b3f8f'], ground: ['#232a66', '#151a45'], stripe: 'rgba(170,190,255,0.12)',
    scenery: ['moonlight'], path: 'mix', storms: 4, key: 9, tempo: 128, night: true,
  },
]);
