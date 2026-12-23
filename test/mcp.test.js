import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { MODEL, openProject, openStudio, pretendServices } from './helpers.js';

let services;
before(async () => { services = await pretendServices(); });
after(() => services.close());
const connect = async (url, options) => { const client = new Client({ name: 'test', version: '1.0.0' }), transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`), options); await client.connect(transport); return client; };
const withKey = (url, key) => connect(url, { requestInit: { headers: { authorization: `Bearer ${key}` } } });
const read = (r) => { assert.ok(!r.isError, r.content[0].text); return JSON.parse(r.content[0].text); };

test('an agent runs a whole job over MCP', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  const mcp = await withKey(s.url, (await owner.act('addAgent', { seat: 'loop', tool: 'claude' })).body.badge), call = async (name, args = {}) => mcp.callTool({ name: `studio_${name}`, arguments: args });
  const { tools } = await mcp.listTools();
  assert.equal(tools.length, 15); assert.ok(tools.every((t) => t.description && t.annotations.title)); assert.ok(!tools.some((t) => /approve|accept|setting/.test(t.name)));
  const quiet = await call('list_tasks'); assert.ok(quiet.isError); assert.match(quiet.content[0].text, /which model/);
  const kimi = await call('check_in', { model: 'Kimi K3' }); assert.ok(kimi.isError); assert.match(kimi.content[0].text, /Moonshot/);
  const desk = read(await call('check_in', { model: MODEL })); assert.equal(desk.you.job, 'Programmer'); assert.ok(desk.openTasks.some((t) => t.id === 'ABC-1'));
  assert.equal(read(await call('get_task', { task: 'ABC-1' })).description.trim(), 'Tiles for offline use.');
  read(await call('request_work', { task: 'ABC-1', plan: 'Cache the tiles', minutes: 60 }));
  const early = await call('show_work', { task: 'ABC-1', kind: 'code', name: 'a.js', content: 'x' }); assert.ok(early.isError); assert.match(early.content[0].text, /not approved/);
  await owner.act('approve', { job: (await owner.get('/api/state')).body.jobs[0].id });
  assert.equal(read(await call('check_in', { model: MODEL })).jobs[0].state, 'working');
  read(await call('show_work', { task: 'ABC-1', kind: 'code', name: 'tiles.js', content: 'const a = 1;' })); read(await call('report_progress', { task: 'ABC-1', percent: 60, note: 'Half the tiles' }));
  read(await call('report_usage', { window: 'Week', usedPercent: 40, resetsInMinutes: 600 })); read(await call('submit_work', { task: 'ABC-1', summary: 'Cached and tested' }));
  const { body } = await owner.get('/api/state'); assert.equal(body.jobs[0].work.text, 'const a = 1;'); assert.equal(body.usage.claude[0].used, 40); assert.match(JSON.stringify(body.chat), /Half the tiles/);
  assert.ok((await call('request_work', { task: 'ABC-1', plan: 'x', extra: 1 })).isError);
  await mcp.close(); s.close();
});

test('the MCP door is shut without a key, and says where to sign in', async () => {
  const s = await openStudio(); await s.owner();
  const res = await fetch(`${s.url}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 401); const link = /resource_metadata="([^"]+)"/.exec(res.headers.get('www-authenticate'))[1];
  assert.equal((await (await fetch(link)).json()).resource, `${s.url}/mcp`);
  await assert.rejects(withKey(s.url, 'ihs_guess')); s.close();
});

