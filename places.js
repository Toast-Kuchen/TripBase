// Ortssuche (OpenStreetMap-Daten über Photon/Overpass, optional Google Places über den eigenen Proxy), Ortsfotos, Titelbild-Vorschläge.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,tfetch,rows,S,toast,rd,shrink,form,route}from './ui.js';

// ---------- OpenStreetMap: Photon (Namen/Adressen) und Overpass (Kategorien) ----------
const CATS={restaurant:['amenity','restaurant'],café:['amenity','cafe'],cafe:['amenity','cafe'],bar:['amenity','bar'],hotel:['tourism','hotel'],museum:['tourism','museum'],sehenswürdigkeit:['tourism','attraction'],sehenswürdigkeiten:['tourism','attraction'],supermarkt:['shop','supermarket'],strand:['natural','beach'],tempel:['amenity','place_of_worship'],park:['leisure','park'],markt:['amenity','marketplace']};
const GC={};
export async function geocode(q){try{const f=(await(await tfetch('https://photon.komoot.io/api/?limit=1&lang=de&q='+encodeURIComponent(q))).json()).features?.[0];return f?{lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0]}:null}catch{return null}}
export const geoc=async a=>GC[a]??=await geocode(a);
export async function freeSearch(q,area){let m=q.match(/^(.+?)\s+(?:in|bei|near)\s+(.+)$/i);if(!m&&CATS[q.toLowerCase().trim()]&&area)m=[0,q.trim(),area];const c=m&&CATS[m[1].toLowerCase().trim()],bias=area?await geoc(area):null;
 if(c){const g=await geoc(m[2]);if(!g)return[];
  const o=await(await tfetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(`[out:json][timeout:20];nwr["${c[0]}"="${c[1]}"]["name"](around:6000,${g.lat},${g.lon});out center 15;`)})).json();
  return o.elements.map(e=>{const t=e.tags;return{placeId:`osm:${e.type}/${e.id}`,name:t.name,address:[t['addr:street']&&t['addr:street']+' '+(t['addr:housenumber']||''),t['addr:city']].filter(Boolean).join(', '),lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,website:t.website||t['contact:website'],phone:t.phone||t['contact:phone'],category:m[1],hours:t.opening_hours}})}
 const km=(a,b)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(b.lat-a.lat)/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lon-a.lon)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
 const mp=f=>{const p=f.properties;return{placeId:`osm:${p.osm_type}${p.osm_id}`,name:p.name||p.street||q,address:[p.street&&p.street+' '+(p.housenumber||''),p.postcode,p.city||p.state,p.country].filter(Boolean).join(', '),lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],category:p.osm_value}};
 const ph=async t=>((await(await tfetch('https://photon.komoot.io/api/?limit=15&lang=de&q='+encodeURIComponent(t)+(bias?`&lat=${bias.lat}&lon=${bias.lon}`:''))).json()).features||[]).map(mp);
 let r=await ph(area?q+' '+area:q);if(bias)r=r.filter(x=>km(bias,x)<60);
 if(bias&&r.length<3){try{const re=q.replace(/[^\p{L}\p{N} ]/gu,' ').trim().split(/\s+/).join('.*');if(re){const o=await(await tfetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(`[out:json][timeout:20];nwr["name"~"${re}",i](around:25000,${bias.lat},${bias.lon});out center 15;`)})).json();
  for(const e of o.elements){const t=e.tags,x={placeId:`osm:${e.type[0].toUpperCase()}${e.id}`,name:t.name,address:[t['addr:street']&&t['addr:street']+' '+(t['addr:housenumber']||''),t['addr:city']].filter(Boolean).join(', '),lat:e.lat??e.center?.lat,lon:e.lon??e.center?.lon,website:t.website,phone:t.phone,hours:t.opening_hours,category:t.tourism||t.amenity||t.shop};if(x.lat!=null&&!r.some(y=>y.placeId===x.placeId))r.push(x)}}}catch{}}
 return r}

// ---------- Google Places über den eigenen Proxy (optional, siehe worker.js) ----------
export async function googleSearch(q,area){
 const r=await tfetch(`${S.proxy}/search?q=${encodeURIComponent(area?`${q} ${area}`:q)}`);
 if(!r.ok)throw new Error('Proxy antwortet mit '+r.status);
 const j=await r.json();if(!Array.isArray(j))throw new Error('unerwartete Antwort');
 return j.map(x=>({...x,source:'google'}))}
/** Sucht bevorzugt über Google (falls ein Proxy eingetragen ist), sonst/ersatzweise über OpenStreetMap. */
export async function searchAll(q,area){
 if(S.proxy&&navigator.onLine){
  try{const r=await googleSearch(q,area);if(r.length)return{results:r,source:'google'}}
  catch(e){return{results:await freeSearch(q,area),source:'osm',note:'Google nicht erreichbar ('+e.message+'), zeige OpenStreetMap-Ergebnisse.'}}}
 return{results:await freeSearch(q,area),source:'osm'}}
