// Bildaufbereitung für die Texterkennung. Rein (kein DOM, läuft in Node): arbeitet auf Graustufen-Feldern (Uint8Array, Zeile für Zeile).
// Der Browser-Teil (Leinwand, Drehen, Zuschneiden, Texterkennung) liegt in ocr.js und crop.js.
const cl=(v,a,b)=>Math.min(b,Math.max(a,v));

/** Helligkeit (0–255) aus RGBA-Pixeln (Leinwand-ImageData.data). */
export function toGray(d,w,h){const g=new Uint8Array(w*h);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;return g}

/** Verkleinert (Mittelwert je Block), wenn die längere Kante über `max` liegt; sonst unverändert. */
export function downscale(g,w,h,max){
 const f=Math.max(w,h)/max;if(f<=1)return{g,w,h};
 const W=Math.max(1,Math.round(w/f)),H=Math.max(1,Math.round(h/f)),o=new Uint8Array(W*H);
 for(let y=0;y<H;y++){const y0=Math.floor(y*h/H),y1=Math.max(y0+1,Math.floor((y+1)*h/H));
  for(let x=0;x<W;x++){const x0=Math.floor(x*w/W),x1=Math.max(x0+1,Math.floor((x+1)*w/W));let s=0;
   for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++)s+=g[yy*w+xx];o[y*W+x]=s/((y1-y0)*(x1-x0))}}
 return{g:o,w:W,h:H}}

/** Kontrast strecken: dunkelstes 1 % wird schwarz, hellstes 1 % weiß. Fast einfarbige Bilder bleiben unverändert. Verändert `g` und gibt es zurück. */
export function stretch(g,lo=.01,hi=.99){
 const H=new Uint32Array(256),n=g.length;for(let i=0;i<n;i++)H[g[i]]++;
 let a=0,b=255,s=0;
 for(let i=0;i<256;i++){s+=H[i];if(s>=n*lo){a=i;break}}
 s=0;for(let i=0;i<256;i++){s+=H[i];if(s>=n*hi){b=i;break}}
 if(b-a<24)return g;
 const m=new Uint8Array(256);for(let i=0;i<256;i++)m[i]=cl(Math.round((i-a)*255/(b-a)),0,255);
 for(let i=0;i<n;i++)g[i]=m[g[i]];return g}

/** Ungleichmäßige Beleuchtung (Schatten, Verlauf) ausgleichen: Helligkeit durch den grob geglätteten Hintergrund teilen. Verändert `g`. */
export function flatten(g,w,h){
 const s=downscale(g,w,h,160),sw=s.w,sh=s.h,r=Math.max(2,Math.round(Math.max(sw,sh)/12));
 // Boxfilter über ein Summenbild; der Hintergrund liegt als kleines Feld vor und wird beim Teilen bilinear hochgerechnet
 const I=new Float64Array((sw+1)*(sh+1));
 for(let y=0;y<sh;y++){let row=0;for(let x=0;x<sw;x++){row+=s.g[y*sw+x];I[(y+1)*(sw+1)+x+1]=I[y*(sw+1)+x+1]+row}}
 const bg=new Float32Array(sw*sh);
 for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const x0=Math.max(0,x-r),x1=Math.min(sw,x+r+1),y0=Math.max(0,y-r),y1=Math.min(sh,y+r+1);
  bg[y*sw+x]=(I[y1*(sw+1)+x1]-I[y0*(sw+1)+x1]-I[y1*(sw+1)+x0]+I[y0*(sw+1)+x0])/((x1-x0)*(y1-y0))}
 for(let y=0;y<h;y++){const fy=cl((y+.5)*sh/h-.5,0,sh-1),y0=Math.floor(fy),y1=Math.min(sh-1,y0+1),ty=fy-y0;
  for(let x=0;x<w;x++){const fx=cl((x+.5)*sw/w-.5,0,sw-1),x0=Math.floor(fx),x1=Math.min(sw-1,x0+1),tx=fx-x0;
   const b=(bg[y0*sw+x0]*(1-tx)+bg[y0*sw+x1]*tx)*(1-ty)+(bg[y1*sw+x0]*(1-tx)+bg[y1*sw+x1]*tx)*ty;
   g[y*w+x]=Math.min(255,Math.round(g[y*w+x]*255/Math.max(40,b*1.05)))}}
 return g}

