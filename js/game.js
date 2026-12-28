// 푸덕! 새가 되어 — 진행·조작·판정·그리기
//  · 하늘 구간 5개를 날며 다가오는 고리를 통과 (고리 = 10점, 한가운데 = +5, 금빛 별 = 30점)
//  · 📺 카메라: 두 팔을 아래로 '푸덕' 내리면 위로, 양팔을 기울이면 옆으로 (어깨 폭 단위로 재서 아이·어른 같은 기준)
//  · 📱 폰: 화면을 톡 치면 푸덕, 손가락을 대고 있으면 그쪽으로 날아감
//  · 실패·탈락 없음. 먹구름에 부딪히면 잠깐 빙글빙글(점수는 안 깎임)
import { SCREEN, PERSON_VIEW, MAX_PLAYERS, PLAYER_COLORS, RULES, MODES } from './config.js';
import { STAGES } from './stages.js';
import { Tracker } from './players.js';
import { ART, loadArt, drawHappyBird } from './art.js';
import { Juice } from './juice.js';
const ART_V = () => ART.version;
import { INK, drawBird, drawRing, drawGoldStar, drawStorm, paintSky, paintGround, drawScenery, drawArmWings } from './draw.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const FONT = 'Pretendard, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
const font = (px, w = 900) => `${w} ${px}px ${FONT}`;
const PERSP = 7;          // 원근 세기 (클수록 멀리 있는 게 작게)
const JUDGE_D = 0.05;     // 고리 판정 구간 (내 앞 ± 이만큼, 약 0.15초)

export class Engine {
  constructor(canvas, sound) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.sound = sound;
    this.W = SCREEN.W; this.H = SCREEN.H;
    this.input = null;            // 카메라 (CameraVision)
    this.touchPlay = null;        // 📱 'solo' | 'duo'
    this.modeKey = 'normal'; this.mode = MODES.normal;
    this.state = 'idle'; this.paused = false; this.hold = false;
    this.handlers = {};
    this.tracker = new Tracker(); this.lastSeq = -1; this.lobbyBodies = [];
    this.birds = []; this.objs = []; this.fx = []; this.balloons = []; this.scenery = [];
    this.pointers = new Map(); this.keys = new Set();
    this.stageIdx = 0; this.stats = [];
    this.viewK = PERSON_VIEW.lobby;
    this.debug = false; this.t = 0; this.shake = 0; this.groundPhase = 0; this.sceneryT = 0;
    this.skyCache = null;
    this.juice = new Juice({ ink: INK, font }); // 잡기·성공 순간 손맛 (js/juice.js)
    loadArt(() => { this.skyCache = null; });
    this._bindTouch();
    this._last = performance.now();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  on(e, fn) { (this.handlers[e] ||= []).push(fn); }
  emit(e, ...a) { (this.handlers[e] || []).forEach((fn) => { try { fn(...a); } catch (err) { console.warn(err); } }); }

  resize(W, H) {
    W = Math.round(W); H = Math.round(H);
    if (W === this.W && H === this.H && this.cv.width === W) return;
    this.W = W; this.H = H; this.cv.width = W; this.cv.height = H; this.skyCache = null;
    for (const b of this.birds) this._clampBird(b);
  }
  setMode(k) { this.modeKey = MODES[k] ? k : 'normal'; this.mode = MODES[this.modeKey]; }
  setInput(v) { this.input = v; this.touchPlay = null; }
  setTouch(kind) { this.input = null; this.touchPlay = kind; }
  get camera() { return !!this.input; }
  get active() { return ['countdown', 'intro', 'play', 'clear'].includes(this.state); }
  get stage() { return STAGES[this.stageIdx] || STAGES[0]; }
  get u() { return Math.min(this.W, this.H) / 720; }
  get travel() { return RULES.TRAVEL_SEC * this.mode.travel; }

  // 카메라 속 사람 자리: 대기실은 크게, 나는 동안은 아래 가운데 작게
  get view() {
    const k = this.viewK, w = this.W * k, h = this.H * k;
    return { ox: (this.W - w) / 2, oy: this.H - h, w, h };
  }
  get fullView() { return { ox: 0, oy: 0, w: this.W, h: this.H }; }

  // 원근: 거리 d (1 = 저 멀리 지평선, 0 = 새가 있는 곳, 음수 = 지나감)
  get proj() {
    const W = this.W, H = this.H, vx = W / 2, hy = H * 0.44, gy = H * 1.12;
    const s = (d) => 1 / (1 + Math.max(d, -0.125) * PERSP);
    return {
      hy, s,
      at: (wx, wy, d) => { const k = s(d); return [vx + (wx - vx) * k, hy + (wy - hy) * k, k]; },
      groundY: (d) => hy + (gy - hy) * s(d),
      groundX: (wx, d) => vx + (wx - vx) * s(d),
    };
  }

  // 새가 날 수 있는 칸: 둘이면 화면 반씩
  lane(i, n = this.birds.length) {
    const W = this.W, m = 80 * this.u;
    if (n >= 2) return i === 0 ? { x0: m, x1: W / 2 - 24 } : { x0: W / 2 + 24, x1: W - m };
    return { x0: m, x1: W - m };
  }
  get yTop() { return this.H * 0.13; }
  get yBot() { return this.H * (this.camera ? 0.74 : 0.84); }

  // ───────── 흐름 ─────────
  pause() { if (this.active) this.paused = true; }
  resume() { this.paused = false; this._last = performance.now(); }
  stop() { this.state = 'idle'; this.paused = false; this.hold = false; this.objs = []; this.balloons = []; }

  // 첫 화면·팝업 뒤: 하늘을 계속 날아가고, 제목 양옆에서 새 두 마리가 푸덕푸덕 (소리 없음)
  startDemo() {
    this.state = 'demo'; this.paused = false; this.hold = false;
    this.birds = []; this.objs = []; this.balloons = [];
    this.stageIdx = Math.floor(Math.random() * STAGES.length); this.skyCache = null;
  }

  enterLobby() {
    this.state = 'lobby'; this.paused = false; this.hold = false; this.objs = []; this.fx = [];
    this.stageIdx = 0; this.skyCache = null; this.viewK = PERSON_VIEW.lobby;
    if (this.touchPlay) this._buildTouchBirds(); else this.birds = [];
    this.balloons = this.camera ? [this._balloon(this.W / 2, this.H * 0.2, '시작!', 'start', '#ff6b6b')] : [];
  }

