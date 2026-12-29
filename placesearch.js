// Ortssuche, reine Logik (kein DOM, kein Netz): Suchbegriff zerlegen, Kategorien, unscharfer Namensvergleich,
// Overpass-Abfragen bauen, Photon-/Overpass-Treffer vereinheitlichen, zusammenführen, bewerten und gruppieren.
import{guessKind}from './lib.js';

// ---------- Text vergleichbar machen ----------
/** Klein, ohne Akzente und Umlaute (ä→a, ß→ss). Schriften ohne Akzente (z. B. Thai) bleiben unverändert. */
export const fold=s=>String(s??'').toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1').normalize('NFC');
export const toks=s=>fold(s).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
export const squash=s=>toks(s).join('');
const lev=(a,b,mx)=>{if(Math.abs(a.length-b.length)>mx)return mx+1;let p=[...Array(b.length+1).keys()];
 for(let i=1;i<=a.length;i++){const c=[i];let m=i;for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));m=Math.min(m,c[j])}if(m>mx)return mx+1;p=c}return p[b.length]};
const tri=s=>{const t=`  ${s} `,m=new Map();for(let i=0;i<t.length-2;i++){const g=t.slice(i,i+3);m.set(g,(m.get(g)||0)+1)}return m};
const dice=(a,b)=>{const x=tri(a),y=tri(b);let n=0,sa=0,sb=0;for(const v of x.values())sa+=v;for(const v of y.values())sb+=v;for(const[g,v]of x)n+=Math.min(v,y.get(g)||0);return sa+sb?2*n/(sa+sb):0};
// Wie gut passt ein Suchwort zu einem Wort des Namens (1 gleich, 0 gar nicht; kleine Tippfehler und Wortanfänge zählen)?
const tw=(t,u)=>{if(t===u)return 1;const m=Math.max(t.length,u.length),k=m>=9?2:m>=5?1:0;
 if(t.length>=4&&u.startsWith(t))return .85;const d=lev(t,u,k);return d>k?0:1-d/m};
/** Ähnlichkeit 0..1 zweier Texte: „Aquafun“ = „aqua fun“ = „Aqua-Fun“, Teilstücke zählen, kleine Tippfehler werden verziehen. */
export function sim(a,b){
 const qa=squash(a),qb=squash(b);if(!qa||!qb)return 0;if(qa===qb)return 1;
 let s=dice(qa,qb);
 if(qb.includes(qa))s=Math.max(s,.75+.25*qa.length/qb.length);else if(qa.includes(qb))s=Math.max(s,.7+.25*qb.length/qa.length);
 const A=toks(a),B=toks(b);
 if(A.length&&B.length){const w=A.reduce((n,t)=>n+t.length,0);s=Math.max(s,.95*A.reduce((n,t)=>n+t.length*Math.max(...B.map(u=>tw(t,u))),0)/w)}
 return Math.min(1,s)}

// ---------- Entfernung ----------
export const km=(a,b)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(b.lat-a.lat)/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(r(b.lon-a.lon)/2)**2;return 12742*Math.asin(Math.sqrt(h))};
export const dist=(a,b)=>a&&b&&a.lat!=null&&a.lon!=null&&b.lat!=null&&b.lon!=null?km(a,b):null;
/** „850 m“, „1,2 km“, „12 km“. */
export const fmtDist=d=>d==null?'':d<1?`${Math.max(50,Math.round(d*20)*50)} m`:d<10?`${d.toFixed(1).replace('.',',')} km`:`${Math.round(d)} km`;

