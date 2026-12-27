// 가시공피하기: 1번 맞으면 밀리고, 2번 맞으면 아래층으로 떨어지고, 3번 맞으면 용암!
const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
const W = 320, H = 180, LAVA = 161, DT = 1 / 60;
// 0: 사람이 서 있는 긴 네모판, 1: 두 번 맞으면 떨어지는 아래 돌판
const FLOORS = [{ y: 112, x0: 24, x1: 296 }, { y: 144, x0: 44, x1: 276 }];
// 양쪽 위 커브: 공이 타고 굴러 내려온다 (오른쪽은 좌우 반대)
const CURVE = 66, curveY = x => 30 + 24 * (1 - Math.pow(1 - clamp(x / CURVE, 0, 1), 2));
// 방향을 바꾸는 막대: 공이 맞으면 낮은 쪽으로 튕기고 반대로 기운다
const BAR = 16, TILT = .5;
let bars = [];
const newBars = () => [100, 160, 220].map((x, i) => ({ x, y: 76, dir: i % 2 ? -1 : 1, a: (i % 2 ? -1 : 1) * TILT, t: 2 + i * .8, flash: 0 }));
const GRAV = 620, JUMP = 218, SPEED = 92;
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let mode = 'title', count = 1, players = [], balls = [], stars = [], parts = [], T = 0, level = 1, spawnT = 0, starT = 0, shake = 0, slow = 0, endT = 0, winner = null, clock = 0;
const keys = new Set(), pressed = new Set();
const store = { get() { try { return +localStorage.getItem('gasigong-best') || 0; } catch { return 0; } }, set(v) { try { localStorage.setItem('gasigong-best', v); } catch {} } };

// ───────── 배경 굽기 ─────────
const BG = bake(W, H, c => {
  const bands = ['#1a0d20', '#241029', '#34142f', '#4a1a33', '#672434', '#8a3233'];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = Math.pow(y / H, 1.5) * (bands.length - 1), i = v | 0;
    c.fillStyle = bands[Math.min(bands.length - 1, i + (v - i > (bayer[(y & 3) * 4 + (x & 3)] + .5) / 16 ? 1 : 0))]; c.fillRect(x, y, 1, 1);
  }
  const ridge = (base, amp, col, lit, seed) => {
    for (let x = 0; x < W; x++) {
      const h = base + Math.round((Math.sin(x * .031 + seed) + Math.sin(x * .083 + seed * 2) * .5 + Math.abs(((x + seed * 40) % 46) - 23) / 23 - .5) * amp);
      c.fillStyle = col; c.fillRect(x, h, 1, H - h); c.fillStyle = lit; c.fillRect(x, h, 1, 1);
    }
  };
  ridge(112, 17, '#3a1730', '#5d2438', 1); ridge(140, 12, '#2a1026', '#6f2a35', 4);
  for (let x = 0; x < W; x++) { // 천장 종유석
    const h = 7 + Math.max(0, 15 - Math.abs((x * 1.0 + 11) % 37 - 18) * 1.6) * (.5 + .5 * Math.sin(x * .05 + 2)) + Math.sin(x * .2) * 2 | 0;
    c.fillStyle = '#120817'; c.fillRect(x, 0, 1, h); c.fillStyle = '#3a1730'; c.fillRect(x, h, 1, 1);
  }
});
// 커브 그림 (왼쪽), 오른쪽은 뒤집어서
const CURVEL = bake(CURVE + 4, 64, c => {
  for (let x = 0; x < CURVE + 4; x++) {
    const y = Math.round(curveY(x)), rib = x % 11 === 5;
    c.fillStyle = '#1b0b17'; c.fillRect(x, y - 1, 1, 9);
    ['#d6f6ff', '#7fc4d8', '#4a86a8', '#4a86a8', '#33607f', '#33607f', '#24405c'].forEach((k, i) => { c.fillStyle = rib && i > 1 ? '#ffb03a' : k; c.fillRect(x, y + i, 1, 1); });
  }
  c.fillStyle = '#1b0b17'; c.fillRect(CURVE + 3, 50, 1, 14);
}), CURVER = flip(CURVEL);
const FLOORIMG = FLOORS.map((f, n) => n === 0 ? bake(f.x1 - f.x0, 11, c => { // 긴 네모판
  const w = f.x1 - f.x0; const box = (k, x, y, ww, h) => { c.fillStyle = k; c.fillRect(x, y, ww, h); };
  box('#1b0b17', 0, 0, w, 11); box('#b5763f', 1, 0, w - 2, 10); box('#ffd48a', 1, 0, w - 2, 2); box('#7e4a2c', 1, 8, w - 2, 2);
  for (let x = 34; x < w - 8; x += 34) box('#5e3423', x, 2, 1, 8);
  for (let x = 6; x < w - 8; x += 17) box('#d3935180', x, 4 + (x % 3), 9, 1);
  for (let x = 3; x < w; x += 34) { box('#ffe9b8', x, 5, 2, 2); box('#ffe9b8', Math.min(x + 27, w - 5), 5, 2, 2); }
}) : bake(f.x1 - f.x0, 17, c => {
  const w = f.x1 - f.x0, r = i => { const s = Math.sin(i * 127.1 + n * 31) * 43758.5; return s - Math.floor(s); };
  for (let x = 0; x < w; x++) {
    const edge = Math.min(x, w - 1 - x), d = 8 + Math.min(5, edge * .7) + r(x >> 2) * 3 | 0;
    for (let y = 0; y < d; y++) {
      const row = y >> 2, bx = (x + (row % 2) * 6) % 12, seam = y > 2 && (bx === 0 || y % 4 === 3);
      c.fillStyle = y === 0 ? '#ffc27a' : y < 3 ? '#c96f4a' : seam ? '#2c1426' : y >= d - 1 ? '#e2562f' : r(((x + (row % 2) * 6) / 12 | 0) * 7 + row * 13) > .5 ? '#6b3a4c' : '#593044';
      c.fillRect(x, y, 1, 1);
    }
    if (r(x + 900) > .72) { c.fillStyle = '#e8945a'; c.fillRect(x, 3, 1, 1 + r(x) * 2 | 0); }
  }
}));

