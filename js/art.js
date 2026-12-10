// 그림 파일 불러오기 — Codex(GPT)가 그려 넣은 그림이 있으면 쓰고, 없으면 코드로 그린 그림(draw.js)을 씀
//  · 시트(3칸 × 2줄)는 칸마다 그림이 있는 곳만 잘라 씀. 흰 배경이면 가장자리 흰색을 자동으로 지움
//  · 새는 하늘색 새 한 마리만 그리고, 분홍새는 코드가 파란색을 분홍색으로 바꿔 만듦
//  · 파일은 .webp 를 먼저 찾고 없으면 .png
import { STAGES } from './stages.js';

export const ART = { bird: null, items: null, scenery: null, sky: {}, version: 0 };

// 새 시트 칸 순서: ① 활공 ② 날개 위로 ③ 날개 아래로 ④ 활공 + 고개 오른쪽 ⑤ 어지러움 ⑥ 앞모습 웃음
export const BIRD = { glide: 0, up: 1, down: 2, look: 3, dizzy: 4, happy: 5 };
// 물건 시트: ① 금빛 별 ② 먹구름 ③ 먹구름 번쩍 ④ 하늘색 고리 ⑤ 분홍 고리 ⑥ 주황 고리
export const ITEM = { star: 0, storm: 1, stormFlash: 2 };
const RING_BY_COLOR = { '#4db8ff': 3, '#ff7eb6': 4, '#ff9f43': 5 };
// 풍경 시트: ① 꽃나무 ② 꽃덤불 ③ 야자섬 ④ 구름 덩어리 ⑤ 눈 덮인 산 ⑥ 밤 바위산
export const SCENE = { tree: 0, bush: 1, island: 2, puff: 3, peak: 4, moonlight: 5 };
// 풍경이 땅 위에 서는 높이 (게임 화면 720 기준, 바로 앞에 왔을 때)
export const SCENE_H = { tree: 240, bush: 110, island: 210, puff: 160, peak: 270, moonlight: 180 };

function loadImg(base) {
  return new Promise((resolve) => {
    const exts = ['webp', 'png'];
    const next = () => {
      const ext = exts.shift();
      if (!ext) { resolve(null); return; }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = next;
      img.src = `${base}.${ext}`;
    };
    next();
  });
}

function toCanvas(img) {
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  cv.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
  return cv;
}

// 흰 배경(투명이 아닌 그림) → 가장자리에서 이어진 흰색만 투명하게 (캐릭터 안의 흰색은 그대로)
function clearWhiteBg(cv) {
  const { width: w, height: h } = cv, c = cv.getContext('2d', { willReadFrequently: true });
  const im = c.getImageData(0, 0, w, h), d = im.data;
  let clear = 0, n = 0;
  for (let x = 0; x < w; x += 7) for (const y of [0, h - 1]) { n++; if (d[(y * w + x) * 4 + 3] < 20) clear++; }
  if (clear / n > 0.5) return;
  const white = (i) => d[i + 3] > 0 && d[i] > 222 && d[i + 1] > 222 && d[i + 2] > 222 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 26;
  const seen = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { const p = y * w + x; if (!seen[p] && white(p * 4)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    d[p * 4 + 3] = 0;
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
  }
  c.putImageData(im, 0, 0);
}

// 3칸 × 2줄 → 6칸. 칸마다 그림이 있는 곳만 잘라냄 (cx·cy = 그림 가운데, fx = 아래쪽 가운데)
function slice(cv) {
  const W = cv.width, H = cv.height, cw = Math.floor(W / 3), ch = Math.floor(H / 2);
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const frames = [];
  for (let r = 0; r < 2; r++) for (let col = 0; col < 3; col++) {
    const x0 = col * cw, y0 = r * ch;
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) {
      if (d[(y * W + x) * 4 + 3] > 24) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX < 0) { frames.push(null); continue; }
    const fw = maxX - minX + 1, fh = maxY - minY + 1;
    let sx = 0, sn = 0;
    for (let y = Math.max(minY, maxY - Math.round(fh * 0.07)); y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (d[(y * W + x) * 4 + 3] > 60) { sx += x; sn++; }
    const out = document.createElement('canvas'); out.width = fw; out.height = fh;
    out.getContext('2d').drawImage(cv, minX, minY, fw, fh, 0, 0, fw, fh);
    frames.push({ cv: out, w: fw, h: fh, fx: sn ? sx / sn - minX : fw / 2 });
  }
  return frames;
}

// 파란 계열(하늘색 새)만 분홍 계열로 바꿈. 노란 부리·흰 눈·윤곽선은 그대로
function recolor(f, shift) {
  if (!f) return null;
  const cv = document.createElement('canvas'); cv.width = f.w; cv.height = f.h;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(f.cv, 0, 0);
  const im = c.getImageData(0, 0, f.w, f.h), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 10) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
    if (dd < 0.08) continue;
    let h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
    h *= 60; if (h < 0) h += 360;
    if (h < 165 || h > 255) continue;
    const s = dd / (1 - Math.abs(2 * l - 1));
    const nh = (h + shift) % 360;
    const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs(((nh / 60) % 2) - 1)), m = l - C / 2;
    const [rr, gg, bb] = nh < 60 ? [C, X, 0] : nh < 120 ? [X, C, 0] : nh < 180 ? [0, C, X] : nh < 240 ? [0, X, C] : nh < 300 ? [X, 0, C] : [C, 0, X];
    d[i] = (rr + m) * 255; d[i + 1] = (gg + m) * 255; d[i + 2] = (bb + m) * 255;
  }
  c.putImageData(im, 0, 0);
  return { ...f, cv };
}

