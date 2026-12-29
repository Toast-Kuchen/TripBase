import{describe,it}from 'node:test';
import assert from 'node:assert/strict';
import*as P from '../../placesearch.js';

// Alle Namen und Koordinaten sind erfunden (Teststadt „Beispielsee“ bei 47.800/8.100).
const C={lat:47.8,lon:8.1,name:'Beispielsee'};
const hit=(name,lat,lon,x={})=>({placeId:'osm:N'+(name.length*31+lat*100|0),name,lat,lon,place:'',address:'',src:'overpass',osmKey:'',osmVal:'',category:'',kind:'Sonstiges',...x});

describe('Text vergleichen',()=>{
 it('fold: Akzente, Umlaute, ß',()=>{assert.equal(P.fold('Café MÜLLER Straße'),'cafe muller strasse');assert.equal(P.fold('กรุงเทพ'),'กรุงเทพ')});
 it('sim: zusammen- und getrennt geschrieben ist gleich',()=>{
  assert.equal(P.sim('Aquafun','aqua fun'),1);assert.equal(P.sim('AquaFun','Aqua-Fun'),1);
  assert.ok(P.sim('Aquafun','Aqua Fun Beispielsee')>=.8)});
 it('sim: Tippfehler und Umschreibungen',()=>{
  assert.ok(P.sim('Cafe Mueller','Café Müller')>=.8);assert.ok(P.sim('Seeblik','Seeblick')>=.8);assert.ok(P.sim('Strandbad','Strandbad Seeblick')>=.8)});
 it('sim: Unähnliches bleibt klein',()=>{assert.ok(P.sim('Wat Pho','Wat Arun')<.6);assert.ok(P.sim('Freibad','Seeblick')<.3);assert.equal(P.sim('','x'),0)});
});

describe('Entfernung',()=>{
 it('km und Anzeige',()=>{assert.ok(Math.abs(P.km({lat:0,lon:0},{lat:0,lon:1})-111.2)<.5);assert.equal(P.dist(null,C),null);
  assert.equal(P.fmtDist(.85),'850 m');assert.equal(P.fmtDist(.02),'50 m');assert.equal(P.fmtDist(1.234),'1,2 km');assert.equal(P.fmtDist(14.6),'15 km');assert.equal(P.fmtDist(null),'')})});

describe('Suchbegriff zerlegen',()=>{
 it('Kategorie und Ort',()=>{const p=P.parseQuery('Freibad Beispielsee');assert.equal(p.cat.id,'bad');assert.equal(p.where,'Beispielsee');assert.equal(p.what,'Freibad')});
 it('„in/bei“ und Füllwörter fallen weg',()=>{assert.equal(P.parseQuery('Restaurant in Bangkok').where,'Bangkok');assert.equal(P.parseQuery('Café am Beispielsee').where,'Beispielsee');assert.equal(P.parseQuery('Beispielsee Freibad').where,'Beispielsee')});
 it('Kategorie allein: kein Ort',()=>{const p=P.parseQuery('Schwimmbad');assert.equal(p.cat.id,'bad');assert.equal(p.where,null)});
 it('Zweiwort-Kategorie und Tippfehler',()=>{assert.equal(P.parseQuery('street food Bangkok').cat.id,'restaurant');assert.equal(P.parseQuery('Schwimbad Beispielsee').cat?.id,'bad')});
 it('Namen sind keine Kategorie',()=>{for(const q of['Wat Pho','Essen','Aquafun Beispielsee','Barcelona','Parkhotel Bern'])assert.equal(P.parseQuery(q).cat,null,q)});
 it('Wortanfang: Hotelbar → Hotel',()=>assert.equal(P.parseQuery('Hotelbar').cat.id,'hotel'));
 it('Zerlegung Name + Ort und Abwandlungen',()=>{
  assert.deepEqual(P.splitCandidates('Aquafun Beispielsee'),[{name:'Aquafun',where:'Beispielsee'}]);
  assert.deepEqual(P.splitCandidates('Aqua Fun Bad Beispielsee').map(x=>x.where),['Beispielsee','Bad Beispielsee']);assert.deepEqual(P.splitCandidates('Aquafun'),[]);
  assert.deepEqual(P.variants('Aqua Fun'),['aquafun','aqua']);assert.deepEqual(P.variants('Aquafun'),[])});
});

