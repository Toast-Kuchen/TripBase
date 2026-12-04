// Optionaler Cloudflare-Worker als Proxy für Google Places (New). Er hält den API-Schlüssel geheim und speichert NICHTS:
// keine Reisedaten, keine Protokolle der Suchbegriffe. Er reicht nur die nötige Anfrage durch.
//
// Einrichtung (Details im README):
//   npx wrangler secret put GOOGLE_PLACES_API_KEY     (Schlüssel nur als Secret, nie im Code oder im Repository)
//   ALLOWED_ORIGIN in wrangler.toml auf die Adresse der App setzen, dann: npx wrangler deploy
//
// Endpunkte:  GET /search?q=<Suchbegriff>   → JSON-Liste von Orten
//             GET /photo?ref=places/…/photos/…  → Bild (nur zur Anzeige, wird von der App nie gespeichert)

const MAX_Q=200;
const FIELDS=['places.id','places.displayName','places.formattedAddress','places.location','places.rating','places.nationalPhoneNumber','places.websiteUri','places.photos','places.primaryTypeDisplayName','places.regularOpeningHours'].join(',');
const json=(body,status,h)=>new Response(JSON.stringify(body),{status,headers:{...h,'Content-Type':'application/json'}});

/** Erlaubt nur die konfigurierte Herkunft (Browser-Anfragen der App). Ohne Konfiguration ('*') ist alles erlaubt – nur zum Testen. */
const originOk=(req,env)=>{const a=env.ALLOWED_ORIGIN;if(!a||a==='*')return true;const o=req.headers.get('Origin');return!o||o===a};
const corsHeaders=env=>({'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN||'*','Vary':'Origin'});

export default{
 async fetch(req,env){
  const u=new URL(req.url),h=corsHeaders(env);
  if(req.method==='OPTIONS')return new Response(null,{headers:{...h,'Access-Control-Allow-Methods':'GET','Access-Control-Allow-Headers':'Content-Type'}});
  if(req.method!=='GET')return json({error:'method not allowed'},405,h);
  if(!originOk(req,env))return json({error:'origin not allowed'},403,h);
  if(!env.GOOGLE_PLACES_API_KEY)return json({error:'GOOGLE_PLACES_API_KEY ist nicht gesetzt'},500,h);

  if(u.pathname==='/search'){
   const q=(u.searchParams.get('q')||'').trim();
   if(!q)return json([],200,h);
   if(q.length>MAX_Q)return json({error:'query too long'},400,h);
   const r=await fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':env.GOOGLE_PLACES_API_KEY,'X-Goog-FieldMask':FIELDS},body:JSON.stringify({textQuery:q,languageCode:'de',pageSize:8})});
   if(!r.ok)return json({error:'Google antwortet mit '+r.status},502,h);
   const j=await r.json();
   return json((j.places||[]).map(p=>({
    placeId:p.id,name:p.displayName?.text,address:p.formattedAddress,lat:p.location?.latitude,lon:p.location?.longitude,rating:p.rating,
    phone:p.nationalPhoneNumber,website:p.websiteUri,category:p.primaryTypeDisplayName?.text,photo:p.photos?.[0]?.name,
    hours:p.regularOpeningHours?.weekdayDescriptions?.join(' · ')})),200,h)}

  if(u.pathname==='/photo'){
   const ref=u.searchParams.get('ref')||'';
   if(!/^places\/[\w-]+\/photos\/[\w-]+$/.test(ref))return json({error:'bad ref'},400,h);
   const r=await fetch(`https://places.googleapis.com/v1/${ref}/media?maxWidthPx=600&key=${encodeURIComponent(env.GOOGLE_PLACES_API_KEY)}`);
   if(!r.ok)return json({error:'Google antwortet mit '+r.status},502,h);
   return new Response(r.body,{headers:{...h,'Content-Type':r.headers.get('Content-Type')||'image/jpeg','Cache-Control':'no-store'}})}

  return json({error:'not found'},404,h)}};
