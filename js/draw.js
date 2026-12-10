// 코드 그림: 새(뒷모습, 고개를 살짝 돌려 봄) · 고리 · 금빛 별 · 먹구름 · 하늘과 땅 · 지나가는 풍경 · 내 팔의 날개
//  캐릭터는 이 게임에서 직접 만든 동그란 새 '푸덕이'예요 (실제 만화·게임 캐릭터를 닮지 않게)
import { drawBirdArt, drawItemArt, drawSceneryArt, paintSkyArt, drawRingArt } from './art.js';

export const INK = '#2b2140';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 새 한 마리. x, y = 몸 가운데, R = 몸 반지름
//  o: { color, colorIdx, tilt(-1~1, 기울기), wing(0~1, 펄럭 애니메이션), look(-1~1, 고개 방향), stun(0~), t }
//  Codex 그림(assets/bird)이 있으면 그림으로, 없으면 아래 코드 그림으로
export function drawBird(c, x, y, R, o) {
  const col = o.color, wing = o.wing || 0, t = o.t || 0;
  if (drawBirdArt(c, x, y, R, o, o.colorIdx || 0)) { dizzyStars(c, x, y, R, o); return; }
  c.save();
  c.translate(x, y);
  let rot = (o.tilt || 0) * 0.5;
  if (o.stun > 0) rot += o.stun * 9;
  c.rotate(rot);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const lw = Math.max(2, R * 0.09);

  // 날개 각도: 펄럭 직후엔 아래로 힘차게, 평소엔 넓게 펴서 활공 (살짝 흔들림)
  const glide = Math.sin(t * 3 + x * 0.01) * 0.08;
  const a = wing > 0 ? (wing > 0.55 ? 0.9 - (1 - wing) * 3.2 : -0.55 + (0.55 - wing) * 1.2) : 0.12 + glide;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * R * 0.55, -R * 0.12);
    c.scale(side, 1);
    c.rotate(-a);
    const L = R * 1.75;
    // 깃털 끝 3개
    c.fillStyle = col.dark; c.strokeStyle = INK; c.lineWidth = lw;
    for (let k = 0; k < 3; k++) {
      c.beginPath(); c.ellipse(L * (0.78 - k * 0.15), R * (0.2 + k * 0.12), R * 0.34, R * 0.16, 0.5 + k * 0.25, 0, TAU); c.fill(); c.stroke();
    }
    c.fillStyle = col.main;
    c.beginPath(); c.ellipse(L * 0.48, 0, L * 0.52, R * 0.36, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = col.light;
    c.beginPath(); c.ellipse(L * 0.42, -R * 0.08, L * 0.3, R * 0.13, 0, 0, TAU); c.fill();
    c.restore();
  }

  // 꼬리
  c.fillStyle = col.dark; c.strokeStyle = INK; c.lineWidth = lw;
  for (const k of [-1, 0, 1]) {
    c.beginPath(); c.ellipse(k * R * 0.3, R * 1.0, R * 0.2, R * 0.38, k * 0.45, 0, TAU); c.fill(); c.stroke();
  }
  // 몸
  c.fillStyle = col.main;
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.beginPath(); c.ellipse(-R * 0.35, -R * 0.35, R * 0.35, R * 0.22, -0.6, 0, TAU); c.fill();
  // 머리 깃 (뾰족 세 가닥)
  c.fillStyle = col.dark;
  for (const k of [-1, 0, 1]) {
    c.save(); c.translate(k * R * 0.18, -R * 1.25); c.rotate(k * 0.4);
    c.beginPath(); c.moveTo(-R * 0.1, R * 0.1); c.quadraticCurveTo(0, -R * 0.45, R * 0.1, R * 0.1); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  // 머리
  c.fillStyle = col.main;
  c.beginPath(); c.arc(0, -R * 0.82, R * 0.6, 0, TAU); c.fill(); c.stroke();
  // 고개를 돌려 옆얼굴이 살짝 보임 (눈 + 부리)
  const look = clamp(o.look || 0, -1, 1);
  if (Math.abs(look) > 0.08) {
    const s = Math.sign(look), k = Math.min(1, Math.abs(look) * 1.6);
    const ex = s * R * (0.2 + 0.18 * k), ey = -R * 0.9;
    c.fillStyle = '#fff'; c.lineWidth = lw * 0.7;
    c.beginPath(); c.ellipse(ex, ey, R * 0.16, R * 0.19, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(ex + s * R * 0.05, ey, R * 0.08, 0, TAU); c.fill();
    c.fillStyle = '#ffb347'; c.lineWidth = lw * 0.8;
    const bx = s * R * (0.52 + 0.1 * k), by = -R * 0.72;
    c.beginPath(); c.moveTo(bx - s * R * 0.08, by - R * 0.1); c.lineTo(bx + s * R * 0.3, by); c.lineTo(bx - s * R * 0.08, by + R * 0.1); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,120,150,0.5)';
    c.beginPath(); c.ellipse(ex - s * R * 0.02, ey + R * 0.26, R * 0.12, R * 0.07, 0, 0, TAU); c.fill();
  }
  c.restore();
  dizzyStars(c, x, y, R, o);
}

