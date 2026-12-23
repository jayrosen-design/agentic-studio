// A small, read-only Linear client. A personal API key with only the Read permission is enough.
import { ask } from './ask.js';
import { Refused } from './studio.js';

const STATUS = { completed: 'done', started: 'doing', canceled: null, duplicate: null };

export function linear({ token }, base = process.env.LINEAR_API ?? 'https://api.linear.app') {
  async function call(query, variables) {
    const { data, errors } = await ask('Linear', `${base}/graphql`, { body: { query, variables }, headers: { authorization: token } });
    if (errors?.length || !data) throw new Refused('Linear refused that. Check the key and what it may read.', 502);
    return data;
  }
  return {
    me: async () => (await call('{ viewer { name } }')).viewer.name,
    places: async () => (await call('{ teams(first: 100) { nodes { key name } } }')).teams.nodes.map((t) => ({ id: t.key, name: t.name })),
    issues: async (team) => (await call('query($team: String!) { issues(first: 100, orderBy: updatedAt, filter: { team: { key: { eq: $team } } }) { nodes { identifier title url state { type } } } }', { team })).issues.nodes
      .filter((i) => STATUS[i.state.type] !== null).map((i) => ({ id: `linear:${i.identifier}`, title: i.title, status: STATUS[i.state.type] ?? 'todo', url: i.url, from: 'linear' })),
    describe: async (id) => ((await call('query($id: String!) { issue(id: $id) { description } }', { id: id.replace('linear:', '') })).issue.description ?? '').slice(0, 8000),
  };
}