  // 경기 시작 (언제나 1구간부터, 끝까지 날면 기록 1개)
  //  처음이면 경기 대신 따라 하기부터 (js/learn.js). 다 하면 start(true) 로 진짜 경기 시작
  start(learned = false) {
    if (learned) this.birds = this.birds.map((q) => Object.assign(this._bird(q.kind, q.i, q.name, this.birds.length), { x: q.x, y: q.y }));
    else if (this.camera) {
      const bodies = this.lobbyBodies.length ? this.lobbyBodies : this.tracker.preview(this.input.persons || [], this.fullView, MAX_PLAYERS);
      if (!bodies.length) { this.emit('need-people'); return false; }
      this.tracker.lock(bodies.slice(0, MAX_PLAYERS));
      const n = this.tracker.slots.length;
      const old = this.birds;
      this.birds = this.tracker.slots.map((_, i) => {
        const b = this._bird('cam', i, n > 1 ? PLAYER_COLORS[i].name : '나', n);
        if (old[i]) { b.x = old[i].x; b.y = old[i].y; }
        return b;
      });
    } else this._buildTouchBirds();
    for (const b of this.birds) this._clampBird(b);
    this.stageIdx = 0; this.stats = [];
    this.balloons = []; this.objs = []; this.fx = []; this.stars = [];
    if (!learned && this.wantLearn?.()) { this.paused = false; this.hold = false; this.emit('learn'); return true; }
    this.state = 'countdown'; this.cd = RULES.COUNTDOWN_SEC; this._lastCd = -1;
    this.paused = false; this.hold = false; this.absentMs = 0; this.backMs = 0;
    this.emit('countdown');
    return true;
  }

  _buildTouchBirds() {
    const duo = this.touchPlay === 'duo', n = duo ? 2 : 1;
    this.birds = Array.from({ length: n }, (_, i) => this._bird('touch', i, duo ? `${i + 1}P` : '나', n));
  }

  _bird(kind, i, name, n = 1) {
    const ln = this.lane(i, n);
    return {
      kind, i, color: PLAYER_COLORS[i], name, x: (ln.x0 + ln.x1) / 2, y: this.H * 0.45, vx: 0, vy: 0,
      wing: 0, tilt: 0, tiltRaw: 0, look: 0, stun: 0, idle: 0,
      score: 0, rings: 0, perfects: 0, stars: 0, combo: 0, best: 0,
      ctl: null, target: null, flapCd: 0, armUp: 0,
    };
  }
  _balloon(x, y, label, action, color) { return { x, y, r: 62, label, action, color, born: this.t, popped: 0 }; }

  // 구간 하나의 계획: 고리·별·먹구름이 언제 어디서 나올지
  _beginStagePlan() {
    const st = this.stage, mode = this.mode, n = mode.rings, every = mode.every;
    const L = Math.max(1, this.birds.length), H = this.H, u = this.u;
    const yMid = (this.yTop + this.yBot) / 2, yR = (this.yBot - this.yTop) / 2;
    const r = mode.radius * u;
    const items = [];
    const last = Array.from({ length: L }, (_, i) => { const ln = this.lane(i, L); return [(ln.x0 + ln.x1) / 2, yMid]; });
    const pos = [];
    const shapes = ['gentle', 'wave', 'zigzag', 'updown'];
    for (let k = 0; k < n; k++) {
      const lane = k % L, q = Math.floor(k / L), ln = this.lane(lane, L);
      const cx = (ln.x0 + ln.x1) / 2, hw = (ln.x1 - ln.x0) / 2, sp = mode.spread;
      const shape = st.path === 'mix' ? shapes[Math.floor(Math.random() * 4)] : st.path;
      let x = cx, y = yMid;
      if (shape === 'gentle') { x = cx + Math.sin(q * 0.9 + 0.5) * hw * 0.35 * sp; y = yMid + Math.sin(q * 0.7 + 1) * yR * 0.3 * sp; }
      else if (shape === 'wave') { x = cx + Math.sin(q * 0.75) * hw * 0.55 * sp; y = yMid + Math.cos(q * 1.3) * yR * 0.35 * sp; }
      else if (shape === 'zigzag') { x = cx + (q % 2 ? 1 : -1) * hw * 0.45 * sp + rnd(-20, 20); y = yMid + rnd(-0.3, 0.3) * yR * sp; }
      else if (shape === 'updown') { x = cx + rnd(-0.25, 0.25) * hw * sp; y = yMid + (q % 2 ? -1 : 1) * yR * 0.5 * sp; }
      // 앞 고리에서 갈 수 있는 거리 안으로
      const [lx, ly] = last[lane];
      const gap = every * L, mx = RULES.STEER * gap * 0.45, my = yR * 0.9;
      x = clamp(x, lx - mx, lx + mx); y = clamp(y, ly - my, ly + my);
      x = clamp(x, ln.x0 + r * 0.6, ln.x1 - r * 0.6);
      y = clamp(y, this.yTop + r * 0.5, this.yBot - r * 0.4);
      last[lane] = [x, y]; pos.push([x, y, lane]);
      items.push({ type: 'ring', t: 0.8 + k * every, wx: x, wy: y, r, lane, color: L > 1 ? PLAYER_COLORS[lane].main : '#ff9f43' });
    }
    // 금빛 별: 고리 사이, 길에서 조금 벗어난 곳 (욕심 내면 다음 고리가 바빠짐)
    for (let j = 0; j < RULES.STARS_PER_STAGE; j++) {
      const k = clamp(Math.floor(((j + 1) * n) / (RULES.STARS_PER_STAGE + 1)), 0, n - 2);
      const a = pos[k], b = pos[Math.min(n - 1, k + L)] || a, ln = this.lane(a[2], L);
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = clamp((a[0] + b[0]) / 2 + side * rnd(60, 120) * u * mode.spread, ln.x0 + 30, ln.x1 - 30);
      const y = clamp((a[1] + b[1]) / 2 + rnd(-70, 70) * u * mode.spread, this.yTop + 20, this.yBot - 20);
      items.push({ type: 'star', t: 0.8 + (k + L / 2) * every, wx: x, wy: y, r: 30 * u, lane: a[2] });
    }
    // 먹구름: 일반 모드, 3구간부터. 두 고리 사이 길에 살짝 걸치게
    const storms = mode.storms ? st.storms : 0;
    for (let j = 0; j < storms; j++) {
      const k = clamp(Math.floor(((j + 0.6) * n) / (storms + 0.4)), 0, n - 1 - L);
      const a = pos[k], b = pos[k + L] || a, ln = this.lane(a[2], L);
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = clamp((a[0] + b[0]) / 2 + side * 62 * u, ln.x0 + 40, ln.x1 - 40);
      const y = clamp((a[1] + b[1]) / 2 + rnd(-30, 30) * u, this.yTop + 30, this.yBot - 30);
      items.push({ type: 'storm', t: 0.8 + (k + L / 2) * every, wx: x, wy: y, r: 58 * u, lane: a[2] });
    }
    items.sort((p, q) => p.t - q.t);
    this.plan = { items, next: 0, end: 0.8 + (n - 1) * every + this.travel + 0.9, rings: n };
    this.stageT = 0; this.objs = [];
    for (const bd of this.birds) bd.stat = { r: 0, p: 0, s: 0 };
  }

