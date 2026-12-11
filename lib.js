// Reine Fachlogik ohne DOM und ohne IndexedDB. Läuft im Browser und in Node (Tests).
// Alle Zeiten sind Ortszeiten (Wanduhr-Zeit am Reiseziel), es gibt keine Zeitzonenrechnung.
// Minutenwerte entstehen über Date.UTC und sind deshalb unabhängig von Sommerzeitwechseln.

export const p2=n=>String(n).padStart(2,'0');
const parts=(d,t)=>{const[y,m,dd]=d.split('-').map(Number),[h,mi]=(t||'00:00').split(':').map(Number);return[y,m-1,dd,h||0,mi||0]};
/** Minuten seit 1970 als Wanduhr-Zeit; null ohne Datum. */
export const toMin=(d,t)=>d?Math.floor(Date.UTC(...parts(d,t))/6e4):null;
/** Minuten seit Mitternacht aus "HH:MM". */
export const hm=t=>{const[h,m]=(t||'0:0').split(':').map(Number);return(h||0)*60+(m||0)};
export const addDays=(d,n)=>{const[y,m,dd]=d.split('-').map(Number),x=new Date(Date.UTC(y,m-1,dd+n));return`${x.getUTCFullYear()}-${p2(x.getUTCMonth()+1)}-${p2(x.getUTCDate())}`};
/** Lokales Datum als YYYY-MM-DD (nicht UTC, damit der Tageswechsel stimmt). */
export const todayStr=(now=new Date())=>`${now.getFullYear()}-${p2(now.getMonth()+1)}-${p2(now.getDate())}`;
/** Wanduhr-Minuten für "jetzt" in der Zeit des Geräts. */
export const nowMin=(now=new Date())=>toMin(todayStr(now),`${p2(now.getHours())}:${p2(now.getMinutes())}`);
/** Tage von today bis d (negativ = vorbei). */
export const daysUntil=(d,today=todayStr())=>Math.round((toMin(d)-toMin(today))/1440);

export const NO_PLAN=['Idee','Unterkunft','Mietwagen','Hinweis','Aufgabe'];

// ---------------------------------------------------------------- Plan
/** Plan-Einträge, die sich zeitlich überschneiden (Menge von IDs). */
export function overlaps(items){
 const L=items.filter(i=>i.date&&i.time&&!NO_PLAN.includes(i.type)).map(i=>{const s=toMin(i.date,i.time);return{id:i.id,s,e:i.end?toMin(i.endDate||i.date,i.end):s+(i.dur||0)}}),r=new Set;
 L.forEach(a=>L.forEach(b=>{if(a.id<b.id&&a.s<b.e&&b.s<a.e)r.add(a.id).add(b.id)}));return r}

/** Zeilen je Tag: mehrtägige Einträge erscheinen am Start (s), an Zwischentagen (c) und am Ende (e). Einträge ohne Datum: d=''. */
export function expand(items,extra=[]){
 const R=[];
 for(const i of items){
  if(!i.date){R.push({i,d:'',k:'s',t:''});continue}
  R.push({i,d:i.date,k:'s',t:i.time||''});
  if(i.endDate&&i.endDate>i.date){for(let d=addDays(i.date,1);d<i.endDate;d=addDays(d,1))R.push({i,d,k:'c',t:''});R.push({i,d:i.endDate,k:'e',t:i.end||''})}}
 R.push(...extra);
 const key=r=>(r.d||'9999-99-99')+' '+(r.t||'00:00');
 return R.sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0)}

/** Offene Aufgaben mit Fälligkeitsdatum als Plan-Zeilen. */
export const taskRows=tasks=>tasks.filter(t=>t.due&&!t.done).map(t=>({i:{...t,type:'Aufgabe',date:t.due,_task:true},d:t.due,k:'s',t:''}));

export function rlabel(r){
 const i=r.i,ac=i.type==='Unterkunft';
 if(r.k==='c')return ac?'Übernachtung':'läuft';
 if(r.k==='e')return(ac?'Check-out ':'Ankunft ')+(i.end||'');
 return i.endDate&&i.endDate>i.date?(ac?'Check-in ':'ab ')+(i.time||''):(i.time||'')+(i.end?'–'+i.end:'')}

/** Tage zwischen zwei Datumstexten (b − a). */
export const daysBetween=(a,b)=>Math.round((toMin(b)-toMin(a))/1440);