async function sheet(path) {
  const img = await loadImg(path);
  if (!img) return null;
  const cv = toCanvas(img); clearWhiteBg(cv);
  return slice(cv);
}

export async function loadArt(onChange) {
  const done = () => { ART.version++; onChange?.(); };
  const jobs = [
    sheet('assets/bird/bird').then((fr) => {
      if (!fr || !fr.slice(0, 4).every(Boolean)) return;
      ART.bird = [fr, fr.map((f) => recolor(f, 125))];
      done();
    }),
    sheet('assets/items/items').then((fr) => { if (fr && fr[0] && fr[1]) { ART.items = fr; done(); } }),
    sheet('assets/scenery/scenery').then((fr) => { if (fr) { ART.scenery = fr; done(); } }),
    ...STAGES.map((st) => loadImg(`assets/sky/${st.id}`).then((img) => { if (img) { ART.sky[st.id] = img; done(); } })),
  ];
  await Promise.all(jobs.map((p) => p.catch((e) => console.warn('그림 처리 실패', e))));
}

// 새 그림: 있으면 true. x, y = 몸 가운데, R = 몸 반지름 (날개 편 폭 ≈ 4.6R 로 맞춤)
export function drawBirdArt(c, x, y, R, o, colorIdx = 0) {
  if (!ART.bird) return false;
  const set = ART.bird[colorIdx] || ART.bird[0];
  const wing = o.wing || 0;
  let k = BIRD.glide, flip = false;
  if (o.stun > 0 && set[BIRD.dizzy]) k = BIRD.dizzy;
  else if (wing > 0.55) k = BIRD.up;
  else if (wing > 0.05) k = BIRD.down;
  else if (Math.abs(o.look || 0) > 0.3) { k = BIRD.look; flip = o.look < 0; }
  const f = set[k] || set[0], base = set[BIRD.glide];
  const s = (R * 4.6) / base.w;
  c.save();
  c.translate(x, y);
  c.rotate((o.tilt || 0) * 0.5 + (o.stun > 0 ? o.stun * 9 : 0));
  if (flip) c.scale(-1, 1);
  c.drawImage(f.cv, -f.w * s / 2, -f.h * s / 2, f.w * s, f.h * s);
  c.restore();
  return true;
}

// 앞모습 웃는 새 (구간 축하 카드). 있으면 true
export function drawHappyBird(c, x, y, h, colorIdx = 0) {
  const f = ART.bird?.[colorIdx]?.[BIRD.happy];
  if (!f) return false;
  const s = h / f.h;
  c.drawImage(f.cv, x - f.w * s / 2, y - f.h * s / 2, f.w * s, f.h * s);
  return true;
}

// 별·먹구름: 있으면 true. r = 크기 반지름
export function drawItemArt(c, kind, x, y, r, t) {
  const fr = ART.items;
  if (!fr) return false;
  let f = fr[ITEM[kind]];
  if (kind === 'storm' && fr[ITEM.stormFlash] && Math.sin(t * 7 + x) > 0.4) f = fr[ITEM.stormFlash];
  if (!f) return false;
  const s = (r * (kind === 'star' ? 2.4 : 2.3)) / Math.max(f.w, f.h);
  c.save(); c.translate(x, y);
  if (kind === 'star') c.rotate(Math.sin(t * 3) * 0.25);
  c.drawImage(f.cv, -f.w * s / 2, -f.h * s / 2, f.w * s, f.h * s);
  c.restore();
  return true;
}

// 고리: 색에 맞는 그림이 있으면 true. r = 고리 굵기 가운데까지 반지름
export function drawRingArt(c, x, y, r, color) {
  const f = ART.items?.[RING_BY_COLOR[color]];
  if (!f) return false;
  const s = (r * 2.22) / Math.max(f.w, f.h);
  c.drawImage(f.cv, x - f.w * s / 2, y - f.h * s / 2, f.w * s, f.h * s);
  return true;
}

// 풍경: 있으면 true. x, y = 땅에 닿는 점, s = 원근 배율 (화면 720 기준)
export function drawSceneryArt(c, kind, x, y, s) {
  const f = ART.scenery?.[SCENE[kind]];
  if (!f) return false;
  const k = (SCENE_H[kind] * s) / f.h;
  c.drawImage(f.cv, x - f.fx * k, y - f.h * k, f.w * k, f.h * k);
  return true;
}

// 하늘: 그림의 지평선(위에서 44%)을 게임 지평선(hy)에 맞춰 그림. 있으면 true
export const SKY_HORIZON = 0.44;
export function paintSkyArt(c, W, hy, st) {
  const img = ART.sky[st.id];
  if (!img) return false;
  const s = Math.max(W / img.naturalWidth, (hy / SKY_HORIZON) / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  c.fillStyle = st.sky[0]; c.fillRect(0, 0, W, hy + 2);
  c.drawImage(img, (W - w) / 2, hy - h * SKY_HORIZON, w, h);
  return true;
}
