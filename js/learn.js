// 따라 하기 (처음 한 번): 날갯짓 → 기울여서 옆으로 → 고리 통과.  틀은 js/coach.js
//  날갯짓·기울이기·고리 판정은 진짜 놀이의 것을 그대로 씀
import { Coach, at } from './coach.js';

export const KEY = 'pd.learned';
const FLAPS = 3, RING_EVERY = 4; // 날갯짓 몇 번이면 되나 / 고리가 다시 오는 간격(초)

export function startLearn(G, opts) {
  const touch = !G.camera, birds = G.birds, own = birds[0].color.main;
  let ringT = 0;
  G.objs = []; G.stageT = 0; G.plan = { items: [], next: 0, end: Infinity, rings: 0 };
  for (const b of birds) { b.stat = { r: 0, p: 0, s: 0 }; b.flaps = 0; }
  G.state = 'learn';
  G.learnStep = (dt) => { G.coach.update(dt); if (G.state === 'learn') G._play(dt); };
  const spot = (o) => (o ? { x: o.x / G.W, y: o.y / G.H } : null);
  const wing = (q) => at(q, 0, 40, 0.3, -52, 0.5, 46, 0.65, 40, 0.95, 40);
  // 옆에 떠서 기다리는 별: 새와 같은 높이라 옆으로만 가면 됨
  const stars = () => { for (const b of birds) { const ln = G.lane(b.i); G.stars.push({ b, x: ln.x1 - (ln.x1 - ln.x0) * 0.06, got: false }); } };
  G.stars = [];
  const ring = () => { ringT = 0; for (const b of birds) { const ln = G.lane(b.i); G.objs.push({ type: 'ring', wx: (ln.x0 + ln.x1) / 2, wy: (G.yTop + G.yBot) * 0.52, r: G.mode.radius * G.u * 1.35, lane: b.i, color: birds.length > 1 ? b.color.main : '#ff9f43', d: 1, best: birds.map(() => 1e9), done: false, hit: null }); } };
  return G.coach = new Coach({
    ...opts, key: KEY, input: touch ? 'touch' : 'camera', here: () => touch || birds.some((b) => G.tracker.visible(b.i, 1200)),
    steps: [
      { id: touch ? 'flap-touch' : 'flap', say: touch ? '화면을 톡톡 눌러서 날아요!' : '두 팔을 위아래로 푸덕푸덕!', side: 'R', loop: 0.95, enter() { for (const b of birds) b.flaps = 0; },
        kid: touch ? null : (q) => { const y = wing(q); return { shirt: own, L: [-92, y], R: [92, y], face: 'open' }; }, finger: touch ? () => spot({ x: birds[0].x + 75 * G.u, y: Math.min(birds[0].y + 40 * G.u, G.H * 0.78) }) : null, done: () => birds.every((b) => b.flaps >= FLAPS) },
      { id: touch ? 'tilt-touch' : 'tilt', say: touch ? '옆을 꾹 누르면 그쪽으로 가요!' : '팔을 기울이면 옆으로 가요!', side: 'L', loop: 2.2, enter: stars,
        tick() { for (const s of G.stars) if (!s.got && Math.abs(s.b.x - s.x) < 70 * G.u) { s.got = true; G.sound.star(); G._spark({ x: s.x, y: s.b.y }, '#ffd93d', 24); } }, leave() { G.stars = []; },
        kid: touch ? null : (q) => { const k = at(q, 0.2, 0, 0.7, 1, 1.7, 1, 2.1, 0); return { shirt: own, L: [-90, 8 - k * 62], R: [90, 8 + k * 56], lean: k * 0.16, look: k * 0.8, x: 145 + k * 14 }; },
        finger: touch ? () => { const s = G.stars.find((s) => !s.got); return s ? { ...spot({ x: s.x, y: s.b.y + 40 * G.u }), press: 1 } : null; } : null, done: () => G.stars.every((s) => s.got) },
      { id: 'ring', say: '동그란 고리를 지나가요!', side: 'L', loop: 0.95, enter() { for (const b of birds) b.rings = 0; ring(); }, tick(dt) { ringT += dt; if (ringT > RING_EVERY) ring(); },
        kid: touch ? null : (q) => { const y = wing(q); return { shirt: own, L: [-92, y], R: [92, y], face: 'open' }; }, done: () => birds.reduce((a, b) => a + b.rings, 0) >= birds.length,
        finger: touch ? () => { const o = G.objs.find((q) => !q.resolved); return o && G.birds[o.lane].y > o.wy ? spot({ x: o.wx, y: o.wy + o.r }) : null; } : null },
    ],
  });
}