// The owner reads the consent page and presses the button, as a person would.
async function letIn(s, owner, address, values = {}) {
  const at = new URL(address), page = await fetch(at, { headers: { cookie: owner.cookie } }), html = await page.text();
  assert.equal(page.status, 200, html);
  const hidden = Object.fromEntries([...html.matchAll(/type="hidden" name="(\w+)" value="([^"]*)"/g)].map(([, k, v]) => [k, v.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))]));
  const res = await s.form('/oauth/authorize', { ...hidden, seat: 'scout', tool: 'gemini', answer: 'allow', ...values }, { cookie: owner.cookie });
  return new URL(res.headers.get('location'));
}

test('an app signs in with the library’s own OAuth client and gets to work', async () => {
  const s = await openStudio(), owner = await s.owner(); await openProject(owner);
  let info, tokens, verifier, address;
  const authProvider = {
    redirectUrl: 'https://app.example/callback', clientMetadata: { client_name: 'Some App', redirect_uris: ['https://app.example/callback'], token_endpoint_auth_method: 'none' }, state: () => 'abc',
    clientInformation: () => info, saveClientInformation: (v) => { info = v; }, tokens: () => tokens, saveTokens: (v) => { tokens = v; },
    redirectToAuthorization: (v) => { address = v; }, saveCodeVerifier: (v) => { verifier = v; }, codeVerifier: () => verifier,
  };
  const transport = new StreamableHTTPClientTransport(new URL(`${s.url}/mcp`), { authProvider });
  await assert.rejects(new Client({ name: 'test', version: '1.0.0' }).connect(transport));
  // Somebody who is not the owner is sent to sign in first.
  assert.match((await fetch(address, { redirect: 'manual' })).headers.get('location'), /^\/sign-in\?next=/);
  const back = await letIn(s, owner, address); assert.equal(back.searchParams.get('state'), 'abc');
  await transport.finishAuth(back.searchParams);
  const mcp = await connect(s.url, { authProvider }); assert.equal(read(await mcp.callTool({ name: 'studio_check_in', arguments: { model: MODEL } })).you.job, 'Researcher');
  await mcp.close(); s.close();
});

test('stolen or bent sign-ins do not work', async () => {
  const s = await openStudio(), owner = await s.owner(), redirect = 'https://app.example/cb', verifier = randomBytes(32).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url');
  const register = (body) => fetch(`${s.url}/oauth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  for (const bad of ['http://app.example/cb', 'javascript:alert(1)', 'https://u:p@app.example/cb']) assert.equal((await register({ redirect_uris: [bad] })).status, 400, bad);
  const client = await (await register({ client_name: 'App <script>', redirect_uris: [redirect] })).json(); assert.ok(!client.client_name.includes('<'));
  const ask = (more = {}) => `${s.url}/oauth/authorize?${new URLSearchParams({ client_id: client.client_id, redirect_uri: redirect, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 'x', ...more })}`;
  const status = async (address) => (await fetch(address, { headers: { cookie: owner.cookie }, redirect: 'manual' })).status;
  for (const bent of [{ redirect_uri: 'https://evil.example/cb' }, { redirect_uri: 'https://app.example/cb/../x' }, { code_challenge_method: 'plain' }, { code_challenge: '' }, { client_id: 'app_no' }, { resource: 'https://other.example/mcp' }]) assert.equal(await status(ask(bent)), 400, JSON.stringify(bent));
  assert.equal((await letIn(s, owner, ask(), { answer: 'deny' })).searchParams.get('error'), 'access_denied');
  const swap = async (code, more = {}) => { const r = await s.form('/oauth/token', { grant_type: 'authorization_code', client_id: client.client_id, client_secret: client.client_secret, redirect_uri: redirect, code_verifier: verifier, code, ...more }); return { status: r.status, body: await r.json() }; };
  const code = (await letIn(s, owner, ask())).searchParams.get('code');
  assert.equal((await swap(code, { code_verifier: 'wrong' })).status, 400); assert.equal((await swap(code, { client_secret: 'wrong' })).status, 401); assert.equal((await swap(code, { redirect_uri: 'https://app.example/other' })).status, 400);
  const good = await swap(code); assert.equal(good.status, 200);
  const renew = async () => { const r = await s.form('/oauth/token', { grant_type: 'refresh_token', client_id: client.client_id, client_secret: client.client_secret, refresh_token: good.body.refresh_token }); return { status: r.status, body: await r.json() }; };
  const next = await renew(); assert.equal(next.body.refresh_token, good.body.refresh_token); const mcp = await withKey(s.url, next.body.access_token); await mcp.close();
  await assert.rejects(withKey(s.url, good.body.refresh_token), 'a refresh token is not a key');
  assert.equal((await swap(code)).status, 400); await assert.rejects(withKey(s.url, next.body.access_token), 'using a code twice closes what it opened'); assert.equal((await renew()).status, 400);
  s.close();
});
