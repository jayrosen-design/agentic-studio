// Everything the studio remembers lives in two JSON files: studio.json, and secrets.json for
// connection keys and sign-ins. Both are readable by your user account only.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function openStore(dir) {
  mkdirSync(join(dir, 'work'), { recursive: true, mode: 0o700 });
  const file = (name) => join(dir, `${name}.json`);
  return {
    dir,
    load: (name, fallback) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : fallback),
    // Written to one side and swapped in, so a crash never leaves half a file.
    save(name, value) {
      writeFileSync(`${file(name)}.new`, JSON.stringify(value, null, 1), { mode: 0o600 });
      renameSync(`${file(name)}.new`, file(name));
    },
  };
}