/** Foto-URL eines Ortes: Google-Fotos werden nie gespeichert, nur online über den Proxy geladen. Sonst eigenes lokales Bild. */
export const photoUrl=p=>p.photoRef&&S.proxy&&navigator.onLine&&/^places\/[\w-]+\/photos\/[\w-]+$/.test(p.photoRef)?`${S.proxy}/photo?ref=${encodeURIComponent(p.photoRef)}`:(p.img||'');

// ---------- Ortsfoto aus Wikipedia/Wikimedia Commons (frei lizenziert, wird lokal gespeichert) ----------
export async function wikiPhoto(p){
 if(!navigator.onLine||p.lat==null||p.img||p.photoRef)return;
 try{
  const j=await(await tfetch(`https://de.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${p.lat}%7C${p.lon}&ggsradius=600&ggslimit=10&prop=pageimages%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=600&format=json&origin=*`)).json();
  const w=p.title.toLowerCase().split(/\W+/).filter(x=>x.length>3),pg=Object.values(j.query?.pages||{}).find(x=>x.thumbnail&&w.some(k=>x.title.toLowerCase().includes(k)));
  if(!pg)return;const cur=await D.get('places',p.id);if(!cur||cur.img)return;
  cur.img=await rd(await(await tfetch(pg.thumbnail.source)).blob());cur.imgSrc=pg.fullurl;await D.put('places',cur)}catch{}}

/** Fehlende Koordinaten online nachholen (je Datensatz nur ein Versuch). Gibt true zurück, wenn etwas ergänzt wurde. */
export async function backfill(list,store,query){
 if(!navigator.onLine)return false;let n=0;
 for(const p of list.filter(p=>p.lat==null&&!p.geoTried)){p.geoTried=true;const g=await geocode(query(p));if(g){p.lat=g.lat;p.lon=g.lon;n++}await D.put(store,p)}
 return n>0}

export async function savePlace(tid,x){
 const ex=await rows('places',tid),f=ex.find(p=>(x.placeId&&p.placeId===x.placeId)||(p.title===x.name&&(p.address||'')===(x.address||'')));
 if(f){toast('Ort ist schon vorhanden.');return f}
 const p=await D.put('places',{tripId:tid,title:x.name,address:x.address,lat:x.lat,lon:x.lon,url:x.website,cat:x.category,placeId:x.placeId,hours:x.hours,phone:x.phone,
  rating:x.rating,photoRef:x.photo,src:x.source||'osm',updated:Date.now(),kind:L.guessKind(x.category),fav:false});
 wikiPhoto(p);return p}

function searchDlg(t){return new Promise(async res=>{
 const d=$('#dlg2'),st=await rows('stations',t.id),ar=[...L.sortStations(st).map(s=>s.name),t.dest].filter((x,i,a)=>x&&a.indexOf(x)===i);let out=null,rs=[],src='osm';
 d.innerHTML=`<h2>Ort suchen</h2><label>Gebiet<select id="sar">${ar.map(a=>`<option>${esc(a)}</option>`).join('')}</select></label><label>Suchbegriff<input id="sq" placeholder="z. B. Restaurant, Café, Wat Arun" enterkeyhint="search"></label><button class="pri" id="sg" style="width:100%">Suchen</button><div id="sr" class="mut"></div><div class="row w" style="margin-top:8px"><button id="sm">Manuell anlegen</button><button id="sx">Abbrechen</button></div><div class="mut" id="sa2">${S.proxy?'Quelle: Google Places (Proxy), sonst OpenStreetMap':'Ortsdaten © OpenStreetMap-Mitwirkende'}</div>`;
 const go=async()=>{const q=$('#sq').value.trim();if(!q)return;$('#sr').textContent='Suche …';
  try{const r=await searchAll(q,$('#sar').value);rs=r.results;src=r.source;
   $('#sr').innerHTML=(r.note?`<div class="warn">${esc(r.note)}</div>`:'')+(rs.length?rs.map((x,i)=>`<button class="opt" data-i="${i}"><b>${esc(x.name)}</b><br><span class="mut">${esc(x.address||x.category||'')}${x.rating?' · ★ '+x.rating:''}${x.hours?' · '+esc(x.hours):''}</span></button>`).join(''):'Keine Treffer. Anderen Begriff versuchen oder manuell anlegen.');
   $('#sa2').textContent=src==='google'?'Ergebnisse: Google Places':'Ortsdaten © OpenStreetMap-Mitwirkende'}
  catch{$('#sr').textContent='Suche nur online möglich. Du kannst den Ort manuell anlegen.'}};
 d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='sg')go();else if(b.id==='sx')d.close();else if(b.id==='sm'){out='manual';d.close()}
  else if(b.dataset.i!=null){out=await savePlace(t.id,rs[+b.dataset.i]);d.close()}};
 d.onclose=()=>{d.onclose=null;d.onclick=null;res(out)};d.showModal();
 $('#sq').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}}})}

