// The idea box. Unlike the rest of the mockup, this is real: ideas are kept in the
// signed-in person's private storage and follow them between devices. Until that
// storage answers, an idea is held on the device and sent on once it does.
const Ideas = (() => {
  const KEY = 'idle-hands-ideas', DRAFT = 'idle-hands-draft';
  const read = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: kept in memory only */ } };
  let held = read(KEY, []), stored = [], box = null, changed = () => {};
  const hold = (list) => { held = list; write(KEY, held); };

  async function send(idea) {
    if (!box) return;
    try {
      await box.doc(idea.id).set({ text: idea.text, made: idea.made });
      hold(held.filter((i) => i.id !== idea.id));
    } catch { /* stays held on this device and is retried on the next visit */ }
    changed();
  }
  return {
    list: () => [...held.filter((h) => !stored.some((s) => s.id === h.id)), ...stored].sort((a, b) => b.made - a.made),
    synced: (id) => stored.some((s) => s.id === id) && !held.some((h) => h.id === id),
    save(idea) { hold([...held, idea]); changed(); send(idea); },
    make: (text) => ({ id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text, made: Date.now() }),
    async remove(id) {
      hold(held.filter((i) => i.id !== id));
      const was = stored; stored = stored.filter((i) => i.id !== id); changed();
      try { await box?.doc(id).delete(); } catch { stored = was; changed(); }
    },
    draft: (v) => (v === undefined ? read(DRAFT, '') : write(DRAFT, v)),
    async connect(fn) {
      changed = fn;
      const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
      const id = await user?.id();
      if (!db || !id) return;
      box = db.collection(`data/users/${id}`);
      box.onSnapshot((snap) => { stored = snap.docs.map((d) => ({ id: d.id, text: String(d.data().text ?? ''), made: Number(d.data().made) || 0 })); changed(); }, () => { box = null; changed(); });
      for (const idea of [...held]) await send(idea);
    },
  };
})();
