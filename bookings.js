// Buchungen mit Segmenten. Jede Buchung erzeugt ihre Plan-Einträge automatisch (auto:1).
import*as D from './db.js';
import*as L from './lib.js';
import{esc,fd,rows,S,cost,form,card,fab,placeOpts,route,toast,httpUrl,ic,bdg,sum,memFile}from './ui.js';
import{badgeIc}from './icons.js';
import{refreshRates}from './extras.js';
import{backfill}from './places.js';
import{parseDocument,KINDS,DOC_KINDS,keepText}from './docparse.js';
import{readDoc}from './readdoc.js';

const ls=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
export const BT=['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurantreservierung','Aktivität','Eintrittskarte','Sonstige Buchung'];
export const bdate=b=>b.date||b.segs?.[0]?.date||'';
const ITEM_TYPE={Restaurantreservierung:'Restaurant','Sonstige Buchung':'Sonstiges',Eintrittskarte:'Ticket'};

/** Titel einer Flug-/Zugbuchung; Hin- und Rückreise zum selben Ort als „A ⇄ B“. */
const segTitle=(type,g)=>!g.length?type:g.length>1&&g[0].from&&g[0].to&&g[0].from===g.at(-1).to?`${type}: ${g[0].from} ⇄ ${g[0].to}`:`${type}: ${g[0].from||'?'} → ${g.at(-1).to||'?'}`;

/** Plan-Einträge, die zu einer Buchung gehören (ohne ID; rein, schreibt nichts). */
export function mkItems(b){
 if(b.status==='storniert')return[];
 const base={tripId:b.tripId,bookingId:b.id,auto:1,remind:b.remind||''},segs=Array.isArray(b.segs)?b.segs:[];
 if(D.SEG.includes(b.type))
  return segs.flatMap((s,i)=>s.date?[{...base,type:b.type,title:`${s.from||'?'} → ${s.to||'?'}${s.nr?' ('+s.nr+')':''}`,date:s.date,time:s.time,endDate:s.endDate||'',end:s.end,seg:i,segId:s.id}]:[]);
 return b.date?[{...base,type:ITEM_TYPE[b.type]||b.type,title:b.title,placeId:b.placeId,date:b.date,time:b.time,endDate:b.endDate||'',end:b.end}]:[]}

/** Erzeugt die Plan-Einträge einer Buchung neu. Von Hand angelegte, nur verknüpfte Einträge bleiben unberührt. */
export async function genItems(b){
 for(const x of await rows('items',b.tripId))if(x.bookingId===b.id&&x.auto)await D.del('items',x.id);
 for(const x of mkItems(b))await D.put('items',x)}

