// 保存した版をすぐ出す（電波が悪い店でも待たせない）。新しい版は裏で丸ごと入れ、次に開いたときから使う。
// docs/ の中身を変えたら node tools/stamp.js で下の番号を更新する（忘れると新しい版が届かない。check.js が見つける）
const C='atoaji-v3-e29b4d10',FONT='atoaji-font',F=['./','index.html','style.css','calc.js','store.js','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('atoaji-v')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
  // 書体は変わらないので、一度取ったら保存した物を使う
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.open(FONT).then(c=>c.match(q).then(m=>m||fetch(q).then(r=>{if(r.ok||r.type==='opaque')c.put(q,r.clone()).catch(()=>{});return r}))));return}
  if(u.origin!==location.origin)return;
  // 画面を開くときは ? より後ろを外す。共有で届いた店名をサーバーへ送らないため
  const k=q.mode==='navigate'&&/\/(index\.html)?$/.test(u.pathname)?'./':q;
  e.respondWith(caches.open(C).then(c=>c.match(k,{ignoreSearch:true})).then(m=>m||fetch(k)))});
// 「後味がまだ」の通知を押したら、後味の画面へ。通知は後味を入れるまで残す
self.addEventListener('notificationclick',e=>{const d=e.notification.data||{};e.waitUntil((async()=>{
  const l=(await self.clients.matchAll({type:'window'})).filter(c=>new URL(c.url).searchParams.has('demo')===!!d.demo);
  if(l[0]){l[0].postMessage({go:d.go});return l[0].focus()}
  return self.clients.openWindow('./'+(d.demo?'?demo':'')+'#/'+d.go)})())});
