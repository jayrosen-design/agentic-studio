// A small, read-only GitHub client. Use a fine-grained token limited to the repositories you want
// here, with read access to Issues and Pull requests.
import { Refused } from './studio.js';

export function github({ token }, base = process.env.GITHUB_API ?? 'https://api.github.com') {
  async function call(path) {
    const res = await fetch(base + path, {
      redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'idle-hands-studio' },
    }).catch(() => { throw new Refused('Could not reach GitHub.', 502); });
    if (res.status === 401) throw new Refused('GitHub did not accept that token.', 502);
    if (res.status === 403 || res.status === 404) throw new Refused('That token cannot see the repository, or GitHub’s limit was reached.', 502);
    if (!res.ok) throw new Refused(`GitHub answered with an error (${res.status}).`, 502);
    return res.json();
  }
  return {
    me: async () => (await call('/user')).login,
    places: async () => (await call('/user/repos?per_page=100&sort=pushed')).map((r) => ({ id: r.full_name, name: r.name })),
    issues: async (repo) => (await call(`/repos/${repo}/issues?state=all&per_page=60&sort=updated`)).filter((i) => !i.pull_request).map((i) => ({ id: `${repo}#${i.number}`, title: i.title, status: i.state === 'closed' ? 'done' : 'todo', url: i.html_url, from: 'github' })),
    pulls: async (repo) => (await call(`/repos/${repo}/pulls?state=open&per_page=30&sort=updated&direction=desc`)).map((p) => ({ number: p.number, title: p.title, url: p.html_url, branch: p.head.ref })),
    // The changed lines of a pull request, for the programmer's monitor.
    async changes(repo, number) {
      const files = (await call(`/repos/${repo}/pulls/${number}/files?per_page=10`)).filter((f) => f.patch);
      return files.length ? { name: files[0].filename, text: files.map((f) => `# ${f.filename}\n${f.patch}`).join('\n\n').slice(0, 20_000) } : null;
    },
    describe: async (id) => { const [repo, number] = id.split('#'); return ((await call(`/repos/${repo}/issues/${number}`)).body ?? '').slice(0, 8000); },
  };
}