/** Buchungsformular. Neue Buchung: Art (5 Gruppen, dann ggf. genauer) wird im Formular gewählt, letzte Art vorbelegt; type/b nur zum Vorbelegen oder Bearbeiten. */
export async function bookingForm(t,type,b={}){
 const pls=await rows('places',t.id),nw=!b.id;
 type=type||b.type||ls('bookType','Unterkunft');if(!BT.includes(type))type='Unterkunft';
 let v={tripId:t.id,status:'bestätigt',cur:'EUR',...b,type,segs:Array.isArray(b.segs)?b.segs:[]};
 for(;;){ // Art wechseln (nur neue Buchung): Dialog mit mitgenommenen Eingaben neu öffnen
  const G=L.bookGroup(v.type),sg=!!G.seg,ac=v.type==='Unterkunft',mc=v.type==='Mietwagen',sub=G.t.length>1;
  if(nw&&!sg&&!v.date)v.date=t.start;
  const f=[nw?{k:'__g',l:'Art',t:'select',o:L.BOOK_GROUPS.map(x=>x.g),sw:1,h:sub}:null,
   sub?{k:'type',l:G.l,t:'select',o:G.t,h:nw}:null,
   sg?{k:'title',l:'Bezeichnung (optional)'}:{k:'title',l:ac?'Name der Unterkunft':'Bezeichnung',r:1},
   !sg&&!mc?{k:'placeId',l:ac?'Unterkunft aus Orten':'Ort (optional)',t:'select',o:placeOpts(pls)}:null,
   ...(sg?[{k:'segs',t:'segs'}]:[{k:'date',l:ac?'Check-in':mc?'Abholung am':'Datum',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},...(ac||mc?[{k:'endDate',l:ac?'Check-out':'Rückgabe am',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1}]:[])]),
   {k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungsnummer'},{k:'status',l:'Status',t:'select',o:['bestätigt','offen','storniert']},
   {k:'price',l:'Preis',t:'money',h:1},{k:'cur',l:'Währung (z. B. EUR, THB)',h:1},{k:'paid',l:'bezahlt',t:'checkbox'},
   {k:'remind',l:ac?'Erinnerung (Check-in / Check-out)':'Erinnerung',t:'select',o:L.REMIND_OPTS}];
  const o=await form(nw?'Neue Buchung':'Buchung bearbeiten: '+v.type,f,{...v,__g:G.g,__t:t,__d:t.start});if(!o)return;
  if(nw&&o.__g!==G.g){v=L.carryBooking(o,L.BOOK_GROUPS.find(x=>x.g===o.__g).t[0][0]);delete v.__g;continue}
  delete o.__g;
  o.cur=(o.cur||'EUR').trim().toUpperCase();
  if(sg&&!o.title)o.title=segTitle(o.type,o.segs);
  lsSet('bookType',o.type);
  await genItems(await D.put('bookings',o));return}}

// ---------------------------------------------------------------- Dokument einlesen
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const KIND_OPTS=Object.entries(KINDS).map(([k,v])=>[k,v[1]]),DOC_OF={unterkunft:'Rechnung',flug:'Buchungsbestätigung',zug:'Buchungsbestätigung',mietwagen:'Buchungsbestätigung',ticket:'Ticket'};
const fin=[{k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungsnummer'},{k:'price',l:'Preis',t:'money',h:1},{k:'cur',l:'Währung (z. B. EUR, THB)',h:1},{k:'paid',l:'bezahlt',t:'checkbox'},{k:'remind',l:'Erinnerung',t:'select',o:L.REMIND_OPTS},{k:'docName',l:'Name des Dokuments',r:1}];

/** Prüfdialog zu einem erkannten Dokument. Die Art lässt sich oben ändern (dann wird neu gelesen). Gibt die Eingaben (inkl. `kind`) oder null zurück. */
async function review(t,x,r,p,bks){
 const kind=p.kind,sg=p.type&&D.SEG.includes(p.type),dts=kind==='sonstig'?[]:kind==='unterkunft'?[p.inDate,p.outDate]:sg?p.segs.flatMap(s=>[s.date,s.endDate]):[p.date,p.endDate];
 let note=r.notes.join(' ');if(r.how==='ocr'&&r.text.trim().length>=20)note=('Per Texterkennung gelesen (Fehler möglich). '+note).trim();
 if(kind==='sonstig')note=(note+' Dieses Dokument wird nur abgelegt; der erkannte Text bleibt durchsuchbar.').trim();
 else note=(note+' '+(p.missing.length?`Nicht erkannt: ${p.missing.join(', ')}. `:'Alles gefunden. ')+'Bitte alle Angaben prüfen.').trim();
 if(dts.some(d=>d&&(d<t.start||d>t.end)))note+=` Achtung: Ein Datum liegt außerhalb der Reise (${fd(t.start)} – ${fd(t.end)}).`;
 const head=[{t:'info',l:note},{k:'kind',l:'Art des Dokuments',t:'select',o:KIND_OPTS,sw:1}],v={kind,docName:x.name,remind:'',__d:t.start,...(kind==='sonstig'?{}:{__t:t})};
 if(kind==='unterkunft')return form('Rechnung prüfen',[...head,{k:'title',l:'Name der Unterkunft',r:1},{k:'address',l:'Adresse'},
   {k:'date',l:'Check-in',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},{k:'endDate',l:'Check-out',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1},
   {k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungs- oder Rechnungsnummer'},{k:'price',l:'Preis',t:'money',h:1},{k:'cur',l:'Währung (z. B. EUR, THB)',h:1},{k:'paid',l:'bezahlt',t:'checkbox'},
   {k:'phone',l:'Telefon',t:'tel'},{k:'url',l:'Website'},{k:'remind',l:'Erinnerung (Check-in / Check-out)',t:'select',o:L.REMIND_OPTS},{k:'docName',l:'Name des Dokuments',r:1}],
   {...v,title:p.name,address:p.address,date:p.inDate,time:p.inTime,endDate:p.outDate,end:p.outTime,provider:p.provider,ref:p.ref,price:p.price,cur:p.cur||'EUR',paid:p.paid,phone:p.phone,url:p.url});
 if(sg)return form(`${p.type} prüfen`,[...head,{k:'title',l:'Bezeichnung (optional)'},{k:'segs',t:'segs'},...fin],{...v,title:'',segs:p.segs.map(s=>({...s,id:D.uid()})),provider:p.provider,ref:p.ref,price:p.price,cur:p.cur,paid:p.paid});
 if(kind==='mietwagen')return form('Mietwagen prüfen',[...head,{k:'title',l:'Bezeichnung',r:1},{k:'date',l:'Abholung am',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},{k:'endDate',l:'Rückgabe am',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1},...fin],
   {...v,title:p.title,date:p.date,time:p.time,endDate:p.endDate,end:p.end,provider:p.provider,ref:p.ref,price:p.price,cur:p.cur,paid:p.paid});
 if(kind==='ticket')return form('Eintrittskarte prüfen',[...head,{k:'title',l:'Bezeichnung',r:1},{k:'date',l:'Datum',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},...fin],
   {...v,title:p.title,date:p.date,time:p.time,provider:p.provider,ref:p.ref,price:p.price,cur:p.cur,paid:p.paid});
 return form('Dokument ablegen',[...head,{k:'docName',l:'Name des Dokuments',r:1},{k:'docKind',l:'Dokumentart',t:'select',o:DOC_KINDS},{k:'date',l:'Datum des Dokuments',t:'date'},
   {k:'bookingId',l:'Zu Buchung (optional)',t:'select',o:[['','— nur zur Reise —'],...bks.map(b=>[b.id,b.title])]}],{...v,docKind:p.docKind,date:p.date,bookingId:''})}

/** Dokument speichern. Gibt false zurück, wenn der Nutzer wegen einer doppelten Buchung abbricht. Ort, Buchung, Plan-Einträge und Dokument gehen in einer Transaktion. */
async function saveDoc(t,x,r,kind,o,pls,bks){
 const doc=(bookingId,k,date='')=>({id:D.uid(),tripId:t.id,name:o.docName,type:x.type||'application/pdf',blob:x,bookingId,segId:'',kind:k,date,text:keepText(r.text)});
 if(kind==='sonstig'){await D.put('docs',doc(o.bookingId||'',o.docKind,o.date||''));toast('Dokument gespeichert.');return true}
 o.cur=(o.cur||'EUR').trim().toUpperCase();
 const type=KINDS[kind][0],dupMsg=b=>`Diese Buchung gibt es schon („${b.title}“, ${fd(bdate(b))}). Trotzdem noch einmal anlegen?`;
 if(kind==='unterkunft'){
  const dup=bks.find(b=>b.type==='Unterkunft'&&b.status!=='storniert'&&((o.ref&&b.ref===o.ref)||(o.date&&b.date===o.date&&norm(b.title)===norm(o.title))));
  if(dup&&!confirm(`Diese Unterkunft ist schon gebucht („${dup.title}“, ${fd(dup.date)}). Trotzdem noch einmal anlegen?`))return false;
  // vorhandenen Ort wiederverwenden (gleicher Name oder gleiche Adresse), leere Felder ergänzen
  const ex=pls.find(p=>norm(p.title)===norm(o.title)||(o.address&&norm(p.address)===norm(o.address))),pl=ex?{...ex}:{id:D.uid(),tripId:t.id,title:o.title,fav:false,src:'manual',updated:Date.now()};
  if(!ex)pl.kind=pl.cat='Unterkunft';
  for(const[k,v]of[['address',o.address],['phone',o.phone],['url',httpUrl(o.url)?o.url:'']])if(v&&!pl[k])pl[k]=v;
  const b={id:D.uid(),tripId:t.id,type,title:o.title,provider:o.provider||'',ref:o.ref||'',status:'bestätigt',date:o.date||'',time:o.time||'',endDate:o.endDate||'',end:o.end||'',
   price:o.price,cur:o.cur,paid:!!o.paid,placeId:pl.id,remind:o.remind||'',segs:[]};
  await D.putAll([['places',pl],['bookings',b],['docs',doc(b.id,DOC_OF[kind])],...mkItems(b).map(i=>['items',i])]);
  toast('Unterkunft gespeichert.');
  if(pl.lat==null)backfill([pl],'places',p=>`${p.title} ${p.address||t.dest}`).then(ch=>{if(ch&&location.hash.includes('/bookings'))route()}).catch(()=>{});
  return true}
 const sg=D.SEG.includes(type),b={id:D.uid(),tripId:t.id,type,title:o.title||'',provider:o.provider||'',ref:o.ref||'',status:'bestätigt',price:o.price,cur:o.cur,paid:!!o.paid,remind:o.remind||'',segs:sg?(o.segs||[]):[]};
 if(sg)b.title||=segTitle(type,b.segs);
 else Object.assign(b,{date:o.date||'',time:o.time||'',endDate:o.endDate||'',end:o.end||'',placeId:''});
 const dup=bks.find(y=>y.type===type&&y.status!=='storniert'&&((b.ref&&y.ref===b.ref)||(sg?y.segs?.[0]?.nr&&y.segs[0].nr===b.segs[0]?.nr&&y.segs[0].date===b.segs[0]?.date:y.date===b.date&&norm(y.title)===norm(b.title))));
 if(dup&&!confirm(dupMsg(dup)))return false;
 await D.putAll([['bookings',b],['docs',doc(b.id,DOC_OF[kind])],...mkItems(b).map(i=>['items',i])]);
 toast(`${type} gespeichert.`);return true}

/** Dokument einlesen: Foto, Scan oder PDF wählen, lesen (auf dem Gerät), Art erkennen, Felder zur Prüfung vorbefüllen und speichern.
 *  Muss synchron aus einem Tippen heraus aufgerufen werden (Dateiauswahl). Nichts verlässt das Gerät; nur der Name samt Adresse einer Unterkunft wird später für die Position gesucht. */
export function importDoc(t,after=route){
 const f=document.createElement('input');f.type='file';f.accept='application/pdf,image/*';
 f.onchange=async()=>{if(!f.files[0])return;
  let x;try{x=await memFile(f.files[0])}catch(e){toast('Die Datei lässt sich nicht lesen: '+(e?.message||e));return}
  const r=await readDoc(x);if(!r)return;
  const year=+(t.start||'').slice(0,4)||0,[pls,bks]=await Promise.all([rows('places',t.id),rows('bookings',t.id)]);
  let kind=null;
  for(;;){
   const p=parseDocument(r.text,{year,kind});
   const o=await review(t,x,r,p,bks);if(!o)return;
   if(o.kind!==p.kind){kind=o.kind;continue}
   if(await saveDoc(t,x,r,p.kind,o,pls,bks))after();
   return}};
 f.click()}

export async function bookTab(c,t){
 const bk=(await rows('bookings',t.id)).sort((a,b)=>bdate(a).localeCompare(bdate(b))),act=bk.filter(b=>b.status!=='storniert'),tot=L.sumByCurrency(act.filter(b=>b.price!=null)),eur=S.eur?L.totalEur(tot,S.rates):null;
 const ST={bestätigt:'ok',offen:'wn',storniert:'no'},sub=b=>`${esc(b.type)} · ${fd(bdate(b))}${b.endDate&&b.endDate!==b.date?' → '+fd(b.endDate):''}${b.price!=null?' · '+cost(b):''}`;
 c.innerHTML=`<div class="row"><div><h2 style="margin:.2em 0 0">Buchungen</h2></div><button class="sm" data-inv>${ic('scan',18)} Dokument einlesen</button></div>`
  +sum(bk.length?`${bk.length} ${bk.length===1?'Buchung':'Buchungen'}`:'',act.length&&act.some(b=>b.paid)?`${act.filter(b=>b.paid).length} bezahlt`:'',eur!=null?'ca. '+Math.round(eur).toLocaleString('de-DE')+' €':'')
  +(bk.map(b=>card('booking',b.id,esc(b.title),sub(b),badgeIc(b.type),`<span class="bds">${bdg(b.status,ST[b.status]||'')}${b.paid&&b.status!=='storniert'?bdg('bezahlt','ok'):''}</span>`)).join('')||'<p class="mut">Noch keine Buchungen. Tippe auf +.</p>')+fab
 // Fehlende Wechselkurse online nachholen (Originalbeträge bleiben unberührt); danach neu zeichnen
 refreshRates(bk.map(x=>(x.cur||'EUR').toUpperCase())).then(r=>{if(r.ch&&location.hash.includes('/bookings'))route()}).catch(()=>{})}
