// つながるときは新しい版、つながらないときは保存した版を使う。中身を変えたら C の番号を上げる
const C='atoaji-v2',F=['./','index.html','style.css','calc.js','store.js','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('atoaji-v')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
const put=(q,r)=>{if(r.ok||r.type==='opaque'){const c=r.clone();caches.open(C).then(x=>x.put(q,c))}return r};
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
  // 書体は変わらないので、一度取ったら保存した物を使う
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.match(q).then(m=>m||fetch(q).then(r=>put(q,r))));return}
  if(u.origin!==location.origin)return;
  // 画面を開くときは ? より後ろを外して取りに行く。共有で届いた店名をサーバーへ送らないため
  if(q.mode==='navigate'&&/\/(index\.html)?$/.test(u.pathname)){e.respondWith(fetch('./').then(r=>put('./',r)).catch(()=>caches.match('./')));return}
  e.respondWith(fetch(q).then(r=>put(q,r)).catch(()=>caches.match(q,{ignoreSearch:true})))});
