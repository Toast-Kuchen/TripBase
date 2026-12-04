// Erinnerungen. Eine PWA ohne Server kann auf iOS keine Benachrichtigungen im Hintergrund zustellen.
// Deshalb gibt es drei Wege: (1) Hinweise in der App (Übersicht/Dashboard), (2) Mitteilung, solange die App geöffnet ist,
// (3) ICS-Export mit Alarmen: die Kalender-App löst diese zuverlässig aus.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,toast,route}from './ui.js';

let timers=[];
export async function allReminders(){const[trips,items,tasks]=await Promise.all(['trips','items','tasks'].map(D.all));return L.collectReminders({trips,items,tasks})}
export const ackSet=async()=>new Set((await D.get('settings','remAck'))?.v||[]);
export async function ack(id){const a=[...await ackSet(),id].slice(-300);await D.put('settings',{id:'remAck',v:a})}
export const notifyState=()=>typeof Notification==='undefined'?'unsupported':Notification.permission;
export async function requestNotify(){if(typeof Notification==='undefined')return'unsupported';return Notification.requestPermission()}

/** HTML-Karte mit fälligen und anstehenden Erinnerungen (optional nur einer Reise). Leer, wenn es nichts gibt. */
export async function remindersCard(tripId){
 const list=(await allReminders()).filter(r=>!tripId||r.tripId===tripId),a=await ackSet(),{due,upcoming}=L.splitReminders(list,L.nowMin(),{ack:a});
 if(!due.length&&!upcoming.length)return'';
 return`<div class="card" id="remc"><b>🔔 Erinnerungen</b>${due.map(r=>`<div class="row rem due"><div><b>${esc(r.title)}</b><div class="mut">fällig seit ${L.fmtAt(r.at)}</div></div><button class="sm" data-ack="${esc(r.key+'@'+r.at)}">OK</button></div>`).join('')}${upcoming.slice(0,5).map(r=>`<div class="mut rem">${L.fmtAt(r.at)} · ${esc(r.title)}</div>`).join('')}</div>`}
/** Schaltet die OK-Knöpfe einer Erinnerungskarte scharf. */
export function wireAck(root){root.querySelectorAll('[data-ack]').forEach(b=>b.onclick=async()=>{await ack(b.dataset.ack);route()})}

/** Setzt Timer für Erinnerungen der nächsten 24 Stunden. Funktioniert nur, solange die App geöffnet ist. */
export async function scheduleReminders(){
 timers.forEach(clearTimeout);timers=[];
 const now=L.nowMin(),a=await ackSet();
 for(const r of await allReminders()){
  const id=r.key+'@'+r.at;if(a.has(id)||r.at<=now||r.at>now+1440)continue;
  timers.push(setTimeout(()=>fire(r),Math.max(1000,(r.at-now)*60000-new Date().getSeconds()*1000)))}}
async function fire(r){
 toast('🔔 '+r.title);
 if(notifyState()==='granted'){try{const reg=await navigator.serviceWorker?.ready;await reg?.showNotification('Reiseplaner',{body:r.title,tag:r.key,icon:'icon-192.png'})}catch{}}
 route()}
