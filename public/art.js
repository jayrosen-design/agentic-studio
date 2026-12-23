// Pixel art for the office: the agents, the furniture and the room, all drawn in code.
// Room coordinates: x runs down-right, y runs down-left, z is up. One tile is 32x16 px.
const Art = (() => {
  const INK = '#2b1f4a';

  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const iso = (x, y, z = 0) => [(x - y) * 16, (x + y) * 8 - z];

  // Crisp polygon fill: one horizontal run per pixel row, so nothing is antialiased.
  function poly(c, pts, col) {
    c.fillStyle = col;
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) {
      const xs = [];
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const m = y + 0.5;
        if ((a[1] <= m && b[1] > m) || (b[1] <= m && a[1] > m)) {
          xs.push(a[0] + ((m - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      });
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const l = Math.round(xs[i]);
        c.fillRect(l, y, Math.max(1, Math.round(xs[i + 1]) - l), 1);
      }
    }
  }
  function line(c, a, b, col) {
    c.fillStyle = col;
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1);
    for (let i = 0; i <= n; i++) {
      c.fillRect(Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), 1, 1);
    }
  }
  // A box with a lit top, a half-lit left face and a shaded right face.
  function box(c, x, y, z, w, d, h, [top, left, right], edge = INK) {
    const p = (a, b, e) => iso(x + a, y + b, z + e);
    poly(c, [p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], top);
    if (h) {
      poly(c, [p(0, d, h), p(w, d, h), p(w, d, 0), p(0, d, 0)], left);
      poly(c, [p(w, 0, h), p(w, d, h), p(w, d, 0), p(w, 0, 0)], right);
    }
    if (edge) {
      const out = [p(0, 0, h), p(w, 0, h), p(w, 0, 0), p(w, d, 0), p(0, d, 0), p(0, d, h)];
      out.forEach((a, i) => line(c, a, out[(i + 1) % 6], edge));
    }
  }
  // Flat panels standing on the two back walls. u runs along the wall, v is height.
  const onRight = (c, u, v, w, h, col) => poly(c, [iso(u, 0, v + h), iso(u + w, 0, v + h), iso(u + w, 0, v), iso(u, 0, v)], col);
  const onLeft = (c, u, v, w, h, col) => poly(c, [iso(0, u + w, v + h), iso(0, u, v + h), iso(0, u, v), iso(0, u + w, v)], col);

  /* ---------- people ---------- */
  const HEADS = {
    short: ['.....kkkkkk.....', '...kkhhhhhhkk...', '..khhhhhhhhhhk..', '..khhhhhhhhhHk..', '..khhhhhhhhhHk..', '..khsshsshhhHk..', '..kssssssshHHk..', '..ksessessssHk..', '..ksessesssSkk..', '..krsssssrsSk...', '...kssmsssSk....', '....kkkkkkk.....'],
    bob: ['.....kkkkkk.....', '...kkhhhhhhkk...', '..khhhhhhhhhhk..', '.khhhhhhhhhhHk..', '.khhhhhhhhhhHHk.', '.khhsshsshhhHHk.', '.khsssssssshHHk.', '.khsessesssHHHk.', '.khsessesssHHHk.', '.khrsssssrsHHHk.', '..khssmsssSHHk..', '...kkkkkkkkkk...'],
    bun: ['......kkkk......', '.....khhHHk.....', '...kkkhhhkkk....', '..khhhhhhhhhk...', '..khhhhhhhhhHk..', '..khhhhhhhhhHk..', '..khsssshhhhHk..', '..ksessessshHk..', '..ksessesssSkk..', '..krsssssrsSk...', '...kssmsssSk....', '....kkkkkkk.....'],
    spiky: ['....kk..kk......', '..kkhhkkhhkkk...', '.khhhhhhhhhhhk..', '..khhhhhhhhhHHk.', '..khhhhhhhhhHk..', '.khhshhsshhhHHk.', '..kssssssshHHk..', '..ksessessssHk..', '..ksessesssSkk..', '..krsssssrsSk...', '...kssmsssSk....', '....kkkkkkk.....'],
    cap: ['................', '....kkkkkkkk....', '...kttttttttk...', '..kttttttttTTk..', '..kttttttttTTk..', 'kkkttttttttTTk..', 'kTTTTTTTTTThHk..', '.kksesseshssHk..', '..ksessesssSkk..', '..krsssssrsSk...', '...kssmsssSk....', '....kkkkkkk.....'],
    hood: ['.....kkkkkk.....', '...kkttttttkk...', '..kttttttttttk..', '.kttttttttttTTk.', '.ktthhhhhhttTTk.', '.kthhshsshhtTTk.', '.kthssssssstTTk.', '.ktsessessstTTk.', '.ktsessessstTTk.', '.ktrsssssrstTk..', '..ktssmssstTTk..', '...kkkkkkkkkk...'],
    ranger: ['.....kkkkkk.....', '....kttttttk....', '...ktttttttTk...', '...kTTTTTTTTk...', 'kkkkkkkkkkkkkkk.', 'ktttttttttttttk.', '.kkkkkkkkkkkkk..', '..ksessessshHk..', '..ksessesssHkk..', '..krsssssrsSk...', '...kssmsssSk....', '....kkkkkkk.....'],
    long: ['.....kkkkkk.....', '...kkhhhhhhkk...', '..khhhhhhhhhhk..', '.khhhhhhhhhhHHk.', '.khhhhhhhhhhHHk.', '.khhsshsshhhHHk.', '.khsssssssshHHk.', '.khsessesssHHHk.', '.khsessesssHHHk.', '.khrsssssrsHHHk.', '.khhssmsssSHHHk.', '.khkkkkkkkkHHHk.'],
  };
  const BODY = ['...kcccccCk.....', '..kcccccccCk....', '..ksccccccsk....', '..kkccccccCk....', '...kccccCCk.....'];
  const LEGS = {
    stand: ['...kppppPPk.....', '...kpppkPPk.....', '...kbbk.kbbk....', '...kkkk.kkkk....'],
    a: ['...kppppPPk.....', '..kpppkkPPPk....', '..kbbk..kbbk....', '..kkkk..kkkk....'],
    b: ['...kppppPPk.....', '....kppPPk......', '....kbbbbk......', '....kkkkkk......'],
  };
  const SKIN = { light: ['#ffd9b8', '#eeb58e'], tan: ['#eab98a', '#cf9563'], deep: ['#a86e4b', '#855035'], pale: ['#ffe6d2', '#f0c0a4'] };
  const LOOKS = {
    vista: { head: 'long', skin: 'deep', h: ['#f1ecff', '#c4b9e6'], c: ['#ff8a2b', '#d9660f'], p: ['#5a2f7a', '#412058'], extra: 'shades' },
    root: { head: 'short', skin: 'tan', h: ['#9aa3bd', '#737c98'], c: ['#24456e', '#17304f'], p: ['#4a4470', '#352f56'], extra: 'glasses' },
    rune: { head: 'bob', skin: 'light', h: ['#7a52d6', '#5836a8'], c: ['#7ed0a0', '#4ea877'], p: ['#4a5a86', '#354269'] },
    volt: { head: 'cap', skin: 'tan', h: ['#2a2033', '#1b1423'], t: ['#2f7fe0', '#1f5cb0'], c: ['#ffe14d', '#d9b41f'], p: ['#39406e', '#282e54'], extra: 'glasses' },
    pixel: { head: 'bun', skin: 'deep', h: ['#3aa7e8', '#1f7db8'], c: ['#ff8fb5', '#e0628f'], p: ['#f5f0ff', '#cbc3e4'] },
    patch: { head: 'hood', skin: 'light', h: ['#c8433f', '#982d33'], t: ['#ff6f61', '#d14a3f'], c: ['#ff6f61', '#d14a3f'], p: ['#39406e', '#282e54'] },
    byte: { head: 'hood', skin: 'tan', h: ['#3b2a26', '#2a1d1a'], t: ['#22a6a0', '#167d79'], c: ['#22a6a0', '#167d79'], p: ['#39406e', '#282e54'], extra: 'glasses' },
    loop: { head: 'cap', skin: 'deep', h: ['#2a2033', '#1b1423'], t: ['#7ed957', '#55ac35'], c: ['#f5f0ff', '#cbc3e4'], p: ['#5a7d3c', '#43602b'] },
    hue: { head: 'long', skin: 'light', h: ['#ff7ab8', '#d94f92'], c: ['#ffffff', '#d5dbee'], p: ['#4b6fd0', '#3552a3'], extra: 'paint' },
    tempo: { head: 'short', skin: 'deep', h: ['#6a3fc9', '#4a2799'], c: ['#ffc531', '#d99a14'], p: ['#2b2b45', '#1d1d33'], extra: 'phones' },
    quill: { head: 'bun', skin: 'pale', h: ['#8a5a36', '#683f22'], c: ['#3e8f6a', '#2a6d4e'], p: ['#6b4a3a', '#4e3428'], extra: 'pencil' },
    scout: { head: 'ranger', skin: 'tan', h: ['#5a3a22', '#432913'], t: ['#c99a5b', '#a1763d'], c: ['#d9b77c', '#b3905a'], p: ['#6d7a45', '#525d31'] },
    glitch: { head: 'spiky', skin: 'pale', h: ['#5be37d', '#2fb457'], c: ['#2f2a4c', '#1f1b36'], p: ['#ff5a4f', '#c93a36'] },
    bolt: { head: 'cap', skin: 'light', h: ['#7a4a2a', '#5a3318'], t: ['#ffd23f', '#dba51f'], c: ['#ff8a2b', '#d9660f'], p: ['#4a5a86', '#354269'], extra: 'vest' },
    gantt: { head: 'short', skin: 'light', h: ['#a8602c', '#7f441a'], c: ['#e9f1ff', '#bccbe8'], p: ['#4a4470', '#352f56'], extra: 'tie' },
    slate: { head: 'bob', skin: 'tan', h: ['#2b2438', '#1a1524'], c: ['#a03058', '#7a1f40'], p: ['#2b2438', '#1a1524'], extra: 'shades' },
    you: { head: 'cap', skin: 'tan', h: ['#4a3226', '#33211a'], c: ['#f04e45', '#bf332f'], p: ['#3c5aa8', '#2c4384'], t: ['#2f7fe0', '#1f5cb0'] },
  };
  const cache = {};
  function sprite(id, pose = 'stand', back = false) {
    const key = id + pose + back;
    if (cache[key]) return cache[key];
    const k = LOOKS[id];
    const pal = {
      k: INK, w: '#ffffff', W: '#ccd3e0', e: INK, m: '#b5483f', r: '#ff9d8a', b: '#3a2f52',
      s: SKIN[k.skin][0], S: SKIN[k.skin][1], h: k.h?.[0], H: k.h?.[1], c: k.c[0], C: k.c[1], p: k.p[0], P: k.p[1], t: k.t?.[0], T: k.t?.[1],
    };
    let head = HEADS[k.head];
    if (back) {
      head = head.map((r, i) => (i < 5 ? r : r.replace(/[sSemr]/g, 'h')));
    }
    const rows = [...head, ...BODY, ...(pose === 'sit' ? [] : LEGS[pose])];
    const cv = canvas(16, 21);
    const c = cv.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.') { c.fillStyle = pal[q]; c.fillRect(x, y, 1, 1); } }));
    const dot = (col, ...ps) => { c.fillStyle = col; ps.forEach(([x, y, w = 1, h = 1]) => c.fillRect(x, y, w, h)); };
    if (k.extra === 'phones') dot('#ff5a4f', [11, 6, 3, 4], [1, 7, 1, 2]), dot(INK, [4, 1, 7, 1], [13, 6, 1, 4]);
    if (k.extra === 'pencil') dot('#ffd23f', [9, 1, 4, 1]), dot('#ff7ab8', [13, 1]);
    if (k.extra === 'shades' && !back) dot(INK, [3, 7, 7, 1], [3, 8, 3, 1], [7, 8, 3, 1]), dot('#7c74a8', [3, 7], [7, 7]);
    if (k.extra === 'tie' && !back) dot('#ff5a4f', [6, 13, 1, 3], [5, 12, 3, 1]);
    if (k.extra === 'vest' && !back) dot('#fff6c2', [4, 13, 1, 3], [8, 13, 1, 3]);
    if (k.extra === 'paint' && !back) dot('#4f8ff0', [5, 13]), dot('#ffd23f', [7, 14]), dot('#ff5a4f', [5, 15]), dot('#45cfae', [8, 13]);
    if (k.extra === 'glasses' && !back) dot(INK, [3, 7, 3, 1], [6, 8, 1, 1], [7, 7, 3, 1], [3, 9, 3, 1], [7, 9, 3, 1]), dot('#8fd8ff', [3, 8], [7, 8]);
    return (cache[key] = cv);
  }
  // A head-and-shoulders portrait for lists, chat and cards.
  const faces = {};
  function face(id) {
    if (faces[id]) return faces[id];
    const cv = canvas(16, 16);
    cv.getContext('2d').drawImage(sprite(id, 'sit'), 0, 0);
    return (faces[id] = cv.toDataURL());
  }

  /* ---------- furniture: each item is pre-drawn once around its own origin ---------- */
  const WOOD = ['#f0b273', '#c9824a', '#a4643a'];
  const WHITE = ['#ffffff', '#dfe3f2', '#b7bed8'];
  const DARK = ['#5a5480', '#3f3a61', '#2f2a4c'];
  const PAINT = {
    desk(c, o) {
      box(c, 0.06, 0.1, 0, 0.12, 0.8, 9, WOOD); box(c, 1.8, 0.1, 0, 0.14, 0.8, 9, WOOD);
      box(c, 0, 0, 9, 2, 1, 3, o.top || WOOD);
      box(c, 0.14, 0.12, 12, 0.3, 0.42, 1, DARK, null); box(c, 0.24, 0.28, 13, 0.08, 0.1, 4, DARK, null);
      box(c, 0.22, -0.42, 16, 0.12, 1.5, 19, WHITE);
      box(c, 0.85, 0.3, 12, 0.32, 0.6, 1, WHITE, null);
      if (o.item) o.item(c);
    },
    chair(c, o) { box(c, 0.2, 0.2, 5, 0.6, 0.6, 2, o.c); box(c, 0.45, 0.45, 0, 0.1, 0.1, 5, DARK, null); box(c, 0.2, 0.14, 7, 0.6, 0.1, 10, o.c); },
    table(c) { box(c, 0.3, 0.3, 0, 0.2, 0.2, 8, DARK); box(c, 2.4, 1.0, 0, 0.2, 0.2, 8, DARK); box(c, 0, 0, 8, 3, 1.5, 3, WHITE); [[0.5, 0.4], [1.5, 0.9], [2.2, 0.3]].forEach(([x, y]) => box(c, x, y, 11, 0.35, 0.3, 0, ['#ffe58a', '', ''], '#e2b93a')); box(c, 1.1, 0.35, 11, 0.12, 0.12, 4, ['#ff8f86', '#ff5a4f', '#cf3a36']); },
    plant(c, o) {
      box(c, 0.2, 0.2, 0, 0.55, 0.55, 8, ['#fff', '#ff7a5c', '#d4523c']);
      const [px, py] = iso(0.47, 0.47, 9);
      const leaf = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(px + dx, py + dy, w, h); };
      leaf(-6, -9, 5, 7, '#2f9550'); leaf(2, -11, 5, 8, '#2f9550'); leaf(-3, -15, 6, 13, '#4bbd63'); leaf(-8, -13, 3, 5, '#4bbd63'); leaf(5, -15, 3, 5, '#4bbd63'); leaf(-2, -17, 2, 5, '#86e07f'); if (o.big) leaf(-5, -21, 9, 7, '#4bbd63'), leaf(-2, -24, 4, 4, '#86e07f');
    },
    printer(c) {
      box(c, 0, 0, 0, 2.6, 1.1, 10, WOOD);
      box(c, 0.2, 0.2, 10, 0.75, 0.7, 2, DARK); box(c, 0.2, 0.2, 12, 0.08, 0.08, 15, ['#ffb36b', '#ff8a2b', '#d9660f'], null); box(c, 0.87, 0.2, 12, 0.08, 0.08, 15, ['#ffb36b', '#ff8a2b', '#d9660f'], null); box(c, 0.2, 0.18, 26, 0.76, 0.12, 3, ['#ffb36b', '#ff8a2b', '#d9660f']);
      box(c, 0.45, 0.42, 12, 0.28, 0.28, 5, ['#9ff0d8', '#45cfae', '#2a9f86']);
      box(c, 1.3, 0.25, 10, 0.5, 0.35, 5, ['#ff8f86', '#ff5a4f', '#c93a36']); box(c, 2, 0.45, 10, 0.4, 0.4, 1, ['#62c786', '', '#2f8b55'], null);
    },
    sofa(c) { const s = ['#ff9f7a', '#f27254', '#c74f3b']; box(c, 0, 0, 0, 0.4, 2.4, 14, s); box(c, 0.4, 0, 0, 0.7, 0.3, 11, s); box(c, 0.4, 0.3, 0, 0.7, 1.8, 7, ['#ffc2a3', '#f27254', '#c74f3b']); box(c, 0.4, 2.1, 0, 0.7, 0.3, 11, s); },
    coffee(c) { box(c, 0, 0, 0, 1.6, 0.8, 13, ['#fff', '#58cbb9', '#38a292']); box(c, 0.15, 0.15, 13, 0.5, 0.5, 12, ['#ff8f86', '#ff5a4f', '#c93a36']); box(c, 0.95, 0.3, 13, 0.16, 0.16, 4, WHITE); box(c, 1.25, 0.3, 13, 0.16, 0.16, 4, WHITE); },
    speaker(c) { box(c, 0, 0, 0, 0.6, 0.6, 22, DARK); const [a, b] = iso(0.3, 0.6, 15); c.fillStyle = '#b8b3dd'; c.fillRect(a - 2, b, 4, 4); c.fillRect(a - 3, b + 6, 6, 6); c.fillStyle = INK; c.fillRect(a - 1, b + 8, 2, 2); },
    arcade(c) { const s = ['#7b4be0', '#ff5a4f', '#5a30b5']; box(c, 0, 0, 0, 0.9, 0.9, 36, s); const f = (u, v, w, h, q) => poly(c, [iso(u, 0.9, v + h), iso(u + w, 0.9, v + h), iso(u + w, 0.9, v), iso(u, 0.9, v)], q); f(0.08, 30, 0.74, 5, '#ffd23f'); f(0.12, 18, 0.66, 11, INK); f(0.18, 19, 0.54, 9, '#1f6f8f'); f(0.3, 22, 0.14, 3, '#6dffb0'); f(0.55, 20, 0.12, 2, '#ffd23f'); box(c, 0.05, 0.9, 11, 0.8, 0.3, 4, ['#ffd23f', '#ff8f86', '#c93a36']); },
    shelf(c) { box(c, 0, 0, 0, 0.9, 0.9, 34, WOOD); const q = ['#ff5a4f', '#4f8ff0', '#ffd23f', '#45cfae', '#ff8fb5', '#fff']; for (let r = 0; r < 3; r++) { const z = 4 + r * 10; poly(c, [iso(0.1, 0.9, z + 8), iso(0.8, 0.9, z + 8), iso(0.8, 0.9, z), iso(0.1, 0.9, z)], '#7a4527'); for (let i = 0; i < 5; i++) poly(c, [iso(0.13 + i * 0.13, 0.9, z + 5 + ((i + r) % 3)), iso(0.23 + i * 0.13, 0.9, z + 5 + ((i + r) % 3)), iso(0.23 + i * 0.13, 0.9, z), iso(0.13 + i * 0.13, 0.9, z)], q[(i + r * 2) % 6]); } },
    easel(c) { box(c, 0.2, 0.05, 0, 0.09, 0.09, 34, WOOD, null); box(c, 1.4, 0.05, 0, 0.09, 0.09, 34, WOOD, null); box(c, 0, 0.12, 9, 1.7, 0.1, 24, WOOD); },
    drawing(c) { box(c, 0, 0.2, 0, 0.09, 0.09, 10, WOOD, null); box(c, 0, 1.4, 0, 0.09, 0.09, 10, WOOD, null); box(c, 0, 0, 8, 0.12, 1.8, 24, WOOD); },
    tree(c) { box(c, 0.42, 0.42, 0, 0.18, 0.18, 14, ['#a4643a', '#8a5230', '#6b3d22'], null); const [a, b] = iso(0.5, 0.5, 16); [[-11, -14, 22, 14, '#2f8b55'], [-8, -21, 16, 10, '#3fa566'], [-10, -15, 12, 8, '#3fa566'], [-5, -23, 8, 6, '#6cc97d']].forEach(([x, y, w, h, q]) => { c.fillStyle = q; c.fillRect(a + x, b + y, w, h); }); },
  };
  // A screen is a flat panel facing right (face x) or left (face y). Its corners run from the top left, clockwise.
  const corners = ({ face, x, y, z, w, h }) => (face === 'x' ? [iso(x, y + w, z + h), iso(x, y, z + h), iso(x, y, z), iso(x, y + w, z)] : [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y, z), iso(x, y, z)]);
  // Cut the panel out of the pixel art, so the sharp picture behind shows through, and whoever stands in front still covers it.
  function hole(c, s) { c.globalCompositeOperation = 'destination-out'; poly(c, corners(s), '#000'); c.globalCompositeOperation = 'source-over'; }
  const made = {};
  function furniture(kind, o = {}) {
    const key = kind + (o.key || '');
    if (!made[key]) {
      const cv = canvas(150, 130);
      const c = cv.getContext('2d');
      c.translate(60, 62);
      PAINT[kind](c, o);
      made[key] = cv;
    }
    return made[key];
  }

  /* ---------- the room ---------- */
  const STUDIO = { w: 17, d: 14, wall: 56, floor: ['#ffd9a0', '#fbcd8d'], right: '#8fdccb', left: '#6cc5b5', corner: '#4ba391', windows: [0.5, 8.9] };
  function room(R) {
    const W = 600, H = 370, ox = 260, oy = 72;
    const cv = canvas(W, H), c = cv.getContext('2d');
    c.translate(ox, oy);
    const { w, d, wall } = R;
    // slab under the floor
    poly(c, [iso(0, d), iso(w, d), iso(w, d, -9), iso(0, d, -9)], '#8a5a86');
    poly(c, [iso(w, 0), iso(w, d), iso(w, d, -9), iso(w, 0, -9)], '#63406b');
    // floorboards
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
      const y1 = Math.min(d, y + 1);
      poly(c, [iso(x, y), iso(x + 1, y), iso(x + 1, y1), iso(x, y1)], R.floor[(x + y) % 2]);
    }
    // rugs
    const rug = (x, y, a, b, q, r) => { poly(c, [iso(x, y), iso(x + a, y), iso(x + a, y + b), iso(x, y + b)], q); poly(c, [iso(x + 0.25, y + 0.25), iso(x + a - 0.25, y + 0.25), iso(x + a - 0.25, y + b - 0.25), iso(x + 0.25, y + b - 0.25)], r); };
    // one rug per department, so you can see who works together
    rug(0.3, 0.6, 8.3, 2.7, '#7fb0f2', '#a5c9fa'); rug(9, 0.6, 5.3, 2.7, '#f59cc0', '#fbbdd5');
    rug(0.3, 4.1, 5.6, 2.7, '#7fcfa0', '#a6e2bd'); rug(6, 4.1, 5.2, 2.7, '#f59a83', '#fbb9a6'); rug(11.4, 4.1, 3.4, 2.7, '#b89cf0', '#d0bcf8');
    rug(0.3, 7.6, 2.8, 2.7, '#e6bd55', '#f4d683'); rug(3.3, 7.6, 2.7, 2.7, '#8f9bd0', '#b2bbe3');
    rug(8.2, 7.4, 5.6, 3.5, '#3f9fd8', '#69bdec'); rug(0.3, 10.9, 10.8, 2.8, '#7b4be0', '#9b74ee'); rug(12.8, 10.9, 4, 2.9, '#e8604c', '#ff8a72');
    // walls, with thickness on top
    onRight(c, 0, 0, w, wall, R.right); onLeft(c, 0, 0, d, wall, R.left);
    onRight(c, 0, 0, w, 14, '#f7f1ff'); onLeft(c, 0, 0, d, 14, '#dcd3f0');
    onRight(c, 0, 14, w, 2, '#ffffff'); onLeft(c, 0, 14, d, 2, '#f0eafc');
    poly(c, [iso(0, 0, wall), iso(w, 0, wall), iso(w + 0.3, -0.3, wall), iso(-0.3, -0.3, wall)], '#fff');
    poly(c, [iso(0, 0, wall), iso(0, d, wall), iso(-0.3, d + 0.3, wall), iso(-0.3, -0.3, wall)], '#fff');
    line(c, iso(-0.3, -0.3, wall), iso(w + 0.3, -0.3, wall), INK); line(c, iso(-0.3, -0.3, wall), iso(-0.3, d + 0.3, wall), INK);
    line(c, iso(w, 0, wall), iso(w, 0), INK); line(c, iso(0, d, wall), iso(0, d), INK); line(c, iso(0, 0, wall), iso(0, 0), R.corner);
    line(c, iso(w, 0), iso(w, d), INK); line(c, iso(0, d), iso(w, d), INK);
    // frames for the wall screens: the build and the task board on the left, the plans and two artboards on the right
    onLeft(c, 4.4, 18, 5.4, 34, INK); onLeft(c, 10.3, 22, 3.3, 27, INK); onRight(c, 3.6, 19, 4.9, 33, INK);
    onRight(c, 12, 21, 2.2, 30, '#a4643a'); onRight(c, 14.5, 21, 2.2, 30, '#a4643a');
    // release shelf on the left wall
    onLeft(c, 1.0, 20, 2.8, 2, '#a4643a'); onLeft(c, 1.0, 31, 2.8, 2, '#a4643a');
    [[1.2, 22, '#ff5a4f'], [1.75, 22, '#4f8ff0'], [2.3, 22, '#ffd23f'], [2.9, 22, '#7b4be0'], [1.3, 33, '#45cfae'], [2.0, 33, '#ff8fb5'], [2.8, 33, '#fff']].forEach(([u, v, q]) => { onLeft(c, u, v, 0.45, 7, INK); onLeft(c, u + 0.05, v + 0.5, 0.35, 6, q); });
    return { cv, ox, oy };
  }
  // Windows are separate so the sky can follow the clock.
  function sky(R, c, hour, tick) {
    const night = hour < 6 || hour >= 20, dusk = (hour >= 17 && hour < 20) || (hour >= 6 && hour < 8);
    const [hi, lo] = night ? ['#1d2258', '#35357e'] : dusk ? ['#7c6ad6', '#ff9d7a'] : ['#4fb4f0', '#b5e6ff'];
    R.windows.forEach((u, i) => {
      onRight(c, u, 17, 2.7, 24, INK); onRight(c, u + 0.12, 18, 2.46, 22, lo); onRight(c, u + 0.12, 29, 2.46, 11, hi);
      [[0.2, 7], [0.65, 11], [1.15, 6], [1.55, 13], [2.05, 9]].forEach(([a, h], j) => {
        onRight(c, u + a, 18, 0.42, h, night ? '#12143c' : dusk ? '#5b4aa6' : '#7fb8dd');
        if (night && (i + j + (tick >> 6)) % 3) onRight(c, u + a + 0.12, 18 + h - 4, 0.14, 2, '#ffe58a');
      });
      if (!night) { const q = ((tick / 90 + i * 1.1) % 2) + 0.15; onRight(c, u + q, 34, 0.55, 3, '#fff'); }
      onRight(c, u + 1.3, 18, 0.1, 22, '#fff'); onRight(c, u - 0.08, 15, 2.86, 3, '#fff');
    });
    return night ? 0.5 : dusk ? 0.22 : 0;
  }
  // The square outside, drawn to fill whatever space the stage has.
  function plaza(R, w, h, cx, cy, dim) {
    const cv = canvas(w, h), c = cv.getContext('2d');
    c.fillStyle = '#a9c6ee'; c.fillRect(0, 0, w, h);
    c.translate(cx, cy);
    const n = Math.ceil((w + h * 2) / 32) + 6;
    for (let y = -n; y < n; y++) for (let x = -n; x < n; x++) {
      const [a, b] = iso(x * 2, y * 2);
      if (a < -cx - 40 || a > w - cx + 40 || b < -cy - 40 || b > h - cy + 10) continue;
      if ((x + y) % 2) poly(c, [iso(x * 2, y * 2), iso(x * 2 + 2, y * 2), iso(x * 2 + 2, y * 2 + 2), iso(x * 2, y * 2 + 2)], '#9dbbe8');
    }
    const { w: rw, d: rd } = R;
    const strip = (x, y, a, b, q) => poly(c, [iso(x, y), iso(x + a, y), iso(x + a, y + b), iso(x, y + b)], q);
    strip(-2, rd + 1.2, rw + 4, 1.6, '#7fcf8c'); strip(rw + 1.2, -2, 1.6, rd + 4.8, '#7fcf8c');
    strip(0.3, 0.6, rw + 0.6, rd + 0.6, '#7f98cf');
    const trees = [];
    for (let i = -1; i < rw + 2; i += 3.4) trees.push([i, rd + 1.5]);
    for (let i = -1; i < rd; i += 3.4) trees.push([rw + 1.5, i]);
    [[-4, 2], [-5, 7], [2, -4], [8, -5], [-7, -2], [-2, -6], [-9, 12], [18, 2], [-3, 16], [20, 13]].forEach((t) => trees.push(t));
    trees.sort((p, q) => p[0] + p[1] - q[0] - q[1]).forEach(([x, y]) => { const [a, b] = iso(x, y); c.drawImage(furniture('tree'), Math.round(a) - 60, Math.round(b) - 62); });
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (dim) { c.fillStyle = `rgba(28,22,84,${dim})`; c.fillRect(0, 0, w, h); }
    return cv;
  }
  return { STUDIO, INK, iso, sprite, face, furniture, room, sky, plaza, corners, hole };
})();