// ───────── 게임 진행 ─────────
function newPlayer(i, x) {
  return { i, c: CAST[i], x, y: FLOORS[0].y, vx: 0, vy: 0, dir: i ? -1 : 1, hits: 0, inv: 0, stun: 0, through: 0, state: 'play', ground: FLOORS[0], duck: false, stars: 0, anim: 0, coyote: 0, buf: 0, rot: 0 };
}
function start(n) {
  Snd.init(); Snd.music = true; Snd.i = 0;
  count = n; mode = 'play'; T = 0; level = 1; spawnT = 1.2; starT = 3; endT = 0; winner = null; slow = 0; shake = 0;
  players = n === 2 ? [newPlayer(0, 120), newPlayer(1, 200)] : [newPlayer(0, 160)];
  balls = []; stars = []; parts = []; bars = newBars(); keys.clear(); pressed.clear();
  for (const id of ['title', 'over', 'pause']) $(id).hidden = true;
  $('hud').hidden = false; $('p1').style.visibility = n === 2 ? '' : 'hidden';
  document.activeElement && document.activeElement.blur(); banner('시작!'); hud();
}
function home() { mode = 'title'; Snd.music = false; players = []; balls = []; stars = []; $('title').hidden = false; for (const id of ['over', 'pause', 'hud']) $(id).hidden = true; showBest(); }
function pause(on) { if (on ? mode !== 'play' : mode !== 'pause') return; mode = on ? 'pause' : 'play'; $('pause').hidden = !on; Snd.music = !on; keys.clear(); pressed.clear(); }
function showBest() { const b = store.get(); $('best').textContent = b ? `최고 점수 ${b}점` : '가시공을 피해서 오래 버텨요'; }
const score = p => Math.floor(T) * 10 + p.stars * 50;
function banner(t) { const b = $('banner'); b.textContent = t; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
function hud() {
  for (const p of players) {
    const h = [0, 1, 2].map(i => `<i class="${(p.i ? i >= 3 - p.hits : i < p.hits) ? 'x' : ''}"></i>`).join('');
    const el = $('p' + p.i).querySelector('.pips'); if (el.innerHTML !== h) el.innerHTML = h;
  }
  const t = Math.floor(T) + '초', s = `레벨 ${level}` + (count === 1 ? `  ${score(players[0])}점` : '');
  if ($('time').textContent !== t) $('time').textContent = t;
  if ($('sub').textContent !== s) $('sub').textContent = s;
}
function burst(x, y, n, cols, sp, up = 0, life = .6) {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(.3, 1) * sp; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, t: rnd(.5, 1) * life, c: pick(cols), s: Math.random() < .4 ? 2 : 1 }); }
}
const DUST = ['#c96f4a', '#e8945a', '#6b3a4c'], FIRE = ['#ffe97a', '#ffb03a', '#ff6a2a', '#d93025'];

