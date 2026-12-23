// A small, read-only GitLab client, for gitlab.com or your own server. The token needs only read_api.
import { ask } from './ask.js';
import { Refused } from './studio.js';

export const cleanHost = (host) => {
  const name = String(host || 'gitlab.com').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(name)) throw new Refused('The GitLab address looks like gitlab.com or gitlab.example.edu.');
  return name;
};

export function gitlab({ host, token }, base = process.env.GITLAB_API) {
  const call = (path) => ask('GitLab', `${base ?? `https://${cleanHost(host)}`}/api/v4${path}`, { headers: { 'private-token': token } });
  const at = (project) => `/projects/${encodeURIComponent(project)}`;
  return {
    me: async () => (await call('/user')).username,
    places: async () => (await call('/projects?membership=true&archived=false&order_by=last_activity_at&per_page=100')).map((p) => ({ id: p.path_with_namespace, name: p.name })),
    issues: async (project) => (await call(`${at(project)}/issues?state=all&order_by=updated_at&per_page=60`)).map((i) => ({ id: `gitlab:${project}#${i.iid}`, title: i.title, status: i.state === 'closed' ? 'done' : 'todo', url: i.web_url, from: 'gitlab' })),
    pulls: async (project) => (await call(`${at(project)}/merge_requests?state=opened&order_by=updated_at&per_page=30`)).map((m) => ({ number: m.iid, title: m.title, url: m.web_url, branch: m.source_branch })),
    async changes(project, number) {
      const files = (await call(`${at(project)}/merge_requests/${number}/diffs?per_page=10`)).filter((f) => f.diff);
      return files.length ? { name: files[0].new_path, text: files.map((f) => `# ${f.new_path}\n${f.diff}`).join('\n\n').slice(0, 20_000) } : null;
    },
    describe: async (id) => { const [project, number] = id.replace('gitlab:', '').split('#'); return ((await call(`${at(project)}/issues/${number}`)).description ?? '').slice(0, 8000); },
  };
}
