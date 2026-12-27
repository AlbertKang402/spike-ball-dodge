// 픽셀 그림: 캐릭터, 가시공, 별을 글자 지도로 그려서 미리 구워 둡니다.
function bake(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d')); return c;
}
function flip(src) {
  return bake(src.width, src.height, g => { g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); });
}
// 글자 지도 + 자동 외곽선
function fromMap(rows, pal, outline = '#1b0b17') {
  const w = Math.max(...rows.map(r => r.length)), at = (x, y) => { const c = (rows[y] || '')[x]; return c && c !== '.' ? c : null; };
  return bake(w + 2, rows.length + 2, g => {
    for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= w; x++) {
      const c = at(x, y);
      if (c) g.fillStyle = pal[c];
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) g.fillStyle = outline;
      else continue;
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  });
}

const CAST = [
  { name: '우주', css: '#ffa033', keys: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' },
    pal: { H: '#5a3222', h: '#7d4a2e', S: '#ffd2a1', s: '#eda878', E: '#2a1220', M: '#c4524a', W: '#fff', C: '#ff9a2e', c: '#d96f1c', Y: '#ffe97a', P: '#3f5fae', K: '#e8433f' },
    head: ['...hhhhhH...', '..hhHHHHHH..', '.hHHHHHHHHH.', '.HHHSSHSSSH.', '.HHSSSSSSSS.'],
    eyes: { ok: ['.HSSSESSSES.', '.sSSSESSSES.', '..sSSSSMSS..'], hurt: ['.HSSEESSEES.', '.sSSSSSSSSS.', '..sSSSMMSS..'] },
    body: ['...CCCCCC...', '..CCCYYCCC..', '..SCYYYYCS..', '...cCYYCc...'] },
  { name: '아빠', css: '#55abff', keys: { left: 'KeyJ', right: 'KeyL', up: 'KeyI', down: 'KeyK' },
    pal: { H: '#22202e', h: '#3f3c52', S: '#f6c08e', s: '#d99560', E: '#1b1322', M: '#8e3f3a', W: '#e9f6ff', C: '#3d8fee', c: '#2768bd', Y: '#fff1d6', P: '#5b4a3f', K: '#2f2733' },
    head: ['...hhhhhh...', '..hhHHHHHH..', '.HHHHHHHHHH.', '.HHSSSSSSSH.', '.HSSSSSSSSS.'],
    eyes: { ok: ['.HSEWEEEWE..', '.sSEEESEEE..', '..sSSHHHHS..', '...sSSSSS...'], hurt: ['.HSEEEEEEE..', '.sSEWESEWE..', '..sSSHHHHS..', '...sSMMSS...'] },
    body: ['...CCYYCC...', '..CCCYYCCC..', '..CCCYYCCC..', '..SCCCCCCS..', '...cCCCCc...'] },
];
const LEGS = {
  idle: ['...PP..PP...', '...PP..PP...', '...KKK.KKK..'],
  run1: ['...PP..PPP..', '..PP....PPK.', '.KK......K..'],
  run2: ['....PPPP....', '....PPPP....', '....KKKK....'],
  jump: ['..PPP..PPP..', '..KK...PPK..'],
  duck: ['..KKK..KKK..'],
};
for (const c of CAST) {
  const mk = (eye, leg, duck) => {
    const body = duck ? c.body.slice(0, 2) : c.body;
    const r = fromMap([...c.head, ...c.eyes[eye], ...body, ...LEGS[leg]], c.pal);
    return { r, l: flip(r) };
  };
  c.spr = { idle: mk('ok', 'idle'), run1: mk('ok', 'run1'), run2: mk('ok', 'run2'), jump: mk('ok', 'jump'), duck: mk('ok', 'duck', true), hurt: mk('hurt', 'jump') };
}

// 가시공: 각도별로 8장씩 계산해서 찍기
function spikeBall(r, spikes, cols) {
  const size = Math.ceil(r * 1.62) * 2 + 3, m = (size - 1) / 2, frames = [];
  for (let f = 0; f < 8; f++) {
    const rot = f / 8 * Math.PI * 2 / spikes;
    const part = (x, y) => {
      const d = Math.hypot(x - m, y - m), a = Math.atan2(y - m, x - m) + rot;
      if (d <= r) return 1;
      const step = Math.PI * 2 / spikes, off = Math.abs(((a % step) + step * 1.5) % step - step / 2);
      return off * d < (r * 1.62 - d) * .5 + .15 && d < r * 1.62 ? 2 : 0;
    };
    frames.push(bake(size, size, g => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const p = part(x, y); let col = null;
        if (p === 2) col = (x + y < m * 2) ? cols[4] : cols[3];
        else if (p === 1) {
          const l = (x - m + (y - m)) / r;
          col = l < -.75 ? cols[2] : l < .45 ? cols[1] : cols[0];
          if (Math.hypot(x - m + r * .4, y - m + r * .4) < r * .2) col = '#fff';
        } else if (part(x - 1, y) || part(x + 1, y) || part(x, y - 1) || part(x, y + 1)) col = '#1b0b17';
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
    }));
  }
  return frames;
}
const BALLS = {
  small: { r: 5, frames: spikeBall(5, 8, ['#3a3f5e', '#59618a', '#8c97bd', '#b9c2dc', '#f2f5ff']) },
  big: { r: 9, frames: spikeBall(9, 10, ['#5e1f3d', '#92305a', '#c9527e', '#f0a0a8', '#ffe3d6']) },
  roll: { r: 5, frames: spikeBall(5, 8, ['#1f5a4c', '#2f8a68', '#62c287', '#c8e88c', '#f7ffd0']) },
};
const STAR = fromMap(['...Y...', '...Y...', 'YYYWYYY', '.YYYYY.', '..YYY..', '.YY.YY.', '.o...o.'], { Y: '#ffe03d', W: '#fff', o: '#e8932b' });
