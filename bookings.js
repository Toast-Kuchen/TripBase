// Buchungen mit Segmenten. Jede Buchung erzeugt ihre Plan-Einträge automatisch (auto:1).
import*as D from './db.js';
import*as L from './lib.js';
import{esc,fd,rows,S,cost,form,card,fab,placeOpts,route,toast,httpUrl,ic,bdg,sum}from './ui.js';
import{badgeIc}from './icons.js';
import{refreshRates}from './extras.js';
import{backfill}from './places.js';
import{layoutText,parseInvoice}from './invoice.js';

export const BT=['Flug','Zug','Bus','Mietwagen','Fähre','Transfer','Unterkunft','Restaurantreservierung','Aktivität','Eintrittskarte','Sonstige Buchung'];
export const bdate=b=>b.date||b.segs?.[0]?.date||'';
const ITEM_TYPE={Restaurantreservierung:'Restaurant','Sonstige Buchung':'Sonstiges',Eintrittskarte:'Ticket'};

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

// ---------------------------------------------------------------- Rechnung einlesen
let pdfjs;
/** Text eines PDFs (erste Seiten) mit pdf.js lesen; die Bibliothek wird erst beim ersten Einlesen geladen und liegt lokal (vendor/pdfjs). */
async function pdfText(file,maxPages=6){
 pdfjs??=await import('./vendor/pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false}),pages=[];
 try{const doc=await task.promise;for(let n=1;n<=Math.min(doc.numPages,maxPages);n++){
  const tc=await(await doc.getPage(n)).getTextContent();
  pages.push(tc.items.filter(i=>typeof i.str==='string').map(i=>({str:i.str,x:i.transform[4],y:i.transform[5],w:i.width,h:i.height||Math.hypot(i.transform[2],i.transform[3])})))}}
 finally{await task.destroy()}
 return layoutText(pages)}
const norm=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

/** Rechnung oder Bestätigung einer Unterkunft (PDF) einlesen, Felder zur Prüfung vorbefüllen und danach Ort, Buchung, Plan-Einträge und Dokument zusammen speichern.
 *  Muss synchron aus einem Tippen heraus aufgerufen werden (Dateiauswahl). Nichts verlässt das Gerät; nur der Name samt Adresse wird später für die Position gesucht. */
export function importInvoice(t,after=route){
 const f=document.createElement('input');f.type='file';f.accept='application/pdf';
 f.onchange=async()=>{const x=f.files[0];if(!x)return;
  toast('Rechnung wird gelesen …');
  let r=parseInvoice(''),note='';
  try{const tx=await pdfText(x);if(tx.trim().length<20)note='In diesem PDF steckt kein lesbarer Text (z. B. ein Scan). Bitte die Angaben von Hand eintragen. Das PDF wird trotzdem gespeichert.';else r=parseInvoice(tx)}
  catch(e){console.warn('PDF lesen fehlgeschlagen',e);note='Das PDF konnte nicht gelesen werden. Bitte die Angaben von Hand eintragen. Das PDF wird trotzdem gespeichert.'}
  if(!note)note=(r.missing.length?`Nicht erkannt: ${r.missing.join(', ')}. `:'Alles gefunden. ')+'Bitte alle Angaben prüfen.';
  const out=[r.inDate,r.outDate].some(d=>d&&(d<t.start||d>t.end));
  if(out)note+=` Achtung: Ein Datum liegt außerhalb der Reise (${fd(t.start)} – ${fd(t.end)}).`;
  const pls=await rows('places',t.id),bks=await rows('bookings',t.id);
  const o=await form('Rechnung prüfen',[{t:'info',l:note},{k:'title',l:'Name der Unterkunft',r:1},{k:'address',l:'Adresse'},
   {k:'date',l:'Check-in',t:'date',h:1},{k:'time',l:'Uhrzeit',t:'time',h:1},{k:'endDate',l:'Check-out',t:'date',h:1},{k:'end',l:'Uhrzeit',t:'time',h:1},
   {k:'provider',l:'Anbieter'},{k:'ref',l:'Buchungs- oder Rechnungsnummer'},{k:'price',l:'Preis',t:'number',h:1},{k:'cur',l:'Währung (z. B. EUR, THB)',h:1},{k:'paid',l:'bezahlt',t:'checkbox'},
   {k:'phone',l:'Telefon',t:'tel'},{k:'url',l:'Website'},{k:'remind',l:'Erinnerung (Check-in / Check-out)',t:'select',o:L.REMIND_OPTS},{k:'docName',l:'Name des Dokuments',r:1}],
   {tripId:t.id,type:'Unterkunft',status:'bestätigt',title:r.name,address:r.address,date:r.inDate,time:r.inTime,endDate:r.outDate,end:r.outTime,provider:r.provider,ref:r.ref,
    price:r.price,cur:r.cur||'EUR',paid:r.paid,phone:r.phone,url:r.url,remind:'',docName:x.name,__t:t});
  if(!o)return;
  o.cur=(o.cur||'EUR').trim().toUpperCase();
  const dup=bks.find(b=>b.type==='Unterkunft'&&b.status!=='storniert'&&((o.ref&&b.ref===o.ref)||(o.date&&b.date===o.date&&norm(b.title)===norm(o.title))));
  if(dup&&!confirm(`Diese Unterkunft ist schon gebucht („${dup.title}“, ${fd(dup.date)}). Trotzdem noch einmal anlegen?`))return;
  // vorhandenen Ort wiederverwenden (gleicher Name oder gleiche Adresse), leere Felder ergänzen
  const ex=pls.find(p=>norm(p.title)===norm(o.title)||(o.address&&norm(p.address)===norm(o.address))),pl=ex?{...ex}:{id:D.uid(),tripId:t.id,title:o.title,fav:false,src:'manual',updated:Date.now()};
  if(!ex)pl.kind=pl.cat='Unterkunft';
  for(const[k,v]of[['address',o.address],['phone',o.phone],['url',httpUrl(o.url)?o.url:'']])if(v&&!pl[k])pl[k]=v;
  const b={id:D.uid(),tripId:t.id,type:'Unterkunft',title:o.title,provider:o.provider||'',ref:o.ref||'',status:'bestätigt',date:o.date||'',time:o.time||'',endDate:o.endDate||'',end:o.end||'',
   price:o.price,cur:o.cur,paid:!!o.paid,placeId:pl.id,remind:o.remind||'',segs:[]};
  const doc={id:D.uid(),tripId:t.id,name:o.docName,type:x.type||'application/pdf',blob:x,bookingId:b.id,segId:''};
  await D.putAll([['places',pl],['bookings',b],['docs',doc],...mkItems(b).map(i=>['items',i])]);
  toast('Unterkunft gespeichert.');after();
  if(pl.lat==null)backfill([pl],'places',p=>`${p.title} ${p.address||t.dest}`).then(ch=>{if(ch&&location.hash.includes('/bookings'))route()}).catch(()=>{})};
 f.click()}

export async function bookTab(c,t){
 const bk=(await rows('bookings',t.id)).sort((a,b)=>bdate(a).localeCompare(bdate(b))),act=bk.filter(b=>b.status!=='storniert'),tot=L.sumByCurrency(act.filter(b=>b.price!=null)),eur=S.eur?L.totalEur(tot,S.rates):null;
 const ST={bestätigt:'ok',offen:'wn',storniert:'no'},sub=b=>`${esc(b.type)} · ${fd(bdate(b))}${b.endDate&&b.endDate!==b.date?' → '+fd(b.endDate):''}${b.price!=null?' · '+cost(b):''}`;
 c.innerHTML=`<div class="row"><div><h2 style="margin:.2em 0 0">Buchungen</h2></div><button class="sm" data-inv>${ic('receipt',18)} Rechnung einlesen</button></div>`
  +sum(bk.length?`${bk.length} ${bk.length===1?'Buchung':'Buchungen'}`:'',act.length&&act.some(b=>b.paid)?`${act.filter(b=>b.paid).length} bezahlt`:'',eur!=null?'ca. '+Math.round(eur).toLocaleString('de-DE')+' €':'')
  +(bk.map(b=>card('booking',b.id,esc(b.title),sub(b),badgeIc(b.type),`<span class="bds">${bdg(b.status,ST[b.status]||'')}${b.paid&&b.status!=='storniert'?bdg('bezahlt','ok'):''}</span>`)).join('')||'<p class="mut">Noch keine Buchungen. Tippe auf +.</p>')+fab
 // Fehlende Wechselkurse online nachholen (Originalbeträge bleiben unberührt); danach neu zeichnen
 refreshRates(bk.map(x=>(x.cur||'EUR').toUpperCase())).then(r=>{if(r.ch&&location.hash.includes('/bookings'))route()}).catch(()=>{})}
