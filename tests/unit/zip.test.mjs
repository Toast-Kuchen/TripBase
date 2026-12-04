import test from 'node:test';
import assert from 'node:assert/strict';
import{zip,unzip,crc32}from'../../zip.js';
const enc=new TextEncoder();

test('crc32 Prüfwert',()=>{assert.equal(crc32(enc.encode('123456789')),0xCBF43926)});
test('ZIP Hin- und Rückweg inkl. Umlaute, leerer Datei, Binärdaten und Kompression',async()=>{
  const big=enc.encode(JSON.stringify({a:'x'.repeat(5000)}));
  const bin=Uint8Array.from({length:3000},(_,i)=>(i*7)%256);
  const z=await zip([{name:'data.json',data:big},{name:'files/docs/Flug Bärlin.pdf',data:bin},{name:'leer.txt',data:new Uint8Array(0)}]);
  assert.ok(z.length<big.length+bin.length,'JSON wurde komprimiert');
  assert.equal(z[0],0x50);assert.equal(z[1],0x4B);
  const m=await unzip(z);
  assert.deepEqual([...m.keys()],['data.json','files/docs/Flug Bärlin.pdf','leer.txt']);
  assert.deepEqual(m.get('data.json'),big);assert.deepEqual(m.get('files/docs/Flug Bärlin.pdf'),bin);assert.equal(m.get('leer.txt').length,0);
});
test('beschädigte Daten werden über die Prüfsumme erkannt',async()=>{
  const z=await zip([{name:'a.bin',data:Uint8Array.from({length:500},(_,i)=>i%251)}]);
  const bad=z.slice();bad[100]^=0xFF;
  await assert.rejects(()=>unzip(bad),/Prüfsumme|beschädigt/);
});
test('Müll und abgeschnittene Dateien werden abgelehnt',async()=>{
  await assert.rejects(()=>unzip(enc.encode('das ist kein zip, nur text mit genug zeichen')),/ZIP/);
  const z=await zip([{name:'a.txt',data:enc.encode('hallo'.repeat(100))}]);
  await assert.rejects(()=>unzip(z.slice(0,z.length-30)),/ZIP|beschädigt/);
});
test('externes ZIP (Python zipfile, deflate) wird gelesen',async()=>{
  const{execFileSync}=await import('node:child_process');
  let out;try{out=execFileSync('python3',['-c',`import zipfile,sys,io
b=io.BytesIO()
with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('ordner/ü.txt','hallo '*200)
    z.writestr('b.bin',bytes(range(256))*4)
sys.stdout.buffer.write(b.getvalue())`],{maxBuffer:1e7})}catch{return}
  const m=await unzip(new Uint8Array(out));
  assert.equal(new TextDecoder().decode(m.get('ordner/ü.txt')),'hallo '.repeat(200));assert.equal(m.get('b.bin').length,1024);
});
