// Wetter (Open-Meteo), Wechselkurse (frankfurter.app), PDF-Erzeugung ohne Bibliothek.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,tfetch,fd,fdw,rows,S,toast}from './ui.js';

// ---------- Wechselkurse ----------
export async function fetchRate(c){for(const u of[`https://api.frankfurter.dev/v1/latest?base=${c}&symbols=EUR`,`https://api.frankfurter.app/latest?from=${c}&to=EUR`,`https://open.er-api.com/v6/latest/${c}`]){try{const j=await(await tfetch(u)).json(),r=j.rates?.EUR;if(typeof r==='number')return r}catch{}}return null}
export async function refreshRates(cs,force){const cur=(await D.get('settings','rates'))?.v||{},out={ch:false,fail:[]};if(!navigator.onLine)return out;const old=!cur.at||Date.now()-cur.at>6*36e5;
 for(const c of cs.filter(c=>c&&c!=='EUR'&&(force||old||!cur[c]))){const r=await fetchRate(c);if(r){cur[c]=r;out.ch=true}else out.fail.push(c)}
 if(out.ch){cur.at=Date.now();await D.put('settings',{id:'rates',v:cur});S.rates=cur}return out}

// ---------- Wetter pro Station (Open-Meteo, ohne Schlüssel, 16 Tage) ----------
const WI=c=>c===0?'☀️':c<=2?'🌤️':c===3?'☁️':c<=48?'🌫️':c<=67?'🌧️':c<=77?'🌨️':c<=82?'🌦️':'⛈️';
/** Zeichnet das Wetter in #wx. Letzter Stand bleibt offline mit Zeitstempel erhalten. */
export async function weather(t,it,force){
 const key='wx:'+t.id,el=$('#wx');if(!el)return;
 let c=(await D.get('settings',key))?.v;
 const sts=L.sortStations(await rows('stations',t.id)),seen=new Set;
 const places=(sts.length?sts.map(s=>({s:s.name,g:s.lat!=null?{latitude:s.lat,longitude:s.lon}:null})):[{s:t.dest,g:null}]).filter(x=>x.s&&!seen.has(x.s.toLowerCase())&&seen.add(x.s.toLowerCase()));
 const draw=()=>{
  if(!el.isConnected)return; // Seite wurde inzwischen gewechselt: nichts mehr zeichnen
  let body='<span class="mut">Lade Wetter …</span>',warn='',out='';
  if(c?.out?.length){
   body=c.out.map(o=>{
    let ix=o.d.time.map((d,i)=>i).filter(i=>o.d.time[i]>=t.start&&o.d.time[i]<=t.end);
    if(!ix.length){ix=[0,1,2,3,4];out='1'}
    ix.slice(0,7).forEach(i=>{if(o.d.precipitation_probability_max[i]>=70)it.filter(a=>a.date===o.d.time[i]&&/Aktivität|Sehenswürdigkeit|Ticket/.test(a.type)).forEach(a=>warn+=`<div class="warn">⚠ ${fd(a.date)}: Regen wahrscheinlich, ${esc(a.title)}</div>`)});
    return`<div><b>${esc(o.s)}</b></div><div class="wd">${ix.slice(0,7).map(i=>`<div class="wt"><div class="mut">${new Date(o.d.time[i]+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric'})}</div><div class="wi">${WI(o.d.weathercode[i])}</div><div>${Math.round(o.d.temperature_2m_max[i])}°<span class="mut"> ${Math.round(o.d.temperature_2m_min[i])}°</span></div><div class="mut">💧${o.d.precipitation_probability_max[i]??'?'}%</div></div>`).join('')}</div>`}).join('')
    +warn+`<div class="mut" style="font-size:.8rem">${out?'Reise außerhalb der 16-Tage-Vorhersage, zeige die nächsten Tage. ':''}Stand: ${new Date(c.at).toLocaleString('de-DE')}${navigator.onLine?'':' (offline, nicht aktuell)'}</div>`}
  else if(!navigator.onLine)body='<span class="mut">Offline: noch kein Wetter gespeichert.</span>';
  el.innerHTML=`<div class="row"><b>Wetter</b><button id="wxr" class="ib" aria-label="Aktualisieren">↻</button></div>`+body;
  const rb=el.querySelector('#wxr');if(rb)rb.onclick=()=>weather(t,it,true)};
 draw();
 const stale=force||!c||Date.now()-c.at>18e5||c.out.length!==places.length||places.some((p,i)=>c.out[i]?.s!==p.s);
 if(!navigator.onLine||!stale)return;
 try{const out=[];
  for(const p of places){
   let g=p.g||c?.out?.find(o=>o.s===p.s)?.g;
   if(!g){const r=(await(await tfetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name='+encodeURIComponent(p.s))).json()).results?.[0];if(!r)continue;g={latitude:r.latitude,longitude:r.longitude}}
   const w=await(await tfetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=16`)).json();
   out.push({s:p.s,g,d:w.daily})}
  c={at:Date.now(),out};await D.put('settings',{id:key,v:c});draw()}
 catch{if(force)toast('Wetter konnte nicht geladen werden (nur online abrufbar, ggf. später erneut versuchen).')}}

// ---------- PDF ohne Bibliothek (Helvetica, Text) ----------
export function makePdf(L){const cl=s=>String(s).replace(/[–—]/g,'-').replace(/→/g,'->').replace(/[“”„]/g,'"').replace(/[’‘]/g,"'").replace(/€/g,'EUR').replace(/[^\x20-\xff]/g,''),e2=s=>s.replace(/[\\()]/g,'\\$&'),pgs=[];let y=800,pg=[];
 for(const l of L){const sz=l.s,mx=Math.floor((515-(l.ind?14:0))/(sz*.52)),lines=[];let cur='';for(const w of cl(l.x||'').split(' ')){if(cur&&(cur+' '+w).length>mx){lines.push(cur);cur=w}else cur=(cur+' '+w).trim()}lines.push(cur);if(l.gap)y-=8;
  for(const s of lines){if(y<50){pgs.push(pg);pg=[];y=800}y-=sz*1.4;pg.push(`BT /F${l.b?2:1} ${sz} Tf ${40+(l.ind?14:0)} ${y.toFixed(1)} Td (${e2(s)}) Tj ET`)}}
 pgs.push(pg);const O=[],n=pgs.length;O[1]='<< /Type /Catalog /Pages 2 0 R >>';O[2]=`<< /Type /Pages /Kids [${pgs.map((_,i)=>`${5+i*2} 0 R`).join(' ')}] /Count ${n} >>`;
 O[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';O[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
 pgs.forEach((p,i)=>{const s=p.join('\n');O[5+i*2]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6+i*2} 0 R >>`;O[6+i*2]=`<< /Length ${s.length} >>\nstream\n${s}\nendstream`});
 let out='%PDF-1.4\n';const off=[];for(let i=1;i<O.length;i++){off[i]=out.length;out+=`${i} 0 obj\n${O[i]}\nendobj\n`}
 const x=out.length;out+=`xref\n0 ${O.length}\n0000000000 65535 f \n`+off.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${O.length} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
 return new Blob([Uint8Array.from(out,c=>c.charCodeAt(0))],{type:'application/pdf'})}