/** Mildes Nachschärfen (Unsharp-Maske mit 3×3-Mittelwert). Gibt ein neues Feld zurück. */
export function sharpen(g,w,h,amt=.5){
 const o=new Uint8Array(g.length);
 for(let y=0;y<h;y++){const ya=Math.max(0,y-1),yb=Math.min(h-1,y+1);
  for(let x=0;x<w;x++){const xa=Math.max(0,x-1),xb=Math.min(w-1,x+1);
   const m=(g[ya*w+xa]+g[ya*w+x]+g[ya*w+xb]+g[y*w+xa]+g[y*w+x]+g[y*w+xb]+g[yb*w+xa]+g[yb*w+x]+g[yb*w+xb])/9;
   o[y*w+x]=cl(Math.round(g[y*w+x]+amt*(g[y*w+x]-m)),0,255)}}
 return o}

/** Schwellwert nach Otsu (trennt Schrift vom Hintergrund). */
export function otsu(g){
 const H=new Uint32Array(256),n=g.length;for(let i=0;i<n;i++)H[g[i]]++;
 let sum=0;for(let i=0;i<256;i++)sum+=i*H[i];
 let wb=0,sb=0,best=0,t=128;
 for(let i=0;i<256;i++){wb+=H[i];if(!wb)continue;const wf=n-wb;if(!wf)break;sb+=i*H[i];
  const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);if(v>best){best=v;t=i}}
 return t}

/** Schrift-Maske (1 = dunkel). Heller Text auf dunklem Grund (mehr als die Hälfte dunkel) wird umgekehrt. */
export function ink(g,w,h){
 const t=otsu(g),m=new Uint8Array(w*h);let k=0;
 for(let i=0;i<m.length;i++)if(g[i]<=t){m[i]=1;k++}
 if(k>m.length*.55)for(let i=0;i<m.length;i++)m[i]=1-m[i];
 return m}

/** Neigung der Zeilen in Grad (positiv = Zeilen fallen nach rechts ab, also im Uhrzeigersinn geneigt). Zum Geradestellen um diesen Winkel gegen den Uhrzeigersinn drehen.
 *  Sucht den Winkel, bei dem die Schrift die schärfsten Zeilen bildet (Projektionsprofil); grob in 1°-Schritten, dann feiner. 0, wenn zu wenig Schrift da ist. */
export function skewAngle(m,w,h,max=12){
 const P=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x])P.push(x,y);
 const n=P.length/2;if(n<80)return 0;
 const st=Math.max(1,Math.floor(n/60000));
 const sc=a=>{const r=a*Math.PI/180,s=Math.sin(r),c=Math.cos(r),off=w*Math.abs(s),H=new Float64Array(Math.ceil(h*Math.abs(c)+2*off)+4);
  for(let i=0;i<n;i+=st)H[Math.round(-P[2*i]*s+P[2*i+1]*c+off)]++;
  let q=0;for(let i=0;i<H.length;i++)q+=H[i]*H[i];return q};
 let a=0,b=-1;
 for(let d=-max;d<=max;d++){const v=sc(d);if(v>b){b=v;a=d}}
 for(const[span,step]of[[1,.25],[.25,.05]]){let c=a;for(let d=-span;d<=span+1e-9;d+=step){const v=sc(a+d);if(v>b){b=v;c=a+d}}a=c}
 return Math.round(a*100)/100}