function hit(p, b) {
  const who = count === 2 ? p.c.name + ' ' : '';
  p.hits++; p.duck = false; p.ground = null; p.rot = 0;
  let away = Math.sign(p.x - b.x); if (Math.abs(p.x - b.x) < 2) away = -p.dir;
  Snd.hit(p.hits); shake = .25 + p.hits * .1; slow = p.hits === 3 ? .5 : .08;
  burst(p.x, p.y - 9, 14, ['#fff', '#ffe97a', '#ffb03a'], 110);
  if (p.hits === 1) { // 뒤로 밀리기
    p.vx = away * 165; p.vy = -110; p.stun = .45; p.inv = 1.8; p.dir = -away; banner(who + '밀렸다!');
  } else if (p.hits === 2) { // 바닥을 뚫고 아래층으로
    const up = p.y <= FLOORS[0].y + 2;
    if (p.x < 90 || p.x > 230) away = p.x < 160 ? 1 : -1;
    p.vx = away * (up ? 45 : 130); p.vy = up ? -130 : -190; p.stun = up ? 1 : .7; p.inv = 2.4; p.through = up ? 1 : 0; p.fell = up; p.dir = -away; banner(who + '떨어진다!');
    if (up) burst(p.x, FLOORS[0].y + 3, 16, DUST, 90);
  } else { // 용암으로
    p.state = 'doom'; p.vx = away * 50; p.vy = -210; banner(who + '용암으로!');
  }
}
function die(p) {
  p.state = 'dead'; p.y = LAVA; shake = .6; Snd.lava();
  burst(p.x, LAVA, 50, FIRE, 130, 110, 1.3);
}
function stepPlayer(p) {
  if (p.state === 'dead') return;
  const has = k => keys.has(p.c.keys[k]) || (count === 1 && keys.has(CAST[1].keys[k]));
  const tap = k => pressed.has(p.c.keys[k]) || (count === 1 && pressed.has(CAST[1].keys[k]));
  p.inv = Math.max(0, p.inv - DT); p.stun = Math.max(0, p.stun - DT); p.coyote -= DT; p.buf -= DT;
  const ctl = p.state === 'play' && p.stun <= 0;
  if (tap('up')) p.buf = .12;
  if (ctl) {
    const d = (has('right') ? 1 : 0) - (has('left') ? 1 : 0);
    p.duck = !!p.ground && has('down');
    const target = d * SPEED * (p.duck ? .35 : 1), acc = (p.ground ? 900 : 620) * DT;
    p.vx += clamp(target - p.vx, -acc, acc); if (d) p.dir = d;
    if (p.buf > 0 && (p.ground || p.coyote > 0)) { p.vy = -JUMP; p.ground = null; p.coyote = p.buf = 0; p.duck = false; Snd.jump(); burst(p.x, p.y, 5, DUST, 40); }
    if (!p.ground && p.vy < -90 && !has('up')) p.vy = -90; // 짧게 누르면 낮은 점프
    if (!p.ground && has('down')) p.vy = Math.max(p.vy, 60) + 900 * DT; // 공중에서 빨리 내려오기
  } else if (p.ground) p.vx *= .9;
  const py = p.y; p.x += p.vx * DT; p.x = clamp(p.x, 7, W - 7);
  // 맞아서 밀리는 중에는 판 가장자리에서 멈춤
  if (p.state === 'play' && p.stun > 0 && !(p.hits === 2 && p.fell)) { const f = p.y <= FLOORS[0].y + 4 ? FLOORS[0] : FLOORS[1]; p.x = clamp(p.x, f.x0 + 4, f.x1 - 4); }
  if (p.ground) {
    if (p.x < p.ground.x0 - 3 || p.x > p.ground.x1 + 3) { p.ground = null; p.coyote = .09; p.vy = 0; }
  } else {
    p.vy = Math.min(p.vy + GRAV * DT, 330); p.y += p.vy * DT;
    if (p.through && p.y > FLOORS[0].y + 6 && p.vy > 0) p.through = 0;
    if (p.vy > 0 && p.state === 'play') for (const f of FLOORS) {
      if (f === FLOORS[0] && p.through) continue;
      if (py <= f.y && p.y >= f.y && p.x >= f.x0 - 3 && p.x <= f.x1 + 3) { p.y = f.y; if (p.vy > 200) burst(p.x, p.y, 6, DUST, 45); p.vy = 0; p.ground = f; Snd.land(p.stun > 0); break; }
    }
  }
  if (p.state === 'doom') p.rot += DT * 9;
  p.anim += Math.abs(p.vx) * DT;
  if (p.y >= LAVA + 6) die(p);
}

