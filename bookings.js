// Buchungen mit Segmenten. Jede Buchung erzeugt ihre Plan-Einträge automatisch (auto:1).
import*as D from './db.js';
import*as L from './lib.js';
import{esc,fd,rows,S,cost,form,card,fab,placeOpts,route}from './ui.js';
import{refreshRates}from './extras.js';

export const BT=['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurantreservierung','Aktivität','Eintrittskarte','Sonstige Buchung'];
export const bdate=b=>b.date||b.segs?.[0]?.date||'';
const ITEM_TYPE={Restaurantreservierung:'Restaurant','Sonstige Buchung':'Sonstiges',Eintrittskarte:'Ticket'};

/** Erzeugt die Plan-Einträge einer Buchung neu. Von Hand angelegte, nur verknüpfte Einträge bleiben unberührt. */
export async function genItems(b){
 for(const x of await rows('items',b.tripId))if(x.bookingId===b.id&&x.auto)await D.del('items',x.id);
 if(b.status==='storniert')return;
 const base={tripId:b.tripId,bookingId:b.id,auto:1,remind:b.remind||''},segs=Array.isArray(b.segs)?b.segs:[];
 if(D.SEG.includes(b.type)){
  for(const[i,s]of segs.entries())if(s.date)await D.put('items',{...base,type:b.type,title:`${s.from||'?'} → ${s.to||'?'}${s.nr?' ('+s.nr+')':''}`,date:s.date,time:s.time,endDate:s.endDate||'',end:s.end,seg:i,segId:s.id})}
 else if(b.date)await D.put('items',{...base,type:ITEM_TYPE[b.type]||b.type,title:b.title,placeId:b.placeId,date:b.date,time:b.time,endDate:b.endDate||'',end:b.end})}

export async function bookingForm(t,type,b={}){
 const pls=await rows('places',t.id),sg=D.SEG.includes(type),ac=type==='Unterkunft',mc=type==='Mietwagen';
 const f=[sg?{k:'title',l:'Bezeichnung (optional)'}:{k:'title',l:ac?'Name der Unterkunft':'Bezeichnung',r:1},
  !sg&&!mc?{k:'placeId',l:ac?'Unterkunft aus Orten':'Ort (optional)',t:'select',o:placeOpts(pls)}:null,
  ...(sg?[{k:'segs',t:'segs'}]:[{k:'date',l:ac?'Check-in':mc?'Abholung am':'Datum',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},...(ac||mc?[{k:'endDate',l:ac?'Check-out':'Rückgabe am',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1}]:[])]),
  {k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungsnummer'},{k:'status',l:'Status',t:'select',o:['bestätigt','offen','storniert']},
  {k:'price',l:'Preis',t:'number',h:1},{k:'cur',l:'Währung (z. B. EUR, THB)',h:1},{k:'paid',l:'bezahlt',t:'checkbox'},
  {k:'remind',l:ac?'Erinnerung (Check-in / Check-out)':'Erinnerung',t:'select',o:L.REMIND_OPTS}];
 const base={tripId:t.id,type,status:'bestätigt',cur:'EUR',...(!sg&&{date:t.start}),...b,segs:Array.isArray(b.segs)?b.segs:[]};
 const o=await form((b.id?'Buchung bearbeiten: ':'Neue Buchung: ')+type,f,{...base,__t:t,__d:t.start});if(!o)return;
 o.cur=(o.cur||'EUR').trim().toUpperCase();
 if(sg&&!o.title)o.title=o.segs.length?`${type}: ${o.segs[0].from||'?'} → ${o.segs.at(-1).to||'?'}`:type;
 await genItems(await D.put('bookings',o))}

export async function bookTab(c,t){
 const bk=(await rows('bookings',t.id)).sort((a,b)=>bdate(a).localeCompare(bdate(b)));
 c.innerHTML='<h2>Buchungen</h2>'+(bk.map(b=>card('booking',b.id,esc(b.title),`${esc(b.type)} · ${esc(b.status)} · ${fd(bdate(b))}${b.endDate&&b.endDate!==b.date?' → '+fd(b.endDate):''} ${cost(b)}${b.paid?' ✓':''}`)).join('')||'<p class="mut">Noch keine Buchungen. Tippe auf +.</p>')+fab
 // Fehlende Wechselkurse online nachholen (Originalbeträge bleiben unberührt); danach neu zeichnen
 refreshRates(bk.map(x=>(x.cur||'EUR').toUpperCase())).then(r=>{if(r.ch&&location.hash.includes('/bookings'))route()}).catch(()=>{})}
