{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { esc } = Live;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const who = Object.fromEntries([...TEAM, ...ENGINES].map((s) => [s.id, s]));

/* ---------- state: plain JSON, so an update to the page can restore it ---------- */
const fresh = () => ({
  t: START, speed: 1, reserve: 20, autoHome: false, seq: 1, pr: 58, open: 'TRL',
  left: Object.fromEntries(ENGINES.map((e) => [e.id, e.windows.map((w) => ({ used: w.used, left: w.left }))])),
  projects: structuredClone(PROJECTS),
  shifts: Object.entries(RUNNING).map(([id, done], i) => {
    const k = PROJECTS.flatMap((p) => p.tasks).find((q) => q.id === id);
    return { id: `r${i}`, task: id, agent: k.agent, by: k.by, size: k.size, done };
  }),
  asks: [], snooze: {}, chat: [], news: 'Nine agents are at work. Your lead programmer is running low on Claude.',
});
let S = fresh();
let at = 0; // which inbox card is showing
let view = 'office';

const projOf = (id) => S.projects.find((p) => p.tasks.some((k) => k.id === id));
const taskOf = (id) => projOf(id)?.tasks.find((k) => k.id === id);
const jobOf = (agent) => S.shifts.find((s) => s.agent === agent);
const on = (engine) => S.shifts.filter((s) => s.by === engine && !s.held);
const busy = (agent) => S.projects.some((p) => p.tasks.some((k) => k.agent === agent && k.status === 'running'));
const ask = (a, front) => S.asks[front ? 'unshift' : 'push']({ id: `a${S.seq++}`, ...a });
// An agent's pixel portrait, or an AI tool's own logo.
const face = (id, sm) => `<img class="${who[id].logo ? 'logo' : 'face'}${sm ? ' sm' : ''}" src="${who[id].logo ? `logos/${who[id].logo}` : Art.face(id)}" alt="">`;
// People go by their job titles: title() starts a line, role() sits inside a sentence.
const title = (id) => (id === 'you' ? Live.boss() : who[id].job);
const role = (id) => title(id).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
// Work is checked by the agent's lead. A director's is checked by a named colleague.
const checker = (id) => who[id].check ?? who[id].boss;
const andList = (l) => new Intl.ListFormat('en').format(l);

/* ---------- time and number formats ---------- */
const DAYS = ['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue'];
const clock = (t) => { const m = Math.floor(t) % D, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const dayOf = (t) => DAYS[Math.floor(t / D) % 7];
const span = (m) => { m = Math.max(0, Math.ceil(m)); return m >= 2 * D ? `${Math.round(m / D)} days` : m >= H ? `${Math.floor(m / H)}h ${String(m % H).padStart(2, '0')}m` : `${m}m`; };
const cap = (id, i) => Math.round(100 - S.left[id][i].used);
const LOW = { '5 hours': '5-hour', Week: 'weekly', Day: 'daily', Month: 'monthly' };

/* ---------- the producer: which engine has room, and which agent should take a task ---------- */
const cost = (e, size) => e.windows.map((w) => (w.rate * size) / 60);
const low = (e) => e.windows.some((w, i) => w.rate && S.left[e.id][i].used >= 100 - S.reserve);
function blocked(e, k, p, size = k.size) {
  if (!e.skills[k.kind]) return 'Not suited to this';
  if (p.level === 'uf' && !e.uf) return 'Restricted project';
  if (on(e.id).length >= (e.slots ?? 2)) return 'Full right now';
  const c = cost(e, size);
  if (e.windows.some((w, i) => S.left[e.id][i].used + c[i] > 100 - S.reserve)) return `Would dip into your ${S.reserve}% reserve`;
  return '';
}
// The window with the most to lose: a lot left and not long until it resets.
function ripest(e) {
  let best = null;
  e.windows.forEach((w, i) => {
    const v = (cap(e.id, i) / 100) * (1 - S.left[e.id][i].left / w.len);
    if (!best || v > best.v) best = { v, i, w };
  });
  return best;
}
const fit = (e, k) => e.skills[k.kind] * 0.3 + (ripest(e)?.v ?? 0.3);
const engineFor = (k, p, size, test = () => true) => ENGINES.filter((e) => test(e) && !blocked(e, k, p, size)).sort((a, b) => fit(b, k) - fit(a, k))[0];
// Specialists first, leads when they are tied up, workshop people on physical builds.
function agentFor(kind, p, used = new Set()) {
  const phys = p.type === 'Physical';
  const score = (a) => a.skills[kind] + (a.tier === 3 ? 0.5 : 0) + (a.phys ? (phys ? 2 : -1.5) : 0) - (busy(a.id) ? 0.7 : 0) - (used.has(a.id) ? 0.7 : 0);
  return TEAM.filter((a) => a.skills[kind]).sort((a, b) => score(b) - score(a))[0];
}
const ready = (k) => k.status === 'todo' && (!k.after || taskOf(k.after)?.status === 'done');
function why(e) {
  const r = ripest(e);
  return r ? `${cap(e.id, r.i)}% of the ${LOW[r.w.name]} allowance is unused and it resets in ${span(S.left[e.id][r.i].left)}.` : `${e.none}. Nothing expires, so this is free to run.`;
}
function propose(want = 3) {
  if (Live.on) return; // real agents ask for themselves
  const open = S.asks.filter((a) => a.type === 'shift');
  const engines = new Set(open.map((a) => a.by)), agents = new Set(open.map((a) => a.agent)), seen = new Set(S.asks.map((a) => a.task));
  const all = [];
  S.projects.forEach((p) => p.tasks.forEach((k) => {
    if (!ready(k) || k.kind === 'hands' || seen.has(k.id) || (S.snooze[k.id] ?? 0) > S.t) return;
    const a = agentFor(k.kind, p);
    if (busy(a.id)) return;
    ENGINES.forEach((e) => { if (!blocked(e, k, p)) all.push({ k, e, a, v: fit(e, k) }); });
  }));
  all.sort((x, y) => y.v - x.v);
  let n = open.length;
  for (const { k, e, a } of all) {
    if (n >= want) break;
    if (engines.has(e.id) || agents.has(a.id) || seen.has(k.id)) continue;
    engines.add(e.id); agents.add(a.id); seen.add(k.id);
    if (S.autoHome && e.id === 'home') start(k.id, a.id, 'home'); else { ask({ type: 'shift', task: k.id, agent: a.id, by: e.id }); n += 1; }
  }
  // Stopped agents and anything you asked for first, then expiring allowances, then finished work. The card on screen stays put.
  const now = S.asks[at];
  const rank = (a) => (a.type === 'switch' || a.mine ? 0 : a.type !== 'shift' ? 2 : (S.left[a.by][ripest(who[a.by])?.i]?.left ?? D) < 12 * H ? 1 : 3);
  S.asks.sort((a, b) => rank(a) - rank(b));
  if (at) at = Math.max(0, S.asks.indexOf(now));
}

/* ---------- shifts ---------- */
const news = (msg) => { S.news = msg; $('#news').innerHTML = `<p>${esc(msg)}</p>`; };
let posts = 0, drawn = -1;
const post = (by, text, more = {}) => { posts += 1; S.chat.push({ by, text, ...more }); if (S.chat.length > 80) S.chat.shift(); };
const drop = (id) => { S.asks = S.asks.filter((a) => a.id !== id); at = 0; };
function start(taskId, agent, by) {
  const k = taskOf(taskId), e = who[by];
  Object.assign(k, { agent, by, status: 'running' });
  if (e.how === 'hand') {
    ask({ type: 'paste', task: taskId, agent, by }, true);
    news(`Your ${role(agent)} wrote the prompt for ${taskId}. ${e.name} needs you to paste it.`);
  } else {
    S.shifts.push({ id: `r${S.seq++}`, task: taskId, agent, by, size: k.size, done: 0 });
    news(`Your ${role(agent)} started ${taskId} on ${e.name}. Back in ${span(k.size)}.`);
    office.speak(agent, 'On it.');
  }
}
const NOTE = { code: 'Reads well, and the tests pass.', arch: 'I can build from this.', test: 'Good coverage. It caught one real bug.', review: 'I agree with these notes.', ui: 'On style. The spacing is right now.', music: 'It loops cleanly.', words: 'Sounds like us.', docs: 'Clear enough to follow without me.', research: 'The sources check out.' };
function finish(k, agent, by) {
  k.status = 'review';
  const boss = who[checker(agent)], code = ['code', 'test', 'ui'].includes(k.kind);
  if (code) k.pr = S.pr++;
  ask({ type: 'check', task: k.id, agent, by });
  post(agent, code ? `${k.id} is up as pull request #${k.pr}.` : `${k.id} is ready to read.`);
  post(boss.id, `${NOTE[k.kind]} Over to you, boss.`);
  news(`Your ${role(agent)} finished ${k.id} and your ${role(boss.id)} checked it.`);
  office.speak(agent, 'Done! Take a look.');
}
function spend(by, mins) { who[by].windows.forEach((w, i) => { const l = S.left[by][i]; l.used = Math.min(100, l.used + (w.rate * mins) / 60); }); }
const STAT = { code: 0, arch: 3, test: 0, review: 0, ui: 1, music: 2, words: 3, docs: 3, research: 3 };
const SPOT = ['#4f8ff0', '#ff5a4f', '#ffd23f', '#45cfae'];

function step(dt) {
  S.t += dt;
  let changed = false;
  for (const sh of [...S.shifts]) {
    const e = who[sh.by], k = taskOf(sh.task), p = projOf(sh.task);
    if (sh.held) {
      if (low(e)) continue;
      sh.held = false; changed = true;
      S.asks = S.asks.filter((q) => q.shift !== sh.id);
      news(`${e.name} has room again, so your ${role(sh.agent)} is back on ${sh.task}.`);
    }
    const was = sh.done;
    sh.done = Math.min(sh.size, sh.done + dt);
    spend(sh.by, sh.done - was);
    if (Math.floor(sh.done / 5) > Math.floor(was / 5)) { p.stats[STAT[k.kind]][1] += 1; office.pop(sh.agent, SPOT[STAT[k.kind]]); }
    if (sh.done >= sh.size) { S.shifts = S.shifts.filter((q) => q !== sh); finish(k, sh.agent, sh.by); changed = true; } else if (low(e)) {
      // The tool is down to the reserve: stop, and ask before carrying on somewhere else.
      sh.held = true; changed = true;
      const to = engineFor(k, p, sh.size - sh.done, (q) => q !== e && q.how !== 'hand');
      ask({ type: 'switch', shift: sh.id, task: sh.task, agent: sh.agent, by: sh.by, to: to?.id }, true); at = 0;
      post('slate', to ? `${e.name} is down to your ${S.reserve}% reserve, so our ${role(sh.agent)} has stopped. ${to.name} has room. Shall I switch them over?` : `${e.name} is down to your ${S.reserve}% reserve and nothing else fits, so our ${role(sh.agent)} is waiting.`);
      news(`Your ${role(sh.agent)} stopped: ${e.name} hit your reserve.`);
      office.speak(sh.agent, `${e.name} is out of room!`);
    }
  }
  ENGINES.forEach((e) => e.windows.forEach((w, i) => {
    const l = S.left[e.id][i];
    l.left -= dt;
    if (l.left <= 0) {
      if (l.used < 60) news(`${e.name}’s ${LOW[w.name]} allowance reset with ${Math.round(100 - l.used)}% unused.`);
      l.left += w.len; l.used = 0; changed = true;
    }
  }));
  const before = S.asks.map((a) => a.id).join();
  S.asks = S.asks.filter((a) => a.type !== 'shift' || (taskOf(a.task).status === 'todo' && !busy(a.agent) && !blocked(who[a.by], taskOf(a.task), projOf(a.task))));
  propose();
  if (changed || before !== S.asks.map((a) => a.id).join()) render();
  live();
}

/* ---------- live values: text and widths only, so taps and focus survive ---------- */
function value(key) {
  const [f, a, b] = key.split(':');
  if (f === 'now') return `${dayOf(S.t)} ${clock(S.t)}`;
  if (f === 'at') return clock(S.t + +a);
  if (f === 'left') return `${cap(a, +b)}% left`;
  if (f === 'pct') return `${cap(a, +b)}%`;
  if (f === 'reset') return `resets ${span(S.left[a][+b].left)}`;
  if (f === 'go') { const s = S.shifts.find((q) => q.id === a); return !s ? '' : s.held ? 'Stopped' : Live.on ? `${s.done}% done` : `${span(s.size - s.done)} left`; }
  if (f === 'eta') { const s = S.shifts.find((q) => q.id === a); return !s ? '' : s.held ? 'stopped' : `done in ${span(s.size - s.done)}`; }
  if (f === 'why') return why(who[a]);
  if (f === 'shows') return onScreen(key.slice(6)).work.name ?? '';
  if (f === 'stat') return S.projects.find((p) => p.id === a).stats[+b][1];
  return '';
}
function measure(key) {
  const [f, a, b] = key.split(':');
  const s = S.shifts.find((q) => q.id === a);
  if (f === 'left') return 100 - S.left[a][+b].used;
  if (f === 'done') return s ? (s.done / s.size) * 100 : 100;
  if (f === 'x') return (S.left[a][+b].left / D) * 100;
  if (f === 'run') return s ? Math.max(1.5, ((s.size - s.done) / D) * 100) : 0;
  return 0;
}
function live() {
  $$('[data-live]').forEach((e) => { const v = String(value(e.dataset.live)); if (e.textContent !== v) e.textContent = v; });
  if (view === 'office' && posts !== drawn) drawChat();
  $$('[data-w]').forEach((e) => { e.style.width = `${measure(e.dataset.w)}%`; });
  $$('[data-x]').forEach((e) => { const x = measure(e.dataset.x); e.style.left = `${x}%`; e.hidden = x > 99; });
}

/* ---------- inbox ---------- */
const promptFor = (k, p) => (k.kind === 'music'
  ? `${k.title}. For “${p.name}”: ${p.line}. Warm, loopable, no vocals.`
  : `You are writing for “${p.name}”: ${p.line}. Task: ${k.title}. Keep it short and give two options.`);
function engineSelect(k, p, chosen, size, skip) {
  return `<select id="swap" class="grow">${ENGINES.filter((e) => e.skills[k.kind] && e.id !== skip).map((e) => { const no = e.id === chosen ? '' : skip && e.how === 'hand' ? 'needs pasting' : blocked(e, k, p, size).toLowerCase(); return `<option value="${e.id}"${e.id === chosen ? ' selected' : ''}${no ? ' disabled' : ''}>${esc(e.name)}${no ? ` (${no})` : ''}</option>`; }).join('')}</select>`;
}
function drawInbox() {
  const box = $('#inbox'), n = S.asks.length;
  at = Math.min(at, Math.max(0, n - 1));
  if (Live.on) { Live.inbox(); return; }
  $('#segn').textContent = n;
  const a = S.asks[at];
  const head = `<div class="row"><h2 class="grow">Waiting for you</h2>${n > 1 ? '<button class="btn quiet" data-do="next">Next</button>' : ''}<span class="count px">${n}</span></div>`;
  if (!a) { box.innerHTML = `${head}<p style="margin-top:8px">All clear. Your producer will ask when an AI tool has room for the next task.</p>`; return; }
  const p = a.type === 'gate' ? S.projects.find((q) => q.id === a.proj) : projOf(a.task), k = taskOf(a.task), g = who[a.agent], e = who[a.by];
  const top = (id, say, what, tool) => `<div class="row" style="margin-top:8px"><span class="duo">${face(id)}${tool ? face(tool, 1) : ''}</span><p class="grow">${say}</p></div><h3>${esc(what)}</h3>`;
  const facts = (rows) => `<dl class="facts">${rows.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>`;
  const acts = (html) => `<div class="row wrap acts">${html}</div>`;
  if (a.type === 'shift') {
    const c = cost(e, k.size).map((v, i) => (v ? `${Math.max(1, Math.round(v))}% of the ${LOW[e.windows[i].name]} allowance` : '')).filter(Boolean).join(', ');
    box.innerHTML = head + top(g.id, `<b class="b">Can your ${esc(role(a.agent))} start this on ${esc(e.name)}?</b> <span data-live="why:${e.id}"></span>`, k.title, e.id)
      + facts([['Project', `${esc(p.name)}, ${k.id}`], ['Takes', `about ${span(k.size)}${c ? `, ${c}` : ''}`], ['Limits', e.how === 'hand' ? 'You paste the prompt yourself' : `Own branch, checked by your ${esc(role(checker(g.id)))}, never merges`]])
      + `<label class="row swap">Run it on ${engineSelect(k, p, a.by)}</label>` + acts('<button class="btn go" data-do="approve">Approve</button><button class="btn" data-do="later">Ask in an hour</button><button class="btn quiet" data-do="skip">Skip</button>');
  } else if (a.type === 'switch') {
    const sh = S.shifts.find((q) => q.id === a.shift), i = e.windows.findIndex((w, j) => w.rate && S.left[e.id][j].used >= 100 - S.reserve), rest = sh.size - sh.done;
    box.innerHTML = head + top(g.id, `<b class="b">Your ${esc(role(a.agent))} ran out of room on ${esc(e.name)}.</b> ${a.to ? `Carry on with ${esc(who[a.to].name)}?` : 'Nothing else fits right now.'}`, k.title, e.id)
      + facts([['Project', `${esc(p.name)}, ${k.id}`], ['Left to do', `about ${span(rest)}, notes and branch go along`], [esc(e.name), i >= 0 ? `<span data-live="reset:${e.id}:${i}"></span>` : 'has room again']])
      + (a.to ? `<label class="row swap">Switch to ${engineSelect(k, p, a.to, rest, a.by)}</label>` : '') + acts(`${a.to ? '<button class="btn go" data-do="switch">Switch tool</button>' : ''}<button class="btn" data-do="wait">Wait for the reset</button>`);
  } else if (a.type === 'paste') {
    box.innerHTML = head + top(g.id, `<b class="b">Your ${esc(role(a.agent))} wrote this for ${esc(e.name)}.</b> It has no way in for other programs, so you paste it.`, k.title, e.id)
      + `<textarea id="prompt" rows="3" aria-label="Prompt to paste" readonly>${esc(promptFor(k, p))}</textarea>` + acts('<button class="btn go" data-do="copy">Copy prompt</button><button class="btn" data-do="pasted">I have the result</button>');
  } else if (a.type === 'gate') {
    const i = Math.min(4, Math.floor((p.pct + 1) / 20));
    box.innerHTML = head + top('vista', `<b class="b">Go or no-go?</b> ${esc(p.name)} has done what we set out to do in the ${STAGES[i - 1]} stage.`, `Move ${p.name} to ${STAGES[i]}`)
      + facts([['Open bugs', p.bugs], ['Tasks left', p.tasks.filter((q) => q.status !== 'done').length]]) + acts(`<button class="btn go" data-do="gogate">Go to ${STAGES[i]}</button><button class="btn" data-do="nogate">Not yet</button>`);
  } else {
    box.innerHTML = head + top(g.id, `<b class="b">Your ${esc(role(a.agent))} is done and your ${esc(role(checker(g.id)))} checked it.</b> ${k.pr ? `Pull request #${k.pr} in ${esc(p.repo)}.` : `Saved with ${esc(p.name)}.`}`, k.title, e.id) + shot(g.id)
      + facts([['Project', `${esc(p.name)}, ${k.id}`], ['Made with', esc(e.name)]]) + acts(`<button class="btn go" data-do="accept">${k.pr ? 'Merge it' : 'Accept it'}</button><button class="btn" data-do="redo">Send it back</button>`);
  }
  live();
}

/* ---------- meeting room ---------- */
function drawChat() {
  const log = $('#log');
  drawn = posts;
  log.innerHTML = S.chat.map((m, i) => {
    const plan = m.plan ? `<ol>${m.plan.map((q) => `<li>${esc(q.title)}, <span class="b">${esc(role(q.agent))}</span></li>`).join('')}</ol>${m.used ? '<p class="b">Added to the project.</p>' : `<button class="btn go" data-plan="${i}">Add ${m.plan.length === 1 ? 'this task' : `these ${m.plan.length} tasks`}</button>`}` : '';
    const pick = m.choices ? `<span class="choices">${SCOPE.map(([t, d], j) => `<button data-pick="${i}:${j}"${m.chosen === undefined ? '' : ` disabled aria-pressed="${m.chosen === j}"`}><b>${t}</b>${d}</button>`).join('')}</span>` : '';
    return `<div class="msg${m.by === Live.mine() ? ' me' : ''}">${face(m.by, 1)}<div><b>${esc(title(m.by))}</b>${esc(m.text)}${pick}${plan}</div></div>`;
  }).join('');
  tail();
}
// Show the newest message from its top, so a question is never cut off above its answers.
function tail() { const log = $('#log'), m = log.lastElementChild; if (m) log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, m.offsetTop - log.offsetTop - 4); }
const WORDS = [
  ['research', /research|compare|find|which|option|look into|best|idea/i], ['arch', /architect|diagram|schema|wiring|structure|system design|fits? together/i], ['code', /build|code|feature|fix|bug|implement|firmware|\bapi\b|login|beta|release|launch|\bapp\b|\bsite\b|website|\btool\b|\bbot\b|\bgame\b|plugin|script|sensor|track/i],
  ['ui', /design|\bui\b|screen|\blook\b|interface|redesign|layout|logo|\bapp\b|\bsite\b|website|\bgame\b/i], ['music', /music|song|jingle|theme|sound|soundtrack/i], ['words', /write|words|story|dialogue|copy|email|wording/i],
  ['docs', /docs|guide|manual|readme|parts list|cut list|notes/i], ['hands', /\bprint|solder|\bcut\b|assemble|glue|wire|paint|shelf|wood|enclosure|cabinet/i], ['test', /test|beta|release|launch|ready|\bqa\b/i], ['review', /review|check over/i],
];
const ORDER = WORDS.map(([k]) => k);
const SCOPE = [['Quick prototype', 'The smallest thing that proves it.'], ['One finished piece', 'Built, checked and ready to use.'], ['The full version', 'Research first, tests and review after.']];
const DO_IT = {
  arch: 'draw how the parts fit together before anyone builds',
  research: 'compare the options and bring back one page with a pick', code: 'build it on its own branch and open a pull request', ui: 'mock up the screens so we can react to something real', music: 'write a music brief, then you paste it into Suno',
  words: 'draft two versions so you can choose a voice', docs: 'write it up as we go, so nothing gets lost', test: 'write the checks it has to pass', review: 'read every change before it reaches you', hands: 'set up the bench, but that part needs your hands',
};
const TITLE = { research: 'Look into options', arch: 'Draw how it fits together', code: 'Build it', ui: 'Design the screens', music: 'Write the music', words: 'Draft the words', docs: 'Write it up', test: 'Write the tests', review: 'Review the changes', hands: 'Make it on the bench' };
const SIZE = { research: 30, arch: 30, code: 90, ui: 60, music: 30, words: 30, docs: 30, test: 60, review: 30, hands: 90 };
const later = (n, f) => setTimeout(f, still ? 0 : n);
const say = (by, text, more) => { post(by, text, more); office.speak(by, text.length > 84 ? `${text.slice(0, 80).trim()}…` : text); drawChat(); };

function statusLine() {
  const r = ENGINES.filter((e) => e.windows.length && !low(e)).map((e) => ({ e, v: ripest(e).v })).sort((a, b) => b.v - a.v)[0];
  const now = S.shifts.length > 4 ? `${S.shifts.length} agents` : S.shifts.map((s) => `${role(s.agent)} on ${who[s.by].name}${s.held ? ' (stopped)' : ''}`).join(', ') || 'nobody';
  return `Working now: ${now}. ${r ? `${r.e.name} has the most to lose: ${why(r.e)}` : 'Every AI tool is at your reserve.'} ${S.asks.length ? `${S.asks.length} thing${S.asks.length > 1 ? 's are' : ' is'} waiting for you.` : 'Nothing is waiting for you.'}`;
}
const kindsIn = (text) => WORDS.filter(([, re]) => re.test(text)).map(([k]) => k);
function makePlan(text, p, scope) {
  let kinds = kindsIn(text);
  if (!kinds.length) kinds = ['research', 'code'];
  if (scope === 0) { const make = kinds.filter((k) => !['research', 'test', 'review', 'docs'].includes(k)); kinds = (make.length ? make : kinds).slice(0, 2); }
  if (scope >= 1 && kinds.includes('code')) kinds.push('review');
  if (scope === 2) kinds.push('research', ...(kinds.includes('code') ? ['test'] : ['docs']));
  const used = new Set(), short = text.length > 40 ? `${text.slice(0, 38).trim()}…` : text;
  return ORDER.filter((k) => kinds.includes(k)).map((kind) => {
    const a = kind === 'hands' ? who.you : agentFor(kind, p, used);
    used.add(a.id);
    return { kind, agent: a.id, title: `${TITLE[kind]}: ${short}`, size: Math.round((SIZE[kind] * [0.5, 1, 1.3][scope]) / 10) * 10 };
  });
}
function planLines(plan, p, pid, n, end) {
  const said = new Set();
  plan.forEach((q) => {
    const lead = who[LEAD[q.kind]], a = who[q.agent];
    if (said.has(lead.id + a.id)) return;
    said.add(lead.id + a.id);
    later(n, () => say(lead.id, a === lead || a.id === 'you' ? `I’ll ${DO_IT[q.kind]}.` : `Our ${role(a.id)} can ${DO_IT[q.kind]}. I’ll check it.`));
    n += 1700;
  });
  later(n, () => say('gantt', `${p.level === 'uf' ? `${p.name} is restricted, so every step runs on NaviGator Toolkit. ` : ''}Here’s the plan for ${p.name}.${plan.length > 1 ? ' Each step waits for the one before it.' : ''}`, { plan, pid }));
  later(n + 7000, end);
}
function talk(text, to, pid) { // scripted: on your own server, messages go to the real agents instead
  const p = S.projects.find((q) => q.id === pid);
  say('you', text);
  if (to === 'slate' || /tonight|unused|status|who.*(working|busy)|what.*doing/i.test(text)) return later(700, () => say('slate', statusLine()));
  const solo = to !== 'all' && Object.keys(who[to].skills).length ? who[to] : null;
  if (solo) {
    const kind = kindsIn(text).find((k) => solo.skills[k]) || Object.entries(solo.skills).sort((a, b) => b[1] - a[1])[0][0];
    const j = jobOf(solo.id), size = SIZE[kind], short = text.length > 40 ? `${text.slice(0, 38).trim()}…` : text;
    later(700, () => say(solo.id, `${j ? `I’m on ${j.task} for another ${span(j.size - j.done)}, then I’m all yours. ` : ''}I’ll ${DO_IT[kind]}.${p.level === 'uf' ? ` ${p.name} is restricted, so I’ll run on NaviGator Toolkit.` : ''}`, { plan: [{ kind, agent: solo.id, title: `${TITLE[kind]}: ${short}`, size }], pid }));
    return undefined;
  }
  // A meeting: a director asks, you choose, the leads hand out the work.
  const chair = p.type === 'Physical' ? 'root' : 'vista';
  gather([chair, 'gantt', ...makePlan(text, p, 2).map((q) => LEAD[q.kind])]);
  later(1500, () => say(chair, 'Before anyone starts, how far should we take the first version?', { choices: true, brief: text, pid }));
  return undefined;
}
function choose(i, scope) {
  const m = S.chat[i], p = S.projects.find((q) => q.id === m.pid);
  if (m.chosen !== undefined) return;
  m.chosen = scope;
  say('you', `${SCOPE[scope][0]}, please.`);
  planLines(makePlan(m.brief, p, scope), p, m.pid, 900, () => gather([]));
}
function addTask(p, title, kind, size = SIZE[kind]) {
  const n = Math.max(0, ...p.tasks.map((k) => +k.id.split('-')[1])) + 1;
  const k = { id: `${p.id}-${String(n).padStart(2, '0')}`, title, kind, size, status: 'todo' };
  p.tasks.push(k);
  return k;
}
function addPlan(i) {
  const m = S.chat[i], p = S.projects.find((q) => q.id === m.pid);
  let prev = null;
  m.plan.forEach((q) => { const k = addTask(p, q.title, q.kind, q.size); if (prev) k.after = prev; prev = k.id; });
  m.used = true; propose(4); render(); drawChat();
  news(`Your project manager added ${m.plan.length} task${m.plan.length > 1 ? 's' : ''} to ${p.name}.`);
}

/* ---------- agent card ---------- */
let picked = null;
const meters = (e) => (e.windows.length ? e.windows.map((w, i) => `<div class="w"><span>${w.name}</span><span class="bar"><i data-w="left:${e.id}:${i}"></i></span><b data-live="left:${e.id}:${i}"></b><span class="mute" data-live="reset:${e.id}:${i}"></span></div>`).join('') : `<p class="mute">${e.none}</p>`);
function drawCard() {
  const c = $('#card'); c.hidden = !picked;
  $$('#stage .tag').forEach((t) => t.classList.toggle('on', t.dataset.who === picked));
  if (!picked) return;
  if (SCREENS[picked]) {
    c.innerHTML = `<div class="row"><h2 class="grow" style="font-size:30px">${SCREENS[picked]}</h2><button class="btn quiet" data-do="close" style="padding:0 6px">Close</button></div>${shot(picked)}<p class="b" data-live="shows:${picked}"></p>`;
    live(); return;
  }
  const a = who[picked], sh = jobOf(picked), boss = who[a.boss];
  const crew = TEAM.filter((q) => q.boss === a.id && a.id !== 'you').map((q) => role(q.id));
  const bench = picked === 'you' || picked === 'bolt' ? S.projects.flatMap((p) => p.tasks.filter((k) => k.kind === 'hands' && ready(k)).map((k) => [k, p])) : [];
  c.innerHTML = `<div class="row" style="align-items:flex-start">${face(a.id)}<div class="grow"><h2 style="font-size:30px">${esc(a.job)}</h2>${boss ? `<p class="b">${esc(a.name)}</p><p class="mute">Reports to ${boss.id === 'you' ? 'you' : `the ${esc(role(boss.id))}`}</p>` : ''}</div><button class="btn quiet" data-do="close" style="padding:0 6px">Close</button></div>
    <p style="margin-top:10px">${esc(a.line)}${crew.length ? ` Leads the ${esc(andList(crew))}.` : ''}</p>
    ${onScreen(picked).work.type === 'off' ? '' : `${shot(picked)}${onScreen(picked).work.type === 'code' ? '' : `<p class="mute" data-live="shows:${picked}"></p>`}`}
    ${sh ? `<p style="margin-top:12px"><b class="b">${sh.task}</b> ${esc(taskOf(sh.task).title)}</p><div class="row" style="font-size:14px"><span class="bar"><i data-w="done:${sh.id}"></i></span><span data-live="go:${sh.id}"></span></div>
      <div class="row" style="margin:10px 0 2px">${face(sh.by, 1)}<span class="b">Running on ${esc(who[sh.by].name)}</span></div>${meters(who[sh.by])}` : ''}
    ${bench.length ? `<p class="b" style="margin-top:12px">On your bench</p>${bench.map(([k, p]) => `<p>${k.id} ${esc(k.title)}, ${esc(p.name)}</p>`).join('')}` : ''}
    <div class="row wrap" style="margin-top:12px">${picked === 'you' ? '<button class="btn" data-do="bench">See the project</button>' : `<button class="btn go" data-do="talk">Talk to the ${esc(role(a.id))}</button>`}${sh ? '<button class="btn" data-do="stop">Stop this shift</button>' : ''}</div>`;
  live();
}

/* ---------- AI usage: what is left on every tool ---------- */
const gauge = (e, w, i) => `<div class="gauge${low(e) && S.left[e.id][i].used >= 100 - S.reserve ? ' low' : ''}"><p>${{ '5 hours': '5-hour limit', Week: 'This week', Day: 'Today', Month: 'This month' }[w.name]}</p><p><b data-live="pct:${e.id}:${i}"></b> left</p><div class="fuel"><i data-w="left:${e.id}:${i}"></i><s></s></div><p class="mute" data-live="reset:${e.id}:${i}"></p></div>`;
function drawUsage() {
  if (Live.on) { Live.usage(); return; }
  const best = ENGINES.filter((e) => e.windows.length && !low(e)).map((e) => ({ e, r: ripest(e) })).sort((a, b) => b.r.v - a.r.v)[0];
  const soon = ENGINES.reduce((n, e) => n + e.windows.filter((w, i) => S.left[e.id][i].left < D).length, 0);
  const pending = (e) => S.asks.find((q) => (q.type === 'shift' && q.by === e.id) || (q.type === 'switch' && q.to === e.id));
  const card = (e) => {
    const r = ripest(e), run = S.shifts.filter((s) => s.by === e.id), a = pending(e), late = r && !low(e) && S.left[e.id][r.i].left < 12 * H && cap(e.id, r.i) >= 50;
    const users = run.map((s) => `<p class="row">${face(s.agent, 1)}<span>${esc(title(s.agent))}, <span data-live="eta:${s.id}"></span></span></p>`).join('');
    const wants = a ? `<p class="row">${face(a.agent, 1)}<span class="grow">${esc(title(a.agent))} wants to use it</span><button class="btn" data-ask="${a.id}">Review</button></p>` : '';
    return `<section class="win tool" data-tool="${e.id}"><div class="row">${face(e.id)}<div class="grow"><h3>${esc(e.name)}</h3><p class="mute">${esc(e.plan)}</p></div>${low(e) ? '<span class="chip low">At your reserve</span>' : late ? '<span class="chip part">Use it soon</span>' : ''}</div>
      <div class="gauges">${e.windows.length ? e.windows.map((w, i) => gauge(e, w, i)).join('') : `<p class="free">${e.none}</p>`}</div>
      <div class="users">${users + wants || '<p class="mute idle">Nobody is using it</p>'}</div></section>`;
  };
  const near = ENGINES.filter((e) => S.shifts.some((s) => s.by === e.id) || pending(e) || e.windows.some((w, i) => S.left[e.id][i].left < D));
  $('#v-usage').style.setProperty('--keep', `${S.reserve}%`);
  $('#v-usage').innerHTML = `<div class="top"><h2>${best ? `Use ${esc(best.e.name)} next: ${cap(best.e.id, best.r.i)}% left, resets in ${span(S.left[best.e.id][best.r.i].left)}` : 'Every AI tool is at your reserve'}</h2>
      <div class="nums"><div><b>${S.shifts.filter((s) => !s.held).length}</b>agents working</div><div><b>${S.asks.filter((a) => a.type === 'shift' || a.type === 'switch').length}</b>requests to approve</div><div><b>${soon}</b>resets in the next day</div></div></div>
    <div class="tools-left">${[...ENGINES].sort((a, b) => !a.windows.length - !b.windows.length).map(card).join('')}</div>
    <p class="key"><span><i style="background:var(--left)"></i>Left to use</span><span><i style="background:var(--lost)"></i>Down to your reserve</span><span><i style="background:var(--ink);width:4px"></i>The part you keep for yourself</span><span>Sample numbers. In your own copy you type them in, or your agents report them.</span></p>
    <h2 class="next">The next 24 hours</h2>
    <div class="win ahead"><div class="res axis"><span></span><div>${[0, 360, 720, 1080, 1440].map((m) => (m ? `<span data-live="at:${m}"></span>` : '<span>Now</span>')).join('')}</div></div>
    ${near.map((e) => {
    const run = S.shifts.filter((s) => s.by === e.id), a = pending(e);
    return `<div class="res"><div class="row">${face(e.id, 1)}<span class="b">${esc(e.name)}</span></div>
      <div class="day" role="img" aria-label="${esc(e.name)} over the next 24 hours">${run.map((s, i) => `<u data-w="run:${s.id}" style="top:${5 + i * 13}px" title="${esc(title(s.agent))}, ${s.task}"></u>`).join('')}${a ? `<u class="ask" style="left:0;top:${5 + run.length * 13}px;width:${Math.max(2, (taskOf(a.task).size / D) * 100)}%" title="${esc(title(a.agent))}, ${a.task}, waiting for you"></u>` : ''}${e.windows.map((w, i) => `<s data-x="x:${e.id}:${i}" title="${w.name} resets"></s>`).join('')}</div></div>`;
  }).join('')}</div>
    <p class="key"><span><i style="background:var(--used)"></i>Working</span><span><i style="border:2px dashed currentColor"></i>Waiting for your OK</span><span><i style="background:var(--lost);width:4px"></i>Allowance resets</span></p>
    <div class="two"><div class="win"><h3>Last week, ${esc(who[[...LAST_WEEK].sort((a, b) => a[1] - b[1])[0][0]].name)} let the most expire</h3>
      ${LAST_WEEK.map(([id, v]) => `<div class="wk"><span class="row b">${face(id, 1)}${esc(who[id].name)}</span><span class="split"><i style="width:${v}%;background:var(--used)"></i><i style="width:${100 - v}%;background:var(--lost)"></i></span><span class="mute">${v}% used, ${100 - v}% lost</span></div>`).join('')}
      <p class="key"><span><i style="background:var(--used)"></i>Put to work</span><span><i style="background:var(--lost)"></i>Expired unused</span></p></div>
    <div class="win"><h3>House rules</h3>
      <div class="rule"><label for="reserve">Always keep <output id="rv">${S.reserve}</output>% of every allowance for me</label><input type="range" id="reserve" min="0" max="60" step="5" value="${S.reserve}"></div>
      <div class="rule"><label class="check"><input type="checkbox" id="auto"${S.autoHome ? ' checked' : ''}><span>Let agents start on home machines without asking<span class="mute" style="display:block;font-weight:500">Tools with an allowance still ask you first.</span></span></label></div>
      <div class="rule"><p class="b">No models from China</p><p class="mute">None built on one either, such as Composer.</p></div>
      <div class="rule"><p class="b">Restricted projects stay on UF-hosted models</p><p class="mute">They are never offered to any other tool.</p></div></div></div>
    <h2 class="next">How your own copy works</h2>
    <ol class="flow">${[['Your tools', 'Tasks and code come in from Jira, GitHub, GitLab and more.'], ['Agents check in', 'Over MCP, or through this website in their own browser.'], ['You approve', 'On your phone or in the office. Nothing starts before that.'], ['They work', 'In their own app, and show it on their monitor here.'], ['You check', 'Accept it or send it back. You merge it yourself.']].map(([a, b]) => `<li class="win"><b>${a}</b>${b}</li>`).join('')}</ol>
    <h2 class="next">What each AI tool can do without you</h2>
    <div class="win tools"><table class="stack"><thead><tr><th>AI tool</th><th>Without you?</th><th>How to start it from a script</th><th>Where to see what’s left</th></tr></thead><tbody>
    ${TOOLS.map(([id, y, a, b]) => `<tr><td><span class="row">${face(id)}<span class="b">${esc(who[id].name)}</span></span></td><td data-l="Without you?"><span class="chip ${y}">${{ yes: 'On its own', part: 'Through a relay', no: 'You paste it' }[y]}</span></td><td data-l="How to start it from a script">${a}</td><td data-l="Where to see what’s left">${b}</td></tr>`).join('')}</tbody></table></div>
    <p class="key">Checked December 23, 2026. These tools change their limits often, so confirm before you build.</p>`;
  live();
}

/* ---------- team ---------- */
function drawTeam() {
  const row = (a) => {
    const s = jobOf(a.id), wait = S.asks.find((q) => q.agent === a.id && q.type !== 'switch');
    const doing = s ? `${s.task} on ${who[s.by].name}${s.held ? ', stopped' : ''}` : wait ? { shift: `Ready for ${wait.task}`, paste: 'Waiting for you to paste', check: 'Waiting for your check', request: `Wants ${wait.task}`, question: 'Has a question' }[wait.type] : Live.free(a.id);
    return `<button class="mate" data-who="${a.id}">${face(a.id)}<span><span class="b">${esc(a.job)}</span> ${esc(a.name)}<small>${esc(doing)}</small></span>${s ? face(s.by, 1) : ''}</button>`;
  };
  const column = (d) => {
    const leads = TEAM.filter((a) => a.boss === d.id);
    return `<section class="win"><div class="boss">${face(d.id)}<div><h3>${esc(d.job)}</h3><p class="b">${esc(d.name)}</p></div></div><p>${esc(d.line)}</p>
      ${leads.map((l) => `<div class="dept"><h4>${l.dept}</h4>${row(l)}${TEAM.filter((a) => a.boss === l.id).map((a) => `<div class="under">${row(a)}</div>`).join('')}</div>`).join('')}</section>`;
  };
  const notes = Live.on ? '' : `<div class="win side"><h3>One agent, any AI tool</h3><p>Agents have a job, not a brand. In your own copy you choose the job when you connect an app, so your lead programmer can move from Claude to Codex and keep the same desk.</p></div>
    <div class="win side"><h3>Rosters to start from</h3>${ROSTERS.map(([n, u, d]) => `<div class="rule"><a class="b" href="${u}">${n}</a><p class="mute">${d}</p></div>`).join('')}</div>`;
  $('#v-team').innerHTML = `<div class="top"><h2>${Live.on ? 'Who does what' : `${TEAM.length - 1} agents, and you’re the boss`}</h2></div>
    <div class="org">${TEAM.filter((a) => a.tier === 1).map((d) => (d.id === 'slate' ? `<div>${column(d)}${notes}</div>` : column(d))).join('')}</div>
    <h2 class="next">How a decision gets made</h2>
    <ol class="flow">${[['They ask', 'A director checks what you want before anyone starts.'], ['They offer options', 'You get a few choices, not a wall of text.'], ['You choose', 'Leads hand the work to their specialists.'], ['The lead checks', 'Nobody signs off their own work.'], ['You approve', 'You merge it, and give the go or no-go at each stage.']].map(([a, b]) => `<li class="win"><b>${a}</b>${b}</li>`).join('')}</ol>`;
}

/* ---------- projects ---------- */
const STATUS = { todo: 'Up next', running: 'In progress', review: 'Ready to check', done: 'Done' };
let gone = null;
function ideaBox() {
  const list = Ideas.list(), day = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<section class="win ideas"><div class="row"><h3 class="grow">Idea box</h3>${gone ? '<button class="btn quiet" data-do="undo">Undo remove</button>' : ''}</div>${list.length ? list.map((i) => `<div class="idea"><div><p>${esc(i.text)}</p><p class="mute">${day(i.made)}${Ideas.synced(i.id) ? '' : ', on this device only for now'}</p></div><div class="row wrap"><button class="btn" data-team="${i.id}">Ask the team</button><button class="btn quiet" data-bin="${i.id}">Remove</button></div></div>`).join('') : '<p>Nothing here yet. Tap New idea whenever one hits you, and it will be waiting here.</p>'}</section>`;
}
function drawProjects() {
  if (Live.on) { Live.projects(); return; }
  const p = S.projects.find((q) => q.id === S.open), stageNow = Math.min(4, Math.floor(p.pct / 20));
  const order = ['review', 'running', 'todo', 'done'];
  const act = (k) => {
    const sh = S.shifts.find((s) => s.task === k.id), a = S.asks.find((q) => q.task === k.id);
    if (a) return [a.type === 'switch' ? 'Out of room' : a.type === 'paste' ? 'Needs pasting' : STATUS[k.status], `<button class="btn go" data-ask="${a.id}">${{ shift: 'Approve shift', switch: 'Switch tool', paste: 'Get prompt', check: 'Check it' }[a.type]}</button>`];
    if (sh) return [`<span class="row" style="font-size:14px"><span class="bar"><i data-w="done:${sh.id}"></i></span></span>`, `<span class="mute" data-live="go:${sh.id}"></span>`];
    if (k.status === 'done') return [k.pr ? `Merged #${k.pr}` : 'Finished', ''];
    if (k.after && !ready(k)) return [`Waits for ${k.after}`, ''];
    if (k.kind === 'hands') return ['On your bench', `<button class="btn" data-made="${k.id}">Mark done</button>`];
    return [STATUS[k.status], `<button class="btn" data-find="${k.id}">Find someone</button>`];
  };
  $('#v-projects').innerHTML = `<div class="top"><h2>Projects</h2><button class="btn" data-do="new">New project</button></div>
    ${ideaBox()}
    <div class="desk"><div class="plist">${S.projects.map((q) => `<button class="win" data-open="${q.id}" aria-pressed="${q === p}"><span class="px">${esc(q.name)}</span><span class="row"><span class="bar"><i style="width:${q.pct}%"></i></span><span class="b" style="font-size:14px">${q.pct}%</span></span><span class="row"><span class="mute grow">${q.type}${q.level === 'uf' ? ', restricted' : ''}</span>${q.tasks.filter((k) => k.status === 'running').map((k) => face(k.agent, 1)).join('')}</span></button>`).join('')}</div>
    <div class="win detail"><div class="row wrap"><h3 class="grow">${esc(p.name)}</h3><span class="chip${p.level === 'uf' ? ' part' : ''}">${p.level === 'uf' ? 'Restricted data' : 'Open data'}</span></div>
      <p style="margin-top:4px">${esc(p.line)}</p><p class="mute">Jira ${p.id} and GitHub ${esc(p.repo)}</p>
      <div class="stages">${STAGES.map((n, i) => `<span><i><u style="width:${Math.max(0, Math.min(100, (p.pct - i * 20) * 5))}%"></u></i>${i === stageNow ? `<span class="b">${n}</span>` : n}</span>`).join('')}</div>
      <div class="stats">${p.stats.map(([n], i) => `<div><b data-live="stat:${p.id}:${i}"></b>${esc(n)}</div>`).join('')}<div><b>${p.bugs}</b>Open bugs</div></div>
      ${[...p.tasks].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((k) => { const [st, bt] = act(k); return `<div class="task"><span class="k">${k.id}</span><span>${esc(k.title)}<span class="mute" style="display:block">${KINDS[k.kind]}${k.agent && k.status !== 'todo' ? `, ${esc(role(k.agent))}${k.by ? ` on ${face(k.by, 1)}${esc(who[k.by].name)}` : ''}` : ''}</span></span><span>${st}</span><span>${bt}</span></div>`; }).join('')}
      <form class="add" id="addform"><input type="text" id="nt" aria-label="New task" placeholder="Add a task" autocomplete="off" maxlength="80"><select id="nk" aria-label="Kind of work">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="btn">Add</button></form></div></div>`;
  live();
}

/* ---------- what is on every screen ---------- */
const SCREENS = { build: 'Build so far', plan: 'How it fits together', board: 'Task board', artA: 'Artboard', artB: 'Artboard', easel: 'On the easel', sheet: 'Workshop drawing', arcade: 'Arcade cabinet' };
const HUE = { TRL: '#c9f0d3', MOS: '#ffe58a', PLT: '#bfe3ff', ARC: '#dccbff', KSK: '#ffd0de' };
const pieceOf = (k, p) => Work.tasks[k.id] ?? { type: 'text', name: 'The brief', text: `# ${k.title}\n${p.name}: ${p.line}\n# The brief\n${promptFor(k, p)}` };
const layers = (p) => 1 + Math.floor((p.pct / 100) * 5) + S.shifts.filter((s) => projOf(s.task) === p).reduce((n, s) => n + Math.floor((s.done / s.size) * 2), 0);
const lookOf = (p) => (Work.looks[p.id] ? { type: 'draw', name: `${p.name}, build so far`, steps: Work.looks[p.id].slice(0, layers(p)) } : { type: 'text', name: p.name, text: `# ${p.name}\n${p.line}\n${p.tasks.map((k) => `- [${k.status === 'done' ? 'x' : ' '}] ${k.title}`).join('\n')}` });
const planOf = (p) => (Work.plans[p.id] ? { type: 'diagram', name: `${p.name}, how it fits together`, text: Work.plans[p.id] } : { type: 'text', name: p.name, text: `# ${p.name}\nNo diagram yet. Ask your technical director to draw one.` });
// Returns the work to show and how much of it exists so far, from 0 to 1.
function onScreen(id) {
  if (Live.on) return Live.screen(id);
  const turn = Math.floor(performance.now() / 14000), at = (n) => { const l = S.projects.filter((p) => p !== now); return l[(turn + n) % l.length] ?? now; };
  const running = [...new Set(S.shifts.map((s) => projOf(s.task)))], now = running.length ? running[turn % running.length] : S.projects.find((p) => p.id === S.open);
  const whole = (work) => ({ work, p: 1 });
  if (id === 'build' || id === 'vista') return whole(lookOf(now));
  if (id === 'artA') return whole(lookOf(at(1)));
  if (id === 'artB') return whole(lookOf(at(3)));
  if (id === 'arcade') return whole(Work.looks.ARC && { type: 'draw', name: 'Tabletop Arcade, playing itself', steps: Work.looks.ARC });
  if (id === 'sheet') return onScreen('bolt');
  if (id === 'board' || id === 'gantt') {
    const col = (name, ...status) => ({ name, cards: S.projects.flatMap((p) => p.tasks.filter((k) => status.includes(k.status)).map((k) => ({ label: k.id, color: HUE[p.id] ?? '#e8e3ff' }))) });
    return whole({ type: 'board', name: 'Every task, by where it stands', columns: [col('Next', 'todo'), col('Doing', 'running'), col('Check', 'review'), col('Done', 'done')] });
  }
  if (id === 'slate') return whole({ type: 'bars', name: 'What is left on each AI tool', rows: ENGINES.filter((e) => e.windows.length).map((e) => { const i = ripest(e).i; return { label: e.name, value: cap(e.id, i), low: low(e) }; }) });
  if (id === 'you') return whole({ type: 'text', name: 'Waiting for you', text: `# ${S.asks.length} waiting for you\n${S.asks.map((a) => `- ${a.task ? taskOf(a.task).title : 'Go or no-go'}`).join('\n')}` });
  const drawn = id === 'plan' || id === 'easel' ? S.shifts.find((s) => taskOf(s.task).kind === { plan: 'arch', easel: 'ui' }[id]) : jobOf(id);
  const task = drawn?.task ?? S.asks.find((q) => q.agent === id && ['check', 'paste'].includes(q.type))?.task;
  if (task) return { work: pieceOf(taskOf(task), projOf(task)), p: drawn ? Math.max(0.04, drawn.done / drawn.size) : 1 };
  if (id === 'plan' || id === 'root') return whole(planOf(now));
  if (id === 'easel') { const k = S.projects.flatMap((p) => p.tasks).find((q) => q.kind === 'ui' && ['review', 'done'].includes(q.status)); return whole(k ? pieceOf(k, projOf(k.id)) : lookOf(at(2))); }
  return whole({ type: 'off' });
}
const shot = (id) => `<button class="shot" data-big="${id}" aria-label="Enlarge this screen"><canvas data-screen="${id}"></canvas></button>`;
function paintShots(now) {
  $$('canvas[data-screen]').forEach((q) => {
    if (!q.offsetParent) return;
    const r = Math.max(2, devicePixelRatio || 1), w = Math.round(q.clientWidth * r), h = Math.round(q.clientHeight * r), { work, p } = onScreen(q.dataset.screen);
    if (q.width !== w || q.height !== h) { q.width = w; q.height = h; }
    Screens.paint(q.getContext('2d'), w, h, work, { p, t: still ? 0 : now / 1000, cols: Math.min(64, Math.round(q.clientWidth / 8)) });
  });
  const pre = $('#bigbody pre');
  if (pre) { const { work, p } = onScreen(pre.dataset.of), v = (work.text ?? '').slice(0, Math.ceil((work.text ?? '').length * p)); if (pre.textContent !== v) pre.textContent = v; }
}
// The full-size view: code and text you can select, or the picture as large as it fits.
function enlarge(id) {
  const { work } = onScreen(id), k = taskOf(jobOf(id)?.task ?? S.asks.find((a) => a.agent === id && a.type === 'check')?.task);
  $('#bigtitle').textContent = SCREENS[id] ?? k?.title ?? (who[id] ? title(id) : work.name);
  $('#bignote').textContent = [work.name, k && !SCREENS[id] ? `${title(id)}, ${k.id}` : ''].filter(Boolean).join('. ');
  $('#bigbody').innerHTML = ['code', 'text'].includes(work.type) ? `<pre data-of="${id}" class="${work.type}" tabindex="0"></pre>` : `<canvas data-screen="${id}" role="img" aria-label="${esc(work.name ?? '')}"></canvas>`;
  $('#big').showModal(); paintShots(performance.now());
  if (onScreen(id).p < 1) $('#bigbody').firstElementChild.scrollTop = 1e6; // work in progress opens at the newest line
}

/* ---------- the pixel office ---------- */
let tick = 0;
function Scene(root, R, people, things, opt) {
  const world = $('.world', root), floor = $('.floor', root), cv = $('canvas', root), tagBox = $('.tags', root), sayBox = $('.says', root);
  const g = cv.getContext('2d'), buf = document.createElement('canvas'), b = buf.getContext('2d'), room = Art.room(R);
  let k = 2, cx = 0, cy = 0, dpr = 2, plaza = null, plazaKey = '';
  const seat = (s) => s.seat || [s.desk[0] + 1, s.desk[1] - 0.5];
  const actors = people.map((s) => ({ s, x: seat(s)[0], y: seat(s)[1], path: [], home: true, flip: false, back: false }));
  const actor = (id) => actors.find((a) => a.s.id === id);
  const bits = [], says = {};
  const screens = [...opt.walls, ...things.map((o) => o.screen).filter(Boolean)], sheets = new Map(), cuts = [...things].sort((p, q) => p.z - q.z);
  tagBox.innerHTML = [...opt.walls, ...things.map((o) => o.screen).filter((q) => q && SCREENS[q.id])].map((q) => `<button class="glass" data-show="${q.id}" aria-label="${SCREENS[q.id]}"></button>`).join('') + actors.map(({ s }) => `<button class="tag${s.tier === 1 || s.tier === 0 ? ' top' : ''}" data-who="${s.id}" aria-label="${esc(title(s.id))}"></button>`).join('');
  const tags = Object.fromEntries($$('.tag', root).map((t) => [t.dataset.who, t]));

  function size() {
    const r = floor.getBoundingClientRect();
    if (!r.width) return;
    const first = !cv.dataset.ready; cv.dataset.ready = 1;
    if (first) { world.scrollLeft = (r.width - world.clientWidth) / 2; world.scrollTop = (r.height - world.clientHeight) * 0.3; }
    dpr = Math.min(Math.max(2, devicePixelRatio || 1), Math.sqrt(8e6 / (r.width * r.height)));
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    k = Math.max(1, Math.floor(Math.min(cv.width / ((R.w + R.d) * 16 + 10), cv.height / ((R.w + R.d) * 8 + 84)) * 4) / 4);
    buf.width = Math.ceil(cv.width / k); buf.height = Math.ceil(cv.height / k);
    cx = Math.round(buf.width / 2 - (R.w - R.d) * 8); cy = Math.round(buf.height / 2 - ((R.w + R.d) * 8 - 52) / 2 + 4);
    g.imageSmoothingEnabled = false; plazaKey = ''; sheets.clear();
    $$('.glass', root).forEach((e) => {
      const at = Art.corners(screens.find((q) => q.id === e.dataset.show)).map(([a, c]) => [((a + cx) * k) / dpr, ((c + cy) * k) / dpr]), xs = at.map((q) => q[0]), ys = at.map((q) => q[1]);
      Object.assign(e.style, { left: `${Math.min(...xs)}px`, top: `${Math.min(...ys)}px`, width: `${Math.max(...xs) - Math.min(...xs)}px`, height: `${Math.max(...ys) - Math.min(...ys)}px`, clipPath: `polygon(${at.map(([x, y]) => `${x - Math.min(...xs)}px ${y - Math.min(...ys)}px`).join()})` });
    });
  }
  const toCss = (x, y, z = 0) => { const [a, c] = Art.iso(x, y, z); return [((a + cx) * k) / dpr, ((c + cy) * k) / dpr]; };
  const nearest = (e) => {
    const r = floor.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const n = actors.flatMap((a) => [toCss(a.x, a.y, 12), ...(a.s.desk ? [toCss(a.s.desk[0] + 0.34, a.s.desk[1] + 0.33, 25)] : [])].map(([x, y]) => ({ id: a.s.id, d: Math.hypot(x - mx, y - my) }))).sort((p, q) => p.d - q.d)[0];
    return n.d < 34 ? n.id : null;
  };
  // Tapping a person picks them, even where labels are small or hidden.
  floor.addEventListener('click', (e) => { if (!e.target.closest('.tag,.glass')) opt.pick(nearest(e)); });
  tagBox.addEventListener('click', (e) => { const t = e.target.closest('.tag,.glass'); if (t) opt.pick(t.dataset.who ?? t.dataset.show); });
  // Drag to look around when zoomed in. Touch screens already scroll.
  world.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    const from = [e.clientX + world.scrollLeft, e.clientY + world.scrollTop], move = (q) => { world.scrollLeft = from[0] - q.clientX; world.scrollTop = from[1] - q.clientY; };
    addEventListener('pointermove', move); addEventListener('pointerup', () => removeEventListener('pointermove', move), { once: true });
  });
  // Lay a sharp picture onto its panel: columns follow the wall or desk edge, rows stay upright.
  function paintScreen(s, i, now) {
    const w = Math.max(8, Math.round(s.w * 16 * k)), h = Math.max(8, Math.round(s.h * k)), old = sheets.get(s), at = Art.corners(s).map(([a, c]) => [(a + cx) * k, (c + cy) * k]);
    const sheet = old ?? Object.assign(document.createElement('canvas'), { width: w, height: h });
    if (!old || (tick + i * 5) % (SCREENS[s.id] ? 3 : 20) === 0) { const { work, p } = opt.show(s.id); Screens.paint(sheet.getContext('2d'), w, h, work, { p, t: still ? 0 : now / 1000, cols: Math.max(18, Math.min(46, Math.round(w / 5))) }); sheets.set(s, sheet); }
    g.beginPath(); at.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = g.strokeStyle = '#1e1a33'; g.lineWidth = k * 2; g.fill(); g.stroke();
    const [[x0, y0], [x1, y1], , [, y3]] = at;
    g.setTransform((x1 - x0) / w, (y1 - y0) / w, 0, (y3 - y0) / h, x0, y0); g.imageSmoothingEnabled = true; g.drawImage(sheet, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
  }

  function walk(dt) {
    actors.forEach((a) => {
      if (!a.path.length) return;
      const [tx, ty] = a.path[0], dx = tx - a.x, dy = ty - a.y, n = Math.hypot(dx, dy), v = 4.6 * dt;
      if (n <= v) { [a.x, a.y] = a.path.shift(); return; }
      a.x += (dx / n) * v; a.y += (dy / n) * v;
      if (Math.abs(dx) > Math.abs(dy)) { a.flip = dx > 0; a.back = dx < 0; } else { a.flip = dy < 0; a.back = dy < 0; }
    });
  }
  function drawTags() {
    actors.forEach(({ s }) => { const html = opt.tag(s); if (tags[s.id].dataset.h !== html) { tags[s.id].dataset.h = html; tags[s.id].innerHTML = html; } });
    $$('[data-w]', tagBox).forEach((e) => { e.style.width = `${measure(e.dataset.w)}%`; });
  }
  function frame(now, dt) {
    walk(dt);
    const hour = (S.t % D) / 60, dim = hour < 6 || hour >= 20 ? 0.5 : hour >= 17 || hour < 8 ? 0.22 : 0, key = `${buf.width}x${buf.height}:${dim}`;
    if (key !== plazaKey) { plaza = Art.plaza(R, buf.width, buf.height, cx, cy, dim); plazaKey = key; }
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.drawImage(plaza, 0, 0);
    b.translate(cx, cy);
    b.drawImage(room.cv, -room.ox, -room.oy);
    Art.sky(R, b, hour, tick);
    opt.walls.forEach((s) => Art.hole(b, s));
    [...things, ...actors.map((a) => ({ a, z: a.x + a.y + 0.05 }))].sort((p, q) => p.z - q.z).forEach((o) => {
      if (o.img) { const [x, y] = Art.iso(o.x, o.y); b.drawImage(o.img, Math.round(x) - 60, Math.round(y) - 62); if (o.screen) Art.hole(b, o.screen); return; }
      const { a } = o, moving = a.path.length > 0, sit = a.home && !moving && !a.s.seat, away = !a.home && a.y > 10;
      const [x, y] = Art.iso(a.x, a.y);
      const img = Art.sprite(a.s.id, sit ? 'sit' : moving ? ['a', 'stand', 'b', 'stand'][(tick >> 2) % 4] : 'stand', moving ? a.back : away);
      const px = Math.round(x) - 8, py = Math.round(y) - (sit ? 22 : 20) + (opt.busy(a.s.id) && sit && !still ? (tick + a.s.id.length * 3 >> 3) % 2 : 0);
      if (!sit) { b.fillStyle = 'rgba(43,31,74,.28)'; b.fillRect(px + 3, Math.round(y) - 1, 10, 3); }
      if (moving ? a.flip : !a.home && (a.y > 10 || a.x < 9)) { b.save(); b.translate(px + 16, py); b.scale(-1, 1); b.drawImage(img, 0, 0); b.restore(); } else b.drawImage(img, px, py);
    });
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i]; p.life -= dt * 0.7; p.z += dt * 26;
      if (p.life <= 0) { bits.splice(i, 1); continue; }
      const [x, y] = Art.iso(p.x, p.y, p.z), q = Math.round(x + p.dx), w = Math.round(y);
      b.fillStyle = Art.INK; b.fillRect(q - 3, w - 2, 7, 5); b.fillRect(q - 2, w - 3, 5, 7); b.fillStyle = p.col; b.fillRect(q - 2, w - 2, 5, 5); b.fillStyle = '#fff'; b.fillRect(q - 1, w - 1, 2, 1);
    }
    [...opt.walls, ...cuts.map((o) => o.screen).filter(Boolean)].forEach((s, i) => paintScreen(s, i, now));
    g.drawImage(buf, 0, 0, buf.width * k, buf.height * k);
    // At their desk the job title is a name plate on the front edge. Away from it, it floats over their head.
    actors.forEach((a) => { const plate = a.home && !a.path.length && a.s.desk, [x, y] = plate ? toCss(a.s.desk[0] + 1, a.s.desk[1] + 1, 8) : toCss(a.x, a.y, 24), t = tags[a.s.id].style; tags[a.s.id].classList.toggle('plate', !!plate); t.left = `${x}px`; t.top = `${y}px`; t.zIndex = Math.round(a.x + a.y); tags[a.s.id].classList.toggle('away', !a.home); });
    if (tick % 6 === 1) drawTags();
    const lo = world.scrollLeft, hi = lo + world.clientWidth;
    Object.entries(says).forEach(([id, m]) => {
      if (now > m.until) { m.el?.remove(); delete says[id]; return; }
      if (!m.el) { m.el = document.createElement('div'); m.el.className = 'say'; m.el.textContent = m.text; sayBox.append(m.el); }
      const a = actor(id), [x, y] = toCss(a.x, a.y, 24), half = m.el.offsetWidth / 2 + 6;
      m.el.style.left = `${Math.max(lo + half, Math.min(hi - half, x))}px`; m.el.style.top = `${Math.max(world.scrollTop + m.el.offsetHeight + 6, y - (tags[id].classList.contains('plate') ? 0 : tags[id].offsetHeight - 4))}px`;
    });
  }
  const resize = new ResizeObserver(size); resize.observe(floor);
  return {
    root, actors, size, frame, drawTags,
    pop(id, col) { if (still || !root.offsetParent) return; const a = actor(id); bits.push({ x: a.x, y: a.y, z: 26, col, life: 1, dx: Math.random() * 10 - 5 }); },
    // One voice at a time, so bubbles never cover each other.
    speak(id, text) { Object.keys(says).forEach((q) => { says[q].el?.remove(); delete says[q]; }); says[id] = { text, until: performance.now() + 4200 }; },
  };
}
const put = (list) => (kind, x, y, w, d, o) => list.push({ img: Art.furniture(kind, o), x, y, z: x + y + (w + d) / 2 });
const CHAIR = { Programming: ['#8fb4ff', '#5d86dc', '#4568b4'], Art: ['#ffb0cf', '#ee7fab', '#c95c88'], Design: ['#8fe0b2', '#4db583', '#358a62'], Quality: ['#ff9d8c', '#e8604c', '#b8433a'], Audio: ['#cdb5ff', '#9b74ee', '#7a54cc'], Writing: ['#ffe07a', '#e6b52f', '#b88a1a'], Production: ['#b2bbe3', '#7f8bc4', '#626da6'], Direction: ['#6d6796', '#4a4470', '#352f56'] };
const desks = (list, people, hue) => people.forEach((s) => { if (!s.desk) return; const add = put(list); add('desk', s.desk[0], s.desk[1], 2, 1); list.at(-1).screen = { id: s.id, face: 'x', x: s.desk[0] + 0.34, y: s.desk[1] - 0.35, z: 17.5, w: 1.36, h: 16 }; add('chair', s.desk[0] + 0.5, s.desk[1] - 1.05, 0.6, 0.4, { key: hue(s), c: CHAIR[hue(s)] }); });