describe('Overpass-Abfragen',()=>{
 const bad=P.CATS.find(c=>c.id==='bad');
 it('Kategorie im Umkreis',()=>{const q=P.qCat(bad,C,5000);assert.match(q,/^\[out:json\]/);assert.match(q,/\["leisure"~"\^\(swimming_pool\|water_park\|swimming_area\|bathing_place\)\$"\]/);assert.match(q,/\(around:5000,47\.8,8\.1\)/);assert.match(q,/out center 60;$/);assert.ok(!q.includes('undefined'))});
 it('Kategorie im Rahmen',()=>{const q=P.qCat(bad,{...C,bbox:{s:47.7,w:8,n:47.9,e:8.2}});assert.match(q,/\(47\.7,8,47\.9,8\.2\)/);assert.ok(!q.includes('around'))});
 it('Namensmuster findet getrennte Schreibweise und Umlaute',()=>{const re=new RegExp(P.namePattern('Aquafun'),'i');assert.ok(re.test('Aqua Fun'));assert.ok(re.test('aqua-fun'));assert.ok(re.test('AquaFun'));assert.ok(!re.test('Seeblick'));
  assert.ok(new RegExp(P.namePattern('Muller'),'i').test('Müller'))});
 it('Namensabfrage und Kennung',()=>{assert.match(P.qName("Aquafun",C),/nwr\["name"~"\[aä\]\.\?q/);assert.equal(P.qName('--',C),null);assert.match(P.qId('osm:W123'),/way\(123\);out tags center/);assert.equal(P.qId('google:xyz'),null);assert.equal(P.qId('osm:X1'),null)});
 it('keine Sonderzeichen aus Suchbegriffen im Muster',()=>{assert.ok(!/["\\]/.test(P.namePattern('a"b\\c(d)')))});
});

describe('Treffer vereinheitlichen',()=>{
 const f=(p,c=[8.1,47.8])=>({type:'Feature',geometry:{type:'Point',coordinates:c},properties:p});
 it('Photon',()=>{const h=P.fromPhoton(f({name:'Aqua Fun',osm_type:'W',osm_id:42,osm_key:'leisure',osm_value:'water_park',street:'Seestr.',housenumber:'3',postcode:'12345',city:'Beispielsee',state:'Land',country:'Deutschland'}),0,10);
  assert.equal(h.placeId,'osm:W42');assert.equal(h.category,'Wasserpark');assert.equal(h.kind,'Aktivität');assert.equal(h.address,'Seestr. 3, 12345 Beispielsee');assert.equal(h.lat,47.8);assert.equal(h.pr,1);assert.equal(P.fromPhoton(f({name:'x'},[1]),0,1),null);assert.equal(P.fromPhoton({},0,1),null)});
 it('Photon ohne Name: Straße als Name',()=>assert.equal(P.fromPhoton(f({street:'Seestr.',housenumber:'3'})).name,'Seestr. 3'));
 it('Overpass mit Mittelpunkt und Kontakt',()=>{const h=P.fromOverpass({type:'way',id:7,center:{lat:47.81,lon:8.11},tags:{name:'Aqua Fun',leisure:'swimming_pool',website:'https://example.org/',phone:'+49 1',opening_hours:'Mo-Su 10:00-18:00','addr:city':'Beispielsee'}},'Beispielsee');
  assert.equal(h.placeId,'osm:W7');assert.equal(h.website,'https://example.org/');assert.equal(h.hours,'Mo-Su 10:00-18:00');assert.equal(h.category,'Schwimmbad');assert.equal(h.near,'Beispielsee');
  assert.equal(P.fromOverpass({type:'node',id:1,lat:1,lon:1,tags:{}}),null);assert.equal(P.fromOverpass({type:'node',id:1,tags:{name:'x'}}),null)});
 it('Bezugsort aus Photon: Straße/Haus überspringen, Rahmen nur klein',()=>{
  const r=P.refFromPhoton([f({name:'Seestr.',type:'street'}),f({name:'Beispielsee',type:'city',extent:[8.05,47.85,8.15,47.75]},[8.1,47.8])]);
  assert.equal(r.name,'Beispielsee');assert.ok(r.bbox&&r.bbox.s<47.75&&!r.big);
  const g=P.refFromPhoton([f({name:'Großland',type:'state',extent:[5,55,15,47]})]);assert.ok(g.big&&g.bbox===null);
  assert.equal(P.refFromPhoton([f({name:'Wiese',osm_key:'natural'})],true),null);assert.equal(P.refFromPhoton([f({name:'See',osm_key:'natural'}),f({name:'Seedorf',osm_key:'place',osm_value:'village'})]).name,'Seedorf');assert.equal(P.refFromPhoton([]),null);assert.equal(P.refFromPhoton(null),null)});
 it('Bezeichnungen',()=>{assert.equal(P.label('swimming_pool'),'Schwimmbad');assert.equal(P.label('wine_bar'),'Wine bar');assert.equal(P.label(''),'');assert.equal(P.kindOf('cafe'),'Café');assert.equal(P.kindOf('unbekannt','Restaurant am See'),'Restaurant')});
 it('inCat',()=>{const bad=P.CATS.find(c=>c.id==='bad');assert.ok(P.inCat({osmKey:'leisure',osmVal:'water_park'},bad));assert.ok(!P.inCat({osmKey:'leisure',osmVal:'park'},bad));assert.ok(!P.inCat({osmKey:'',osmVal:''},bad))});
});

describe('Zusammenführen',()=>{
 it('gleiche Kennung oder gleicher Name nebeneinander wird eins, Angaben ergänzen sich',()=>{
  const m=P.merge([hit('Aqua Fun',47.8,8.1,{placeId:'osm:W1',src:'photon',pr:.9}),hit('Aquafun',47.8003,8.1002,{placeId:'',website:'https://example.org/',src:'overpass'}),hit('Aqua Fun',47.9,8.3,{placeId:'osm:N9'}),null]);
  assert.equal(m.length,2);assert.equal(m[0].website,'https://example.org/');assert.equal(m[0].src,'photon+overpass');assert.equal(m[0].pr,.9)});
 it('verändert die Eingabe nicht',()=>{const a=hit('A',1,1,{placeId:'osm:N1'}),b={...a,website:'w'};P.merge([a,b]);assert.equal(a.website,undefined)})});

describe('Bewerten und gruppieren',()=>{
 const at=(n,dlat,dlon,x={})=>hit(n,47.8+dlat,8.1+dlon,x);
 const bad=(n,dlat,x={})=>at(n,dlat,0,{osmKey:'leisure',osmVal:'swimming_pool',category:'Schwimmbad',kind:'Aktivität',...x});
 it('„Freibad Beispielsee“: Bad mit ganz anderem Namen ist ein Treffer, fernere stehen unter „ähnlich“',()=>{
  const P1=P.parseQuery('Freibad Beispielsee'),r=P.rank([bad('Aqua Fun',.005),bad('Seeblick Bad',.05),bad('Waldbad',.4),at('Pizzeria Roma',.001,0,{osmKey:'amenity',osmVal:'restaurant'})],{q:'Freibad Beispielsee',P:P1,center:C,explicit:true});
  assert.deepEqual(r.map(h=>h.name),['Aqua Fun','Seeblick Bad']);assert.deepEqual(r.map(h=>h.g),['A','B']);
  assert.match(r[0].why,/^Schwimmbad · \d+ m von Beispielsee$/);assert.equal(r[0].kind,'Aktivität')});
 it('Kategorie ohne passenden OSM-Wert: Wort im Namen zählt',()=>{
  const r=P.rank([at('Strandbad Nord',.004,0,{osmKey:'tourism',osmVal:'attraction'})],{q:'Freibad Beispielsee',P:P.parseQuery('Freibad Beispielsee'),center:C,explicit:true});assert.equal(r.length,1)});
 it('Name ohne Kategorie: „Aquafun Beispielsee“ findet „aqua fun“ zuerst',()=>{
  const r=P.rank([at('Seeblick',.01,0,{place:'Beispielsee'}),at('aqua fun',.006,0,{place:'Beispielsee',pr:.3}),at('Kiosk Anna',.002,0)],{q:'Aquafun Beispielsee',P:P.parseQuery('Aquafun Beispielsee'),center:C,explicit:true});
  assert.equal(r[0].name,'aqua fun');assert.equal(r[0].g,'A');assert.equal(r[0].why,'Name passt')});
 it('nur Photon-Rang: bekannter Treffer weit weg bleibt, aber ohne Nähe niedriger',()=>{
  const r=P.rank([at('Wat Pho',-.01,0,{pr:1,src:'photon'}),at('Wat Pho Kopie',.0,5,{pr:.2,src:'photon'})],{q:'Wat Pho',P:P.parseQuery('Wat Pho'),center:C});assert.equal(r[0].name,'Wat Pho');assert.ok(r.every(h=>h.g==='A'||h.g==='B'))});
 it('ohne Mitte (Überall) gibt es keine Entfernung und keine Abwertung',()=>{const r=P.rank([at('Wat Pho',1,1,{pr:1})],{q:'Wat Pho',P:P.parseQuery('Wat Pho'),center:null});assert.equal(r.length,1);assert.equal(r[0].d,null);assert.equal(r[0].g,'A')});
 it('Gruppe A vor B, höchstens 12 + 8',()=>{const many=[...Array(40)].map((_,i)=>bad('Bad '+i,.001*i));const r=P.rank(many,{q:'Schwimmbad',P:P.parseQuery('Schwimmbad'),center:C});assert.ok(r.length<=20);const gs=r.map(h=>h.g).join('');assert.ok(!/BA/.test(gs))});
 it('ohne Kategorie: nur Photons erster Treffer darf völlig anders heißen',()=>{const r=P.rank([at('Qwx Kiosk',.001,0,{pr:.6}),at('Anderes',.002,0,{pr:1})],{q:'Seeblick',P:P.parseQuery('Seeblick'),center:C});assert.deepEqual(r.map(h=>h.name),['Anderes'])});
 it('Unpassendes fliegt raus',()=>{assert.equal(P.rank([at('Zahnarzt Dr. Weiß',.001,0,{osmKey:'amenity',osmVal:'dentist'})],{q:'Freibad Beispielsee',P:P.parseQuery('Freibad Beispielsee'),center:C,explicit:true}).length,0)});
});

// ---------- Namen in lateinischer Schrift (6.7.0); alle Namen sind erfunden ----------
describe('Namen in lateinischer Schrift',()=>{
 it('nonLatin erkennt Thai, Kyrillisch, Arabisch und Chinesisch, nicht Umlaute, Zahlen oder Satzzeichen',()=>{
  for(const s of['วัดอรุณ','Москва','القاهرة','北京','Café Москва'])assert.equal(P.nonLatin(s),true,s);
  for(const s of['Wat Arun','Café Müller','Łódź','Hôtel 24 & Spa','St. Pölten, 3100','',null,undefined])assert.equal(P.nonLatin(s),false,String(s))});
 it('pickName: Thai vor Ort → englisch, Name vor Ort bleibt als Zusatz',()=>{
  const n=P.pickName({name:'วัดอรุณ','name:en':'Wat Arun'});assert.equal(n.name,'Wat Arun');assert.equal(n.local,'วัดอรุณ');assert.deepEqual(n.alt,['Wat Arun'].filter(x=>x!==n.name).concat(['วัดอรุณ']))});
 it('pickName: Deutsch vor Englisch vor international vor Umschrift, sonst der Name vor Ort',()=>{
  assert.equal(P.pickName({name:'Москва','name:de':'Moskau','name:en':'Moscow'}).name,'Moskau');
  assert.equal(P.pickName({name:'Москва','name:en':'Moscow',int_name:'Moskva'}).name,'Moscow');
  assert.equal(P.pickName({name:'Москва',int_name:'Moskva'}).name,'Moskva');
  assert.equal(P.pickName({name:'วัดโพธิ์','name:th-Latn':'Wat Pho'}).name,'Wat Pho');
  const n=P.pickName({name:'กรุงเทพ'});assert.equal(n.name,'กรุงเทพ');assert.equal(n.local,'')});
 it('pickName: lateinischer Name vor Ort bleibt; nur name:de geht vor; ein nichtlateinischer „Übersetzer“ wird nie gewählt',()=>{
  assert.equal(P.pickName({name:'Lisboa','name:en':'Lisbon'}).name,'Lisboa');
  const n=P.pickName({name:'Lisboa','name:de':'Lissabon'});assert.equal(n.name,'Lissabon');assert.equal(n.local,'Lisboa');
  assert.equal(P.pickName({name:'Bangkok Bistro','name:en':'Bangkok Bistro'}).local,'');
  assert.equal(P.pickName({name:'วัดอรุณ','name:en':'วัดอรุณ (English)'}).name,'วัดอรุณ');
  assert.equal(P.pickName({'name:en':'Only English'}).name,'Only English');assert.equal(P.pickName({}).name,'')});
 it('fromOverpass: Name englisch, Straße und Ort in lateinischer Fassung, local und alt gesetzt; ohne jeden Namen kein Treffer',()=>{
  const h=P.fromOverpass({type:'way',id:778,center:{lat:13.74,lon:100.49},tags:{name:'วัดอรุณ','name:en':'Wat Arun',amenity:'place_of_worship','addr:street':'ถนนอรุณอมรินทร์','addr:street:en':'Arun Amarin Road','addr:housenumber':'34','addr:city':'กรุงเทพ','addr:city:en':'Bangkok','addr:postcode':'10600'}});
  assert.equal(h.name,'Wat Arun');assert.equal(h.local,'วัดอรุณ');assert.ok(h.alt.includes('วัดอรุณ'));assert.equal(h.address,'Arun Amarin Road 34, 10600 Bangkok');assert.equal(h.place,'Bangkok');
  const t=P.fromOverpass({type:'node',id:5,lat:1,lon:1,tags:{name:'ถนนเล็ก','addr:street':'ถนนเล็ก'}});assert.equal(t.address,'ถนนเล็ก','ohne lateinische Fassung bleibt der Wert vor Ort');
  assert.equal(P.fromOverpass({type:'node',id:6,lat:1,lon:1,tags:{'name:en':'Nur Englisch',amenity:'cafe'}}).name,'Nur Englisch');
  assert.equal(P.fromOverpass({type:'node',id:7,lat:1,lon:1,tags:{amenity:'cafe'}}),null)});
 it('qIds: nur Kennungen, nach Art gruppiert; Ungültiges fliegt raus; ohne Kennung keine Abfrage',()=>{
  assert.equal(P.qIds(['osm:W778','osm:N5','osm:W9','osm:R3']),'[out:json][timeout:15];(node(id:5);way(id:778,9);rel(id:3););out tags center;');
  assert.equal(P.qIds(['google:x','osm:X1','',null]),null);assert.equal(P.qIds([]),null);assert.equal(P.qIds(),null)});
 it('qName sucht auch in name:de, name:en und int_name (Muster nur einmal, kein Freitext außer dem Muster)',()=>{
  const q=P.qName('Wat Arun',C);for(const k of['name','name:de','name:en','int_name'])assert.match(q,new RegExp(`nwr\\["${k}"~"w\\.\\?\\[a`));
  assert.equal((q.match(/nwr\[/g)||[]).length,4);assert.match(q,/^\[out:json\]\[timeout:20\];\(.*\);out center 40;$/)});
 it('applyNames: ersetzt nur nichtlateinische Photon-Namen mit passender Kennung und merkt den alten Namen',()=>{
  const ph={placeId:'osm:W778',name:'วัดอรุณ',local:'',alt:[],src:'photon'},ok1={placeId:'osm:N1',name:'Wat Pho',src:'photon'},other={placeId:'osm:N2',name:'วัดอื่น',src:'photon'};
  const r=P.applyNames([ph,ok1,other],[{type:'way',id:778,tags:{name:'วัดอรุณ','name:en':'Wat Arun'}},{type:'node',id:1,tags:{name:'Anders','name:en':'Other'}},{type:'node',id:2,tags:{name:'วัดอื่น'}}]);
  assert.equal(r[0].name,'Wat Arun');assert.equal(r[0].local,'วัดอรุณ');assert.ok(r[0].alt.includes('วัดอรุณ')&&!r[0].alt.includes('Wat Arun'));
  assert.equal(r[1].name,'Wat Pho','Lateinischer Name bleibt');assert.equal(r[2].name,'วัดอื่น','ohne lateinischen Namen bleibt der Name vor Ort');
  assert.deepEqual(P.applyNames([ph],null),[ph]);assert.equal(ph.name,'วัดอรุณ','Eingabe bleibt unverändert')});
 it('merge: Photon mit Namen vor Ort + Overpass mit englischem Namen ergibt einen Treffer mit englischem Namen',()=>{
  const a={placeId:'osm:W778',name:'วัดอรุณ',lat:13.74,lon:100.49,src:'photon',local:'',alt:[]},b={placeId:'osm:W778',name:'Wat Arun',local:'วัดอรุณ',alt:['วัดอรุณ'],lat:13.74,lon:100.49,src:'overpass',website:'https://example.org/'};
  const m=P.merge([a,b]);assert.equal(m.length,1);assert.equal(m[0].name,'Wat Arun');assert.equal(m[0].local,'วัดอรุณ');assert.equal(m[0].website,'https://example.org/');assert.ok(!m[0].alt.includes('Wat Arun'))});
 it('rank: englischer Suchbegriff und Suchbegriff in Thai finden denselben Treffer (Namen vor Ort und in anderen Sprachen zählen mit)',()=>{
  const h={placeId:'osm:W778',name:'Wat Arun',local:'วัดอรุณ',alt:['วัดอรุณ'],lat:13.74,lon:100.49,place:'Bangkok',src:'overpass',osmKey:'amenity',osmVal:'place_of_worship',category:'Gebetsstätte',kind:'Sehenswürdigkeit'},ctx={center:{lat:13.75,lon:100.5,name:'Bangkok'}};
  for(const q of['Wat Arun','วัดอรุณ'])assert.equal(P.rank([h],{q,P:P.parseQuery(q),...ctx,explicit:true})[0]?.g,'A',q)});
});