/** Ort suchen oder manuell anlegen. Liefert den gespeicherten Ort oder null. */
export async function searchPlace(t){
 const r=await searchDlg(t);if(r!=='manual')return r;
 const m=await form('Ort manuell anlegen',[{k:'title',l:'Name',r:1},{k:'address',l:'Adresse oder Stadt (für die Position)'},{k:'cat',l:'Kategorie (z. B. Restaurant)'}],{},'#dlg2');if(!m)return null;
 const g=await geocode(`${m.title} ${m.address||''}`);if(!g)toast('Position nicht ermittelt, wird später online nachgeholt.');
 return savePlace(t.id,{name:m.title,address:m.address,category:m.cat,lat:g?.lat,lon:g?.lon,source:'manual'})}

/** Eigenes Bild für Ort/Station/Reise wählen: input type=file muss direkt aus einem Tippen heraus geöffnet werden. */
export function ownPhotoInput(store,rec,width=800,after=route){
 const f=document.createElement('input');f.type='file';f.accept='image/*';
 f.onchange=async()=>{if(!f.files[0])return;try{rec.img=await shrink(f.files[0],width);delete rec.imgSrc;delete rec.photoRef;await D.put(store,rec);after()}catch{toast('Bild konnte nicht gelesen werden.')}};
 f.click()}

// ---------- Titelbild-Vorschläge (Wikimedia Commons) ----------
export async function coverCandidates(kw){
 const j=await(await tfetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(kw+' filetype:bitmap')}&prop=imageinfo&iiprop=url%7Csize%7Cmime&iiurlwidth=900&format=json&origin=*`)).json();
 return Object.values(j.query?.pages||{}).map(p=>({t:p.title,i:p.imageinfo?.[0]})).filter(x=>x.i&&x.i.mime==='image/jpeg'&&x.i.width>=1400&&x.i.width>x.i.height*1.3&&!/flag|map|karte|logo|wappen|coat|locator|stamp|diagram|plan|poster|cover/i.test(x.t)).map(x=>({thumb:x.i.thumburl,page:x.i.descriptionurl}))}
export async function setCover(t,c){
 try{t.img=await rd(await(await tfetch(c.thumb)).blob());t.imgSrc=c.page;t.imgTried=true;await D.put('trips',t);return true}catch{toast('Bild konnte nicht geladen werden.');return false}}
/** Dialog mit Bildvorschlägen; die Auswahl trifft der Nutzer. Resolved, wenn der Dialog erledigt ist. */
export function coverPicker(t){return new Promise(res=>{
 const d=$('#dlg2');let sel=null;
 d.innerHTML=`<h2>Titelbild wählen</h2><div id="cg" class="mut">Suche Bilder …</div><div class="row w"><label class="btn pk">Eigenes Foto<input type="file" accept="image/*" id="cf" hidden></label>${t.img?'<button id="cr">Entfernen</button>':''}<button id="cx">Überspringen</button></div><div class="mut">Fotos: Wikimedia Commons (Lizenz über den Quellenlink)</div>`;
 d.onclick=null;d.onclose=async()=>{d.onclose=null;try{await sel?.()}finally{res()}};d.showModal();
 $('#cx').onclick=()=>{sel=async()=>{t.imgTried=true;await D.put('trips',t)};d.close()};
 const cr=$('#cr');if(cr)cr.onclick=()=>{sel=async()=>{delete t.img;delete t.imgSrc;t.imgTried=true;await D.put('trips',t)};d.close()};
 $('#cf').onchange=async e=>{const f=e.target.files[0];if(!f)return;sel=async()=>{t.img=await shrink(f,1000);delete t.imgSrc;t.imgTried=true;await D.put('trips',t)};d.close()};
 coverCandidates(t.dest).then(cs=>{const g=$('#cg');if(!g)return;g.innerHTML=cs.slice(0,8).map((c,i)=>`<img src="${c.thumb}" data-i="${i}" class="ci" alt="Vorschlag ${i+1}">`).join('')||'Keine passenden Bilder gefunden.';
  g.onclick=e=>{const i=e.target.dataset.i;if(i==null)return;sel=()=>setCover(t,cs[+i]);d.close()}}).catch(()=>{const g=$('#cg');if(g)g.textContent='Vorschläge nur online möglich. Du kannst ein eigenes Foto wählen.'})})}
