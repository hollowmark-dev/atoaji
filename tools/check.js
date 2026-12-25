// 計算の点検: node tools/check.js
const assert = require('assert'), C = require('../docs/calc.js');
const stamp = require('./stamp.js');
assert.equal(stamp.now(), stamp.want(), 'docs/ が変わっています。node tools/stamp.js を実行してください');
const map = l => new Map(l.map(x => [x.id, x]));

// 1. 全部の点の組み合わせで、合計が 0〜100 の整数になる
let n = 0;
for (let a = 0; a <= 20; a++) for (let b = 0; b <= 20; b++) for (let c = 0; c <= 20; c++) { const t = C.part([a, b, c].map(x => x / 2)); assert(t >= 0 && t <= 100 && Number.isInteger(t)); n++; }
assert.equal(C.part([10, 10, 10]), 100); assert.equal(C.part([5, 5, 5]), 50); assert.equal(C.part([8.5, 8, 7]), 81); assert.equal(C.W.reduce((a, b) => a + b) * 10, 100);

// 2. 順位
const visit = (id, shopId, date, at = 1) => ({ id, shopId, date, at });
const eat = (id, visitId, dishId, s, v = 0) => ({ id, visitId, dishId, s, v });
const db = {
  shops: map([{ id: 'A' }, { id: 'B' }, { id: 'N', never: true }]),
  dishes: map([['a1', 'A'], ['a2', 'A'], ['b1', 'B'], ['b2', 'B'], ['n1', 'N']].map(([id, shopId]) => ({ id, shopId, name: id, genre: id === 'b2' ? '定食' : 'ラーメン' }))),
  visits: map([visit('v1', 'A', '2026-10-01'), visit('v2', 'A', '2026-11-01'), visit('v4', 'B', '2026-12-02'), visit('v5', 'N', '2026-12-03')]),
  eats: map([eat('e1', 'v1', 'a1', [9, 9, 9]), eat('e2', 'v2', 'a1', [8, 8, 8]),        // 新しい80点を使う
    eat('e4', 'v1', 'a2', [3, 3, 3], 2),                                                  // もう頼まない
    eat('e5', 'v4', 'b1', [9, 6, 7]),                                                     // 80点・味9で a1 より上
    eat('e6', 'v5', 'n1', [10, 10, 10])])                                                 // もう行かない店
};
assert.equal(C.part(db.eats.get('e5').s), 80);
assert.deepEqual(C.menuRank(db, 'ラーメン').map(r => r.dish.id), ['b1', 'a1']);
assert.deepEqual(C.menuRank(db, 'ラーメン', true).map(r => r.dish.id), ['n1', 'b1', 'a1', 'a2']);
assert.deepEqual(C.menuRank(db, '定食'), []);
assert.deepEqual(C.shopRank(db, 'ラーメン').map(r => [r.shop.id, r.pt, r.avg, r.visits]), [['B', 80, 80, 1], ['A', 80, 55, 2]]);
assert.equal(C.nextOrder(db, 'A').dish.id, 'a1'); assert.equal(C.history(db, 'a1').length, 2);

// 3. 速報（同点は味が高いほうが上。保存したあとの順位と必ず同じになる）
assert.deepEqual(C.forecast(db, [5, 5, 5], 'ラーメン'), { pt: 50, place: 3, of: 3 }); assert.deepEqual(C.forecast(db, [8.5, 7, 7.5], 'ラーメン'), { pt: 80, place: 2, of: 3 });
assert.deepEqual(C.forecast(db, [7, 9, 9], 'ラーメン', 'a1'), { pt: 78, place: 2, of: 2 }); assert.deepEqual(C.forecast(db, [5, 5, 5], '寿司'), { pt: 50, place: 1, of: 1 });
for (let i = 0; i < 300; i++) { const s = [0, 1, 2].map(() => Math.floor(Math.random() * 21) / 2), d = { ...db, dishes: new Map(db.dishes).set('z', { id: 'z', shopId: 'A', genre: 'ラーメン' }), eats: new Map(db.eats).set('z', eat('z', 'v2', 'z', s)) };
  const k = C.menuRank(d, 'ラーメン').findIndex(r => r.dish.id === 'z') + 1, f = C.forecast(db, s, 'ラーメン').place, tie = C.menuRank(db, 'ラーメン').some(r => String(r.s) === String(s)); assert(k === f || tie, `${s} ${k} ${f}`); }

