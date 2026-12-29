// Ortssuche (OpenStreetMap-Daten über Photon/Overpass mit Karte, Trefferliste und Vorschau, optional Google Places über den eigenen Proxy), Ortsfotos, Titelbild-Vorschläge.
import*as D from './db.js';
import*as L from './lib.js';
import*as PS from './placesearch.js';
import{$,esc,tfetch,rows,S,toast,rd,shrink,form,route,httpUrl,tiles}from './ui.js';
import{ic,typeIc}from './icons.js';

// ---------- OpenStreetMap: Photon (Namen/Adressen) und Overpass (Kategorien, Namen, Einzelorte) ----------
const GC={};
export async function geocode(q){try{const f=(await(await tfetch('https://photon.komoot.io/api/?limit=1&lang=de&q='+encodeURIComponent(q))).json()).features?.[0];return f?{lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0]}:null}catch{return null}}
export const geoc=async a=>GC[a]??=await geocode(a);
const photon=async(q,n=15,b=null)=>(await(await tfetch(`https://photon.komoot.io/api/?limit=${n}&lang=de&q=${encodeURIComponent(q)}${b?`&lat=${b.lat}&lon=${b.lon}`:''}`)).json()).features||[];
const overpass=async q=>(await(await tfetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)})).json()).elements||[];
const HC={};
/** Bezugsort (Reiseziel, Stadt …) samt Rahmen; Fehler werden nicht gemerkt. */
export const hintOf=async a=>HC[a]||(HC[a]=PS.refFromPhoton(await photon(a,3)));
/** Photon kennt nur den Namen vor Ort (oder name:de). Für Treffer mit nichtlateinischem Namen (Thai, Kyrillisch …) werden die deutschen und englischen Namen einmal bei Overpass nachgeladen
 *  (gesendet werden nur die OSM-Kennungen dieser Treffer). Schlägt das fehl, bleibt der Name vor Ort. */
const latin=async hs=>{const q=PS.qIds([...new Set(hs.filter(h=>h&&h.src==='photon'&&PS.nonLatin(h.name)).map(h=>h.placeId))].slice(0,30));
 if(!q)return hs;try{return PS.applyNames(hs,await overpass(q))}catch{return hs}};
/** Freie Suche über OpenStreetMap. hint = Bezugsort {name,lat,lon,bbox,big} (weich: nur Hinweis, nichts wird ausgeschlossen), strong = Bezug ausdrücklich gewählt.
 *  Nennt der Suchbegriff selbst einen Ort („Freibad Schluchsee“), gilt dieser. Liefert {hits,center,ref,P,note,info}; wirft nur, wenn kein Dienst erreichbar war. */
export async function findPlaces(q,hint=null,strong=false){
 const P=PS.parseQuery(q);let ok=0,bad=0,ref=null,name=q,note='';const T=p=>p.then(r=>(ok++,r),()=>(bad++,null));
 if(P.cat&&P.where)ref=PS.refFromPhoton(await T(photon(P.where,3,hint)));
 else if(!P.cat)for(const c of PS.splitCandidates(q)){const r=PS.refFromPhoton(await T(photon(c.where,3,hint)),true);if(r){ref=r;name=c.name;break}}
 const center=ref||hint||null,area=ref||(hint&&!hint.big?hint:null);
 const fp=x=>(x||[]).map((f,i,a)=>PS.fromPhoton(f,i,a.length,q)),fo=(x,n)=>(x||[]).map(e=>PS.fromOverpass(e,n));
 if(P.cat&&!area)note=`Tipp: Ort dazu schreiben, z. B. „${P.catWord} in …“, dann wird dort gesucht.`;
 const[ph,oc,on]=await Promise.all([T(photon(q,15,center)),P.cat&&area?T(overpass(PS.qCat(P.cat,area,strong&&!ref?3000:5000))):null,!P.cat&&ref&&PS.qName(name,ref)?T(overpass(PS.qName(name,ref,15000))):null]);
 let hits=await latin([...fp(ph),...fo(oc,area?.name),...fo(on,ref?.name)]);
 const run=()=>PS.rank(PS.merge(hits),{q,P,center,explicit:!!ref||strong});let r=run();
 if(!P.cat&&!ref&&area&&!r.some(h=>PS.sim(q,h.name)>=.8)){const e=await T(overpass(PS.qName(q,area,25000)));if(e){hits=[...hits,...fo(e,area.name)];r=run()}}
 if(!r.length)for(const v of PS.variants(q).slice(0,2)){const f=await T(photon(v,10,center)),e=area&&PS.qName(v,area)?await T(overpass(PS.qName(v,area,25000))):null;
  hits=await latin([...hits,...(f||[]).map((x,i,a)=>PS.fromPhoton(x,i,a.length,v)),...fo(e,area?.name)]);r=run();if(r.length){note='Keine genauen Treffer, aber ähnlich geschriebene:';break}}
 if(!ok&&bad)throw new Error('Netz');
 const info=ref?`Gesucht rund um ${ref.name}`:center?(strong?`Gesucht bei ${center.name}`:`Reiseziel „${center.name}“ nur als Hinweis: Nahes zuerst`):'Überall gesucht';
 return{hits:r,center,ref,P,note,info}}