// ---------- Kategorien ----------
// w Suchwörter (gefaltet), t OSM-Tags [Schlüssel, Werte mit | getrennt], x zusätzlicher Overpass-Filter, l Anzeige, k Art des Ortes (lib.KINDS)
export const CATS=[
 {id:'bad',l:'Bad',k:'Aktivität',w:['freibad','schwimmbad','hallenbad','badeanstalt','strandbad','erlebnisbad','schwimmhalle','therme','thermalbad','wasserpark','badesee','badestelle','schwimmen','swimming pool','swimming','waterpark','lido','spa','wellness'],
  t:[['leisure','swimming_pool|water_park|swimming_area|bathing_place'],['amenity','public_bath'],['natural','beach'],['leisure','sports_centre']],x:'["access"!~"^(private|no|customers)$"]'},
 {id:'restaurant',l:'Restaurant',k:'Restaurant',w:['restaurant','restaurants','gasthaus','gasthof','wirtshaus','imbiss','bistro','streetfood','street food','food','dining'],t:[['amenity','restaurant|fast_food|food_court']]},
 {id:'cafe',l:'Café',k:'Café',w:['cafe','cafes','kaffee','konditorei','coffee','coffeeshop','eisdiele','eiscafe','eis','gelato','ice cream','baeckerei','backerei','bakery','kuchen'],t:[['amenity','cafe|ice_cream'],['shop','bakery|pastry']]},
 {id:'bar',l:'Bar',k:'Café',w:['bar','bars','kneipe','pub','biergarten','cocktail','brauerei','brewery'],t:[['amenity','bar|pub|biergarten']]},
 {id:'hotel',l:'Unterkunft',k:'Unterkunft',w:['hotel','hotels','pension','hostel','unterkunft','ferienwohnung','herberge','gasthof','apartment','motel','resort','guesthouse','guest house'],t:[['tourism','hotel|hostel|guest_house|apartment|motel|chalet|resort']]},
 {id:'camping',l:'Camping',k:'Unterkunft',w:['camping','campingplatz','zeltplatz','wohnmobilstellplatz','campsite'],t:[['tourism','camp_site|caravan_site']]},
 {id:'museum',l:'Museum',k:'Sehenswürdigkeit',w:['museum','museen','galerie','gallery'],t:[['tourism','museum|gallery']]},
 {id:'sight',l:'Sehenswürdigkeit',k:'Sehenswürdigkeit',w:['sehenswurdigkeit','sehenswurdigkeiten','attraktion','attraktionen','highlight','sight','sights','attraction','attractions'],t:[['tourism','attraction'],['historic','castle|monument|memorial|ruins|archaeological_site|fort']]},
 {id:'burg',l:'Burg / Schloss',k:'Sehenswürdigkeit',w:['burg','schloss','festung','castle','palace','fort'],t:[['historic','castle|fort|manor'],['building','castle|palace']]},
 {id:'kirche',l:'Gotteshaus',k:'Sehenswürdigkeit',w:['kirche','kapelle','dom','kloster','tempel','moschee','church','temple','mosque','cathedral'],t:[['amenity','place_of_worship']]},
 {id:'aussicht',l:'Aussichtspunkt',k:'Sehenswürdigkeit',w:['aussichtspunkt','aussicht','aussichtsturm','viewpoint','lookout'],t:[['tourism','viewpoint'],['man_made','tower']]},
 {id:'park',l:'Park',k:'Sehenswürdigkeit',w:['park','parks','garten','tierpark','zoo','botanischer garten','garden'],t:[['leisure','park|garden|nature_reserve'],['tourism','zoo']]},
 {id:'strand',l:'Strand',k:'Sehenswürdigkeit',w:['strand','straende','beach','beaches'],t:[['natural','beach']]},
 {id:'spiel',l:'Spielplatz',k:'Aktivität',w:['spielplatz','playground','minigolf','freizeitpark','erlebnispark'],t:[['leisure','playground|miniature_golf'],['tourism','theme_park']]},
 {id:'kino',l:'Kino / Theater',k:'Aktivität',w:['kino','theater','cinema','theatre','oper'],t:[['amenity','cinema|theatre']]},
 {id:'sport',l:'Sport',k:'Aktivität',w:['skigebiet','seilbahn','skilift','klettern','kletterhalle','reiten','golf','tennis'],t:[['aerialway','cable_car|gondola|chair_lift'],['leisure','golf_course|sports_centre|pitch'],['sport','climbing']]},
 {id:'markt',l:'Markt',k:'Einkaufen',w:['markt','flohmarkt','wochenmarkt','market','marketplace','nachtmarkt'],t:[['amenity','marketplace']]},
 {id:'super',l:'Supermarkt',k:'Einkaufen',w:['supermarkt','lebensmittel','einkaufen','laden','minimarkt','supermarket','groceries','mall','einkaufszentrum'],t:[['shop','supermarket|convenience|mall|department_store']]},
 {id:'apotheke',l:'Apotheke',k:'Hinweis',w:['apotheke','pharmacy'],t:[['amenity','pharmacy']]},
 {id:'arzt',l:'Arzt / Klinik',k:'Hinweis',w:['arzt','aerztin','krankenhaus','klinik','hospital','doctor','notaufnahme'],t:[['amenity','hospital|clinic|doctors']]},
 {id:'geld',l:'Geld',k:'Hinweis',w:['geldautomat','atm','bank','sparkasse'],t:[['amenity','atm|bank']]},
 {id:'tank',l:'Tankstelle',k:'Hinweis',w:['tankstelle','tanken','fuel','petrol'],t:[['amenity','fuel']]},
 {id:'bahnhof',l:'Bahnhof',k:'Hinweis',w:['bahnhof','station','busbahnhof','haltestelle'],t:[['railway','station|halt'],['amenity','bus_station']]},
 {id:'flug',l:'Flughafen',k:'Hinweis',w:['flughafen','airport'],t:[['aeroway','aerodrome']]},
 {id:'parken',l:'Parkplatz',k:'Hinweis',w:['parkplatz','parkhaus','parken','parking'],t:[['amenity','parking']]},
 {id:'massage',l:'Massage / Spa',k:'Aktivität',w:['massage','day spa'],t:[['shop','massage'],['leisure','spa'],['amenity','spa']]}];
