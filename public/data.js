// The sample studio that opens on claude.ai or straight from the file. On your own server, live.js puts real data in its place.
// skills: 1 can do it, 2 good at it, 3 first choice.
// windows: len and left are minutes; used is a percentage; rate is percent spent per hour of work.
const H = 60, D = 1440;
const KINDS = {
  code: 'Code', arch: 'Architecture', test: 'Tests', review: 'Review', ui: 'Interface', music: 'Music', words: 'Writing', docs: 'Documents', research: 'Research', hands: 'By hand',
};
// The AI tools that power the agents. slots is how many agents one can power at once (2 unless set).
const ENGINES = [
  { id: 'claude', logo: 'claude.svg', name: 'Claude', plan: 'Team, Premium seat', skills: { code: 3, arch: 3, review: 3, test: 2, docs: 2, research: 2, words: 2, ui: 2 }, how: 'auto',
    windows: [{ name: '5 hours', len: 5 * H, used: 75.5, left: 125, rate: 22 }, { name: 'Week', len: 7 * D, used: 44, left: 40 * H + 20, rate: 2.6 }] },
  { id: 'codex', logo: 'codex.svg', name: 'Codex', plan: 'ChatGPT Plus', skills: { code: 3, arch: 2, test: 3, review: 3 }, how: 'auto',
    windows: [{ name: 'Week', len: 7 * D, used: 31, left: 9 * H, rate: 9 }] },
  { id: 'gemini', logo: 'gemini.svg', name: 'Gemini', plan: 'Google AI Pro', skills: { research: 3, arch: 2, docs: 2, code: 2, ui: 1, words: 1 }, how: 'auto',
    windows: [{ name: '5 hours', len: 5 * H, used: 12, left: 200, rate: 18 }, { name: 'Week', len: 7 * D, used: 26, left: 76 * H, rate: 4 }] },
  { id: 'grok', logo: 'grok.svg', name: 'Grok Build', plan: 'Grok Build, formerly Cursor', skills: { code: 2, ui: 2, test: 2 }, how: 'auto',
    windows: [{ name: 'Week', len: 7 * D, used: 71, left: 118 * H, rate: 6 }] },
  { id: 'lovable', logo: 'lovable.svg', name: 'Lovable', plan: 'Daily and monthly credits', skills: { ui: 3 }, how: 'relay',
    windows: [{ name: 'Day', len: D, used: 20, left: 140, rate: 40 }, { name: 'Month', len: 30 * D, used: 64, left: 8 * D + 140, rate: 0 }] },
  { id: 'suno', logo: 'suno.svg', name: 'Suno', plan: 'Monthly credits', skills: { music: 3 }, how: 'hand',
    windows: [{ name: 'Month', len: 30 * D, used: 22, left: 8 * D, rate: 4 }] },
  { id: 'navchat', logo: 'uf.png', name: 'NaviGator Chat', plan: 'Provided by UF', skills: { words: 3, docs: 2, research: 1 }, how: 'hand', windows: [], none: 'No limit tracked' },
  { id: 'navkit', logo: 'uf.png', name: 'NaviGator Toolkit', plan: 'UF API key, UF-hosted models', skills: { test: 2, arch: 1, docs: 3, words: 2, research: 2, code: 1, review: 1 }, how: 'auto', uf: true,
    windows: [{ name: 'Month', len: 30 * D, used: 23, left: 8 * D + 8 * H, rate: 1.5 }] },
  { id: 'home', logo: 'home.svg', name: 'Home machines', plan: 'Local models on your own PCs', skills: { docs: 2, test: 2, research: 1, code: 1, words: 1, review: 1 }, how: 'auto', slots: 1, windows: [], none: 'No limit, just electricity' },
];

// Tools other developers may connect to their own copy. The sample studio leaves them out.
if (document.documentElement.dataset.host === 'server') [['copilot', 'GitHub Copilot'], ['jetbrains', 'JetBrains Junie'], ['opencode', 'OpenCode'], ['devin', 'Windsurf or Devin'], ['zed', 'Zed'], ['warp', 'Warp'], ['replit', 'Replit'], ['other', 'Another AI tool']].forEach(([id, name]) => ENGINES.push({ id, logo: `${id}.svg`, name, plan: '', skills: {}, how: 'auto', windows: [] }));

