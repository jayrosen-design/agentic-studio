// A small, read-only Azure DevOps client. The token needs read access to Work Items, Code, and
// Project and Team. Make it for one organization: tokens for all of them are being retired.
import { ask } from './ask.js';
import { Refused } from './studio.js';

export const cleanOrg = (org) => {
  const name = String(org ?? '').trim().replace(/^https?:\/\/dev\.azure\.com\//i, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9][a-z0-9-]{0,49}$/i.test(name)) throw new Refused('The organization is the part after dev.azure.com/ in the address.');
  return name;
};
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim();
const STATUS = { Completed: 'done', InProgress: 'doing', Resolved: 'doing', Removed: null };

export function azure({ org, token }, base = process.env.AZURE_API ?? 'https://dev.azure.com') {
  const name = cleanOrg(org), enc = encodeURIComponent, web = (project) => `https://dev.azure.com/${name}/${enc(project)}`;
  const call = (path, body) => ask('Azure DevOps', `${base}/${name}${path}${path.includes('?') ? '&' : '?'}api-version=7.1`, { body, headers: { authorization: `Basic ${Buffer.from(`:${token}`).toString('base64')}` } });
  return {
    me: async () => { await call('/_apis/projects?$top=1'); return name; },
    places: async () => (await call('/_apis/projects?$top=200')).value.map((p) => ({ id: p.name, name: p.name })),
    async issues(project) {
      const query = 'SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.ChangedDate] >= @Today - 180 ORDER BY [System.ChangedDate] DESC';
      const ids = (await call(`/${enc(project)}/_apis/wit/wiql?$top=100`, { query })).workItems.map((w) => w.id);
      if (!ids.length) return [];
      const items = (await call(`/${enc(project)}/_apis/wit/workitemsbatch`, { ids, fields: ['System.Title', 'System.State', 'System.WorkItemType'] })).value;
      // Every team names its states differently, so ask what each one stands for.
      const types = [...new Set(items.map((w) => w.fields['System.WorkItemType']))];
      const states = new Map((await Promise.all(types.map(async (type) => (await call(`/${enc(project)}/_apis/wit/workitemtypes/${enc(type)}/states`)).value.map((s) => [`${type} ${s.name}`, s.category])))).flat());
      const order = new Map(ids.map((id, i) => [id, i]));
      return items.sort((a, b) => order.get(a.id) - order.get(b.id)).map((w) => {
        const status = STATUS[states.get(`${w.fields['System.WorkItemType']} ${w.fields['System.State']}`)];
        return status === null ? null : { id: `azure#${w.id}`, title: w.fields['System.Title'], status: status ?? 'todo', url: `${web(project)}/_workitems/edit/${w.id}`, from: 'azure' };
      }).filter(Boolean);
    },
    pulls: async (project) => (await call(`/${enc(project)}/_apis/git/pullrequests?searchCriteria.status=active&$top=30`)).value.map((p) => ({ number: p.pullRequestId, title: p.title, url: `${web(project)}/_git/${enc(p.repository.name)}/pullrequest/${p.pullRequestId}`, branch: p.sourceRefName.replace('refs/heads/', '') })),
    describe: async (id) => plain((await call(`/_apis/wit/workitems/${id.replace('azure#', '')}?fields=System.Description`)).fields?.['System.Description'] ?? '').slice(0, 8000),
  };
}
