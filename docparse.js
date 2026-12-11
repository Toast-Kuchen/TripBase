// Dokumente erkennen und Felder vorschlagen: Unterkunft, Flug, Zug, Mietwagen, Eintrittskarte/Ticket, sonstige. Rein: kein DOM, kein IndexedDB, läuft in Node.
// Eine Heuristik für typische deutsche und englische Bestätigungen (auch aus Texterkennung, also mit Fehlern). Das Ergebnis ist ein Vorschlag und landet immer im Prüfdialog.
import{addDays,p2}from'./lib.js';
import{findDates,iso,total,parseInvoice,norm,tm,refOf,REFB}from'./invoice.js';

/** Art → Buchungsart der App (null = nur als Dokument ablegen) und Anzeigename. */
export const KINDS={unterkunft:['Unterkunft','Unterkunft (Rechnung/Bestätigung)'],flug:['Flug','Flug'],zug:['Zug','Zug'],mietwagen:['Mietwagen','Mietwagen'],ticket:['Eintrittskarte','Eintrittskarte / Ticket'],sonstig:[null,'Sonstiges Dokument']};
/** Arten für sonstige Dokumente (Feld „Art“ am Dokument). */
export const DOC_KINDS=['Rechnung','Buchungsbestätigung','Ticket','Versicherung','Reisepass / Visum','Sonstiges'];

const AL={LH:'Lufthansa',LX:'SWISS',OS:'Austrian',EW:'Eurowings',DE:'Condor',FR:'Ryanair',U2:'easyJet',W6:'Wizz Air',KL:'KLM',AF:'Air France',BA:'British Airways',IB:'Iberia',VY:'Vueling',TP:'TAP Air Portugal',SK:'SAS',AY:'Finnair',AZ:'ITA Airways',LO:'LOT',TK:'Turkish Airlines',EK:'Emirates',QR:'Qatar Airways',EY:'Etihad',SQ:'Singapore Airlines',TG:'Thai Airways',CX:'Cathay Pacific',NH:'ANA',JL:'Japan Airlines',UA:'United',AA:'American Airlines',DL:'Delta',AC:'Air Canada',SN:'Brussels Airlines',A3:'Aegean',OK:'Czech Airlines',BT:'airBaltic',FI:'Icelandair',DY:'Norwegian','4U':'Germanwings',KM:'Air Malta',JU:'Air Serbia',LG:'Luxair',MS:'EgyptAir',ET:'Ethiopian',QF:'Qantas',MH:'Malaysia Airlines',GA:'Garuda',KE:'Korean Air',OZ:'Asiana',AI:'Air India',SV:'Saudia',WY:'Oman Air',VS:'Virgin Atlantic',PC:'Pegasus',XQ:'SunExpress',HV:'Transavia',X3:'TUI fly',BY:'TUI Airways'};
const FLN=new RegExp(`(?<![A-Z0-9])(${Object.keys(AL).join('|')})\\s?(\\d{1,4})(?!\\d)`,'g');
const TN=/(?<![A-Za-z0-9])(ICE|ECE|IC|EC|RJX|RJ|NJ|TGV|THA|IRE|RE|RB|FLX|REX)\s?(\d{1,5})(?!\d)/g;
const NOAP=new Set(['THE','AND','FOR','VAT','USD','EUR','GBP','CHF','PNR','NET','TAX','PDF','ICE','WWW','GMT','UTC','FEE','DEP','ARR']);