/** Schlanke Zeile statt Karte im Tagesplan: mehrtägige Unterkünfte und Mietwagen (alle Tage) sowie Zwischentage anderer mehrtägiger Einträge.
 *  Liefert {lead,tail} (Text vorn fett, Text hinten gedämpft) oder null, wenn die Zeile eine normale Zeile bleibt. */
export function slimRow(r){
 const i=r.i;if(!i||i._task||!i.date||!i.endDate||i.endDate<=i.date)return null;
 const ac=i.type==='Unterkunft',mc=i.type==='Mietwagen',n=daysBetween(i.date,i.endDate),k=daysBetween(i.date,r.d)+1;
 if(!ac&&!mc)return r.k==='c'?{lead:'läuft',tail:''}:null;
 if(r.k==='s')return{lead:(ac?'Check-in ':'Abholung ')+(i.time||'').trim(),tail:ac?`${n} ${n===1?'Nacht':'Nächte'}`:`${n} ${n===1?'Tag':'Tage'}`};
 if(r.k==='c')return{lead:ac?'Übernachtung':'Mietwagen',tail:`${ac?'Nacht':'Tag'} ${k} von ${n}`};
 return{lead:(ac?'Check-out ':'Rückgabe ')+(i.end||'').trim(),tail:''}}

/** Freie Zeitfenster zwischen terminierten Einträgen eines Tages. Rückgabe: Map Zeile -> freie Minuten davor. */
export function dayGaps(rows,min=30){
 const out=new Map();let prev=null;
 for(const r of rows){
  const i=r.i;if(!r.t||r.k==='c'||NO_PLAN.includes(i.type))continue;
  const st=toMin(r.d,r.t),en=r.k==='s'&&!(i.endDate&&i.endDate>i.date)&&i.end?toMin(r.d,i.end):st+(r.k==='s'?(i.dur||0):0);
  if(prev!=null&&st-prev>=min)out.set(r,st-prev);
  prev=prev==null?en:Math.max(prev,en)}
 return out}

/** Layout für die Timeline eines Tages. Blöcke mit Spalte/Spaltenanzahl für Überlappungen; untimed = Einträge ohne Uhrzeit. */
export function timelineLayout(rows,minBlock=30){
 const untimed=[],B=[];
 for(const r of rows){
  if(r.k==='c'||!r.t||NO_PLAN.includes(r.i.type)){untimed.push(r);continue}
  const s=hm(r.t);let e;
  if(r.k==='s'){e=r.i.endDate&&r.i.endDate>r.i.date?1440:r.i.end?hm(r.i.end):s+(r.i.dur||0)}else e=s;
  B.push({r,start:s,end:Math.max(e,s+minBlock),real:e})}
 B.sort((a,b)=>a.start-b.start||a.end-b.end);
 let cl=[],ce=-1;const flush=()=>{const n=Math.max(0,...cl.map(b=>b.col))+1;cl.forEach(b=>b.cols=n);cl=[]};
 for(const b of B){
  if(b.start>=ce&&cl.length){flush();ce=-1}
  const used=new Set(cl.filter(x=>x.end>b.start).map(x=>x.col));let c=0;while(used.has(c))c++;
  b.col=c;cl.push(b);ce=Math.max(ce,b.end)}
 if(cl.length)flush();
 const lo=B.length?Math.max(0,Math.floor(Math.min(...B.map(b=>b.start))/60)*60):0,hi=B.length?Math.min(1440,Math.ceil(Math.max(...B.map(b=>b.end))/60)*60):0;
 return{lo,hi,blocks:B,untimed}}

/** Freie Zeitfenster (von/bis in Minuten seit Mitternacht) zwischen den Blöcken einer Timeline. */
export function freeIntervals(blocks,min=30){
 const out=[];let end=null;
 for(const b of[...blocks].sort((a,b)=>a.start-b.start)){if(end!=null&&b.start-end>=min)out.push({from:end,to:b.start});end=end==null?b.real:Math.max(end,b.real)}
 return out}

