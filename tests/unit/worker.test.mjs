import test from'node:test';
import assert from'node:assert/strict';
import worker from'../../worker.js';

const env={GOOGLE_PLACES_API_KEY:'TEST-KEY',ALLOWED_ORIGIN:'https://app.example'};
const call=(path,{origin='https://app.example',method='GET',e=env}={})=>worker.fetch(new Request('https://proxy.example'+path,{method,headers:origin?{Origin:origin}:{}}),e);
const mockFetch=fn=>{const o=globalThis.fetch;globalThis.fetch=fn;return()=>{globalThis.fetch=o}};

test('fremde Herkunft wird abgelehnt, die konfigurierte und Anfragen ohne Origin sind erlaubt',async()=>{
 const undo=mockFetch(async()=>new Response(JSON.stringify({places:[]})));
 try{
  assert.equal((await call('/search?q=x',{origin:'https://evil.example'})).status,403);
  assert.equal((await call('/search?q=x')).status,200);
  assert.equal((await call('/search?q=x',{origin:null})).status,200)
 }finally{undo()}});

test('Suche: Feldmaske, Schlüssel nur im Header, Antwort wird auf die App-Felder abgebildet',async()=>{
 let seen;const undo=mockFetch(async(url,init)=>{seen={url:String(url),init};return new Response(JSON.stringify({places:[{id:'ChIJ1',displayName:{text:'Cafe X'},formattedAddress:'Bangkok',location:{latitude:13.7,longitude:100.5},rating:4.5,regularOpeningHours:{weekdayDescriptions:['Mo: 9-17','Di: 9-17']},photos:[{name:'places/ChIJ1/photos/AbC_d'}],primaryTypeDisplayName:{text:'Café'}}]}))});
 try{
  const r=await call('/search?q=Cafe%20Bangkok'),j=await r.json();
  assert.equal(r.status,200);assert.deepEqual(j[0],{placeId:'ChIJ1',name:'Cafe X',address:'Bangkok',lat:13.7,lon:100.5,rating:4.5,category:'Café',photo:'places/ChIJ1/photos/AbC_d',hours:'Mo: 9-17 · Di: 9-17'});
  assert.equal(seen.init.headers['X-Goog-Api-Key'],'TEST-KEY');assert.ok(seen.init.headers['X-Goog-FieldMask'].includes('places.regularOpeningHours'));
  assert.ok(!seen.url.includes('TEST-KEY'),'Schlüssel nicht in der URL der Suche');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://app.example');
  assert.equal(JSON.parse(seen.init.body).textQuery,'Cafe Bangkok')
 }finally{undo()}});

test('Eingaben werden geprüft: leer, zu lang, ungültige Foto-Referenz, falsche Methode, unbekannter Pfad',async()=>{
 const undo=mockFetch(async()=>{throw new Error('darf nicht aufgerufen werden')});
 try{
  assert.deepEqual(await(await call('/search?q=')).json(),[]);
  assert.equal((await call('/search?q='+'a'.repeat(201))).status,400);
  assert.equal((await call('/photo?ref=../../etc/passwd')).status,400);
  assert.equal((await call('/photo?ref=places/a/photos/b/../c')).status,400);
  assert.equal((await call('/search?q=x',{method:'POST'})).status,405);
  assert.equal((await call('/anderes')).status,404);
  assert.equal((await call('/search?q=x',{e:{ALLOWED_ORIGIN:'https://app.example'}})).status,500,'ohne Schlüssel klare Fehlermeldung')
 }finally{undo()}});

test('Foto: gültige Referenz wird durchgereicht, nicht zwischengespeichert',async()=>{
 const undo=mockFetch(async url=>{assert.ok(String(url).startsWith('https://places.googleapis.com/v1/places/ChIJ1/photos/AbC_d/media'));return new Response('BILD',{headers:{'Content-Type':'image/png'}})});
 try{const r=await call('/photo?ref=places/ChIJ1/photos/AbC_d');assert.equal(r.status,200);assert.equal(await r.text(),'BILD');assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(r.headers.get('Content-Type'),'image/png')}finally{undo()}});

test('Google-Fehler werden als 502 gemeldet, nicht als leere Trefferliste',async()=>{
 const undo=mockFetch(async()=>new Response('quota',{status:429}));
 try{const r=await call('/search?q=x');assert.equal(r.status,502)}finally{undo()}});
