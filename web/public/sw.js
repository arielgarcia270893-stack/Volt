const cacheName='volt-prototype-v16';
const staticAssets=['/style.css?v=16','/app.js?v=16','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(staticAssets)).catch(()=>{}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('volt-prototype-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==self.location.origin||!staticAssets.includes(url.pathname+url.search))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||Response.error())));});
self.addEventListener('push',e=>{
 const check=e.data?.text()==='check';
 e.waitUntil(self.registration.showNotification(check?'Volt Executivo':'Nova solicitação de viagem',{body:check?'Os avisos da Volt chegaram ao teu iPhone.':'Toque para abrir as reservas e conferir os detalhes.',icon:'/icon-192.png'}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 e.waitUntil(clients.openWindow('/motorista'));
});