const norm=w=>fold(w);
const STOP=new Set(['in','bei','am','im','an','near','at','nahe','um','von','vom','zum','zur','rund','around','the','der','die','das','den','dem']);
/** Zerlegt einen Suchbegriff: Kategorie („Freibad“) und – falls dabei – ein Ort („Schluchsee“).
 *  Liefert {q, cat, catWord, where, what}; what = Suchbegriff ohne Ort und Füllwörter. */
export function parseQuery(q,cats=CATS){
 const words=String(q||'').trim().split(/\s+/).filter(Boolean),t=words.map(norm);let cat=null,at=-1,len=1;
 for(let i=0;i<words.length&&!cat;i++)for(const c of cats){
  const two=i+1<words.length?t[i]+' '+t[i+1]:null;
  if(two&&c.w.some(w=>w===two)){cat=c;at=i;len=2;break}
  if(c.w.some(w=>t[i]===w||(w.length>=5&&!w.includes(' ')&&t[i].startsWith(w))||(w.length>=7&&!w.includes(' ')&&t[i].length>=w.length-1&&lev(t[i],w,1)<=1))){cat=c;at=i;break}}
 if(!cat)return{q:String(q||'').trim(),cat:null,catWord:'',where:null,what:String(q||'').trim()};
 const catWord=words.slice(at,at+len).join(' '),rest=words.filter((w,i)=>(i<at||i>=at+len)&&!STOP.has(t[i])).join(' ');
 return{q:String(q||'').trim(),cat,catWord,where:rest||null,what:catWord}}
/** Mögliche Zerlegungen „Name + Ort“ für Suchbegriffe ohne Kategorie („Aquafun Schluchsee“): erst letztes Wort, dann letzte zwei Wörter als Ort. */
export function splitCandidates(q){
 const w=String(q||'').trim().split(/\s+/).filter(Boolean),out=[];
 for(const n of[1,2])if(w.length>n){const wh=w.slice(-n).join(' '),nm=w.slice(0,-n).join(' ');if(!STOP.has(norm(wh))&&!STOP.has(norm(w[w.length-n])))out.push({name:nm,where:wh})}
 return out}
/** Abwandlungen für den Fall ohne Treffer: zusammengeschrieben, ohne letztes Wort. */
export function variants(q){
 const t=toks(q),out=[];if(t.length>1&&t.length<=3&&squash(q).length>=5)out.push(t.join(''));if(t.length>1)out.push(t.slice(0,-1).join(' '));return out.filter((x,i,a)=>x&&x!==fold(q)&&a.indexOf(x)===i)}

