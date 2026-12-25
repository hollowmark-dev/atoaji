'use strict';
{
const C = Calc, db = Store.mem, $ = s => document.querySelector(s), app = $('#app');
const DEMO = new URLSearchParams(location.search).has('demo'), NAME = DEMO ? 'atoaji-demo' : 'atoaji';
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(NAME + '.' + k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { v == null ? localStorage.removeItem(NAME + '.' + k) : localStorage.setItem(NAME + '.' + k, JSON.stringify(v)); } catch { /* 保存できなくても画面は動かす */ } };
const GENRES = ['ラーメン', '定食', 'カレー', '寿司', '焼肉', '中華', 'そば・うどん', 'イタリアン', '居酒屋', 'カフェ'];
const DGENRES = [...GENRES, '一品・サイド', '丼もの', '甘いもの'];      // 品だけに出すジャンル
const TAGS = ['すっきり', '余韻が良い', '脂が残る', '塩気が残る', 'のどが渇く', '胃が重い', 'においが残る', '辛さが残る'];
const NEAR = 150;

const P = Object.assign({ geo: null, note: null, here: false, sort: 'new', tags: [], backup: null }, read('pref', {}));
const pref = o => { Object.assign(P, o); keep('pref', P); };
let pos = null, q = '';
let R = read('draft', null);        // 記録の書きかけ
let F = null;                       // 後味の書きかけ
let inc = read('share', null);      // 共有で届いて、まだ使っていない店
const K = { g: null, m: 0, all: false };   // 順位の表示

/* ---------- 部品 ---------- */
const go = h => { location.hash = '#/' + h; };
const swap = h => { location.replace('#/' + h); };
let tt; const toast = t => { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', 3500); };
const vd = v => v == null ? '' : `<span class="v v${v}">${C.V[v]}</span>`;
const tags = t => t?.length ? `<div class="tags">${t.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : '';
const two = s => { const b = (x, k) => x == null ? '<div class="no"></div>' : `<div><i style="width:${x * 10}%"></i></div>`;
  return `<span class="two" role="img" aria-label="味${s[0] ?? 'なし'}、後味${s[1] ?? 'まだ'}">${b(s[0])}${b(s[1])}</span>`; };
const pt = s => C.full(s) ? C.fmt(C.part(s)) : '—';
const LG = '<div class="lg" aria-hidden="true"><span><i></i>味</span><span><i></i>後味</span></div>';
const hd = (t, r = '') => `<header class="hd"><h1>${esc(t)}</h1><span>${r}</span></header>`;
const back = (h, t) => `<a class="back" href="#/${h}">${esc(t)}</a>`;
const pic = id => id ? `<img class="shot" data-ph="${esc(id)}" alt="料理の写真">` : '';
const dishN = e => db.dishes.get(e.dishId)?.name ?? '（消した品）';
const shopD = s => pos && s.lat != null ? C.meters(pos, s) : Infinity;
const allTags = () => [...new Set([...TAGS, ...P.tags])];
function genres() {
  const n = new Map(); for (const d of db.dishes.values()) n.set(d.genre, (n.get(d.genre) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const since = v => { if (v.date !== C.ymd()) return C.day(v.date); const m = Math.max(0, Math.floor((Date.now() - v.at) / 60000)); return m < 1 ? 'たったいま' : m < 60 ? `${m}分前` : `${Math.floor(m / 60)}時間前`; };
// 前回食べた品をひとことで
const lastSay = v => { const l = C.eatsOf(db, v.id); return v.say || l.find(e => e.say)?.say || ''; };

/* ---------- インストール ---------- */
// Chrome が「入れられる」と知らせてきたときだけボタンを出す
let inst = null;
const isApp = () => matchMedia('(display-mode: standalone)').matches;
const redraw = () => { if (/^#?\/?$|^#\/set$/.test(location.hash) && !$('#dlg').open && !document.activeElement?.matches('input')) render(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; redraw(); });
addEventListener('appinstalled', () => { inst = null; toast('入りました。アプリの一覧から開けます'); redraw(); });
const instBtn = () => inst && !isApp() ? '<button class="sub" data-do="install">アプリをインストールする</button>' : '';

/* ---------- 店の一覧（最初の画面） ---------- */
function shopRow(s) {
  const v = C.visitsOf(db, s.id)[0], e = v && C.eatsOf(db, v.id)[0], d = shopD(s);
  const sub = [d < Infinity ? C.dist(d) : v ? C.day(v.date) : '', e ? '前回 ' + dishN(e) : '記録なし'].filter(Boolean).join('・');
  return `<li><a class="ln ${s.never ? 'off' : ''}" href="#/shop/${esc(s.id)}"><span><b>${esc(s.name)}</b><small>${esc(sub)}</small>${s.never ? '<span class="v v2">もう行かない</span>' : ''}</span>${e ? two(e.s) + `<span class="num">${pt(e.s)}</span>` : '<span></span><span></span>'}</a></li>`;
}
function shopList() {
  const last = new Map(); for (const v of db.visits.values()) { const k = v.date + String(v.at).padStart(15, '0'); if (k > (last.get(v.shopId) || '')) last.set(v.shopId, k); }
  const n = C.norm(q), hit = s => !n || C.norm(s.name + s.genre).includes(n) || [...db.dishes.values()].some(d => d.shopId === s.id && C.norm(d.name).includes(n));
  const near = P.sort === 'near' && pos;
  const l = [...db.shops.values()].filter(hit).sort((a, b) => (near ? shopD(a) - shopD(b) || 0 : 0) || (last.get(b.id) || '').localeCompare(last.get(a.id) || ''));
  return l.length ? LG + `<ul>${l.map(shopRow).join('')}</ul>` : `<p class="empty">「${esc(q)}」に合う店はありません</p>`;
}
function here() {
  if (!pos) return '';
  const s = [...db.shops.values()].filter(s => shopD(s) <= NEAR).sort((a, b) => shopD(a) - shopD(b))[0]; if (!s) return '';
  const v = C.visitsOf(db, s.id)[0], nx = C.nextOrder(db, s.id), l = v ? C.eatsOf(db, v.id) : [];
  return `<a class="here" href="#/shop/${esc(s.id)}"><small>いま近くにいる店・${C.dist(shopD(s))}</small><h2>${esc(s.name)}</h2>${s.never ? '<p class="say">もう行かないと決めた店</p>' : ''}
  ${v ? `${lastSay(v) ? `<p class="say">${esc(lastSay(v))}</p>` : ''}<p>前回 ${C.day(v.date)}　${l.map(e => esc(dishN(e)) + ' ' + pt(e.s)).join('、')}</p>` : ''}
  ${nx ? `<div class="nx"><span><small style="color:#444">次に頼むなら</small><b>${esc(nx.dish.name)}</b></span><span class="num">${C.fmt(nx.pt)}</span></div>` : ''}</a>`;
}
function home() {
  const yet = [...db.visits.values()].filter(v => v.after === 'yet').sort((a, b) => b.at - a.at);
  const old = db.visits.size >= 5 && (!P.backup || Date.now() - P.backup > 30 * 864e5);
  if (!db.shops.size) return hd('あとあじ帳') + `<div class="empty"><p style="font-size:19px;font-weight:700">まだ記録がありません</p><p style="margin:10px 0 22px">食べたら「記録する」を押してください。店の名前と品の名前を入れて、つまみを5本動かすだけです。</p><a class="big" href="#/rec/shop">最初の1品を記録する</a><div style="margin-top:8px">${instBtn()}</div><p style="margin-top:22px"><a href="#/set">前に取った控えを読み込む</a></p></div>`;
  return hd('あとあじ帳', DEMO ? '見本の記録' : C.day(C.ymd()))
    + (inc ? `<div class="wait"><span><b>マップから届いた店</b><small>${esc(inc.name || inc.raw)}</small></span><button class="txt" data-do="noShare">消す</button><button class="txt" data-do="useShare">記録する</button></div>` : '')
    + yet.map(v => `<a class="wait" href="#/after/${esc(v.id)}"><span><b>後味がまだ</b><small>${esc(db.shops.get(v.shopId)?.name)}　${esc(C.eatsOf(db, v.id).map(dishN).join('、'))}（${since(v)}）</small></span><b>入れる</b></a>`).join('')
    + (old ? '<a class="wait" href="#/set" style="background:#fff"><span><b>控えを取りませんか</b><small>記録はこのスマホの中だけにあります</small></span><b>設定へ</b></a>' : '')
    + `<div id="here">${here()}</div><div class="pad" style="padding-bottom:0"><input type="search" id="q" value="${esc(q)}" placeholder="店・品・ジャンルで探す" aria-label="店・品・ジャンルで探す"></div>
  <div class="bar chips"><button data-do="sort" data-v="new" aria-pressed="${P.sort === 'new'}" class="${P.sort === 'new' ? 'on' : ''}">最近の順</button><button data-do="sort" data-v="near" aria-pressed="${P.sort === 'near'}" class="${P.sort === 'near' ? 'on' : ''}">近い順</button></div><div id="list">${shopList()}</div>`;
}

/* ---------- 店 ---------- */
function eatBlock(e, say = true) {
  return `<li><a class="ln" href="#/dish/${esc(e.dishId)}"><span><b>${esc(dishN(e))}</b>${say && e.say ? `<small>${esc(e.say)}</small>` : ''}${vd(e.v)}</span>${two(e.s)}<span class="num">${pt(e.s)}</span></a></li>`;
}
function shop(id) {
  const s = db.shops.get(id); if (!s) return gone();
  const vs = C.visitsOf(db, id), v = vs[0], nx = C.nextOrder(db, id);
  const ds = [...db.dishes.values()].filter(d => d.shopId === id).map(d => { const h = C.history(db, d.id); return { d, h, b: C.settled(h) || h[0] }; }).filter(x => x.b).sort((a, b) => C.part(b.b.eat.s) - C.part(a.b.eat.s));
  const pts = ds.filter(x => C.full(x.b.eat.s)).map(x => C.part(x.b.eat.s));
  return back('', '店の一覧') + hd(s.name, `${vs.length}回${pts.length ? '・平均' + C.fmt(pts.reduce((a, b) => a + b, 0) / pts.length) : ''}`)
    + (s.never ? '<p class="never">もう行かないと決めた店</p>' : '')
    + (nx ? `<a class="nx bd" href="#/dish/${esc(nx.dish.id)}"><span><small>次に頼むなら</small><b>${esc(nx.dish.name)}</b></span><span class="num">${C.fmt(nx.pt)}</span></a>` : '')
    + (v ? `<h2>前回 ${C.day(v.date)}</h2>${v.say || v.tags.length ? `<div class="pad">${v.say ? `<p class="say">${esc(v.say)}</p>` : ''}${tags(v.tags)}</div>` : ''}${v.after === 'yet' ? `<a class="wait" href="#/after/${esc(v.id)}"><b>後味がまだ</b><b>入れる</b></a>` : ''}<ul>${C.eatsOf(db, v.id).map(e => eatBlock(e, e.own)).join('')}</ul>` : '')
    + `<div class="pad"><button class="big" data-do="recAt" data-v="${esc(id)}">この店の記録を付ける</button></div>`
    + (ds.length ? `<h2>食べた品 <span>${ds.length}品</span></h2>${LG}<ul>${ds.map(x => eatBlock(x.b.eat)).join('')}</ul>` : '')
    + (s.memo ? `<h2>メモ</h2><p class="pad" style="white-space:pre-wrap">${esc(s.memo)}</p>` : '')
    + (vs.length ? `<h2>行った日</h2><ul>${vs.map(x => `<li><a class="ln" style="grid-template-columns:minmax(0,1fr)" href="#/visit/${esc(x.id)}"><span>${C.day(x.date)}<small>${esc(C.eatsOf(db, x.id).map(dishN).join('、'))}</small></span></a></li>`).join('')}</ul>` : '')
    + `<div class="pad" style="display:grid;gap:8px"><a class="sub" href="${esc(C.mapUrl(s.map) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.name))}" target="_blank" rel="noopener noreferrer">Googleマップで${C.mapUrl(s.map) ? '開く' : '探す'}</a><button class="sub" data-do="editShop" data-v="${esc(id)}">店の名前・場所・メモを直す</button></div>`;
}

/* ---------- 品 ---------- */
const five = s => `<div class="five">${C.K.map((k, i) => `<div><span>${k}</span><span><i style="width:${(s[i] ?? 0) * 10}%"></i></span><span class="num">${s[i] == null ? '—' : C.fmt(s[i])}</span></div>`).join('')}</div>`;
function dish(id) {
  const d = db.dishes.get(id); if (!d) return gone();
  const s = db.shops.get(d.shopId), h = C.history(db, id), b = C.settled(h) || h[0]; if (!b) return gone();
  const rk = C.menuRank(db, d.genre), n = rk.findIndex(r => r.dish.id === id) + 1, e = b.eat;
  return back('shop/' + esc(s.id), s.name) + hd(d.name, esc(d.genre))
    + `<div class="tot"><span class="num">${pt(e.s)}</span><b>${n ? `${esc(d.genre)} ${n}位／${rk.length}品` : e.v === 2 || s.never ? '順位から外しています' : '後味がまだなので順位なし'}</b></div>${five(e.s)}
  <div class="pad">${e.say ? `<p class="say">${esc(e.say)}</p>` : ''}${tags(e.tags)}<div class="vd" role="group" aria-label="次の判断">${C.V.map((t, i) => `<button data-do="verdict" data-v="${esc(e.id)}|${i}" class="${e.v === i ? 'on' : ''}" aria-pressed="${e.v === i}">${t}</button>`).join('')}</div>${pic(e.photoId)}</div>
  <h2>食べた日</h2><ul>${h.map(x => `<li><a class="ln" href="#/visit/${esc(x.visit.id)}"><span>${C.day(x.visit.date)}<small>${x.eat.price ? x.eat.price.toLocaleString() + '円' : ''}</small></span>${two(x.eat.s)}<span class="num">${pt(x.eat.s)}</span></a></li>`).join('')}</ul>
  <div class="pad"><button class="sub" data-do="editDish" data-v="${esc(id)}">品の名前・ジャンルを直す</button></div>`;
}

/* ---------- 来店 ---------- */
function visit(id) {
  const v = db.visits.get(id); if (!v) return gone();
  const s = db.shops.get(v.shopId);
  return back('shop/' + esc(s.id), s.name) + hd(C.day(v.date), esc(s.name))
    + (v.after === 'yet' ? `<a class="wait" href="#/after/${esc(id)}"><b>後味がまだ</b><b>入れる</b></a>` : v.after === 'skip' ? '<p class="pad">後味は飛ばしました。この日の点は順位に入りません。</p>' : '')
    + (v.say || v.tags.length ? `<div class="pad">${v.say ? `<p class="say">${esc(v.say)}</p>` : ''}${tags(v.tags)}</div>` : '')
    + C.eatsOf(db, id).map(e => `<section class="it" style="padding-inline:0"><h3 style="padding:0 16px"><a href="#/dish/${esc(e.dishId)}">${esc(dishN(e))}</a><span class="num" style="font-size:30px">${pt(e.s)}</span></h3>${five(e.s)}<div class="pad" style="padding-top:0">${vd(e.v)} ${e.price ? e.price.toLocaleString() + '円' : ''}${e.own ? `${e.say ? `<p>${esc(e.say)}</p>` : ''}${tags(e.tags)}` : ''}${pic(e.photoId)}</div></section>`).join('')
    + `<div class="pad" style="display:grid;gap:8px"><div class="two-b"><button class="sub" data-do="editVisit" data-v="${esc(id)}">点・日付を直す</button><a class="sub" href="#/after/${esc(id)}">後味を${v.after === 'done' ? '直す' : '入れる'}</a></div><button class="sub danger" data-do="delVisit" data-v="${esc(id)}">この日の記録を消す</button></div>`;
}
const gone = () => hd('見つかりません') + `<div class="empty"><p>この記録は消えています。</p><p style="margin-top:16px"><a href="#/">店の一覧へ</a></p></div>`;

/* ---------- 記録する ---------- */
const saveR = () => keep('draft', R);
const newR = o => { R = { shopId: null, shop: null, date: C.ymd(), visitId: null, eats: [], cur: 0, at: Date.now(), here: P.here, pos: null, ...o }; saveR(); };
const blank = o => ({ id: uid(), dishId: null, name: '', genre: '', s: [5, null, 5, 5, 5], price: null, photoId: null, ...o });
// どちらかの名前がもう一方を含む（「ひなた」と「麺処ひなた」）
const alike = (a, b) => { a = C.norm(a); b = C.norm(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
const rShop = () => R.shopId ? db.shops.get(R.shopId) : R.shop;
function chooseList() {
  const n = C.norm(R.q || ''), l = [...db.shops.values()].filter(s => !n || alike(s.name, n))
    .sort((a, b) => (shopD(a) - shopD(b)) || (C.visitsOf(db, b.id)[0]?.at || 0) - (C.visitsOf(db, a.id)[0]?.at || 0)).slice(0, 30);
  return l.length ? `<h2>${n ? '記録のある店' : pos ? '近い店' : '最近の店'}</h2><ul>${l.map(s => `<li><button class="ln" style="grid-template-columns:minmax(0,1fr) auto" data-do="pickShop" data-v="${esc(s.id)}"><span><b>${esc(s.name)}</b><small>${esc(s.genre)}</small></span><span>${shopD(s) < Infinity ? C.dist(shopD(s)) : ''}</span></button></li>`).join('')}</ul>` : '';
}
const gChips = (cur, act, list = GENRES) => `<div class="chips" style="margin-top:6px">${[...new Set([...genres(), ...list])].map(g => `<button type="button" data-do="${act}" data-v="${esc(g)}" class="${g === cur ? 'on' : ''}" aria-pressed="${g === cur}">${esc(g)}</button>`).join('')}</div>`;
function recShop() {
  if (!R) newR();
  if (R.eats.length && rShop()) return hd('書きかけがあります') + `<div class="pad"><p class="say">${esc(rShop().name)}</p><p>${C.day(R.date)}　${esc(R.eats.map(e => e.name).join('、'))}</p><p style="margin:8px 0 18px">${R.visitId ? '前の記録を直している途中です。捨てても、元の記録は残ります。' : 'まだ保存していません。'}${inc ? `<br>捨てると、マップから届いた「${esc(inc.name || inc.raw)}」の記録を始めます。` : ''}</p><a class="big" href="#/rec/score">続きを書く</a><button class="sub" style="margin-top:8px" data-do="dropR">捨てて新しく記録する</button></div>`;
  return hd('どの店で食べた？') + `<div class="pad"><label class="fld" for="rq" style="margin:0">店の名前</label><input type="text" id="rq" value="${esc(R.q || '')}" maxlength="60" autocomplete="off" enterkeyhint="done">${R.raw && R.raw !== R.q ? `<p style="margin-top:6px"><small>届いた文: ${esc(R.raw)}</small></p>` : R.map ? '' : '<p style="margin-top:6px"><small>Googleマップの「共有」で、あとあじ帳を選んでも入ります。</small></p>'}<div id="newS">${newShop()}</div></div><div id="rl">${chooseList()}</div>`;
}
function newShop() {
  const n = (R.q || '').trim(); if (!n) return '';
  return `<p class="fld">ジャンル</p>${gChips(R.ng, 'ng')}<input type="text" id="ngt" placeholder="ほかのジャンル" aria-label="ほかのジャンル" value="${esc(R.ngt || '')}" maxlength="20">
  <button class="big" data-do="makeShop" style="margin-top:12px">「${esc(n)}」を新しい店にする</button>`;
}
function recDish() {
  const s = R && rShop(); if (!s) return swap('rec/shop'), '';
  const used = new Set(R.eats.map(e => e.dishId).filter(Boolean));
  const ds = R.shopId ? [...db.dishes.values()].filter(d => d.shopId === R.shopId && !used.has(d.id)).map(d => ({ d, h: C.history(db, d.id) })).filter(x => x.h.length).sort((a, b) => b.h[0].visit.at - a.h[0].visit.at) : [];
  return back(R.eats.length ? 'rec/score' : 'rec/shop', R.eats.length ? '採点に戻る' : '店を選び直す') + hd('なにを食べた？', esc(s.name))
    + (ds.length ? `<h2 style="padding-top:12px">前に食べた品</h2><ul>${ds.map(({ d, h }) => `<li><button class="ln" data-do="pickDish" data-v="${esc(d.id)}"><span><b>${esc(d.name)}</b>${h[0].eat.say ? `<small>${esc(h[0].eat.say)}</small>` : ''}${vd(h[0].eat.v)}</span>${two(h[0].eat.s)}<span class="num">${pt(h[0].eat.s)}</span></button></li>`).join('')}</ul>` : '')
    + `<div class="pad"><label class="fld" for="dn" style="margin-top:4px">${ds.length ? '新しい品の名前' : '品の名前'}</label><input type="text" id="dn" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(R.dn || '')}"><p class="fld">ジャンル <small>順位はこの単位で付きます</small></p>${gChips(R.dgt ? '' : R.dg || s.genre, 'dg', DGENRES)}<input type="text" id="dgt" placeholder="ほかのジャンル（例: 餃子）" aria-label="ほかのジャンル" value="${esc(R.dgt || '')}" maxlength="20"><button class="big" data-do="makeDish" style="margin-top:16px">この品を採点する</button></div>`;
}
// まだ場所を覚えていない店を、その場で記録しているときだけ聞く（家であとから付けると、家の場所になるため）
const askPos = () => !R.visitId && rShop()?.lat == null && R.date === C.ymd() && Date.now() - (R.at || 0) < 72e5;
let job = null, jobR = null;        // 場所を調べている途中と、その相手の記録
function findPos() {
  const me = R; if (me === jobR || me.pos) return; jobR = me;
  const j = job = herePos().then(p => { if (job === j) job = null; if (R === me) { if (p) { R.pos = p; saveR(); } if ($('#nhs')) $('#nhs').textContent = p ? '分かりました' : '調べられませんでした'; } return p; });
}
const fader = (id, i, x, was = null) => `<div class="fd ${i === 1 ? 'af' : ''} ${x == null ? 'no' : ''}" data-f="${id}"><span class="k"><span>${C.K[i].replace('・', '・<br>')}</span></span><span class="num">${x == null ? '—' : C.fmt(x)}</span><button data-do="nud" data-v="${id}|0.5" aria-label="${C.K[i]}を0.5上げる">＋</button><div class="tr" role="slider" tabindex="0" aria-label="${C.K[i]}" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${x ?? 5}" aria-valuetext="${x == null ? 'あとで' : C.fmt(x) + ' ' + C.word(x)}"><i style="height:${(x ?? 5) * 10}%"></i>${was == null ? '' : `<u style="bottom:${was * 10}%" title="前回 ${C.fmt(was)}"></u>`}</div><button data-do="nud" data-v="${id}|-0.5" aria-label="${C.K[i]}を0.5下げる">−</button><small>${C.W[i] * 10}点分</small></div>`;
function sumR() {
  const e = R.eats[R.cur], f = C.forecast(db, e.s, e.genre, e.dishId);
  return `<span><b class="num">${C.fmt(f.pt)}</b> ${f.max === 100 ? '点' : '／70点'}</span><b>${f.max === 70 && f.hi !== f.lo ? '後味しだいで<br>' : ''}${esc(e.genre)} ${f.hi === f.lo ? f.hi : f.hi + '〜' + f.lo}位</b>`;
}
// 点がすぐ上とすぐ下の品
function besideR() {
  const e = R.eats[R.cur], b = C.beside(db, e.s, e.genre, e.dishId), f = (t, x) => x ? `<span><small>${t}</small><b>${esc(x.name)}</b><small>${esc(x.shop)}</small><em class="num">${C.fmt(x.pt)}</em></span>` : `<span><small>${t}</small><b>なし</b></span>`;
  return b.up || b.down ? f('上', b.up) + f('下', b.down) : '';
}
// その日より前で、いちばん新しい記録
const wasOf = (dishId, but, date) => dishId ? C.history(db, dishId).find(h => h.visit.id !== but && h.visit.date <= date) : null;
function recScore() {
  const s = R && rShop(); if (!s || !R.eats.length) return swap('rec/shop'), '';
  const e = R.eats[R.cur] || R.eats[R.cur = 0], w = wasOf(e.dishId, R.visitId, R.date), ask = askPos();
  if (ask && R.here) findPos();
  return `<div class="scr">${hd(e.name, esc(s.name))}
  ${R.eats.length > 1 ? `<div class="chips one" style="padding-top:8px">${R.eats.map((x, i) => `<button data-do="cur" data-v="${i}" class="${i === R.cur ? 'on' : ''}" aria-pressed="${i === R.cur}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  <div class="sum" id="sum">${sumR()}</div><div class="nb" id="nb">${besideR()}</div>${w ? `<p class="was"><u></u>前回（${C.day(w.visit.date)}）の点</p>` : ''}<div class="fds">${C.K.map((_, i) => fader('r' + i, i, e.s[i], w?.eat.s[i])).join('')}</div>
  <div class="ft">${ask ? `<label class="chk" style="margin:0;min-height:44px"><input type="checkbox" id="nh" ${R.here ? 'checked' : ''}><span>いま店にいる（場所を覚える） <small id="nhs">${!R.here ? '' : R.pos ? '分かりました' : job ? '調べています' : '調べられませんでした'}</small></span></label>` : ''}<div class="opt"><input type="text" id="price" inputmode="numeric" placeholder="値段（円）" aria-label="値段（円）" value="${e.price ?? ''}" maxlength="7"><label class="ph">${e.photoId ? `<img data-ph="${esc(e.photoId)}" alt="">写真を替える` : '写真'}<input type="file" id="file" accept="image/*" class="vh"></label><button class="txt" data-do="more">日付など</button></div>
  <div class="two-b"><button class="sub" data-do="addDish">もう1品</button><button class="big" data-do="saveR">保存する</button></div></div></div>`;
}

/* ---------- 後味 ---------- */
function openF(v) {
  const l = C.eatsOf(db, v.id), first = l.find(e => e.s[1] != null && !e.own);
  F = { id: v.id, s: v.a ?? first?.s[1] ?? 5, tags: [...v.tags], say: v.say, eats: l.map(e => ({ id: e.id, a: e.s[0], v: e.v ?? null, own: !!e.own, s: e.s[1] ?? 5, tags: [...e.tags], say: e.say })) };
}
const mixS = x => { const e = db.eats.get(x.id); return [x.a, x.own ? x.s : F.s, ...e.s.slice(2)]; };
const mixT = x => { const e = db.eats.get(x.id), d = db.dishes.get(e.dishId), f = C.forecast(db, mixS(x), d.genre, d.id); return `<span class="num" style="font-size:30px">${C.fmt(f.pt)}</span>`; };
const tagBtns = (on, k) => `<div class="chips">${[...new Set([...allTags(), ...on])].map(t => `<button data-do="tag" data-v="${k}|${esc(t)}" class="${on.includes(t) ? 'on' : ''}" aria-pressed="${on.includes(t)}">${esc(t)}</button>`).join('')}<button data-do="newTag" data-v="${k}">＋ 言葉を足す</button></div>`;
const stp = (t, x, k) => `<div class="stp"><span>${t}</span><span><button data-do="stp" data-v="${k}|-0.5" aria-label="${t}を0.5下げる">−</button><span class="num">${C.fmt(x)}</span><button data-do="stp" data-v="${k}|0.5" aria-label="${t}を0.5上げる">＋</button></span></div>`;
function after(id) {
  const v = db.visits.get(id); if (!v) return gone();
  if (F?.id !== id) openF(v);
  const many = F.eats.length > 1, w = many ? null : wasOf(db.eats.get(F.eats[0].id).dishId, id, v.date), wa = w?.eat.s[1];
  return hd('後味は？', esc(db.shops.get(v.shopId).name))
    + `<div class="aft">${fader('a1', 1, F.s, wa)}<div><p class="say" id="aw">${C.word(F.s)}</p>${wa == null ? '' : `<p class="was" style="padding:0"><u></u>前回（${C.day(w.visit.date)}）の点</p>`}<div style="margin-top:8px">${tagBtns(F.tags, 'all')}</div></div></div>
  <div class="pad" style="padding-top:0"><label class="fld" for="asay" style="margin-top:0">ひとこと <small>次に来た自分へ</small></label><input type="text" id="asay" value="${esc(F.say)}" maxlength="60" placeholder="例: うまいが、夕方までのどが渇いた"></div>`
    + F.eats.map((x, i) => { const e = db.eats.get(x.id);
      return `<section class="it"><h3><span>${esc(dishN(e))}</span><span id="m${i}">${mixT(x)}</span></h3><div class="vd" role="group" aria-label="次の判断">${C.V.map((t, n) => `<button data-do="fv" data-v="${i}|${n}" class="${x.v === n ? 'on' : ''}" aria-pressed="${x.v === n}">${t}</button>`).join('')}</div>${stp('味を直す', x.a, i + '|a')}
    ${many ? (x.own ? `${stp('この品の後味', x.s, i + '|s')}<div style="margin-top:8px">${tagBtns(x.tags, i)}</div><input type="text" data-own="${i}" value="${esc(x.say)}" maxlength="60" placeholder="この品のひとこと" aria-label="この品のひとこと" style="margin-top:8px"><button class="txt" data-do="own" data-v="${i}">ほかの品と同じ後味に戻す</button>` : `<button class="txt" data-do="own" data-v="${i}">この品だけ後味を変える</button>`) : ''}</section>`; }).join('')
    + `<div class="pad" style="display:grid;gap:8px"><button class="big" data-do="saveF">保存する</button>${v.after === 'yet' ? '<button class="sub" data-do="skip">忘れたので飛ばす</button>' : ''}</div>`;
}

/* ---------- 順位 ---------- */
function rank() {
  const gs = genres(); if (!gs.length) return hd('番付') + '<p class="empty">記録するとジャンルごとの順位が出ます。</p>';
  if (!gs.includes(K.g)) K.g = gs[0];
  const l = K.m ? C.shopRank(db, K.g, K.all) : C.menuRank(db, K.g, K.all);
  const wait = [...db.eats.values()].filter(e => db.dishes.get(e.dishId)?.genre === K.g && db.visits.get(e.visitId)?.after === 'yet').length;
  return hd(K.g + '番付', K.m ? '店順' : 'メニュー順')
    + `<div class="chips one">${gs.map(g => `<button data-do="rg" data-v="${esc(g)}" class="${g === K.g ? 'on' : ''}" aria-pressed="${g === K.g}">${esc(g)}</button>`).join('')}</div>
  <div class="bar chips">${['メニュー順', '店順'].map((t, i) => `<button data-do="rm" data-v="${i}" class="${K.m === i ? 'on' : ''}" aria-pressed="${K.m === i}">${t}</button>`).join('')}<label class="chk" style="margin:0;min-height:44px;border:0;padding:0 0 0 4px"><input type="checkbox" id="rall" ${K.all ? 'checked' : ''}>外した品も出す</label></div>
  ${l.length ? LG + `<ol>${l.map((r, i) => { const off = r.shop.never || (!K.m && r.eat.v === 2);
    return `<li><a class="ln r ${off ? 'off' : ''}" href="#/${K.m ? 'shop/' + esc(r.shop.id) : 'dish/' + esc(r.dish.id)}"><span class="num">${i + 1}</span><span><b>${esc(K.m ? r.shop.name : r.dish.name)}</b><small>${K.m ? `看板 ${esc(r.top.dish.name)}<br>平均${C.fmt(r.avg)}・${r.visits}回` : esc(r.shop.name)}</small></span>${two(r.s)}<span class="num">${C.fmt(r.pt)}</span></a></li>`; }).join('')}</ol>` : '<p class="empty">後味まで入れた品がまだありません。</p>'}
  ${wait ? `<p class="pad"><small>後味がまだの${wait}品は、入れると順位に出ます。</small></p>` : ''}`;
}

/* ---------- 設定 ---------- */
function set() {
  return hd('設定') + (isApp() ? '' : `<h2>インストール</h2><div class="pad">${instBtn() || '<p>Chromeの右上の「︙」→「ホーム画面に追加」→「インストール」で入ります。もう入っているときは、アプリの一覧から開いてください。</p>'}<p style="margin-top:8px"><small>アプリの一覧に入ります。ホーム画面にもアイコンが出たら、そこから外しても、アプリと記録は残ります（「アンインストール」は選ばないでください）。</small></p></div>`) + `<h2>控え</h2><div class="pad"><p>記録は<b>このスマホの中だけ</b>にあります。機種変更や故障に備えて、控えのファイルをときどき書き出してください。</p><p style="margin:8px 0 12px">最後に書き出した日: <b>${P.backup ? C.day(C.ymd(new Date(P.backup))) : 'まだ'}</b></p><button class="big" data-do="dump">控えを書き出す</button><label class="sub" style="margin-top:8px;cursor:pointer">控えを読み込む<input type="file" id="load" accept=".json,application/json" class="vh"></label></div>
  <h2>後味の通知</h2><div class="pad">${canNote ? `<label class="chk" style="margin:0"><input type="checkbox" id="note" ${P.note && Notification.permission === 'granted' ? 'checked' : ''}>後味を入れるまで通知欄に残す</label><p><small>音は鳴りません。通知を払って消しても、後味待ちの札は「店」の画面に残ります。</small></p>` : '<p>このブラウザでは通知を出せません。</p>'}</div>
  <h2>場所</h2><div class="pad"><label class="chk" style="margin:0"><input type="checkbox" id="geo" ${P.geo ? 'checked' : ''}>近くの店を一番上に出す</label><p><small>距離はスマホの中で計算し、場所をどこにも送りません。店の場所は、採点の画面で「いま店にいる」に印を付けると覚えます。</small></p></div>
  <h2>Googleマップ</h2><div class="pad"><p>マップで店を開き、「共有」から「あとあじ帳」を選ぶと、店の名前が入ります。記録のある店なら、前回の記録が開きます。</p><p><small>Androidで、アプリをインストールしたときに使えます。点やひとことはGoogleに送りません。</small></p></div>
  <h2>採点の決まり</h2><div class="pad"><p>${C.K.map((k, i) => `${k}${C.W[i] * 10}点`).join('、')}で、合わせて100点です。</p><p style="margin-top:6px">3＝不満、5＝ふつう、7＝また食べたい、9＝忘れられない。全部「ふつう」なら50点です。50点は悪い点ではありません。</p><p style="margin-top:6px">同じ品を何度も食べたら、一番新しい点を順位に使います。店の順位は、一番点の高い品で決まります。</p></div>
  ${P.tags.length ? `<h2>足した言葉</h2><div class="pad chips">${P.tags.map(t => `<button data-do="delTag" data-v="${esc(t)}" aria-label="${esc(t)}を消す">${esc(t)}　消す</button>`).join('')}</div>` : ''}
  <p class="pad"><small>${db.shops.size}店・${db.dishes.size}品・${db.visits.size}回の記録</small></p>`;
}

/* ---------- 表示 ---------- */
const VIEW = { '': home, shop, dish, visit, after, rank, set, rec: s => ({ shop: recShop, dish: recDish, score: recScore }[s] || recShop)() };
let shown = null; const urls = new Map();
function render() {
  const h = location.hash.replace(/^#\/?/, ''), [a, b] = h.split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  const same = h === shown, y = scrollY, f = same && document.activeElement, d = f?.dataset, sel = f?.id ? '#' + CSS.escape(f.id) : d?.do ? `[data-do="${CSS.escape(d.do)}"][data-v="${CSS.escape(d.v ?? '')}"]` : null;
  const sx = same ? [...app.querySelectorAll('.one')].map(e => e.scrollLeft) : [];
  if (a !== 'after') F = null;
  const html = (VIEW[a || ''] || gone)(b); if (html === '') return;      // 別の画面へ移る途中
  app.innerHTML = html; shown = h;
  if (same) { app.querySelectorAll('.one').forEach((e, i) => e.scrollLeft = sx[i] || 0); scrollTo(0, y); if (sel) app.querySelector(sel)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  const top = a === 'rank' ? 1 : a === 'rec' ? 2 : a === 'set' ? 3 : 0;
  document.querySelectorAll('#nav a').forEach((e, i) => i === top ? e.setAttribute('aria-current', 'page') : e.removeAttribute('aria-current'));
  app.querySelectorAll('[data-ph]').forEach(async i => { const id = i.dataset.ph; if (!urls.has(id)) { const b = await Store.photo(id); if (!b) return i.remove(); if (!urls.has(id)) urls.set(id, URL.createObjectURL(b)); } i.src = urls.get(id); });
}
function locate(tell) {
  if (DEMO) { pos = { lat: 35.0004, lng: 139 }; return render(); }
  if (!navigator.geolocation) return tell && toast('このスマホでは場所を調べられません');
  navigator.geolocation.getCurrentPosition(p => { pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    if (document.activeElement?.matches('input[type=text],input[type=search]')) { if ($('#list')) $('#list').innerHTML = shopList(); if ($('#rl')) $('#rl').innerHTML = chooseList(); if ($('#here')) $('#here').innerHTML = here(); } else if (/^#?\/?$|^#\/rec\/shop/.test(location.hash)) render();
  }, () => tell && toast('場所を調べられませんでした。ブラウザの設定で許可してください'), { maximumAge: 60000, timeout: 10000, enableHighAccuracy: true });
}
const herePos = () => new Promise(ok => DEMO ? ok({ lat: 35.0004, lng: 139 }) : navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok(p.coords.accuracy > 200 ? null : { lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { maximumAge: 30000, timeout: 10000, enableHighAccuracy: true }) : ok(null));

/* ---------- 小窓 ---------- */
function dialog(html, ok, cls = '', no = 'もどる') {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog">${html}<div class="two-b"><button class="sub" value="" formnovalidate>${no}</button><button class="big" value="ok" ${cls}>${ok}</button></div></form>`;
  d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => { const f = d.returnValue === 'ok' ? new FormData(d.querySelector('form')) : null; r(f); }, { once: true }));
}
const DANGER = 'style="background:#a01a1a"';

/* ---------- 「後味がまだ」の通知 ---------- */
const canNote = 'Notification' in window && 'serviceWorker' in navigator, NTAG = NAME + '-after';
// 後味待ちが残っていれば通知を出し（出ている物は数を直し）、なくなれば消す。店名は画面を見られてもよいように出さない
async function note(show = false) {
  if (!canNote || Notification.permission !== 'granted') return;
  try {
    const sw = await navigator.serviceWorker.getRegistration(); if (!sw?.active) return;
    const on = await sw.getNotifications({ tag: NTAG }), l = [...db.visits.values()].filter(v => v.after === 'yet');
    if (!l.length || !P.note) return on.forEach(n => n.close());
    if (show || on.length) await sw.showNotification(l.length > 1 ? `後味がまだです（${l.length}件）` : '後味がまだです', { tag: NTAG, silent: true, icon: 'icon-192.png', body: '押すと入力の画面が開きます', data: { demo: DEMO, go: l.length > 1 ? '' : 'after/' + l[0].id } });
  } catch { /* 通知が出せなくても、ホームの札は残る */ }
}
async function allowNote() {
  const ok = Notification.permission === 'granted' || await Notification.requestPermission() === 'granted';
  pref({ note: ok }); toast(ok ? '後味を入れるまで、通知欄に残します' : 'スマホの設定で、通知が止められています'); return ok;
}
// 初めて「後味はあとで」で保存したときに1回だけ聞く
async function askNote() {
  if (!canNote || P.note != null || Notification.permission === 'denied') return;
  const f = await dialog('<h2>後味の入れ忘れを防ぎますか</h2><p>後味を入れるまで、スマホの通知欄に「後味がまだです」と残します。音は鳴りません。店の名前は出しません。</p>', '残す', '', 'いらない');
  f ? await allowNote() : pref({ note: false });
}
navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.go === 'string') go(e.data.go); });

/* ---------- Googleマップの共有 ---------- */
const putInc = x => { inc = x; keep('share', x); };
const takeShare = () => { newR({ q: inc.name, map: inc.map, raw: inc.raw }); putInc(null); };
const addMap = async (s, map) => { if (map && !C.mapUrl(s.map)) await Store.write([['shops', 'put', { ...s, map, mod: Date.now() }]]); };
// 共有から開かれたら、店名を取り出して行き先を決める。URL からはすぐ消す
async function received() {
  const p = new URLSearchParams(location.search), k = ['s_title', 's_text', 's_url'], g = k.map(x => p.get(x)); if (!g.some(Boolean)) return;
  const x = C.parseShare(...g); k.forEach(n => p.delete(n));
  let to = 'rec/shop'; const s = x.name && [...db.shops.values()].find(s => C.norm(s.name) === C.norm(x.name));
  if (s) { await addMap(s, x.map); toast('記録のある店です'); to = 'shop/' + s.id; }       // 前回の記録をすぐ見せる
  else if (!x.raw && !x.name && !x.map) to = '';
  else { putInc(x); if (!R?.eats?.length) takeShare(); if (!x.name) toast('店の名前を読み取れませんでした。入れてください'); }
  history.replaceState(null, '', location.pathname + (p.has('demo') ? '?demo' : '') + '#/' + to);
}

/* ---------- 操作 ---------- */
const DO = {
  async install() { const e = inst; if (!e) return; inst = null; await e.prompt(); await e.userChoice; redraw(); },
  sort(v) { pref({ sort: v, ...(v === 'near' ? { geo: true } : {}) }); if (v === 'near' && !pos) locate(true); render(); },
  rg(v) { K.g = v; render(); }, rm(v) { K.m = +v; render(); },
  recAt(v) { if (R?.eats?.length) return go('rec/shop'); newR({ shopId: v }); go('rec/dish'); },
  dropR() { inc ? takeShare() : newR(); render(); },
  useShare() { if (!R?.eats?.length) takeShare(); go('rec/shop'); },
  noShare() { putInc(null); render(); },
  async pickShop(v) { const s = db.shops.get(v), m = alike(s.name, R.q || '') && R.map; newR({ shopId: v }); go('rec/dish'); await addMap(s, m); },
  ng(v) { R.ng = R.ng === v ? null : v; R.ngt = ''; saveR(); $('#newS').innerHTML = newShop(); },
  async makeShop() {
    const name = R.q.trim(), genre = (R.ngt || '').trim() || R.ng; if (!genre) return toast('ジャンルを選んでください');
    const old = [...db.shops.values()].find(s => C.norm(s.name) === C.norm(name)); if (old) { toast('同じ名前の店があるので、そこに記録します'); const m = R.map; newR({ shopId: old.id }); go('rec/dish'); return addMap(old, m); }
    newR({ shop: { name, genre, ...(R.map ? { map: R.map } : {}) } }); go('rec/dish');
  },
  dg(v) { R.dg = v; R.dgt = ''; saveR(); render(); },
  addE(e) { R.eats.push(e); R.cur = R.eats.length - 1; R.dn = ''; R.dg = null; R.dgt = ''; saveR(); swap('rec/score'); },
  pickDish(v) { const d = db.dishes.get(v); DO.addE(blank({ dishId: v, name: d.name, genre: d.genre, price: C.history(db, v)[0]?.eat.price ?? null, v: C.history(db, v)[0]?.eat.v ?? null })); },
  makeDish() {
    const name = (R.dn || '').trim(); if (!name) { toast('品の名前を入れてください'); return $('#dn').focus(); }
    const old = R.shopId && [...db.dishes.values()].find(d => d.shopId === R.shopId && C.norm(d.name) === C.norm(name));
    if (R.eats.some(e => C.norm(e.name) === C.norm(name))) return toast('その品はもう入っています');
    old ? DO.pickDish(old.id) : DO.addE(blank({ name, genre: (R.dgt || '').trim() || R.dg || rShop().genre }));
  },
  cur(v) { R.cur = +v; saveR(); render(); },
  addDish() { go('rec/dish'); },
  async more() {
    const e = R.eats[R.cur], f = await dialog(`<h2>${esc(e.name)}</h2><label class="fld">食べた日<input type="date" name="date" value="${R.date}" max="${C.ymd()}" required></label>${R.eats.length > 1 ? '<label class="chk"><input type="checkbox" name="drop">この品を記録から外す</label>' : ''}<label class="chk"><input type="checkbox" name="late" ${e.s[1] == null ? 'checked' : ''}>後味はあとで入れる</label>${e.photoId ? '<label class="chk"><input type="checkbox" name="noph">写真を外す</label>' : ''}<label class="chk"><input type="checkbox" name="quit">この記録を書くのをやめる</label>`, '決める');
    if (!f) return; if (f.get('quit')) { R = null; saveR(); return go(''); }
    if (/^\d{4}-\d\d-\d\d$/.test(f.get('date')) && f.get('date') <= C.ymd()) R.date = f.get('date');
    if (f.get('noph')) e.photoId = null;
    if (f.get('late')) e.s[1] = null; else if (e.s[1] == null) e.s[1] = 5;
    if (f.get('drop')) { R.eats.splice(R.cur, 1); R.cur = 0; }
    saveR(); render();
  },
  async saveR(_, b) {
    b.disabled = true; const ops = [], old = R.visitId && db.visits.get(R.visitId), now = Date.now();
    const late = askPos() && R.here && !R.pos ? job : null, p = askPos() && R.here ? R.pos : null;
    let sid = R.shopId; if (sid && p) ops.push(['shops', 'put', { ...db.shops.get(sid), ...p, mod: now }]); if (!sid) { sid = uid(); ops.push(['shops', 'put', { id: sid, memo: '', never: false, at: now, ...R.shop, ...(p || {}) }]); }
    const full = R.eats.every(e => C.full(e.s)), vid = R.visitId || uid();
    // 来店全体の後味。これと違う点の品は「この品だけ変える」扱いにして、あとで上書きされないようにする
    const a = R.eats.length > 1 && old?.a != null ? old.a : R.eats.find(e => e.s[1] != null)?.s[1] ?? null;
    ops.push(['visits', 'put', { id: vid, at: now, tags: [], say: '', ...old, a, shopId: sid, date: R.date, after: full ? 'done' : old?.after === 'skip' ? 'skip' : 'yet', mod: now }]);
    for (const e of R.eats) {
      let did = e.dishId; if (!did) { did = uid(); ops.push(['dishes', 'put', { id: did, shopId: sid, name: e.name, genre: e.genre, at: now }]); }
      const o = db.eats.get(e.id);
      ops.push(['eats', 'put', { tags: old?.tags || [], say: old?.say || '', v: e.v ?? null, ...o, own: R.eats.length > 1 && (!!o?.own || (e.s[1] != null && e.s[1] !== a)), id: e.id, visitId: vid, dishId: did, s: e.s, price: e.price, photoId: e.photoId, mod: now }]);
    }
    if (old) for (const e of C.eatsOf(db, vid)) if (!R.eats.some(x => x.id === e.id)) {
      ops.push(['eats', 'del', e.id]); if (C.history(db, e.dishId).length === 1 && !R.eats.some(x => x.dishId === e.dishId)) ops.push(['dishes', 'del', e.dishId]);
    }
    try { await Store.write(ops); } catch (x) { b.disabled = false; return toast('保存できませんでした。空き容量を確かめてください'); }
    const first = !old && full; await sweep(old); R = null; saveR(); navigator.storage?.persist?.();
    if (p && P.geo == null) { pref({ geo: true }); pos = p; }
    // 場所が分かる前に保存したら、分かりしだい店に付ける
    late?.then(async x => { const s = db.shops.get(sid); if (x && s && s.lat == null) { await Store.write([['shops', 'put', { ...s, ...x, mod: Date.now() }]]); if (P.geo == null) pref({ geo: true }); } });
    if (old) { toast('直しました'); swap('visit/' + vid); } else if (first) swap('after/' + vid); else { toast('保存しました。後味は食後に入れてください'); swap(''); }
    if (!full && !old) await askNote();
    note(!full);
  },
  editVisit(v) {
    const x = db.visits.get(v);
    newR({ shopId: x.shopId, date: x.date, visitId: v, eats: C.eatsOf(db, v).map(e => ({ id: e.id, dishId: e.dishId, name: dishN(e), genre: db.dishes.get(e.dishId).genre, s: [...e.s], price: e.price, photoId: e.photoId })) }); go('rec/score');
  },
  async delVisit(v) {
    const x = db.visits.get(v), l = C.eatsOf(db, v);
    if (!await dialog(`<h2>${C.day(x.date)}の記録を消しますか</h2><p>${esc(l.map(dishN).join('、'))}の点とひとことが消えます。元には戻せません。</p>`, '消す', DANGER)) return;
    const ops = [['visits', 'del', v], ...l.map(e => ['eats', 'del', e.id])], sid = x.shopId;
    for (const e of l) if (C.history(db, e.dishId).length === 1) ops.push(['dishes', 'del', e.dishId]);
    await Store.write(ops); await sweep(); toast('消しました'); swap('shop/' + sid); note();
  },
  nud(v) { const [id, n] = v.split('|'); setF(id, (getF(id) ?? 5) + +n); },
  tag(v) { const [k, ...t] = v.split('|'), l = k === 'all' ? F.tags : F.eats[k].tags, x = t.join('|'), i = l.indexOf(x); i < 0 ? l.push(x) : l.splice(i, 1); render(); },
  async newTag(k) {
    const f = await dialog('<h2>後味の言葉を足す</h2><label class="fld">言葉 <small>12文字まで</small><input type="text" name="t" maxlength="12" placeholder="例: 甘さが残る"></label>', '足す'), t = f?.get('t').trim(); if (!t) return;
    if (!allTags().includes(t)) pref({ tags: [...P.tags, t] }); const l = k === 'all' ? F.tags : F.eats[k].tags; if (!l.includes(t)) l.push(t); render();
  },
  delTag(t) { pref({ tags: P.tags.filter(x => x !== t) }); toast('選ぶ所から消しました。付けた記録には残ります'); render(); },
  fv(v) { const [i, n] = v.split('|').map(Number), x = F.eats[i]; x.v = x.v === n ? null : n; render(); },
  stp(v) { const [i, k, n] = v.split('|'), x = F.eats[i]; x[k] = C.clamp(x[k] + +n); render(); },
  own(i) { const x = F.eats[i]; x.own = !x.own; if (x.own) Object.assign(x, { s: F.s, tags: [...F.tags], say: F.say }); render(); },
  async saveF(_, b) {
    b.disabled = true; const v = db.visits.get(F.id), now = Date.now(), say = F.say.trim();
    const ops = [['visits', 'put', { ...v, a: F.s, tags: F.tags, say, after: 'done', mod: now }]];
    for (const x of F.eats) { const e = db.eats.get(x.id); ops.push(['eats', 'put', { ...e, s: mixS(x), v: x.v, own: x.own, tags: x.own ? x.tags : F.tags, say: x.own ? x.say.trim() : say, mod: now }]); }
    try { await Store.write(ops); } catch { b.disabled = false; return toast('保存できませんでした。空き容量を確かめてください'); }
    const e = C.eatsOf(db, v.id)[0], d = db.dishes.get(e.dishId), n = C.menuRank(db, d.genre).findIndex(r => r.dish.id === d.id) + 1;
    toast(n ? `${d.name} ${pt(e.s)}点、${d.genre}${n}位` : '保存しました'); swap('visit/' + v.id); note();
  },
  async skip() { const v = db.visits.get(F.id); await Store.write([['visits', 'put', { ...v, after: 'skip', mod: Date.now() }]]); toast('後味なしで残しました'); swap(''); note(); },
  async verdict(v) { const [id, n] = v.split('|'), e = db.eats.get(id); await Store.write([['eats', 'put', { ...e, v: e.v === +n ? null : +n, mod: Date.now() }]]); render(); },
  async editShop(id) {
    const s = db.shops.get(id), n = C.visitsOf(db, id).length, has = s.lat != null;
    const f = await dialog(`<h2>店を直す</h2><label class="fld">名前<input type="text" name="name" value="${esc(s.name)}" maxlength="60" required></label><label class="fld">ジャンル <small>新しい品を足すときの最初の値</small><input type="text" name="genre" value="${esc(s.genre)}" maxlength="20" required></label><label class="fld">メモ<textarea name="memo" maxlength="400">${esc(s.memo)}</textarea></label><label class="chk"><input type="checkbox" name="never" ${s.never ? 'checked' : ''}>もう行かない</label><label class="chk"><input type="checkbox" name="here">いま店にいる（場所を${has ? '覚え直す' : '覚える'}）</label>${has ? '<label class="chk"><input type="checkbox" name="forget">覚えた場所を消す</label>' : ''}${n ? '' : '<label class="chk"><input type="checkbox" name="del">この店を消す</label>'}`, '保存する');
    if (!f) return; if (f.get('del')) { await Store.write([['shops', 'del', id]]); return swap(''); }
    const o = { ...s, name: f.get('name').trim() || s.name, genre: f.get('genre').trim() || s.genre, memo: f.get('memo').trim(), never: !!f.get('never'), mod: Date.now() };
    if (f.get('forget')) { delete o.lat; delete o.lng; }
    if (f.get('here')) { toast('場所を調べています'); const p = await herePos(); if (p) Object.assign(o, p); toast(p ? '場所を覚えました' : '場所を調べられませんでした'); }
    await Store.write([['shops', 'put', o]]); render();
  },
  async editDish(id) {
    const d = db.dishes.get(id), f = await dialog(`<h2>品を直す</h2><label class="fld">名前<input type="text" name="name" value="${esc(d.name)}" maxlength="60" required></label><label class="fld">ジャンル<input type="text" name="genre" list="gl" value="${esc(d.genre)}" maxlength="20" required></label><datalist id="gl">${[...new Set([...genres(), ...DGENRES])].map(g => `<option value="${esc(g)}">`).join('')}</datalist>`, '保存する');
    if (!f) return; await Store.write([['dishes', 'put', { ...d, name: f.get('name').trim() || d.name, genre: f.get('genre').trim() || d.genre, mod: Date.now() }]]); render();
  },
  async dump(_, b) {
    b.disabled = true; try { const blob = await Store.dump(), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `atoaji-${C.ymd()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); pref({ backup: Date.now() }); toast('控えを書き出しました'); render(); } catch { b.disabled = false; toast('書き出せませんでした'); }
  }
};
// どこからも使われていない写真を消す
async function sweep() {
  const use = new Set([...db.eats.values()].map(e => e.photoId)); for (const e of R?.eats || []) use.add(e.photoId);
  const ops = (await Store.photoIds()).filter(id => !use.has(id)).map(id => ['photos', 'del', id]); if (ops.length) await Store.write(ops);
}
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise((ok, ng) => c.toBlob(b => b ? ok(b) : ng(new Error()), 'image/jpeg', .82));
}

/* つまみ */
const getF = id => id[0] === 'r' ? R.eats[R.cur].s[+id[1]] : F.s;
function setF(id, v) {
  v = C.clamp(v); const el = $(`[data-f="${id}"]`), tr = el.querySelector('.tr');
  if (id[0] === 'r') { R.eats[R.cur].s[+id[1]] = v; saveR(); $('#sum').innerHTML = sumR(); $('#nb').innerHTML = besideR(); } else { F.s = v; $('#aw').textContent = C.word(v); F.eats.forEach((x, i) => $('#m' + i).innerHTML = mixT(x)); }
  el.classList.remove('no'); el.querySelector('.num').textContent = C.fmt(v); tr.querySelector('i').style.height = v * 10 + '%'; tr.setAttribute('aria-valuenow', v); tr.setAttribute('aria-valuetext', C.fmt(v) + ' ' + C.word(v));
}
let drag = null;
const move = e => { const v = C.clamp((drag.b - e.clientY) / drag.h * 10); if (v !== getF(drag.id)) { setF(drag.id, v); navigator.vibrate?.(4); } };
app.addEventListener('pointerdown', e => { const t = e.target.closest('.tr'); if (!t || e.button) return; const r = t.getBoundingClientRect(); drag = { id: t.parentNode.dataset.f, b: r.bottom, h: r.height, p: e.pointerId }; t.setPointerCapture?.(e.pointerId); move(e); });
app.addEventListener('pointermove', e => { if (drag?.p === e.pointerId) move(e); });
for (const n of ['pointerup', 'pointercancel']) app.addEventListener(n, () => drag = null);
app.addEventListener('keydown', e => {
  const t = e.target.closest('.tr'), k = { ArrowUp: .5, ArrowRight: .5, ArrowDown: -.5, ArrowLeft: -.5 }[e.key];
  if (t && k) { e.preventDefault(); const id = t.parentNode.dataset.f; setF(id, (getF(id) ?? 5) + k); }
  if (e.key === 'Enter' && !e.isComposing) { if (e.target.id === 'dn') DO.makeDish(); else if (e.target.matches('input')) e.target.blur(); }
});

app.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b.dataset.v, b); });
app.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { q = t.value; $('#list').innerHTML = shopList(); }
  else if (t.id === 'rq') { R.q = t.value; if (!t.value.trim()) R.map = null; saveR(); $('#newS').innerHTML = newShop(); $('#rl').innerHTML = chooseList(); }
  else if (t.id === 'ngt' || t.id === 'dgt') {      // 打ったら、選んであった札は外す
    R[t.id] = t.value; if (t.value.trim()) { R[t.id.slice(0, 2)] = null; t.previousElementSibling.querySelectorAll('.on').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', false); }); } saveR();
  }
  else if (t.id === 'dn') { R.dn = t.value; saveR(); }
  else if (t.id === 'price') { const n = parseInt(t.value.normalize('NFKC').replace(/\D/g, ''), 10); R.eats[R.cur].price = n > 0 ? n : null; saveR(); }
  else if (t.id === 'asay') F.say = t.value;
  else if (t.dataset.own) F.eats[t.dataset.own].say = t.value;
});
app.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'nh') { R.here = t.checked; pref({ here: t.checked }); jobR = null; if (!t.checked) R.pos = null; saveR(); render(); }
  else if (t.id === 'rall') { K.all = t.checked; render(); }
  else if (t.id === 'note') { if (t.checked) await allowNote(); else pref({ note: false }); render(); note(true); }
  else if (t.id === 'geo') { pref({ geo: t.checked, ...(t.checked ? {} : { sort: 'new' }) }); if (t.checked) locate(true); else pos = null; }
  else if (t.id === 'file' && t.files[0]) { const x = R.eats[R.cur]; try { const id = uid(); await Store.write([['photos', 'put', { id, blob: await shrink(t.files[0]) }]]); x.photoId = id; saveR(); render(); } catch { toast('その写真は使えませんでした'); } }
  else if (t.id === 'load' && t.files[0]) { try { const n = await Store.restore(await t.files[0].text()); toast(`${n}回分の記録を読み込みました`); note(); } catch (x) { toast(x.message || '読み込めませんでした'); } render(); }
});
addEventListener('hashchange', render);

/* ---------- 見本（?demo） ---------- */
async function seed() {
  const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return C.ymd(d); }, ops = [], S = {}, D = {};
  const shop = (k, name, genre, m, o) => { S[k] = uid(); ops.push(['shops', 'put', { id: S[k], name, genre, memo: '', never: false, at: 1, lat: 35 + m / 111195, lng: 139, ...o }]); };
  const visit = (k, ago, say, tg, list, st = 'done') => { const id = uid(), at = Date.now() - ago * 864e5 - 72e5; ops.push(['visits', 'put', { id, shopId: S[k], date: day(ago), at, after: st, tags: tg, say, a: null }]);
    for (const [name, g, s, v, o] of list) { const key = k + name; if (!D[key]) { D[key] = uid(); ops.push(['dishes', 'put', { id: D[key], shopId: S[k], name, genre: g, at: 1 }]); } ops.push(['eats', 'put', { id: uid(), visitId: id, dishId: D[key], s, v, tags: tg, say, own: false, price: null, photoId: null, ...o }]); } };
  shop('h', '麺処ひなた', 'ラーメン', 5); shop('m', '中華そば まる井', 'ラーメン', 350); shop('t', 'らーめん三ツ角', 'ラーメン', 900); shop('u', '魚と飯 潮', '定食', 2100); shop('y', '定食のもりや', '定食', 1200); shop('p', 'スパイス小路', 'カレー', 1400); shop('k', '喫茶こもれび', 'カレー', 600);
  const r = 'ラーメン';
  visit('h', 111, '', ['すっきり'], [['塩ラーメン', r, [8, 7.5, 7.5, 6.5, 8], 0]]); visit('h', 83, '', ['すっきり'], [['塩ラーメン', r, [8.5, 7.5, 7.5, 6.5, 7.5], 0]]);
  visit('h', 41, '飲み干しても軽い', ['すっきり', '余韻が良い'], [['塩ラーメン', r, [8.5, 8, 8, 6.5, 7.5], 0, { price: 980 }]]);
  visit('h', 19, 'うまいが、夕方までのどが渇いた', ['のどが渇く', '塩気が残る'], [['味玉醤油', r, [8, 6, 8, 7, 6], 1, { price: 1100 }], ['半チャーハン', r, [5, 4.5, 5, 6, 5.5], 2, { own: true, tags: ['脂が残る'], say: '油が多い', price: 380 }]]);
  visit('m', 30, '毎週でもいける', ['すっきり'], [['中華そば', r, [8, 8, 7.5, 6, 8], 0]]);
  visit('t', 60, 'においが翌朝まで', ['脂が残る', 'においが残る'], [['豚骨ラーメン', r, [7, 3, 6.5, 7, 6.5], 2]]); visit('t', 25, 'うまいのに夜まで重い', ['胃が重い'], [['魚介つけ麺', r, [8.5, 4, 8.5, 8.5, 6.5], 1]]);
  visit('u', 14, '後口がきれい', ['すっきり'], [['刺身定食', '定食', [8, 8.5, 7, 6.5, 6], 0]]); visit('y', 35, 'ごはんが進む', ['塩気が残る'], [['しょうが焼き', '定食', [7.5, 6.5, 7, 7.5, 8], 0]]);
  visit('p', 50, '辛さが心地よい', ['辛さが残る'], [['チキンカレー', 'カレー', [7.5, 7, 6.5, 6, 7], 0]]); visit('k', 12, 'こってり、昼向き', ['胃が重い'], [['欧風ビーフ', 'カレー', [8, 6, 7, 6, 5.5], 1]]);
  visit('y', 0, '', [], [['さば味噌定食', '定食', [7.5, null, 6.5, 7, 8], null]], 'yet');
  await Store.write(ops); pref({ geo: true, sort: 'near', backup: Date.now() });
}

(async () => {
  try { await Store.open(NAME); if (DEMO && !db.shops.size) await seed(); }
  catch { app.innerHTML = '<p class="empty">このブラウザでは記録を保存できません。プライベートブラウズをやめて開き直してください。</p>'; return; }
  if (R && ((R.shopId && !db.shops.has(R.shopId)) || (R.visitId && !db.visits.has(R.visitId)) || !Array.isArray(R.eats))) { R = null; saveR(); }
  await received().catch(() => {});
  render(); if (P.geo) locate(false); note(); sweep().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}