function spawn() {
  const r = Math.random(), kind = level >= 3 && r < .16 ? 'roll' : level >= 2 && r < .36 ? 'big' : 'small';
  const side = Math.random() < .5 ? 1 : -1; // 1: 왼쪽 커브에서 오른쪽으로
  balls.push({ kind, r: BALLS[kind].r, x: 0, y: 0, vx: 0, vy: 0, a: 0, done: 0, side, slide: -12, sp: 26, out: rnd(10, 125), cool: 0, on: null });
}
function stepBars() {
  for (const m of bars) {
    m.flash = Math.max(0, m.flash - DT);
    if ((m.t -= DT) <= 0) { m.dir *= -1; m.t = rnd(2, 3.5); }
    m.a += clamp(m.dir * TILT - m.a, -5 * DT, 5 * DT);
  }
}
function hitBars(b) {
  if ((b.cool -= DT) > 0 || b.vy < 0) return;
  for (const m of bars) {
    const c = Math.cos(m.a), n = Math.sin(m.a), k = clamp((b.x - m.x) * c + (b.y - m.y) * n, -BAR, BAR);
    if (Math.hypot(b.x - m.x - k * c, b.y - m.y - k * n) > b.r + 1.5) continue;
    b.vx = m.dir * rnd(35, 120); b.vy = -45; b.cool = .3;
    m.dir *= -1; m.t = rnd(2, 3.5); m.flash = .15; Snd.clank(); burst(b.x, b.y + b.r, 6, ['#fff', '#9fe8ff', '#ffe97a'], 60);
    return;
  }
}
function stepBalls() {
  for (const b of balls) {
    if (b.slide !== null) { // 커브 위를 구르는 중
      b.sp += 55 * DT; b.slide += b.sp * DT;
      b.x = b.side > 0 ? b.slide : W - b.slide; b.y = curveY(b.slide) - b.r; b.a += b.side * b.sp * DT * .14;
      if (b.slide >= CURVE) { b.slide = null; b.vx = b.side * b.out; b.vy = 10; }
      continue;
    }
    const py = b.y; if (!b.on) hitBars(b);
    if (b.on) { b.vx = -b.side * (62 + level * 4); if (b.x < b.on.x0 - 2 || b.x > b.on.x1 + 2) { b.on = null; b.gone = true; } }
    else b.vy = Math.min(b.vy + 250 * DT, 130 + level * 8);
    b.x += b.vx * DT; if (!b.on) b.y += b.vy * DT;
    b.a += (b.on ? b.vx * .14 : 5 + b.vx * .05) * DT;
    if (!b.on && b.vy > 0) FLOORS.forEach((f, i) => {
      if (py + b.r > f.y || b.y + b.r < f.y || b.x < f.x0 || b.x > f.x1) return;
      if (b.kind === 'roll') { if (i === 0 && !b.gone) { b.on = f; b.side = b.vx > 0 ? -1 : 1; b.y = f.y - b.r; b.vy = 0; Snd.land(); burst(b.x, f.y, 8, DUST, 60); } return; }
      if (b.done & (1 << i)) return; // 층마다 한 번 튕기고 통과
      b.done |= 1 << i; b.y = f.y - b.r; b.vy = b.kind === 'big' ? -85 : -115; b.vx = rnd(18, 50) * (Math.random() < .5 ? -1 : 1);
      Snd.land(b.kind === 'big'); burst(b.x, f.y, b.kind === 'big' ? 16 : 7, DUST, 70); if (b.kind === 'big') shake = Math.max(shake, .15);
    });
    if (b.y > LAVA + 4) { b.dead = true; burst(b.x, LAVA, 12, FIRE, 60, 70, .8); }
    for (const p of players) {
      if (p.state !== 'play' || p.inv > 0) continue;
      const h = p.duck ? 9 : 14, cx = clamp(b.x, p.x - 3.5, p.x + 3.5), cy = clamp(b.y, p.y - h, p.y - 1);
      if (Math.hypot(b.x - cx, b.y - cy) < b.r + .8) { hit(p, b); if (b.kind !== 'roll' && p.hits !== 2) { b.vy = -90; b.vx = -Math.sign(p.vx || 1) * 45; } }
    }
  }
  balls = balls.filter(b => !b.dead);
}
function stepStars() {
  if ((starT -= DT) <= 0) { starT = rnd(4, 6.5); if (stars.length < 2) { const f = FLOORS[0]; stars.push({ x: rnd(f.x0 + 14, f.x1 - 14), y: f.y - pick([10, 10, 32]), t: 8 }); burst(stars.at(-1).x, stars.at(-1).y, 6, ['#ffe03d', '#fff'], 40); } }
  for (const s of stars) {
    s.t -= DT;
    for (const p of players) if (p.state === 'play' && s.t > 0 && Math.abs(p.x - s.x) < 9 && Math.abs(p.y - 8 - s.y) < 12) { s.t = 0; p.stars++; Snd.star(); burst(s.x, s.y, 14, ['#ffe03d', '#fff', '#ffb03a'], 80); }
  }
  stars = stars.filter(s => s.t > 0);
}
function stepParts() {
  for (const q of parts) { q.t -= DT; q.vy += (q.ember ? -12 : 260) * DT; q.x += q.vx * DT; q.y += q.vy * DT; }
  parts = parts.filter(q => q.t > 0 && q.y < H);
  if (Math.random() < .12) parts.push({ x: rnd(0, W), y: LAVA, vx: rnd(-8, 8), vy: rnd(-34, -14), t: rnd(1.5, 3.5), c: pick(FIRE), s: 1, ember: true });
}
function step() {
  clock += DT; shake = Math.max(0, shake - DT);
  stepParts();
  if (mode === 'play') {
    if (!endT) T += DT;
    const lv = 1 + Math.floor(T / 14); if (lv > level) { level = lv; banner(`레벨 ${level}!`); Snd.level(); }
    if (!endT && (spawnT -= DT) <= 0) { spawnT = Math.max(.38, 1.6 - level * .14) * rnd(.8, 1.2); spawn(); }
    players.forEach(stepPlayer); stepBars(); stepBalls(); stepStars();
    const dead = players.filter(p => p.state === 'dead');
    if (!endT && dead.length) { endT = 1.7; winner = count === 2 && dead.length === 1 ? players.find(p => p.state !== 'dead') : null; if (winner) winner.inv = 9; }
    if (endT && (endT -= DT) <= 0) finish();
    hud();
  }
  pressed.clear();
}
function finish() {
  mode = 'over'; Snd.music = false; $('banner').classList.remove('on'); $('over').hidden = false; const t = Math.floor(T);
  if (count === 2) {
    $('otitle').textContent = winner ? `${winner.c.name} 승리!` : '비겼다!';
    $('oinfo').textContent = `${t}초 동안 버텼어요. 별: 우주 ${players[0].stars}개, 아빠 ${players[1].stars}개`;
    if (winner) Snd.level();
  } else {
    const s = score(players[0]), old = store.get(); if (s > old) store.set(s);
    $('otitle').textContent = s > old ? '최고 기록!' : '용암에 풍덩!';
    $('oinfo').textContent = `${t}초 버티고 별 ${players[0].stars}개를 모아서 ${s}점! (최고 ${Math.max(s, old)}점)`;
    if (s > old) Snd.level();
  }
}