// ---------- Bezeichnungen der OSM-Werte ----------
// Wert → [Anzeige, Art]
const LBL={swimming_pool:['Schwimmbad','Aktivität'],water_park:['Wasserpark','Aktivität'],swimming_area:['Badestelle','Aktivität'],bathing_place:['Badestelle','Aktivität'],public_bath:['Bad','Aktivität'],sports_centre:['Sportzentrum','Aktivität'],beach:['Strand','Sehenswürdigkeit'],
 restaurant:['Restaurant','Restaurant'],fast_food:['Imbiss','Restaurant'],food_court:['Imbiss','Restaurant'],cafe:['Café','Café'],ice_cream:['Eisdiele','Café'],bakery:['Bäckerei','Café'],bar:['Bar','Café'],pub:['Kneipe','Café'],biergarten:['Biergarten','Café'],
 hotel:['Hotel','Unterkunft'],hostel:['Hostel','Unterkunft'],guest_house:['Pension','Unterkunft'],apartment:['Ferienwohnung','Unterkunft'],motel:['Motel','Unterkunft'],chalet:['Ferienhaus','Unterkunft'],camp_site:['Campingplatz','Unterkunft'],caravan_site:['Stellplatz','Unterkunft'],
 museum:['Museum','Sehenswürdigkeit'],gallery:['Galerie','Sehenswürdigkeit'],attraction:['Sehenswürdigkeit','Sehenswürdigkeit'],viewpoint:['Aussichtspunkt','Sehenswürdigkeit'],castle:['Burg / Schloss','Sehenswürdigkeit'],monument:['Denkmal','Sehenswürdigkeit'],ruins:['Ruine','Sehenswürdigkeit'],place_of_worship:['Gotteshaus','Sehenswürdigkeit'],
 park:['Park','Sehenswürdigkeit'],garden:['Garten','Sehenswürdigkeit'],nature_reserve:['Naturschutzgebiet','Sehenswürdigkeit'],zoo:['Zoo','Aktivität'],theme_park:['Freizeitpark','Aktivität'],playground:['Spielplatz','Aktivität'],miniature_golf:['Minigolf','Aktivität'],cinema:['Kino','Aktivität'],theatre:['Theater','Aktivität'],
 marketplace:['Markt','Einkaufen'],supermarket:['Supermarkt','Einkaufen'],convenience:['Kiosk / Laden','Einkaufen'],mall:['Einkaufszentrum','Einkaufen'],department_store:['Kaufhaus','Einkaufen'],massage:['Massage','Aktivität'],spa:['Spa','Aktivität'],
 pharmacy:['Apotheke','Hinweis'],hospital:['Krankenhaus','Hinweis'],clinic:['Klinik','Hinweis'],doctors:['Arzt','Hinweis'],atm:['Geldautomat','Hinweis'],bank:['Bank','Hinweis'],fuel:['Tankstelle','Hinweis'],station:['Bahnhof','Hinweis'],halt:['Haltepunkt','Hinweis'],bus_station:['Busbahnhof','Hinweis'],aerodrome:['Flughafen','Hinweis'],parking:['Parkplatz','Hinweis'],
 cable_car:['Seilbahn','Aktivität'],gondola:['Gondel','Aktivität'],chair_lift:['Sessellift','Aktivität'],golf_course:['Golfplatz','Aktivität'],
 city:['Stadt',''],town:['Stadt',''],village:['Dorf',''],hamlet:['Weiler',''],suburb:['Stadtteil',''],neighbourhood:['Viertel',''],water:['Gewässer',''],lake:['See',''],island:['Insel',''],peak:['Berg','Sehenswürdigkeit'],locality:['Ort',''],administrative:['Gebiet','']};
/** Anzeigename und Art eines OSM-Werts; Unbekanntes bleibt lesbar („wine_bar“ → „Wine bar“). */
export const label=(val)=>LBL[val]?.[0]||(val?String(val).replace(/_/g,' ').replace(/^./,c=>c.toUpperCase()):'');
export const kindOf=(val,fallback='')=>LBL[val]?.[1]||guessKind(String(val||'')+' '+fallback);
/** Passt der Treffer (osmKey/osmVal) zu den Tags der Kategorie? */
export const inCat=(h,c)=>!!c&&c.t.some(([k,v])=>h.osmKey===k&&new RegExp(`^(${v})$`).test(h.osmVal||''));

