// 카메라 속 사람 → 새: 사람마다 몸 위치·손 위치를 화면 좌표로 바꾸고, 같은 사람을 계속 따라감 (꼼짝! 무궁화 players.js 를 고친 것)
//  · 새 순서: 대기실에서 왼쪽에 선 사람부터 1, 2 (색: 하늘·분홍)
//  · 게임 중에는 몸 가운데 위치가 가장 가까운 사람을 같은 새로 봄 (자리를 바꾸지 않는다고 가정)
//  · 몸 크기(b) = 어깨 폭 기준 → 펄럭임·기울기를 이 단위로 재서 가까이·멀리, 어른·아이 같은 기준

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const HANDS = [[15, 17, 19, 21], [16, 18, 20, 22]];

// 인식 결과(0~1 비율) → 화면 좌표. view = { ox, oy, w, h }
export function bodyFrom(person, view) {
  const a = person.lm, n = 33;
  const x = new Float32Array(n), y = new Float32Array(n), v = new Float32Array(n);
  for (let i = 0; i < n; i++) { x[i] = view.ox + a[i * 3] * view.w; y[i] = view.oy + a[i * 3 + 1] * view.h; v[i] = a[i * 3 + 2]; }
  const shoulder = Math.hypot(x[11] - x[12], y[11] - y[12]);
  const torso = Math.hypot((x[11] + x[12]) / 2 - (x[23] + x[24]) / 2, (y[11] + y[12]) / 2 - (y[23] + y[24]) / 2);
  const b = Math.max(shoulder, torso * 0.62, 18);         // 몸 크기 기준
  const scx = (x[11] + x[12]) / 2, scy = (y[11] + y[12]) / 2;
  const hipx = (x[23] + x[24]) / 2;
  const cx = v[23] > 0.4 && v[24] > 0.4 ? (scx * 0.6 + hipx * 0.4) : scx;
  const headY = Math.min(y[0], y[2], y[5]) - b * 0.55;
  const hands = [];
  const hr = clamp(b * 0.42, 22, 95);
  for (const [w, pk, ix, th] of HANDS) {
    if (Math.max(v[w], v[ix]) < 0.35) continue;
    const kx = (x[pk] + x[ix] + x[th]) / 3, ky = (y[pk] + y[ix] + y[th]) / 3;
    hands.push({ x: x[w] + (kx - x[w]) * 1.25, y: y[w] + (ky - y[w]) * 1.25, r: hr });
  }
  return { x, y, v, b, cx, cy: scy, scx, scy, headY, headX: v[0] > 0.3 ? x[0] : scx, hands, near: person.near };
}

export class Tracker {
  constructor() { this.slots = []; this.seq = -1; }

  // 대기실: 지금 보이는 사람들 중 가운데에 가까운 사람부터 max명 → 왼쪽부터 차례로
  preview(persons, view, max) {
    const mid = view.ox + view.w / 2;
    return persons.map((p) => bodyFrom(p, view)).filter((b) => !b.near || persons.length === 1)
      .sort((a, b) => Math.abs(a.cx - mid) - Math.abs(b.cx - mid)).slice(0, max).sort((a, b) => a.cx - b.cx);
  }

  // 게임 시작: 보이는 사람마다 자리 하나
  lock(bodies) {
    this.slots = bodies.map((b) => ({ body: b, prevHands: b.hands, cx: b.cx, seen: performance.now(), fresh: true }));
    return this.slots.length;
  }

  // 새 인식 결과가 왔을 때만 호출. 자리마다 가장 가까운 사람을 짝지음
  update(persons, view, W) {
    const bodies = persons.map((p) => bodyFrom(p, view));
    const used = new Set();
    const now = performance.now();
    // 가까운 순서대로 짝짓기 (몸 가운데 x 거리)
    const pairs = [];
    this.slots.forEach((s, si) => bodies.forEach((b, bi) => pairs.push({ si, bi, d: Math.abs(b.cx - s.cx) })));
    pairs.sort((a, b) => a.d - b.d);
    const done = new Set();
    for (const p of pairs) {
      if (done.has(p.si) || used.has(p.bi)) continue;
      if (p.d > W * 0.22) continue;
      const s = this.slots[p.si], b = bodies[p.bi];
      s.prevHands = s.body?.hands || b.hands;
      s.body = b; s.cx = s.cx * 0.5 + b.cx * 0.5; s.seen = now; s.fresh = true;
      used.add(p.bi); done.add(p.si);
    }
    this.slots.forEach((s, si) => { if (!done.has(si)) s.fresh = false; });
  }

  visible(i, ms = 600) { const s = this.slots[i]; return !!s && performance.now() - s.seen < ms; }
}

// 선 위의 점과 선분 사이 거리² (빠르게 휘두른 손도 놓치지 않게)
export function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + dx * t - px, y = ay + dy * t - py;
  return x * x + y * y;
}
