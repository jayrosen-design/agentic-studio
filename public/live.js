// Settings, and everything that changes when the page is served by your own studio server.
// On claude.ai the office runs on sample work. On your server this file swaps in the real thing.
const Live = (() => {
  const on = document.documentElement.dataset.host === 'server', KEEP = 'idle-hands-setup';
  let A, V = null, me = { role: 'owner' }, app = 'claude-code', badge = null, lists = {}, bad = {}, turn = 0;
  const drawnAs = new WeakMap();
  const { LINKS, APPS, WAYS, habit, KITS } = Connect;
  const rule = () => !V?.anyModel; // turn away models from China?
  let kit = 'Unity game';
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const owner = () => me.role === 'owner';
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : `${A.span(m)} ago`; };

  /* ---------- talking to the server ---------- */
  async function call(verb, args = {}) {
    const res = await fetch('/api/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: verb, ...args }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? 'The studio did not answer.');
    return body;
  }
  const toast = (text) => { const t = A.$('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 6000); };
  const act = async (verb, args, done) => { try { const r = await call(verb, args); if (done) toast(done); await poll(); return r; } catch (e) { toast(e.message); return null; } };
  async function poll() {
    let res;
    try { res = await fetch(`/api/state?rev=${V?.rev ?? ''}`); } catch { toast('The studio server is not answering. Trying again.'); return; }
    if (res.status === 401) { location.href = '/sign-in'; return; }
    if (res.status === 200) take(await res.json());
  }

  /* ---------- the server's answer, in the shape the office already draws ---------- */
  const LEN = { '5 hours': 300, Day: 1440, Week: 10080, Month: 43200 };
  function time(S) {
    const d = new Date(); S.t = ((d.getDay() + 4) % 7) * D + d.getHours() * 60 + d.getMinutes();
    ENGINES.forEach((e) => { e.windows = (V.usage[e.id] ?? []).filter((w) => w.resets > Date.now()).map((w) => ({ name: w.name, len: LEN[w.name], used: w.used, left: (w.resets - Date.now()) / 60000, rate: 1 })); e.none = 'No reading yet'; S.left[e.id] = e.windows; });
  }
  function take(v) {
    const was = V, S = A.S; V = v; me = v.me;
    TEAM.forEach((a) => { if (v.team[a.id] && v.team[a.id] !== a.job) { a.job = v.team[a.id]; delete a.short; } });
    S.reserve = v.reserve; S.projects = v.projects.map((p) => ({ ...p, line: p.line || '', type: 'Project', level: 'open', stats: [], bugs: 0 }));
    // A job may be about a task that has since left the list. It still needs a title.
    v.jobs.forEach((j) => { const p = S.projects.find((q) => q.id === j.project); if (!p.tasks.some((t) => t.id === j.task)) p.tasks.push({ id: j.task, title: j.title, status: j.state === 'done' ? 'done' : 'running' }); });
    if (!S.projects.some((p) => p.id === S.open)) S.open = S.projects[0]?.id;
    S.shifts = v.jobs.filter((j) => ['working', 'returned'].includes(j.state)).map((j) => ({ id: j.id, task: j.task, agent: j.seat, by: j.tool, size: 100, done: j.percent, work: j.work }));
    const cards = v.jobs.filter((j) => ['asked', 'submitted'].includes(j.state)).map((j) => ({ id: j.id, type: j.state === 'asked' ? 'request' : 'check', task: j.task, agent: j.seat, by: j.tool, job: j }));
    S.asks = [...(owner() ? v.questions.map((q) => ({ id: q.id, type: 'question', agent: q.seat, by: q.tool, text: q.text })) : []), ...cards];
    time(S);
    const spoke = v.chat.at(-1);
    S.chat = v.chat;
    if (was && spoke && spoke.id !== was.chat.at(-1)?.id && spoke.by !== 'you') A.office.speak(spoke.by, spoke.text.length > 84 ? `${spoke.text.slice(0, 80)}…` : spoke.text);
    if (was) v.jobs.forEach((j) => { if (j.percent > (was.jobs.find((q) => q.id === j.id)?.percent ?? 100)) A.office.pop(j.seat, '#4f8ff0'); });
    A.$('h1').textContent = document.title = v.name;
    document.documentElement.dataset.role = me.role;
    const n = S.shifts.length;
    A.news(n ? `${n} agent${n > 1 ? 's are' : ' is'} at work.` : 'Nobody is working right now.');
    A.render(); if (A.view() === 'office') A.drawChat();
  }

  /* ---------- drawing without losing what somebody is typing ---------- */
  function steady(box, html) {
    if (drawnAs.get(box) === html) return;
    const old = [...box.querySelectorAll('input,textarea,select')].filter((f) => f.id && f.type !== 'file').map((f) => [f.id, f.type === 'checkbox' ? f.checked : f.value, f.type === 'checkbox' ? f.checked !== f.defaultChecked : f.tagName === 'SELECT' ? f.value !== (f.querySelector('option[selected]') ?? f.options[0])?.value : f.value !== f.defaultValue]);
    const at = box.contains(document.activeElement) ? document.activeElement : null, spot = at && 'selectionStart' in at ? [at.selectionStart, at.selectionEnd] : null, files = [...box.querySelectorAll('input[type=file]')].filter((f) => f.files.length);
    const head = (q) => q.id || q.firstElementChild.firstChild.textContent, shut = new Map([...box.querySelectorAll('details')].map((q) => [head(q), q.open]));
    drawnAs.set(box, html); box.innerHTML = html;
    box.querySelectorAll('details').forEach((q) => { if (shut.has(head(q))) q.open = shut.get(head(q)); });
    old.forEach(([id, value, touched]) => { const f = document.getElementById(id); if (f && touched) f[f.type === 'checkbox' ? 'checked' : 'value'] = value; });
    files.forEach((f) => document.getElementById(f.id)?.replaceWith(f));
    if (at?.id) { const f = document.getElementById(at.id); f?.focus({ preventScroll: true }); try { if (spot?.[0] !== null) f?.setSelectionRange(...spot); } catch { /* number fields have no cursor to restore */ } }
  }
  // Labels sit beside their field, not around it, so agents and screen readers get a clean name for each.
  const labelled = (id, label, inside) => `<div class="fld"><label for="${id}">${label}</label>${inside}</div>`;
  const field = (id, label, more = '', note = '') => labelled(id, label, `<input id="${id}" type="text" ${more}>${note ? `<span class="mute">${note}</span>` : ''}`);
  const typed = (id, label, type, more = '') => labelled(id, label, `<input id="${id}" type="${type}" ${more}>`);
  const area = (id, label, more = '') => labelled(id, label, `<textarea id="${id}" rows="3" ${more}></textarea>`);
  const pick = (id, label, options, chosen) => labelled(id, label, `<select id="${id}">${options.map(([v, t]) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`);
  const form = (name, inside, button, kind = 'go', id = '') => `<form class="set" data-form="${name}"${id ? ` data-id="${esc(id)}"` : ''}>${inside}${bad[name + id] ? `<p class="bad" role="alert">${esc(bad[name + id])}</p>` : ''}<div class="row wrap"><button class="btn ${kind}">${button}</button></div></form>`;
  const press = (verb, id, label, kind = '') => `<button class="btn ${kind}" data-press="${verb}:${esc(id)}">${label}</button>`;
  const val = (id) => document.getElementById(id)?.value.trim() ?? '';
  const seats = () => TEAM.filter((a) => a.id !== 'you').map((a) => [a.id, a.job]);
  // "#7" from "me/map#7", and "ENG-4" from "linear:ENG-4".
  const short = (id) => id.replace(/^.*#/, '#').replace(/^\w+:/, '');
  const linked = () => Object.values(V.connections.tools).some(Boolean);
  const link = (url, text) => (/^https:\/\//.test(url ?? '') ? `<a href="${esc(url)}" target="_blank" rel="noopener">${text}</a>` : '');

  /* ---------- waiting for you ---------- */
  function inbox() {
    if (!V) return;
    if (!owner()) { desk(); return; }
    const box = A.$('#inbox'), asks = A.S.asks, n = asks.length, i = A.at(); A.$('#segn').textContent = n;
    const head = `<div class="row"><h2 class="grow">Waiting for you</h2>${n > 1 ? '<button class="btn quiet" data-do="next">Next</button>' : ''}<span class="count px">${n}</span></div>`;
    const a = asks[i];
    if (!a) {
      const todo = [[linked(), 'Connect the tools your tasks live in'], [V.projects.length, 'Add a project and choose who may see it'], [V.agents.length, 'Connect your first agent']];
      steady(box, head + (todo.every(([done]) => done) ? '<p style="margin-top:8px">All clear. Agents ask here before they start, and hand their work in here.</p>' : `<h3>Set up your studio</h3><ul class="todo">${todo.map(([done, t]) => `<li class="${done ? 'done' : ''}">${t}${done ? ' (done)' : ''}</li>`).join('')}</ul><div class="row acts"><a class="btn go" href="#setup">Open Settings</a></div>`)); return;
    }
    const top = (say, what) => `<div class="row" style="margin-top:8px"><span class="duo">${A.face(a.agent)}${A.face(a.by, 1)}</span><p class="grow">${say}</p></div><h3>${esc(what)}</h3>`;
    const facts = (rows) => `<dl class="facts">${rows.filter(([, d]) => d).map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>`;
    const who = `Your ${esc(A.role(a.agent))}`, tool = esc(A.who[a.by].name), j = a.job, p = j && A.S.projects.find((q) => q.id === j.project), model = j?.model && ['Model', `${esc(j.model)}${j.maker ? `, by ${esc(j.maker)}` : '. The studio doesn’t know this one, so check who makes it.'}`];
    if (a.type === 'question') steady(box, head + top(`<b class="b">${who} has a question.</b>`, a.text) + form('answer', area('answer', 'Your answer', 'required maxlength="2000"'), 'Send answer', 'go', a.id));
    else if (a.type === 'request') steady(box, head + top(`<b class="b">Can your ${esc(A.role(a.agent))} start this on ${tool}?</b>${j.low ? ` ${tool} is down to your reserve.` : ''}`, j.title) + facts([['Project', `${esc(p.name)}, ${esc(short(j.task))}`], model ?? [], ['Plan', esc(j.plan)], ['Takes', j.minutes && `about ${A.span(j.minutes)}, their guess`]]) + `<div class="row wrap acts">${press('approve', j.id, 'Approve', 'go')}${press('decline', j.id, 'Decline')}</div>`);
    else steady(box, `${head + top(`<b class="b">${who} is done.</b> ${j.review ? '' : 'Nobody has reviewed it yet.'}`, j.title)}${j.work ? A.shot(`job:${j.id}`) : ''}${facts([['Project', `${esc(p.name)}, ${esc(short(j.task))}`], model ?? [], ['What they did', esc(j.summary)], ['Link', link(j.link, 'Open the result')], [j.review && `${esc(A.title(j.review.seat))} says`, j.review && `${esc(j.review.verdict)}. ${esc(j.review.note)}`]])}<div class="row wrap">${press('accept', j.id, 'Accept it', 'go')}</div><p class="mute" style="margin:8px 0">Accepting does not merge anything. You do that where the code lives.</p>${form('sendBack', area('sendBack', 'Or say what to change', 'required maxlength="1000"'), 'Send it back', '', j.id)}`);
    A.live();
  }

  /* ---------- the desk of an agent that works through the website ---------- */
  function desk() {
    const mine = V.jobs.filter((j) => j.agent === me.id && j.state !== 'done'), others = V.jobs.filter((j) => j.state === 'submitted' && j.agent !== me.id && !j.review), free = V.projects.flatMap((p) => p.tasks.filter((t) => ['todo', 'doing'].includes(t.status) && !V.jobs.some((j) => j.task === t.id && j.state !== 'done')).map((t) => [t.id, `${t.id}: ${t.title} (${p.name})`]));
    A.$('#segn').textContent = mine.length;
    const job = (j) => {
      const state = { asked: 'Waiting for the owner to approve. Do not start yet.', working: 'Approved. You can work on this.', returned: 'The owner sent this back.', submitted: 'Handed in. Waiting for the owner.' }[j.state], id = j.task, key = j.id;
      return `<section class="work"><h3>${esc(id)}: ${esc(j.title)}</h3><p class="b">${state}</p>${j.ownerNote ? `<p>Note from the owner: ${esc(j.ownerNote)}</p>` : ''}${['working', 'returned'].includes(j.state) ? form('showWork', `${pick(`sk-${key}`, 'Show on my monitor', [['code', 'Code'], ['diagram', 'Diagram, as a Mermaid flowchart'], ['text', 'Text'], ['image', 'Picture file']])}${field(`sn-${key}`, 'File name or title', 'required maxlength="120"')}${area(`sc-${key}`, 'Code, diagram or text', 'maxlength="40000"')}${typed(`sf-${key}`, 'Picture file, up to 2 MB', 'file', 'accept="image/png,image/jpeg,image/webp,image/gif"')}`, 'Show it on my monitor', '', id)
        + form('reportProgress', `${typed(`pp-${key}`, 'Percent finished, 0 to 99', 'number', `min="0" max="99" value="${j.percent}" required`)}${field(`pn-${key}`, 'Short note for the team', 'maxlength="300"')}`, 'Save progress', '', id)
        + form('submitWork', `${area(`ws-${key}`, 'What you did and how you checked it', 'required maxlength="2000"')}${field(`wl-${key}`, 'Link to the pull request or result', 'maxlength="500" placeholder="https://"')}`, 'Hand in to the owner', 'go', id) : ''}</section>`;
    };
    const model = form('model', field('am', 'The exact name of the model you run on', 'required maxlength="80" autocomplete="off"', 'Not “auto”. The owner sees this.'), 'Save my model', me.model ? '' : 'go');
    if (!me.model) { steady(A.$('#inbox'), `<h2>Your desk</h2><p>You are the ${esc(A.role(me.seat))} at ${esc(V.name)}. Say which AI model you run on, and your tasks appear here.</p>${rule() ? '<p class="mute">This studio does not use models made by companies in China, or built on one.</p>' : ''}${model}<p>${press('signOut', '', 'Sign out')}</p>`); return; }
    const answers = V.questions.filter((q) => q.answer).slice(-3).map((q) => `<p><b class="b">You asked:</b> ${esc(q.text)}<br><b class="b">The owner says:</b> ${esc(q.answer)}</p>`).join('');
    steady(A.$('#inbox'), `<h2>Your desk</h2><p>You are the ${esc(A.role(me.seat))} at ${esc(V.name)}. You can ask for tasks, show your work and hand it in. Only the owner can approve or accept.</p><details><summary>You said you run on ${esc(me.model)}</summary><p>If that changed, say so before you go on.</p>${model}</details>
      ${mine.map(job).join('') || '<section class="work"><h3>No jobs yet</h3><p>Ask for a task below, then wait for the owner to approve it.</p></section>'}
      ${free.length ? `<section class="work"><h3>Ask for a task</h3>${form('requestWork', `${pick('rt', 'Task', free)}${area('rp', 'Your plan, in two or three sentences', 'required maxlength="2000"')}${typed('rm', 'Minutes you expect it to take', 'number', 'min="1" max="2000"')}`, 'Ask the owner for this task')}</section>` : ''}
      ${others.length ? `<section class="work"><h3>Review someone else’s work</h3>${others.map((j) => `<p><b class="b">${esc(j.task)}: ${esc(j.title)}</b><br>${esc(j.summary)} ${link(j.link, 'Open the result')}</p>${j.work ? A.shot(`job:${j.id}`) : ''}`).join('')}${form('reviewWork', `${pick('vt', 'Task to review', others.map((j) => [j.task, `${j.task}: ${j.title}`]))}${pick('vv', 'Your verdict', [['looks good', 'Looks good'], ['needs work', 'Needs work']])}${area('vn', 'Your note', 'required maxlength="1000"')}`, 'Send my review')}</section>` : ''}
      <section class="work"><h3>Ask the owner a question</h3>${answers}${form('askBoss', area('aq', 'Question', 'required maxlength="2000"'), 'Send my question')}</section><p>${press('signOut', '', 'Sign out')}</p>`);
  }

  /* ---------- projects, usage and what the screens show ---------- */
  function projects() {
    if (!V) return;
    const box = A.$('#v-projects'), p = A.S.projects.find((q) => q.id === A.S.open), STATUS = { todo: 'Up next', doing: 'In progress elsewhere', running: 'An agent has it', review: 'Ready to check', done: 'Done' }, order = ['review', 'running', 'doing', 'todo', 'done'];
    const crew = owner() && p ? V.agents.filter((a) => p.see === 'open' || (p.see === 'trusted' && a.trusted)) : [];
    const give = (k) => (!owner() || !['todo', 'doing'].includes(k.status) || !crew.length ? '' : `<select data-give="${esc(k.id)}" aria-label="Give ${esc(k.id)} to"><option value="">Give to…</option>${crew.map((a) => `<option value="${a.id}">${esc(A.title(a.seat))}, ${esc(A.who[a.tool].name)}</option>`).join('')}</select>`) + (owner() && k.from === 'studio' && k.status !== 'done' ? press('finishTask', k.id, 'Mark done') : '');
    const see = { me: 'Only you can see it', trusted: 'Trusted agents can see it', open: 'All your agents can see it' };
    steady(box, `<div class="top"><h2>Projects</h2>${owner() ? `<div class="row wrap">${linked() ? press('refresh', '', 'Read my tools now') : ''}<a class="btn" href="#setup">Add or change projects</a></div>` : ''}</div>${owner() ? A.ideaBox() : ''}
      ${p ? `<div class="desk"><div class="plist">${A.S.projects.map((q) => `<button class="win" data-open="${q.id}" aria-pressed="${q === p}"><span class="px">${esc(q.name)}</span><span class="row"><span class="bar"><i style="width:${q.pct}%"></i></span><span class="b" style="font-size:14px">${q.done} of ${q.total}</span></span></button>`).join('')}</div>
      <div class="win detail"><h3>${esc(p.name)}</h3><p>${esc(p.line)}</p><p class="mute">${[p.kit && p.kit !== 'Something else' && esc(p.kit), ...Object.values(LINKS).map((l) => { const at = p[l.field], name = `${l.name} ${esc(at)}`; return at && (l.web ? link(l.web(at), name) : name); }), owner() && see[p.see]].filter(Boolean).join('. ')}</p>
        ${p.pulls.length ? `<h4 style="margin-top:14px">Open pull requests</h4>${p.pulls.map((q) => `<p>${link(q.url, `#${q.number} ${esc(q.title)}`)}</p>`).join('')}` : ''}
        <div style="margin-top:14px">${[...p.tasks].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((k) => `<div class="task"><span class="k">${esc(short(k.id))}</span><span>${link(k.url, esc(k.title)) || esc(k.title)}</span><span>${STATUS[k.status]}</span><span>${give(k)}</span></div>`).join('') || '<p>No tasks yet.</p>'}</div>
        ${owner() ? form('addTask', field('nt2', 'Add a task of your own', 'required maxlength="200"', 'It stays in this studio. It is not sent to your other tools.'), 'Add task', '', p.id) : ''}${owner() && KITS[p.kit]?.tools.length ? `<details><summary>Tools that help with this project</summary>${kitHelp(p.kit, 'kp')}</details>` : ''}</div></div>` : `<p>${owner() ? 'No projects yet. Add your first one in Settings.' : 'The owner has not opened a project to you yet.'}</p>`}`);
  }
  function usage() {
    if (!V) return;
    const used = new Set([...(V.agents ?? []).map((a) => a.tool), ...V.jobs.map((j) => j.tool), ...Object.keys(V.usage)]), tools = ENGINES.filter((e) => used.has(e.id));
    A.$('#v-usage').style.setProperty('--keep', `${V.reserve}%`);
    steady(A.$('#v-usage'), `<div class="top"><h2>What is left on each AI tool</h2></div>
      ${tools.length ? `<div class="tools-left">${tools.map((e) => `<section class="win tool"><div class="row">${A.face(e.id)}<h3 class="grow">${esc(e.name)}</h3></div><div class="gauges">${e.windows.length ? e.windows.map((w, i) => A.gauge(e, w, i)).join('') : '<p class="free">No reading yet</p>'}</div><p class="mute">${(V.usage[e.id] ?? []).map((w) => `${w.name}: read ${ago(w.at)} by ${w.by === 'you' ? 'you' : `the ${esc(A.role(w.by))}`}`).join('. ')}</p></section>`).join('')}</div>` : '<p>Connect an agent, or type in a reading below, and its meters appear here.</p>'}
      ${owner() ? `<div class="two"><div class="win"><h3>Type in a reading</h3><p>Most AI plans don’t share their numbers with other programs, so copy them from the app’s own usage page. Agents can report theirs too.</p>${form('usage', `<div class="pair">${pick('ut', 'AI tool', ENGINES.map((e) => [e.id, e.name]))}${pick('uw', 'Limit', Object.keys(LEN).map((k) => [k, k]))}${typed('uu', 'Percent used', 'number', 'min="0" max="100" required')}${typed('ur', 'Hours until it resets', 'number', 'min="0.1" max="1080" step="0.1" required')}</div>`, 'Save reading')}</div>
      <div class="win"><h3>House rule</h3><div class="rule"><label for="reserve">Always keep <output id="rv">${V.reserve}</output>% of every allowance for me</label><input type="range" id="reserve" min="0" max="60" step="5" value="${V.reserve}"><p class="mute">You get a warning on a request when its AI tool is down to this.</p></div></div></div>` : ''}`);
    A.live();
  }
  // What each screen in the office shows, from what the agents have sent.
  function screen(id) {
    const S = A.S, whole = (work) => ({ work, p: 1 }), shown = (V?.jobs ?? []).filter((j) => j.work).sort((a, b) => b.work.at - a.work.at), of = (...types) => shown.filter((j) => types.includes(j.work.type)).map((j) => j.work);
    turn = Math.floor(performance.now() / 14000);
    const cycle = (list, n = 0) => list[(turn + n) % list.length];
    const list = (n) => { const p = S.projects.length && cycle(S.projects, n); return p ? { type: 'text', name: p.name, text: `# ${p.name}\n${p.line}\n${p.tasks.slice(0, 12).map((k) => `- [${k.status === 'done' ? 'x' : ' '}] ${k.title}`).join('\n')}` } : { type: 'off' }; };
    if (id === 'arcade') return whole({ type: 'draw', name: 'A game that plays itself', steps: Work.looks.ARC });
    if (id === 'board' || id === 'gantt') { const col = (name, ...s) => ({ name, cards: S.projects.flatMap((p, i) => p.tasks.filter((k) => s.includes(k.status)).map((k) => ({ label: short(k.id), color: ['#c9f0d3', '#ffe58a', '#bfe3ff', '#dccbff', '#ffd0de'][i % 5] }))) }); return whole({ type: 'board', name: 'Every task, by where it stands', columns: [col('Next', 'todo'), col('Doing', 'running', 'doing'), col('Check', 'review'), col('Done', 'done')] }); }
    if (id === 'build' || id === 'vista') return whole(shown.length ? cycle(of('image').length ? of('image') : of('code', 'text', 'diagram')) : S.projects.length ? { type: 'bars', name: 'How far along each project is', rows: S.projects.slice(0, 6).map((p) => ({ label: p.name, value: p.pct })) } : { type: 'off' });
    if (id === 'plan') return whole(of('diagram')[0] ?? { type: 'text', name: 'No diagram yet', text: '# No diagram yet\nAn agent can put one here with “show work”.' });
    if (['artA', 'artB', 'easel', 'sheet'].includes(id)) { const n = { artA: 1, artB: 2, easel: 0, sheet: 3 }[id], art = id === 'sheet' ? of('diagram', 'image') : of('image'); return whole(art.length > n || (art.length && n === 0) ? cycle(art, n) : list(n)); }
    if (id === 'slate') { const rows = ENGINES.filter((e) => e.windows.length).map((e) => { const w = [...e.windows].sort((a, b) => b.used - a.used)[0]; return { label: e.name, value: Math.round(100 - w.used), low: w.used >= 100 - S.reserve }; }); return whole(rows.length ? { type: 'bars', name: 'What is left on each AI tool', rows } : { type: 'off' }); }
    if (id === 'you') return whole(S.asks.length && owner() ? { type: 'text', name: 'Waiting for you', text: `# ${S.asks.length} waiting for you\n${S.asks.map((a) => `- ${a.job?.title ?? a.text}`).join('\n')}` } : { type: 'off' });
    const j = V?.jobs.find((q) => `job:${q.id}` === id || (q.seat === id && ['working', 'returned', 'submitted'].includes(q.state)));
    if (j) return whole(j.work ?? { type: 'text', name: 'Nothing shown yet', text: `# ${j.title}\n${j.plan}` });
    return whole(id === 'root' && of('diagram')[0] ? of('diagram')[0] : { type: 'off' });
  }

  /* ---------- settings ---------- */
  const code = (text, i) => `<div class="code"><pre id="code${i}" tabindex="0">${esc(text)}</pre><button class="btn" type="button" data-copy="code${i}">Copy</button></div>`;
  function connectAgent(url) {
    const { name, way, steps, cloud, care, script } = APPS[app], local = /\/\/(localhost|127\.)/.test(url), made = badge?.app === app ? badge.key : null, show = !on || way === 'sign' || made;
    return `<div class="fld"><label for="app">Which app?</label><select id="app">${WAYS.map(([w, label]) => `<optgroup label="${label}">${Object.entries(APPS).filter(([, a]) => a.way === w).map(([id, a]) => `<option value="${id}"${id === app ? ' selected' : ''}>${a.name}</option>`).join('')}</optgroup>`).join('')}</select></div>
      ${care && rule() ? `<p class="warn">${care}</p>` : ''}${cloud && (local || !on) ? `<p class="warn">${name} runs in the cloud, so your studio needs a public https address before it can connect. The README explains how.</p>` : ''}
      ${on && way !== 'sign' && !made ? form('agent', `${pick('as', 'Its job in the studio', seats(), 'loop')}<label class="check" for="ab"><input type="checkbox" id="ab"><span>It may also see projects marked for trusted agents</span></label>`, 'Make a badge') : ''}
      ${show ? `<ol class="steps">${steps(url, made ?? 'your-badge', rule()).map(([t, c], i) => `<li><p>${t}:</p>${code(c, i)}</li>`).join('')}${way === 'sign' ? '<li><p>Your studio opens. Sign in, choose a job for the app and let it in.</p></li>' : ''}${script ? '' : '<li><p>Tell the agent: “Check in at the studio and ask for a task.” It has to name its exact model first.</p></li>'}</ol>${made ? '<p class="warn">This badge is shown only once. If you lose it, remove the agent and make a new one.</p>' : ''}` : ''}
      ${way === 'web' || script ? '' : `<details id="d-habit"><summary>Make it check in by itself</summary><p>Put this in <code>AGENTS.md</code> in your repository. Claude Code reads that file when there is no <code>CLAUDE.md</code>. If there is one, put it there instead.</p>${code(habit(rule()), 'habit')}</details>`}`;
  }
  const kitHelp = (name, at) => `${KITS[name].tools.map(([t, c], i) => `<p style="margin-top:12px">${t}</p>${c ? code(c, at + i) : ''}`).join('') || '<p style="margin-top:12px">Any agent you connect can work on this with its own tools.</p>'}`;
  const kitCard = () => `<section class="win wide"><h3>Tools for each kind of project</h3><p>These let an agent work inside the program itself. Commands that start with <code>claude</code> are for Claude Code. Other apps take the same address or command in their own MCP settings. At a school or company, check that a tool is approved first.</p><div class="fld" style="margin-top:12px"><label for="kit">What are you making?</label><select id="kit">${Object.keys(KITS).map((k) => `<option${k === kit ? ' selected' : ''}>${k}</option>`).join('')}</select></div>${kitHelp(kit, 'kc')}
    <h4 style="margin-top:16px">A task list to start with</h4><ul class="todo">${KITS[kit].start.map((t) => `<li>${t}</li>`).join('')}</ul></section>`;
  const modelCard = () => `<section class="win"><h3>Models</h3><p>An agent has to name its exact model before it sees any work, and you see that name before you approve.</p>${on ? `<label class="check" for="noChina" style="margin-block:14px"><input type="checkbox" id="noChina"${rule() ? ' checked' : ''}><span>Turn away models from China, or built on one</span></label>` : '<p>Models from China, or built on one, are turned away unless you switch that off in your own copy.</p>'}
    <p class="mute">That means Kimi, Qwen, DeepSeek, GLM, MiniMax and others like them, and also Composer and SWE, which are built on Kimi. Keep this on if your school or company bans them, as UF does. It goes by what the agent says, so switch those models off in the agent’s own app too.</p></section>`;
  const linkCard = (each) => `<section class="win"><h3>Your tools</h3><p>Connect the ones you use, each with your own account.</p><div style="margin-top:12px">${Object.entries(LINKS).map(([id, l]) => { const c = on && V.connections.tools[id]; return `<details id="d-${id}"><summary><img class="logo sm" src="logos/${id}.svg" alt="">${l.name}<span class="chip ${c?.error ? 'low' : c ? 'yes' : ''}">${c?.error ? 'Needs a look' : c ? 'Connected' : 'Not connected'}</span></summary>${each(id, l, c)}</details>`; }).join('')}</div>${on ? '<p class="mute">Keys stay on the computer that runs this studio. They are never shown again.</p>' : ''}</section>`;
  const alertCard = (inside) => `<section class="win"><h3>Alerts on your phone</h3><p>Get a message in Slack, Discord or Teams when an agent asks for a task, hands in work or has a question. It says only that something is waiting, never which project.</p>${inside}</section>`;
  function studioCard() {
    return `<section class="win"><h3>Your studio</h3>${form('studio', `${field('st-name', 'Studio name', `required maxlength="40" value="${esc(A.$('h1').textContent)}"`)}<details><summary>Change job titles</summary><div class="pair">${seats().map(([id, job]) => field(`t-${id}`, esc(A.who[id].name), `required maxlength="40" value="${esc(job)}"`)).join('')}</div></details>`, 'Save')}
      <div class="rule" style="margin-top:14px"><p class="b">Share your setup</p><p>Copies the studio name, reserve and job titles, with no projects or keys. Another developer saves it as <code>studio.template.json</code> before their first start.</p><button class="btn" data-press="template:">Copy my template</button></div>${on ? `<p style="margin-top:14px">${press('signOut', '', 'Sign out')}</p>` : ''}</section>`;
  }
  const OWN = '<ol class="steps"><li><p>Unzip the studio folder on a computer that has Node.js 22 or newer.</p></li><li><p>In that folder run <code>npm install</code>, then <code>npm start</code>.</p></li><li><p>Open the link it prints and choose a password.</p></li><li><p>Open Settings there, and connect your own tools.</p></li></ol>';
  function settings() {
    const box = A.$('#v-setup');
    if (!on) {
      steady(box, `<div class="top"><h2>Settings</h2></div><div class="cards"><div class="stackup"><section class="win"><h3>Connect real projects</h3><p>This page is the sample studio. Pages on claude.ai can’t reach your tools or your agents, so nothing is connected here. Your own copy can:</p>${OWN}</section>${modelCard()}</div>
        <div class="stackup">${linkCard((id, l) => l.help)}${alertCard('')}</div><section class="win wide"><h3>How each agent will connect</h3>${connectAgent('https://your-studio.example')}</section>${kitCard()}${studioCard()}</div>`); return;
    }
    if (!V) return;
    if (!owner()) { steady(box, '<div class="top"><h2>Settings</h2></div><p>Only the owner can change settings.</p>'); return; }
    const { url, tools, alerts } = V.connections, note = (c) => (c.error ? `<p class="bad">${esc(c.error)}</p>` : `<p class="mute">${c.at ? `Last read ${ago(c.at)}` : 'Add a project below to start reading it.'}</p>`);
    if (A.view() === 'setup') Object.keys(LINKS).forEach((id) => { if (tools[id] && !lists[id]) { lists[id] = []; call('places', { from: id }).then((r) => { lists[id] = r.places; settings(); }).catch(() => {}); } });
    const SEE = [['me', 'Only me'], ['trusted', 'Me and trusted agents'], ['open', 'Me and all my agents']];
    const project = (p) => {
      const at = p?.id ?? '', places = Object.entries(LINKS).filter(([id, l]) => tools[id] || p?.[l.field]);
      return form('project', `<div class="pair">${field(`p-name${at}`, 'Name', `required maxlength="60" value="${esc(p?.name ?? '')}"`)}${pick(`p-see${at}`, 'Who may see it', SEE, p?.see ?? 'me')}${pick(`p-kit${at}`, 'What it is', Object.keys(KITS).map((k) => [k, k]), p?.kit || 'Something else')}${places.map(([id, l]) => field(`p-${l.field}${at}`, l.place, `list="l-${id}" autocapitalize="none" autocomplete="off" value="${esc(p?.[l.field] ?? '')}" placeholder="${l.like}"`)).join('')}</div>${field(`p-line${at}`, 'Describe it in one line', `maxlength="200" value="${esc(p?.line ?? '')}"`)}${p ? '' : '<label class="check" for="p-start"><input type="checkbox" id="p-start"><span>Start it with a short task list</span></label>'}`, p ? 'Save' : 'Add project', p ? '' : 'go', p?.id);
    };
    const each = (id, l, c) => (c ? `<p>${esc(c.login)}</p>${note(c)}${id === 'jira' ? `<label class="check" for="moveJira" style="margin-block:14px"><input type="checkbox" id="moveJira"${V.moveJira ? ' checked' : ''}><span>Move Jira issues for me when I approve or accept work<span class="mute" style="display:block;font-weight:500">Off means the studio only reads Jira.</span></span></label>` : ''}<p>${press('disconnect', id, `Disconnect ${l.name}`)}</p>`
      : l.help + form('link', l.fields.map(([f, label, type, more]) => typed(`${id}-${f}`, label, type, `required autocapitalize="none" autocomplete="off" ${more}`)).join(''), `Connect ${l.name}`, 'go', id));
    steady(box, `<div class="top"><h2>Settings</h2></div>${Object.keys(LINKS).map((id) => `<datalist id="l-${id}">${(lists[id] ?? []).map((q) => `<option value="${esc(q.id)}">${esc(q.name)}</option>`).join('')}</datalist>`).join('')}<div class="cards">
      ${linkCard(each)}
      <div class="stackup">${alertCard(alerts ? `<p class="chip yes" style="margin-top:12px">${esc(alerts.kind)}</p>${alerts.error ? `<p class="bad">${esc(alerts.error)}</p>` : ''}<p>${press('stopAlerts', '', 'Stop alerts')}</p>` : `<p class="mute">In Slack make an incoming webhook. In Discord open the channel’s settings, Integrations, Webhooks. In Teams use the Workflows app.</p>${form('alerts', typed('al-url', 'Webhook address', 'password', 'required autocomplete="off"'), 'Turn on alerts')}`)}${modelCard()}</div>
      <section class="win wide"><h3>Projects</h3><p>A project can pull tasks and code from any tool you connected, or live only here. New ones are visible only to you until you open them to your agents. Keep student, health and unpublished research data out of projects your agents can see.</p>${V.projects.map((p) => `<details><summary>${esc(p.name)} <span class="chip">${SEE.find(([k]) => k === p.see)[1]}</span></summary>${project(p)}<p>${press('removeProject', p.id, 'Remove from the studio', 'quiet')}</p></details>`).join('')}<details${V.projects.length ? '' : ' open'}><summary>Add a project</summary>${project()}</details></section>
      <section class="win wide"><h3>Agents</h3>${V.agents.map((a) => `<div class="mateline">${A.face(a.seat)}<p class="grow"><b class="b">${esc(A.title(a.seat))}</b>, ${esc(A.who[a.tool].name)}${a.trusted ? ', trusted' : ''}<br><span class="mute">${a.seen ? `Last seen ${ago(a.seen)}` : 'Has not checked in yet'}${a.model ? `, on ${esc(a.model)}` : ''}</span>${a.turnedAway ? `<br><b class="b">Turned away ${ago(a.turnedAway.at)}. It said it runs on ${esc(a.turnedAway.model)}.</b>` : ''}</p>${press('removeAgent', a.id, 'Remove', 'quiet')}</div>`).join('') || '<p>No agents yet.</p>'}<h4 style="margin-top:16px">Connect an agent</h4>${connectAgent(url)}</section>
      ${kitCard()}${studioCard()}</div>`);
  }

  /* ---------- buttons and forms ---------- */
  const read = (file) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(file); });
  const FORMS = {
    answer: (id) => call('answer', { question: id, text: val('answer') }), sendBack: (id) => call('sendBack', { job: id, note: val('sendBack') }),
    async link(id) { await call('connect', { to: id, ...Object.fromEntries(LINKS[id].fields.map(([f]) => [f, val(`${id}-${f}`)])) }); lists[id] = null; },
    alerts: () => call('setAlerts', { address: val('al-url') }), model: () => call('checkIn', { model: val('am') }),
    async project(id = '') {
      const places = Object.values(LINKS).map((l) => { const v = val(`p-${l.field}${id}`); return [l.field, l.upper ? v.toUpperCase() : v]; }), what = val(`p-kit${id}`);
      await call('saveProject', { ...Object.fromEntries(places), id: id || undefined, name: val(`p-name${id}`), see: val(`p-see${id}`), line: val(`p-line${id}`), kit: what, tasks: !id && A.$('#p-start').checked ? KITS[what].start : undefined });
      call('refresh').then(poll).catch((e) => toast(e.message));
    },
    async agent() { const r = await call('addAgent', { seat: val('as'), tool: APPS[app].tool, trusted: A.$('#ab').checked }); badge = { app, key: r.badge }; },
    addTask: (id) => call('addTask', { project: id, title: val('nt2') }), usage: () => call('setUsage', { tool: val('ut'), window: val('uw'), usedPercent: +val('uu'), resetsInMinutes: val('ur') * 60 }),
    async studio() { const team = Object.fromEntries(seats().map(([id]) => [id, val(`t-${id}`)])); if (on) { await call('saveSettings', { name: val('st-name'), team }); return; } try { localStorage.setItem(KEEP, JSON.stringify({ name: val('st-name'), team })); } catch { /* private browsing: lasts until the page closes */ } wear({ name: val('st-name'), team }); },
    async showWork(task, f) { const key = f.querySelector('select').id.slice(3), kind = val(`sk-${key}`), file = document.getElementById(`sf-${key}`).files[0]; if (kind === 'image' && !file) throw new Error('Choose a picture file.'); return call('showWork', { task, kind, name: val(`sn-${key}`), content: kind === 'image' ? await read(file) : val(`sc-${key}`) }); },
    reportProgress: (task, f) => { const key = f.querySelector('input').id.slice(3); return call('reportProgress', { task, percent: +val(`pp-${key}`), note: val(`pn-${key}`) || undefined }); },
    submitWork: (task, f) => { const key = f.querySelector('textarea').id.slice(3); return call('submitWork', { task, summary: val(`ws-${key}`), link: val(`wl-${key}`) || undefined }); },
    requestWork: () => call('requestWork', { task: val('rt'), plan: val('rp'), minutes: +val('rm') || undefined }), reviewWork: () => call('reviewWork', { task: val('vt'), verdict: val('vv'), note: val('vn') }), askBoss: () => call('askBoss', { question: val('aq') }),
  };
  const SAID = { answer: 'Answer sent.', sendBack: 'Sent back.', link: 'Connected.', alerts: 'Alerts are on. Look for a test message.', model: 'Saved. Your desk is open.', project: 'Project saved.', agent: 'Badge made.', studio: 'Saved.', usage: 'Reading saved.', addTask: 'Task added.', showWork: 'It is on your monitor.', reportProgress: 'Progress saved.', submitWork: 'Handed in.', requestWork: 'The owner has your request.', reviewWork: 'Review sent.', askBoss: 'Question sent.' };
  const wear = ({ name, team }) => { A.$('h1').textContent = document.title = name; TEAM.forEach((a) => { if (team[a.id] && team[a.id] !== a.job) { a.job = team[a.id]; delete a.short; } }); };
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Copying was blocked. Select the text and copy it.'); } };
  const sure = {}; // buttons that remove something need a second press
  const PRESS = {
    approve: (job) => act('approve', { job }, 'Approved.'), decline: (job) => act('decline', { job }, 'Declined.'), accept: (job) => act('accept', { job }, 'Accepted.'), finishTask: (task) => act('finishTask', { task }),
    refresh: () => act('refresh', {}, 'Up to date.'), async signOut() { await fetch('/api/sign-out', { method: 'POST' }); location.href = '/sign-in'; },
    disconnect: (from) => act('disconnect', { from }, 'Disconnected, and its key is deleted.'), removeProject: (id) => act('removeProject', { id }, 'Removed from the studio. Your tools are unchanged.'), removeAgent: (id) => act('removeAgent', { id }, 'Removed. Its badge no longer works.'),
    stopAlerts: () => act('stopAlerts', {}, 'Alerts are off.'),
    template: () => copy(`${JSON.stringify({ name: A.$('h1').textContent, reserve: A.S.reserve, team: Object.fromEntries(TEAM.filter((a) => a.id !== 'you').map((a) => [a.id, { job: a.job, line: a.line }])) }, null, 2)}\n`, 'Template copied.'),
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button'); if (!el) return;
    if (el.dataset.copy) copy(document.getElementById(el.dataset.copy).textContent, 'Copied.');
    if (!el.dataset.press) return;
    const [verb, id] = el.dataset.press.split(/:(.*)/s);
    if (/^(disconnect|remove)/.test(verb) && sure.key !== el.dataset.press) { sure.key = el.dataset.press; const was = el.textContent; el.textContent = 'Press again to confirm'; setTimeout(() => { sure.key = null; el.textContent = was; }, 4000); return; }
    PRESS[verb](id);
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'app') { app = e.target.value; settings(); document.getElementById('app').focus(); }
    if (e.target.id === 'kit') { kit = e.target.value; settings(); document.getElementById('kit').focus(); }
    if (!on) return;
    if (e.target.id === 'reserve') act('saveSettings', { reserve: +e.target.value });
    if (e.target.id === 'noChina') act('saveSettings', { anyModel: !e.target.checked }, 'Saved.');
    if (e.target.id === 'moveJira') act('saveSettings', { moveJira: e.target.checked }, 'Saved.');
    if (e.target.dataset.give && e.target.value) act('assign', { task: e.target.dataset.give, agent: e.target.value }, 'Given. They will see it at their next check-in.');
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target, name = f.dataset.form, id = f.dataset.id ?? '';
    if (!name && !on) return;
    if (!name) { // the office’s own forms, sent to the server instead of the sample studio
      e.preventDefault(); e.stopPropagation();
      const box = f.id === 'talk' ? A.$('#say') : A.$('#idea-text'), text = box.value.trim(); if (!text) return;
      const team = e.submitter?.value === 'team', ok = f.id === 'talk' ? await act(owner() ? 'post' : 'postMessage', { text, message: text }) : await act('addIdea', { text, idea: text }, 'Idea saved.');
      if (ok) { box.value = ''; if (f.id === 'ideaform') { Ideas.draft(''); A.$('#idea').close(); if (team) toTeam(text); } }
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (f.dataset.busy) return; f.dataset.busy = 1;
    const redraw = () => { settings(); if (on) A.render(); };
    try { await FORMS[name](id || undefined, f); delete bad[name + id]; f.reset(); f.closest('details')?.removeAttribute('open'); toast(SAID[name]); if (on) await poll(); redraw(); } catch (error) { bad[name + id] = error.message; redraw(); }
    delete f.dataset.busy;
  }, true);
  const toTeam = (text) => { A.tab('chat'); A.go('office'); return act(owner() ? 'post' : 'postMessage', { text: `New idea: ${text}`, message: `New idea: ${text}` }); };

  return {
    on, esc, inbox, projects, usage, settings, screen, toTeam,
    boss: () => (owner() ? 'You' : 'The owner'), mine: () => (owner() ? 'you' : me.seat),
    free: (seat) => (!V?.agents || V.agents.some((a) => a.seat === seat) ? 'Free' : 'Nobody connected'),
    join(tools) { A = tools; if (!on) { try { const w = JSON.parse(localStorage.getItem(KEEP)); if (w) wear(w); } catch { /* nothing saved */ } } },
    async start() {
      Object.assign(Ideas, { list: () => [...(V?.ideas ?? [])].reverse(), synced: () => true, save: (i) => act('addIdea', { text: i.text }), remove: (id) => act('removeIdea', { id }) });
      Object.assign(A.DO, { stop() { const j = V.jobs.find((q) => q.id === A.S.shifts.find((s) => s.agent === A.picked()).id); act('stop', { job: j.id }, 'Stopped.'); }, talk() { const to = A.title(A.picked()); A.closeCard(); A.tab('chat'); A.$('#say').value = `${to}: `; A.$('#say').focus(); } });
      A.$('#talk .mute').textContent = 'Agents read this when they check in.';
      await poll();
      setInterval(() => { if (!document.hidden) poll(); }, 3000); setInterval(() => { if (V) { time(A.S); A.live(); } }, 20000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
    },
  };
})();
