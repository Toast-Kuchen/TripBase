// Reise teilen: PDF (kompakt oder ausführlich) mit auswählbaren Inhalten und Dokumenten, oder App-Datei (ZIP) zum Import auf einem anderen Gerät.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,fd,fdw,rows,S,cost,toast,saveFile}from './ui.js';
import{makePdf}from './extras.js';
import{packBackup,encryptBytes}from './backup.js';

const fname=s=>(s||'Reise').replace(/[^\p{L}\p{N}\- _.]/gu,'').trim().slice(0,60)||'Reise';

/** PDF-Zeilen für makePdf(). o = Auswahl der Inhalte, detail = ausführlich. */
export function pdfLines(t,data,o,detail){
 const{it,bk,pl,tk,inf,nt,st}=data,sz=detail?10:12,Ls=[{s:20,b:1,x:t.name},{s:11,x:`${t.dest} · ${fd(t.start)} - ${fd(t.end)}`}];
 if(t.desc&&detail)Ls.push({s:10,x:t.desc});
 if(st.length)Ls.push({s:11,x:'Stationen: '+L.sortStations(st).map(s=>s.name+(s.start?` (${fd(s.start)}${s.end&&s.end!==s.start?' - '+fd(s.end):''})`:'')).join(' > ')});
 const pn=id=>pl.find(p=>p.id===id);
 if(o.plan){Ls.push({s:14,b:1,x:'Tagesplan',gap:1});let ld;
  for(const r of L.expand(it)){if(r.d!==ld){Ls.push({s:11,b:1,x:fdw(r.d),gap:1});ld=r.d}
   const p=pn(r.i.placeId);Ls.push({s:sz,x:`${L.rlabel(r)} ${r.i.title}${detail&&p?.address?' ('+p.address+')':''}${detail&&r.i.type?' - '+r.i.type:''}`.trim(),ind:1})}}
 if(o.bookings){Ls.push({s:14,b:1,x:'Buchungen',gap:1});
  for(const b of bk){Ls.push({s:sz,b:1,x:`${b.type}: ${b.title}${b.ref?' ('+b.ref+')':''}`});
   if(detail){const d=[fd(bdateOf(b)),b.provider,b.price!=null?cost(b):''].filter(Boolean).join(' · ');Ls.push({s:10,x:d,ind:1});
    for(const g of b.segs||[])Ls.push({s:9,x:`${g.from||'?'} > ${g.to||'?'} ${fd(g.date)} ${g.time||''}${g.nr?' '+g.nr:''}`,ind:1})}
   else Ls.push({s:10,x:fd(bdateOf(b)),ind:1})}}
 if(o.places){Ls.push({s:14,b:1,x:'Orte und Adressen',gap:1});for(const p of pl){Ls.push({s:sz,b:1,x:p.title});const d=[p.address,p.phone].filter(Boolean).join(' · ');if(d)Ls.push({s:10,x:d,ind:1})}}
 if(o.tasks){Ls.push({s:14,b:1,x:'Aufgaben',gap:1});for(const k of tk.filter(k=>!k.done))Ls.push({s:sz,x:`${k.due?fd(k.due)+': ':''}${k.title}`})}
 if(o.infos){Ls.push({s:14,b:1,x:'Wichtige Informationen',gap:1});for(const i of inf){Ls.push({s:sz,b:1,x:i.title});(i.text||'').split('\n').forEach(x=>Ls.push({s:10,x,ind:1}))}}
 if(o.notes){Ls.push({s:14,b:1,x:'Notizen',gap:1});for(const n of nt)Ls.push({s:10,x:'- '+n.text.replace(/\n/g,' ')})}
 return Ls}
const bdateOf=b=>b.date||b.segs?.[0]?.date||'';

async function shareFiles(files,title){
 if(navigator.canShare?.({files})){try{await navigator.share({files,title});return}catch(e){if(e.name==='AbortError')return}}
 for(const f of files)await saveFile(f,f.name)}

/** Dialog „Reise teilen“. Sensible Inhalte (Infos, Notizen) sind standardmäßig NICHT ausgewählt. */
export async function shareDialog(t){
 const[it,bk,pl,tk,inf,nt,st,dc]=await Promise.all(['items','bookings','places','tasks','infos','notes','stations','docs'].map(s=>rows(s,t.id))),d=$('#dlg2');
 const ck=(id,l,on,hint='')=>`<label class="chk"><input type="checkbox" id="${id}"${on?' checked':''}> ${l}${hint?` <span class="mut">${hint}</span>`:''}</label>`;
 d.innerHTML=`<h2>Reise teilen</h2><p class="mut">Vertrauliches ist standardmäßig nicht ausgewählt.</p>
  ${ck('o_plan','Tagesplan',1)}${ck('o_bookings','Buchungen',1)}${ck('o_places','Orte und Adressen',1)}${ck('o_tasks','Offene Aufgaben',0)}${ck('o_infos','Wichtige Informationen',0,'(Versicherung, Kontakte …)')}${ck('o_notes','Notizen',0,'(persönlich)')}
  <label>Format<select id="o_fmt"><option value="k">Kompakt (große Schrift, Eckdaten)</option><option value="d">Ausführlich (Details, Segmente, Preise)</option></select></label>
  ${dc.length?`<h3>Dokumente mitsenden</h3>${dc.map(x=>ck('doc_'+x.id,esc(x.name),0)).join('')}`:''}
  <div class="row w" style="margin-top:10px"><button class="pri" id="sp">PDF teilen</button><button id="sz">Als App-Datei (ZIP)</button><button id="sx">Abbrechen</button></div>
  <details><summary class="mut">App-Datei (ZIP) für anderes Gerät</summary><p class="mut">Enthält alle Daten dieser Reise (auch Notizen und Infos). Auf dem anderen Gerät: Einstellungen → Backup → Wiederherstellen → „Hinzufügen“.</p>${ck('z_docs','Dokumente einschließen',1)}<label>Passwort (optional)<input type="password" id="z_pw" autocomplete="new-password"></label></details>`;
 d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='sx')return d.close();
  if(b.id==='sp'){
   const o=Object.fromEntries(['plan','bookings','places','tasks','infos','notes'].map(k=>[k,$('#o_'+k).checked])),detail=$('#o_fmt').value==='d';
   const blob=makePdf(pdfLines(t,{it,bk,pl,tk,inf,nt,st},o,detail)),files=[new File([blob],fname(t.name)+'.pdf',{type:'application/pdf'})];
   for(const x of dc)if($('#doc_'+x.id)?.checked&&x.blob)files.push(new File([x.blob],x.name,{type:x.type||x.blob.type}));
   d.close();await shareFiles(files,t.name)}
  if(b.id==='sz'){
   const withDocs=$('#z_docs').checked,pw=$('#z_pw').value;d.close();
   try{const data={trips:[t],settings:[]};for(const s of D.TRIP_STORES)data[s]=(await rows(s,t.id)).filter(r=>s!=='docs'||withDocs);
    let z=await packBackup(data,{app:'reiseplaner'});let name=fname(t.name)+' (Reise).zip',type='application/zip';
    if(pw){z=await encryptBytes(z,pw);name=fname(t.name)+' (Reise).rpbk';type='application/octet-stream'}
    await shareFiles([new File([z],name,{type})],t.name)}catch(err){toast('Export fehlgeschlagen: '+err.message)}}};
 d.onclose=()=>{d.onclose=null;d.onclick=null};d.showModal()}