// ---------- Overpass-Abfragen (nur Kategorie-Tags und Koordinaten bzw. Namensmuster) ----------
const tagQ=([k,v])=>v.includes('|')?`["${k}"~"^(${v})$"]`:`["${k}"="${v}"]`;
const areaQ=(ref,r)=>ref.bbox?`(${[ref.bbox.s,ref.bbox.w,ref.bbox.n,ref.bbox.e].map(x=>+x.toFixed(5)).join(',')})`:`(around:${r},${+ref.lat.toFixed(5)},${+ref.lon.toFixed(5)})`;
/** Alle benannten Orte einer Kategorie im Umkreis (oder im Rahmen) von ref. */
export const qCat=(cat,ref,r=6000,n=60)=>`[out:json][timeout:20];(${cat.t.map(t=>`nwr${tagQ(t)}["name"]${cat.x||''}${areaQ(ref,r)};`).join('')});out center ${n};`;
const CLS={a:'[aä]',o:'[oö]',u:'[uü]',e:'[eé]',s:'(s|ß)'};
/** Muster für „Aquafun“ → a.?q.?u.?a.?f.?u.?n: findet auch „Aqua Fun“, „Aqua-Fun“, mit Umlauten. */
export const namePattern=s=>[...squash(s)].slice(0,40).map(c=>CLS[c]||c).join('.?');
/** Namenssuche: im Namen vor Ort und in den deutschen, englischen und internationalen Namen (so findet „Wat Arun“ auch den Ort, dessen Name vor Ort Thai ist). */
export const qName=(s,ref,r=15000,n=40)=>{const p=namePattern(s);if(!p)return null;const a=areaQ(ref,r);return`[out:json][timeout:20];(${['name','name:de','name:en','int_name'].map(k=>`nwr["${k}"~"${p}",i]${a};`).join('')});out center ${n};`};
/** Einzelnen Ort nachladen (Webseite, Telefon, Zeiten): aus „osm:W123“. */
export const qId=id=>{const m=/^osm:([NWR])(\d+)$/.exec(id||'');return m?`[out:json][timeout:15];${{N:'node',W:'way',R:'rel'}[m[1]]}(${m[2]});out tags center;`:null};
/** Mehrere Orte auf einmal nachladen (nur die Kennungen), z. B. für deutsche oder englische Namen: aus „osm:W123“ usw. */
export const qIds=ids=>{const g={N:[],W:[],R:[]};for(const id of ids||[]){const m=/^osm:([NWR])(\d+)$/.exec(id||'');if(m)g[m[1]].push(m[2])}
 const p=[['node',g.N],['way',g.W],['rel',g.R]].filter(([,a])=>a.length).map(([k,a])=>`${k}(id:${a.join(',')});`).join('');return p?`[out:json][timeout:15];(${p});out tags center;`:null};

