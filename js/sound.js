// 푸덕! 새가 되어 효과음 — 기본 소리 엔진(직접 합성, 음원 파일 없음)에 날갯짓·고리·별 소리를 더함
import { Sound } from './audio.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class GameSound extends Sound {
  _noise(dur, { type = 'bandpass', freq = 1800, q = 1.2, vol = 0.4, when = 0, slideTo = null } = {}) {
    if (!this.ctx || !this.noise) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + dur + 0.05);
  }

  // 푸덕! 날갯짓 (바람 소리)
  flap(strength = 1) { this.sfx(() => this._noise(0.2, { type: 'bandpass', freq: 500, slideTo: 1400, q: 0.8, vol: 0.12 + strength * 0.1 })); }
  // 고리 통과: 연속으로 지날수록 음이 올라감
  ring(combo = 0, perfect = false) {
    this.sfx(() => {
      const n = 72 + SCALE[Math.min(combo, SCALE.length - 1)];
      this.tone(midi(n), 0.16, { type: 'triangle', vol: 0.26 });
      this.tone(midi(n + 7), 0.22, { type: 'sine', vol: 0.14, when: 0.06 });
      if (perfect) { this.tone(midi(n + 12), 0.3, { type: 'sine', vol: 0.12, when: 0.12 }); this.tone(midi(n + 19), 0.3, { type: 'sine', vol: 0.08, when: 0.18 }); }
    });
  }
  // 아깝게 놓침
  near() { this.sfx(() => this.tone(392, 0.14, { type: 'sine', vol: 0.1, slide: 330 })); }
  // 금빛 별
  star() { this.sfx(() => [84, 88, 91, 96].forEach((n, i) => this.tone(midi(n), 0.14, { type: 'triangle', vol: 0.16, when: i * 0.05 }))); }
  // 먹구름 찌릿
  zap() {
    this.sfx(() => {
      this._noise(0.35, { type: 'highpass', freq: 2200, q: 0.7, vol: 0.25 });
      this.tone(220, 0.3, { type: 'square', vol: 0.08, slide: 110 });
    });
  }
  // 손맛: 낮은 '퍽' 위에 짧은 '착' (p = 세기 0~1). 다른 소리와 겹쳐서 맞는 느낌을 더함
  pow(p = 0.5) {
    this.sfx(() => {
      this.tone(150 + p * 50, 0.1 + p * 0.06, { type: 'sine', vol: 0.2 + p * 0.25, slide: 55 });
      this._noise(0.05, { type: 'highpass', freq: 3000, vol: 0.1 + p * 0.14 });
    });
  }
  pop() { this.sfx(() => { this._noise(0.12, { type: 'highpass', freq: 1500, vol: 0.35 }); this.tone(880, 0.08, { type: 'square', vol: 0.06 }); }); }
  stageClear() { this.sfx(() => [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.2, when: i * 0.09 }))); }
  allClear() { this.fanfare(); }
}