// The company. Each agent keeps one job and one memory, whichever AI tool is powering them. short is the title used on small screens.
// tier: 1 director, 2 lead, 3 specialist. Work is delegated down and checked on the way back up to boss.
const TEAM = [
  { id: 'vista', name: 'Vista', job: 'Creative director', short: 'Creative', tier: 1, dept: 'Direction', boss: 'you', skills: {}, desk: [0.8, 12], gap: 3.15, line: 'Guards the vision, and brings you options when a choice matters.' },
  { id: 'root', name: 'Root', job: 'Technical director', short: 'Technical', tier: 1, dept: 'Direction', boss: 'you', check: 'byte', skills: { arch: 3, review: 1 }, desk: [3.5, 12], gap: 5.85, line: 'Draws how the parts fit together and settles technical disagreements.' },
  { id: 'slate', name: 'Slate', job: 'Producer', tier: 1, dept: 'Direction', boss: 'you', skills: {}, desk: [6.2, 12], gap: 8.55, line: 'Watches every AI allowance, matches spare capacity to work, and asks you before anyone starts.' },
  { id: 'gantt', name: 'Gantt', job: 'Project manager', short: 'Projects', tier: 2, dept: 'Production', boss: 'slate', skills: {}, desk: [3.5, 8.7], gap: 5.85, line: 'Turns decisions into tasks, keeps Jira honest and runs the meetings.' },
  { id: 'rune', name: 'Rune', job: 'Lead designer', short: 'Design', tier: 2, dept: 'Design', boss: 'vista', skills: { research: 2, docs: 2, arch: 1 }, desk: [0.8, 5.2], gap: 3.15, line: 'Decides how a thing should work before anyone builds it.' },
  { id: 'scout', name: 'Scout', job: 'Researcher', short: 'Research', tier: 3, dept: 'Design', boss: 'rune', skills: { research: 3, docs: 1 }, desk: [3.5, 5.2], gap: 5.85, line: 'Compares options, checks sources and brings back a pick.' },
  { id: 'hue', name: 'Hue', job: 'Art director', short: 'Art', tier: 2, dept: 'Art', boss: 'vista', skills: { ui: 2 }, desk: [9.2, 1.7], gap: 11.55, line: 'Keeps everything looking like it came from one studio.' },
  { id: 'pixel', name: 'Pixel', job: 'Interface artist', short: 'UI artist', tier: 3, dept: 'Art', boss: 'hue', skills: { ui: 3 }, desk: [11.9, 1.7], gap: 14.25, line: 'Screens, icons and every button you tap.' },
  { id: 'tempo', name: 'Tempo', job: 'Audio lead', short: 'Audio', tier: 2, dept: 'Audio', boss: 'vista', skills: { music: 3 }, desk: [11.6, 5.2], gap: 13.95, line: 'Themes, jingles and the sound a menu makes.' },
  { id: 'quill', name: 'Quill', job: 'Lead writer', short: 'Writer', tier: 2, dept: 'Writing', boss: 'vista', skills: { words: 3, docs: 3 }, desk: [0.8, 8.7], gap: 3.15, line: 'Story, dialogue, guides and the words on the screen.' },
  { id: 'byte', name: 'Byte', job: 'Lead programmer', short: 'Lead dev', tier: 2, dept: 'Programming', boss: 'root', skills: { code: 2, review: 2 }, desk: [0.8, 1.7], gap: 3.15, line: 'Builds the hard parts and reads everyone else’s code.' },
  { id: 'loop', name: 'Loop', job: 'Programmer', tier: 3, dept: 'Programming', boss: 'byte', skills: { code: 3, review: 1 }, desk: [3.5, 1.7], gap: 5.85, line: 'Features, fixes and pull requests.' },
  { id: 'volt', name: 'Volt', job: 'Firmware programmer', short: 'Firmware', tier: 3, dept: 'Programming', boss: 'byte', skills: { code: 2 }, phys: 1, desk: [6.2, 1.7], gap: 8.55, line: 'Anything that talks to a circuit board, sensor or motor.' },
  { id: 'glitch', name: 'Glitch', job: 'QA lead', tier: 2, dept: 'Quality', boss: 'root', skills: { review: 3, test: 2 }, desk: [6.2, 5.2], gap: 8.55, line: 'Nothing reaches you until it survives this desk.' },
  { id: 'patch', name: 'Patch', job: 'Tester', tier: 3, dept: 'Quality', boss: 'glitch', skills: { test: 3 }, desk: [8.9, 5.2], gap: 11.25, line: 'Breaks things on purpose so nobody else has to.' },
  { id: 'bolt', name: 'Bolt', job: 'Workshop lead', short: 'Workshop', tier: 2, dept: 'Workshop', boss: 'root', skills: { docs: 2, research: 1 }, phys: 1, seat: [14.8, 11.5], gap: 13.2, line: 'Cut lists, print settings and parts for physical builds. You do the hands-on bit.' },
  { id: 'you', name: 'You', job: 'Studio head', tier: 0, dept: 'Direction', skills: {}, desk: [8.9, 12], gap: 8.55, line: 'You choose the direction. Nothing starts and nothing merges until you say so.' },
];
// Who answers for each kind of work in a meeting.
const LEAD = { code: 'byte', arch: 'root', ui: 'hue', music: 'tempo', words: 'quill', docs: 'quill', research: 'rune', test: 'glitch', review: 'glitch', hands: 'bolt' };