  _beginStage() {
    this._beginStagePlan();
    this.state = 'intro'; this.introT = 0; this.skyCache = null;
    this.sound.startBgm(this.stage.key, this.stage.tempo);
    this.emit('stage', this.stageIdx);
  }

  _stageClear() {
    const s = { r: 0, p: 0, s: 0 };
    for (const b of this.birds) { s.r += b.stat.r; s.p += b.stat.p; s.s += b.stat.s; }
    this.stats.push(s);
    this.state = 'clear'; this.clearT = 0;
    this.sound.stopBgm();
    if (this.stageIdx + 1 >= STAGES.length) this.sound.allClear(); else this.sound.stageClear();
    this._confetti();
  }

  _finish() {
    this.state = 'over'; this.objs = [];
    this.sound.stopBgm();
    if (this.camera) this.balloons = [this._balloon(this.W / 2, this.H * 0.2, '한 번 더!', 'retry', '#ff6b6b')];
    const total = this.stats.reduce((a, s) => a + s.r * RULES.RING_POINTS + s.p * RULES.PERFECT_POINTS + s.s * RULES.STAR_POINTS, 0);
    this.emit('over', {
      score: total, stats: this.stats.map((s) => ({ ...s })),
      rings: this.stats.reduce((a, s) => a + s.r, 0), ringsMax: this.mode.rings * STAGES.length,
      perfects: this.stats.reduce((a, s) => a + s.p, 0), stars: this.stats.reduce((a, s) => a + s.s, 0),
      best: Math.max(0, ...this.birds.map((b) => b.best)),
      birds: this.birds.map((b) => ({ name: b.name, score: b.score })),
      mode: this.modeKey, input: this.camera ? 'camera' : 'touch', players: this.birds.length,
    });
  }

  // ───────── 매 프레임 ─────────
  _tick(now) {
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    this.t += dt;
    try { this.update(dt); this.draw(); } catch (e) { console.error(e); }
    requestAnimationFrame(this._tick);
  }

  update(dt) {
    const inp = this.input;
    if (inp) inp.updatePerson?.();
    // 카메라 인식 결과가 새로 왔으면 사람 위치 갱신
    this.newPose = false;
    if (inp && inp.poseSeq !== this.lastSeq) {
      this.lastSeq = inp.poseSeq; this.newPose = true;
      const now = performance.now(); this.poseDt = clamp((now - (this._lastPoseT || now - 66)) / 1000, 0.01, 0.2); this._lastPoseT = now;
      if (this.state === 'lobby' || this.state === 'over') this.lobbyBodies = this.tracker.preview(inp.persons || [], this.fullView, MAX_PLAYERS);
      else if (this.tracker.slots.length) this.tracker.update(inp.persons || [], this.fullView, this.W);
    }
    const wantK = this.state === 'lobby' || this.state === 'over' ? PERSON_VIEW.lobby : PERSON_VIEW.fly;
    this.viewK += (wantK - this.viewK) * Math.min(1, dt * 3);
    this._updateFx(dt);
    this._updateBalloons(dt);
    if (this.paused) return;

    // 땅·풍경은 늘 앞으로 흐름 (나는 느낌)
    this._flow(dt);

    if (this.state === 'demo') return;
    if (this.state === 'lobby') { this._lobby(dt); return; }
    if (this.state === 'over') { this._lobby(dt); return; }
    if (this.state === 'learn') { this._controls(dt); for (const b of this.birds) this._physics(b, dt); this.learnStep(dt); return; }
    if (!this.active) return;

    // 카메라: 아무도 안 보이면 잠깐 멈춤
    if (this.camera && (this.state === 'play' || this.state === 'intro')) {
      const any = this.birds.some((b) => this.tracker.visible(b.i, 700));
      if (!any) { this.absentMs += dt * 1000; this.backMs = 0; if (this.absentMs > RULES.ABSENT_PAUSE_MS) this.hold = true; }
      else { this.absentMs = 0; if (this.hold) { this.backMs += dt * 1000; if (this.backMs > RULES.RETURN_MS) this.hold = false; } }
      if (this.hold) return;
    }

    this._controls(dt);
    for (const b of this.birds) this._physics(b, dt);

    if (this.state === 'countdown') {
      this.cd -= dt;
      const n = Math.ceil(this.cd);
      if (n !== this._lastCd && n > 0) { this._lastCd = n; this.sound.beep(false); }
      if (this.cd <= 0) { this.sound.beep(true); this._beginStage(); }
    } else if (this.state === 'intro') {
      this.introT += dt;
      if (this.introT >= RULES.INTRO_SEC) this.state = 'play';
    } else if (this.state === 'play') {
      this._play(dt);
    } else if (this.state === 'clear') {
      this.clearT += dt;
      if (this.clearT >= RULES.CLEAR_SEC) {
        if (this.stageIdx + 1 >= STAGES.length) this._finish();
        else { this.stageIdx++; this._beginStage(); }
      }
    }
  }

  _flow(dt) {
    const N = 9;
    this.groundPhase = (this.groundPhase + dt / this.travel * N) % 1;
    this.sceneryT -= dt;
    if (this.sceneryT <= 0) {
      this.sceneryT = rnd(0.45, 0.9);
      const side = Math.random() < 0.5 ? -1 : 1, W = this.W;
      const wx = side < 0 ? -W * rnd(0.25, 0.9) : W * (1 + rnd(0.25, 0.9));
      const kinds = this.stage.scenery;
      this.scenery.push({ kind: kinds[Math.floor(Math.random() * kinds.length)], wx, d: 1, k: rnd(0.8, 1.25) });
    }
    for (const s of this.scenery) s.d -= dt / this.travel;
    this.scenery = this.scenery.filter((s) => s.d > -0.1);
  }