/** Verhältnis der Zeilen- zur Spaltenschwankung der Schrift-Dichte. Deutlich über 1: Zeilen laufen waagerecht (aufrecht); deutlich unter 1: Seite liegt um 90° gedreht. */
export function lineRatio(m,w,h){
 const R=new Float64Array(h),C=new Float64Array(w);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x]){R[y]++;C[x]++}
 const v=(a,len)=>{let s=0,q=0;for(let i=0;i<a.length;i++){const d=a[i]/len;s+=d;q+=d*d}const mu=s/a.length;return q/a.length-mu*mu};
 const cv=v(C,h);return cv<1e-9?1:v(R,w)/cv}

/** Schärfemaß (Varianz des Laplace-Filters auf höchstens 1000 px Kantenlänge). Niedrig = unscharf; Richtwert für Fotos von Papier: unter etwa 60 wirkt es verwackelt. */
export function sharpness(g,w,h){
 const s=downscale(g,w,h,1000);let n=0,sum=0,q=0;
 for(let y=1;y<s.h-1;y++)for(let x=1;x<s.w-1;x++){const i=y*s.w+x,l=4*s.g[i]-s.g[i-1]-s.g[i+1]-s.g[i-s.w]-s.g[i+s.w];sum+=l;q+=l*l;n++}
 return n?q/n-(sum/n)*(sum/n):0}

/** Umschließendes Rechteck der Schrift als Bruchteile {x,y,w,h} (0–1), mit Rand; Ausreißer (je 0,5 %) bleiben unberücksichtigt. Null, wenn kaum Schrift da ist. */
export function inkBox(m,w,h,pad=.03){
 const R=new Float64Array(h),C=new Float64Array(w);let n=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x]){R[y]++;C[x]++;n++}
 if(n<80)return null;
 const cut=(a,p)=>{let s=0,lo=0,hi=a.length-1;for(let i=0;i<a.length;i++){s+=a[i];if(s>=n*p){lo=i;break}}s=0;for(let i=a.length-1;i>=0;i--){s+=a[i];if(s>=n*p){hi=i;break}}return[lo,hi]};
 const[y0,y1]=cut(R,.005),[x0,x1]=cut(C,.005);
 return fixRect({x:x0/w-pad,y:y0/h-pad,w:(x1-x0+1)/w+2*pad,h:(y1-y0+1)/h+2*pad})}

/** Rechteck in Bruchteilen auf das Bild begrenzen und auf Mindestgröße bringen. */
export function fixRect(r,min=.08){
 const w=cl(r.w,min,1),h=cl(r.h,min,1);return{x:cl(r.x,0,1-w),y:cl(r.y,0,1-h),w,h}}

/** Rechteck beim Ziehen verändern. `mode`: 'move' oder Kante/Ecke ('n','s','e','w','ne','nw','se','sw'); dx, dy als Bruchteil der Bildgröße. */
export function dragRect(r,mode,dx,dy,min=.08){
 let{x,y,w,h}=r,x2=x+w,y2=y+h;
 if(mode==='move')return{x:cl(x+dx,0,1-w),y:cl(y+dy,0,1-h),w,h};
 if(mode.includes('w'))x=cl(x+dx,0,x2-min);
 if(mode.includes('e'))x2=cl(x2+dx,x+min,1);
 if(mode.includes('n'))y=cl(y+dy,0,y2-min);
 if(mode.includes('s'))y2=cl(y2+dy,y+min,1);
 return{x,y,w:x2-x,h:y2-y}}

/** Rechteck in Bruchteilen auf ganze Pixel eines Bildes der Größe W×H umrechnen. */
export function rectPx(r,W,H){const x=Math.round(r.x*W),y=Math.round(r.y*H);return{x,y,w:Math.max(1,Math.min(W-x,Math.round(r.w*W))),h:Math.max(1,Math.min(H-y,Math.round(r.h*H)))}}

/** Rechteck in Bruchteilen nach einer Drehung des Bildes um 90° (k = 1 im Uhrzeigersinn, 3 gegen den Uhrzeigersinn) mitdrehen. */
export function turnRect(r,k){
 for(let i=0;i<((k%4)+4)%4;i++)r={x:1-r.y-r.h,y:r.x,w:r.h,h:r.w};
 return r}
