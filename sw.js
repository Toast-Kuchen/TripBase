// Service Worker: legt die App beim Installieren komplett in den Cache (Cache-First) und läuft danach offline.
// V wird vom Build bzw. Dev-Server aus dem Dateiinhalt gesetzt; A ist die Liste der vorab geladenen Dateien (wird von „npm run check“ geprüft).
const V='reiseplaner-dev';
const A=['./','index.html','manifest.webmanifest','style.css','app.js','db.js','lib.js','zip.js','backup.js','ui.js','places.js','plan.js','bookings.js','sheet.js','extras.js','share.js','reminders.js','map.js','settings.js','tabs.js','invoice.js','icons.js','icon-180.png','icon-192.png','icon-512.png','vendor/leaflet/leaflet.css','vendor/leaflet/leaflet.js','vendor/leaflet/images/layers.png','vendor/leaflet/images/layers-2x.png','vendor/leaflet/images/marker-icon.png','vendor/leaflet/images/marker-icon-2x.png','vendor/leaflet/images/marker-shadow.png','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return; // externe Dienste (Karten, Wetter, Suche) gehen direkt ins Netz
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('index.html'):Response.error())))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(l=>l[0]?l[0].focus():self.clients.openWindow('./')))});