  // 고리가 다가오고, 내 앞을 지날 때 판정
  _play(dt) {
    this.stageT += dt;
    const p = this.plan;
    while (p.next < p.items.length && p.items[p.next].t <= this.stageT) {
      const it = p.items[p.next++];
      this.objs.push({ ...it, d: 1, best: this.birds.map(() => 1e9), done: false, hit: null });
    }
    const step = dt / this.travel;
    for (const o of this.objs) {
      o.d -= step;
      if (o.resolved) continue;
      if (o.d < JUDGE_D) {
        this.birds.forEach((b, i) => {
          const dd = Math.hypot(b.x - o.wx, b.y - o.wy);
          if (dd < o.best[i]) o.best[i] = dd;
        });
        // 별·먹구름은 닿는 순간 바로
        if (o.type !== 'ring') {
          this.birds.forEach((b, i) => {
            if (o.resolved) return;
            const R = 26 * this.u;
            if (o.best[i] < o.r + R) this._touchObj(o, b);
          });
        }
      }
      if (o.d < -JUDGE_D && !o.resolved) { o.resolved = true; if (o.type === 'ring') this._judgeRing(o); }
    }
    this.objs = this.objs.filter((o) => o.d > -0.13);
    if (this.stageT >= p.end && p.next >= p.items.length && !this.objs.some((o) => !o.resolved)) {
      this._stageClear();
    }
  }

  _judgeRing(o) {
    const R = 22 * this.u;
    let anyPass = false;
    this.birds.forEach((b, i) => {
      const dd = o.best[i];
      if (dd > o.r + R * 0.5) return;
      anyPass = true;
      const perfect = dd < o.r * RULES.PERFECT_RATIO;
      b.combo++; b.best = Math.max(b.best, b.combo);
      const pts = RULES.RING_POINTS + (perfect ? RULES.PERFECT_POINTS : 0);
      b.score += pts; b.rings++; b.stat.r++;
      if (perfect) { b.perfects++; b.stat.p++; }
      this.sound.ring(b.combo - 1, perfect);
      this.sound.pow(perfect ? 0.5 : 0.25);
      this._text(o.wx, o.wy + o.r + 34 * this.u, `+${pts}`, perfect ? '#ff6b9a' : '#ff9f43', 32);
      if (b.combo >= 3 && b.combo % 1 === 0) this._text(b.x, b.y + 56 * this.u, `${b.combo}연속!`, b.color.dark, 26);
      // 고리가 '팡' 하고 터지며 지나감. 새를 가리지 않게 가운데는 비워 둠
      this.juice.hit(o.wx, o.wy, { c: perfect ? '#ffd23f' : o.color, p: perfect ? 0.8 : 0.45, r: o.r, pow: false, word: perfect ? '한가운데!' : '', dy: -o.r - 24 * this.u });
      if (this.state === 'play') this.juice.fly(b.x, b.y, this.W / 2, 40, { n: perfect ? 5 : 2 });
    });
    o.done = anyPass;
    if (!anyPass) {
      const owner = this.birds[o.lane] || this.birds[0];
      if (owner) {
        if (owner.combo >= 3) this._text(owner.x, owner.y + 56 * this.u, '아깝다!', '#7a6b8f', 24);
        owner.combo = 0;
        if (o.best[owner.i] < o.r * 1.8) this.sound.near();
      }
    }
  }

  _touchObj(o, b) {
    o.resolved = true; o.hit = b.i;
    if (o.type === 'star') {
      o.done = true;
      b.score += RULES.STAR_POINTS; b.stars++; b.stat.s++; this.sound.star(); this.sound.pow(0.4);
      this.juice.hit(o.wx, o.wy, { c: '#ffd23f', p: 0.6, word: `+${RULES.STAR_POINTS}` });
      if (this.state === 'play') this.juice.fly(o.wx, o.wy, this.W / 2, 40, { n: 5 });
    } else if (o.type === 'storm') {
      if (b.stun > 0) return;
      b.stun = RULES.STUN_SEC; b.combo = 0; b.vy = Math.max(b.vy, 60);
      this.sound.zap(); this.sound.pow(0.8); this.shake = Math.max(this.shake, 6);
      this.juice.hit(b.x, b.y, { c: '#ffe14d', p: 0.75, word: '찌릿!', wc: '#6d7596' });
      if (this.touchPlay) this.juice.buzz([30, 30, 30]);
    }
  }

  // ───────── 조작 ─────────
  _controls(dt) {
    for (const b of this.birds) {
      b.flapCd = Math.max(0, b.flapCd - dt);
      if (b.kind === 'cam') {
        const s = this.tracker.slots[b.i];
        if (s?.body && s.fresh && this.newPose) this._camControl(b, s.body);
        if (!this.tracker.visible(b.i, 700)) b.tiltRaw *= 0.9;
        this._steer(b, -this._steerAmt(b.tiltRaw), dt);
      } else if (b.kind === 'touch') {
        let tx = b.target;
        // PC 키보드 (확인용): 1번 새 = ← → ↑/스페이스, 2번 새 = A D W
        const kl = b.i === 0 ? 'ArrowLeft' : 'KeyA', kr = b.i === 0 ? 'ArrowRight' : 'KeyD';
        if (this.keys.has(kl)) tx = b.x - 200; else if (this.keys.has(kr)) tx = b.x + 200;
        const want = tx == null ? 0 : clamp((tx - b.x) * RULES.TOUCH_FOLLOW, -RULES.STEER, RULES.STEER) / RULES.STEER;
        this._steer(b, want, dt);
      }
      if (this.state === 'learn' || (this.mode.help > 0 && this.state === 'play')) this._assist(b, dt);
    }
  }

  // 기울기 → 옆으로 가는 양 (-1~1)
  _steerAmt(t) {
    const a = Math.abs(t);
    if (a < RULES.TILT_DEAD) return 0;
    return Math.sign(t) * clamp((a - RULES.TILT_DEAD) / (RULES.TILT_FULL - RULES.TILT_DEAD), 0, 1);
  }
  _steer(b, amt, dt) {
    const target = amt * RULES.STEER;
    b.vx += (target - b.vx) * Math.min(1, dt * 7);
  }