// ---------------------------------------------------------------- Art erkennen
const R=(s,w,max=3,f='gi')=>[new RegExp(s,f),w,max];
const RULES={
 flug:[R('flugnummer|flight number|boarding pass|bordkarte|e-?ticket receipt',3,1),R('\\bflug(?:nummer|nr\\.?|gast|daten|zeit|buchung|schein)?\\b|\\bflights?\\b|boarding|fluggesellschaft|\\bairlines?\\b|\\bairways\\b|passagier|\\bpassengers?\\b|\\bgate\\b|\\bpnr\\b|\\bterminal\\b|\\babflug\\b|handgep[äa]ck|carry-?on|aufgabegep[äa]ck|checked bag',2),[FLN,3,2],R('\\([A-Z]{3}\\)',2,3,'g')],
 zug:[R('fahrkarte|zugbindung|bahncard|zugnummer',3,1),R('fahrkarte|zugbindung|\\bICE\\b|\\bIC\\b|\\bEC\\b|\\bRJX?\\b|\\bTGV\\b|frecciarossa|\\bitalo\\b|deutsche bahn|\\bDB\\b|bahn\\.de|[ÖO]BB\\b|\\bSBB\\b|\\bSNCF\\b|trenitalia|\\bgleis\\b|\\bgl\\.|sitzplatz|\\bwagen\\s?\\d|\\btrain\\b|railway|\\bcoach\\b|\\bplatform\\b|zugnummer|bahnhof|\\bhbf\\b|bahncard|sparpreis|flexpreis|zugreise',2),R('\\b(?:ab|an)\\s+\\d{1,2}[:.]\\d{2}',3,3),[TN,3,2]],
 mietwagen:[R('mietwagen|rental car|car hire|autovermietung|mietvertrag',3,1),R('mietwagen|mietvertrag|autovermietung|rental car|rental agreement|car hire|pick-?up|drop-?off|abholstation|fahrzeugklasse|fahrzeuggruppe|vollkasko|haftungsreduzierung|kaution|freikilometer|kilometer inklusive|\\bsixt\\b|europcar|\\bhertz\\b|\\bavis\\b|enterprise|\\balamo\\b|rentalcars|zusatzfahrer|tankregel|\\bcdw\\b',2,4),R('r[üu]ckgabe|abholung|\\breturn\\b',1,2)],
 ticket:[R('eintrittskarte|\\beintritt\\b|\\btickets?\\b|veranstaltung|einlass|konzert|museum|f[üu]hrung|\\btour\\b|admission|\\bentry\\b|voucher|gutschein|\\bevent\\b|\\bshow\\b|\\bbarcode\\b|\\bqr-?code\\b|veranstaltungsort|\\bvenue\\b|time slot|zeitfenster|sehensw[üu]rdigkeit|\\bbesuch',1.5,4)],
 unterkunft:[R('unterkunft|[üu]bernachtung|check-?in|ferienwohnung',3,1),R('check-?in|check-?out|an-?reise|ab-?reise|[üu]bernachtung|zimmer|n[äa]chte|\\bnights?\\b|\\brooms?\\b|\\bhotel\\b|unterkunft|fr[üu]hst[üu]ck|breakfast|\\bgast\\b|\\bguest\\b|ferienwohnung|apartment|pension|hostel|\\bresort\\b|kurtaxe|city tax',1.5,5),R('rechnung|invoice|zimmerpreis|room rate',1,2)]};

/** Art des Dokuments erkennen: {kind, scores}. Unter 4 Punkten ⇒ „sonstig“; bei knappem Abstand gewinnt die spezifischere Art (Flug, Zug, Mietwagen vor Unterkunft vor Ticket). */
export function classify(raw){
 const t=norm(raw),scores={};
 for(const[k,rs]of Object.entries(RULES)){let s=0;for(const[re,w,max]of rs){re.lastIndex=0;s+=w*Math.min(max,(t.match(re)||[]).length)}scores[k]=Math.round(s*10)/10}
 const order=['flug','zug','mietwagen','unterkunft','ticket'],best=order.reduce((a,k)=>scores[k]>scores[a]*1.15?k:a,order[0]);
 return{kind:scores[best]>=4?best:'sonstig',scores}}