/* the studio */
const inOffice = [];
desks(inOffice, TEAM, (s) => s.dept);
{
  const add = put(inOffice);
  add('table', 9.4, 8.4, 3, 1.5); add('printer', 13.8, 12, 2.6, 1.1); add('easel', 14.7, 0.9, 1.7, 0.3); inOffice.at(-1).screen = { id: 'easel', face: 'y', x: 14.78, y: 1.12, z: 11, w: 1.54, h: 20 }; add('drawing', 12.85, 11.2, 0.1, 1.8); inOffice.at(-1).screen = { id: 'sheet', face: 'x', x: 12.97, y: 11.28, z: 10, w: 1.64, h: 20 }; add('speaker', 14.3, 5.3, 0.6, 0.6);
  add('arcade', 15.9, 4.6, 0.9, 0.9); inOffice.at(-1).screen = { id: 'arcade', face: 'y', x: 16.02, y: 5.5, z: 18, w: 0.66, h: 11 }; add('shelf', 15.9, 3.2, 0.9, 0.9); add('sofa', 15.7, 6.4, 1.1, 2.4); add('coffee', 15.2, 9.6, 1.6, 0.8);
  add('plant', 0.05, 3.3, 1, 1); add('plant', 0.05, 13, 1, 1, { big: 1, key: 'b' }); add('plant', 11.6, 12.8, 1, 1); add('plant', 6.6, 9.3, 1, 1); add('plant', 0.05, 7, 1, 1);
}
const WALLS = [
  { id: 'board', face: 'x', x: 0, y: 10.4, z: 23, w: 3.1, h: 25 }, { id: 'build', face: 'x', x: 0, y: 4.5, z: 19, w: 5.2, h: 32 }, { id: 'plan', face: 'y', x: 3.7, y: 0, z: 20, w: 4.7, h: 31 },
  { id: 'artA', face: 'y', x: 12.1, y: 0, z: 22, w: 2, h: 28 }, { id: 'artB', face: 'y', x: 14.6, y: 0, z: 22, w: 2, h: 28 },
];
const pickAgent = (id) => { picked = id === picked ? null : id; drawCard(); };
const office = Scene($('#stage'), Art.STUDIO, TEAM, inOffice, {
  pick: pickAgent, walls: WALLS, show: onScreen, busy: (id) => jobOf(id) && !jobOf(id).held,
  tag(s) {
    const sh = jobOf(s.id), a = S.asks.find((q) => q.agent === s.id && q.type !== 'shift');
    const top = a ? { paste: 'Paste me', check: 'Check this', switch: 'Out of room' }[a.type] : '';
    return `${top ? `<span class="late">${top}</span>` : ''}<span class="nm"><em>${esc(title(s.id))}</em><em>${esc(s.short ?? title(s.id))}</em></span>${sh ? `<span class="p">${face(sh.by, 1)}<b><i data-w="done:${sh.id}"></i></b></span>` : ''}`;
  },
});
// Everyone called walks to the table; everyone else goes home.
const SEATS = [[9.7, 7.85], [10.9, 7.8], [12.1, 7.85], [8.8, 9.1], [13.1, 9.1], [10.2, 10.6], [11.6, 10.6]], HALL = 7.1, SIDE = 13.3;
function gather(ids) {
  const come = [...new Set(ids.length ? [ids[0], 'you', ...ids] : [])].slice(0, SEATS.length);
  office.actors.forEach((a) => {
    const i = come.indexOf(a.s.id), h = a.s.seat || [a.s.desk[0] + 1, a.s.desk[1] - 0.5], out = [[a.s.gap, h[1]], [a.s.gap, HALL]];
    if (i >= 0) {
      const t = SEATS[i];
      if (a.home) { a.path = [...out, ...(t[1] > 10 ? [[SIDE, HALL], [SIDE, t[1]]] : [[t[0], HALL]]), t]; a.home = false; }
    } else if (!a.home) { a.path = [...(a.y > 10 ? [[SIDE, a.y], [SIDE, HALL]] : [[a.x, HALL]]), ...out.reverse(), h]; a.home = true; }
    if (still && a.path.length) { [a.x, a.y] = a.path.pop(); a.path = []; }
  });
}