const DC=new Map();
/** Webseite, Telefon, Öffnungszeiten und Wikipedia-Verweis eines OSM-Ortes nachladen (gesendet wird nur die OSM-Kennung des Treffers). */
export async function placeDetails(h){
 const q=PS.qId(h.placeId);if(!q||!navigator.onLine)return h;
 if(!DC.has(h.placeId))DC.set(h.placeId,overpass(q).then(e=>e[0]?PS.fromOverpass(e[0]):null,()=>{DC.delete(h.placeId);return null}));
 const o=await DC.get(h.placeId);if(!o)return h;const m={...h};
 if(PS.nonLatin(m.name)&&o.name&&!PS.nonLatin(o.name)){m.local||=m.name;m.name=o.name}
 if(o.address&&!PS.nonLatin(o.address)&&(!m.address||PS.nonLatin(m.address)||o.address.length>m.address.length))m.address=o.address; // Photon kennt oft nur Ort oder Straße vor Ort
 for(const k of['website','phone','hours','wikipedia','desc','address','local'])if(!m[k]&&o[k])m[k]=o[k];return m}

// ---------- Google Places über den eigenen Proxy (optional, siehe worker.js) ----------
export async function googleSearch(q,area){
 const r=await tfetch(`${S.proxy}/search?q=${encodeURIComponent(area?`${q} ${area}`:q)}`);
 if(!r.ok)throw new Error('Proxy antwortet mit '+r.status);
 const j=await r.json();if(!Array.isArray(j))throw new Error('unerwartete Antwort');
 return j.map(x=>({...x,source:'google'}))}
/** Sucht bevorzugt über Google (falls ein Proxy eingetragen ist), sonst/ersatzweise über OpenStreetMap. sc = {area: Gebietsname für Google, hint, strong}. */
export async function searchAll(q,sc){
 const osm=async note=>({...await findPlaces(q,sc.hint,sc.strong),source:'osm',note:note||''});
 if(S.proxy&&navigator.onLine){
  try{const r=await googleSearch(q,sc.area);if(r.length)return{hits:r.map(x=>({...x,g:'A',d:PS.dist(sc.hint,x),kind:L.guessKind(x.category),why:[x.category,x.rating?'★ '+x.rating:'',x.hours].filter(Boolean).join(' · ')})),source:'google',center:sc.hint,note:'',info:''}}
  catch(e){return osm('Google nicht erreichbar ('+e.message+'), zeige OpenStreetMap-Ergebnisse.')}}
 return osm()}
/** Foto-URL eines Ortes: Google-Fotos werden nie gespeichert, nur online über den Proxy geladen. Sonst eigenes lokales Bild. */
export const photoUrl=p=>p.photoRef&&S.proxy&&navigator.onLine&&/^places\/[\w-]+\/photos\/[\w-]+$/.test(p.photoRef)?`${S.proxy}/photo?ref=${encodeURIComponent(p.photoRef)}`:(p.img||'');

