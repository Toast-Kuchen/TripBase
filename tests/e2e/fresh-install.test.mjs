// Abnahmekriterium 15: Backup auf einer FRISCHEN Installation (neues Browserprofil, andere „Gerät“) wiederherstellen.
// Dazu wird in Kontext A ein Bestand mit Dokument erzeugt, gesichert und in Kontext B/C ohne Vorbestand geladen.
import{describe,it,before,after}from'node:test';
import assert from'node:assert/strict';
import{readFileSync,mkdtempSync}from'node:fs';
import{tmpdir}from'node:os';
import{join}from'node:path';
import{launch,mockExternal,fill,submit,goto,dbAll,settle,PDF,tripAct}from'./support.mjs';
import{unzip}from'../../zip.js';

let env,A,base,tmp,backup,tripZip;
const ok=(c,m)=>assert.ok(c,m);
const txt=async(p,sel='#app')=>(await p.locator(sel).first().innerText()).replace(/\s+/g,' ');
const save=async(page,fn)=>{const[d]=await Promise.all([page.waitForEvent('download'),fn()]);const p=join(tmp,d.suggestedFilename());await d.saveAs(p);return{name:d.suggestedFilename(),path:p,buf:readFileSync(p)}};
const fresh=async()=>{const ctx=await env.browser.newContext({viewport:{width:390,height:844},locale:'de-DE',timezoneId:'Europe/Berlin',acceptDownloads:true});await mockExternal(ctx);const page=await ctx.newPage();await page.goto(base);await page.waitForSelector('h1');return{ctx,page}};