const START = 16 * H + 40; // Wednesday, 4:40 PM
const STAGES = ['Idea', 'Sketch', 'Build', 'Polish', 'Ship'];
const task = (id, title, kind, size, status = 'todo', more = {}) => ({ id, title, kind, size, status, ...more });
const PROJECTS = [
  { id: 'TRL', name: 'Trailhead', type: 'Software', level: 'open', line: 'Hiking maps that work without a signal', repo: 'trailhead', pct: 52, handStat: 1, stats: [['Code', 148], ['Look', 86], ['Sound', 12], ['Docs', 41]], bugs: 7, tasks: [
    task('TRL-42', 'Cache map tiles for offline use', 'code', 90, 'running', { agent: 'loop', by: 'codex' }), task('TRL-45', 'Redesign the elevation card', 'ui', 60), task('TRL-44', 'Write tests for route import', 'test', 60),
    task('TRL-39', 'Check the location permission flow', 'review', 30, 'review', { agent: 'glitch', by: 'codex', pr: 57 }), task('TRL-36', 'Import GPX routes', 'code', 90, 'done', { agent: 'byte', by: 'claude', pr: 54 })] },
  { id: 'MOS', name: 'Moss and Mortar', type: 'Software', level: 'open', line: 'A cosy game about rebuilding a stone village', repo: 'moss-and-mortar', pct: 31, handStat: 1, stats: [['Code', 97], ['Look', 64], ['Sound', 38], ['Docs', 22]], bugs: 12, tasks: [
    task('MOS-20', 'Save and load the village', 'code', 120, 'running', { agent: 'byte', by: 'claude' }), task('MOS-18', 'Autumn village theme, 90 seconds', 'music', 30), task('MOS-21', 'Twelve villager lines for the harvest fair', 'words', 30),
    task('MOS-23', 'Compare lighting approaches for tiles', 'research', 60, 'running', { agent: 'scout', by: 'gemini' })] },
  { id: 'PLT', name: 'Planter Bot', type: 'Physical', level: 'open', line: 'A planter that waters itself for two weeks', repo: 'planter-firmware', pct: 44, handStat: 2, stats: [['Firmware', 58], ['Body', 47], ['Build', 33], ['Docs', 29]], bugs: 3, tasks: [
    task('PLT-08', 'Draw the power and signal diagram', 'arch', 60, 'running', { agent: 'root', by: 'gemini' }), task('PLT-07', 'Sleep the board between readings', 'code', 60, 'running', { agent: 'volt', by: 'grok' }), task('PLT-09', 'Print the pump bracket', 'hands', 130), task('PLT-10', 'Parts list with two suppliers each', 'research', 60), task('PLT-11', 'Assembly guide with photos', 'docs', 60, 'todo', { after: 'PLT-09' })] },
  { id: 'ARC', name: 'Tabletop Arcade', type: 'Physical', level: 'open', line: 'A two-player cabinet that fits on a desk', repo: 'arcade-frontend', pct: 63, handStat: 1, stats: [['Code', 71], ['Cabinet', 92], ['Sound', 26], ['Docs', 35]], bugs: 2, tasks: [
    task('ARC-15', 'Paint the marquee', 'ui', 60, 'running', { agent: 'hue', by: 'grok' }), task('ARC-12', 'Cut list for the side panels', 'docs', 30, 'running', { agent: 'bolt', by: 'home' }), task('ARC-13', 'Solder the button harness', 'hands', 90), task('ARC-14', 'Attract-mode jingle', 'music', 30)] },
  { id: 'KSK', name: 'Sign-up Kiosk', type: 'Software', level: 'uf', line: 'A front-desk sign-up screen for a lab', repo: 'signup-kiosk', pct: 18, handStat: 1, stats: [['Code', 34], ['Look', 21], ['Sound', 0], ['Docs', 44]], bugs: 1, tasks: [
    task('KSK-05', 'Sort sign-up notes into themes', 'docs', 60, 'running', { agent: 'quill', by: 'navkit' }), task('KSK-06', 'Draft the welcome wording', 'words', 30), task('KSK-07', 'Accessibility test script', 'test', 60, 'running', { agent: 'patch', by: 'navkit' })] },
];
// task id: minutes already worked when the page opens
const RUNNING = { 'MOS-20': 74, 'PLT-08': 31, 'MOS-23': 22, 'ARC-12': 12, 'KSK-05': 41, 'TRL-42': 38, 'PLT-07': 27, 'KSK-07': 14, 'ARC-15': 33 };

