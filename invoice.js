// Rechnungen und Buchungsbestätigungen von Unterkünften auslesen. Rein: kein DOM, kein IndexedDB, läuft in Node.
// Eine Heuristik für typische deutsche und englische Rechnungen. Das Ergebnis ist ein Vorschlag und wird dem Nutzer immer zur Prüfung vorgelegt.
import{addDays,p2}from'./lib.js';

/** Setzt Textteile einer PDF-Seite ({str,x,y,w,h}) zu Zeilen zusammen. Spalten werden durch Tabulator getrennt. pages = Array von Teilelisten. */
export function layoutText(pages){
 const out=[];
 for(const items of pages){
  const it=items.filter(i=>i&&typeof i.str==='string'&&i.str.trim()&&(i.c==null||i.c>=20)).sort((a,b)=>b.y-a.y||a.x-b.x),lines=[];
  for(const i of it){const l=lines.find(l=>Math.abs(l.y-i.y)<=Math.max(2,.45*(i.h||10)));l?l.p.push(i):lines.push({y:i.y,p:[i]})}
  for(const l of lines.sort((a,b)=>b.y-a.y)){
   const p=l.p.sort((a,b)=>a.x-b.x);let s='';
   for(const[k,i]of p.entries()){
    if(k){const a=p[k-1],h=Math.max(a.h||10,i.h||10),g=i.x-(a.x+(a.w||0)),sp=/\s$/.test(a.str)||/^\s/.test(i.str);
     s+=g>2.5*h?'\t':sp?'':g>.12*h?' ':''}
    s+=i.str.replace(/\s+/g,' ')}
   out.push(s.replace(/ {2,}/g,' ').trim())}
  out.push('')}
 return out.join('\n')}

/** Spaltenköpfe „ANREISE / ABREISE“ (Booking.com u. a.) mit Tag, Monat, Wochentag und Uhrzeit untereinander: liefert Zeilen wie „Anreise: 14 Jul 15:00“.
 *  Arbeitet mit den Positionen der Textteile (PDF-Textebene oder Wortkästen der Texterkennung); Monate dürfen leicht verlesen sein („JuLr“). */
const MON3={jan:'Jan',feb:'Feb',mar:'Mär',mär:'Mär',apr:'Apr',mai:'Mai',may:'Mai',jun:'Jun',jul:'Jul',aug:'Aug',sep:'Sep',okt:'Okt',oct:'Okt',nov:'Nov',dez:'Dez',dec:'Dez'};
// Monat aus einem (evtl. verlesenen) Wort: erst nach den ersten drei Buchstaben, sonst nach dem ähnlichsten Monatsnamen (gleicher Anfangsbuchstabe, höchstens 2 Fehler, eindeutig) – „JUuLr“ → Jul
const MNAME=[['Jan','januar','january'],['Feb','februar','february'],['Mär','märz','maerz','march','mrz'],['Apr','april'],['Mai','may'],['Jun','juni','june'],['Jul','juli','july'],['Aug','august'],['Sep','sept','september'],['Okt','oktober','october'],['Nov','november'],['Dez','dezember','december']];
const lev=(a,b)=>{let r=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(r[j]+1,n[j-1]+1,r[j-1]+(a[i-1]===b[j-1]?0:1));r=n}return r[b.length]};
const monOf=w=>{const x=w.replace(/[^\p{L}]/gu,'').toLowerCase();if(x.length<3)return'';if(MON3[x.slice(0,3)])return MON3[x.slice(0,3)];
 let best=9,res=new Set;for(const m of MNAME)for(const n of[m[0].toLowerCase(),...m.slice(1)]){if(n[0]!==x[0])continue;const d=lev(x,n);if(d<best){best=d;res=new Set([m[0]])}else if(d===best)res.add(m[0])}
 return best<=(x.length>=5?2:1)&&res.size===1?[...res][0]:''};