// ---------- Wikipedia: Foto (frei lizenziert, wird erst nach dem Übernehmen lokal gespeichert) und Kurzbeschreibung ----------
const WP='https://de.wikipedia.org/w/api.php?action=query&prop=pageimages%7Cinfo%7Cextracts&inprop=url&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exsentences=2&format=json&origin=*';
const okImg=u=>/^https:\/\/upload\.wikimedia\.org\//.test(u||'')?u:'';
/** Wikipedia-Seite zu einem Ort: erst über den OSM-Verweis (de:Titel), sonst über Namen und Position (600 m). Gibt {img,text,page} oder null. */
export async function wikiInfo(h){
 if(!navigator.onLine)return null;
 try{let pg=null;const m=/^de:(.+)$/.exec(h.wikipedia||'');
  if(m)pg=Object.values((await(await tfetch(`${WP}&redirects=1&titles=${encodeURIComponent(m[1])}`)).json()).query?.pages||{}).find(x=>x.extract||x.thumbnail);
  if(!pg&&h.lat!=null&&h.name){const j=await(await tfetch(`${WP}&generator=geosearch&ggscoord=${h.lat}%7C${h.lon}&ggsradius=600&ggslimit=10&exlimit=10`)).json();
   pg=Object.values(j.query?.pages||{}).filter(x=>(x.thumbnail||x.extract)&&PS.sim(h.name,x.title)>=.6).sort((a,b)=>!!b.thumbnail-!!a.thumbnail)[0]}
  return pg?{img:okImg(pg.thumbnail?.source),text:(pg.extract||'').trim(),page:httpUrl(pg.fullurl)?pg.fullurl:''}:null}catch{return null}}
/** Ortsfoto aus Wikipedia lokal speichern (pre = schon in der Vorschau gefundene Seite). */
export async function wikiPhoto(p,pre=null){
 if(!navigator.onLine||p.lat==null||p.img||p.photoRef)return;
 try{const w=pre?.img?pre:await wikiInfo({name:p.title,lat:p.lat,lon:p.lon});if(!w?.img)return;
  const cur=await D.get('places',p.id);if(!cur||cur.img)return;
  cur.img=await rd(await(await tfetch(w.img)).blob());cur.imgSrc=w.page;await D.put('places',cur)}catch{}}

/** Fehlende Koordinaten online nachholen (je Datensatz nur ein Versuch). Gibt true zurück, wenn etwas ergänzt wurde. */
export async function backfill(list,store,query){
 if(!navigator.onLine)return false;let n=0;
 for(const p of list.filter(p=>p.lat==null&&!p.geoTried)){p.geoTried=true;const g=await geocode(query(p));if(g){p.lat=g.lat;p.lon=g.lon;n++}await D.put(store,p)}
 return n>0}

export async function savePlace(tid,x){
 const ex=await rows('places',tid),f=ex.find(p=>(x.placeId&&p.placeId===x.placeId)||(p.title===x.name&&(p.address||'')===(x.address||'')));
 if(f){toast('Ort ist schon vorhanden.');return f}
 const p=await D.put('places',{tripId:tid,title:x.name,local:x.local||'',address:x.address,lat:x.lat,lon:x.lon,url:x.website,cat:x.category,placeId:x.placeId,hours:x.hours,phone:x.phone,
  rating:x.rating,photoRef:x.photo,src:x.source||'osm',updated:Date.now(),kind:L.KINDS.includes(x.kind)?x.kind:L.guessKind(x.category),fav:false});
 wikiPhoto(p,x.wiki);return p}