describe('Wiederherstellung auf frischer Installation',()=>{
 before(async()=>{env=await launch();A=env.page;base=env.base;tmp=mkdtempSync(join(tmpdir(),'rp-fresh-'));
  await A.goto(base);await goto(A,base,'/settings');await A.click('#ds');await A.waitForTimeout(500);
  const t=(await dbAll(A,'trips'))[0];
  // Dokument an die Buchung hängen
  await goto(A,base,`/trip/${t.id}/bookings`);await settle(A);await A.click('.card[data-k=booking] >> nth=0');await A.waitForSelector('#dlg[open] [data-a=attach]');
  const[fc]=await Promise.all([A.waitForEvent('filechooser'),A.click('#dlg[open] [data-a=attach]')]);await fc.setFiles({name:'Bordkarte.pdf',mimeType:'application/pdf',buffer:PDF});
  await A.waitForSelector('#dlg[open] [name=name]');await submit(A);await A.waitForSelector('#dlg[open] .seg-doc');await A.keyboard.press('Escape');
  // eigenes Titelbild setzen (lokal gespeichert, soll im Backup landen)
  await goto(A,base,`/trip/${t.id}/ov`);await settle(A);await tripAct(A,'cv');await A.waitForSelector('#dlg2[open] #cf',{state:'attached'});
  await A.setInputFiles('#dlg2 #cf',{name:'cover.jpg',mimeType:'image/jpeg',buffer:Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDNooor1DxD/9k=','base64')});
  await A.waitForFunction(id=>new Promise(r=>{const q=indexedDB.open('reiseplaner');q.onsuccess=()=>{const g=q.result.transaction('trips').objectStore('trips').get(id);g.onsuccess=()=>{q.result.close();r(!!g.result?.img&&g.result.img.startsWith('data:'))}}}),t.id);
  await goto(A,base,'/settings');await A.click('#bx');await A.waitForSelector('#dlg[open] [name=pw]');backup=await save(A,()=>submit(A));
  await goto(A,base,`/trip/${t.id}/ov`);await settle(A);await tripAct(A,'sh');await A.waitForSelector('#dlg2[open] #sz');
  tripZip=await save(A,()=>A.click('#sz'))});
 after(async()=>{await env.close()});

 it('Backup-ZIP enthält Reisedaten, Dokument und Titelbild als Dateien',async()=>{
  const M=await unzip(new Uint8Array(backup.buf));
  ok(M.has('manifest.json')&&M.has('data.json')&&M.has('LIESMICH.txt'));
  ok([...M.keys()].some(k=>k.startsWith('files/docs/')),'Dokument');ok([...M.keys()].some(k=>k.startsWith('files/img/')),'Titelbild')});

 it('frische Installation: leeres Dashboard, dann vollständige Wiederherstellung',async()=>{
  const{ctx,page}=await fresh();
  try{
   ok((await txt(page)).includes('Noch keine kommende Reise'),'wirklich leer');assert.equal((await dbAll(page,'trips')).length,0);
   await goto(page,base,'/settings');await page.setInputFiles('#fi',backup.path);
   await page.waitForSelector('#dlg2[open] [data-a=replace]');
   const pv=await txt(page,'#dlg2');ok(pv.includes('Thailand-Rundreise')&&/\d+ Plan/.test(pv)&&pv.includes('Dokumente'),pv);
   await page.click('#dlg2 [data-a=replace]');await page.waitForTimeout(800);
   const trips=await dbAll(page,'trips');assert.equal(trips.length,1);ok(trips[0].img.startsWith('data:image/jpeg'),'Titelbild');
   const docs=await dbAll(page,'docs');assert.equal(docs.length,1);assert.equal(docs[0].size,PDF.length);ok(!('blob'in docs[0])&&'buf'in docs[0],'Datei als Bytes (buf), kein Blob in der Datenbank');
   assert.equal((await dbAll(page,'stations')).length,3);
   // Alles in der Oberfläche erreichbar und Dokument unverändert
   await goto(page,base,`/trip/${trips[0].id}/docs`);await settle(page);await page.click('.card[data-k=doc]');await page.waitForSelector('#dlg[open] a.btn.pri[href^="blob:"]');
   const bytes=await page.evaluate(async()=>[...new Uint8Array(await(await fetch(document.querySelector('#dlg a.btn.pri').href)).arrayBuffer())]);
   assert.deepEqual(Buffer.from(bytes),PDF);
   await page.keyboard.press('Escape');await goto(page,base,`/trip/${trips[0].id}/items`);await settle(page);ok((await txt(page)).includes('Wat Arun'));
   await goto(page,base,'/');await settle(page);ok(await page.locator('.card.trip .hero').first().evaluate(e=>e.style.backgroundImage.includes('data:image/jpeg')),'Cover auf dem Dashboard')
  }finally{await ctx.close()}});

 it('Einzel-Reise-ZIP („App-Datei“) lässt sich auf einem anderen Gerät importieren',async()=>{
  const{ctx,page}=await fresh();
  try{
   await goto(page,base,'/settings');await page.setInputFiles('#fi',tripZip.path);
   await page.waitForSelector('#dlg2[open] [data-a=replace]');ok((await txt(page,'#dlg2')).includes('Thailand-Rundreise'));
   await page.click('#dlg2 [data-a=replace]');await page.waitForTimeout(800);
   assert.equal((await dbAll(page,'trips')).length,1);assert.equal((await dbAll(page,'docs')).length,1);ok((await dbAll(page,'items')).length>5)
  }finally{await ctx.close()}});

 it('Import fragt vor dem Überschreiben nach: Abbrechen lässt den Bestand unverändert',async()=>{
  const B=await fresh();
  try{
   await goto(B.page,base,'/settings');await B.page.click('#ds');await B.page.waitForTimeout(400);
   const before=JSON.stringify([await dbAll(B.page,'trips'),await dbAll(B.page,'items')]);
   await B.page.setInputFiles('#fi',backup.path);await B.page.waitForSelector('#dlg2[open] [data-a=replace]');
   ok(await B.page.locator('#dlg2 [data-a=merge]').count()===1,'Hinzufügen wird angeboten');
   await B.page.click('#dlg2 .opt:last-child');await B.page.waitForTimeout(300);
   assert.equal(JSON.stringify([await dbAll(B.page,'trips'),await dbAll(B.page,'items')]),before);
   // Ersetzen verlangt zusätzlich eine Bestätigung; „Nein“ ändert nichts
   const msgs=[];B.page.on('dialog',d=>{msgs.push(d.message());d.dismiss()});
   await B.page.setInputFiles('#fi',backup.path);await B.page.waitForSelector('#dlg2[open] [data-a=replace]');await B.page.click('#dlg2 [data-a=replace]');await B.page.waitForTimeout(500);
   ok(msgs.some(m=>m.includes('ersetzt')),msgs.join('|'));
   assert.equal(JSON.stringify([await dbAll(B.page,'trips'),await dbAll(B.page,'items')]),before)
  }finally{await B.ctx.close()}});
});
