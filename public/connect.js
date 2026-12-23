// What Settings knows about developer tools: where tasks and code live, how each app connects, and
// what helps with each kind of project. Checked December 23, 2026 against each maker's own pages.
const Connect = (() => {
const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

/* ---------- where tasks and code live. The server's half is in server/connectors.js ---------- */
// fields: id, label, type, more attributes. field is where a project keeps its place in that tool.
const LINKS = {
  jira: { name: 'Jira', field: 'jira', place: 'Jira project key', like: 'ABC', upper: true, web: null,
    help: `<p>Make an API token at ${out('https://id.atlassian.com/manage-profile/security/api-tokens', 'id.atlassian.com')} while signed in to the Jira account you want to use. Choose the plain token, without scopes.</p>`,
    fields: [['site', 'Jira address', 'text', 'placeholder="yourname.atlassian.net"'], ['email', 'Email of that Jira account', 'text', 'inputmode="email"'], ['token', 'API token', 'password', '']] },
  github: { name: 'GitHub', field: 'repo', place: 'GitHub repository', like: 'owner/name', web: (p) => `https://github.com/${p}`,
    help: `<p>Make a ${out('https://github.com/settings/personal-access-tokens/new', 'fine-grained token')} for only the repositories you want here. It needs read access to Issues and Pull requests, nothing else.</p>`,
    fields: [['token', 'Token', 'password', '']] },
  gitlab: { name: 'GitLab', field: 'gitlab', place: 'GitLab project', like: 'group/name', web: null,
    help: `<p>Works with gitlab.com and with your own GitLab server. Make a ${out('https://gitlab.com/-/user_settings/personal_access_tokens', 'personal access token')} with only the <code>read_api</code> scope.</p>`,
    fields: [['host', 'GitLab address', 'text', 'value="gitlab.com"'], ['token', 'Token', 'password', '']] },
  azure: { name: 'Azure DevOps', field: 'azure', place: 'Azure DevOps project', like: 'My project', web: null,
    help: '<p>In Azure DevOps open User settings, then Personal access tokens. Choose one organization, and the Read box under Work Items, Code, and Project and Team. Pull requests are listed here, but their code changes are not shown.</p>',
    fields: [['org', 'Organization, the part after dev.azure.com/', 'text', ''], ['token', 'Token', 'password', '']] },
  linear: { name: 'Linear', field: 'linear', place: 'Linear team key', like: 'ENG', upper: true, web: null,
    help: '<p>In Linear open Settings, then Security &amp; access, and make a personal API key with only the Read permission.</p>',
    fields: [['token', 'API key', 'password', '']] },
  trello: { name: 'Trello', field: 'trello', place: 'Trello board', like: 'Choose from the list', web: (p) => `https://trello.com/b/${p}`,
    help: `<p>Trello needs two codes. Get the key from ${out('https://trello.com/power-ups/admin', 'your Power-Up admin page')}, then make a token there. A card counts as done when its list is called Done, or its due date is ticked.</p>`,
    fields: [['key', 'API key', 'password', ''], ['token', 'Token', 'password', '']] },
};

/* ---------- how each app connects ---------- */
// name, AI tool, way in, steps(address, badge), then: cloud needs a public address; care is what to switch
// off while the studio turns away models from China (rule).
// key: the app stores a badge. sign: the app signs in with you. web: the app uses the website like a person.
const say = (value) => JSON.stringify(value, null, 2);
const bearer = (k) => ({ Authorization: `Bearer ${k}` });
const entry = (more) => (u, k) => say({ mcpServers: { studio: { ...more(u, k), headers: bearer(k) } } });
const COMPOSER = `Don’t use Composer or Auto. ${out('https://cursor.com/blog/composer-2-5', 'Composer is built on Kimi')}, a Chinese model. Pick a Grok, Claude, GPT or Gemini model by name.`;
const APPS = {
  'claude-code': { name: 'Claude Code', tool: 'claude', way: 'key', steps: (u, k) => [['Run this in a terminal', `claude mcp add --scope user --transport http studio ${u}/mcp --header "Authorization: Bearer ${k}"`]] },
  copilot: { name: 'GitHub Copilot in VS Code or the terminal', tool: 'copilot', way: 'key', care: 'Don’t pick Kimi in the model list. On a Business or Enterprise plan, an owner can switch it off for everyone.',
    steps: (u, k) => [['Add this to ~/.copilot/mcp-config.json. VS Code and the Copilot command line both read it', entry(() => ({ type: 'http', url: `${u}/mcp`, tools: ['*'] }))(u, k)]] },
  codex: { name: 'Codex', tool: 'codex', way: 'key', steps: (u, k) => [['Add this to ~/.codex/config.toml', `[mcp_servers.studio]\nurl = "${u}/mcp"\nhttp_headers = { Authorization = "Bearer ${k}" }`]] },
  cursor: { name: 'Cursor (now Grok Build)', tool: 'grok', way: 'key', care: COMPOSER, steps: (u, k) => [['Add this to ~/.cursor/mcp.json', entry(() => ({ url: `${u}/mcp` }))(u, k)]] },
  'grok-build': { name: 'Grok Build in the terminal', tool: 'grok', way: 'key', care: COMPOSER,
    steps: (u, k, rule) => [['Run this in a terminal', `grok mcp add --transport http studio ${u}/mcp --header "Authorization: Bearer ${k}"`], ...(rule ? [['To keep Composer out of reach, add this to ~/.grok/config.toml, then check the model list', '[models]\nallowed_models = ["grok-*"]']] : [])] },
  antigravity: { name: 'Antigravity (Gemini)', tool: 'gemini', way: 'key', steps: (u, k) => [['Run this in a terminal', `agy mcp add --type http -H "Authorization: Bearer ${k}" studio ${u}/mcp`]] },
  assist: { name: 'Gemini Code Assist in VS Code', tool: 'gemini', way: 'key', steps: (u, k) => [['Add this to ~/.gemini/settings.json', entry(() => ({ httpUrl: `${u}/mcp` }))(u, k)]] },
  android: { name: 'Android Studio', tool: 'gemini', way: 'key', steps: (u, k) => [['Open Settings, Tools, AI, MCP Servers, then Add via JSON, and paste this', entry(() => ({ httpUrl: `${u}/mcp` }))(u, k)]] },
  junie: { name: 'JetBrains Junie', tool: 'jetbrains', way: 'key', steps: (u, k) => [['Add this to ~/.junie/mcp/mcp.json', entry(() => ({ url: `${u}/mcp` }))(u, k)]] },
  opencode: { name: 'OpenCode', tool: 'opencode', way: 'key', care: 'Its hosted list includes Chinese models, and some of the free ones are Chinese. Start it with OPENCODE_DISABLE_FREE_MODELS=1 and set your own model.',
    steps: (u, k) => [['Add this to ~/.config/opencode/opencode.jsonc', say({ mcp: { servers: { studio: { type: 'remote', url: `${u}/mcp`, oauth: false, headers: bearer(k) } } } })]] },
  devin: { name: 'Windsurf (now Devin)', tool: 'devin', way: 'key', care: `Don’t use its own SWE models. ${out('https://cognition.com/blog/swe-2', 'SWE-2 is built on Kimi')}, a Chinese model. Pick a Claude, GPT or Gemini model.`,
    steps: (u, k) => [['Add this to ~/.config/devin/mcp_config.json', entry(() => ({ url: `${u}/mcp`, transport: 'http' }))(u, k)]] },
  zed: { name: 'Zed', tool: 'zed', way: 'key', steps: (u, k) => [['Open the settings file and add this', say({ context_servers: { studio: { url: `${u}/mcp`, headers: bearer(k) } } })]] },
  warp: { name: 'Warp', tool: 'warp', way: 'key', steps: (u, k) => [['Open Settings, Agents, MCP servers, press Add, and paste this', entry(() => ({ url: `${u}/mcp` }))(u, k)]] },
  'copilot-cloud': { name: 'GitHub Copilot cloud agent', tool: 'copilot', way: 'key', cloud: true, care: 'Don’t pick Kimi in the model list.',
    steps: (u, k) => [['In the repository’s settings make an Agents secret called COPILOT_MCP_STUDIO_KEY with this value', `Bearer ${k}`], ['Then open Settings, Copilot, MCP servers, and paste this', say({ mcpServers: { studio: { type: 'http', url: `${u}/mcp`, tools: ['*'], headers: { Authorization: '$COPILOT_MCP_STUDIO_KEY' } } } })]] },
  'grok-bot': { name: 'Grok Bot', tool: 'grok', way: 'key', cloud: true, steps: (u, k) => [['Send this to your bot', `Add an MCP server called studio at ${u}/mcp with the header "Authorization: Bearer ${k}". Then call studio_check_in.`]] },
  lovable: { name: 'Lovable', tool: 'lovable', way: 'key', cloud: true, steps: (u, k) => [['Open Connectors, Add custom, MCP server. Paste this address and choose “Bearer token or API key”', `${u}/mcp`], ['Paste this as the token', k]] },
  replit: { name: 'Replit', tool: 'replit', way: 'key', cloud: true, steps: (u, k) => [['Open Settings, Integrations, Add personal MCP server, and paste this address', `${u}/mcp`], ['Under Advanced settings add a header called Authorization with this value', `Bearer ${k}`]] },
  other: { name: 'Any other app that uses MCP', tool: 'other', way: 'key', steps: (u, k) => [['Add a remote (Streamable HTTP) server with this address', `${u}/mcp`], ['Give it this header', `Authorization: Bearer ${k}`]] },
  script: { name: 'A script or a CI job', tool: 'other', way: 'key', script: true, steps: (u, k) => [['The website’s calls work from anywhere that can send one. This checks in', `curl ${u}/api/act -H "Authorization: Bearer ${k}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"do":"checkIn","model":"the exact model name"}'`]] },
  'visual-studio': { name: 'Visual Studio', tool: 'copilot', way: 'sign', care: 'Don’t pick Kimi in the model list.', steps: (u) => [['Add this to %USERPROFILE%\\.mcp.json, choose Manage Authentication above the entry, then switch its tools on', say({ servers: { studio: { url: `${u}/mcp` } } })]] },
  chatgpt: { name: 'ChatGPT', tool: 'codex', way: 'sign', cloud: true, steps: (u) => [['In ChatGPT open Plugins, press the plus, choose “Add custom MCP server” and pick OAuth. Paste this address', `${u}/mcp`]] },
  'claude-app': { name: 'Claude app or claude.ai', tool: 'claude', way: 'sign', cloud: true, steps: (u) => [['In Claude open Settings, then Connectors, and add a custom connector with this address', `${u}/mcp`]] },
  gemini: { name: 'Gemini app', tool: 'gemini', way: 'sign', cloud: true, steps: (u) => [['In Gemini add a custom app with this address. Some developers report that its sign-in never finishes. If that happens, use the website way with Gemini’s browser instead', `${u}/mcp`]] },
  grok: { name: 'Grok', tool: 'grok', way: 'sign', cloud: true, steps: (u) => [['Open grok.com/connectors, choose New Connector, then Custom, and paste this address', `${u}/mcp`]] },
  chrome: { name: 'Claude in Chrome', tool: 'claude', way: 'web', steps: (u, k) => [['Make a separate Chrome profile for it, so it never uses your own sign-in. Open this page there', `${u}/sign-in`], ['Type this badge code yourself, then ask Claude to work at its desk', k]] },
  dots: { name: 'ChatGPT dots', tool: 'codex', way: 'web', cloud: true, steps: (u, k) => [['Ask your dot to open this page', `${u}/sign-in`], ['When it shows you its private sign-in form, enter this badge code there, not in the chat', k]] },
  browser: { name: 'Another browser agent', tool: 'other', way: 'web', steps: (u, k) => [['Open this page in the agent’s own browser', `${u}/sign-in`], ['Sign in with this badge code', k]] },
};
const WAYS = [['key', 'Connect with a badge'], ['sign', 'Connect by signing in'], ['web', 'Use the website like a person']];
const habit = (rule) => `## Studio
Work on this project is planned in Idle Hands Studio, an MCP server called studio.
1. Call studio_check_in first, with the exact name of the model you run on.
2. Ask for a task with studio_request_work. Wait until studio_check_in says "working".
3. Work on your own branch. Show your work as it grows with studio_show_work.
4. Hand in with studio_submit_work. Never merge it yourself.${rule ? '\nDo not use models made by companies in China, or built on one. That includes Kimi, Qwen, DeepSeek, GLM and MiniMax, and also Composer and SWE.' : ''}`;

/* ---------- what helps with each kind of project ---------- */
// tools: who makes it, what to do, and a command to copy when there is one.
const PLAYWRIGHT = [`${out('https://github.com/microsoft/playwright-mcp', 'Playwright')}, by Microsoft, lets an agent open and test your pages.`, 'claude mcp add playwright npx @playwright/mcp@latest'];
const START = {
  app: ['Write one page: the problem, who has it, and the smallest useful version', 'Draw how the parts fit together', 'Build the smallest version that works end to end', 'Run the tests on every pull request', 'Try it on a phone, with only a keyboard, and with a screen reader'],
  game: ['Write a one-page design: who it is for and what is fun', 'Build the smallest loop that can be played', 'Pick an art style and make three test pieces', 'Make a build for the first platform', 'Watch two people play it and list what confused them'],
  device: ['List the parts and what each one must do', 'Draw the wiring', 'Get one sensor or motor working on its own', 'Write the firmware for a first full run', 'Design the case, print or cut it, and test the fit'],
};
const KITS = {
  'Website or web app': { start: START.app, tools: [PLAYWRIGHT, [`${out('https://developers.figma.com/docs/figma-mcp-server/', 'Figma')} lets an agent read your designs. The remote server needs no desktop app.`, 'claude mcp add --transport http figma https://mcp.figma.com/mcp']] },
  'Browser game': { start: START.game, tools: [PLAYWRIGHT] },
  'iPhone or Mac app': { start: START.app, tools: [[`${out('https://developer.apple.com/xcode/', 'Xcode 27')} works with agents from Anthropic, OpenAI and Google. Building and running needs a Mac.`]] },
  'Android app': { start: START.app, tools: [[`${out('https://developer.android.com/studio/gemini/add-mcp-server', 'Android Studio')} has its own agent, and can connect to this studio.`]] },
  'Unity game': { start: START.game, tools: [[`${out('https://docs.unity.com/en-us/unity-cli/replace-mcp-server-unity-cli', 'The Unity command line')} lets an agent work in your open editor. It needs Unity 6.0 LTS or newer.`, 'unity pipeline install\nunity mcp configure claude']] },
  'Unreal game': { start: START.game, tools: [[`${out('https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor', 'Unreal MCP')} comes with the engine, and Epic calls it experimental. Turn on the Unreal MCP and All Toolsets plugins and restart. It has no password, so keep it on your own computer.`, 'claude mcp add --transport http unreal http://127.0.0.1:8000/mcp']] },
  'Godot game': { start: START.game, tools: [[`No official one turned up in December 2026. ${out('https://github.com/Coding-Solo/godot-mcp', 'Godot MCP')} is a popular one by a community developer, so look it over first.`, 'claude mcp add godot -- npx @coding-solo/godot-mcp']] },
  'Roblox game': { start: START.game, tools: [[`${out('https://create.roblox.com/docs/studio/mcp', 'Roblox Studio')} has one built in. Open Assistant, its menu, Manage MCP Servers, then Enable Studio as MCP server. A connected agent can change any place you can open.`]] },
  'Electronics or a robot': { start: START.device, tools: [['Agents can build and upload from the terminal with the Arduino or PlatformIO command line. Stay next to anything that moves or heats up.', 'arduino-cli compile\npio run']] },
  'Something else': { start: START.app, tools: [] },
};
return { LINKS, APPS, WAYS, habit, KITS };
})();
