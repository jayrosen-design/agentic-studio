// What shows on the monitors, wall screens and artboards. Everything else in the office is
// pixel art; these are drawn sharp, because they carry the real work.
// A piece of work is one of:
//   { type: 'code', name, text }      source or a diff
//   { type: 'text', name, text }      light Markdown: # heading, - bullet, - [x] check, | table |
//   { type: 'diagram', name, text }   a Mermaid flowchart: A[Label] -->|note| B[Label]
//   { type: 'image', name, src }
//   { type: 'draw', name, steps }     functions that paint a 320 by 180 picture, one layer each
//   { type: 'board', columns } { type: 'bars', rows } { type: 'off' }
const Screens = (() => {
  const MONO = 'ui-monospace,Menlo,Consolas,monospace', SANS = '"M PLUS Rounded 1c","Trebuchet MS",sans-serif';
  const INK = '#2b1f4a', TINTS = ['#ffe58a', '#bfe3ff', '#c9f0d3', '#ffd0de', '#dccbff'];
  const fill = (c, q, x, y, w, h) => { c.fillStyle = q; c.fillRect(x, y, w, h); };
  const clip = (c, text, width) => { let s = String(text); while (s.length > 1 && c.measureText(s).width > width) s = s.slice(0, -1); return s.length < String(text).length ? `${s.slice(0, -1)}…` : s; };

  /* ---------- code ---------- */
  const TOKEN = /(\/\/.*|\/\*.*?\*\/|^\s*#.*)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)|\b(await|async|break|case|class|const|continue|def|elif|else|export|extern|false|fn|for|from|func|function|if|import|in|let|new|null|of|public|return|static|struct|switch|this|true|type|undefined|var|void|while|bool|int|float|uint32_t|test)\b|\b(\d[\w.]*)\b/g;
  const PAINT = ['#8f86c4', '#a5e6a0', '#ff9fc6', '#ffd23f'];
  function tokens(row) {
    const out = [];
    let at = 0;
    for (const m of row.matchAll(TOKEN)) {
      if (m.index > at) out.push([at, row.slice(at, m.index), '#e8e3ff']);
      out.push([m.index, m[0], PAINT[m.slice(1).findIndex((g) => g !== undefined)]]);
      at = m.index + m[0].length;
    }
    if (at < row.length) out.push([at, row.slice(at), '#e8e3ff']);
    return out;
  }
  // Unfinished work follows the newest line. Finished work scrolls slowly from top to bottom.
  const firstRow = (total, fits, p, t) => (total <= fits ? 0 : p < 1 ? total - fits : Math.min(total - fits, Math.max(0, Math.floor((t * 0.7) % (total - fits + 14)) - 5)));
  function code(c, w, h, work, p, t, cols) {
    const cw = w / (cols + 2), size = cw / 0.6, lh = size * 1.45, top = lh * 1.5, diff = /^(@@|diff --git)/m.test(work.text);
    fill(c, '#1e1a33', 0, 0, w, h);
    const rows = work.text.slice(0, Math.ceil(work.text.length * p)).split('\n'), fits = Math.floor((h - top) / lh) - (p < 1 ? 1 : 0), from = firstRow(rows.length, fits, p, t);
    c.font = `${size}px ${MONO}`; c.textBaseline = 'middle';
    rows.slice(from, from + fits + 1).forEach((row, i) => {
      const y = top + (i + 0.7) * lh;
      if (diff && /^[+-]/.test(row)) fill(c, row[0] === '+' ? '#1f5a45' : '#6b2d43', 0, y - lh / 2, w, lh);
      tokens(row.slice(0, cols)).forEach(([x, s, q]) => { c.fillStyle = q; c.fillText(s, (x + 1) * cw, y); });
      if (p < 1 && from + i === rows.length - 1 && t % 1 < 0.6) fill(c, '#ffd23f', (Math.min(row.length, cols) + 1) * cw, y - size * 0.55, cw, size * 1.1);
    });
    fill(c, '#373057', 0, 0, w, top); fill(c, '#1e1a33', 0, 0, Math.min(w, (work.name.length + 3) * cw), top);
    c.fillStyle = '#fff'; c.fillText(work.name.slice(0, cols), cw, top / 2);
  }

  /* ---------- text ---------- */
  function text(c, w, h, work, p, t, cols) {
    const size = w / cols / 0.52, lh = size * 1.5, pad = size, wide = w - pad * 2, out = [];
    fill(c, '#fffdf6', 0, 0, w, h);
    c.textBaseline = 'middle';
    work.text.slice(0, Math.ceil(work.text.length * p)).split('\n').forEach((row) => {
      if (/^\|/.test(row)) { if (!/^\|[\s:|-]+$/.test(row)) out.push({ cells: row.split('|').slice(1).filter((q, i, l) => i < l.length - 1 || q.trim()).map((q) => q.trim()) }); return; }
      const [, mark, rest] = row.match(/^(#+ |- \[[ x]\] |- )?(.*)$/), head = mark?.[0] === '#', box = mark?.startsWith('- ['), inset = mark && !head ? size * 1.5 : 0;
      c.font = `${head ? 800 : 500} ${size * (head ? 1.25 : 1)}px ${SANS}`;
      let line = '', first = true;
      const push = () => { out.push({ s: line, head, inset, dot: first && mark && !head && !box, box: first && box ? mark[3] : '' }); first = false; };
      rest.split(' ').forEach((word) => { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > wide - inset) { push(); line = word; } else line = next; });
      push();
    });
    const fits = Math.floor((h - pad) / lh), from = firstRow(out.length, fits, p, t);
    out.slice(from, from + fits).forEach((o, i) => {
      const y = pad / 2 + (i + 0.6) * lh;
      c.fillStyle = INK;
      if (o.cells) {
        const cell = wide / o.cells.length;
        c.font = `${from + i && out[from + i - 1]?.cells ? 500 : 800} ${size}px ${SANS}`;
        o.cells.forEach((s, j) => c.fillText(clip(c, s, cell - size * 0.5), pad + j * cell, y));
        fill(c, '#d9d3ee', pad, y + lh / 2 - 1, wide, Math.max(1, w / 400));
        return;
      }
      c.font = `${o.head ? 800 : 500} ${size * (o.head ? 1.25 : 1)}px ${SANS}`;
      if (o.dot) fill(c, '#ff7363', pad + size * 0.3, y - size * 0.2, size * 0.4, size * 0.4);
      if (o.box) { fill(c, INK, pad, y - size * 0.45, size * 0.9, size * 0.9); fill(c, o.box === 'x' ? '#2aa37c' : '#fff', pad + size * 0.12, y - size * 0.33, size * 0.66, size * 0.66); }
      c.fillStyle = o.head ? '#5a30b5' : INK; c.fillText(o.s, pad + o.inset, y);
    });
  }

  /* ---------- diagrams ---------- */
  const parsed = new Map();
  function parse(source) {
    if (parsed.has(source)) return parsed.get(source);
    const nodes = new Map(), links = [];
    const node = (s) => {
      const m = s.trim().match(/^([\w-]+)\s*(?:[[({>]+"?([^"\])}]+)"?[\])}]+)?;?$/);
      if (!m) return null;
      const n = nodes.get(m[1]) ?? { id: m[1], label: m[1], depth: 0 };
      if (m[2]) n.label = m[2];
      nodes.set(m[1], n);
      return n;
    };
    source.split('\n').slice(0, 120).forEach((row) => {
      if (!row.trim() || /^\s*(flowchart|graph|subgraph|end\b|%%|style|class|linkStyle|click)/.test(row)) return;
      const parts = row.replace(/--\s+([^->|]+?)\s+--+>/, '-->|$1|').split(/\s*(?:--+>|-\.+->|==+>|---+)\s*/);
      let prev = null;
      parts.forEach((part) => {
        const [, note, rest] = part.match(/^(?:\|"?([^|"]*)"?\|)?(.*)$/), n = node(rest);
        if (prev && n) links.push({ a: prev, b: n, note });
        prev = n;
      });
    });
    // Columns run left to right: each box sits one column after the last thing that feeds it.
    const waits = new Map([...nodes.values()].map((n) => [n, links.filter((l) => l.b === n && l.a !== n).length]));
    const open = [...waits].filter(([, n]) => !n).map(([n]) => n);
    if (!open.length && nodes.size) open.push(nodes.values().next().value);
    const seen = new Set(open);
    while (open.length) {
      const n = open.shift();
      links.filter((l) => l.a === n && l.b !== n).forEach(({ b }) => {
        waits.set(b, waits.get(b) - 1);
        if (!seen.has(b)) b.depth = Math.max(b.depth, n.depth + 1);
        if (waits.get(b) <= 0 && !seen.has(b)) { seen.add(b); open.push(b); }
      });
      if (!open.length) { const left = [...nodes.values()].find((q) => !seen.has(q)); if (left) { seen.add(left); open.push(left); } }
    }
    const cols = [];
    nodes.forEach((n) => { (cols[n.depth] ??= []).push(n); });
    const used = cols.filter(Boolean);
    used.forEach((col, i) => col.forEach((n, j) => { n.x = (i + 0.5) / used.length; n.y = (j + 0.5) / col.length; n.tint = TINTS[i % TINTS.length]; }));
    const out = { nodes: [...nodes.values()], links, cols: used.length, rows: Math.max(1, ...used.map((q) => q.length)) };
    parsed.set(source, out);
    if (parsed.size > 60) parsed.delete(parsed.keys().next().value);
    return out;
  }
  function diagram(c, w, h, work, p, t) {
    const { nodes, links, cols, rows } = parse(work.text);
    fill(c, '#f4f6ff', 0, 0, w, h);
    c.fillStyle = '#d8def6';
    for (let x = w / 32; x < w; x += w / 16) for (let y = w / 32; y < h; y += w / 16) c.fillRect(x, y, w / 260, w / 260);
    const bw = Math.min((w / Math.max(1, cols)) * 0.68, w * 0.3), bh = Math.min((h / rows) * 0.6, bw * 0.62), size = Math.min(bw / 6.4, bh / 2.6), done = links.slice(0, Math.ceil(links.length * p));
    const shown = p < 1 ? nodes.filter((n) => done.some((l) => l.a === n || l.b === n)) : nodes, newest = p < 1 ? done.at(-1)?.b : null;
    c.lineWidth = Math.max(1, w / 220); c.strokeStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    done.forEach(({ a, b, note }) => {
      const side = b.x > a.x ? 1 : b.x < a.x ? -1 : 0, down = b.y >= a.y ? 1 : -1;
      const x1 = a.x * w + (side * bw) / 2, y1 = a.y * h + (side ? 0 : (down * bh) / 2), x2 = b.x * w - (side * bw) / 2, y2 = b.y * h - (side ? 0 : (down * bh) / 2), r = Math.atan2(y2 - y1, x2 - x1), k = w / 45;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.fillStyle = INK; c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - k * Math.cos(r - 0.45), y2 - k * Math.sin(r - 0.45)); c.lineTo(x2 - k * Math.cos(r + 0.45), y2 - k * Math.sin(r + 0.45)); c.fill();
      if (!note) return;
      c.font = `700 ${size * 0.8}px ${SANS}`;
      const tw = c.measureText(note).width + size * 0.4, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      fill(c, '#f4f6ff', mx - tw / 2, my - size * 0.55, tw, size * 1.1); c.fillStyle = '#5d5480'; c.fillText(note, mx, my);
    });
    shown.forEach((n) => {
      const x = n.x * w - bw / 2, y = n.y * h - bh / 2;
      c.fillStyle = n === newest && t % 1.2 < 0.8 ? '#ff7363' : n.tint;
      c.beginPath(); c.roundRect(x, y, bw, bh, bh * 0.16); c.fill(); c.stroke();
      c.font = `800 ${size}px ${SANS}`; c.fillStyle = INK;
      const lines = n.label.split(' ').reduce((l, word) => { const s = l.at(-1); if (s && c.measureText(`${s} ${word}`).width < bw * 0.92) l[l.length - 1] = `${s} ${word}`; else l.push(word); return l; }, []).slice(0, 3);
      lines.forEach((s, i) => c.fillText(clip(c, s, bw * 0.94), n.x * w, n.y * h + (i - (lines.length - 1) / 2) * size * 1.15));
    });
    c.textAlign = 'left';
  }

  /* ---------- pictures ---------- */
  const images = new Map();
  function image(c, w, h, work) {
    fill(c, '#1e1a33', 0, 0, w, h);
    if (!images.has(work.src)) { const i = new Image(); i.src = work.src; images.set(work.src, i); if (images.size > 40) images.delete(images.keys().next().value); }
    const i = images.get(work.src);
    if (!i.naturalWidth) return;
    const k = Math.min(w / i.naturalWidth, h / i.naturalHeight), a = i.naturalWidth * k, b = i.naturalHeight * k;
    c.drawImage(i, (w - a) / 2, (h - b) / 2, a, b);
  }
  function draw(c, w, h, work, p, t) {
    const k = Math.max(w / 320, h / 180), n = Math.max(1, Math.ceil(work.steps.length * p));
    fill(c, '#fff', 0, 0, w, h);
    c.save(); c.translate((w - 320 * k) / 2, (h - 180 * k) / 2); c.scale(k, k);
    work.steps.slice(0, n).forEach((f) => { c.save(); f(c, t); c.restore(); });
    c.restore();
  }

  /* ---------- the studio's own numbers ---------- */
  function board(c, w, h, { columns }) {
    fill(c, '#fff', 0, 0, w, h);
    const cw = w / columns.length, size = Math.min(cw / 6, h / 9), card = h / 7;
    c.textBaseline = 'middle';
    columns.forEach(({ name, cards }, i) => {
      fill(c, ['#c9d8ff', '#ffe58a', '#ffc2b8', '#bdeccb'][i % 4], i * cw + cw * 0.04, 0, cw * 0.92, h * 0.15);
      c.font = `800 ${size}px ${SANS}`; c.fillStyle = INK; c.fillText(clip(c, name, cw * 0.84), i * cw + cw * 0.09, h * 0.08);
      cards.slice(0, 5).forEach(({ label, color }, j) => { const y = h * 0.19 + j * card * 1.13; fill(c, color, i * cw + cw * 0.06, y, cw * 0.88, card); c.font = `700 ${size * 0.95}px ${SANS}`; c.fillStyle = INK; c.fillText(clip(c, label, cw * 0.8), i * cw + cw * 0.11, y + card / 2); });
    });
  }
  function bars(c, w, h, { rows }) {
    fill(c, '#fffdf6', 0, 0, w, h);
    const rh = h / Math.max(4, rows.length), size = Math.min(rh * 0.5, w / 16);
    c.textBaseline = 'middle'; c.font = `800 ${size}px ${SANS}`;
    rows.forEach(({ label, value, low }, i) => {
      const y = (i + 0.5) * rh;
      c.fillStyle = INK; c.fillText(clip(c, label, w * 0.36), w * 0.04, y);
      fill(c, '#dbe2fb', w * 0.42, y - rh * 0.22, w * 0.54, rh * 0.44); fill(c, low ? '#e8533f' : '#2aa37c', w * 0.42, y - rh * 0.22, (w * 0.54 * value) / 100, rh * 0.44);
    });
  }
  function off(c, w, h) { fill(c, '#2b2657', 0, 0, w, h); c.fillStyle = '#4c4590'; c.beginPath(); c.arc(w / 2, h / 2, h / 6, 0, 7); c.fill(); c.fillStyle = '#2b2657'; c.beginPath(); c.arc(w / 2 + h / 13, h / 2 - h / 20, h / 7, 0, 7); c.fill(); }

  const KIND = { code, text, diagram, image, draw, board, bars, off };
  return {
    // p is how much of it exists so far (0 to 1), t is seconds, cols is how many letters fit across.
    paint(c, w, h, work, { p = 1, t = 0, cols = 34 } = {}) { c.save(); KIND[work.type](c, w, h, work, p, t, cols); c.restore(); },
    parse,
  };
})();
