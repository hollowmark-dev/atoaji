// 計算の点検: node tools/check.js
const assert = require('assert'), C = require('../docs/calc.js');
const stamp = require('./stamp.js');
assert.equal(stamp.now(), stamp.want(), 'docs/ が変わっています。node tools/stamp.js を実行してください');
const map = l => new Map(l.map(x => [x.id, x]));

// 1. 全部の点の組み合わせで、合計が 0〜100 の .0 か .5 になる
let n = 0;
for (let a = 0; a <= 20; a++) for (let b = 0; b <= 20; b++) for (let c = 0; c <= 20; c++) for (let d = 0; d <= 20; d += 5) for (let e = 0; e <= 20; e += 5) {
  const t = C.part([a, b, c, d, e].map(x => x / 2)); assert(t >= 0 && t <= 100 && Number.isInteger(t * 2)); n++;
}
assert.equal(C.part([10, 10, 10, 10, 10]), 100); assert.equal(C.part([5, 5, 5, 5, 5]), 50);
assert.equal(C.part([8.5, 8, 8, 6.5, 7.5]), 80); assert.equal(C.W.reduce((a, b) => a + b) * 10, 100);

// 2. 順位
const visit = (id, shopId, date, after = 'done', at = 1) => ({ id, shopId, date, after, at });
const eat = (id, visitId, dishId, s, v = 0) => ({ id, visitId, dishId, s, v });
const db = {
  shops: map([{ id: 'A' }, { id: 'B' }, { id: 'N', never: true }]),
  dishes: map([['a1', 'A'], ['a2', 'A'], ['a3', 'A'], ['b1', 'B'], ['b2', 'B'], ['n1', 'N']].map(([id, shopId]) => ({ id, shopId, genre: id === 'b2' ? '定食' : 'ラーメン' }))),
  visits: map([visit('v1', 'A', '2026-10-01'), visit('v2', 'A', '2026-11-01'), visit('v3', 'A', '2026-12-01', 'yet'), visit('v4', 'B', '2026-12-02'), visit('v5', 'N', '2026-12-03'), visit('v6', 'B', '2026-12-04', 'skip')]),
  eats: map([
    eat('e1', 'v1', 'a1', [9, 9, 9, 9, 9]), eat('e2', 'v2', 'a1', [8, 8, 8, 8, 8]),        // 新しい80点を使う
    eat('e3', 'v3', 'a1', [10, null, 10, 10, 10]),                                          // 後味待ちは使わない
    eat('e4', 'v1', 'a2', [3, 3, 3, 3, 3], 2),                                              // もう頼まない
    eat('e5', 'v4', 'b1', [7, 9, 8.5, 8, 8.5]),                                             // 80点・後味9で a1 より上
    eat('e6', 'v5', 'n1', [10, 10, 10, 10, 10]),                                            // もう行かない店
    eat('e7', 'v6', 'b2', [9, null, 9, 9, 9])])                                             // 後味を飛ばした
};
assert.equal(C.part(db.eats.get('e5').s), 80);
assert.deepEqual(C.menuRank(db, 'ラーメン').map(r => r.dish.id), ['b1', 'a1']);
assert.deepEqual(C.menuRank(db, 'ラーメン', true).map(r => r.dish.id), ['n1', 'b1', 'a1', 'a2']);
assert.deepEqual(C.menuRank(db, '定食'), []);
const sr = C.shopRank(db, 'ラーメン');
assert.deepEqual(sr.map(r => [r.shop.id, r.pt, r.avg, r.visits]), [['B', 80, 80, 2], ['A', 80, 55, 3]]);
assert.equal(C.nextOrder(db, 'A').dish.id, 'a1');
assert.equal(C.history(db, 'a1').length, 3);

// 3. 速報
assert.deepEqual(C.forecast(db, [8, null, 5, 5, 5], 'ラーメン'), { pt: 47, max: 70, hi: 3, lo: 3, of: 3 });
assert.deepEqual(C.forecast(db, [9, null, 7, 7, 7], 'ラーメン'), { pt: 57, max: 70, hi: 1, lo: 3, of: 3 });
assert.deepEqual(C.forecast(db, [8, 8, 8, 8, 7], 'ラーメン', 'a1'), { pt: 79, max: 100, hi: 2, lo: 2, of: 2 });
assert.deepEqual(C.forecast(db, [5, 5, 5, 5, 5], '寿司'), { pt: 50, max: 100, hi: 1, lo: 1, of: 1 });

// 4. こまごま
assert.equal(C.clamp(7.3), 7.5); assert.equal(C.clamp(-3), 0); assert.equal(C.clamp(12), 10);
assert.equal(C.day('2026-12-06', new Date(2026, 11, 25)), '12月6日'); assert.equal(C.day('2025-01-02', new Date(2026, 0, 1)), '2025年1月2日');
assert.equal(C.ymd(new Date(2026, 0, 1, 0, 5)), '2026-01-01');
assert.equal(C.norm('らーめん ミツカド'), C.norm('ラーメンみつかど'));
const m = C.meters({ lat: 35.681, lng: 139.767 }, { lat: 35.690, lng: 139.767 }); assert(Math.abs(m - 1001) < 5, m);
assert.equal(C.dist(42), '40m'); assert.equal(C.dist(1234), '1.2km');

// 判断なしは「また頼む」の次。「別のにする」「もう頼まない」はすすめない
const nx = (...vs) => { const d = { ...db, eats: map([eat('x1', 'v1', 'a1', [9, 9, 9, 9, 9], vs[0]), eat('x2', 'v1', 'a2', [5, 5, 5, 5, 5], vs[1])]) }; return C.nextOrder(d, 'A')?.dish.id; };
assert.deepEqual([nx(null, 0), nx(null, null), nx(1, null), nx(2, 1)], ['a2', 'a1', 'a2', undefined]);
// 物差し: b1 は 80点（後味を除くと53）、a1 は 80点（同56）
const bs = (s, d) => { const r = C.beside(db, s, 'ラーメン', d); return [r.up?.name && r.up.pt, r.down?.pt, r.up?.pt]; };
assert.deepEqual(bs([8, null, 7, 7, 7]).slice(1), [undefined, 53]); assert.deepEqual(bs([8, null, 8, 7, 7]).slice(1), [53, 56]);
assert.deepEqual(bs([9, null, 9, 9, 9]).slice(1), [56, undefined]); assert.deepEqual(bs([9, null, 9, 9, 9], 'a1').slice(1), [53, undefined]);
assert.deepEqual(bs([9, 9, 9, 9, 9]).slice(1), [80, undefined]); assert.deepEqual(bs([5, 5, 5, 5, 5]).slice(1), [undefined, 80]);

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
console.log(`OK（点の組み合わせ ${n} 通り、順位、速報、日付、マップの共有）`);