// ───────── 그리기 ─────────
const blit = (im, x, y) => g.drawImage(im, Math.round(x), Math.round(y));
function drawPlayer(p) {
  if (p.state === 'dead') return;
  if (p.state === 'play' && p.inv > 0 && p.stun <= 0 && !endT && (clock * 14 | 0) % 2) return;
  const s = p.c.spr, hurt = p.stun > 0 || p.state === 'doom';
  const f = hurt ? s.hurt : p.duck ? s.duck : !p.ground ? s.jump : Math.abs(p.vx) > 12 ? ((p.anim / 9 | 0) % 2 ? s.run1 : s.run2) : s.idle;
  const im = p.dir > 0 ? f.r : f.l;
  if (p.state === 'doom') { g.save(); g.translate(Math.round(p.x), Math.round(p.y - 8)); g.rotate(Math.round(p.rot / (Math.PI / 4)) * Math.PI / 4); blit(im, -im.width / 2, -im.height / 2); g.restore(); }
  else { const bob = p.ground && Math.abs(p.vx) < 12 && !p.duck && (clock * 2.5 + p.i | 0) % 2; blit(im, p.x - im.width / 2, p.y - im.height + 1 + (bob ? 1 : 0)); if (bob) { g.fillStyle = '#ffc27a'; g.fillRect(Math.round(p.x - 5), p.y, 10, 1); } }
  if (hurt && p.state === 'play') for (let i = 0; i < 3; i++) { const a = clock * 7 + i * 2.1; g.fillStyle = '#ffe97a'; g.fillRect(Math.round(p.x + Math.cos(a) * 9), Math.round(p.y - 20 + Math.sin(a) * 3), 2, 2); }
  if (count === 2 && !hurt) { g.fillStyle = p.c.css; const y = Math.round(p.y - (p.duck ? 17 : 23)), x = Math.round(p.x); g.fillRect(x - 2, y, 5, 1); g.fillRect(x - 1, y + 1, 3, 1); g.fillRect(x, y + 2, 1, 1); }
}
function drawLava() {
  for (let x = -8; x < W + 8; x += 2) {
    const h = LAVA + Math.round(Math.sin(x * .07 + clock * 1.6) * 1.6 + Math.sin(x * .19 - clock * 2.3) * 1.1);
    g.fillStyle = '#ffe97a'; g.fillRect(x, h, 2, 1); g.fillStyle = '#ffb03a'; g.fillRect(x, h + 1, 2, 2); g.fillStyle = '#ff6a2a'; g.fillRect(x, h + 3, 2, 5); g.fillStyle = '#d93025'; g.fillRect(x, h + 8, 2, H);
    const v = Math.sin(x * .11 + clock * .7) + Math.sin(x * .043 - clock * .5); if (v > .7) { g.fillStyle = '#ffb03a'; g.fillRect(x, 173 + (x >> 1) % 3, 2, 1); } if (v < -.9) { g.fillStyle = '#a81e28'; g.fillRect(x, 175, 2, 2); }
  }
}
function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(BG, 0, 0);
  if (shake > 0) g.translate(Math.round(rnd(-1, 1) * shake * 6), Math.round(rnd(-1, 1) * shake * 6));
  g.fillStyle = '#ff6a2a22'; for (let i = 0; i < 4; i++) g.fillRect(-8, 124 + i * 9 + Math.round(Math.sin(clock * 2 + i)), W + 16, 60);
  if (mode === 'title') { drawLava(); drawParts(); return; }
  // 막대를 매단 쇠사슬
  for (const x of bars.map(m => m.x - 1)) for (let y = 0; y < 74; y += 5) { g.fillStyle = '#6d4a5c'; g.fillRect(x, y, 3, 4); g.fillStyle = '#2a1026'; g.fillRect(x + 1, y + 1, 1, 2); }
  FLOORS.forEach((f, i) => blit(FLOORIMG[i], f.x0, f.y));
  blit(CURVEL, 0, 0); blit(CURVER, W - CURVEL.width, 0); drawBars();
  // 가시공이 떨어질 곳 그림자
  for (const b of balls) if (!b.on && b.slide === null) for (const f of FLOORS) if (b.y < f.y && b.x > f.x0 && b.x < f.x1) { const w = Math.round(b.r * clamp(1.4 - (f.y - b.y) / 120, .4, 1.3)); g.fillStyle = '#1b0b17'; g.fillRect(Math.round(b.x) - w, f.y + 1, w * 2, 1); break; }
  for (const s of stars) if (s.t > 2 || (clock * 10 | 0) % 2) blit(STAR, s.x - 4, s.y - 4 + Math.sin(clock * 4) * 1.5);
  players.forEach(drawPlayer);
  for (const b of balls) { const F = BALLS[b.kind].frames, im = F[((Math.floor(-b.a * 5) % 8) + 8) % 8]; blit(im, b.x - im.width / 2, b.y - im.height / 2); }
  drawLava(); drawParts();
}
function drawBars() {
  for (const m of bars) {
    const c = Math.cos(m.a), n = Math.sin(m.a);
    const line = (len, th, col) => { g.fillStyle = col; for (let k = -len; k <= len; k += .5) g.fillRect(Math.round(m.x + k * c) - (th >> 1), Math.round(m.y + k * n) - (th >> 1), th, th); };
    line(BAR, 5, '#1b0b17'); line(BAR, 3, m.flash ? '#fff' : '#3fc4e8'); 
    g.fillStyle = '#1b0b17'; g.fillRect(m.x - 3, m.y - 3, 7, 7); g.fillStyle = '#ffe07a'; g.fillRect(m.x - 2, m.y - 2, 5, 5); g.fillStyle = '#c9803a'; g.fillRect(m.x, m.y, 1, 1);
  }
}
function drawParts() { for (const q of parts) { g.fillStyle = q.c; g.fillRect(q.x | 0, q.y | 0, q.s, q.s); } }