const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch{return u}};
const ctime=v=>/^[+\d][\d\s()\/.-]*$/.test(v)?v.replace(/[^+\d]/g,''):'';
const KD=h=>L.KINDS.includes(h.kind)?h.kind:L.guessKind(h.category);
/** Suchdialog: Suchfeld und Bereich oben, darunter Karte mit nummerierten Pins und Trefferkarten, Tippen öffnet die Vorschau, dort „Diesen Ort übernehmen“. */
function searchDlg(t){return new Promise(async res=>{
 const d=$('#dlg2'),st=L.sortStations(await rows('stations',t.id)),Lf=window.L;let out=null,rs=[],src='osm',map=null,pm=null,sel=-1,last=null;
 d.innerHTML=`<div id="s1"><h2>Ort suchen</h2><div class="dw"><input id="sq" placeholder="z. B. Freibad Schluchsee, Café, Wat Arun" enterkeyhint="search" autocomplete="off"><button class="pri ib" id="sg" aria-label="Suchen">${ic('search')}</button></div>
 <label>Bereich<select id="sar"><option value="auto">Automatisch${t.dest?' (Reiseziel als Hinweis)':''}</option><option value="all">Überall</option>${st.map((s,i)=>`<option value="s${i}">${esc(s.name)}</option>`).join('')}</select></label>
 <div id="si" class="mut"></div><div id="sr"></div><div class="row w" style="margin-top:8px"><button id="sm">Manuell anlegen</button><button id="sx">Abbrechen</button></div><div class="mut" id="sa2">${S.proxy?'Quelle: Google Places (Proxy), sonst OpenStreetMap':'Ortsdaten © OpenStreetMap-Mitwirkende'}</div></div><div id="s2" hidden></div>`;
 const scope=async()=>{const v=$('#sar').value;if(v==='all')return{area:'',hint:null,strong:false};
  if(v==='auto'){let h=null;if(t.dest)try{const r=await hintOf(t.dest);h=r&&{...r,name:t.dest}}catch{}return{area:t.dest||'',hint:h,strong:false}}
  const s=st[+v.slice(1)];let h=s.lat!=null?{name:s.name,lat:s.lat,lon:s.lon,bbox:null,big:false}:null;
  if(!h)try{const r=await hintOf(`${s.name} ${t.dest||''}`.trim());h=r&&{...r,name:s.name}}catch{}return{area:s.name,hint:h,strong:true}};
 const kill=()=>{map?.remove();map=null;pm?.remove();pm=null};
 const card=(h,i)=>`<button class="psc" data-i="${i}"><span class="psn">${i+1}</span><span class="psx"><b>${esc(h.name)}</b><span class="mut">${esc(h.why||'')}</span>${h.address?`<small class="mut">${esc(h.address)}</small>`:''}</span>${typeIc(KD(h),18)}</button>`;
 const list=()=>{const A=rs.filter(h=>h.g!=='B'),B=rs.filter(h=>h.g==='B'),pt=(a,tl)=>a.length?(tl?`<h3>${tl}</h3>`:'')+a.map(h=>card(h,rs.indexOf(h))).join(''):'';return pt(A,B.length?'Passt genau':'')+pt(B,'Ähnlich / in der Nähe')};
 const drawMap=ref=>{const el=$('#psm');if(!el)return;map=Lf.map(el,{zoomControl:false,tap:false});tiles(Lf,map);const pts=[];
  rs.forEach((h,i)=>{if(h.lat==null)return;Lf.marker([h.lat,h.lon],{title:h.name,icon:Lf.divIcon({className:'stw',html:`<div class="stp">${i+1}</div>`,iconSize:[28,28],iconAnchor:[14,14]})}).addTo(map).on('click',()=>show(i));pts.push([h.lat,h.lon])});
  if(ref){Lf.circleMarker([ref.lat,ref.lon],{radius:7,color:'#444',weight:2,fill:false}).addTo(map);pts.push([ref.lat,ref.lon])}
  if(pts.length)map.fitBounds(pts,{padding:[26,26],maxZoom:16});setTimeout(()=>map&&map.invalidateSize(),0)};
 const go=async()=>{const q=$('#sq').value.trim();if(!q)return;$('#sr').innerHTML='<p class="mut">Suche …</p>';$('#si').textContent='';kill();
  try{const r=await searchAll(q,await scope());rs=r.hits;src=r.source;last=r;
   const sh=rs.some(h=>h.lat!=null)&&Lf&&(src!=='google'||S.googleMap),sc=$('#sar').value;
   $('#sr').innerHTML=(r.note?`<div class="${/^Google/.test(r.note)?'warn':'mut'}">${esc(r.note)}</div>`:'')+(sh?'<div id="psm" class="psm" role="application" aria-label="Karte der Treffer"></div>':'')
    +(rs.length?list():`<p class="mut">Keine Treffer. Schreibweise ändern${sc!=='all'?' oder überall suchen':''} – oder den Ort manuell anlegen.</p>${sc!=='all'?'<button id="sw" class="sm">Überall suchen</button>':''}`);
   $('#si').textContent=r.info||'';$('#sa2').textContent=src==='google'?'Ergebnisse: Google Places':'Ortsdaten © OpenStreetMap-Mitwirkende, Wikipedia';if(sh)drawMap(r.ref)}
  catch{$('#sr').innerHTML='<p class="mut">Suche nur online möglich. Du kannst den Ort manuell anlegen.</p>'}};
 const info=h=>[h.local&&['info',`Vor Ort: ${esc(h.local)}`],h.address&&['pin',esc(h.address)],httpUrl(h.website)&&['link',`<a href="${esc(h.website)}" target="_blank" rel="noopener">${esc(host(h.website))}</a>`],h.phone&&ctime(h.phone.split(/[;,]/)[0].trim())&&['phone',`<a href="tel:${ctime(h.phone.split(/[;,]/)[0].trim())}">${esc(h.phone.split(/[;,]/)[0].trim())}</a>`],h.hours&&['clock',`${esc(h.hours)} <span class="mut">(laut OpenStreetMap)</span>`]].filter(Boolean).map(([i,x])=>`<div class="psi">${ic(i,18)}<span>${x}</span></div>`).join('');
 const wikiH=w=>(w.img?`<img class="ph" src="${esc(w.img)}" alt="">`:'')+(w.text?`<p>${esc(w.text)}</p>`:'')+`<div class="mut">Quelle: ${w.page?`<a href="${esc(w.page)}" target="_blank" rel="noopener">Wikipedia</a>`:'Wikipedia'} (CC BY-SA)</div>`;
 const show=async i=>{sel=i;let h=rs[i];const v=$('#s2'),ok=h.lat!=null&&Lf&&(src!=='google'||S.googleMap);
  v.innerHTML=`<div style="display:flex;gap:8px;align-items:center"><button class="ib" id="pb" aria-label="Zurück zur Liste">${ic('left')}</button><div style="min-width:0"><h2 style="margin:0">${esc(h.name)}</h2><div class="mut">${esc(h.why||'')}</div></div></div>
   <button class="pri" id="pt" style="width:100%;margin:10px 0">Diesen Ort übernehmen</button>${ok?'<div id="pmv" class="psm"></div>':''}<div id="pw">${src==='google'&&h.photo&&photoUrl({photoRef:h.photo})?`<img class="ph" src="${esc(photoUrl({photoRef:h.photo}))}" alt="">`:''}</div><div id="pd">${info(h)}</div>`;
  $('#s1').hidden=true;v.hidden=false;d.scrollTop=0;
  if(ok){pm=Lf.map($('#pmv'),{zoomControl:false,tap:false}).setView([h.lat,h.lon],16);tiles(Lf,pm);Lf.marker([h.lat,h.lon],{icon:Lf.divIcon({className:'pinw',html:'<div class="pin"></div>',iconSize:[22,22],iconAnchor:[11,22]})}).addTo(pm);setTimeout(()=>pm&&pm.invalidateSize(),0)}
  if(src==='google')return;
  try{h=rs[i]=await placeDetails(h);if(sel!==i)return;$('#pd').innerHTML=info(h);const hn=v.querySelector('h2');if(hn)hn.textContent=h.name;
   const w=await wikiInfo(h);if(sel!==i||!w)return;h.wiki=w;$('#pw').innerHTML=wikiH(w)}catch{}};
 const back=()=>{sel=-1;pm?.remove();pm=null;$('#s2').hidden=true;$('#s1').hidden=false;setTimeout(()=>map&&map.invalidateSize(),0)};
 d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='sg')go();else if(b.id==='sx')d.close();else if(b.id==='sm'){out='manual';d.close()}
  else if(b.id==='sw'){$('#sar').value='all';go()}else if(b.id==='pb')back();
  else if(b.id==='pt'){b.disabled=true;try{out=await savePlace(t.id,rs[sel])}finally{d.close()}}
  else if(b.dataset.i!=null)show(+b.dataset.i)};
 d.onclose=()=>{kill();d.onclose=null;d.onclick=null;res(out)};d.showModal();
 $('#sar').onchange=()=>{if($('#sq').value.trim())go()};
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