const CL=[['in',/^(?:an-?reise|check-?in|arrival|ankunft)$/i],['out',/^(?:ab-?reise|check-?out|departure|abfahrt)$/i]];
export function colLines(pages){
 const out=[];
 for(const items of pages){
  const it=items.filter(i=>i&&typeof i.str==='string'&&i.str.trim()),cx=i=>i.x+(i.w||0)/2;
  const heads=it.map(i=>{const c=CL.find(([,re])=>re.test(i.str.trim().replace(/[:.]$/,'')));return c?{k:c[0],i}:null}).filter(Boolean);
  const rs=[];
  for(const{k,i:L}of heads){
   const lh=L.h||10,sib=heads.find(o=>o.k!==k&&Math.abs(o.i.y-L.y)<=.6*lh),tol=sib?.5*Math.abs(cx(sib.i)-cx(L)):Math.max(40,1.5*(L.w||40));
   // Teile unter dem Kopf im Spaltenstreifen; Zeilenhöhe u aus den ersten Teilen (der Kopf ist oft kleiner als die Zahlen darunter), Abbruch bei großer Lücke
   const c=it.filter(p=>p!==L&&p.y<L.y-.3*lh&&L.y-p.y<=60*lh&&Math.abs(cx(p)-cx(L))<=tol).sort((a,b)=>b.y-a.y||a.x-b.x),hs=c.slice(0,8).map(p=>p.h||0).filter(Boolean).sort((a,b)=>a-b),u=Math.max(lh,hs[(hs.length-1)>>1]||0),keep=[];
   let prev=L.y;for(const p of c){if(prev-p.y>5*u||L.y-p.y>14*u)break;keep.push(p);prev=p.y}
   // zu Zeilen ordnen (Teile mit fast gleicher Höhe nebeneinander, von links nach rechts), damit „06:00 - 11:00“ zusammenbleibt
   const lines=[];for(const p of keep){const l=lines.find(l=>Math.abs(l.y-p.y)<=.6*u);l?l.p.push(p):lines.push({y:p.y,p:[p]})}
   const s=lines.map(l=>l.p.sort((a,b)=>a.x-b.x).map(p=>p.str.trim()).join(' ')).join(' '),tr=/(\d{1,2})[:.](\d{2})\s*(?:-|–|bis|to)\s*(\d{1,2})[:.](\d{2})/.exec(s),t1=!tr&&/(?<![\d.])(\d{1,2}):(\d{2})(?!\d)/.exec(s),
    rest=s.replace(/\d{1,2}[:.]\d{2}(?:\s*(?:-|–|bis|to)\s*\d{1,2}[:.]\d{2})?/g,' ').split(/\s+/),
    day=rest.find(w=>/^\d{1,2}$/.test(w)&&+w>=1&&+w<=31),mo=rest.map(monOf).find(Boolean),yr=rest.find(w=>/^20\d\d$/.test(w)),
    time=tr?(k==='in'?`${tr[1].padStart(2,'0')}:${tr[2]}`:`${tr[3].padStart(2,'0')}:${tr[4]}`):t1?`${t1[1].padStart(2,'0')}:${t1[2]}`:'';
   if(day)rs.push({k,day:+day,mo,yr,time})}
  // Monat nicht lesbar, aber der Monat der Gegenseite bekannt: Abreise im selben (oder nächsten) Monat wie die Anreise
  const ai=rs.find(r=>r.k==='in'),ao=rs.find(r=>r.k==='out'),M12=MNAME.map(m=>m[0]);
  if(ai?.mo&&ao&&!ao.mo)ao.mo=M12[(M12.indexOf(ai.mo)+(ao.day<ai.day?1:0))%12];
  else if(ao?.mo&&ai&&!ai.mo)ai.mo=M12[(M12.indexOf(ao.mo)+(ai.day>ao.day?11:0))%12];
  for(const r of rs)if(r.mo)out.push(`${r.k==='in'?'Anreise':'Abreise'}: ${r.day} ${r.mo}${r.yr?' '+r.yr:''}${r.time?' '+r.time:''}`)}
 return out.join('\n')}

/** Text einer Seite aus Textteilen: Zeilen mit Tabulator zwischen Spalten, dazu die Spaltenblöcke (Anreise/Abreise). */
export const docText=pages=>{const t=layoutText(pages),c=colLines(pages);return c?t+'\n'+c:t};

export const norm=t=>String(t||'').replace(/[   ]/g,' ').replace(/[​-‍­﻿]/g,'').replace(/[‐-―−]/g,'-').replace(/\r\n?/g,'\n');

