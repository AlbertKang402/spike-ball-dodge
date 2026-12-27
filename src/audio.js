// 8비트 효과음과 배경음악 (WebAudio로 직접 만듦)
const Snd = {
  ctx: null, muted: false, music: false, next: 0, i: 0,
  init() {
    if (!this.ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      this.ctx = new A(); this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : .5; this.out.connect(this.ctx.destination);
      const n = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, n, n);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    this.ctx.resume();
  },
  setMuted(m) { this.muted = m; if (this.ctx) this.out.gain.value = m ? 0 : .5; },
  tone(f0, f1, dur, vol = .2, type = 'square', t = 0) {
    if (!this.ctx) return; const s = (t || this.ctx.currentTime), o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + dur);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.001, s + dur); o.connect(g).connect(this.out); o.start(s); o.stop(s + dur);
  },
  noise(dur, vol, freq, t = 0) {
    if (!this.ctx) return; const s = t || this.ctx.currentTime, b = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    b.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.001, s + dur);
    b.connect(f).connect(g).connect(this.out); b.start(s); b.stop(s + dur);
  },
  jump() { this.tone(240, 560, .13, .12); },
  land(big) { this.noise(big ? .2 : .08, big ? .35 : .12, big ? 500 : 900); },
  clank() { this.tone(980, 620, .09, .1, 'triangle'); this.tone(1450, 1400, .05, .05); },
  hit(n) { this.tone(500 - n * 90, 80, .28, .25, 'sawtooth'); this.noise(.2, .4, 1500); },
  star() { this.tone(880, 880, .07, .12); if (this.ctx) this.tone(1320, 1320, .16, .12, 'square', this.ctx.currentTime + .07); },
  lava() { this.noise(.9, .7, 700); this.tone(300, 40, .8, .25, 'triangle'); },
  level() { if (this.ctx) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, .1, .12, 'square', this.ctx.currentTime + i * .08)); },
  tick(fast) { // 배경음악 예약
    if (!this.ctx || !this.music) return;
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + .05;
    const bass = [110, 110, 131, 98], mel = [440, 0, 523, 587, 659, 0, 587, 523, 440, 0, 392, 440, 523, 0, 494, 0, 523, 0, 659, 784, 880, 0, 784, 659, 587, 0, 494, 587, 440, 0, 0, 0];
    while (this.next < this.ctx.currentTime + .15) {
      const k = this.i % 32, d = fast, b = bass[k >> 3];
      this.tone(k % 2 ? b * 2 : b, k % 2 ? b * 2 : b, d * .9, .1, 'triangle', this.next);
      if (mel[k]) this.tone(mel[k], mel[k], d * .8, .035, 'square', this.next);
      if (k % 4 === 2) this.noise(.05, .08, 5000, this.next);
      this.next += d; this.i++;
    }
  },
};