// ---------------------------------------------------------------- Stationen
/** Station, deren Zeitraum das Datum enthält (früheste zuerst). */
export const stationFor=(date,stations)=>[...stations].filter(s=>s.start&&s.end&&s.start<=date&&date<=s.end).sort((a,b)=>a.start.localeCompare(b.start))[0]||null;
/** Station eines Eintrags: ausdrücklich gewählt, sonst über den Zeitraum. */
export const itemStation=(item,date,stations)=>stations.find(s=>s.id===item.stationId)||(date?stationFor(date,stations):null);
/** Gruppiert Plan-Zeilen nach Stationen (Reihenfolge des ersten Auftretens). */
export function groupByStation(rows,stations){
 const M=new Map();
 for(const r of rows){const s=itemStation(r.i,r.d,stations),key=s?s.id:'',t=M.get(key)||{station:s,title:s?s.name:'Ohne Station',rows:[]};t.rows.push(r);M.set(key,t)}
 return[...M.values()]}
/** Stationen nach Beginn, ohne Zeitraum nach Reihenfolge. */
export const sortStations=st=>[...st].sort((a,b)=>(a.start||'9999').localeCompare(b.start||'9999')||(a.order??0)-(b.order??0)||a.name.localeCompare(b.name));

// ---------------------------------------------------------------- Ideen & Orte
export const KINDS=['Restaurant','Café','Sehenswürdigkeit','Aktivität','Einkaufen','Hinweis','Unterkunft','Sonstiges'];
export function guessKind(cat=''){
 const c=cat.toLowerCase();
 if(/restaurant|essen|imbiss|fast.?food|street.?food/.test(c))return'Restaurant';
 if(/caf[eé]|bar|kaffee|bakery|bäckerei|pub/.test(c))return'Café';
 if(/hotel|unterkunft|hostel|guest|apartment|resort/.test(c))return'Unterkunft';
 if(/shop|markt|market|supermarkt|laden|mall|einkauf/.test(c))return'Einkaufen';
 if(/museum|sehensw|attraction|tempel|temple|park|strand|beach|viewpoint|monument|castle|schloss|kirche|church/.test(c))return'Sehenswürdigkeit';
 if(/aktiv|tour|activity|sport|spa|massage/.test(c))return'Aktivität';
 return'Sonstiges'}

// ---------------------------------------------------------------- Erinnerungen
/** Buchungsarten in fünf Gruppen für das Formular: g Name, seg Teilstrecken (Von/Nach), l Beschriftung der Unterauswahl, t gespeicherte Arten [Wert, Anzeige]. Die gespeicherten Arten bleiben unverändert. */
export const BOOK_GROUPS=[
 {g:'Unterkunft',t:[['Unterkunft','Unterkunft']]},
 {g:'Flug',seg:1,t:[['Flug','Flug']]},
 {g:'Bahn, Bus, Fähre',seg:1,l:'Verkehrsmittel',t:[['Zug','Zug'],['Bus','Bus'],['Fähre','Fähre'],['Transfer','Transfer (Taxi, Shuttle)']]},
 {g:'Mietwagen',t:[['Mietwagen','Mietwagen']]},
 {g:'Restaurant, Aktivität, Sonstiges',l:'Genauer',t:[['Restaurantreservierung','Restaurant (Reservierung)'],['Aktivität','Aktivität'],['Eintrittskarte','Eintrittskarte / Ticket'],['Sonstige Buchung','Sonstiges']]}];
/** Gruppe einer gespeicherten Buchungsart (unbekannt → Unterkunft). */
export const bookGroup=type=>BOOK_GROUPS.find(x=>x.t.some(y=>y[0]===type))||BOOK_GROUPS[0];
/** Eingaben beim Wechsel der Art mitnehmen: Teilstrecken ↔ Datum/Uhrzeit (erstes Segment). Schreibt nichts, liefert eine Kopie. */
export const carryBooking=(o,type)=>{
 const a=!!bookGroup(o.type).seg,b=!!bookGroup(type).seg,n={...o,type};
 if(a&&!b){const s=Array.isArray(o.segs)?o.segs[0]||{}:{};n.date=s.date||'';n.time=s.time||'';n.endDate='';n.end='';n.segs=[]}
 else if(!a&&b){n.segs=o.date?[{date:o.date,time:o.time||''}]:[];for(const k of['date','time','endDate','end'])delete n[k]}
 if(b||type==='Mietwagen')delete n.placeId; // dort gibt es kein Ortsfeld
 return n};
export const REMIND_OPTS=[['','Keine Erinnerung'],['15','15 Minuten vorher'],['60','1 Stunde vorher'],['180','3 Stunden vorher'],['1440','1 Tag vorher'],['2880','2 Tage vorher'],['10080','1 Woche vorher']];
const lead=v=>v===''||v==null||isNaN(+v)?null:+v;
/** Alle konfigurierten Erinnerungen als Liste {key,tripId,title,at,...} (at = Wanduhr-Minuten), nach Zeit sortiert.
 *  Ohne Uhrzeit gilt 08:00 (Aufgaben 09:00). */
