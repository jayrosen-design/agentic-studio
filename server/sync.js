// Brings tasks in from every connected tool, and puts pull request changes on the monitors.
import { CONNECTORS } from './connectors.js';

export function createSync({ studio, secrets, now = Date.now }) {
  const { state } = studio, status = Object.fromEntries(Object.keys(CONNECTORS).map((id) => [id, {}]));
  // "ABC-1" from "linear:ABC-1", "#7" from "me/map#7". Azure DevOps tasks are also written AB#7.
  const mentions = (pull, job) => pull.url === job.link || new RegExp(`(^|[^\\w]${job.task.startsWith('azure#') ? '|AB' : ''})${job.task.replace(/^.*#/, '#').replace(/^\w+:/, '').replace(/[^\w]/g, '\\$&')}($|[^\\w])`, 'i').test(`${pull.title} ${pull.branch}`);
  const connected = (project, from) => Boolean(secrets[from] && project?.[CONNECTORS[from].field]);
  // Tasks and pull requests leave with the connection, or with the project's place in that tool.
  function tidy() {
    const project = new Map(state.projects.map((p) => [p.id, p]));
    state.tasks = state.tasks.filter((t) => t.from === 'studio' || connected(project.get(t.project), t.from));
    state.projects.forEach((p) => { if (p.pulls) p.pulls = p.pulls.filter((q) => connected(p, q.from ?? 'github')); });
  }
  async function read(id, tool) {
    const client = tool.open(secrets[id]), found = [];
    for (const p of state.projects.filter((q) => q[tool.field])) {
      const [tasks, pulls] = await Promise.all([client.issues(p[tool.field]), client.pulls?.(p[tool.field])]);
      found.push({ project: p.id, tasks, pulls: pulls?.map((q) => ({ ...q, from: id })) });
      for (const job of state.jobs.filter((q) => q.project === p.id && ['working', 'returned', 'submitted'].includes(q.state))) {
        const match = pulls?.find((q) => mentions(q, job));
        if (match) {
          job.link ??= match.url;
          // What the agent chose to show wins over the raw changes.
          if (client.changes && (!job.work || job.work.from)) { const changes = await client.changes(p[tool.field], match.number); if (changes) job.work = { type: 'code', ...changes, from: id, at: now() }; }
        }
      }
    }
    return found;
  }
  let running = null;
  async function run() {
    const before = JSON.stringify([state.tasks, state.projects, state.jobs.map((q) => q.work?.text)]);
    await Promise.all(Object.entries(CONNECTORS).filter(([id]) => secrets[id]).map(async ([id, tool]) => {
      try {
        (await read(id, tool)).forEach(({ project, tasks, pulls }) => {
          const p = state.projects.find((q) => q.id === project); if (!p) return;
          state.tasks = [...state.tasks.filter((t) => t.project !== project || t.from !== id), ...tasks.map((t) => ({ ...t, project }))];
          if (pulls) p.pulls = [...(p.pulls ?? []).filter((q) => (q.from ?? 'github') !== id), ...pulls];
        });
        status[id] = { at: now() };
      } catch (error) { if (status[id].error !== error.message) studio.changed(); status[id] = { ...status[id], error: error.message }; }
    }));
    tidy();
    if (before !== JSON.stringify([state.tasks, state.projects, state.jobs.map((q) => q.work?.text)])) studio.changed();
  }
  return {
    status, tidy,
    // One run at a time. A second caller waits for the one already going.
    now() { running ??= run().finally(() => { running = null; }); return running; },
    describe: (task) => (secrets[task.from] ? CONNECTORS[task.from].open(secrets[task.from]).describe(task.id) : ''),
    async move(task, category) { if (state.moveJira && secrets.jira && task?.from === 'jira') await CONNECTORS.jira.open(secrets.jira).move(task.id, category); },
  };
}
