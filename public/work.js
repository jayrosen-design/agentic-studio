// The sample studio's work. The pictures are drawn by the functions below, and the code on a
// programmer's monitor is the source of those same functions, so the screens never disagree.
// A real studio does not use this file: connected agents send their own work.
const Work = (() => {
  /* ---------- Moss and Mortar: a village that is packed, saved, loaded and then drawn ---------- */
  const firstVillage = {
    houses: [[58, 84, '#c9574a'], [128, 62, '#4f8ff0'], [204, 88, '#d99a2b']],
    trees: [[26, 78], [100, 104], [176, 58], [262, 70], [296, 112]],
    folk: [[96, 134], [150, 128], [226, 140]],
    day: 12,
  };
  function packVillage(village) {
    const line = (spot) => spot.join(' ');
    return {
      version: 2,
      day: village.day,
      walls: village.houses.map(line),
      trees: village.trees.map(line),
      folk: village.folk.map(line),
    };
  }
  function saveVillage(village, shelf) {
    const packed = packVillage(village);
    shelf.set('village', JSON.stringify(packed));
    return packed;
  }
  function openWall(text, version) {
    // Version 1 used commas and had no roof colour.
    const [x, y, roof] = text.split(version < 2 ? ',' : ' ');
    return [Number(x), Number(y), roof ?? '#c9574a'];
  }
  function loadVillage(shelf) {
    const packed = JSON.parse(shelf.get('village'));
    const spot = (text) => text.split(' ').map(Number);
    return {
      day: packed.day,
      houses: packed.walls.map((w) => openWall(w, packed.version)),
      trees: packed.trees.map(spot),
      folk: packed.folk.map(spot),
    };
  }
  const shelf = new Map();
  saveVillage(firstVillage, shelf);
  const village = loadVillage(shelf);

  const rect = (c, q, x, y, w, h) => { c.fillStyle = q; c.fillRect(x, y, w, h); };
  const shape = (c, q, ...points) => { c.fillStyle = q; c.beginPath(); points.forEach(([x, y]) => c.lineTo(x, y)); c.fill(); };
  const dot = (c, q, x, y, r) => { c.fillStyle = q; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const words = (c, q, size, text, x, y, weight = 800) => { c.fillStyle = q; c.font = `${weight} ${size}px "M PLUS Rounded 1c","Trebuchet MS",sans-serif`; c.fillText(text, x, y); };

  function land(c) {
    const sky = c.createLinearGradient(0, 0, 0, 80);
    sky.addColorStop(0, '#ffb37a'); sky.addColorStop(1, '#ffe2b0');
    rect(c, sky, 0, 0, 320, 80);
    shape(c, '#b98a5a', [0, 66], [70, 34], [150, 62], [230, 28], [320, 60], [320, 90], [0, 90]);
    rect(c, '#a9a14a', 0, 72, 320, 108);
  }
  function houses(c) {
    village.houses.forEach(([x, y, roof]) => {
      rect(c, '#e9dcc3', x, y, 44, 30);
      shape(c, roof, [x - 6, y], [x + 22, y - 22], [x + 50, y]);
      rect(c, '#6b4a34', x + 17, y + 12, 10, 18);
      rect(c, '#ffe58a', x + 5, y + 8, 8, 8); rect(c, '#ffe58a', x + 31, y + 8, 8, 8);
    });
  }
  function river(c, t) {
    shape(c, '#5aa9d6', [0, 150], [110, 142], [200, 156], [320, 146], [320, 166], [200, 174], [110, 160], [0, 170]);
    for (let i = 0; i < 6; i += 1) rect(c, '#bfe6f7', (i * 58 + t * 9) % 320, 154 + (i % 3) * 4, 14, 1.5);
  }
  function trees(c) {
    village.trees.forEach(([x, y], i) => {
      rect(c, '#6b4a34', x - 2, y, 5, 16);
      dot(c, ['#d9652b', '#e59a2f', '#b8452e'][i % 3], x, y - 5, 14);
      dot(c, ['#ef8a4a', '#f6bd55', '#d9652b'][i % 3], x - 4, y - 9, 7);
    });
  }
  function folk(c, t) {
    village.folk.forEach(([x, y], i) => {
      const hop = Math.abs(Math.sin(t * 2 + i)) * 3;
      rect(c, ['#7b4be0', '#2aa37c', '#e8604c'][i], x - 4, y - 10 - hop, 8, 11);
      dot(c, '#f6c9a0', x, y - 14 - hop, 4.5);
    });
  }
  function leaves(c, t) {
    for (let i = 0; i < 22; i += 1) {
      const y = (i * 37 + t * (9 + (i % 5) * 3)) % 190;
      dot(c, i % 2 ? '#e8604c' : '#f6bd55', (i * 53 + Math.sin(t + i) * 12) % 320, y, 2);
    }
  }

  /* ---------- Trailhead ---------- */
  const climb = [12, 18, 30, 34, 48, 66, 60, 74, 92, 84, 70, 78, 58, 40, 26, 20];
  function contours(c) {
    rect(c, '#e6f0d2', 0, 0, 320, 180);
    c.strokeStyle = '#b9cf97'; c.lineWidth = 1.5;
    for (let r = 14; r < 150; r += 13) { c.beginPath(); c.ellipse(206, 74, r * 1.35, r * 0.82, -0.35, 0, 7); c.stroke(); }
  }
  function lake(c) {
    c.fillStyle = '#8ccbea'; c.beginPath(); c.ellipse(70, 122, 44, 22, 0.2, 0, 7); c.fill();
    words(c, '#2a6f96', 9, 'Heron Lake', 46, 125);
  }
  function trail(c) {
    c.strokeStyle = '#e8533f'; c.lineWidth = 4; c.setLineDash([7, 5]); c.beginPath();
    [[22, 160], [70, 92], [116, 104], [160, 58], [206, 74], [262, 34]].forEach(([x, y]) => c.lineTo(x, y));
    c.stroke();
  }
  function huts(c) {
    [[70, 92], [160, 58], [262, 34]].forEach(([x, y], i) => { dot(c, '#2b1f4a', x, y, 8); words(c, '#fff', 10, String(i + 1), x - 3, y + 3.5); });
  }
  function profile(c, x, y, w, h) {
    shape(c, '#2a6fdb', [x, y + h], ...climb.map((m, i) => [x + (i / 15) * w, y + h - (m / 100) * h]), [x + w, y + h]);
  }
  function tripCard(c) {
    rect(c, '#fff', 12, 118, 128, 52); profile(c, 20, 126, 112, 26);
    words(c, '#2b1f4a', 9, '8.4 km, 620 m up', 20, 164);
  }
  function cardShell(c) { rect(c, '#dfe7fb', 0, 0, 320, 180); rect(c, '#fff', 24, 16, 272, 148); words(c, '#2b1f4a', 17, 'Ridge loop', 40, 42); }
  function cardProfile(c) { profile(c, 40, 54, 240, 62); }
  function cardClimbs(c) { shape(c, '#e8533f', [104, 116], [104, 86.2], [120, 75.1], [120, 116]); shape(c, '#e8533f', [152, 116], [152, 70.1], [168, 59], [168, 116]); words(c, '#c23f2e', 9, 'Steep', 98, 68); }
  function cardMarks(c) { c.strokeStyle = '#2b1f4a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(168, 50); c.lineTo(168, 116); c.stroke(); dot(c, '#ffd23f', 168, 59, 5); words(c, '#2b1f4a', 9, 'Summit 1,240 m', 176, 58); }
  function cardStats(c) { [['8.4 km', 'Distance'], ['620 m', 'Climb'], ['3 h 10', 'Time']].forEach(([a, b], i) => { words(c, '#2b1f4a', 16, a, 40 + i * 84, 140); words(c, '#5d5480', 9, b, 40 + i * 84, 153, 600); }); }

  /* ---------- Planter Bot ---------- */
  const damp = (i) => 38 + 22 * Math.abs(Math.sin(i / 5)) + (i % 3);
  function bench(c) { rect(c, '#eaf3ea', 0, 0, 320, 180); rect(c, '#cfae86', 0, 148, 320, 32); }
  function pot(c) { shape(c, '#d0673f', [36, 92], [134, 92], [122, 150], [48, 150]); rect(c, '#b4532f', 30, 84, 110, 12); }
  function plant(c, t) { for (let i = 0; i < 7; i += 1) { c.save(); c.translate(85, 86); c.rotate((i - 3) * 0.36 + Math.sin(t + i) * 0.03); c.fillStyle = i % 2 ? '#3fa566' : '#6cc97d'; c.beginPath(); c.ellipse(0, -28, 8, 30, 0, 0, 7); c.fill(); c.restore(); } }
  function tank(c, t) { rect(c, '#fff', 158, 96, 34, 54); rect(c, '#8ccbea', 161, 112 + Math.sin(t) * 1.5, 28, 35); c.strokeStyle = '#2b1f4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(174, 98); c.quadraticCurveTo(150, 60, 112, 84); c.stroke(); }
  function readings(c) { rect(c, '#fff', 206, 18, 104, 82); words(c, '#2b1f4a', 9, 'Soil moisture', 213, 32); c.strokeStyle = '#2aa37c'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 30; i += 1) c.lineTo(213 + i * 3.1, 96 - damp(i)); c.stroke(); }

  /* ---------- Tabletop Arcade: an attract screen that plays itself ---------- */
  const swing = (t, size) => Math.abs((t % (size * 2)) - size);
  function stars(c, t) { rect(c, '#17123a', 0, 0, 320, 180); for (let i = 0; i < 40; i += 1) rect(c, '#8f86c4', (i * 71 + 320 - ((t * (4 + (i % 4) * 3)) % 320)) % 320, (i * 47) % 180, 2, 2); }
  function ball(c, t) { rect(c, '#ffd23f', 20 + swing(t * 90, 272), 14 + swing(t * 61, 144), 8, 8); }
  function paddles(c, t) { const y = 14 + swing(t * 61, 144); rect(c, '#ff5a4f', 10, Math.min(146, Math.max(4, y - 14)), 7, 32); rect(c, '#45cfae', 303, Math.min(146, Math.max(4, y - 12)), 7, 32); }
  function score(c, t) { words(c, '#fff', 26, String(Math.floor(t / 9) % 10), 130, 34); words(c, '#fff', 26, String(Math.floor(t / 13) % 10), 178, 34); }
  function press(c, t) { if (t % 1.4 < 0.9) words(c, '#ff8fb5', 15, 'Press both buttons', 92, 150); }
  // The side panel, to scale: 1 mm is 0.32 of a unit.
  const PANEL = [[0, 420], [0, 96], [118, 0], [214, 0], [300, 168], [300, 420]];
  function sheet(c) { rect(c, '#1f4f8f', 0, 0, 320, 180); c.fillStyle = '#3a6cae'; for (let i = 0; i < 320; i += 16) c.fillRect(i, 0, 0.6, 180); for (let i = 0; i < 180; i += 16) c.fillRect(0, i, 320, 0.6); }
  function outline(c) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); PANEL.forEach(([x, y]) => c.lineTo(40 + x * 0.32, 22 + y * 0.32)); c.closePath(); c.stroke(); }
  function sizes(c) { words(c, '#ffe58a', 9, '300 mm', 72, 170); words(c, '#ffe58a', 9, '420', 14, 94); words(c, '#ffe58a', 9, '96', 74, 17); words(c, '#fff', 9, 'Side panel, cut two', 38, 12); }
  function holes(c) { [[60, 380], [240, 380], [150, 120]].forEach(([x, y]) => { c.strokeStyle = '#ffe58a'; c.lineWidth = 1.5; c.beginPath(); c.arc(40 + x * 0.32, 22 + y * 0.32, 4, 0, 7); c.stroke(); }); }
  function cuts(c) { [['Part', 'Qty', 'Size, mm'], ['Side', '2', '420 x 300'], ['Top', '1', '360 x 214'], ['Shelf', '1', '360 x 180'], ['Back', '1', '420 x 360'], ['Batten', '4', '360 x 20']].forEach((row, i) => row.forEach((s, j) => words(c, i ? '#fff' : '#ffe58a', 11, s, 162 + [0, 56, 88][j], 40 + i * 22))); }

  // The marquee, the strip that lights up on top.
  function glow(c) { const g = c.createRadialGradient(160, 90, 10, 160, 90, 190); g.addColorStop(0, '#ff5a4f'); g.addColorStop(1, '#5a1f6e'); rect(c, g, 0, 0, 320, 180); }
  function rays(c, t) { c.translate(160, 90); c.rotate(t * 0.08); for (let i = 0; i < 12; i += 1) { c.rotate(Math.PI / 6); shape(c, '#ff8a5c66', [0, 0], [260, -26], [260, 26]); } }
  function band(c) { shape(c, '#2b1f4a', [18, 56], [302, 44], [302, 128], [18, 138]); shape(c, '#ffd23f', [26, 63], [294, 52], [294, 121], [26, 130]); }
  function lettering(c) { c.translate(160, 92); c.rotate(-0.035); c.textAlign = 'center'; words(c, '#2b1f4a', 40, 'TABLETOP', 3, 3); words(c, '#fff', 40, 'TABLETOP', 0, 0); words(c, '#2b1f4a', 21, 'ARCADE', 0, 24); c.textAlign = 'left'; }
  function bulbs(c, t) { for (let i = 0; i < 17; i += 1) { const on = (i + Math.floor(t * 3)) % 3 === 0; dot(c, on ? '#fff' : '#ffb15a', 16 + i * 18, 22 + (i % 2) * 3, 5); dot(c, on ? '#ffb15a' : '#fff', 16 + i * 18, 156 + (i % 2) * 3, 5); } }

  /* ---------- Sign-up Kiosk ---------- */
  function kiosk(c) { rect(c, '#0f3d8c', 0, 0, 320, 180); rect(c, '#fff', 40, 14, 240, 152); }
  function welcome(c) { words(c, '#0f3d8c', 18, 'Welcome to the lab', 58, 42); words(c, '#5d5480', 10, 'Sign up for a session in under a minute.', 58, 58, 600); }
  function fields(c) { ['Your name', 'Session'].forEach((s, i) => { words(c, '#2b1f4a', 9, s, 58, 76 + i * 34); c.strokeStyle = '#0f3d8c'; c.lineWidth = 1.5; c.strokeRect(58, 80 + i * 34, 204, 18); }); }
  function send(c) { rect(c, '#fa4616', 58, 140, 84, 18); words(c, '#fff', 10, 'Sign me up', 72, 153); }

  const src = (...fns) => fns.map((f) => String(f).replace(/^ {2}/gm, '')).join('\n\n');
  const tasks = {
    'MOS-20': { type: 'code', name: 'village.js', text: src(packVillage, saveVillage, openWall, loadVillage, houses, river, trees, folk) },
    'MOS-23': { type: 'text', name: 'Lighting for tiles', text: '# Lighting for tiles\nThree ways to light a village seen from above.\n| Way | Looks | Runs on a phone |\n| Baked into tiles | Soft, never moves | Easily |\n| Light mask on top | Warm pools, moves | Yes |\n| Normal maps | Best at dusk | Needs testing |\n- Baked light needs a second tile set for night\n- A mask can reuse the tiles we have\n- Normal maps double the art work\n# So far\nBake the daylight, then add a mask for lanterns after sunset.' },
    'MOS-21': { type: 'text', name: 'Harvest fair lines', text: '# Harvest fair, villager lines\n- My pie won third place. There were three pies.\n- The scarecrow waved at me. I waved back.\n- Every stone you set has kept somebody dry.\n- I grew this pumpkin. It grew me a bad back.\n- Is that wall new? It looks older than me.\n- They want me to judge the jam. I have enemies now.\n- We dance when the lanterns are lit. Bring boots.\n- My gran carved her name in that arch. Find it.\n- The river is loud tonight. It likes the music.\n- I came for one apple. I have eleven.\n- Leave a stone at the gate. It is how we say thanks.\n- Same time next year? We will still be here.' },
    'MOS-18': { type: 'text', name: 'Autumn theme brief', text: '# Autumn village theme\nFor Suno. 90 seconds, loops, no vocals.\n| Bars | Who plays | Feel |\n| 1 to 8 | Nylon guitar | Quiet street |\n| 9 to 16 | Add clarinet | Doors opening |\n| 17 to 24 | Add hand drum | The fair |\n| 25 to 32 | Guitar alone | Lanterns out |\n- Key of D, 84 beats a minute\n- Last bar must run into the first' },
    'TRL-42': { type: 'code', name: 'tiles.js', text: `const SHELF = 'tiles-v1';\n\n// Slippy-map tile numbers for a point.\nexport function tileAt(lat, lon, zoom) {\n  const n = 2 ** zoom;\n  const r = (lat * Math.PI) / 180;\n  const y = Math.asinh(Math.tan(r)) / Math.PI;\n  return {\n    x: Math.floor(((lon + 180) / 360) * n),\n    y: Math.floor(((1 - y) / 2) * n),\n    zoom,\n  };\n}\n\nexport function tilesAlong(route, zooms) {\n  const seen = new Map();\n  for (const zoom of zooms) {\n    for (const [lat, lon] of route) {\n      const t = tileAt(lat, lon, zoom);\n      seen.set(\`\${zoom}/\${t.x}/\${t.y}\`, t);\n    }\n  }\n  return [...seen.keys()];\n}\n\nexport async function saveRoute(route, base) {\n  const shelf = await caches.open(SHELF);\n  const keys = tilesAlong(route, [12, 14, 16]);\n  for (const key of keys) {\n    const url = \`\${base}/\${key}.png\`;\n    if (!(await shelf.match(url))) {\n      await shelf.add(url);\n    }\n  }\n  return keys.length;\n}\n\nexport async function readTile(url) {\n  const saved = await caches.match(url);\n  return saved ?? fetch(url);\n}` },
    'TRL-45': { type: 'draw', name: 'Elevation card', steps: [cardShell, cardProfile, cardClimbs, cardMarks, cardStats] },
    'TRL-44': { type: 'code', name: 'import.test.js', text: `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { readGpx } from './import.js';\n\nconst point = (lat, lon) =>\n  \`<trkpt lat="\${lat}" lon="\${lon}"/>\`;\n\ntest('reads every point in order', () => {\n  const file = point(1, 2) + point(3, 4);\n  assert.deepEqual(readGpx(file), [[1, 2], [3, 4]]);\n});\n\ntest('an empty file is not a route', () => {\n  assert.throws(() => readGpx(''), /no points/);\n});\n\ntest('skips points with no position', () => {\n  const file = '<trkpt/>' + point(5, 6);\n  assert.deepEqual(readGpx(file), [[5, 6]]);\n});\n\ntest('refuses impossible places', () => {\n  assert.throws(() => readGpx(point(95, 0)));\n});` },
    'TRL-39': { type: 'text', name: 'Permission flow review', text: '# Location permission, review\n- [x] Asks only when the map opens\n- [x] Says why before the system prompt\n- [x] Works if you say no\n- [x] Works if you say only this once\n- [ ] Settings link opens the right page\n# Note\nThe link opens the general settings page on older phones. Small fix, safe to merge first.' },
    'PLT-07': { type: 'code', name: 'sleep.ino', text: '#include "esp_sleep.h"\n\nconst int SOIL_PIN = 34;\nconst int PUMP_PIN = 26;\nconst int DRY = 2600;\nconst uint64_t HALF_HOUR = 30ULL * 60 * 1000000;\n\n// Kept through deep sleep.\nRTC_DATA_ATTR int waterings = 0;\n\nint readSoil() {\n  long total = 0;\n  for (int i = 0; i < 16; i++) {\n    total += analogRead(SOIL_PIN);\n    delay(5);\n  }\n  return total / 16;\n}\n\nvoid water(int ms) {\n  digitalWrite(PUMP_PIN, HIGH);\n  delay(ms);\n  digitalWrite(PUMP_PIN, LOW);\n  waterings++;\n}\n\nvoid setup() {\n  pinMode(PUMP_PIN, OUTPUT);\n  digitalWrite(PUMP_PIN, LOW);\n  if (readSoil() > DRY) water(2500);\n  esp_sleep_enable_timer_wakeup(HALF_HOUR);\n  esp_deep_sleep_start();\n}\n\nvoid loop() {}' },
    'PLT-08': { type: 'diagram', name: 'Planter Bot, power and signals', text: 'flowchart LR\n  bat[Battery 18650] --> reg[3.3 V regulator]\n  reg --> esp[ESP32 board]\n  bat -->|5 V boost| drv[Pump driver]\n  soil[Soil sensor] -->|analog| esp\n  float[Tank float switch] -->|on or off| esp\n  esp -->|GPIO 26| drv\n  drv --> pump[Water pump]\n  esp -->|Wi-Fi, once a day| app[Phone alert]\n  pump --> pot[Planter]' },
    'PLT-10': { type: 'text', name: 'Parts list', text: '# Planter Bot, parts\n| Part | Qty | What to check |\n| ESP32 dev board | 1 | Deep sleep current |\n| Capacitive soil sensor | 1 | Not the bare-metal kind |\n| 5 V mini pump | 1 | Under 300 mA |\n| Logic-level MOSFET | 1 | Opens at 3.3 V |\n| 18650 cell and holder | 1 | Built-in protection |\n| Float switch | 1 | Food-safe plastic |\n| Silicone tube, 6 mm | 1 m | Fits the pump |\n- Find two suppliers for each before ordering' },
    'PLT-11': { type: 'text', name: 'Assembly guide', text: '# Put the planter together\n- Press the pump into the printed bracket until it clicks\n- Slide the bracket onto the tank rim\n- Push the tube over the pump and through the back hole\n- Plug the soil sensor into the socket marked S\n- Fill the tank to the line\n- Hold the button for three seconds. The light blinks twice\n# Before you add soil\nRun one test watering over a sink.' },
    'ARC-12': { type: 'draw', name: 'Side panel cut list', steps: [sheet, outline, sizes, holes, cuts] },
    'ARC-15': { type: 'draw', name: 'Marquee', steps: [glow, rays, band, lettering, bulbs] },
    'ARC-14': { type: 'text', name: 'Attract jingle brief', text: '# Attract-mode jingle\nFor Suno. 12 seconds, loops, no vocals.\n| Beat | Sound |\n| 1 to 4 | Coin drop, rising square wave |\n| 5 to 12 | Four-note hook, twice |\n| 13 to 16 | Drum fill, then a gap |\n- 132 beats a minute, key of C\n- Quiet enough to live with on a desk' },
    'KSK-05': { type: 'text', name: 'Themes in the notes', text: '# What people ask at sign-up\nMade-up sample notes, sorted into themes.\n| Theme | Notes | Example |\n| How long | 9 | Will I be done by three? |\n| Where | 7 | Which door is it? |\n| What to bring | 5 | Do I need my laptop? |\n| Changing times | 4 | Can I move my slot? |\n# What the screen should do\n- Say how long it takes, first thing\n- Show a map before asking for a name\n- Offer other times on the same page' },
    'KSK-06': { type: 'text', name: 'Welcome wording', text: '# Welcome screen, two versions\n# Plain\nWelcome to the lab. Sign up for a session in under a minute.\n# Friendly\nHi there. Pick a time that suits you and we will do the rest.\n- Button: Sign me up\n- If full: Every slot today is taken. See tomorrow?' },
    'KSK-07': { type: 'text', name: 'Accessibility script', text: '# Try it without a mouse\n- [x] Tab reaches every field in order\n- [x] The focused field is easy to see\n- [ ] Errors are read out, not just coloured\n- [ ] Text still fits at double size\n- [ ] Buttons are at least 44 pixels tall\n- [ ] Works in high contrast mode' },
  };
  return {
    tasks,
    // Each project's own look, one layer at a time.
    looks: { MOS: [land, houses, river, trees, folk, leaves], TRL: [contours, lake, trail, huts, tripCard], PLT: [bench, pot, plant, tank, readings], ARC: [stars, paddles, ball, score, press], KSK: [kiosk, welcome, fields, send] },
    plans: {
      TRL: 'flowchart LR\n  gpx[GPX file] --> imp[Route import]\n  imp --> store[Trip store]\n  store --> map[Map screen]\n  store --> card[Elevation card]\n  store --> dl[Tile downloader]\n  dl --> cache[Offline tiles]\n  cache --> map\n  gps[Phone GPS] --> map',
      MOS: 'flowchart LR\n  input[Taps] --> build[Building rules]\n  build --> village[Village state]\n  village --> save[Save and load]\n  save --> shelf[Save slots]\n  village --> draw[Tile painter]\n  time[Day and season] --> village\n  time --> light[Lighting]\n  light --> draw\n  draw --> out[Screen]',
      PLT: tasks['PLT-08'].text,
      ARC: 'flowchart LR\n  btn[Two buttons] --> usb[USB encoder]\n  usb --> loop[Game loop]\n  loop --> play[Rally]\n  loop --> show[Attract mode]\n  play --> scr[Screen]\n  show --> scr\n  play --> snd[Speaker]\n  show --> snd',
      KSK: 'flowchart LR\n  scr[Kiosk screen] --> form[Sign-up form]\n  form --> chk[Checks]\n  chk --> api[UF-hosted service]\n  api --> db[Session list]\n  db --> desk[Front desk view]',
    },
  };
})();