// 빙글빙글 별 (먹구름에 부딪힘)
function dizzyStars(c, x, y, R, o) {
  const t = o.t || 0;
  if (o.stun > 0) {
    c.save(); c.fillStyle = '#ffe066'; c.strokeStyle = INK; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const an = t * 6 + k * TAU / 3;
      starPath(c, x + Math.cos(an) * R * 1.1, y - R * 1.5 + Math.sin(an) * R * 0.3, R * 0.22);
      c.fill(); c.stroke();
    }
    c.restore();
  }
}

export function starPath(c, x, y, r, n = 5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + i * Math.PI / n;
    c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
  }
  c.closePath();
}

// 고리 (나를 향해 다가옴). next = 다음에 지날 고리라서 반짝임
export function drawRing(c, x, y, r, color, { alpha = 1, next = false, t = 0, done = false } = {}) {
  if (r < 2) return;
  c.save(); c.globalAlpha = alpha;
  const w = Math.max(3, r * 0.2);
  if (next && !done) {
    c.globalAlpha = alpha * (0.35 + Math.sin(t * 8) * 0.15);
    c.strokeStyle = '#fff'; c.lineWidth = w * 2.1;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.globalAlpha = alpha;
  }
  if (!done && drawRingArt(c, x, y, r, color)) { c.restore(); return; }
  c.strokeStyle = INK; c.lineWidth = w + Math.max(2, r * 0.06);
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.strokeStyle = done ? '#ffe066' : color; c.lineWidth = w;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = w * 0.3;
  c.beginPath(); c.arc(x, y, r - w * 0.15, Math.PI * 1.05, Math.PI * 1.55); c.stroke();
  // 한가운데 표시 (작은 점)
  if (!done && r > 20) {
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath(); c.arc(x, y, Math.max(2, r * 0.07), 0, TAU); c.fill();
  }
  c.restore();
}

export function drawGoldStar(c, x, y, r, t) {
  if (drawItemArt(c, 'star', x, y, r, t)) return;
  c.save();
  c.translate(x, y); c.rotate(Math.sin(t * 3) * 0.25);
  c.fillStyle = 'rgba(255,240,150,0.35)';
  c.beginPath(); c.arc(0, 0, r * 1.6, 0, TAU); c.fill();
  starPath(c, 0, 0, r);
  c.fillStyle = '#ffd93d'; c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.12);
  c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.beginPath(); c.ellipse(-r * 0.2, -r * 0.25, r * 0.18, r * 0.1, -0.6, 0, TAU); c.fill();
  c.restore();
}

// 먹구름 (찌릿). 무서운 얼굴 대신 심술 난 표정
export function drawStorm(c, x, y, r, t) {
  if (drawItemArt(c, 'storm', x, y, r, t)) return;
  c.save();
  c.translate(x, y);
  c.fillStyle = '#5b6079'; c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.07);
  const puffs = [[-0.55, 0.1, 0.5], [0, -0.2, 0.62], [0.55, 0.08, 0.5], [-0.25, 0.3, 0.45], [0.3, 0.32, 0.45]];
  c.beginPath();
  for (const [px, py, pr] of puffs) { c.moveTo(px * r + pr * r, py * r); c.arc(px * r, py * r, pr * r, 0, TAU); }
  c.fill(); c.stroke();
  c.beginPath(); for (const [px, py, pr] of puffs) { c.moveTo(px * r + pr * r * 0.98, py * r); c.arc(px * r, py * r, pr * r * 0.98, 0, TAU); } c.fill();
  // 번개
  if (Math.sin(t * 7 + x) > 0.2) {
    c.fillStyle = '#ffe066'; c.lineWidth = Math.max(1.5, r * 0.04);
    c.beginPath(); c.moveTo(-r * 0.05, r * 0.5); c.lineTo(r * 0.12, r * 0.5); c.lineTo(0, r * 0.78); c.lineTo(r * 0.2, r * 0.78); c.lineTo(-r * 0.12, r * 1.2); c.lineTo(-r * 0.02, r * 0.88); c.lineTo(-r * 0.2, r * 0.88); c.closePath(); c.fill(); c.stroke();
  }
  // 얼굴
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.22, -r * 0.05, r * 0.1, 0, TAU); c.fill(); }
  c.fillStyle = INK;
  for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.2, -r * 0.03, r * 0.05, 0, TAU); c.fill(); }
  c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.05);
  c.beginPath(); c.moveTo(-r * 0.12, r * 0.18); c.quadraticCurveTo(0, r * 0.1, r * 0.12, r * 0.18); c.stroke();
  c.restore();
}

