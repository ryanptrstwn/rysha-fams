importScripts('./firebase-config.js');
const FC=self.RYSHA_FIREBASE_CONFIG||{},FC_READY=['apiKey','authDomain','projectId','messagingSenderId','appId'].every(k=>Boolean(FC[k]));
if(FC_READY){importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js','https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');firebase.initializeApp({apiKey:FC.apiKey,authDomain:FC.authDomain,projectId:FC.projectId,messagingSenderId:FC.messagingSenderId,appId:FC.appId});firebase.messaging().onBackgroundMessage(payload=>{const d=payload.data||{};self.registration.showNotification(d.title||'Rysha Fams',{body:d.body||'Ada pembaruan keluarga.',icon:'./rysha-mark.png',badge:'./icon-192.png',tag:d.tag||'rysha-family',data:{url:d.url||'./index.html'}})})}
const CACHE='rysha-fams-shell-v26';
const CORE=['./','./index.html','./cloud-v2.js','./firebase-config.js','./push-notifications.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./family-home.png','./rysha-mark.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.includes('/rest/v1/')||u.pathname.includes('/auth/v1/')||u.pathname.includes('/realtime/'))return;
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(r=>{if(r.ok&&e.request.mode==='navigate'){const copy=r.clone();caches.open(CACHE).then(c=>c.put('./index.html',copy))}return r}).catch(()=>caches.match('./index.html'))));
});
self.addEventListener('notificationclick',e=>{e.notification.close();const target=new URL(e.notification.data?.url||'./index.html',self.registration.scope).href;e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{const tab=clients.find(c=>c.url.startsWith(self.registration.scope));if(tab){tab.focus();return tab.navigate(target)}return self.clients.openWindow(target)}))});








