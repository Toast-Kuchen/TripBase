// Reise teilen: PDF (kompakt oder ausführlich) mit auswählbaren Inhalten und Dokumenten, oder App-Datei (ZIP) zum Import auf einem anderen Gerät.
import*as D from './db.js';
import*as L from './lib.js';
import{$,esc,fd,fdw,rows,S,cost,toast,saveFile}from './ui.js';
import{makePdf}from './extras.js';
import{packBackup,encryptBytes}from './backup.js';

const fname=s=>(s||'Reise').replace(/[^\p{L}\p{N}\- _.]/gu,'').trim().slice(0,60)||'Reise';

/** PDF-Zeilen für makePdf(). o = Auswahl der Inhalte, detail = ausführlich. */
export function pdfLines(t,data,o,detail){
 const{it,bk,pl,tk,inf,nt,st,pk=[]}=data,sz=detail?10:12,Ls=[{s:20,b:1,x:t.name},{s:11,x:`${t.dest} · ${fd(t.start)} - ${fd(t.end)}`}];
 if(t.desc&&detail)Ls.push({s:10,x:t.desc});
 if(st.length)Ls.push({s:11,x:'Stationen: '+L.sortStations(st).map(s=>s.name+(s.start?` (${fd(s.start)}${s.end&&s.end!==s.start?' - '+fd(s.end):''})`:'')).join(' > ')});
 const pn=id=>pl.find(p=>p.id===id);
 if(o.plan){Ls.push({s:14,b:1,x:'Tagesplan',gap:1});let ld;
  for(const r of L.expand(it)){if(r.d!==ld){Ls.push({s:11,b:1,x:fdw(r.d),gap:1});ld=r.d}
   const p=pn(r.i.placeId);Ls.push({s:sz,x:`${L.rlabel(r)} ${r.i.title}${detail&&p?.address?' ('+p.address+')':''}${detail&&r.i.type?' - '+r.i.type:''}`.trim(),ind:1})}}
 if(o.bookings){Ls.push({s:14,b:1,x:'Buchungen',gap:1});
  for(const b of bk){Ls.push({s:sz,b:1,x:`${b.type}: ${b.title}${b.ref?' ('+b.ref+')':''}`});
   if(detail){const d=[fd(bdateOf(b)),b.provider,b.price!=null?cost(b):''].filter(Boolean).join(' · ');Ls.push({s:10,x:d,ind:1});
    const so=L.stopovers(b.segs);
    (b.segs||[]).forEach((g,i)=>{Ls.push({s:9,x:`${g.from||'?'} > ${g.to||'?'} ${fd(g.date)} ${g.time||''}${g.nr?' '+g.nr:''}`,ind:1});const x=so.find(y=>y.i===i);if(x)Ls.push({s:9,x:'= '+L.stopLabel(x),ind:1})})}
   else Ls.push({s:10,x:fd(bdateOf(b))+(L.stopSummary(b.segs)?' · '+L.stopSummary(b.segs):''),ind:1})}}
 if(o.places){Ls.push({s:14,b:1,x:'Orte und Adressen',gap:1});for(const p of pl){Ls.push({s:sz,b:1,x:p.title});const d=[p.address,p.phone].filter(Boolean).join(' · ');if(d)Ls.push({s:10,x:d,ind:1})}}
 if(o.tasks){Ls.push({s:14,b:1,x:'Aufgaben',gap:1});for(const k of tk.filter(k=>!k.done))Ls.push({s:sz,x:`${k.due?fd(k.due)+': ':''}${k.title}`})}
 if(o.packing&&pk.length){Ls.push({s:14,b:1,x:`Packliste (${pk.filter(x=>x.done).length} von ${pk.length} gepackt)`,gap:1});
  for(const g of L.packGroups(pk)){Ls.push({s:sz,b:1,x:`${g.cat} (${g.done}/${g.total})`,gap:1});for(const x of g.items)Ls.push({s:sz,x:`${x.done?'[x]':'[ ]'} ${x.title}`,ind:1})}}
 if(o.infos){Ls.push({s:14,b:1,x:'Wichtige Informationen',gap:1});for(const i of inf){Ls.push({s:sz,b:1,x:i.title});(i.text||'').split('\n').forEach(x=>Ls.push({s:10,x,ind:1}))}}
 if(o.notes){Ls.push({s:14,b:1,x:'Notizen',gap:1});for(const n of nt)Ls.push({s:10,x:'- '+n.text.replace(/\n/g,' ')})}
 return Ls}
const bdateOf=b=>b.date||b.segs?.[0]?.date||'';

async function shareFiles(files,title){
 if(navigator.canShare?.({files})){try{await navigator.share({files,title});return}catch(e){if(e.name==='AbortError')return}}
 for(const f of files)await saveFile(f,f.name)}

