/* Original live scribble figure; no raster tracing or external artwork. */
const W=360,H=460;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rng=(()=>{let seed=782901;return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};})();
const rnd=(a,b)=>a+(b-a)*rng();
function stroke(y,cx,width,group,index){
 const span=width*(.87+rnd(0,.27));const left=cx-span+rnd(-5,5),right=cx+span+rnd(-5,5);
 const tilt=rnd(-12,5)+(group==='head'?-3:-2);const points=[];
 for(let i=0;i<6;i++){const t=i/5;points.push([left+(right-left)*t,y+(t-.5)*tilt+rnd(-2.2,2.2)]);}
 return {points,y,cx,width:rnd(1.7,4.7),phase:rnd(0,6.28),speed:rnd(1.6,3.8),group,index,alpha:rnd(.76,1)};
}
function createStrokes(){
 const strokes=[];
 for(let i=0;i<63;i++){
   const y=20+i*3.48+rnd(-1.6,1.6);const n=clamp((y-126)/110,-.99,.99);
   const width=96*Math.sqrt(1-n*n);strokes.push(stroke(y,180+rnd(-5,5)+Math.sin(i*.22)*3,width,'head',i));
 }
 // Separated rounded head and broad shoulders, as an original gestural portrait.
 for(let i=0;i<59;i++){
   const y=271+i*3.17+rnd(-1.3,1.3);const n=(y-270)/186;
   const width=49+119*Math.pow(Math.sin(clamp(n,0,1)*Math.PI*.54),.85);
   strokes.push(stroke(y,180+rnd(-5,5),width,'body',i));
 }
 return strokes;
}
const STROKES=createStrokes();
// Original hand-lettered silhouettes. No external font or background marks.
// These are filled with the same irregular, overlapping white pen strokes as the figure.
const BW=700,BH=260;
const GLYPHS=[
 // MED, broad hand-drawn uppercase letter skeletons
 ['M148 110 Q142 67 150 20 L202 78 L255 19 Q259 63 254 110',30],
 ['M305 22 Q299 68 303 112 L408 107 M302 23 L411 17 M302 67 Q349 63 391 66',27],
 ['M461 111 Q454 69 459 17 Q520 10 548 39 Q568 69 548 91 Q522 116 461 111',31],
 // STUDY, large second line
 ['M130 148 Q92 122 48 137 Q11 152 39 175 Q58 187 97 195 Q137 207 112 231 Q81 253 29 234',29],
 ['M155 140 Q209 132 266 140 M211 141 Q205 185 210 244',28],
 ['M292 137 Q285 176 295 211 Q300 241 338 243 Q378 243 384 211 L390 136',29],
 ['M428 243 Q419 189 427 134 Q491 127 519 160 Q539 191 517 219 Q488 246 428 243',31],
 ['M558 136 Q585 172 620 191 Q648 164 680 132 M620 190 Q614 217 619 245',30]
];
// A legible, permanent ink skeleton plus individually re-tracing scratches.
const BRAND_STROKES=Array.from({length:64},(_,i)=>{
 const y=i*BH/63+rnd(-1.7,1.7),start=rnd(-35,18),end=BW+rnd(-18,35),tilt=rnd(-12,10),points=[];
 for(let j=0;j<8;j++){const f=j/7;points.push([start+(end-start)*f,y+(f-.5)*tilt+rnd(-1.6,1.6)]);}
 return {points,y,width:rnd(1.8,3.8),alpha:rnd(.76,.98),phase:rnd(0,6.28),speed:rnd(1.5,2.7)};
});
const GLYPH_CENTERS=[[202,65],[355,65],[510,65],[79,191],[211,191],[340,191],[478,191],[620,191]];
const REDRAW=Array.from({length:88},(_,i)=>{
 const y=(i%44)*BH/43+rnd(-3,3),cx=(i*127.31)%BW+rnd(-16,16);
 return {y,cx,span:rnd(85,205),tilt:rnd(-12,10),width:rnd(1.8,3.9),phase:rnd(0,6.28),alpha:rnd(.5,.94)};
});
function inkPath(ctx,points){
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
 for(let i=1;i<points.length-1;i++){
   const p=points[i],n=points[i+1];ctx.quadraticCurveTo(p[0],p[1],(p[0]+n[0])/2,(p[1]+n[1])/2);
 }
 const last=points[points.length-1];ctx.lineTo(last[0],last[1]);ctx.stroke();
}
export function bindInkHome(panel,telegram){
 const canvas=panel.querySelector('#inkFigure'),pull=panel.querySelector('#inkPull'),menu=panel.querySelector('#inkMenu'),shell=panel.querySelector('.ink-shell');
 if(!canvas||!pull||!menu||!shell)return null;
 const ctx=canvas.getContext('2d',{alpha:true});if(!ctx)return null;
 const brandMask=document.createElement('canvas'),brandInk=document.createElement('canvas');
 brandMask.width=brandInk.width=BW;brandMask.height=brandInk.height=BH;
 const maskCtx=brandMask.getContext('2d'),brandCtx=brandInk.getContext('2d');
 const GLYPH_PATHS=GLYPHS.map(([d,w])=>[new Path2D(d),w]);
 maskCtx.strokeStyle='#fff';maskCtx.lineCap='round';maskCtx.lineJoin='round';

 let brandLast=-Infinity,brandX=0,brandY=0,brandWidth=1,brandHeight=1;
 document.body.classList.add('ink-home-active');
 let alive=true,raf=0,frame=0,dpr=1,cw=1,ch=1,scale=1,tx=0,ty=0;
 let last=performance.now(),start=last,down=null,poke=0,pokeTarget=0,pokeUntil=0,local=null,localGoal=null;
 let pos={x:0,y:0,sx:1,sy:1,a:0},vel={x:0,y:0,sx:0,sy:0,a:0},target={x:0,y:0,sx:1,sy:1,a:0};
 const mq=matchMedia('(prefers-reduced-motion: reduce)');
 const savedFocus={value:null};let pullStart=null,pullDistance=0,closeTimer=0,rollStart=null;
 function resize(){
   const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
   cw=r.width;ch=r.height;dpr=Math.min(devicePixelRatio||1,1.65);
   canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr);
   // Two independent, centered vertical zones. Character is now 31% smaller
   // than the previous composition, or further reduced on short screens.
   brandWidth=Math.min(cw-22,cw>700?610:cw-22);brandHeight=brandWidth*BH/BW;
   const gap=clamp(ch*.09,42,76);
   const oldScale=Math.min((Math.min(cw,650)-58)/W,(ch-12)/H);
   scale=Math.min(oldScale*.69,(ch-brandHeight-gap-48)/H);
   if(!Number.isFinite(scale)||scale<=0)scale=.3;
   const composition=brandHeight+gap+H*scale;
   brandX=(cw-brandWidth)/2;brandY=Math.max(18,(ch-composition)/2);
   tx=(cw-W*scale)/2;ty=brandY+brandHeight+gap;
   canvas.dataset.layout=[brandX,brandY,brandWidth,brandHeight,tx,ty,W*scale,H*scale].map(x=>x.toFixed(2)).join(',');
   draw(performance.now());
 }
 function integrate(dt,now){
   const f=Math.min(2,Math.max(.4,dt/16.67));
   if(now>pokeUntil){
     pokeTarget=0;
     if(!down||!down.moved)target={x:0,y:0,sx:1,sy:1,a:0};
   }
   for(const k of Object.keys(pos)){
     vel[k]+=(target[k]-pos[k])*.038*f;
     vel[k]*=Math.pow(.82,f);pos[k]+=vel[k]*f;
   }
   poke+=(pokeTarget-poke)*.075*f;
   if(localGoal){
     if(!local)local={x:localGoal.x,y:localGoal.y,dx:0,dy:0};
     for(const k of ['x','y','dx','dy'])local[k]+=(localGoal[k]-local[k])*.11*f;
   }else if(local){
     local.dx*=Math.pow(.88,f);local.dy*=Math.pow(.88,f);
     if(Math.abs(local.dx)+Math.abs(local.dy)<.12)local=null;
   }
 }
 function drawBrand(now,reduced){
   const seconds=reduced?0:(now-start)/1000, reveal=reduced?1:clamp((now-start)/1350,0,1);
   if(reduced||now-brandLast>=32||brandLast===-Infinity){
     brandLast=now;
     // Every glyph breathes independently within its original fixed composition.
     // Modest local reshaping is not motion of the whole label.
     maskCtx.clearRect(0,0,BW,BH);maskCtx.strokeStyle='#fff';maskCtx.lineCap='round';maskCtx.lineJoin='round';
     for(let i=0;i<GLYPH_PATHS.length;i++){
       const [path,width]=GLYPH_PATHS[i],[x,y]=GLYPH_CENTERS[i];
       const wave=reduced?0:Math.sin(seconds*2.7-i*.78);
       const echo=reduced?0:Math.sin(seconds*3.1-i*.61+1.9);
       maskCtx.save();maskCtx.translate(x,y);
       maskCtx.rotate(wave*.022);maskCtx.scale(1+echo*.032,1+wave*.034);maskCtx.translate(-x,-y);
       maskCtx.lineWidth=width+echo*1.6;maskCtx.stroke(path);maskCtx.restore();
     }
     brandCtx.clearRect(0,0,BW,BH);brandCtx.globalCompositeOperation='source-over';brandCtx.lineCap='round';brandCtx.lineJoin='round';
     const limit=Math.ceil(BRAND_STROKES.length*reveal);
     for(let i=0;i<limit;i++){
       const line=BRAND_STROKES[i];
       const strength=reduced?0:Math.sin(seconds*line.speed+line.phase);
       brandCtx.strokeStyle='rgba(255,255,255,'+line.alpha.toFixed(3)+')';
       brandCtx.lineWidth=line.width+(reduced?0:strength*.65);
       inkPath(brandCtx,line.points.map(([x,y],j)=>{
         const traveling=reduced?0:Math.sin(seconds*3.2-x*.015+line.y*.021)*4.0;
         const rough=reduced?0:Math.sin(seconds*line.speed+line.phase+j*.68)*2.1;
         return [x+strength*3.6,y+traveling+rough];
       }));
     }
     // Separate short pen marks grow, curl, retreat and re-form in a coherent,
     // slowly travelling wave. Their varying endpoints create visible motion
     // within each letter; the permanent ink skeleton keeps the word readable.
     for(const line of REDRAW){
       if(line.y>BH*reveal)continue;
       const phase=reduced?0:seconds*2.85-line.cx*.018+line.y*.021+line.phase*.44;
       const wave=reduced?.55:.5+.5*Math.sin(phase);
       const span=line.span*(.30+.7*wave),cx=line.cx+(reduced?0:Math.sin(phase-.9)*26);
       const pts=[];
       for(let j=0;j<6;j++){
         const f=j/5,x=cx+span*(f-.5);
         const drift=reduced?0:Math.sin(phase+f*2.2)*4.8;
         pts.push([x,line.y+line.tilt*(f-.5)+drift]);
       }
       brandCtx.strokeStyle='rgba(255,255,255,'+(line.alpha*(.55+.45*wave)).toFixed(3)+')';
       brandCtx.lineWidth=line.width*(.72+.28*wave);inkPath(brandCtx,pts);
     }
     brandCtx.globalCompositeOperation='destination-in';brandCtx.drawImage(brandMask,0,0);brandCtx.globalCompositeOperation='source-over';
   }
   ctx.save();ctx.globalAlpha=.78;ctx.drawImage(brandInk,brandX,brandY,brandWidth,brandHeight);ctx.restore();
 }
 function draw(now){
   if(!alive||!ctx)return;
   const reduced=mq.matches;const sec=reduced?0:(now-start)/1000;
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,cw,ch);drawBrand(now,reduced);
   // Account for full stroke jitter/local deformation/rotation, not just nominal torso.
   // Continuously constrain the elastic pose to the figure's own zone rather than clipping.
   const ax=Math.abs(Math.cos(pos.a)),ay=Math.abs(Math.sin(pos.a));
   const hx=(205*scale*pos.sx*ax+259*scale*pos.sy*ay),hy=(205*scale*pos.sx*ay+259*scale*pos.sy*ax);
   const top=brandY+brandHeight+16,bottom=ch-9,side=8;
   const fit=Math.min(1,(bottom-top)/(2*hy),(cw-2*side)/(2*hx));
   const cx=clamp(tx+W*scale/2+pos.x*scale,side+hx*fit,cw-side-hx*fit);
   const cy=clamp(ty+H*scale/2+pos.y*scale,top+hy*fit,bottom-hy*fit);
   ctx.save();ctx.translate(cx,cy);
   ctx.rotate(pos.a);ctx.scale(scale*pos.sx*fit,scale*pos.sy*fit);ctx.translate(-W/2,-H/2);
   ctx.lineCap='round';ctx.lineJoin='round';
   for(const line of STROKES){
     const breath=reduced?0:Math.sin(sec*1.6)*1.5;
     const jitterX=reduced?0:Math.sin(sec*line.speed+line.phase)*2.1+Math.sin(sec*5.2+line.phase*2)*.7;
     const jitterY=reduced?0:Math.sin(sec*(line.speed*.7)+line.phase)*1.1;
     const tilt=reduced?0:Math.sin(sec*2.7+line.phase)*1.6;
     let pullX=0,pullY=0;
     if(local){const distance=Math.abs(line.y-local.y),w=Math.exp(-distance*distance/3900);pullX=local.dx*w*.19;pullY=local.dy*w*.14;}
     const pulse=(reduced?0:poke)*(line.group==='head'?6:4)*Math.sin(line.phase+line.y*.12);
     const points=line.points.map(([x,y],i)=>[
        x+jitterX+pullX+pulse+breath*(x-180)/120,
        y+jitterY+pullY+tilt*(i/5-.5)+breath*(line.group==='head'?-1:.7)
     ]);
     ctx.strokeStyle='rgba(255,255,255,'+line.alpha.toFixed(3)+')';
     ctx.lineWidth=line.width;inkPath(ctx,points);
   }
   ctx.restore();frame++;
   if(frame%20===0)canvas.dataset.frames=String(frame);
 }
 function tick(now){
   if(!alive||document.hidden||mq.matches){raf=0;return;}
   integrate(clamp(now-last,0,40),now);last=now;draw(now);raf=requestAnimationFrame(tick);
 }
 function schedule(){
   if(raf)cancelAnimationFrame(raf);raf=0;
   if(!alive||document.hidden)return;
   last=performance.now();if(mq.matches){pos={...target};poke=0;draw(last);}else raf=requestAnimationFrame(tick);
   canvas.dataset.motion=mq.matches?'reduced':'animated';
 }
 function point(e){
   const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-tx)/scale,y:(e.clientY-r.top-ty)/scale};
 }
 function activate(){
   canvas.dataset.pose='poke';pokeTarget=1;pokeUntil=performance.now()+240;
   if(!mq.matches){target={x:0,y:-3,sx:1.027,sy:.975,a:.018};}
   else {pos={...target};draw(performance.now());}
 }
 function onDown(e){
   if(down||e.button>0)return;
   const p=point(e);if(p.x< -24||p.x>W+24||p.y< -24||p.y>H+24)return;down={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,p};
   localGoal={x:p.x,y:p.y,dx:0,dy:0};
   canvas.setPointerCapture?.(e.pointerId);activate();
 }
 function onMove(e){
   if(!down||e.pointerId!==down.id)return;
   const dx=(e.clientX-down.x)/scale,dy=(e.clientY-down.y)/scale;
   if(Math.hypot(dx,dy)>8)down.moved=true;
   localGoal={x:down.p.x,y:down.p.y,dx:clamp(dx,-135,135),dy:clamp(dy,-115,115)};
   if(down.moved){
     canvas.dataset.pose='drag';
     target.y=clamp(dy*.27,-29,29);
     target.sx=1+Math.min(.09,Math.abs(dx)*.0009);target.sy=1+Math.min(.10,Math.abs(dy)*.0011); const maxShift=Math.max(9,(cw/scale-344*target.sx)/2-5); target.x=clamp(dx*.31,-maxShift,maxShift);
     target.a=clamp(dx*.0011,-.085,.085);
     if(mq.matches){local={...localGoal};pos={...target};draw(performance.now());}
   }
 }
 function onUp(e){
   if(!down||e.pointerId!==down.id)return;
   const moved=down.moved;down=null;localGoal=null;target={x:0,y:0,sx:1,sy:1,a:0};
   canvas.dataset.pose=moved?'settle':'poke';pokeTarget=moved?.3:.55;pokeUntil=performance.now()+120;
   if(mq.matches){local=null;pos={...target};draw(performance.now());}
 }
 function onKey(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();activate();}}
 canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);canvas.addEventListener('keydown',onKey);
 function openMenu(){
   if(!menu.hidden)return;
   clearTimeout(closeTimer);menu.dataset.closing='false';
   savedFocus.value=document.activeElement;menu.hidden=false;pull.setAttribute('aria-expanded','true');
   menu.querySelector('[data-ink-close]')?.focus();shell.setAttribute('inert','');shell.setAttribute('aria-hidden','true');telegram.setBackVisible?.(true);
   pull.style.setProperty('--pull','0px');pull.dataset.pulling='false';
 }
 function closeMenu(restore=true,immediate=false){
   if(menu.hidden)return;
   if(menu.dataset.closing==='true'&&!immediate)return;
   clearTimeout(closeTimer);
   const finish=()=>{menu.hidden=true;menu.dataset.closing='false';pull.setAttribute('aria-expanded','false');shell.removeAttribute('inert');shell.removeAttribute('aria-hidden');telegram.setBackVisible?.(false);
     if(restore&&savedFocus.value?.isConnected)savedFocus.value.focus();};
   if(immediate||mq.matches||!alive){finish();return}
   menu.dataset.closing='true';closeTimer=setTimeout(finish,490);
 }
 function pullDown(e){if(e.button>0)return;pullStart={id:e.pointerId,y:e.clientY};pullDistance=0;pull.dataset.pulling='true';pull.setPointerCapture?.(e.pointerId);}
 function pullMove(e){if(!pullStart||pullStart.id!==e.pointerId)return;pullDistance=clamp(e.clientY-pullStart.y,0,95);pull.style.setProperty('--pull',pullDistance+'px');}
 function pullUp(e){if(!pullStart||e.pointerId!==pullStart.id)return;pullStart=null;pull.dataset.pulling='false';pull.style.setProperty('--pull','0px');if(e.type!=='pointercancel'&&pullDistance>38)openMenu();pullDistance=0;}
 pull.addEventListener('pointerdown',pullDown);pull.addEventListener('pointermove',pullMove);pull.addEventListener('pointerup',pullUp);pull.addEventListener('pointercancel',pullUp);pull.addEventListener('click',openMenu);
 function menuClick(e){if(e.target.closest('[data-ink-close]')||e.target===menu){e.stopPropagation();closeMenu();return;}if(e.target.closest('[data-act]'))closeMenu(false,true);}
 function menuKey(e){
   if(menu.hidden)return;
   if(e.key==='Escape'){e.preventDefault();closeMenu();return;}
   if(e.key==='Tab'){const nodes=[...menu.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(n=>n.getClientRects().length);const f=nodes[0],l=nodes.at(-1);if(e.shiftKey&&document.activeElement===f){e.preventDefault();l?.focus();}else if(!e.shiftKey&&document.activeElement===l){e.preventDefault();f?.focus();}}
 }
 const roll=menu.querySelector('.ink-roll');
 roll?.addEventListener('pointerdown',e=>{rollStart={id:e.pointerId,y:e.clientY};roll.setPointerCapture?.(e.pointerId)});
 roll?.addEventListener('pointerup',e=>{if(rollStart?.id===e.pointerId&&rollStart.y-e.clientY>25)closeMenu();rollStart=null});
 roll?.addEventListener('pointercancel',()=>rollStart=null);
 menu.addEventListener('click',menuClick);document.addEventListener('keydown',menuKey);
 const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;observer?.observe(canvas);
 window.addEventListener('resize',resize);document.addEventListener('visibilitychange',schedule);mq.addEventListener?.('change',schedule);
 resize();schedule();
 return {menuOpen:()=>!menu.hidden,closeMenu,destroy(){
   if(!alive)return;alive=false;cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',schedule);mq.removeEventListener?.('change',schedule);document.removeEventListener('keydown',menuKey);closeMenu(false,true);document.body.classList.remove('ink-home-active');
 }};
}