// 제목 화면 설명 그림
document.querySelectorAll('.ic').forEach(c => {
  const x = c.getContext('2d'), n = +c.dataset.n, me = CAST[0].spr.hurt.l, b = BALLS.small.frames[0];
  if (n === 1) { x.drawImage(b, -5, 2); x.drawImage(me, 12, 2); }
  if (n === 2) { x.fillStyle = '#c96f4a'; x.fillRect(0, 1, 6, 3); x.fillRect(20, 1, 6, 3); x.drawImage(me, 6, 4); }
  if (n === 3) { x.drawImage(me, 6, 0); x.fillStyle = '#ffe97a'; x.fillRect(0, 12, 26, 1); x.fillStyle = '#ff6a2a'; x.fillRect(0, 13, 26, 7); }
});

// ───────── 입력 ─────────
const GAMEKEYS = new Set(CAST.flatMap(c => Object.values(c.keys)));
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (GAMEKEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) { keys.add(e.code); pressed.add(e.code); } return; }
  if (e.repeat) return;
  if (e.code === 'KeyM') return mute();
  if (mode === 'title') { if (e.code === 'Digit1' || e.code === 'Numpad1') start(1); if (e.code === 'Digit2' || e.code === 'Numpad2') start(2); }
  else if (mode === 'over') { if (e.code === 'Enter') { e.preventDefault(); start(count); } if (e.code === 'Escape') home(); }
  else if (e.code === 'KeyP' || e.code === 'Escape') pause(mode === 'play');
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pause(true); });
function mute() { Snd.setMuted(!Snd.muted); $('mute').textContent = Snd.muted ? '소리 끔' : '소리 켬'; $('mute').blur(); }
$('mute').onclick = mute; $('b1').onclick = () => start(1); $('b2').onclick = () => start(2); $('again').onclick = () => start(count); $('home').onclick = $('quit').onclick = home; $('resume').onclick = () => pause(false);

let last = performance.now(), acc = 0;
function frame(now) {
  let dt = Math.min(.1, (now - last) / 1000); last = now;
  if (slow > 0 && mode === 'play') { slow -= dt; dt *= .3; }
  acc += dt; while (acc >= DT) { step(); acc -= DT; }
  Snd.tick(Math.max(.105, .16 - level * .006)); draw(); requestAnimationFrame(frame);
}
showBest(); requestAnimationFrame(frame);