export function collectReminders({trips=[],items=[],tasks=[]}){
 const R=[],add=(key,tripId,title,at,refType,refId,l)=>R.push({key,tripId,title,at:at-l,refType,refId,lead:l});
 for(const t of trips){const l=lead(t.remind);if(l!=null&&t.start&&!t.arch)add('t:'+t.id,t.id,'Abreise: '+t.name,toMin(t.start,'08:00'),'trip',t.id,l)}
 for(const i of items){const l=lead(i.remind);if(l==null||!i.date)continue;
  const multi=i.endDate&&i.endDate>i.date&&['Unterkunft','Mietwagen'].includes(i.type);
  add(`i:${i.id}:s`,i.tripId,(multi?(i.type==='Unterkunft'?'Check-in: ':'Abholung: '):'')+i.title,toMin(i.date,i.time||'08:00'),'item',i.id,l);
  if(multi)add(`i:${i.id}:e`,i.tripId,(i.type==='Unterkunft'?'Check-out: ':'Rückgabe: ')+i.title,toMin(i.endDate,i.end||'08:00'),'item',i.id,l)}
 for(const k of tasks){const l=lead(k.remind);if(l!=null&&k.due&&!k.done)add('k:'+k.id,k.tripId,'Aufgabe: '+k.title,toMin(k.due,'09:00'),'task',k.id,l)}
 return R.sort((a,b)=>a.at-b.at)}
/** Teilt in fällige (bis 24 h zurück) und anstehende (bis days Tage voraus). ack = Menge bereits bestätigter Schlüssel+Zeit. */
export function splitReminders(list,now,{days=7,ack=new Set()}={}){
 const due=[],upcoming=[];
 for(const r of list){const id=r.key+'@'+r.at;if(r.at<=now&&r.at>now-1440){if(!ack.has(id))due.push(r)}else if(r.at>now&&r.at<=now+days*1440)upcoming.push(r)}
 return{due,upcoming}}
export const fmtAt=at=>{const d=new Date(at*6e4);return`${p2(d.getUTCDate())}.${p2(d.getUTCMonth()+1)}. ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`};

// ---------------------------------------------------------------- Backup-Hinweis
/** true, wenn Daten vorhanden sind und das letzte Backup älter als days Tage ist (oder fehlt). */
export const backupDue=(last,hasData,now=Date.now(),days=30)=>!!hasData&&(!last||now-last>days*864e5);

// ---------------------------------------------------------------- Geld
/** Betrag deutsch mit Tausenderpunkt und zwei Nachkommastellen: 1510 → „1.510,00“. */
export const fmtNum=n=>Number(n).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
/** Betrag aus einer Eingabe: „1.510,00“, „1510,5“, „1 510,00 €“, „1,510.00“, „12.50“ → Zahl (auf Cent gerundet). Leer → null, unlesbar → NaN.
 *  Ein einzelner Punkt mit genau drei Ziffern danach („1.510“) gilt als Tausenderpunkt, sonst als Dezimalpunkt; ein einzelnes Komma ist immer das Dezimalzeichen. */
