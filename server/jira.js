// A small Jira Cloud client. It reads projects and issues, and moves an issue only when the owner
// has switched that on. Keys come from https://id.atlassian.com/manage-profile/security/api-tokens
import { Refused } from './studio.js';

const words = (node) => (!node ? '' : node.type === 'text' ? node.text : (node.content ?? []).map(words).join(['paragraph', 'heading', 'listItem', 'codeBlock'].includes(node.type) ? '' : node.type === 'doc' || /List$/.test(node.type) ? '\n' : ' '));
export const cleanSite = (site) => {
  const host = String(site ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9][a-z0-9-]*\.atlassian\.net$/.test(host)) throw new Refused('The Jira address looks like yourname.atlassian.net.');
  return host;
};

export function jira({ site, email, token }, base = process.env.JIRA_API) {
  const root = base ?? `https://${cleanSite(site)}`;
  async function call(path, body) {
    const res = await fetch(root + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000), body: body && JSON.stringify(body),
      headers: { authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`, accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
    }).catch(() => { throw new Refused('Could not reach Jira.', 502); });
    if (res.status === 401 || res.status === 403) throw new Refused('Jira did not accept that email and token.', 502);
    if (!res.ok) throw new Refused(`Jira answered with an error (${res.status}).`, 502);
    return res.status === 204 ? null : res.json();
  }
  return {
    me: async () => { await call('/rest/api/3/myself'); return `${email} at ${site}`; },
    places: async () => (await call('/rest/api/3/project/search?maxResults=100&orderBy=name')).values.map(({ key, name }) => ({ id: key, name })),
    async issues(key) {
      const { issues } = await call('/rest/api/3/search/jql', { jql: `project = "${key}" AND (statusCategory != Done OR updated >= -30d) ORDER BY updated DESC`, fields: ['summary', 'status'], maxResults: 100 });
      return issues.map((i) => ({ id: i.key, title: i.fields.summary, status: { done: 'done', indeterminate: 'doing' }[i.fields.status.statusCategory.key] ?? 'todo', url: `https://${site}/browse/${i.key}`, from: 'jira' }));
    },
    describe: async (id) => words((await call(`/rest/api/3/issue/${encodeURIComponent(id)}?fields=description`)).fields.description).slice(0, 8000),
    async move(id, category) {
      const { transitions } = await call(`/rest/api/3/issue/${encodeURIComponent(id)}/transitions`), to = transitions.find((t) => t.to.statusCategory.key === category);
      if (to) await call(`/rest/api/3/issue/${encodeURIComponent(id)}/transitions`, { transition: { id: to.id } });
    },
  };
}