// Zoom keeps the middle of the view in the middle.
const ZOOMS = [1, 1.6, 2.4];
let zoomed = 0;
function zoom(by) {
  const w = $('.world'), f = $('.floor'), x = (w.scrollLeft + w.clientWidth / 2) / f.offsetWidth, y = (w.scrollTop + w.clientHeight / 2) / f.offsetHeight;
  zoomed = Math.max(0, Math.min(ZOOMS.length - 1, zoomed + by));
  $('#stage').style.setProperty('--z', ZOOMS[zoomed]);
  w.scrollLeft = x * f.offsetWidth - w.clientWidth / 2; w.scrollTop = y * f.offsetHeight - w.clientHeight / 2;
  $$('[data-zoom]').forEach((q) => { q.disabled = zoomed === (+q.dataset.zoom > 0 ? ZOOMS.length - 1 : 0); });
}

let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (now - last < (still ? 500 : 40)) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; tick += 1;
  if (office.root.offsetParent) office.frame(now, dt);
  if (tick % 10 === 3) paintShots(now);
}

/* ---------- views and events ---------- */
const VIEWS = ['office', 'projects', 'team', 'usage', 'setup'];
function render() {
  if (view === 'office') { drawInbox(); office.drawTags(); drawCard(); }
  if (view === 'usage') drawUsage();
  if (view === 'team') drawTeam();
  if (view === 'setup') Live.settings();
  if (view === 'projects') { const v = $('#nt')?.value, had = document.activeElement?.id === 'nt'; drawProjects(); if (v) $('#nt').value = v; if (had) $('#nt').focus(); }
  live();
}
function route() {
  const h = location.hash.slice(1);
  view = VIEWS.includes(h) ? h : h === 'idea' ? 'projects' : 'office';
  VIEWS.forEach((v) => { $(`#v-${v}`).hidden = v !== view; });
  $$('header a').forEach((a) => (a.hash === `#${view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  render();
  if (view === 'office') drawChat();
  if (h === 'idea') DO.idea();
}
const go = (v) => { if (location.hash !== `#${v}`) location.hash = v; route(); };
const setSpeed = (n) => { S.speed = n; $$('[data-speed]').forEach((q) => { q.setAttribute('aria-pressed', +q.dataset.speed === n); q.toggleAttribute('data-next', +q.dataset.speed === { 1: 10, 10: 0, 0: 1 }[n]); }); };
const tab = (n) => { $('#side').dataset.tab = n; $$('.seg button').forEach((q) => q.setAttribute('aria-pressed', q.dataset.tab === n)); if (n === 'chat') drawChat(); };
function fillSelects() {
  const keep = $('#about').value;
  $('#to').innerHTML = `<option value="all">Everyone</option>${TEAM.filter((a) => a.id !== 'you').map((a) => `<option value="${a.id}">${esc(a.job)}</option>`).join('')}`;
  $('#about').innerHTML = S.projects.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  if (keep) $('#about').value = keep;
}
function newProject(name, phys, level, line) {
  const base = `${name.replace(/[^a-z]/gi, '').toUpperCase()}XXX`.slice(0, 3); let id = base, n = 2;
  while (S.projects.some((p) => p.id === id)) id = base.slice(0, 2) + n++;
  S.projects.push({ id, name, type: phys ? 'Physical' : 'Software', level, line, repo: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), pct: 0, handStat: phys ? 2 : 1, stats: (phys ? ['Firmware', 'Body', 'Build', 'Docs'] : ['Code', 'Look', 'Sound', 'Docs']).map((s) => [s, 0]), bugs: 0, tasks: [] });
  return id;
}
// An idea becomes a sample project, and the team meets about it.
function toTeam(text) {
  if (Live.on) { Live.toTeam(text); return; }
  const name = text.split(/[\s,.!?:;]+/).filter((w) => w && !/^(a|an|the|i|want|to|make|build|create|my|some)$/i.test(w)).slice(0, 3).join(' ').slice(0, 28) || 'New idea';
  S.open = newProject(name[0].toUpperCase() + name.slice(1), /\bprint|solder|wood|shelf|sensor|arduino|esp32|robot|cabinet|\b3d|wire|enclosure/i.test(text), 'open', text.length > 90 ? `${text.slice(0, 88).trim()}…` : text);
  fillSelects(); $('#to').value = 'all'; $('#about').value = S.open;
  tab('chat'); go('office'); talk(text, 'all', S.open);
}
const ASKS = [['What should run tonight?', 'slate', 'TRL'], ['Get the app ready for a beta release', 'all', 'TRL'], ['Write a jingle and print the marquee', 'all', 'ARC']];
$('#asks').innerHTML = ASKS.map(([t], i) => `<button type="button" data-say="${i}">${t}</button>`).join('');
const gain = (p, n) => {
  const next = Math.min(100, p.pct + n), edge = (Math.floor(p.pct / 20) + 1) * 20;
  if (next >= edge && edge < 100) { p.pct = edge - 1; if (!S.asks.some((a) => a.proj === p.id)) { ask({ type: 'gate', proj: p.id }); post('vista', `${p.name} looks ready for the next stage. I need a go or no-go from you.`); } } else p.pct = next;
};

const DO = {
  next() { at = (at + 1) % S.asks.length; drawInbox(); return 'keep'; },
  approve(a) { drop(a.id); start(a.task, a.agent, a.by); },
  later(a) { S.snooze[a.task] = S.t + 60; drop(a.id); news(`Your producer will ask about ${a.task} again in an hour.`); },
  skip(a) { S.snooze[a.task] = 1e12; drop(a.id); news(`${a.task} skipped. You can still assign it from Projects.`); },
  switch(a) {
    const sh = S.shifts.find((q) => q.id === a.shift), from = who[sh.by].name;
    Object.assign(sh, { by: a.to, held: false }); taskOf(a.task).by = a.to; drop(a.id);
    news(`Your ${role(a.agent)} moved from ${from} to ${who[a.to].name} and picked up where they left off.`); office.speak(a.agent, `Back at it, on ${who[a.to].name}.`);
  },
  wait(a) { drop(a.id); news(`Your ${role(a.agent)} will carry on when ${who[a.by].name} resets.`); },
  async copy() { const q = $('#prompt'); try { await navigator.clipboard.writeText(q.value); news('Prompt copied.'); } catch { q.select(); news('Copy the selected prompt.'); } },
  pasted(a) { const k = taskOf(a.task); drop(a.id); spend(a.by, k.size); finish(k, a.agent, a.by); },
  accept(a) {
    const k = taskOf(a.task), p = projOf(a.task);
    k.status = 'done'; drop(a.id);
    if (k.kind === 'test' || k.kind === 'review') p.bugs = Math.max(0, p.bugs - 2);
    news(`${a.task} ${k.pr ? 'merged' : 'accepted'}. Nice work from your ${role(a.agent)}.`); gain(p, 4); office.speak(a.agent, 'Shipped!');
  },
  redo(a) { taskOf(a.task).status = 'todo'; drop(a.id); news(`${a.task} went back to your ${role(a.agent)} for another pass.`); },
  gogate(a) { const p = S.projects.find((q) => q.id === a.proj); p.pct += 1; drop(a.id); news(`${p.name} moved to ${STAGES[Math.floor(p.pct / 20)]}.`); office.speak('vista', 'We’re a go!'); },
  nogate(a) { const p = S.projects.find((q) => q.id === a.proj); drop(a.id); news(`${p.name} stays where it is. Your creative director will ask again after the next finished task.`); },
  close() { picked = null; }, shut() { $('#big').close(); return 'keep'; }, talk() { $('#to').value = picked; picked = null; tab('chat'); $('#say').focus(); },
  stop() { const sh = jobOf(picked); taskOf(sh.task).status = 'todo'; S.snooze[sh.task] = S.t + 60; S.shifts = S.shifts.filter((q) => q !== sh); S.asks = S.asks.filter((q) => q.shift !== sh.id); news(`Your ${role(picked)} stopped. ${sh.task} is back in the queue.`); },
  bench() { S.open = S.projects.find((p) => p.tasks.some((q) => q.kind === 'hands' && ready(q)))?.id || S.open; go('projects'); },
  new() { $('#newp').showModal(); return 'keep'; },
  idea() { if (!$('#idea').open) { $('#idea').showModal(); $('#idea-text').focus(); } return 'keep'; },
  noidea() { $('#idea').close(); return 'keep'; },
  undo() { Ideas.save(gone); gone = null; },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('button'); if (!el || el.matches('.tag,.glass')) return;
  const d = el.dataset;
  if (d.speed) return setSpeed(+d.speed);
  if (d.tab) return tab(d.tab);
  if (d.big) return enlarge(d.big);
  if (d.zoom) return zoom(+d.zoom);
  if (d.do) { if (DO[d.do](S.asks[at]) !== 'keep') { propose(); render(); } return; }
  if (d.who) { picked = d.who; go('office'); return; }
  if (d.plan) return addPlan(+d.plan);
  if (d.pick) return choose(...d.pick.split(':').map(Number));
  if (d.say) { const [t, to, p] = ASKS[+d.say]; $('#to').value = to; $('#about').value = p; return talk(t, to, p); }
  if (d.team) return toTeam(Ideas.list().find((i) => i.id === d.team).text);
  if (d.bin) { gone = Ideas.list().find((i) => i.id === d.bin); Ideas.remove(d.bin); return; }
  if (d.open) { S.open = d.open; render(); return; }
  if (d.ask) { at = S.asks.findIndex((a) => a.id === d.ask); tab('inbox'); go('office'); return; }
  if (d.made) { const k = taskOf(d.made), p = projOf(d.made); Object.assign(k, { status: 'done', agent: 'you' }); p.stats[p.handStat][1] += 8; news(`You finished ${k.id}.`); gain(p, 4); propose(); render(); return; }
  if (d.find) {
    const k = taskOf(d.find), p = projOf(d.find), a = agentFor(k.kind, p), s = engineFor(k, p);
    delete S.snooze[k.id];
    if (s && !busy(a.id)) { ask({ type: 'shift', task: k.id, agent: a.id, by: s.id, mine: true }, true); at = 0; tab('inbox'); go('office'); } else { el.textContent = s ? `${title(a.id)} is busy` : 'No tool has room'; el.disabled = true; }
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'swap') { const a = S.asks[at]; a[a.type === 'switch' ? 'to' : 'by'] = e.target.value; drawInbox(); $('#swap').focus(); }
  if (e.target.id === 'reserve') { S.asks = S.asks.filter((a) => a.type !== 'shift'); propose(); render(); $('#reserve').focus(); }
  if (e.target.id === 'auto') { S.autoHome = e.target.checked; propose(); render(); $('#auto').focus(); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'reserve') { S.reserve = +e.target.value; $('#rv').textContent = S.reserve; $('#v-usage').style.setProperty('--keep', `${S.reserve}%`); }
  if (e.target.id === 'idea-text') Ideas.draft(e.target.value);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'talk') { const v = $('#say').value.trim(); if (v) { $('#say').value = ''; talk(v, $('#to').value, $('#about').value); } }
  if (e.target.id === 'addform') { const v = $('#nt').value.trim(); if (v) { addTask(S.projects.find((p) => p.id === S.open), v, $('#nk').value); $('#nt').value = ''; propose(); render(); $('#nt').focus(); } }
  if (e.target.id === 'ideaform') {
    const box = $('#idea-text'), text = box.value.trim(); if (!text) { box.focus(); return; }
    Ideas.save(Ideas.make(text)); box.value = ''; Ideas.draft(''); $('#idea').close();
    if (e.submitter?.value === 'team') toTeam(text); else { go('projects'); $('#v-projects').scrollTop = 0; }
  }
  if (e.target.id === 'newform') {
    const name = $('#np-name').value.trim(); if (!name) return;
    S.open = newProject(name, $('#np-kind').value === 'phys', $('#np-level').value, 'Add a task to get the team started');
    e.target.reset(); $('#newp').close(); fillSelects(); render();
  }
});
$('#np-no').addEventListener('click', () => $('#newp').close());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picked) { picked = null; drawCard(); } });
addEventListener('hashchange', route);
const logSize = new ResizeObserver(tail); logSize.observe($('#log'));

function boot(saved) {
  Live.join({ $, face, title, role, shot, who, span, news, render, live, go, tab, gauge, ideaBox, drawChat, office, DO, get S() { return S; }, at: () => at, view: () => view, picked: () => picked, closeCard() { picked = null; drawCard(); } });
  if (Live.on) { S.chat = []; S.shifts = []; S.asks = []; S.projects = []; route(); requestAnimationFrame(loop); Live.start(); return; }
  if (saved?.projects) S = saved;
  else {
    propose();
    ask({ type: 'check', task: 'TRL-39', agent: 'glitch', by: 'codex' });
    post('slate', statusLine());
    post('byte', 'Saving works. Loading an old village still trips on moved walls, so I’m on that now.');
    post('scout', 'Halfway through the lighting comparison. Baked light looks like the cheap winner.');
  }
  $('#idea-text').value = Ideas.draft();
  Ideas.connect(() => { if (view === 'projects') render(); });
  fillSelects(); news(S.news); setSpeed(S.speed); route();
  let was = performance.now();
  setInterval(() => { const now = performance.now(), dt = Math.min(2, (now - was) / 1000); was = now; if (S.speed && !document.hidden) step(dt * S.speed); }, 500);
  requestAnimationFrame(loop);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => S);
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