/** Packliste weitergeben: fmt 'all' = ganze Liste als Text, 'open' = nur noch Einzupackendes als Text, 'pdf' = ganze Liste als PDF.
 *  Text geht über das Teilen-Menü des Geräts; ohne dieses landet er in der Zwischenablage (oder als Textdatei). Rückgabe: 'geteilt' | 'kopiert' | 'datei' | ''. */
export async function sharePacking(t,pk,fmt='all'){
 if(!pk.length){toast('Die Packliste ist leer.');return''}
 if(fmt==='pdf'){const blob=makePdf(pdfLines(t,{it:[],bk:[],pl:[],tk:[],inf:[],nt:[],st:[],pk},{packing:true},false)),f=new File([blob],fname(t.name)+' Packliste.pdf',{type:'application/pdf'});await shareFiles([f],'Packliste');return'geteilt'}
 const text=L.packText(t,pk,{open:fmt==='open'}),title='Packliste '+t.name;
 if(navigator.share){try{await navigator.share({title,text});return'geteilt'}catch(e){if(e.name==='AbortError')return''}}
 try{await navigator.clipboard.writeText(text);toast('Packliste in die Zwischenablage kopiert.');return'kopiert'}catch{}
 await saveFile(new Blob([text],{type:'text/plain'}),fname(t.name)+' Packliste.txt');return'datei'}

/** Dialog „Reise teilen“. Sensible Inhalte (Infos, Notizen) sind standardmäßig NICHT ausgewählt. */
export async function shareDialog(t){
 const[it,bk,pl,tk,inf,nt,st,dc,pk]=await Promise.all(['items','bookings','places','tasks','infos','notes','stations','docs','packing'].map(s=>rows(s,t.id))),d=$('#dlg2');
 const ck=(id,l,on,hint='')=>`<label class="chk"><input type="checkbox" id="${id}"${on?' checked':''}> ${l}${hint?` <span class="mut">${hint}</span>`:''}</label>`;
 d.innerHTML=`<h2>Reise teilen</h2><p class="mut">Vertrauliches ist standardmäßig nicht ausgewählt.</p>
  ${ck('o_plan','Tagesplan',1)}${ck('o_bookings','Buchungen',1)}${ck('o_places','Orte und Adressen',1)}${ck('o_tasks','Offene Aufgaben',0)}${ck('o_packing','Packliste',0)}${ck('o_infos','Wichtige Informationen',0,'(Versicherung, Kontakte …)')}${ck('o_notes','Notizen',0,'(persönlich)')}
  <label>Format<select id="o_fmt"><option value="k">Kompakt (große Schrift, Eckdaten)</option><option value="d">Ausführlich (Details, Segmente, Preise)</option></select></label>
  ${dc.length?`<h3>Dokumente mitsenden</h3>${dc.map(x=>ck('doc_'+x.id,esc(x.name),0)).join('')}`:''}
  <div class="row w" style="margin-top:10px"><button class="pri" id="sp">PDF teilen</button><button id="sz">Als App-Datei (ZIP)</button><button id="sx">Abbrechen</button></div>
  <details><summary class="mut">App-Datei (ZIP) für anderes Gerät</summary><p class="mut">Enthält alle Daten dieser Reise (auch Notizen und Infos). Auf dem anderen Gerät: Einstellungen → Backup → Wiederherstellen → „Hinzufügen“.</p>${ck('z_docs','Dokumente einschließen',1)}<label>Passwort (optional)<input type="password" id="z_pw" autocomplete="new-password"></label></details>`;
 d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='sx')return d.close();
  if(b.id==='sp'){
   const o=Object.fromEntries(['plan','bookings','places','tasks','packing','infos','notes'].map(k=>[k,$('#o_'+k).checked])),detail=$('#o_fmt').value==='d';
   const blob=makePdf(pdfLines(t,{it,bk,pl,tk,inf,nt,st,pk},o,detail)),files=[new File([blob],fname(t.name)+'.pdf',{type:'application/pdf'})];
   for(const x of dc)if($('#doc_'+x.id)?.checked&&x.blob)files.push(new File([x.blob],x.name,{type:x.type||x.blob.type}));
   d.close();await shareFiles(files,t.name)}
  if(b.id==='sz'){
   const withDocs=$('#z_docs').checked,pw=$('#z_pw').value;d.close();
   try{const data={trips:[t],settings:[]};for(const s of D.TRIP_STORES)data[s]=(await rows(s,t.id)).filter(r=>s!=='docs'||withDocs);
    let z=await packBackup(data,{app:'reiseplaner'});let name=fname(t.name)+' (Reise).zip',type='application/zip';
    if(pw){z=await encryptBytes(z,pw);name=fname(t.name)+' (Reise).rpbk';type='application/octet-stream'}
    await shareFiles([new File([z],name,{type})],t.name)}catch(err){toast('Export fehlgeschlagen: '+err.message)}}};
 d.onclose=()=>{d.onclose=null;d.onclick=null};d.showModal()}
