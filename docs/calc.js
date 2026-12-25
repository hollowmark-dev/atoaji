// 採点と順位の計算。画面にも保存にも触らない（node tools/check.js で点検できる）
const Calc = (() => {
  const W = [6, 2, 2];                             // 0〜10点に掛ける重み。合計は必ず整数
  const K = ['味', '値段', '量'];
  const V = ['また頼む', '別のにする', 'もう頼まない'];
  // 点に入れない、選ぶだけの記録
  const AMT = ['少ない', 'ちょうどいい', '多い'], WAIT = ['なし', '10分まで', '30分まで', '1時間まで', '1時間より長い'], COZY = ['良い', 'ふつう', 'いまいち'], BAND = ['朝', '昼', '夕方', '夜'];

  const clamp = x => Math.max(0, Math.min(10, Math.round(x * 2) / 2));
  const part = s => s.reduce((t, x, i) => t + x * W[i], 0);
  const fmt = x => x.toFixed(1);

  // db: {shops, dishes, visits, eats} それぞれ Map(id → もの)
  const newer = (a, b) => b.visit.date.localeCompare(a.visit.date) || b.visit.at - a.visit.at;

  // その品を食べた記録（新しい順）
  function history(db, dishId) {
    return [...db.eats.values()].filter(e => e.dishId === dishId && db.visits.has(e.visitId))
      .map(eat => ({ eat, visit: db.visits.get(eat.visitId) })).sort(newer);
  }

  // その店への来店（新しい順）
  function visitsOf(db, shopId) {
    return [...db.visits.values()].filter(v => v.shopId === shopId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  }
  // 1回の来店で食べた品（点の高い順）
  function eatsOf(db, visitId) {
    return [...db.eats.values()].filter(e => e.visitId === visitId).sort((a, b) => part(b.s) - part(a.s));
  }

  const byPoint = (a, b) => b.pt - a.pt || b.s[0] - a.s[0] || b.s[1] - a.s[1];   // 同点は 味 → 値段

  // メニューの順位。hidden を true にすると「もう頼まない」と「もう行かない店」も入れる
  function menuRank(db, genre, hidden = false) {
    const out = [];
    for (const dish of db.dishes.values()) {
      if (genre && dish.genre !== genre) continue;
      const shop = db.shops.get(dish.shopId); if (!shop) continue;
      const h = history(db, dish.id)[0];          // 一番新しい記録の点を使う
      if (!h) continue;
      if (!hidden && (h.eat.v === 2 || shop.never)) continue;
      out.push({ dish, shop, eat: h.eat, visit: h.visit, s: h.eat.s, pt: part(h.eat.s) });
    }
    return out.sort(byPoint);
  }
  // 店の順位: 看板（一番点の高い品）の順。平均には「もう頼まない」の品も入れる
  function shopRank(db, genre, hidden = false) {
    const m = new Map();
    for (const r of menuRank(db, genre, true)) {
      if (!hidden && r.shop.never) continue;
      if (!m.has(r.shop.id)) m.set(r.shop.id, []);
      m.get(r.shop.id).push(r);
    }
    return [...m.values()].map(l => ({ shop: l[0].shop, top: l[0], s: l[0].s, pt: l[0].pt,
      avg: l.reduce((t, r) => t + r.pt, 0) / l.length, dishes: l.length, visits: visitsOf(db, l[0].shop.id).length })).sort(byPoint);
  }
  // 次に頼むなら: その店の「また頼む」で一番点の高い品。なければ、まだ判断を付けていない品から選ぶ
  function nextOrder(db, shopId) {
    const l = menuRank(db, null, true).filter(r => r.shop.id === shopId);
    return l.find(r => r.eat.v === 0) || l.find(r => r.eat.v == null);
  }

  // 採点中の速報。同じ品の前の点は、今回の点に置き換わるので数えない
  function forecast(db, s, genre, dishId) {
    const list = menuRank(db, genre).filter(r => r.dish.id !== dishId);
    const pt = part(s);
    return { pt, place: 1 + list.filter(r => byPoint(r, { pt, s }) < 0).length, of: list.length + 1 };
  }
  // 物差し: 点がすぐ上とすぐ下の品
  function beside(db, s, genre, dishId) {
    const pt = part(s), l = menuRank(db, genre).filter(r => r.dish.id !== dishId).map(r => ({ name: r.dish.name, shop: r.shop.name, pt: r.pt }));
    return { up: l.filter(r => r.pt >= pt).pop() || null, down: l.find(r => r.pt < pt) || null };
  }

  // 前の形（味・後味・食感・量・値段の5項目、ひとことは来店ごと）を今の形に直す。元の点は s5 に残す
  const s3 = s => s.length === 5 ? [s[0] ?? 5, s[4] ?? 5, s[3] ?? 5] : s;
  function upgrade(visits, eats) {
    const E = eats.map(e => { if (e.s.length !== 5) return e; const { own, ...r } = e; return { ...r, s: s3(e.s), s5: e.s }; });
    const V2 = visits.map(v => {
      if (!('after' in v)) return v;
      const { after, a, say, tags, ...r } = v, l = E.filter(e => e.visitId === v.id);
      if (l.length && say && !l.some(e => e.say === say)) l[0].say = [l[0].say, say].filter(Boolean).join('／');
      if (l.length && tags?.length && !l.some(e => tags.every(t => e.tags.includes(t)))) l[0].tags = [...new Set([...l[0].tags, ...tags])];
      return r;
    });
    return { visits: V2, eats: E };
  }

  // 2点の距離（m）
  function meters(a, b) {
    const r = Math.PI / 180, la = (b.lat - a.lat) * r, lo = (b.lng - a.lng) * r;
    const h = Math.sin(la / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(lo / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(h));
  }
  const dist = m => m < 1000 ? Math.round(m / 10) * 10 + 'm' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + 'km';

  // 端末の時計での日付 YYYY-MM-DD
  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // 12月6日。今年でなければ年も付ける
  function day(s, now = new Date()) {
    const [y, m, d] = s.split('-').map(Number);
    return (y === now.getFullYear() ? '' : y + '年') + `${m}月${d}日`;
  }
  const bandOf = h => h < 4 ? 3 : h < 11 ? 0 : h < 15 ? 1 : h < 17 ? 2 : 3;
  // 土曜の昼
  const when = v => { const [y, m, d] = v.date.split('-').map(Number); return '日月火水木金土'[new Date(y, m - 1, d).getDay()] + '曜' + (v.band == null ? '' : 'の' + BAND[v.band]); };
  // 検索用: 全角半角・大文字小文字・ひらがなカタカナをそろえる
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s/g, '');

  // Googleマップのリンクだけを通す（それ以外は null）
  function mapUrl(t) {
    let u; try { u = new URL(t); } catch { return null; }
    const h = u.hostname, g = /^(www\.|maps\.)?google\.(com|co\.jp|jp)$/.test(h);
    return u.protocol === 'https:' && (h === 'maps.app.goo.gl' || h === 'share.google' || h === 'g.co' || (h === 'goo.gl' && u.pathname.startsWith('/maps/')) || (g && (h.startsWith('maps.') || u.pathname.startsWith('/maps')))) ? u.href : null;
  }
  // 共有で届いた文から店名とリンクを取り出す。形は決まっていないので、外れたら人が直す前提
  function parseShare(title, text, url) {
    const URLS = /https?:\/\/[^\s「」]+/g, all = [title, text, url].filter(Boolean).join('\n');
    const map = (all.match(URLS) || []).map(mapUrl).find(Boolean) || null;
    const lines = all.replace(URLS, '\n').split(/\n/).map(x => x.trim()).filter(Boolean);
    const clean = x => x.replace(/\s*[-–—|｜·]\s*Google\s*(マップ|Maps)$/i, '').replace(/\s*〒.*$/, '').replace(/\s+[·・★⭐].*$/, '').replace(/\s+\d(\.\d)?\s*[★⭐].*$/, '')
      .replace(/[\s:：]*(\+81[\s-]?|0)\d{1,4}[-\s)]\d{1,4}[-\s]\d{3,4}$/, '').trim();
    let name = lines.map(clean).find(x => x && !/^(Google\s*(マップ|Maps)|日本、?.*|[+\d\s()-]+)$/i.test(x)) || '';
    if (!name && map) { const m = new URL(map).pathname.match(/\/place\/([^/@]+)/); if (m) try { name = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim(); } catch { /* 読めない名前は空のまま */ } }
    return { name: name.slice(0, 60), map, raw: [...new Set(lines)].join(' ').slice(0, 200) };
  }

  return { mapUrl, parseShare, W, K, V, AMT, WAIT, COZY, BAND, bandOf, when, s3, upgrade, clamp, part, fmt, history, visitsOf, eatsOf, menuRank, shopRank, nextOrder, forecast, beside, meters, dist, ymd, day, norm };
})();
if (typeof module !== 'undefined') module.exports = Calc;
