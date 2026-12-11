// Bildaufbereitung (imgprep.js): alles mit erfundenen, künstlich erzeugten Bildern.
import test from 'node:test';
import assert from 'node:assert/strict';
import*as P from '../../imgprep.js';

/** Künstliche „Textseite“: waagerechte Zeilen aus kurzen Wortblöcken, schwarz (1) auf weiß (0), um φ Grad im Uhrzeigersinn gedreht. */
function page(w=600,h=800,phi=0){
 const src=(x,y)=>{if(x<50||x>550||y<50||y>750)return 0;const row=Math.floor((y-60)/40),ly=(y-60)%40;if(row<0||ly<0||ly>=9)return 0;return(x-50)%42<32?1:0};
 const r=phi*Math.PI/180,s=Math.sin(r),c=Math.cos(r),cx=w/2,cy=h/2,m=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const xs=Math.round(cx+(x-cx)*c+(y-cy)*s),ys=Math.round(cy-(x-cx)*s+(y-cy)*c);m[y*w+x]=src(xs,ys)}
 return m}
const transpose=(m,w,h)=>{const o=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)o[x*h+y]=m[y*w+x];return o};

test('toGray: Weiß 255, Schwarz 0, Rot dunkler als Grün',()=>{
 const g=P.toGray(new Uint8ClampedArray([255,255,255,255, 0,0,0,255, 255,0,0,255, 0,255,0,255]),4,1);
 assert.equal(g[0],255);assert.equal(g[1],0);assert.ok(g[2]<g[3]&&g[2]>0)});

test('downscale: Mittelwert, Größe und unverändert bei kleinem Bild',()=>{
 const g=new Uint8Array(400*200).fill(100),d=P.downscale(g,400,200,100);
 assert.deepEqual([d.w,d.h],[100,50]);assert.ok(d.g.every(v=>v===100));
 assert.equal(P.downscale(g,400,200,1000).g,g)});

test('stretch: flaues Bild bekommt vollen Kontrast, einfarbiges bleibt',()=>{
 const g=new Uint8Array(1000);for(let i=0;i<1000;i++)g[i]=100+(i%51);
 P.stretch(g);assert.ok(Math.min(...g)<=2&&Math.max(...g)>=253);
 const f=new Uint8Array(100).fill(128);P.stretch(f);assert.ok(f.every(v=>v===128))});

test('flatten: Helligkeitsverlauf wird ausgeglichen, Schrift bleibt dunkel',()=>{
 const w=300,h=200,g=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)g[y*w+x]=Math.round(110+140*x/w);
 for(let k=0;k<6;k++)for(let y=30+k*25;y<38+k*25;y++)for(let x=40;x<260;x++)if((x%12)<8)g[y*w+x]=Math.round(g[y*w+x]*.25);
 const vor=[g[100*w+5],g[100*w+295]];P.flatten(g,w,h);
 assert.ok(vor[1]-vor[0]>100);
 const bgL=g[10*w+10],bgR=g[10*w+290];assert.ok(bgL>205&&bgR>205,`Hintergrund ${bgL}/${bgR}`);
 assert.ok(g[34*w+42]<110,'Schrift bleibt dunkel')});

test('sharpen und sharpness: unscharfe Kanten werden schärfer, Schärfemaß unterscheidet',()=>{
 const w=200,h=200,s=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)s[y*w+x]=((x>>3)+(y>>3))%2?30:225;
 const b=new Uint8Array(s.length);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let q=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)q+=s[Math.min(h-1,Math.max(0,y+j))*w+Math.min(w-1,Math.max(0,x+i))];b[y*w+x]=q/25}
 assert.ok(P.sharpness(s,w,h)>P.sharpness(b,w,h)*2);
 const sh=P.sharpen(b,w,h,.8);assert.ok(P.sharpness(sh,w,h)>P.sharpness(b,w,h))});

test('otsu und ink: trennt dunkle Schrift, kehrt hellen Text auf dunklem Grund um',()=>{
 const g=new Uint8Array(1000).fill(230);for(let i=0;i<100;i++)g[i]=20;
 const t=P.otsu(g);assert.ok(t>=20&&t<230);
 const m=P.ink(g,100,10);assert.equal(m.reduce((a,b)=>a+b,0),100);
 const inv=g.map(v=>255-v),mi=P.ink(inv,100,10);assert.equal(mi.reduce((a,b)=>a+b,0),100)});

test('skewAngle: erkennt die Neigung der Zeilen mit Vorzeichen',()=>{
 for(const phi of[0,-4,1.5,3.2,8])assert.ok(Math.abs(P.skewAngle(page(600,800,phi),600,800)-phi)<=.35,`φ=${phi}`);
 assert.equal(P.skewAngle(new Uint8Array(1000),50,20),0)});

test('lineRatio: aufrechte Seite über 1, um 90° gedrehte darunter',()=>{
 const up=page(),side=transpose(up,600,800);
 assert.ok(P.lineRatio(up,600,800)>1.5,String(P.lineRatio(up,600,800)));
 assert.ok(P.lineRatio(side,800,600)<.7,String(P.lineRatio(side,800,600)))});

test('inkBox: Schrift-Rechteck mit Rand, Ausreißer zählen nicht',()=>{
 const w=200,h=100,m=new Uint8Array(w*h);for(let y=30;y<60;y++)for(let x=50;x<150;x++)m[y*w+x]=1;m[2*w+2]=1;
 const b=P.inkBox(m,w,h,.02);assert.ok(Math.abs(b.x-(.25-.02))<.02&&Math.abs(b.w-(.5+.04))<.03,JSON.stringify(b));assert.ok(b.y>.2&&b.h<.5);
 assert.equal(P.inkBox(new Uint8Array(w*h),w,h),null)});

test('fixRect/dragRect/rectPx: bleiben im Bild und über der Mindestgröße',()=>{
 const r={x:.2,y:.2,w:.5,h:.5};
 assert.deepEqual(P.dragRect(r,'move',.9,-.9),{x:.5,y:0,w:.5,h:.5});
 const se=P.dragRect(r,'se',.9,.9);assert.ok(Math.abs(se.w-.8)<1e-9&&Math.abs(se.h-.8)<1e-9&&se.x===.2);
 const nw=P.dragRect(r,'nw',.9,.9);assert.ok(nw.w>=.0799&&nw.x+nw.w<=.7001,JSON.stringify(nw));
 const w=P.dragRect(r,'w',-.5,0);assert.equal(w.x,0);assert.ok(Math.abs(w.w-.7)<1e-9);
 assert.deepEqual(P.fixRect({x:-1,y:.9,w:3,h:.01}),{x:0,y:.9,w:1,h:.08});
 assert.deepEqual(P.rectPx({x:.25,y:.5,w:.5,h:.5},400,200),{x:100,y:100,w:200,h:100});
 assert.deepEqual(P.rectPx({x:.99,y:0,w:.5,h:1},100,100),{x:99,y:0,w:1,h:100})});

test('turnRect: 90° im Uhrzeigersinn, viermal ergibt das Original, Rückwärtsdrehen',()=>{
 const r={x:0,y:0,w:.5,h:.25},t=P.turnRect(r,1);
 assert.deepEqual([t.x,t.y,t.w,t.h],[.75,0,.25,.5]);
 const f=P.turnRect(P.turnRect(P.turnRect(P.turnRect(r,1),1),1),1);
 assert.deepEqual([f.x,f.y,f.w,f.h],[0,0,.5,.25]);
 const b=P.turnRect(P.turnRect(r,1),3);assert.deepEqual([b.x,b.y,b.w,b.h],[0,0,.5,.25])});