export function parseMoney(v){
 if(v==null)return null;if(typeof v==='number')return Number.isFinite(v)?Math.round(v*100)/100:NaN;
 const raw=String(v).trim();if(!raw)return null;
 let t=raw.replace(/[\s\u00a0\u202f']/g,'').replace(/[^\d.,+-]/g,''),neg=/^-/.test(t);t=t.replace(/[+-]/g,'');
 if(!/\d/.test(t))return NaN;
 const d=t.lastIndexOf('.'),c=t.lastIndexOf(',');
 if(d>=0&&c>=0){const dec=Math.max(d,c);t=t.slice(0,dec).replace(/[.,]/g,'')+'.'+t.slice(dec+1).replace(/[.,]/g,'')}
 else if(c>=0)t=(t.match(/,/g).length>1)?t.replace(/,/g,''):t.replace(',','.');
 else if(d>=0){const n=t.match(/\./g).length,tail=t.length-d-1;t=n>1||(tail===3&&/^[1-9]\d{0,2}\./.test(t))?t.replace(/\./g,''):t}
 const n=Number(t);return Number.isFinite(n)?Math.round((neg?-n:n)*100)/100:NaN}
/** "2.500 THB (ca. 66 €)": Original bleibt immer stehen, EUR ist zusätzlich und abschaltbar. */
export function money(price,cur,rates,showEur=true){
 if(price==null||price==='')return'';const c=(cur||'EUR').toUpperCase();let s=`${fmtNum(price)} ${c}`;
 if(showEur&&c!=='EUR'&&rates?.[c])s+=` (ca. ${Math.round(price*rates[c]).toLocaleString('de-DE')} €)`;return s}
/** Summen je Originalwährung. */
export function sumByCurrency(bookings){const o={};for(const b of bookings){if(b.price==null||b.status==='storniert')continue;const c=(b.cur||'EUR').toUpperCase();o[c]=(o[c]||0)+b.price}return o}
/** Summe in EUR oder null, wenn für eine Währung kein Kurs vorliegt. */
export function totalEur(sums,rates){let t=0;for(const[c,v]of Object.entries(sums)){if(c==='EUR')t+=v;else if(rates?.[c])t+=v*rates[c];else return null}return t}

// ---------------------------------------------------------------- ICS
const icsEsc=s=>String(s??'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n');
const enc=new TextEncoder();
/** Faltet Zeilen auf höchstens 75 Oktette (RFC 5545). */
export function fold(line){
 if(enc.encode(line).length<=75)return line;
 const out=[];let cur='',len=0,max=75;
 for(const ch of line){const l=enc.encode(ch).length;if(len+l>max){out.push(cur);cur=' ';len=1;max=75}cur+=ch;len+=l}
 out.push(cur);return out.join('\r\n')}
const dt=(d,t)=>d.replace(/-/g,'')+'T'+(t||'00:00').replace(':','')+'00';
const dd=d=>d.replace(/-/g,'');
const trig=m=>m<0?`-PT${-m}M`:`PT${m}M`;
/** Erzeugt eine ICS-Datei. Erinnerungen werden als VALARM eingetragen: die Kalender-App löst sie zuverlässig aus. */
export function buildIcs({trips=[],items=[],tasks=[],stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',name='Reiseplaner'}){
 const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Reiseplaner//DE','CALSCALE:GREGORIAN','X-WR-CALNAME:'+icsEsc(name)];
 const ev=(uid,summary,start,end,remind,allDayAt,loc,desc)=>{
  L.push('BEGIN:VEVENT','UID:'+uid+'@reiseplaner','DTSTAMP:'+stamp,start,...(end?[end]:[]),'SUMMARY:'+icsEsc(summary));
  if(loc)L.push('LOCATION:'+icsEsc(loc));if(desc)L.push('DESCRIPTION:'+icsEsc(desc));
  const l=lead(remind);if(l!=null)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(summary),'TRIGGER:'+trig(allDayAt!=null?allDayAt-l:-l),'END:VALARM');
  L.push('END:VEVENT')};
 for(const t of trips)ev('trip-'+t.id,t.name,'DTSTART;VALUE=DATE:'+dd(t.start),'DTEND;VALUE=DATE:'+dd(addDays(t.end,1)),t.remind,480,t.dest);
 for(const i of items){if(!i.date)continue;
  const sum=i.title,loc=i.place||'';
  if(i.time){const e=i.end?dt(i.endDate||i.date,i.end):i.dur?(()=>{const m=toMin(i.date,i.time)+i.dur,x=new Date(m*6e4);return`${x.getUTCFullYear()}${p2(x.getUTCMonth()+1)}${p2(x.getUTCDate())}T${p2(x.getUTCHours())}${p2(x.getUTCMinutes())}00`})():null;
   ev('item-'+i.id,sum,'DTSTART:'+dt(i.date,i.time),e?'DTEND:'+e:null,i.remind,null,loc)}
  else ev('item-'+i.id,sum,'DTSTART;VALUE=DATE:'+dd(i.date),'DTEND;VALUE=DATE:'+dd(addDays(i.endDate||i.date,1)),i.remind,480,loc)}
 for(const k of tasks){if(!k.due||k.done)continue;ev('task-'+k.id,'Aufgabe: '+k.title,'DTSTART;VALUE=DATE:'+dd(k.due),'DTEND;VALUE=DATE:'+dd(addDays(k.due,1)),k.remind,540,'',k.desc)}
 L.push('END:VCALENDAR');return L.map(fold).join('\r\n')+'\r\n'}
