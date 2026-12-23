// A small, read-only Trello client. Trello has no "done", so the name of a card's list decides.
import { ask } from './ask.js';

const statusOf = (card, list) => (card.dueComplete || /\b(done|completed?|finished|shipped|released|closed)\b/i.test(list) ? 'done' : /\b(doing|progress|review|testing|building)\b/i.test(list) ? 'doing' : 'todo');

export function trello({ key, token }, base = process.env.TRELLO_API ?? 'https://api.trello.com') {
  const call = (path) => ask('Trello', `${base}/1${path}`, { headers: { authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"` } });
  return {
    me: async () => (await call('/members/me?fields=username')).username,
    places: async () => (await call('/members/me/boards?filter=open&fields=name,shortLink')).map((b) => ({ id: b.shortLink, name: b.name })),
    async issues(board) {
      const [lists, cards] = await Promise.all([call(`/boards/${board}/lists?fields=name`), call(`/boards/${board}/cards?fields=name,shortLink,shortUrl,idList,dueComplete`)]);
      const named = new Map(lists.map((l) => [l.id, l.name]));
      return cards.slice(0, 200).map((c) => ({ id: `trello:${c.shortLink}`, title: c.name, status: statusOf(c, named.get(c.idList) ?? ''), url: c.shortUrl, from: 'trello' }));
    },
    describe: async (id) => ((await call(`/cards/${id.replace('trello:', '')}?fields=desc`)).desc ?? '').slice(0, 8000),
  };
}
