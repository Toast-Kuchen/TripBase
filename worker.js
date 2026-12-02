// Cloudflare-Worker-Proxy für Google Places (New). Schlüssel nur als Secret: wrangler secret put GOOGLE_PLACES_API_KEY
// Speichert keine Daten. Variablen: ALLOWED_ORIGIN (z. B. https://deine-app.example)
const cors=(env)=>({'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN||'*','Vary':'Origin'});
export default{async fetch(req,env){const u=new URL(req.url),h=cors(env);
 if(req.method==='OPTIONS')return new Response(null,{headers:{...h,'Access-Control-Allow-Methods':'GET','Access-Control-Allow-Headers':'*'}});
 if(u.pathname==='/search'){const q=u.searchParams.get('q');if(!q)return new Response('[]',{headers:h});
  const r=await fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':env.GOOGLE_PLACES_API_KEY,'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.nationalPhoneNumber,places.websiteUri,places.photos,places.primaryTypeDisplayName'},body:JSON.stringify({textQuery:q,languageCode:'de',pageSize:8})});
  const j=await r.json();return new Response(JSON.stringify((j.places||[]).map(p=>({placeId:p.id,name:p.displayName?.text,address:p.formattedAddress,lat:p.location?.latitude,lon:p.location?.longitude,rating:p.rating,phone:p.nationalPhoneNumber,website:p.websiteUri,category:p.primaryTypeDisplayName?.text,photo:p.photos?.[0]?.name}))),{headers:{...h,'Content-Type':'application/json'}})}
 if(u.pathname==='/photo'){const ref=u.searchParams.get('ref');if(!/^places\/[\w-]+\/photos\/[\w-]+$/.test(ref||''))return new Response('bad',{status:400});
  const r=await fetch(`https://places.googleapis.com/v1/${ref}/media?maxWidthPx=600&key=${env.GOOGLE_PLACES_API_KEY}`);return new Response(r.body,{headers:{...h,'Content-Type':r.headers.get('Content-Type')||'image/jpeg','Cache-Control':'no-store'}})}
 return new Response('not found',{status:404})}}