// ---------------------------------------------------------------- Hilfen
const SHORT=/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(?!\d)/g,TIME=/(?<![\d.:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g;
const yearOf=t=>{const d=findDates(t)[0];return d?+d.d.slice(0,4):0};
/** Daten mit Position; Angaben ohne Jahr („16.07.“) bekommen `year`, falls bekannt. */
export function dates(t,year){
 const r=findDates(t);
 if(year)for(const m of t.matchAll(SHORT)){const d=iso(year,m[2],m[1]);if(d&&!r.some(x=>m.index>=x.i&&m.index<x.e))r.push({i:m.index,e:m.index+m[0].length,d})}
 return r.sort((a,b)=>a.i-b.i)}
const times=s=>[...s.matchAll(TIME)].map(m=>p2(m[1])+':'+m[2]);
const PAID=/\bbezahlt\b|\bpaid\b|zahlung erhalten|payment received|zahlung erfolgreich|payment successful/i,UNPAID=/unbezahlt|unpaid|not paid|noch offen|payment due|zahlbar|f[äa]llig|to be paid|vor ort/i;
const paid=t=>PAID.test(t)&&!UNPAID.test(t);
const cleanCity=s=>{let c=s.trim();for(let i=0;i<3;i++)c=c.replace(/^(?:abflug|ankunft|abfahrt|von|nach|from|to|departure|arrival|dep\.?|arr\.?|ab|an)\b[\s:]*/i,'');return c.replace(/[\s,;:.-]+$/,'').trim()};
const PNR=/(?:buchungs?-?code|buchungs?-?nummer|booking\s*(?:reference|code|ref\.?)|reservation\s*(?:code|number)|reservierungs?-?(?:code|nummer)|best[äa]tigungs?-?(?:code|nummer)|confirmation\s*(?:code|number)|record locator|\bpnr\b)\s*(?:\(\s*pnr\s*\))?\s*[:#]?\s*([A-Z0-9]{5,8})\b/i;
const ref=t=>{const m=PNR.exec(t);return m&&/\d|[A-Z]{5}/.test(m[1])&&/[A-Za-z]/.test(m[1])?m[1].toUpperCase():refOf(t,REFB)};
const firstLine=t=>t.split('\n').map(l=>l.trim()).find(l=>l.length>=3&&l.length<=70&&/\p{L}{3}/u.test(l)&&!/^(?:e-?)?(?:ticket|buchungsbest[äa]tigung|best[äa]tigung|confirmation|rechnung|invoice|eintrittskarte|ihre|vielen dank|thank)/i.test(l)&&!findDates(l).length)||'';
const base=(kind,type)=>({kind,type,status:'bestätigt',title:'',provider:'',ref:'',price:null,cur:'EUR',paid:false,date:'',time:'',endDate:'',end:'',segs:[],missing:[]});
const fin=(o,t)=>{const p=total(t);o.price=p.price;o.cur=p.cur||'EUR';o.paid=paid(t);if(o.price==null)o.missing.push('Preis');if(!o.ref)o.missing.push('Buchungsnummer');return o};

// ---------------------------------------------------------------- Flug
/** Flugbestätigung: Flüge (Nummer, Flughäfen, Datum, Zeiten), Buchungscode, Preis. Jeder Block beginnt bei einer Flugnummer. */
export function parseFlight(raw,ctx={}){
 const t=norm(raw),yr=ctx.year||yearOf(t),all=dates(t,yr),fl=[...t.matchAll(FLN)],o=base('flug','Flug'),segs=[];
 for(const[i,m]of fl.entries()){
  const blk=t.slice(i?m.index:0,fl[i+1]?.index??t.length),ds=dates(blk,yr),ts=times(blk);
  const ap=[...blk.matchAll(/(?:([\p{L}][\p{L}.\-' ]{2,28}?)\s*)?\(([A-Z]{3})\)/gu)].filter(x=>!NOAP.has(x[2])).map(x=>({c:x[2],n:cleanCity(x[1]||'')}));
  let a=ap[0],b=ap[1];
  if(!b){const r=/(?<![A-Z])([A-Z]{3})(?:\s+\d{1,2}:\d{2})?\s*(?:→|->|–|-|>|\bto\b|\bnach\b)\s*([A-Z]{3})(?![A-Z])/.exec(blk);if(r&&!NOAP.has(r[1])&&!NOAP.has(r[2])){a={c:r[1],n:''};b={c:r[2],n:''}}}
  const nm=x=>x?(x.n&&x.n.toUpperCase()!==x.c?`${x.n} (${x.c})`:x.c):'';
  let d=ds[0]?.d||all.filter(x=>x.i<m.index).at(-1)?.d||all[0]?.d||'',e=ds[1]&&ds[0]&&ds[1].d>=ds[0].d&&ds[1].d<=addDays(ds[0].d,1)?ds[1].d:d;
  if(d&&e===d&&ts[1]&&ts[0]&&ts[1]<ts[0])e=addDays(d,1);
  segs.push({from:nm(a),to:nm(b),date:d,time:ts[0]||'',endDate:e,end:ts[1]||'',nr:`${m[1]} ${m[2]}`,_s:[a,b,d,ts[0],ts[1]].filter(Boolean).length});
 }
 // doppelte Angaben (Zusammenfassung und Detail) zusammenfassen, die vollständigere behalten
 const seen=new Map();
 for(const s of segs){const p=seen.get(s.nr);if(p&&(p.date===s.date||!p.date||!s.date)){if(s._s>p._s)Object.assign(p,s)}else seen.set(s.nr+(p?'|'+s.date:''),s)}
 o.segs=[...seen.values()].map(({_s,...s})=>s);
 const code=fl[0]?.[1];o.provider=AL[code]||(new RegExp(`\\b(${Object.values(AL).join('|')})\\b`,'i').exec(t)||[])[1]||'';o.ref=ref(t);
 if(!o.segs.length)o.missing.push('Flüge');else{
  if(o.segs.some(s=>!s.date))o.missing.push('Datum');if(o.segs.some(s=>!s.time))o.missing.push('Abflugzeit');if(o.segs.some(s=>!s.from||!s.to))o.missing.push('Flughäfen')}
 return fin(o,t)}

// ---------------------------------------------------------------- Zug
const SL=/^\s*(?:(\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)[\s\t]+)?([\p{L}][\p{L}.()\-/ ]{1,40}?)[\s\t]+(?:(\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)[\s\t,]+)?(ab|an|dep\.?|arr\.?|abfahrt|ankunft|departs?|arrives?)[\s.:]+(\d{1,2}:\d{2})/iu;
/** Zugfahrkarte/Buchung: Fahrten (Bahnhöfe, Datum, Zeiten, Zugnummer), Auftragsnummer, Preis. Zeilen „Bahnhof [Datum] ab/an Uhrzeit“, sonst „A → B“ mit den ersten beiden Uhrzeiten. */
export function parseTrain(raw,ctx={}){
 const t=norm(raw),yr=ctx.year||yearOf(t),all=dates(t,yr),o=base('zug','Zug'),ev=[],tn=[...t.matchAll(TN)];let off=0,last=all[0]?.d||'';
 for(const l of t.split('\n')){const m=SL.exec(l);
  if(m){const dd=dates(m[1]||m[3]||'',yr)[0]?.d||last;if(dd)last=dd;ev.push({off,go:/^(ab|dep|abfahrt|departs?)/i.test(m[4]),st:cleanCity(m[2]),d:dd,t:m[5].replace(/^(\d):/,'0$1:')})}
  off+=l.length+1}
 for(let i=0;i<ev.length;i++){const a=ev[i];if(!a.go)continue;const b=ev.slice(i+1).find(x=>!x.go);if(!b)continue;
  const nx=ev.slice(i+1).find(x=>x.go)?.off??t.length,n=tn.find(x=>x.index>=a.off&&x.index<nx)||tn.filter(x=>x.index<a.off).at(-1);
  o.segs.push({from:a.st,to:b.st,date:a.d,time:a.t,endDate:b.d||a.d,end:b.t,nr:n?`${n[1]} ${n[2]}`:''})}
 if(!o.segs.length){
  const r=/([\p{Lu}][\p{L}.\-/() ]{2,30}?)\s*(?:→|->|–|-|>)\s*([\p{Lu}][\p{L}.\-/() ]{2,30})/u.exec(t),ts=times(t);
  if(r||ts.length){const d=all[0]?.d||'',e=d&&ts[0]&&ts[1]&&ts[1]<ts[0]?addDays(d,1):d;
   o.segs.push({from:cleanCity(r?.[1]||''),to:cleanCity(r?.[2]||''),date:d,time:ts[0]||'',endDate:e,end:ts[1]||'',nr:tn[0]?`${tn[0][1]} ${tn[0][2]}`:''})}}
 o.provider=/deutsche bahn|\bDB\b|bahn\.de/i.test(t)?'Deutsche Bahn':/[ÖO]BB\b/.test(t)?'ÖBB':/\bSBB\b/.test(t)?'SBB':/\bSNCF\b/.test(t)?'SNCF':/trenitalia/i.test(t)?'Trenitalia':/\bitalo\b/i.test(t)?'Italo':'';
 o.ref=ref(t);
 if(!o.segs.length)o.missing.push('Fahrten');else{if(o.segs.some(s=>!s.date))o.missing.push('Datum');if(o.segs.some(s=>!s.time))o.missing.push('Abfahrtszeit');if(o.segs.some(s=>!s.from||!s.to))o.missing.push('Bahnhöfe')}
 return fin(o,t)}

// ---------------------------------------------------------------- Mietwagen
const WD=/\b(?:mo|di|mi|do|fr|sa|so|mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+(?=\d)/gi;
const PK=/abholung(?:sort|sstation|szeit|sdatum)?|abholstation|fahrzeug(?:[üu]bernahme|abholung)|[üu]bernahme|pick-?up(?: location| date| time)?/i,RT=/r[üu]ckgabe(?:ort|station|zeit|datum)?|drop-?off(?: location| date| time)?|\breturn(?: location| date| time)?\b/i;
/** Mietwagen-Bestätigung: Abholung und Rückgabe (Ort, Datum, Zeit), Fahrzeug, Anbieter, Reservierungsnummer, Preis. */
export function parseRental(raw,ctx={}){
 const t=norm(raw),yr=ctx.year||yearOf(t),ln=t.split('\n'),o=base('mietwagen','Mietwagen'),it=[];
 ln.forEach((l,i)=>{const p=PK.exec(l),r=RT.exec(l);if(p&&(!r||p.index<r.index))it.push({k:'p',i,m:p});else if(r)it.push({k:'r',i,m:r})});
 const get=k=>{const x=it.find(y=>y.k===k);if(!x)return{};
  const nx=it.find(y=>y.i>x.i&&y.k!==k)?.i??Math.min(ln.length,x.i+4),w=ln.slice(x.i,Math.min(nx,x.i+4)).join('\n'),ds=dates(w,yr),after=ln[x.i].slice(x.m.index+x.m[0].length).replace(/^[\s:\t-]+/,'');
  let pl=after.replace(WD,' ').replace(/\d{1,2}\.\d{1,2}\.(?:\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/g,' ').replace(TIME,' ').replace(/\b\d{1,2}\s?Uhr\b|\bUhr\b/gi,' ').replace(/\b(?:um|at|am|on)\b/gi,' ').replace(/\s+/g,' ').replace(/^[\s:,;-]+|[\s:,;-]+$/g,'');
  if(pl.length<3){const n=ln[x.i+1]?.trim()||'';if(n&&n.length<=70&&!findDates(n).length&&!PK.test(n)&&!RT.test(n)&&/\p{L}{3}/u.test(n))pl=n}
  return{d:ds[0]?.d||'',t:times(w)[0]||'',pl}};
 const a=get('p'),b=get('r');
 o.date=a.d||'';o.time=a.t||'';o.endDate=b.d||'';o.end=b.t||'';
 o.provider=(/\b(sixt|europcar|hertz|avis|enterprise|alamo|budget|national|thrifty|dollar|buchbinder|goldcar|keddy|rentalcars|check24|autoeurope)\b/i.exec(t)||[])[1]||'';
 if(o.provider)o.provider=o.provider.replace(/^./,c=>c.toUpperCase());
 const car=/(?:fahrzeug|auto|car|vehicle|modell|model|fahrzeugklasse)\s*[:\t]\s*(.{3,50})$/im.exec(t)?.[1]?.trim()||'';
 o.title=([o.provider,'Mietwagen'].filter(Boolean).join(' ')+(a.pl||b.pl||car?': '+[a.pl&&b.pl&&a.pl!==b.pl?`${a.pl} → ${b.pl}`:a.pl||b.pl,car].filter(Boolean).join(', '):'')).slice(0,120);
 o.ref=ref(t);
 if(!o.date)o.missing.push('Abholdatum');if(!o.endDate)o.missing.push('Rückgabedatum');if(!a.pl&&!b.pl)o.missing.push('Ort');
 return fin(o,t)}

// ---------------------------------------------------------------- Eintrittskarte / Ticket
const TREF=/(?:bestell-?(?:nummer|nr\.?)|order\s*(?:number|no\.?|id|#)|ticket-?(?:nummer|nr\.?|number|no\.?|id)|ticketnr\.?|vorgangs?-?(?:nummer|nr\.?)|auftrags?-?(?:nummer|nr\.?))/;
const lab=(t,re)=>{for(const l of t.split('\n')){const m=re.exec(l.trim());if(m&&m[1].trim().length>=2)return m[1].trim().replace(/[,;]+$/,'')}return''};
/** Eintrittskarte/Ticket: Veranstaltung, Datum, Beginn, Ort, Bestellnummer, Preis. */
export function parseTicket(raw,ctx={}){
 const t=norm(raw),yr=ctx.year||yearOf(t),o=base('ticket','Eintrittskarte'),ds=dates(t,yr);
 const name=lab(t,/^(?:veranstaltung|event|show|attraktion|aktivit[äa]t|ticket f[üu]r|eintritt f[üu]r|produkt|product|tour|erlebnis|name der veranstaltung|angebot|activity)\s*[:\t]\s*(.{3,80})$/i);
 const venue=lab(t,/^(?:veranstaltungsort|venue|ort|location|treffpunkt|meeting point|adresse)\s*[:\t]\s*(.{3,80})$/i);
 const dl=lab(t,/^(?:datum|date|termin|tag|am|visit date|besuchsdatum)\s*[:\t]\s*(.{6,60})$/i),dd=dates(dl,yr)[0]?.d||ds[0]?.d||'';
 const tl=lab(t,/^(?:beginn|start|startzeit|uhrzeit|time|zeit|show time|abfahrt)\s*[:\t]\s*(.{3,40})$/i),tl2=lab(t,/^(?:einlass|doors?|admission|eintritt ab)\s*[:\t]\s*(.{3,40})$/i);
 o.title=(name||firstLine(t)).slice(0,100);if(venue&&!o.title.includes(venue))o.title=`${o.title} (${venue})`.slice(0,140);
 o.date=dd;o.time=tm(tl)||tm(tl2)||times(t)[0]||'';
 o.provider=(/\b(getyourguide|viator|tiqets|ticketmaster|eventim|reservix|dein-?ticket|civitatis|klook|musement|headout)\b/i.exec(t)||[])[1]||'';
 o.ref=refOf(t,TREF)||ref(t);
 if(!name)o.missing.push('Veranstaltung');if(!o.date)o.missing.push('Datum');if(!o.time)o.missing.push('Uhrzeit');
 return fin(o,t)}

// ---------------------------------------------------------------- Sonstiges
const DK=[['Rechnung',/rechnung|invoice|\bbeleg\b|receipt/i],['Buchungsbestätigung',/buchungsbest|best[äa]tigung|confirmation|reservierung|reservation|voucher/i],['Ticket',/ticket|fahrkarte|eintritt|boarding/i],['Versicherung',/versicherung|insurance|police\b|policy/i],['Reisepass / Visum',/reisepass|passport|visum|\bvisa\b|\besta\b|einreise|entry permit/i]];
/** Sonstiges Dokument: nur Art und Datum raten (der Text wird durchsuchbar gespeichert). */
export function parseOther(raw,ctx={}){
 const t=norm(raw),yr=ctx.year||yearOf(t),d=dates(t,yr)[0]?.d||'';
 return{kind:'sonstig',type:null,docKind:(DK.find(([,re])=>re.test(t))||['Sonstiges'])[0],date:d,title:firstLine(t),missing:[]}}

/** Text für die Suche aufbewahren: Leerraum zusammenfassen, auf 20 000 Zeichen kürzen. */
export const keepText=raw=>norm(raw).replace(/[ \t]+/g,' ').replace(/\n{2,}/g,'\n').trim().slice(0,20000);

/** Dokumenttext lesen: Art erkennen (oder vorgegeben) und die passenden Felder vorschlagen. ctx: {year, kind}. */
export function parseDocument(raw,ctx={}){
 const c=classify(raw),kind=ctx.kind||c.kind,P={flug:parseFlight,zug:parseTrain,mietwagen:parseRental,ticket:parseTicket,sonstig:parseOther};
 if(kind==='unterkunft')return{kind,type:'Unterkunft',...parseInvoice(raw,{year:ctx.year||yearOf(norm(raw))}),scores:c.scores};
 return{...P[kind](raw,ctx),scores:c.scores}}