  // 카메라: 두 손목 높이(어깨 기준, 어깨 폭 단위)로 펄럭임, 두 손목을 잇는 선의 기울기로 방향
  _camControl(b, body) {
    const ok = (k) => body.v[k] > 0.35, bb = body.b, sy = body.scy;
    const hs = [];
    if (ok(15)) hs.push((body.y[15] - sy) / bb);
    if (ok(16)) hs.push((body.y[16] - sy) / bb);
    // 기울기: 화면 왼쪽 손이 더 아래면 +
    if (ok(15) && ok(16)) {
      const [l, r] = body.x[15] < body.x[16] ? [15, 16] : [16, 15];
      const span = Math.max(Math.abs(body.x[r] - body.x[l]), bb);
      const raw = (body.y[l] - body.y[r]) / span;
      b.tiltRaw += (raw - b.tiltRaw) * 0.55;
    } else if (ok(11) && ok(12)) {
      const [l, r] = body.x[11] < body.x[12] ? [11, 12] : [12, 11];
      const raw = ((body.y[l] - body.y[r]) / Math.max(Math.abs(body.x[r] - body.x[l]), 1)) * 2.2;
      b.tiltRaw += (raw - b.tiltRaw) * 0.4;
    } else b.tiltRaw *= 0.8;
    b.armUp = hs.length ? hs.reduce((a, q) => a + q, 0) / hs.length : 1.5;
    if (!(hs.length === 2 || (this.mode.oneArm && hs.length === 1))) return;
    this._flapDetect(b, b.armUp, this.poseDt || 0.066);
  }

  // 펄럭 찾기: 손이 올라갔다가(가장 높은 곳 기억) 일정 이상 빠르게 내려오면 한 번
  _flapDetect(b, h, dt) {
    const m = this.mode;
    let c = b.ctl;
    if (!c) { c = b.ctl = { armed: true, top: h, bottom: h, lastH: h, speed: 0 }; return; }
    const v = (h - c.lastH) / dt;          // + = 내려가는 중
    c.speed = c.speed * 0.4 + v * 0.6; c.lastH = h;
    if (c.armed) {
      c.top = Math.min(c.top, h);
      const drop = h - c.top;
      if (drop >= RULES.FLAP_STROKE * m.flap && c.speed > RULES.FLAP_MIN_SPEED * m.flap) {
        this.flap(b, clamp(drop / 1.1, 0.6, 1.25));
        c.armed = false; c.bottom = h;
      }
    } else {
      c.bottom = Math.max(c.bottom, h);
      if (c.bottom - h >= RULES.FLAP_REARM) { c.armed = true; c.top = h; }
    }
  }

  flap(b, strength = 1) {
    if (b.stun > 0 || b.flapCd > 0) return;
    const up = RULES.FLAP_UP * strength; b.flaps = (b.flaps || 0) + 1;
    b.vy = Math.max(-RULES.RISE_MAX, Math.min(b.vy, 0) - up);
    b.wing = 1; b.idle = 0; b.flapCd = 0.12;
    this.sound.flap(strength);
  }

  // 아기 모드: 다음 고리 쪽으로 살살 끌어 줌
  _assist(b, dt) {
    const o = this.objs.filter((q) => !q.resolved && q.type === 'ring' && (q.lane === b.i || this.birds.length === 1) && q.d < 0.75).sort((p, q) => p.d - q.d)[0];
    if (!o) return;
    const k = (this.mode.help || 0.3) * dt * 1.6;
    b.x += (o.wx - b.x) * k; b.y += (o.wy - b.y) * k * 0.8;
  }

  _physics(b, dt) {
    const m = this.mode;
    if (b.stun > 0) { b.stun = Math.max(0, b.stun - dt); b.vx *= 0.9; }
    b.vy += RULES.GRAVITY * m.gravity * dt;
    const sink = RULES.SINK_MAX * m.sink;
    if (b.vy > sink) b.vy += (sink - b.vy) * Math.min(1, dt * 6);
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.wing = Math.max(0, b.wing - dt * 2.6);
    b.idle += dt;
    b.tilt += (b.vx / RULES.STEER - b.tilt) * Math.min(1, dt * 8);
    const lookTo = Math.abs(b.tilt) > 0.15 ? Math.sign(b.tilt) : Math.sin(this.t * 0.7 + b.i * 2) > 0 ? 0.6 : -0.6;
    b.look += (lookTo - b.look) * Math.min(1, dt * 4);
    this._clampBird(b);
  }
  _clampBird(b) {
    const ln = this.lane(b.i);
    if (b.x < ln.x0) { b.x = ln.x0; b.vx = Math.max(0, b.vx); }
    if (b.x > ln.x1) { b.x = ln.x1; b.vx = Math.min(0, b.vx); }
    if (b.y > this.yBot) { b.y = this.yBot; b.vy = Math.min(b.vy, 0); }
    if (b.y < this.yTop) { b.y = this.yTop; b.vy = Math.max(b.vy, 0); }
  }

  // 대기실: 보이는 사람마다 새 한 마리. 팔을 펄럭이면 연습으로 날아 봄
  _lobby(dt) {
    if (this.camera) {
      const bodies = this.lobbyBodies;
      if (bodies.length !== this.birds.length) {
        const old = this.birds;
        this.birds = bodies.map((_, i) => { const b = this._bird('cam', i, bodies.length > 1 ? PLAYER_COLORS[i].name : '나', bodies.length); if (old[i]) { b.x = old[i].x; b.y = old[i].y; b.ctl = old[i].ctl; } return b; });
      }
      this.birds.forEach((b, i) => {
        if (this.newPose && bodies[i]) this._camControl(b, bodies[i]);
        this._steer(b, -this._steerAmt(b.tiltRaw), dt);
        this._physics(b, dt);
      });
    } else {
      this._controls(dt);
      for (const b of this.birds) this._physics(b, dt);
    }
  }

