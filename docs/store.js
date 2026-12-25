// 記録の保存（端末の IndexedDB）。同期を足すときは、このファイルの write と load を差し替える
const Store = (() => {
  const T = ['shops', 'dishes', 'visits', 'eats'];
  const mem = { shops: new Map(), dishes: new Map(), visits: new Map(), eats: new Map() };
  let idb;
  const done = tx => new Promise((ok, ng) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => ng(tx.error || new Error('保存できませんでした')); });
  const got = rq => new Promise((ok, ng) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => ng(rq.error); });

  async function open(name) {
    const rq = indexedDB.open(name, 1);
    rq.onupgradeneeded = () => { for (const t of [...T, 'photos']) rq.result.createObjectStore(t, { keyPath: 'id' }); };
    idb = await got(rq);
    idb.onversionchange = () => idb.close();
    await load();
    // 前の形の記録があれば、今の形に直す
    const v = [...mem.visits.values()], e = [...mem.eats.values()], n = Calc.upgrade(v, e);
    const ops = [...n.visits.filter((x, i) => x !== v[i]).map(x => ['visits', 'put', x]), ...n.eats.filter((x, i) => x !== e[i]).map(x => ['eats', 'put', x])];
    if (ops.length) await write(ops);
  }
  async function load() {
    const tx = idb.transaction(T), all = await Promise.all(T.map(t => got(tx.objectStore(t).getAll())));
    T.forEach((t, i) => { mem[t].clear(); for (const x of all[i]) mem[t].set(x.id, x); });
  }
  // ops: [['shops','put',もの], ['eats','del',id], …] をまとめて保存する。途中で失敗したら全部取り消し
  async function write(ops) {
    const tx = idb.transaction([...new Set(ops.map(o => o[0]))], 'readwrite'), end = done(tx);
    for (const [t, op, x] of ops) op === 'put' ? tx.objectStore(t).put(x) : tx.objectStore(t).delete(x);
    await end;
    for (const [t, op, x] of ops) if (mem[t]) op === 'put' ? mem[t].set(x.id, x) : mem[t].delete(x);
  }
  const photo = id => got(idb.transaction('photos').objectStore('photos').get(id)).then(p => p?.blob);
  const photoIds = () => got(idb.transaction('photos').objectStore('photos').getAllKeys());

  // 控え
  const toUrl = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ng(r.error); r.readAsDataURL(b); });
  async function dump() {
    const out = { app: 'atoaji', v: 2, at: new Date().toISOString() };
    for (const t of T) out[t] = [...mem[t].values()];
    out.photos = [];
    for (const id of await photoIds()) { const b = await photo(id); if (b) out.photos.push({ id, data: await toUrl(b) }); }
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  }
  // 中身を確かめてから、同じ id は上書き、無いものは追加する
  async function restore(text) {
    let j; try { j = JSON.parse(text); } catch { throw new Error('控えのファイルとして読めません'); }
    if (j?.app !== 'atoaji' || ![1, 2].includes(j.v) || !T.every(t => Array.isArray(j[t]))) throw new Error('あとあじ帳の控えではありません');
    const str = x => typeof x === 'string', num = x => typeof x === 'number' && x >= 0 && x <= 10, one = (x, n) => x == null || (Number.isInteger(x) && x >= 0 && x < n);
    const has = { shops: new Set([...mem.shops.keys(), ...j.shops.map(x => x?.id)]), dishes: new Set([...mem.dishes.keys(), ...j.dishes.map(x => x?.id)]), visits: new Set([...mem.visits.keys(), ...j.visits.map(x => x?.id)]) };
    const ok = T.every(t => j[t].every(x => x && str(x.id)))
      && j.shops.every(x => str(x.name) && str(x.genre))
      && j.dishes.every(x => str(x.name) && str(x.genre) && has.shops.has(x.shopId))
      && j.visits.every(x => /^\d{4}-\d\d-\d\d$/.test(x.date) && typeof x.at === 'number' && (x.tags == null || (Array.isArray(x.tags) && x.tags.every(str))) && (x.say == null || str(x.say)) && one(x.wait, 5) && one(x.cozy, 3) && one(x.band, 4) && has.shops.has(x.shopId))
      && j.eats.every(x => Array.isArray(x.s) && (x.s.length === 3 ? x.s.every(num) : x.s.length === 5 && x.s.every(n => n == null || num(n))) && Array.isArray(x.tags) && x.tags.every(str) && str(x.say) && one(x.v, 3) && one(x.amt, 3) && has.visits.has(x.visitId) && has.dishes.has(x.dishId));
    if (!ok) throw new Error('控えの中身が壊れています。何も変えていません');
    Object.assign(j, Calc.upgrade(j.visits, j.eats));
    const ops = T.flatMap(t => j[t].map(x => [t, 'put', x]));
    for (const p of j.photos || []) if (str(p?.id) && /^data:image\/(jpeg|png|webp);base64,/.test(p.data)) ops.push(['photos', 'put', { id: p.id, blob: await fetch(p.data).then(r => r.blob()) }]);
    if (ops.length) await write(ops);
    return j.visits.length;
  }
  return { mem, open, write, photo, photoIds, dump, restore };
})();