// 하늘 (구간마다 색). 캐시해서 씀
export function paintSky(c, W, H, hy, st) {
  if (paintSkyArt(c, W, hy, st)) return;
  const g = c.createLinearGradient(0, 0, 0, hy);
  g.addColorStop(0, st.sky[0]); g.addColorStop(1, st.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, hy + 2);
  if (st.night) {
    // 별 (고정 무늬)
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    c.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) { const x = rnd() * W, y = rnd() * hy * 0.95, r = rnd() * 1.8 + 0.4; c.globalAlpha = 0.4 + rnd() * 0.6; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // 달
    c.fillStyle = '#fff6c9'; c.beginPath(); c.arc(W * 0.82, hy * 0.28, 46, 0, TAU); c.fill();
    c.fillStyle = st.sky[0]; c.beginPath(); c.arc(W * 0.82 + 20, hy * 0.28 - 10, 40, 0, TAU); c.fill();
  } else if (st.id === 'sunset') {
    const sg = c.createRadialGradient(W * 0.5, hy, 10, W * 0.5, hy, 200);
    sg.addColorStop(0, 'rgba(255,250,200,0.95)'); sg.addColorStop(0.35, 'rgba(255,220,140,0.6)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = sg; c.fillRect(0, 0, W, hy);
  } else {
    // 해
    c.fillStyle = 'rgba(255,250,210,0.9)'; c.beginPath(); c.arc(W * 0.16, hy * 0.3, 40, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,250,210,0.3)'; c.beginPath(); c.arc(W * 0.16, hy * 0.3, 62, 0, TAU); c.fill();
  }
  // 먼 산·섬 실루엣 (지평선)
  c.fillStyle = st.id === 'sunset' ? 'rgba(110,60,130,0.75)' : st.night ? 'rgba(20,24,70,0.9)' : st.id === 'cloud' ? 'rgba(255,255,255,0.8)' : 'rgba(80,140,120,0.35)';
  c.beginPath(); c.moveTo(0, hy);
  for (let i = 0; i <= 12; i++) { const x = (i / 12) * W, h = (Math.sin(i * 1.7 + st.key) * 0.5 + 0.6) * (st.id === 'sunset' ? 70 : 26); c.lineTo(x, hy - h); }
  c.lineTo(W, hy); c.closePath(); c.fill();
}

// 땅 (원근 줄무늬가 다가오며 속도감). phase 0~1
export function paintGround(c, W, H, hy, st, phase, proj) {
  const g = c.createLinearGradient(0, hy, 0, H);
  g.addColorStop(0, st.ground[0]); g.addColorStop(1, st.ground[1]);
  c.fillStyle = g; c.fillRect(0, hy, W, H - hy);
  c.fillStyle = st.stripe;
  const N = 9;
  for (let i = 0; i < N; i += 1) {
    const d0 = (i + 1 - phase) / N, d1 = (i + 0.5 - phase) / N;
    if (d1 <= -0.05) continue;
    const y0 = proj.groundY(Math.max(d0, -0.05)), y1 = proj.groundY(Math.max(d1, -0.05));
    c.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
  }
  // 지평선 안개
  const fg = c.createLinearGradient(0, hy - 4, 0, hy + 40);
  fg.addColorStop(0, st.night ? 'rgba(60,70,150,0.6)' : 'rgba(255,255,255,0.55)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = fg; c.fillRect(0, hy - 4, W, 44);
}

// 지나가는 풍경 하나. x, y = 땅에 닿는 점, s = 원근 배율
export function drawScenery(c, kind, x, y, s, t) {
  if (s < 0.03) return;
  if (drawSceneryArt(c, kind, x, y, s)) return;
  if (kind === 'bush') { s *= 0.5; kind = 'tree'; }
  c.save(); c.translate(x, y); c.scale(s, s);
  c.strokeStyle = INK; c.lineWidth = 6; c.lineJoin = 'round';
  if (kind === 'tree') {
    c.fillStyle = '#8a5a3b'; c.fillRect(-14, -90, 28, 90); c.strokeRect(-14, -90, 28, 90);
    c.fillStyle = '#3fb35a';
    c.beginPath(); c.arc(0, -150, 80, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ff8fb1'; for (const [a, b] of [[-30, -170], [25, -130], [10, -195], [-45, -120]]) { c.beginPath(); c.arc(a, b, 10, 0, TAU); c.fill(); }
  } else if (kind === 'island') {
    c.fillStyle = '#f5d48a'; c.beginPath(); c.ellipse(0, -10, 150, 34, 0, Math.PI, TAU); c.fill(); c.stroke();
    c.strokeStyle = INK; c.fillStyle = '#9a6a43'; c.beginPath(); c.moveTo(-8, -30); c.quadraticCurveTo(10, -120, 30, -190); c.lineTo(44, -186); c.quadraticCurveTo(24, -120, 10, -30); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#3fb35a';
    for (const an of [-2.6, -1.9, -1.2, -0.5, 0.2]) { c.beginPath(); c.ellipse(37 + Math.cos(an) * 50, -190 + Math.sin(an) * 22, 55, 16, an, 0, TAU); c.fill(); c.stroke(); }
  } else if (kind === 'puff') {
    c.fillStyle = '#ffffff'; c.strokeStyle = 'rgba(120,150,200,0.9)';
    c.beginPath(); for (const [a, b, r] of [[-80, -40, 60], [0, -70, 80], [80, -40, 60]]) { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); } c.fill(); c.stroke();
    c.beginPath(); for (const [a, b, r] of [[-80, -40, 58], [0, -70, 78], [80, -40, 58]]) { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); } c.fill();
  } else if (kind === 'peak') {
    c.fillStyle = '#6d3f8a'; c.beginPath(); c.moveTo(-170, 0); c.lineTo(-20, -260); c.lineTo(150, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff1e0'; c.beginPath(); c.moveTo(-20, -260); c.lineTo(-62, -186); c.lineTo(-30, -200); c.lineTo(-4, -180); c.lineTo(24, -196); c.closePath(); c.fill();
  } else if (kind === 'moonlight') {
    c.fillStyle = '#2f3a85'; c.beginPath(); c.moveTo(-60, 0); c.lineTo(-30, -120); c.lineTo(0, -60); c.lineTo(30, -150); c.lineTo(60, 0); c.closePath(); c.fill(); c.stroke();
    const tw = 0.6 + Math.sin(t * 5 + x) * 0.4;
    c.fillStyle = `rgba(255,240,150,${tw})`; c.beginPath(); c.arc(30, -170, 12, 0, TAU); c.fill();
  }
  c.restore();
}

// 카메라 속 내 팔에 날개 그리기. P(i) → [x, y] 화면 좌표, v(i) → 보이는 정도
export function drawArmWings(c, P, v, color, flap) {
  c.save(); c.lineJoin = 'round';
  for (const [sh, el, wr] of [[11, 13, 15], [12, 14, 16]]) {
    if (v(sh) < 0.4 || v(el) < 0.35 || v(wr) < 0.35) continue;
    const [sx, sy] = P(sh), [ex, ey] = P(el), [wx, wy] = P(wr);
    const len = Math.hypot(wx - sx, wy - sy) + 1;
    // 팔 아래쪽으로 깃털이 늘어지게
    const nx = 0, ny = 1;
    const fl = len * (0.42 + flap * 0.12);
    c.globalAlpha = 0.82;
    c.fillStyle = color.main; c.strokeStyle = INK; c.lineWidth = Math.max(2, len * 0.03);
    c.beginPath();
    c.moveTo(sx, sy);
    c.quadraticCurveTo(ex, ey - len * 0.06, wx, wy);
    const n = 5;
    for (let k = 0; k <= n; k++) {
      const q = 1 - k / n;
      const ax = sx + (wx - sx) * q + (ex - (sx + wx) / 2) * Math.sin(q * Math.PI);
      const ay = sy + (wy - sy) * q + (ey - (sy + wy) / 2) * Math.sin(q * Math.PI);
      const f = fl * (0.45 + 0.55 * q);
      c.quadraticCurveTo(ax + nx * f * 0.4 + (k % 2 ? 6 : -6), ay + ny * f, ax - (wx - sx) / n * 0.5, ay - (wy - sy) / n * 0.5 + ny * f * 0.35);
    }
    c.closePath(); c.fill(); c.stroke();
    c.globalAlpha = 0.5; c.fillStyle = color.light;
    c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, ey, wx, wy); c.quadraticCurveTo(ex, ey + fl * 0.35, sx, sy + fl * 0.3); c.closePath(); c.fill();
  }
  c.restore();
}
