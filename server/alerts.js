// Tells you in Slack, Discord or Teams that something is waiting. The message never names a project
// or a task, because it leaves your studio.
import { Refused } from './studio.js';

const KINDS = [
  ['Slack', (u) => /^hooks\.slack(-gov)?\.com$/.test(u.hostname), (text) => ({ text })],
  ['Discord', (u) => /^((ptb|canary)\.)?discord(app)?\.com$/.test(u.hostname) && u.pathname.startsWith('/api/webhooks/'), (text) => ({ content: text, allowed_mentions: { parse: [] } })],
  // Microsoft has changed the host of these addresses before, so the path is what gives them away.
  ['Teams', (u) => u.pathname.includes('/workflows/'), (text) => ({ type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', content: { type: 'AdaptiveCard', version: '1.4', body: [{ type: 'TextBlock', text, wrap: true }] } }] })],
];

export function createAlerts({ secrets, url, count, wait = 5000, post = fetch }) {
  const status = {};
  async function send({ url: to, kind }, text) {
    const res = await post(to, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify(KINDS.find(([name]) => name === kind)[2](text)) }).catch(() => null);
    if (!res?.ok) throw new Refused(`${kind} did not take the message${res ? ` (${res.status})` : ''}. Check the address.`, 502);
  }
  let timer = null, last = 0;
  return {
    status,
    async connect(address) {
      let to; try { to = new URL(String(address ?? '').trim()); } catch { to = null; }
      const kind = to?.protocol === 'https:' && !/^[\d.]+$|^\[|^localhost$/.test(to.hostname) && KINDS.find(([, fits]) => fits(to))?.[0];
      if (!kind) throw new Refused('Paste a webhook address from Slack, Discord or Teams.');
      const next = { url: to.href, kind }; await send(next, `Your studio can reach you here. ${url}`);
      delete status.error; return next;
    },
    // Several things at once become one message, and there is never more than one a minute.
    tell(text) {
      if (!secrets.alerts || timer) return;
      timer = setTimeout(async () => {
        timer = null; last = Date.now(); const n = count();
        if (!n || !secrets.alerts) return;
        try { await send(secrets.alerts, `${n > 1 ? `${n} things are waiting for you in your studio.` : text} ${url}`); delete status.error; } catch (error) { status.error = error.message; }
      }, Math.max(wait, last && last + 60_000 - Date.now()));
      timer.unref();
    },
  };
}