// ---------------------------------------------------------------- Daten
const MON='Jan(?:uar|uary)?|Feb(?:ruar|ruary)?|M(?:ä|ae)rz|Mrz|Mar(?:ch)?|Apr(?:il)?|Mai|May|Jun[ie]?|Jul[iy]?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Okt(?:ober)?|Oct(?:ober)?|Nov(?:ember)?|Dez(?:ember)?|Dec(?:ember)?';
const MN={jan:1,feb:2,mar:3,mrz:3,apr:4,mai:5,may:5,jun:6,jul:7,aug:8,sep:9,okt:10,oct:10,nov:11,dez:12,dec:12};
const mon=s=>MN[s.toLowerCase().replace('ä','a').replace('ae','a').slice(0,3)]||0;
const yr=y=>y.length===2?2000+ +y:+y;
/** Gültiges Datum als JJJJ-MM-TT oder ''. */
export function iso(y,m,d){y=+y;m=+m;d=+d;if(!(y>=1990&&y<=2100&&m>=1&&m<=12&&d>=1))return'';const n=new Date(Date.UTC(y,m,0)).getUTCDate();return d<=n?`${y}-${p2(m)}-${p2(d)}`:''}
const DRE=[
 [/(?<![\d.,])(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(\d{4}|\d{2})(?!\d)/g,m=>iso(yr(m[3]),m[2],m[1])],
 [/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g,m=>iso(m[1],m[2],m[3])],
 [/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/g,m=>+m[2]>12?iso(m[3],m[1],m[2]):iso(m[3],m[2],m[1])],
 [new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(${MON})\\.?,?\\s+(\\d{4})(?!\\d)`,'giu'),m=>iso(m[3],mon(m[2]),m[1])],
 [new RegExp(`(?<![\\p{L}\\d])(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?!\\d)`,'giu'),m=>iso(m[3],mon(m[1]),m[2])]];
/** Alle gültigen Datumsangaben eines Textes mit Position: [{i,e,d}]. year (optional): Angaben ohne Jahr („14 Juli“, „14.07.“) bekommen dieses Jahr. */
export function findDates(t,year){
 const r=[];
 for(const[re,f]of DRE)for(const m of t.matchAll(re)){const d=f(m);if(d)r.push({i:m.index,e:m.index+m[0].length,d})}
 if(year){
  for(const m of t.matchAll(new RegExp(`(?<![\\p{L}\\d.])(\\d{1,2})\\.?\\s+(${MON})(?![\\p{L}])\\.?(?!\\s*\\d{4})`,'giu'))){const d=iso(year,mon(m[2]),m[1]);if(d)r.push({i:m.index,e:m.index+m[0].length,d})}
  for(const m of t.matchAll(/(?<![\d.,])(\d{1,2})\.\s?(\d{1,2})\.(?![\d])/g)){const d=iso(year,m[2],m[1]);if(d)r.push({i:m.index,e:m.index+m[0].length,d})}}
 return r.sort((a,b)=>a.i-b.i||b.e-a.e).filter((x,k,a)=>!k||x.i>=a[k-1].e)}
// Zeitraum „01.08.-05.08.2026“, „01.08.2026 - 05.08.2026“, „1 Aug 2026 to 5 Aug 2026“
const RNG=/(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2}))?\s*(?:-|bis|to)\s*(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/;

const LAB=[
 ['in',/an-?reise(?:tag|datum)?|ankunft(?:s?tag|sdatum)?|check-?in(?: date)?|arrival(?: date)?|\barrive\b|einzug/giu],
 ['out',/ab-?reise(?:tag|datum)?|abfahrt|check-?out(?: date)?|departure(?: date)?|\bdepart\b|auszug/giu],
 ['x',/rechnungs-?datum|rechnung vom|invoice date|date of invoice|ausstellungsdatum|date of issue|belegdatum|buchungsdatum|booking date|booked on|bestelldatum|due date|f[äa]llig(?:keit)?|zahlungsziel|zahlbar|payment due|bezahlt am|paid on|storn\w*|cancel\w*|geburt\w*|date of birth|leistungsdatum|lieferdatum|druckdatum|printed|erstellt|created|(?<![\p{L}-])(?:datum|date)\s*:/giu]];
const labels=l=>LAB.flatMap(([k,re])=>[...l.matchAll(re)].map(m=>({i:m.index,e:m.index+m[0].length,k}))).sort((a,b)=>a.i-b.i);

const TM=/(?<![\d.:])(?:([01]?\d|2[0-3])[:.]([0-5]\d)(?=\s?Uhr)|([01]?\d|2[0-3]):([0-5]\d)(?![\d:])|([01]?\d|2[0-3])\s?Uhr)/i;
const tmv=m=>m[1]!=null?`${p2(m[1])}:${m[2]}`:m[3]!=null?`${p2(m[3])}:${m[4]}`:m[5]!=null?`${p2(m[5])}:00`:'';
export const tm=s=>{const m=TM.exec(s);return m?tmv(m):''};
const DT=/(?<![\d])\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{2,4})?/g;
/** Anreise/Abreise (JJJJ-MM-TT) und Uhrzeiten aus dem Text; nights = genannte Nächte (0 = keine). */
export function stay(text,year=0){
 const fd=t=>findDates(t,year),ln=text.split('\n'),r={in:'',out:'',inT:'',outT:''},tk=k=>k==='in'?'inT':'outT';
 const set=(k,d,after='')=>{if(!d||r[k])return;r[k]=d;const t=tm(after.replace(DT,' '));if(t&&!r[tk(k)])r[tk(k)]=t};
 const time=(k,s)=>{const t=tm(s.replace(DT,' '));if(t&&!r[tk(k)])r[tk(k)]=t};
 for(const[n,l]of ln.entries()){
  // Zeitraum in einer Angabe: „01.08.-05.08.2026“, „01.08.2026 - 05.08.2026“
  const rg=RNG.exec(l);
  if(rg){const last=labels(l.slice(0,rg.index)).at(-1);
   if(!(last?.k==='x'&&rg.index-last.e<=40)){
    const y2=yr(rg[6]),y1=rg[3]?yr(rg[3]):(+rg[2]>+rg[5]?y2-1:y2),a=iso(y1,rg[2],rg[1]),b=iso(y2,rg[5],rg[4]);
    if(a&&b&&a<=b){set('in',a);set('out',b);continue}}}
  const ev=[...labels(l).map(x=>({...x,t:'l'})),...fd(l).map(x=>({...x,t:'d'}))].sort((a,b)=>a.i-b.i);
  let cur=null;
  for(const[k,x]of ev.entries()){
   if(x.t==='l'){cur=x;continue}
   if(cur&&x.i-cur.e<=45&&(cur.k==='in'||cur.k==='out')){set(cur.k,x.d,l.slice(x.e,Math.min(x.e+28,ev[k+1]?.i??l.length)));time(cur.k,l.slice(cur.e,x.i))}
   cur=null}
  // Beschriftung ohne Datum: „Check-in ab 15:00 Uhr“
  for(const[k,x]of ev.entries())if(x.t==='l'&&(x.k==='in'||x.k==='out')){
   const nx=ev.slice(k+1).find(y=>y.t==='l'),seg=l.slice(x.e,nx?nx.i:undefined);if(!fd(seg).length)time(x.k,seg)}
  // Kopfzeile mit Spaltenüberschriften, darunter die Daten (und eventuell Uhrzeiten) in gleicher Reihenfolge
  const cols=ev.filter(x=>x.t==='l'&&['in','out','x'].includes(x.k));
  if(cols.length&&!fd(l).length){
   const j=[1,2].find(o=>ln[n+o]&&fd(ln[n+o]).length);
   if(j){const nx=ln[n+j],ds=fd(nx);
    if(ds.length===cols.length){cols.forEach((c,q)=>{if(c.k!=='x')set(c.k,ds[q].d,nx.slice(ds[q].e,ds[q+1]?.i??nx.length))});
     const tl=ln[n+j+1]||'',ts=[...tl.matchAll(new RegExp(TM.source,'gi'))];
     if(ts.length===cols.length&&!fd(tl).length)cols.forEach((c,q)=>{if(c.k!=='x'&&!r[tk(c.k)])r[tk(c.k)]=tmv(ts[q])})}}}}
 if(year&&r.in&&r.out&&r.out<r.in&&r.out.startsWith(String(year))){const o=iso(year+1,r.out.slice(5,7),r.out.slice(8));if(o)r.out=o}
 const nights=/(\d{1,3})\s*(?:n[äa]chte|nacht|nights?)\b/i.exec(text);
 if(r.in&&!r.out&&nights&&+nights[1]>0&&+nights[1]<=120)r.out=addDays(r.in,+nights[1]);
 return{...r,nights:nights?+nights[1]:0}}

// ---------------------------------------------------------------- Beträge
const CURS='EUR|USD|GBP|CHF|THB|JPY|CNY|SEK|NOK|DKK|PLN|CZK|HUF|TRY|AED|VND|IDR|MYR|SGD|INR|AUD|NZD|CAD|ZAR|MXN|BRL|KRW|HKD|ISK|RON|BGN|HRK|EGP|MAD|ILS|PHP|LKR';
const SYM={'€':'EUR','$':'USD','£':'GBP','฿':'THB','¥':'JPY','₺':'TRY','₫':'VND','Kč':'CZK','zł':'PLN','Ft':'HUF'};
const CU=`(?:${CURS}|€|\\$|£|฿|¥|₺|₫|Kč|zł)`;
const AMT=new RegExp(`(?<![\\w.,])(?:(${CU})\\s?)?(\\d{1,3}(?:[.,']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?:\\s?(${CU})(?![\\p{L}]))?(?!\\d|[.,]\\d)`,'gu');
const cur=s=>s?(SYM[s]||s.toUpperCase()):'';
/** Zahl in deutscher oder englischer Schreibweise → Zahl oder null. */
export function num(s){
 s=String(s).replace(/[\s']/g,'');if(!/^\d[\d.,]*$/.test(s))return null;
 const d=s.lastIndexOf('.'),k=s.lastIndexOf(','),last=Math.max(d,k);
 if(last<0)return+s;
 const cnt=c=>s.split(c).length-1,frac=s.length-last-1;
 if(d>=0&&k>=0)return+(s.slice(0,last).replace(/[.,]/g,'')+'.'+s.slice(last+1));
 const c=s[last];
 if(cnt(c)>1||(frac===3&&last<=3))return+s.replace(/[.,]/g,'');
 return+(s.slice(0,last)+'.'+s.slice(last+1))}
/** Beträge einer Zeile: [{v,c,m}] (m = Währung oder Dezimalstellen waren angegeben). */
export function amounts(l){
 const r=[];
 for(const m of l.matchAll(AMT)){const v=num(m[2]);if(v==null||v<=0||v>=1e8)continue;
  const c=cur(m[1]||m[3]);if(!c&&!/[.,]\d{1,2}$/.test(m[2]))continue;r.push({v,c,i:m.index})}
 return r}
const TOT1=/gesamtbetrag|rechnungsbetrag|endbetrag|gesamtsumme|zu zahlen|zahlbetrag|total amount|total price|total cost|grand total|amount due|total due|balance due|brutto(?:betrag|summe)?|gesamtpreis|rechnungssumme|endsumme|summe inkl|gesamt brutto|price total|total \(?(?:incl|inkl)|gesamtkosten|you pay|sie zahlen/i;
const PR1=/^\s*(?:preis|price)\b/i,NOTN=/pro nacht|per night|je nacht|pro person|per person|\/\s*nacht|pro tag|per day/i;
const TOT2=/^\s*(?:total|gesamt|summe|endsumme)\b/i,NOT=/netto|\bnet\b|zwischensumme|sub-?total|anzahlung|deposit|vorauszahlung|prepay|angezahlt|davon/i,TAX=/mwst|\bust\b|\bvat\b|steuer|\btax\b|kurtaxe|city tax|tourist|bettensteuer/i;
/** Gesamtbetrag der Rechnung: {price,cur} oder {price:null,cur:''}. */
export function total(text){
 const ln=text.split('\n');let best=null;
 for(const[n,l]of ln.entries()){
  const t=TOT1.test(l)?3:TOT2.test(l)&&!TAX.test(l)?2:PR1.test(l)&&!NOTN.test(l)&&!TAX.test(l)?1:0;if(!t||NOT.test(l))continue;
  // Nur kurze Beschriftungszeilen verweisen auf die nächste Zeile (kein Satz aus dem Kleingedruckten)
  let a=amounts(l);if(!a.length&&t>1&&l.trim().length<=40&&!/[.!?]$/.test(l.trim())&&ln[n+1]!=null&&!NOT.test(ln[n+1]))a=amounts(ln[n+1]);if(!a.length)continue;
  const m=a.reduce((x,y)=>y.v>x.v?y:x);if(!best||t>=best.t)best={t,v:m.v,c:m.c||a.find(x=>x.c)?.c||''}}
 if(!best){const a=ln.flatMap(l=>amounts(l)).filter(x=>x.c);if(a.length){const m=a.reduce((x,y)=>y.v>x.v?y:x);best={v:m.v,c:m.c}}}
 if(!best)return{price:null,cur:''};
 let c=best.c;
 if(!c){const f={};for(const m of text.matchAll(new RegExp(CU,'gu')))f[cur(m[0])]=(f[cur(m[0])]||0)+1;c=Object.entries(f).sort((a,b)=>b[1]-a[1])[0]?.[0]||''}
 return{price:best.v,cur:c}}

// ---------------------------------------------------------------- Name, Adresse, Kontakt
const HOT=/\b(?:hotel|hotels|pension|gasthof|gasthaus|g[äa]stehaus|ferienwohnung(?:en)?|ferienhaus|appartements?|apartments?|aparthotel|resort|hostel|villa|lodge|inn|residence|residenz|b&b|bed\s*(?:&|and)\s*breakfast|guest\s?house|boutique|chalet|landhaus|motel|suites?|camping|bungalow|homestay|herberge|schloss|garni|hotelanlage|lodging)\b/i;
const LEGAL=/\b(?:gmbh|kg|ohg|ug|ag|e\.\s?k\.|ltd\.?|llc|inc\.?|s\.a\.|sarl|b\.v\.|s\.r\.l\.|co\.|pte|sdn bhd|co\., ltd)\b/i;
const SKIP=/rechnung|invoice|seite|page|datum|date|\btel|fax|e-?mail|www\.|http|iban|bic\b|ust|steuer|kunden|gast\b|guest\b|herr\b|frau\b|\bmr\b|\bmrs\b|\bms\b|confirmation|best[äa]tigung|buchung|booking|reservation|reservierung|zahlung|payment|betrag|total|summe|anreise|abreise|check-?(?:in|out)|beleg|nummer|number/i;
const PLATFORM=/booking\.com|airbnb|expedia|hotels\.com|agoda|\bhrs\b|vrbo|hostelworld|trip\.com|kayak|ebookers|opodo|lastminute|trivago|check24|holidu|novasol|interhome/i;
const REC=/herrn?\b|frau\b|familie|\bmr\b|\bmrs\b|\bms\b|rechnung an|bill to|invoice to|billed to|rechnungsempf|kunde|an:|to:|gast\b|guest\b|name des gastes|gastname/i;
const ST1=/^[\p{L}][\p{L}.' \-]*?\s\d{1,4}\s?[a-zA-Z]?(?:\s?[-/]\s?\d{1,4})?$/u,ST2=/^\d{1,5}(?:\/\d+)?\s+[\p{L}][\p{L}.' \-]*\s(?:road|rd\.?|street|st\.?|avenue|ave\.?|lane|soi|boulevard|blvd\.?|drive|way|square|place|straße|strasse|platz|weg|allee|gasse|ring)\b.*$/iu;
const ZIP=/^(?:[A-Z]{1,2}[- ])?\d{4,5}\s+[\p{Lu}][\p{L}.\-/ ()]{1,40}(?:,\s*[\p{L} ]{2,30})?$/u,ZIP2=/^[\p{Lu}][\p{L}.\-/ ()]{1,30}\s+\d{5}(?:-\d{4})?$/u;
const addr=(a,b)=>{const s=a?.split(/\s*[·|•,;\t]\s*/).pop().trim(),z=b?.trim();return s&&z&&(ST1.test(s)||ST2.test(s))&&(ZIP.test(z)||ZIP2.test(z))?`${s}, ${z}`:''};
const parts=l=>l.split(/\s*[·|•\t]\s*|\s{3,}/).map(x=>x.trim()).filter(Boolean);

// Rauschen der Texterkennung vor dem Namen („ED) Hotel Seeblick“): Wörter mit Sonderzeichen und weniger als drei Buchstaben fallen vorne weg
const lead=n=>{const t=n.split(/\s+/);let i=0;while(i<t.length-1&&/[^\p{L}\d]/u.test(t[i])&&(t[i].match(/\p{L}/gu)||[]).length<3&&!HOT.test(t[i]))i++;return t.slice(i).join(' ')};
/** Name, Adresse, Telefon, Internetadresse der Unterkunft. */
export function place(text){
 const ln=text.split('\n').map(l=>l.trim()),ne=ln.map((l,i)=>[l,i]).filter(([l])=>l),r={name:'',address:'',phone:'',url:''};
 const lab=(re)=>{for(const[l]of ne){const m=re.exec(l);if(m&&m[1]){const v=m[1].split('\t')[0].trim().replace(/[,;]+$/,'');if(v.length>2)return v}}return''};
 r.name=lab(/^(?:unterkunft|hotel|property(?: name)?|accommodation|objekt|hotelname|name der unterkunft|ihre unterkunft|your accommodation|ferienobjekt)\s*[:\t]\s*(.{3,80})$/i);
 r.address=lab(/^(?:adresse|address|anschrift|lage|location)\s*[:\t]\s*(.{6,120})$/i);
 // „Adresse: Mornewegstr. 43, 64293“ und der Ort in der nächsten Zeile (Spaltenlayout)
 if(r.address&&/\b\d{4,5}\s*$/.test(r.address)){const i=ln.findIndex(l=>l.includes(r.address));let c;
  for(const l of ln.slice(i+1,i+4)){if(!l)continue;if(/^[\p{L}\- ]{3,20}:/u.test(l))break;c=l.split('\t')[0].split(',')[0].match(/\p{Lu}[\p{L}\-]{2,}(?: \p{Lu}[\p{L}\-]{2,})?/u)?.[0];if(c)break}
  if(c)r.address+=' '+c}
 const head=ne.slice(0,16);let ni=-1;
 // Absenderzeile „Hotel Seeblick · Seestraße 12 · 83700 Rottach-Egern“
 for(const[l,i]of head){const p=parts(l);if(p.length>=3&&p.some(x=>ZIP.test(x)||ZIP2.test(x))&&(HOT.test(p[0])||LEGAL.test(p[0])||!SKIP.test(p[0]))){if(!r.name){r.name=p[0];ni=i}if(!r.address){const z=p.findIndex(x=>ZIP.test(x)||ZIP2.test(x));if(z>0&&(ST1.test(p[z-1])||ST2.test(p[z-1])))r.address=`${p[z-1]}, ${p[z]}`}break}}
 if(!r.name){
  // Name steht direkt über „Adresse:“ (oft neben Spalten mit Datum und Zahlen): die längste Zelle mit Buchstaben
  const above=()=>{const ai=ne.findIndex(([l])=>/^(?:adresse|address|anschrift)\s*[:\t]/i.test(l));if(ai<1)return null;
   const x=ne[ai-1][0].split(/\s*[·|•\t]\s*/).map(z=>z.trim()).filter(z=>z.length>=5&&/\p{L}{4}/u.test(z)&&!SKIP.test(z)&&!REC.test(z)&&!/\d{3,}/.test(z)).sort((a,b)=>b.length-a.length)[0];return x?[x,ne[ai-1][1]]:null};
  // Zellen der ersten Zeilen (Spalten stehen mit Tabulator in einer Zeile): der Name steht oft neben Spaltenköpfen wie „ANREISE“
  const cells=head.flatMap(([l,i])=>l.split(/\s*[·|•\t]\s*/).map(x=>x.trim()).filter(Boolean).map(x=>[x,i]));
  const c=cells.find(([l])=>l.length<=70&&HOT.test(l)&&!/[:@]/.test(l)&&!SKIP.test(l)&&!findDates(l).length)||cells.find(([l])=>l.length<=70&&LEGAL.test(l)&&!SKIP.test(l))||above()||head.find(([l])=>l.length>=3&&l.length<=60&&!SKIP.test(l)&&!/\d{3,}/.test(l)&&/\p{L}{3}/u.test(l)&&!REC.test(l));
  if(c){const cs=c[0].split(/\s*[·|•\t]\s*/).map(x=>x.trim()).filter(Boolean);
   r.name=lead(cs.find(x=>HOT.test(x)&&!SKIP.test(x))||cs.find(x=>LEGAL.test(x)&&!SKIP.test(x))||cs.find(x=>x.length>=3&&/\p{L}{3}/u.test(x)&&!SKIP.test(x)&&!/\d{3,}/.test(x))||cs[0]);ni=c[1]}}
 else if(ni<0){const f=ne.find(([l])=>l.startsWith(r.name));if(f)ni=f[1]}
 // Besteht der Name nur aus Gattungswörtern („Hotel & Restaurant“), steht der eigentliche Name in der Zeile davor
 if(r.name&&ni>=0&&/^(?:(?:hotel|restaurant|pension|gasthof|gasthaus|resort|hostel|apartments?|villa|spa|inn|lodge|garni|und|and|&)\s*)+$/i.test(r.name)){
  const q=ne.findIndex(x=>x[1]===ni),pv=ne[q-1];if(pv&&pv[0].length<=50&&!SKIP.test(pv[0])&&/\p{L}{3}/u.test(pv[0])&&!REC.test(pv[0]))r.name=pv[0]}
 if(!r.address){
  const cand=[];
  for(let i=0;i<ln.length;i++){
   const nl=ln[i]?ln.slice(i+1,i+4).find(l=>l):'',a=nl?addr(ln[i],nl):'';if(a){cand.push({a,i});continue}
   if(ST2.test(ln[i])&&/\b\d{4,6}\b/.test(ln[i])){cand.push({a:ln[i],i});continue}
   const p=parts(ln[i]),z=p.findIndex(x=>ZIP.test(x)||ZIP2.test(x));
   if(p.length>=2&&z>0&&(ST1.test(p[z-1])||ST2.test(p[z-1]))){cand.push({a:`${p[z-1]}, ${p[z]}`,i});continue}
   const m=/^(.+?\s\d{1,4}\s?[a-z]?),\s*((?:[A-Z]{1,2}[- ])?\d{4,5}\s+[\p{Lu}][\p{L}.\-/ ()]+)$/u.exec(ln[i]);
   if(m&&ST1.test(m[1]))cand.push({a:`${m[1]}, ${m[2]}`,i})}
  const isRec=c=>ln.slice(Math.max(0,c.i-3),c.i+1).some(l=>REC.test(l));
  const near=ni>=0?cand.filter(c=>c.i>=ni&&c.i<=ni+7&&!isRec(c)):[],foot=cand.filter(c=>c.i>=ln.length-24&&!isRec(c));
  r.address=(near[0]||foot[0]||cand.find(c=>!isRec(c)))?.a||''}
 const ph=/(?:\btel(?:efon|\.)?|phone|\bfon\b|mobil|\bph\.?)\s*[:.]?\s*(\+?\d[\d ()/.\-]{6,22}\d)/i.exec(text);if(ph)r.phone=ph[1].replace(/\s+/g,' ').trim();
 const u=/\b(?:https?:\/\/)?(www\.[a-z0-9\-.]+\.[a-z]{2,}(?:\/[^\s)<>,;]*)?)/i.exec(text);
 if(u&&!PLATFORM.test(u[1])){r.url='https://'+u[1].replace(/[.,;]+$/,'')}
 return r}

// ---------------------------------------------------------------- Nummern, Zahlstatus
export const REFB=/\b(?:buchungs?(?:nummer|-?nr\.?|code|referenz|-?id)|miet-?vertrags?(?:nummer|-?nr\.?)|mietvertrag\s*(?:nr\.?|nummer)|vertrags?(?:nummer|-?nr\.?)|auftrags?(?:nummer|-?nr\.?)|vorgangs?(?:nummer|-?nr\.?)|(?:reservation|reservierung|booking|buchung)(?=\s*[:#])|reservierungs?(?:nummer|-?nr\.?|code)|reservation\s*(?:number|no\.?|code|id)|booking\s*(?:number|no\.?|ref(?:erence)?|code|id)|confirmation\s*(?:number|no\.?|code)|best[äa]tigungs?(?:nummer|code)|res\.?\s?-?nr\.?)/;
const REFI=/(?:rechnungs?(?:nummer|-?nr\.?)|rechnung\s*(?:nr\.?|no\.?|number)|invoice\s*(?:number|no\.?|nr\.?|#)|belegnummer|beleg-?nr\.?)/;
export const refOf=(text,re)=>{
 const rx=new RegExp(re.source+'\\s*[:#.]?[ \\t]*\\n?[ \\t]*([A-Z0-9][A-Z0-9\\-/.]{2,24})','gi');
 for(const m of text.matchAll(rx)){const v=m[1].replace(/[.\-/]+$/,'');if(/\d/.test(v)&&!findDates(v).length&&v.length>=3)return v}
 return''};
const NEGPAID=/to be paid|pay at (?:the )?(?:property|hotel)|pay on arrival|vor ort (?:zu )?zahlen|zahlung vor ort|bei anreise zahl|unbezahlt|nicht bezahlt|noch offen|offen(?:er)? betrag|zahlbar|f[äa]llig|unpaid|not paid|payment due|outstanding|please pay|bitte [üu]berweisen|bitte zahlen/i;
const PAID=/\bbezahlt\b|paid (?:by|with|via|in cash)|beglichen|betrag (?:dankend )?erhalten|zahlung erhalten|paid in full|fully paid|has been paid|payment received|amount paid:?\s*[1-9]|bereits bezahlt|already paid|zahlung per (?:kreditkarte|karte|paypal) erfolgt|vollst[äa]ndig bezahlt|saldo:?\s*0[,.]00|restbetrag:?\s*0[,.]00|balance:?\s*0[,.]00/i;

/** Rechnung/Bestätigung lesen. Rückgabe: Felder der Buchung und des Ortes plus Liste der nicht erkannten Angaben. */
export function parseInvoice(raw,{year=0}={}){
 const text=norm(raw),s=stay(text,year),p=place(text),t=total(text),pf=PLATFORM.exec(text),ref=refOf(text,REFB)||refOf(text,REFI);
 const paid=PAID.test(text)&&!NEGPAID.test(text);
 const o={name:p.name,address:p.address,phone:p.phone,url:p.url,provider:pf?pf[0].replace(/^./,c=>c.toUpperCase()).replace(/^Hrs$/i,'HRS'):p.name,ref,
  inDate:s.in,inTime:s.inT,outDate:s.out,outTime:s.outT,price:t.price,cur:t.cur,paid,nights:s.nights};
 o.missing=[['name','Name'],['address','Adresse'],['inDate','Check-in'],['outDate','Check-out'],['price','Preis'],['ref','Nummer']].filter(([k])=>o[k]==null||o[k]==='').map(x=>x[1]);
 return o}