// Sample split of last week's allowance.
const LAST_WEEK = [['claude', 82], ['codex', 46], ['gemini', 35], ['grok', 91], ['lovable', 28]];

const SRC = {
  claude: ['https://code.claude.com/docs/en/authentication', 'Claude Code sign-in docs'], line: ['https://code.claude.com/docs/en/statusline', 'status line docs'],
  codex: ['https://learn.chatgpt.com/docs/non-interactive-mode', 'Codex docs'], agy: ['https://antigravity.google/docs/cli/headless', 'Antigravity docs'], agybug: ['https://github.com/google-antigravity/antigravity-cli/issues/76', 'open bug report'],
  grok: ['https://x.ai/cli', 'xAI'], cursor: ['https://www.eesel.ai/blog/grok-build', 'third-party write-up'], lov: ['https://docs.lovable.dev/integrations/api-ref-intro', 'Lovable API docs'], lovc: ['https://docs.lovable.dev/introduction/credits-and-usage', 'credits docs'],
  suno: ['https://gptproto.com/news/suno-api', 'third-party report, July 2026'], nav: ['https://navigator.ai.ufl.edu/ai-services/navigator-ai-toolkit/', 'UF'], comp: ['https://cursor.com/blog/composer-2-5', 'its maker'],
};
const ref = (k) => `<a href="${SRC[k][0]}">${SRC[k][1]}</a>`;
const TOOLS = [
  ['claude', 'yes', `<code>claude -p</code> on your PC, signed in with your Team seat (${ref('claude')}).`, `Claude’s own usage page. Claude Code reports its 5-hour and weekly meters to other programs only on Pro, Max and Ultra, not Team (${ref('line')}).`],
  ['codex', 'yes', `<code>codex exec</code> with your saved sign-in. OpenAI suggests an API key for automation (${ref('codex')}).`, '<code>/status</code> in Codex. The 5-hour limit has come and gone this year, so check your account.'],
  ['gemini', 'yes', `<code>agy -p</code>, the Antigravity command line (${ref('agy')}). Some setups print nothing when run by another program (${ref('agybug')}), so test it first.`, 'Tokens per run come back in the reply. Google does not publish the Pro limits, so any total is an estimate.'],
  ['grok', 'yes', `<code>grok -p</code> with JSON output (${ref('grok')}). Name a Grok model each time. Composer is built on Kimi, a Chinese model (${ref('comp')}).`, `Your plan’s usage page. On the new plans the weekly pool covers Grok models only; other models bill separately (${ref('cursor')}).`],
  ['lovable', 'part', `Its API can publish but not build. Building goes through the Lovable MCP server (${ref('lov')}).`, `5 daily credits that reset at midnight UTC and don’t roll over (${ref('lovc')}), plus your monthly credits.`],
  ['suno', 'no', `No public API (${ref('suno')}). You paste the prompt and bring the track back.`, 'The credit balance in your account.'],
  ['navchat', 'no', 'A web chat, so you paste the prompt. The Toolkit covers most of the same work unattended.', 'Not tracked.'],
  ['navkit', 'yes', `UF API key for locally hosted models (${ref('nav')}).`, 'UF’s earlier docs listed a $100 monthly credit, and allowed restricted data only on UF-hosted models. That page is gone, so ask UFIT.'],
  ['home', 'yes', 'Any local model server on your network, such as Ollama or LM Studio. Use Llama, gpt-oss, Gemma or Mistral, not Qwen or DeepSeek.', 'No allowance.'],
];

// Open-source agent rosters whose structure this studio borrows from.
const ROSTERS = [
  ['Claude Code Game Studios', 'https://github.com/Donchitos/Claude-Code-Game-Studios', '49 agents in three ranks, with the ask, options, decide steps used here. Claude Code only.'],
  ['Game studio subagents', 'https://github.com/pamirtuna/gamestudio-subagents', '12 agents, project modes, and go or no-go gates.'],
  ['The Agency', 'https://github.com/msitarzewski/agency-agents', 'Over 250 roles beyond games, with converters for Codex, Gemini CLI, Antigravity, Cursor and more.'],
];
