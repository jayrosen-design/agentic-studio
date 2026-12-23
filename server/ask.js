// One careful request to another service: short wait, no redirects (a key must not follow one), plain errors.
import { Refused } from './studio.js';

export async function ask(name, url, { headers, body } = {}) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(15_000), body: body && JSON.stringify(body),
    headers: { accept: 'application/json', 'user-agent': 'idle-hands-studio', ...(body && { 'content-type': 'application/json' }), ...headers },
  }).catch(() => { throw new Refused(`Could not reach ${name}.`, 502); });
  // Azure DevOps answers a wrong key with its sign-in page, as a 203 or a redirect.
  if ([203, 302, 401, 403].includes(res.status)) throw new Refused(`${name} did not accept that key, or the key may not read this.`, 502);
  if (!res.ok) throw new Refused(res.status === 404 ? `${name} cannot find that. Check the name, and what the key may read.` : `${name} answered with an error (${res.status}).`, 502);
  return res.json().catch(() => { throw new Refused(`${name} sent something that is not data.`, 502); });
}