// 4. こまごま
assert.equal(C.clamp(7.3), 7.5); assert.equal(C.clamp(-3), 0); assert.equal(C.clamp(12), 10);
assert.equal(C.day('2026-12-06', new Date(2026, 11, 25)), '12月6日'); assert.equal(C.day('2025-01-02', new Date(2026, 0, 1)), '2025年1月2日');
assert.equal(C.ymd(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
assert.equal(C.norm('らーめん ミツカド'), C.norm('ラーメンみつかど'));
const m = C.meters({ lat: 35.681, lng: 139.767 }, { lat: 35.690, lng: 139.767 }); assert(Math.abs(m - 1001) < 5, m);
assert.equal(C.dist(42), '40m'); assert.equal(C.dist(1234), '1.2km');

// 判断なしは「また頼む」の次。「別のにする」「もう頼まない」はすすめない
const nx = (...vs) => { const d = { ...db, eats: map([eat('x1', 'v1', 'a1', [9, 9, 9], vs[0]), eat('x2', 'v1', 'a2', [5, 5, 5], vs[1])]) }; return C.nextOrder(d, 'A')?.dish.id; };
assert.deepEqual([nx(null, 0), nx(null, null), nx(1, null), nx(2, 1)], ['a2', 'a1', 'a2', undefined]);
const bs = (s, d) => { const r = C.beside(db, s, 'ラーメン', d); return [r.up?.name, r.down?.name]; };
assert.deepEqual([bs([9, 9, 9]), bs([8, 8, 8]), bs([5, 5, 5]), bs([5, 5, 5], 'a1')], [[undefined, 'b1'], ['a1', undefined], ['a1', undefined], ['b1', undefined]]);
assert.equal(C.when({ date: '2026-12-26', band: 1 }), '土曜の昼'); assert.equal(C.when({ date: '2026-12-25' }), '金曜');
assert.deepEqual([3, 4, 11, 15, 17, 23].map(C.bandOf), [3, 0, 1, 2, 3, 3]);

// 前の形（5項目）からの引き継ぎ
const o5 = (id, visitId, s, x) => ({ id, visitId, dishId: 'd', s, v: 0, tags: [], say: '', own: false, price: 900, ...x });
const up = C.upgrade([{ id: 'p', shopId: 'A', date: '2026-12-25', at: 1, after: 'done', a: 7, say: 'また来る', tags: ['すっきり'] }, { id: 'q', shopId: 'A', date: '2026-12-25', at: 1, after: 'yet', a: null, say: '', tags: [] }, visit('r', 'A', '2026-12-25')],
  [o5('1', 'p', [8, 7, 6, 5, 9], { say: 'また来る', tags: ['すっきり'] }), o5('2', 'q', [9, null, 5, 6, 7]), eat('3', 'r', 'd', [1, 2, 3])]);
assert.deepEqual(up.eats[0], { id: '1', visitId: 'p', dishId: 'd', s: [8, 9, 5], v: 0, tags: ['すっきり'], say: 'また来る', price: 900, s5: [8, 7, 6, 5, 9] });
assert.deepEqual(up.eats[1].s, [9, 7, 6]); assert.deepEqual(up.eats[2].s, [1, 2, 3]); assert.deepEqual(up.visits[0], visit('p', 'A', '2026-12-25'));
const up2 = C.upgrade(up.visits, up.eats); assert(up2.visits.every((v, i) => v === up.visits[i]) && up2.eats.every((e, i) => e === up.eats[i]));   // 2回目は何も変えない
const lost = C.upgrade([{ id: 'p', after: 'done', say: 'A', tags: ['x'] }], [o5('1', 'p', [5, 5, 5, 5, 5], { say: 'B', tags: ['y'] })]).eats[0]; assert.deepEqual([lost.say, lost.tags], ['B／A', ['y', 'x']]);   // 言葉を落とさない

// 5. Googleマップの共有
const L = 'https://maps.app.goo.gl/AbC123xyz', S = (...a) => { const r = C.parseShare(...a); return [r.name, r.map]; };
for (const [a, want] of [
  [['麺処ひなた', `麺処ひなた\n${L}`, null], '麺処ひなた'], [[null, `麺処ひなた ${L}`, null], '麺処ひなた'], [['', `麺処ひなた\n03-1234-5678\n${L}`], '麺処ひなた'],
  [[null, `麺処ひなた 03-1234-5678 ${L}`], '麺処ひなた'], [[null, `MacDonald 0114 029 6313 ${L}`], 'MacDonald'], [[null, `麺処ひなた\n〒150-0001 東京都渋谷区1-2-3\n${L}`], '麺処ひなた'],
  [[null, `麺処ひなた 〒150-0001 東京都渋谷区1-2-3 ${L}`], '麺処ひなた'], [['麺処ひなた - Google マップ', null, L], '麺処ひなた'], [['Google マップ', `麺処ひなた\n${L}`], '麺処ひなた'],
  [[null, `麺処ひなた · 4.2★(120) · ラーメン屋\n${L}`], '麺処ひなた'], [[null, `麺処ひなた 4.2★\n${L}`], '麺処ひなた'], [[null, `一蘭 渋谷店\n${L}`], '一蘭 渋谷店'],
  [[null, `そば処 1924\n${L}`], 'そば処 1924'], [[null, `カフェ・ド・ラ・ペ\n${L}`], 'カフェ・ド・ラ・ペ'], [[null, `7-11 Cafe\n${L}`], '7-11 Cafe'], [[null, L], '']
]) assert.deepEqual(S(...a), [want, L], JSON.stringify(a));
const long = 'https://www.google.com/maps/place/%E9%BA%BA%E5%87%A6+%E3%81%B2%E3%81%AA%E3%81%9F/@35.6,139.7,17z';
assert.deepEqual(S(null, long), ['麺処 ひなた', long]);
assert.deepEqual(S(null, 'ひなた https://evil.example/maps/'), ['ひなた', null]); assert.deepEqual(S(null, null, null), ['', null]);
for (const x of ['javascript:alert(1)', 'http://maps.app.goo.gl/a', 'https://maps.app.goo.gl.evil.com/a', 'https://google.com.evil.com/maps', 'https://www.google.com/url?q=x', undefined, '']) assert.equal(C.mapUrl(x), null, x);
assert(C.parseShare('あ'.repeat(500)).name.length === 60);
console.log(`OK（点の組み合わせ ${n} 通り、順位、速報、日付、マップの共有、前の記録の引き継ぎ）`);