  // ───────── 효과 ─────────
  _text(x, y, text, color, size = 30) { this.fx.push({ kind: 'text', x, y, text, color, size, age: 0, life: 1.1 }); }
  _spark(p, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(120, 420);
      this.fx.push({ kind: 'spark', x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, color, age: 0, life: rnd(0.4, 0.8), r: rnd(3, 7) });
    }
  }
  _confetti() {
    const cols = ['#ff6b6b', '#ffd93d', '#3ecfb2', '#4d96ff', '#9b5de5', '#ff9a3c'];
    for (let i = 0; i < 90; i++) this.fx.push({ kind: 'conf', x: rnd(0, this.W), y: rnd(-200, -10), vx: rnd(-60, 60), vy: rnd(120, 300), rot: rnd(0, 6), vr: rnd(-6, 6), color: cols[i % cols.length], age: 0, life: 3.2 });
  }
  _updateFx(dt) {
    this.juice.update(dt);
    for (const f of this.fx) {
      f.age += dt;
      if (f.kind === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 700 * dt; }
      else if (f.kind === 'conf') { f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
      else if (f.kind === 'text') f.y -= 40 * dt;
    }
    this.fx = this.fx.filter((f) => f.age < f.life);
    this.shake = Math.max(0, this.shake - dt * 40);
  }

  // 카메라 대기실·결과 화면의 풍선: 손으로 톡 치면 시작
  _updateBalloons(dt) {
    if (!this.balloons.length || !this.camera) return;
    const v = this.view, W = this.W, H = this.H;
    for (const b of this.balloons) {
      if (b.popped) { b.popped += dt; continue; }
      if (this.t - b.born < 0.8) continue;
      for (const body of this.lobbyBodies) {
        const hit = body.hands.some((h) => {
          const hx = v.ox + (h.x / W) * v.w, hy = v.oy + (h.y / H) * v.h, hr = h.r * this.viewK;
          return Math.hypot(hx - b.x, hy - b.y) < b.r + hr * 0.6;
        });
        if (hit) { this.popBalloon(b); break; }
      }
    }
    this.balloons = this.balloons.filter((b) => !b.popped || b.popped < 0.5);
  }
  popBalloon(b) {
    if (b.popped) return;
    b.popped = 0.001; this.sound.pop(); this.sound.pow(0.5); this.juice.hit(b.x, b.y, { c: b.color, p: 0.7 });
    if (b.action === 'start') { if (!this.start()) b.popped = 0; }
    else this.emit('balloon', b.action);
  }

  // ───────── 📱 터치 ─────────
  _bindTouch() {
    const cv = this.cv;
    const loc = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * cv.width, y: (e.clientY - r.top) / r.height * cv.height }; };
    const birdAt = (x) => (this.birds.length > 1 && x > this.W / 2 ? this.birds[1] : this.birds[0]);
    const can = () => this.touchPlay && !this.paused && ['lobby', 'learn', 'countdown', 'intro', 'play', 'clear'].includes(this.state);
    cv.addEventListener('pointerdown', (e) => {
      if (!can()) return;
      const q = loc(e), b = birdAt(q.x);
      if (!b) return;
      this.pointers.set(e.pointerId, { b });
      b.target = q.x; this.flap(b, 1);
    });
    cv.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId); if (!p) return;
      p.b.target = loc(e).x;
    });
    const up = (e) => {
      const p = this.pointers.get(e.pointerId); if (!p) return;
      this.pointers.delete(e.pointerId);
      if (![...this.pointers.values()].some((q) => q.b === p.b)) p.b.target = null;
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => {
      if (!can() || e.target instanceof HTMLInputElement || e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); if (this.birds[0]) this.flap(this.birds[0], 1); }
      if (e.code === 'KeyW' && this.birds[1]) this.flap(this.birds[1], 1);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  // ───────── 그리기 ─────────
  draw() {
    const c = this.c, W = this.W, H = this.H, P = this.proj;
    c.save();
    this.juice.fit(this.W, this.H); this.juice.push(c);
    if (this.shake > 0) c.translate(rnd(-this.shake, this.shake), rnd(-this.shake, this.shake) * 0.6);
    this._drawWorld(P);
    // 카메라 속 사람 + 팔에 날개
    if (this.camera && this.input?.hasFrame) {
      const v = this.view;
      c.save(); c.globalAlpha = this.viewK < 0.7 ? 0.9 : 1;
      c.drawImage(this.input.person, v.ox, v.oy, v.w, v.h);
      c.restore();
      this._drawWings();
    }
    // 아직 내 앞에 안 온 것들 (먼 것부터)
    const far = this.objs.filter((o) => o.d >= 0).sort((a, b) => b.d - a.d);
    const next = new Set();
    for (const b of this.birds) {
      const o = this.objs.filter((q) => !q.resolved && q.type === 'ring' && (q.lane === b.i || this.birds.length === 1)).sort((p, q) => p.d - q.d)[0];
      if (o) next.add(o);
    }
    for (const o of far) this._drawObj(o, P, next.has(o));
    if (this.mode.help > 0 && this.state === 'play') this._drawGuides(next, P);
    for (const s of this.stars || []) if (!s.got) drawGoldStar(c, s.x, s.b.y, 34 * this.u, this.t); // 따라 하기: 옆에서 기다리는 별
    // 새
    const R = 30 * this.u;
    for (const b of this.birds) {
      drawBird(c, b.x, b.y, R, { color: b.color, colorIdx: b.i, tilt: b.tilt, wing: b.wing, look: b.look, stun: b.stun, t: this.t });
      if (this.birds.length > 1 || this.camera) this._tag(b, R);
    }
    // 지나간 것들 (내 앞으로 커지며 사라짐)
    for (const o of this.objs.filter((q) => q.d < 0).sort((a, b) => b.d - a.d)) this._drawObj(o, P, false);
    if (this.state === 'demo') this._drawTitleBirds();
    this._drawHud();
    this._drawBalloons();
    this._drawFx(); this.juice.draw(c);
    this._drawOverlay();
    c.restore();
    if (this.debug) this._drawDebug();
  }

  _drawWorld(P) {
    const c = this.c, W = this.W, H = this.H, st = this.stage;
    const key = `${W}x${H}:${st.id}:${ART_V()}`;
    if (!this.skyCache || this.skyCache.key !== key) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = Math.ceil(P.hy) + 2;
      paintSky(cv.getContext('2d'), W, H, P.hy, st);
      this.skyCache = { key, cv };
    }
    c.drawImage(this.skyCache.cv, 0, 0);
    paintGround(c, W, H, P.hy, st, this.groundPhase, P);
    for (const s of [...this.scenery].sort((a, b) => b.d - a.d)) {
      drawScenery(c, s.kind, P.groundX(s.wx, s.d), P.groundY(s.d), P.s(s.d) * s.k * (H / 720), this.t);
    }
    // 고리 그림자 (얼마나 가까운지 알려 줌)
    c.save(); c.fillStyle = 'rgba(0,0,0,0.13)';
    for (const o of this.objs) {
      if (o.d < 0 || o.type === 'storm') continue;
      const k = P.s(o.d), x = P.groundX(o.wx, o.d), y = P.groundY(o.d);
      c.beginPath(); c.ellipse(x, y, o.r * k * 0.9, o.r * k * 0.18, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // 첫 화면의 새 두 마리: 제목을 가리지 않게 가로 화면은 양옆, 세로 화면은 위쪽
  _drawTitleBirds() {
    const W = this.W, H = this.H, u = this.u, t = this.t, wide = W > H;
    const spots = wide ? [[0.15, 0.42, 250], [0.85, 0.5, 225]] : [[0.3, 0.17, 220], [0.74, 0.26, 180]];
    spots.forEach(([fx, fy, h], i) => {
      const beat = t * 7.5 + i * 1.7, x = W * fx + Math.sin(t * 0.9 + i * 2) * 22 * u, y = H * fy + Math.sin(t * 1.4 + i) * 26 * u;
      const c = this.c, flap = Math.sin(beat);
      c.save(); c.translate(x, y - flap * 7 * u); c.rotate(Math.sin(t * 0.9 + i * 2) * 0.12);
      c.scale(1 + flap * 0.05, 1 - flap * 0.05);
      if (!drawHappyBird(c, 0, 0, h * u, i)) drawBird(c, 0, 0, h * 0.2 * u, { color: PLAYER_COLORS[i], colorIdx: i, wing: (flap + 1) / 2, look: i ? -1 : 1, t });
      c.restore();
    });
  }

  _drawObj(o, P, isNext) {
    const c = this.c;
    const [x, y, k] = P.at(o.wx, o.wy, o.d);
    const fade = o.d < 0 ? clamp(1 + o.d / 0.13, 0, 1) : clamp((1 - o.d) / 0.12, 0, 1);
    if (o.type === 'ring') drawRing(c, x, y, o.r * k, o.color, { alpha: fade, next: isNext, t: this.t, done: o.done });
    else if (o.type === 'star') { if (!o.done) { c.save(); c.globalAlpha = fade; drawGoldStar(c, x, y, o.r * k, this.t); c.restore(); } }
    else if (o.type === 'storm') { c.save(); c.globalAlpha = fade * (o.d < 0 ? 0.6 : 1); drawStorm(c, x, y, o.r * k, this.t); c.restore(); }
  }

  // 아기 모드: 새에서 다음 고리까지 점선
  _drawGuides(next, P) {
    const c = this.c;
    c.save(); c.setLineDash([8, 10]); c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,0.7)';
    for (const o of next) {
      if (o.d > 0.7) continue;
      const b = this.birds[o.lane] || this.birds[0];
      const [x, y] = P.at(o.wx, o.wy, o.d);
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(x, y); c.stroke();
    }
    c.restore();
  }

  _drawWings() {
    const c = this.c, v = this.view, W = this.W, H = this.H;
    const list = this.state === 'lobby' || this.state === 'over'
      ? this.lobbyBodies.map((body, i) => ({ body, i }))
      : this.tracker.slots.map((s, i) => ({ body: s.body, i }));
    for (const { body, i } of list) {
      if (!body) continue;
      const bird = this.birds[i];
      const P = (k) => [v.ox + (body.x[k] / W) * v.w, v.oy + (body.y[k] / H) * v.h];
      drawArmWings(c, P, (k) => body.v[k], PLAYER_COLORS[i] || PLAYER_COLORS[0], bird ? bird.wing : 0);
    }
  }

  _tag(b, R) {
    const c = this.c;
    c.save(); c.font = font(Math.round(18 * this.u + 4)); c.textAlign = 'center'; c.textBaseline = 'middle';
    const text = this.birds.length > 1 ? `${b.name} ${b.score}` : b.name;
    const w = c.measureText(text).width + 18, x = b.x, y = b.y - R * 2.15;
    c.fillStyle = b.color.main; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.roundRect(x - w / 2, y - 14, w, 28, 14); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillText(text, x, y + 1);
    c.restore();
  }

  _pill(x, y, text, bg, fg, size = 24) {
    const c = this.c;
    c.save(); c.font = font(size); c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + size * 1.1, h = size * 1.7;
    c.fillStyle = 'rgba(18,38,79,0.28)'; c.beginPath(); c.roundRect(x - w / 2, y - h / 2 + 4, w, h, h / 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = fg; c.fillText(text, x, y + 1);
    c.restore();
  }

  _drawHud() {
    if (!['countdown', 'intro', 'play', 'clear'].includes(this.state)) return;
    const c = this.c, W = this.W;
    const total = this.birds.reduce((a, b) => a + b.score, 0);
    this._pill(W / 2, 40, `${total}점`, '#fff', INK, 30);
    const st = this.stage;
    c.save(); c.font = font(20); c.textAlign = 'left'; c.textBaseline = 'middle';
    const label = `${this.stageIdx + 1}/${STAGES.length} ${st.name}`;
    const lw = c.measureText(label).width + 26;
    c.restore();
    this._pill(24 + lw / 2, 40, label, 'rgba(255,255,255,0.88)', INK, 20);
    // 구간 진행 막대
    if (this.plan) {
      const p = clamp(this.stageT / this.plan.end, 0, 1), bw = Math.min(260, W * 0.22), x = 24, y = 72;
      c.save(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.strokeStyle = INK; c.lineWidth = 2;
      c.beginPath(); c.roundRect(x, y, bw, 12, 6); c.fill(); c.stroke();
      c.fillStyle = '#ff9f43'; c.beginPath(); c.roundRect(x, y, Math.max(12, bw * p), 12, 6); c.fill();
      c.restore();
    }
  }

  _drawBalloons() {
    const c = this.c;
    for (const b of this.balloons) {
      const bob = Math.sin(this.t * 2.4 + b.x) * 8, y = b.y + bob;
      const s = b.popped ? 1 + b.popped * 3 : clamp((this.t - b.born) / 0.4, 0.2, 1);
      c.save(); c.globalAlpha = b.popped ? clamp(1 - b.popped * 2, 0, 1) : 1;
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(b.x, y + b.r * s); c.quadraticCurveTo(b.x + 10, y + b.r * s + 40, b.x, y + b.r * s + 80); c.stroke();
      c.fillStyle = b.color; c.lineWidth = 5;
      c.beginPath(); c.ellipse(b.x, y, b.r * 0.92 * s, b.r * s, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(b.x - b.r * 0.35 * s, y - b.r * 0.4 * s, b.r * 0.16 * s, b.r * 0.28 * s, -0.5, 0, 7); c.fill();
      c.font = font(Math.round(26 * s)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.lineWidth = 6; c.strokeStyle = INK; c.strokeText(b.label, b.x, y); c.fillText(b.label, b.x, y);
      c.restore();
    }
  }

  _drawFx() {
    const c = this.c;
    for (const f of this.fx) {
      const a = 1 - f.age / f.life;
      c.save();
      if (f.kind === 'spark') { c.globalAlpha = a; c.fillStyle = f.color; c.beginPath(); c.arc(f.x, f.y, f.r * a + 1, 0, 7); c.fill(); }
      else if (f.kind === 'conf') { c.globalAlpha = Math.min(1, a * 2); c.translate(f.x, f.y); c.rotate(f.rot); c.fillStyle = f.color; c.fillRect(-6, -3, 12, 6); }
      else if (f.kind === 'text') {
        c.globalAlpha = Math.min(1, a * 2); c.font = font(f.size); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 6; c.strokeStyle = '#fff'; c.strokeText(f.text, f.x, f.y); c.fillStyle = f.color; c.fillText(f.text, f.x, f.y);
      }
      c.restore();
    }
  }

  _drawOverlay() {
    const c = this.c, W = this.W, H = this.H;
    if (this.state === 'countdown') {
      const n = Math.max(1, Math.ceil(this.cd)), k = this.cd - Math.floor(this.cd);
      c.save(); c.translate(W / 2, H * 0.42); c.scale(1 + k * 0.4, 1 + k * 0.4);
      c.font = font(170); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 16; c.strokeStyle = INK; c.strokeText(String(n), 0, 0); c.fillStyle = '#ffd93d'; c.fillText(String(n), 0, 0);
      c.restore();
    }
    if (this.state === 'intro') this._introCard();
    if (this.state === 'clear') this._clearCard();
    if (this.state === 'lobby') this._lobbyText();
    // 오래 안 펄럭이고 바닥에 붙어 있으면 알려 줌
    if (this.state === 'play') {
      for (const b of this.birds) if (b.idle > 3 && b.y >= this.yBot - 2) this._pill(b.x, b.y - 90 * this.u, this.camera ? '팔을 푸덕푸덕!' : '톡톡 쳐서 날아요!', '#fff', INK, 22);
    }
    if (this.hold) {
      c.save(); c.fillStyle = 'rgba(20,12,50,0.55)'; c.fillRect(0, 0, W, H);
      this._pill(W / 2, H / 2, '화면 안에 서 주세요', '#fff', INK, 40); c.restore();
    }
    if (this.camera && this.input?.close?.on && ['lobby', 'play', 'intro', 'countdown'].includes(this.state)) {
      const cl = this.input.close, v = this.view;
      this._pill(clamp(v.ox + cl.x / this.W * v.w, 200, W - 200), clamp(v.oy + cl.y / this.H * v.h, 260, H - 120), '한 걸음 뒤로!', '#ffd93d', INK, 30);
    }
    if (this.paused) { c.save(); c.fillStyle = 'rgba(20,12,50,0.3)'; c.fillRect(0, 0, W, H); c.restore(); }
  }

  _card(x, y, w, h) {
    const c = this.c;
    c.save();
    c.beginPath(); c.roundRect(x, y + 7, w, h, 28); c.fillStyle = '#bcd0ea'; c.fill();
    c.beginPath(); c.roundRect(x, y, w, h, 28); c.fillStyle = '#fff'; c.fill(); c.restore();
  }

  _introCard() {
    const c = this.c, W = this.W, H = this.H, st = this.stage;
    const k = clamp(this.introT / 0.35, 0, 1), out = clamp((RULES.INTRO_SEC - this.introT) / 0.3, 0, 1);
    const w = Math.min(700, W - 40), h = 200, x = (W - w) / 2, y = H * 0.3 - (1 - k) * 60;
    c.save(); c.globalAlpha = Math.min(k, out);
    this._card(x, y, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = font(26); c.fillStyle = '#ff7a45'; c.fillText(`${this.stageIdx + 1}구간`, W / 2, y + 42);
    c.font = font(Math.min(58, w / 9)); c.fillStyle = INK; c.fillText(st.name, W / 2, y + 100);
    c.font = font(Math.min(24, w / 24), 800); c.fillStyle = '#5a4d72';
    c.fillText(this.mode.storms || !st.tip.includes('먹구름') ? st.tip : '고리 속으로 쏙쏙~', W / 2, y + 156);
    c.restore();
  }

  _clearCard() {
    const c = this.c, W = this.W, H = this.H;
    const k = clamp(this.clearT / 0.3, 0, 1);
    const w = Math.min(680, W - 40), h = 190, x = (W - w) / 2, y = H * 0.3;
    const s = this.stats[this.stats.length - 1] || { r: 0, p: 0, s: 0 };
    c.save(); c.globalAlpha = k;
    this._card(x, y, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const last = this.stageIdx + 1 >= STAGES.length;
    c.font = font(Math.min(48, w / 12)); c.fillStyle = '#ff7a45';
    c.fillText(last ? '끝까지 날았어요!' : `${this.stage.name} 통과!`, W / 2, y + 60);
    c.font = font(Math.min(26, w / 22), 800); c.fillStyle = INK;
    c.fillText(`고리 ${s.r}개${s.p ? ` · 한가운데 ${s.p}번` : ''} · 별 ${s.s}개`, W / 2, y + 118);
    c.font = font(20, 800); c.fillStyle = '#7a6b8f';
    c.fillText(last ? '' : '팔을 잠깐 쉬어요', W / 2, y + 158);
    if (w > 560) this.birds.forEach((b, i) => drawHappyBird(c, i ? x + w - 70 : x + 70, y + h / 2, 110, b.i));
    c.restore();
  }

  _lobbyText() {
    const W = this.W, H = this.H;
    if (this.camera) {
      const n = this.lobbyBodies.length;
      this._pill(W / 2, H - 46, n ? `${n}명 보여요 · 팔을 푸덕! 연습하고 풍선을 손으로 톡!` : '2~3걸음 뒤에 서 주세요 (1~2명)', '#fff', INK, 26);
    } else {
      this._pill(W / 2, H * 0.62, this.touchPlay === 'duo' ? '왼쪽 반은 1P, 오른쪽 반은 2P · 톡 치면 푸덕!' : '톡 치면 푸덕! 손가락 쪽으로 날아가요', '#fff', INK, 24);
    }
  }

  _drawDebug() {
    const c = this.c, v = this.input;
    const lines = [];
    if (v) lines.push(`인식 ${v.fps.toFixed(1)}fps · 분리 ${v.segMs.toFixed(0)}ms · 자세 ${v.poseMs.toFixed(0)}ms · ${v.delegate}/${v.poseDelegate}${v.threaded ? ' · 워커' : ''}`);
    lines.push(`상태 ${this.state} · 구간 ${this.stage.id} · 시간 ${(this.stageT || 0).toFixed(1)}`);
    for (const b of this.birds) lines.push(`${b.name}: 손높이 ${b.armUp.toFixed(2)} 기울기 ${b.tiltRaw.toFixed(2)} ${b.ctl?.armed ? '준비' : '-'} 속도 ${(b.ctl?.speed || 0).toFixed(1)}`);
    c.save(); c.font = '600 16px monospace'; c.textBaseline = 'top';
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(this.W - 560, 100, 540, lines.length * 22 + 10);
    c.fillStyle = '#fff'; lines.forEach((l, i) => c.fillText(l, this.W - 552, 106 + i * 22));
    c.restore();
  }
}