// ---------- Treffer vereinheitlichen ----------
const OK=['tourism','amenity','leisure','shop','natural','historic','railway','aeroway','aerialway'];
const addr=(street,no,pc,city)=>[street&&(street+(no?' '+no:'')),[pc,city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
// ---------- Namen in lateinischer Schrift: Deutsch vor Englisch vor der Landesschrift ----------
/** Enthält der Text Buchstaben außerhalb der lateinischen Schrift (Thai, Kyrillisch, Arabisch, Chinesisch …)? */
export const nonLatin=s=>/(?![\p{Script=Latin}])\p{L}/u.test(String(s??''));
/** Anzeigename aus OSM-Tags. Nichtlateinischer Name vor Ort: name:de, name:en, int_name oder eine Umschrift (name:xx-Latn), sonst der Name vor Ort.
 *  Lateinischer Name vor Ort bleibt, nur name:de geht vor (wie bei Photon mit lang=de). local = Name vor Ort (nur wenn abweichend), alt = alle weiteren Namen zum Vergleichen. */
export function pickName(t={}){
 const loc=t.name||'',ok=x=>x&&!nonLatin(x),lk=Object.keys(t).find(k=>/^name:[a-z]{2,3}-Latn$/i.test(k)),alts=[t['name:de'],t['name:en'],t.int_name,lk&&t[lk]],all=[...alts,loc].filter(Boolean);
 const name=(nonLatin(loc)?alts.find(ok):ok(t['name:de'])?t['name:de']:null)||loc||all.find(ok)||'';
 return{name,local:loc&&loc!==name?loc:'',alt:[...new Set(all.filter(x=>x!==name))]}}
/** Adressteil (Straße, Ort) in lateinischer Schrift, wenn der Wert vor Ort es nicht ist und eine deutsche oder englische Fassung getaggt ist. */
const latTag=(t,k)=>{const v=t[k];return nonLatin(v)?[t[k+':de'],t[k+':en']].find(x=>x&&!nonLatin(x))||v:v};
/** Ersetzt nichtlateinische Namen von Treffern durch die Namen der Overpass-Elemente mit gleicher Kennung; der alte Name wird zum Namen vor Ort. */
export function applyNames(hits,els){
 const by=new Map();for(const e of els||[]){const n=pickName(e?.tags||{});if(n.name&&!nonLatin(n.name))by.set(`osm:${(e.type||'n')[0].toUpperCase()}${e.id}`,n)}
 return(hits||[]).map(h=>{const n=h&&nonLatin(h.name)?by.get(h.placeId):null;return n?{...h,name:n.name,local:h.local||h.name,alt:[...new Set([...(h.alt||[]),...n.alt,h.name])].filter(x=>x!==n.name)}:h})}
/** Photon-Treffer (GeoJSON-Feature). i = Rang in der Antwort, n = Anzahl. */
export function fromPhoton(f,i=0,n=1,q=''){
 const p=f?.properties||{},c=f?.geometry?.coordinates;if(!c||c.length<2)return null;
 const place=p.city||p.locality||p.district||p.county||'';
 return{placeId:p.osm_id!=null?`osm:${p.osm_type||'N'}${p.osm_id}`:'',name:p.name||[p.street,p.housenumber].filter(Boolean).join(' ')||q,place,region:[p.state,p.country].filter(Boolean).join(', '),
  address:addr(p.street,p.housenumber,p.postcode,p.city||p.locality||p.district),lat:c[1],lon:c[0],osmKey:p.osm_key||'',osmVal:p.osm_value||'',category:label(p.osm_value),kind:kindOf(p.osm_value),
  pr:n>1?1-i/n:1,src:'photon',local:'',alt:[]}}
/** Overpass-Element (mit Tags und center). Der Name ist deutsch, englisch oder lateinisch umschrieben, wenn der Name vor Ort es nicht ist (siehe pickName); der Name vor Ort steht in local. */
export function fromOverpass(e,near=''){
 const t=e?.tags||{},lat=e?.lat??e?.center?.lat,lon=e?.lon??e?.center?.lon,nm=pickName(t);if(!nm.name||lat==null||lon==null)return null;
 const k=OK.find(k=>t[k]),v=k?t[k]:'';
 return{placeId:`osm:${(e.type||'n')[0].toUpperCase()}${e.id}`,name:nm.name,local:nm.local,alt:nm.alt,place:latTag(t,'addr:city')||latTag(t,'addr:suburb')||'',near,region:'',address:addr(latTag(t,'addr:street'),t['addr:housenumber'],t['addr:postcode'],latTag(t,'addr:city')),lat,lon,
  website:t.website||t['contact:website']||'',phone:t.phone||t['contact:phone']||'',hours:t.opening_hours||'',osmKey:k||'',osmVal:v,category:label(v),kind:kindOf(v),wikipedia:t.wikipedia||'',desc:t.description||'',src:'overpass'}}
/** Bezugsort aus Photon-Treffern: bevorzugt Orte/Gebiete (osm_key place/boundary), sonst – wenn nicht strict – der erste Treffer, der kein einzelnes Haus und keine Straße ist.
 *  Ergebnis {name,lat,lon,bbox,big,type}: bbox nur bei kleinen Gebieten, big = zu groß für eine Kategoriesuche (Land, Bundesland, Landkreis, riesige Fläche). */
export function refFromPhoton(features,strict=false){
 const fs=features||[],ok=f=>f?.geometry?.coordinates&&!['house','street'].includes(f.properties?.type),pl=f=>['place','boundary'].includes(f.properties?.osm_key);
 const f=fs.find(f=>ok(f)&&pl(f))||(strict?null:fs.find(ok));if(!f)return null;
 const p=f.properties,c=f.geometry.coordinates,ex=p.extent;let bbox=null,big=['state','country','county'].includes(p.type);
 if(Array.isArray(ex)&&ex.length===4){const[w,n,e,s]=ex,pad=.02;bbox={w:w-pad,n:n+pad,e:e+pad,s:s-pad};const sp=Math.max(n-s,(e-w)*Math.cos(n*Math.PI/180));if(sp>.5)big=true;if(sp>.12)bbox=null}
 return{name:p.name||'',lat:c[1],lon:c[0],bbox,big,type:p.type||''}}

// ---------- Zusammenführen, bewerten, gruppieren ----------
const FILL=['website','phone','hours','address','place','near','region','osmKey','osmVal','category','wikipedia','desc','local'];
/** Doppelte (gleiche Kennung oder gleicher Name nahe beieinander) zusammenlegen; fehlende Angaben werden ergänzt. */
export function merge(list){
 const out=[];for(const h of list.filter(Boolean)){
  const d=out.find(o=>(o.placeId&&o.placeId===h.placeId)||(squash(o.name)===squash(h.name)&&(dist(o,h)??99)<.25));
  if(d){for(const k of FILL)if(!d[k]&&h[k])d[k]=h[k];if(h.pr!=null)d.pr=Math.max(d.pr??0,h.pr);if(h.src&&!d.src.includes(h.src))d.src+='+'+h.src;
   if(nonLatin(d.name)&&h.name&&!nonLatin(h.name)){d.local||=d.name;d.name=h.name} // Photon kennt nur den Namen vor Ort, Overpass hat ihn auch deutsch oder englisch
   d.alt=[...new Set([...(d.alt||[]),...(h.alt||[]),h.name,h.local].filter(x=>x&&x!==d.name))]}
  else out.push({...h})}
 return out}
/** Bewertet Treffer (score 0..1), ordnet sie in Gruppen (g:'A' passt zur Suche, 'B' ähnlich / in der Nähe), begründet sie (why) und sortiert.
 *  ctx: q Suchbegriff, P Ergebnis von parseQuery, center Mitte {lat,lon,name} (Bezugsort oder weicher Bezug), explicit = Mitte ist ausdrücklich gemeint (Ort im Suchbegriff oder Kategorie). */
export function rank(hits,{q,P,center=null,explicit=false}={}){
 const sc=explicit||P?.cat?6:150,cn=center?.name||'';
 const out=[];for(const h of hits){
  const d=dist(center,h),ps=d==null?.5:Math.exp(-d/sc),nms=[h.name,h.local,...(h.alt||[])].filter(Boolean); // auch die Namen vor Ort und in anderen Sprachen vergleichen
  const ns=Math.max(...nms.map(n=>P?.cat?sim(P.what,n):sim(q,`${n} ${h.place||h.near||''}`)));
  const cs=inCat(h,P?.cat)?1:P?.cat&&P.cat.w.some(w=>squash(h.name).includes(squash(w)))?.6:0;
  if(P?.cat&&d!=null&&d>15)continue;
  let s,g;
  if(P?.cat){if(cs===0&&ns<.6)continue;s=.45*cs+.25*ns+.30*ps;g=cs>=1&&(d==null||d<=3)&&s>=.5?'A':ns>=.8&&s>=.5?'A':s>=.25?'B':null}
  else{if(ns<.25&&(h.pr??0)<1)continue;s=.5*ns+.25*(h.pr??.4)+.25*ps;g=ns>=.6&&s>=.5?'A':s>=.22?'B':null}
  if(!g)continue;
  const dd=d!=null?fmtDist(d)+(cn?' von '+cn:''):'';
  const why=cs>=1?[h.category,dd].filter(Boolean).join(' · '):ns>=.8?'Name passt':ns>=.5?'Name ähnlich'+(dd?' · '+dd:''):dd||'in der Nähe';
  out.push({...h,d,score:s,g,why,kind:cs>=1&&P.cat.k?P.cat.k:h.kind})}
 const A=out.filter(h=>h.g==='A').sort((a,b)=>b.score-a.score).slice(0,12),B=out.filter(h=>h.g==='B').sort((a,b)=>b.score-a.score).slice(0,8);
 return[...A,...B]}
