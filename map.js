// Interaktive Karte (Leaflet) mit Pins für Orte und Stationen. Kacheln brauchen Internet; gespeicherte Pins bleiben offline.
import*as L2 from './lib.js';
import{esc,rows,S,card}from './ui.js';
import{backfill}from './places.js';
import{sheet}from './sheet.js';

let current=null; // aktuelle Leaflet-Karte, wird beim Neuzeichnen entfernt

export async function mapTab(c,t){
 const Lf=window.L;
 if(current){current.remove();current=null}
 const[all,sts]=await Promise.all([rows('places',t.id),rows('stations',t.id)]);
 // fehlende Koordinaten online nachholen
 Promise.all([backfill(all,'places',p=>p.title+' '+(p.address||'')),backfill(sts,'stations',s=>`${s.address||s.name} ${t.dest}`)]).then(r=>{if(r.some(Boolean)&&location.hash.includes('/map'))window.dispatchEvent(new Event('hashchange'))});
 // Google-Orte nur mit ausdrücklicher Einstellung auf der OSM-Karte zeigen (Nutzungsbedingungen von Google Places)
 const hiddenG=all.filter(p=>p.lat!=null&&p.src==='google'&&!S.googleMap).length;
 const pl=all.filter(p=>p.lat!=null&&p.lon!=null&&(p.src!=='google'||S.googleMap)),stp=L2.sortStations(sts).filter(s=>s.lat!=null&&s.lon!=null);
 const list=pl.map(p=>card('place',p.id,esc(p.title),esc([p.cat,p.address].filter(Boolean).join(' · ')))).join('');
 const missing=all.filter(p=>p.lat==null).length;
 c.innerHTML=`<h2>Karte</h2>${pl.length||stp.length?'<div id="lmap" class="lmap" role="application" aria-label="Karte"></div>':'<p class="mut">Orte und Stationen erscheinen hier, sobald sie eine Position haben.</p>'}
  <p class="mut">Pin antippen für Details. Ohne Internet bleiben Pins und Listen verfügbar, die Kartenkacheln fehlen. Die chronologische Liste im Plan bleibt die Hauptansicht.</p>`
  +(stp.length?'<h3>Stationen</h3>'+stp.map((s,i)=>card('station',s.id,`${i+1}. ${esc(s.name)}`,esc(s.address||s.desc||''))).join(''):'')
  +(list?'<h3>Orte</h3>'+list:'')
  +(missing?`<p class="mut">${missing} Orte ohne Position.</p>`:'')+(hiddenG?`<p class="mut">${hiddenG} Orte aus Google werden auf dieser Karte nicht angezeigt (Einstellungen → Karte).</p>`:'');
 if(!pl.length&&!stp.length)return;
 if(!Lf){const m=c.querySelector('#lmap');if(m)m.outerHTML='<p class="warn">Kartenbibliothek nicht geladen. Die Orte stehen in der Liste.</p>';return}
 const map=Lf.map('lmap',{zoomControl:true,tap:false});current=map;
 Lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
 const pts=[];
 for(const p of pl){const m=Lf.marker([p.lat,p.lon],{title:p.title,icon:Lf.divIcon({className:'pinw',html:'<div class="pin"></div>',iconSize:[22,22],iconAnchor:[11,22]})}).addTo(map);m.on('click',()=>sheet('place',p.id));pts.push([p.lat,p.lon])}
 stp.forEach((s,i)=>{const m=Lf.marker([s.lat,s.lon],{title:s.name,icon:Lf.divIcon({className:'stw',html:`<div class="stp">${i+1}</div>`,iconSize:[28,28],iconAnchor:[14,14]})}).addTo(map);m.on('click',()=>sheet('station',s.id));pts.push([s.lat,s.lon])});
 if(stp.length>1)Lf.polyline(stp.map(s=>[s.lat,s.lon]),{color:'#0f7b8a',weight:3,dashArray:'6 8'}).addTo(map);
 if(pts.length===1)map.setView(pts[0],13,{animate:false});else map.fitBounds(pts,{padding:[30,30],maxZoom:14,animate:false});
 // Die Karte kann bis dahin schon wieder entfernt sein (Reiter gewechselt): dann nichts mehr anfassen.
 setTimeout(()=>{if(current===map&&map.getContainer().isConnected)map.invalidateSize()},60)}
