// node tests/stability.js                      -> checks the working tree
// node tests/stability.js core | scratch       -> one half only
// PS16_REF=origin/v71 node tests/stability.js  -> same checks on the old build
const {open}=require('./harness');
const part=process.argv[2]||'all';
let failed=0;const ok=(name,pass,info='')=>{if(!pass)failed++;console.log((pass?'ok    ':'FAIL  ')+name+(info===''?'':'  ['+info+']'))};
const hide=v=>`__hid=${v};document.dispatchEvent(new Event('visibilitychange'))`;
const attempt=async(name,fn)=>{try{await fn()}catch(e){ok(name,false,String(e.message).split('\n')[0].slice(0,140))}};
async function deck(a){await a.tap('#bPads');await a.page.waitForFunction(()=>__ev('scrOn'),null,{timeout:8000});await a.wait(150)}
(async()=>{
 const a=await open(),{ev,tap,wait,page}=a;
 if(part!=='scratch'){
 // ---- STOP
 await attempt('STOP with a busy UI',async()=>{
  await ev(`(()=>{const d=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');Object.defineProperty($('lBpm'),'textContent',{configurable:true,get(){return d.get.call(this)},set(v){d.set.call(this,v);if(window.__slow&&!playing){window.__slow=0;const t=performance.now();while(performance.now()-t<200);}}})})()`);
  await ev('start()');await wait(200);await page.evaluate(()=>{window.__slow=1});await tap('#bPlay',60);await wait(500);
  ok('STOP stays stopped with a busy UI',!(await ev('playing')));await ev('stop()');
  await wait(200);await tap('#bPlay');await wait(200);ok('PLAY still starts after STOP',await ev('playing'));await tap('#bPlay');await wait(200);ok('quick STOP',!(await ev('playing')));
 });
 // ---- voices
 await attempt('cancelled voice',async()=>{
  const stops=JSON.parse(await ev(`(()=>{const v=play(0,ctx.currentTime+.3),real=v.s.stop.bind(v.s),n=[];v.s.stop=t=>{n.push(t);real(t)};v.cancelled=true;v.s.stop(ctx.currentTime);play(0,ctx.currentTime+.3);return JSON.stringify(n)})()`));
  ok('a cancelled note is never rescheduled',stops.length===1,stops.length);await ev('stop()');
 });
 await attempt('stall',async()=>{
  await ev('seq.click=false;start()');await wait(400);
  const n=await ev(`(()=>{const t=ctx.currentTime,b=performance.now();while(performance.now()-b<700);const c=cursor,seen=new Set(sounding);tick();return [...sounding].filter(v=>!seen.has(v)&&v.t<=ctx.currentTime+.003).length})()`);
  ok('no burst of late notes after a stalled UI',n<=3,n+' notes at once');await ev('stop()');
 });
 await attempt('stuck repeat',async()=>{
  await ev(`seq.rpt=true;ui();padEls[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:91,pointerType:'touch',isPrimary:true}))`);await wait(200);
  await ev(`document.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[]}))`);ok('lost release ends note repeat',!(await ev('rp.some(Boolean)')));await ev('stop();seq.rpt=false;ui()');
  await ev(`pads[9].mode='hold';selPad(9);$('bKeys').click();held[0]=5;hit(0);$('bKeys').click();held[0]=undefined;padUp(0)`);ok('key released after closing KEYS',await ev(`!liveV['k0']`));await ev('stop()');
 });
 // ---- iOS audio: allow resume() only where WebKit does
 await attempt('background',async()=>{
  await ev(`(()=>{const real=ctx.resume.bind(ctx),good=['touchend','pointerup','click','keydown'];ctx.resume=()=>good.includes(window.event?.type)?real():new Promise(()=>{});window.__hid=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hid})})()`);
  for(const ms of [25,60,150]){await ev(hide(true));await wait(400);const off=await ev('ctx.state');await ev(hide(false));await wait(900);
   await tap('#pads .pad:nth-child(1)',ms);await wait(500);ok('audio returns after background, '+ms+' ms tap',off==='suspended'&&await ev('ctx.state')==='running',await ev('ctx.state'));
   await tap('#pads .pad:nth-child(2)',200);await wait(300)}
  await ev('delete ctx.resume;stop()');
 });
 // ---- Sample display: hold still to zoom
 await attempt('hold to zoom',async()=>{
  await ev('openIn(0)');await wait(500);
  const box=await ev(`(()=>{const r=wv.getBoundingClientRect();return {l:r.left,w:r.width,y:r.top+r.height/2}})()`),at=x=>({x:box.l+x,y:box.y}),st=()=>ev(`({s:pads[0].s,e:pads[0].e,a:view.a,b:view.b,x:tToX(pads[0][markSel])})`);
  const o=await st(),same=v=>v.a===o.a&&v.b===o.b;
  for(const [name,x] of [['START',4],['END',box.w-4],['middle',box.w/2]]){
   const b=await st();await a.touch('touchStart',[at(x)]);await wait(700);const z=await st();
   ok('holding '+name+' zooms the display 8x',Math.abs((o.b-o.a)/(z.b-z.a)-8)<.1,(o.b-o.a)/(z.b-z.a));
   ok(name+' cut is in view and clear of the finger',z.x>30&&z.x<box.w-30&&Math.abs(z.x-x)>=Math.min(100,box.w*.3)-1,z.x+' '+x);
   const dir=x>box.w/2?-1:1;for(let k=1;k<=5;k++){await a.touch('touchMove',[at(x+dir*k*8)]);await wait(20)}const m=await st();
   ok(name+' slides finely and stays in place',Math.abs(Math.abs((m.s+m.e)-(z.s+z.e))-40/box.w*(z.b-z.a))<.001&&Math.abs(m.x-z.x)<1,[m.s-z.s,m.e-z.e,m.x-z.x]);
   await a.touch('touchEnd',[]);await wait(350);const f=await st();ok(name+' release zooms back out and keeps the cut',same(f)&&Math.abs(f.s-m.s)+Math.abs(f.e-m.e)<1e-9)}
  const b=await st();await a.touch('touchStart',[at(4)]);await wait(480);await a.touch('touchMove',[at(30)]);await ev('cancelTrim()');await a.touch('touchEnd',[]);await wait(300);const c=await st();
  ok('an interrupted hold restores view and cut',same(c)&&c.s===b.s&&c.e===b.e);
  await a.touch('touchStart',[at(box.w/2)]);await wait(520);await a.touch('touchStart',[at(box.w/2),at(box.w/2+60)]);await a.touch('touchMove',[at(box.w/2-40),at(box.w/2+100)]);await wait(60);await a.touch('touchEnd',[]);await wait(250);
  const q=await st();ok('pinch still works after a hold',q.b-q.a<o.b-o.a&&q.s===b.s&&q.e===b.e);
  // Two fingers like on a photo: any angle, anywhere on the display, one finger may go on scrolling.
  const lcd=await ev(`(()=>{const r=document.querySelector('#app>.lcd').getBoundingClientRect();return {t:r.top+8,b:r.bottom-8}})()`),two=(x1,y1,x2,y2)=>[{x:box.l+x1,y:y1,id:1},{x:box.l+x2,y:y2,id:2}];
  const pinch=async(name,from,to)=>{from=two(...from);await a.touch('touchStart',from.slice(0,1));await wait(30);await a.touch('touchStart',from);const t=two(...to),p=await st(),tm=await ev(`xToT(${(from[0].x+from[1].x)/2-box.l})`);let last=p.b-p.a,jump=0;
   for(let k=1;k<=10;k++){await a.touch('touchMove',from.map((f,i)=>({id:f.id,x:f.x+(t[i].x-f.x)*k/10,y:f.y+(t[i].y-f.y)*k/10})));await wait(16);const n=await st();jump=Math.max(jump,Math.abs(Math.log((n.b-n.a)/last)));last=n.b-n.a}
   const n=await st(),g=p=>Math.max(24,Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)),want=Math.min(o.b-o.a,(p.b-p.a)*g(from)/g(t)),tm2=await ev(`xToT(${(t[0].x+t[1].x)/2-box.l})`);
   ok('pinch '+name,Math.abs((n.b-n.a)/want-1)<.03&&jump<.7&&n.s===b.s&&n.e===b.e,(p.b-p.a)/(n.b-n.a));return{t,tm,tm2,n}};
  await ev('view={a:0,b:dur()};drawW()');const c0=box.w/2,y=box.y;
  const r=await pinch('spread zooms in',[c0-30,y,c0+30,y],[c0-120,y,c0+120,y]);ok('pinch keeps the point between the fingers',Math.abs(r.tm-r.tm2)<.002,r.tm+' '+r.tm2);
  await ev(`wv.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:[...ptrs.keys()][1],pointerType:'touch'}));0`);await wait(40);const h=await st();await a.touch('touchMove',[{...r.t[0],x:r.t[0].x+50},r.t[1]]);await wait(40);const h2=await st();
  ok('the finger left on the display scrolls',Math.abs(h2.a-h.a)>.01&&Math.abs((h2.b-h2.a)-(h.b-h.a))<1e-6&&h2.s===b.s,h.a+' '+h2.a);await a.touch('touchEnd',[]);await wait(250);const h3=await st();ok('letting go leaves zoom and cuts alone',h3.a===h2.a&&h3.b===h2.b&&h3.s===b.s&&h3.e===b.e);
  await pinch('together zooms out',[c0-120,y,c0+120,y],[c0-40,y,c0+40,y]);await a.touch('touchEnd',[]);await wait(60);
  await ev('view={a:0,b:dur()};drawW()');await pinch('at an angle, starting on the text',[c0-20,lcd.b,c0+20,lcd.t],[c0-60,lcd.b+60,c0+60,lcd.t-40]);await a.touch('touchEnd',[]);await wait(60);
  await ev('view={a:0,b:dur()};drawW()');await a.touch('touchStart',[{x:box.l+60,y:lcd.t}]);await wait(600);await a.touch('touchEnd',[]);await wait(250);const e=await st();ok('a touch on the text moves nothing',same(e)&&e.s===b.s&&e.e===b.e);
 });
 await ev('closeEd();stop();undo.length=redo.length=0');
 // ---- SHIFT + pad mutes
 await attempt('SHIFT mutes pads',async()=>{
  const P=n=>'#pads .pad:nth-child('+n+')',ix=n=>ev(`G(padEls.indexOf(document.querySelector('${P(n)}')))`),one=await ix(1),two=await ix(2),muted=i=>ev(`!!pads[${i}].mute`),n0=await ev('seq.events.length');
  await tap('#bRec');await wait(100);if(!await ev('playing'))await tap('#bPlay');await wait(300);const rec=await ev('rec&&playing');
  await tap('#bShift');await wait(60);const n1=await ev('seq.events.length');await tap(P(1));await wait(60);await tap(P(2));await wait(60);
  ok('while recording, SHIFT then pads mutes each one',rec&&await muted(one)&&await muted(two)&&await ev('rec&&playing'),rec);
  ok('muting records no hits and opens nothing',await ev('seq.events.length')===n1&&!await ev('ein'));
  await wait(1500);ok('a muted pad stays silent in the beat',await ev(`![...sounding].some(v=>v.pad===${one}&&!v.done&&!v.cancelled)`));
  await tap(P(1));await wait(60);ok('a second tap turns it back on',!await muted(one));
  await tap('#bShift');await wait(60);const c1=await a.centre(P(1));await a.touch('touchStart',[c1]);await wait(50);const live=await ev(`!!liveV[padEls.indexOf(document.querySelector('${P(1)}'))]`);await a.touch('touchEnd',[]);await wait(40);ok('after SHIFT the pads play again',live&&!await muted(one)&&!await ev('shiftOn()'));
  const c=await a.centre('#bShift'),d=await a.centre(P(2));await a.touch('touchStart',[{...c,id:1}]);await wait(40);await a.touch('touchStart',[{...c,id:1},{...d,id:2}]);await wait(40);await a.touch('touchEnd',[]);await wait(80);
  ok('holding SHIFT works too and does not stick',!await muted(two)&&!await ev('shiftOn()'),await muted(two)+' '+await ev('shiftOn()'));
  await ev('stop();rec=false;ui();undo.length=redo.length=0')});
 // ---- Recording by holding an empty pad (Chromium's test microphone beeps)
 await attempt('hold a pad to record',async()=>{
  await ev('setGrpRaw(7);ui()');await wait(200);const pad='#pads .pad:nth-child(6)',c=await a.centre(pad),i=await ev('G([...document.querySelectorAll("#pads .pad")].indexOf(document.querySelector("'+pad+'")))');
  const slot=await ev(`(()=>{const k=padEls.indexOf(document.querySelector('${pad}'));return k<0?null:G(k)})()`)??i;
  ok('the pad starts empty',await ev(`!pads[${slot}]`));await a.touch('touchStart',[c]);await wait(2600);await a.touch('touchEnd',[]);
  await page.waitForFunction(k=>__ev('pads['+k+']&&!quick'),slot,{timeout:6000});await wait(200);
  await a.touch('touchStart',[c]);await wait(150);const on=await ev(`!!voices[${slot}]`);await a.touch('touchEnd',[]);await wait(150);
  ok('a held recording plays while pressed and stops on release',on&&await ev(`!voices[${slot}]||[...sounding].every(v=>v.pad!==${slot}||v.done||v.cancelled||v.rel||v.end<=ctx.currentTime+.05)`),on+' '+await ev(`pads[${slot}].mode+' '+pads[${slot}].e`));
 });
 await ev('stop();setGrpRaw(0);ui();undo.length=redo.length=0');
 // ---- Beat
 await attempt('beat view',async()=>{await tap('#bStep');await wait(200)});
 await attempt('stale gesture',async()=>{
  await ev(`$('sqSty').children[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:77,pointerType:'touch',isPrimary:true}))`);await wait(80);
  await tap('#sqSty [data-s=dub]');await wait(250);ok('presets work after a lost release',await ev('sqStyle')==='dub'&&await ev('playing'));await ev('cancelGenreGesture()');
 });
 await attempt('preset with pending MOVE STEP',async()=>{
  await ev(`stop();movingStep=true;moveSource={i:0,c:0};runStyle('boom')`);ok('preset with pending MOVE STEP',await ev('playing'));});
 await ev('moveSource=null;movingStep=false;stop();undo.length=redo.length=0');
 await attempt('STOP in a scrolled BEAT',async()=>{
  await ev(`stop();gridWindow(0,32);renderSq()`);const y=[],bad=[];
  for(const at of [0,.5,1]){
   await ev(`runStyle('boom')`);await ev(`sqList.scrollTop=${at}*(sqList.scrollHeight-sqList.clientHeight)`);await wait(350);
   y.push(await ev(`$('sqPlay').getBoundingClientRect().top`));await tap('#sqPlay');await wait(80);if(await ev('playing'))bad.push(at)}
  ok('STOP works however far BEAT is scrolled',!bad.length&&new Set(y).size===1,bad+' '+y);
  ok('BEAT header is outside the scrolling list',await ev(`$('sq').scrollHeight<=$('sq').clientHeight&&!sqList.contains($('sqPlay'))`));
  await ev(`document.body.scrollTop=60;document.documentElement.scrollTop=60;document.body.style.height='150%';document.body.style.overflow='visible';scrollTo(0,60)`);await wait(200);
  ok('a shifted page goes back by itself',await ev('scrollY===0&&document.body.scrollTop===0'));await ev(`document.body.style.height=document.body.style.overflow='';sqList.scrollTop=0;gridWindow(0,8);renderSq()`);
 });
 await attempt('a style replaces all drums',async()=>{
  const r=JSON.parse(await ev(`(()=>{stop();const own=seq.events,g=pads.slice(0,16).map((p,i)=>p?i:-1).filter(i=>i>=0),drums=g.filter(i=>roleOf(i)),rest=g.filter(i=>!roleOf(i));
   const sn=drums.filter(i=>roleOf(i)==='SNARE');seq.events=g.map(i=>({p:i,b:.125}));runStyle('boom',1);
   const left=seq.events.filter(e=>e.b===.125).map(e=>e.p),quiet=seq.events.filter(e=>e.p===sn[0]&&(e.v??1)<.5).length,ghosts=seq.events.filter(e=>e.p===sn[1]).length;doUndo();const back=seq.events.length===g.length;stop();seq.events=own;
   return JSON.stringify({two:sn.length,left,rest,quiet,ghosts,back})})()`));
  ok('no old drum hits stay under a new style',r.left.join()===r.rest.join(),r.left+' | '+r.rest);ok('quiet snare hits use the second snare',r.two<2||r.quiet===0&&r.ghosts>0,JSON.stringify(r));ok('UNDO brings the old drums back',r.back)});
 await attempt('DUBSTEP plays the kit bass',async()=>{
  const r=JSON.parse(await ev(`(()=>{stop();const own=seq.events,auto=seq.auto,bars=seq.bars,free=pads.slice(0,16).map((p,i)=>p&&!roleOf(i)?i:-1).filter(i=>i>=0).slice(0,3),old=free.map(i=>pads[i].name);
   free.forEach((i,k)=>pads[i].name=['GROWL','WOBBLE 1/8','BASS DROP'][k]);seq.events=[];seq.auto=[];seq.bars=2;
   const part=()=>JSON.stringify(seq.events.filter(e=>!roleOf(e.p)).map(e=>[pads[e.p].name,e.b,e.d]));
   runStyle('step',1);const one=part();runStyle('step',2);const two=part();setBars(4);runStyle('step',1);const four=part();setBars(2);
   seq.events=[{p:free[0],b:1.25}];runStyle('step',3);const mine=part();doUndo();
   stop();free.forEach((i,k)=>pads[i].name=old[k]);seq.events=own;seq.auto=auto;seq.bars=bars;return JSON.stringify({one,two,four,mine})})()`));
  ok('the style adds growl, wobble and drop',/GROWL/.test(r.one)&&/WOBBLE/.test(r.one)&&/DROP/.test(r.one),r.one);ok('another variation, another bass line',r.two!==r.one&&/GROWL/.test(r.two));
  ok('longer beats get bass to the end',JSON.parse(r.four).some(e=>e[1]>=8),r.four);ok('a bass line the user made stays',r.mine==='[["GROWL",1.25,null]]',r.mine)});
 await ev('undo.length=redo.length=0');
 await attempt('two fingers zoom the steps',async()=>{
  await ev(`stop();gridWindow(0,16);sqList.scrollTop=0;renderSq();undo.length=0`);
  const g=await ev(`(()=>{const r=$('sqScale').getBoundingClientRect(),y=i=>{const b=sqG.children[i].querySelector('.sc').getBoundingClientRect();return b.top+b.height/2};return{l:r.left,w:r.width,y1:y(3),y2:y(5)}})()`);
  const P=(id,f,y)=>({id,x:g.l+g.w*f,y}),win=()=>ev('({a:gridStart,n:gridCount})'),snap=()=>ev('undoSnap()'),clean=await snap();
  const pinch=async(f,t)=>{await a.touch('touchStart',[P(1,f[0],g.y1)]);await wait(40);await a.touch('touchStart',[P(1,f[0],g.y1),P(2,f[1],g.y2)]);
   for(let k=1;k<=8;k++){const m=i=>f[i]+(t[i]-f[i])*k/8;await a.touch('touchMove',[P(1,m(0),g.y1),P(2,m(1),g.y2)]);await wait(20)}const r=await win();await a.touch('touchEnd',[]);await wait(60);return r};
  let w=await pinch([.4,.6],[.1,.9]);ok('spreading two fingers zooms in',w.n>=4&&w.n<=6,JSON.stringify(w));ok('around the point between them',Math.abs(w.a+w.n/2-8)<=1,JSON.stringify(w));
  w=await pinch([.1,.9],[.42,.58]);ok('pinching zooms out',w.n>14,JSON.stringify(w));
  w=await pinch([.02,.98],[.44,.56]);ok('all the way to every bar',w.n===await ev('seq.bars*16'),JSON.stringify(w));
  ok('zooming draws nothing and adds no UNDO',await snap()===clean&&await ev('undo.length===0&&!paint'));
  await ev('gridWindow(0,8);renderSq()');const free=await ev(`[...sqG.children[7].querySelectorAll('b')].filter(b=>!b.classList.contains('on')).slice(0,2).map(b=>{const r=b.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})`),n0=await ev('seq.events.length');
  await a.touch('touchStart',[{...free[0],id:1}]);await wait(60);await a.touch('touchEnd',[]);await wait(60);ok('one finger still draws a step',await ev('seq.events.length')===n0+1);
  await a.touch('touchStart',[{...free[1],id:1}]);await wait(30);await a.touch('touchStart',[{...free[1],id:1},{x:free[1].x+60,y:free[1].y,id:2}]);await wait(60);await a.touch('touchEnd',[]);await wait(60);ok('a second finger that stays put takes nothing back',await ev('seq.events.length')===n0+2);
  const said=await ev(`$('sqPlay').textContent`);await ev('stop()');await wait(250);await tap('#sqPlay');await wait(300);const was=await ev('playing');w=await pinch([.4,.6],[.2,.8]);ok('works while playing',was&&await ev('playing'),said+' '+was+JSON.stringify(w));await tap('#sqPlay');await wait(80);ok('and STOP works right after',!await ev('playing'));
  await ev('gridWindow(0,8);renderSq();stop()')});
 await ev('undo.length=redo.length=0');
 await attempt('undo',async()=>{
  await ev(`runStyle('boom',1)`);const one=await ev('undoSnap(true)');await ev(`runStyle('dub',3)`);const two=await ev('undoSnap(true)');
  for(let k=0;k<3;k++){await tap('#sqSty [data-s=dub]');await wait(80)}
  await tap('#sqUndo');await wait(120);ok('one UNDO reverts the preset',await ev('undoSnap(true)')===one);
  ok('UNDO restores the preset name',await ev('sqStyle')==='boom',await ev('$("sqVariantLabel").textContent'));
  await tap('#sqRedo');await wait(120);ok('REDO brings it back',await ev('undoSnap(true)')===two&&await ev('sqStyle')==='dub');
  const steps=[];for(let k=0;k<3;k++){steps.push(await ev('undoSnap()'));await tap('#sqG .sr:nth-child(1) b[data-c="'+(1+2*k)+'"]');await wait(80)}
  let good=true;for(let k=2;k>=0;k--){await tap('#sqUndo');await wait(80);good=good&&await ev(`sameSnap(${JSON.stringify(steps[k])},undoSnap())`).catch(async()=>steps[k]===await ev('undoSnap()'))}ok('step edits undo one by one while playing',good);
  await ev('seq.click=true');await wait(300);const clicks=await ev(`(()=>{commitUndo(undoSnap());seq.events=seq.events.slice(1);const n=[];const o=OscillatorNode.prototype.start;doUndo();return [...ticks].length})()`);
  ok('metronome not doubled by UNDO',clicks<=1,clicks);await ev('seq.click=false;stop()');
  await ev(`undo.length=redo.length=0;$('bRec').click();0`);await wait(150);await ev('hit(3);padUp(3)');await ev('doUndo()');const mid=await ev('undoSnap()');await wait(60);await ev('hit(4);padUp(4)');await ev('doUndo()');
  ok('UNDO inside a recording keeps working',await ev('undoSnap()')===mid);await ev('stop();$("sqX").click()');
 });
 }
 // ---- Scratch
 if(part!=='core'){
 const plays=()=>ev(`(()=>{if(!window.__c){window.__c={n:0};const o=play;play=function(...x){window.__c.n++;return o(...x)}}return window.__c.n})()`);
 const usable=async name=>{await wait(350);const r=[];if(await ev('scrOn||ein'))r.push('still in deck');else{
  const n=await plays();await tap('#pads .pad:nth-child(1)');await wait(50);if(await plays()<=n)r.push('pad');await ev('stop()');await wait(100);
  await tap('#bPlay');await wait(120);if(!await ev('playing'))r.push('play');await tap('#bPlay');await wait(120);if(await ev('playing'))r.push('stop');
  await tap('#bMix');await wait(60);if(!await ev('mixOn'))r.push('mix');await tap('#bBack');await wait(60);
  await tap('#bStep');await wait(80);if(await ev(`$('sq').hidden`))r.push('beat');await tap('#sqX');await wait(60)}ok('controls work after Scratch: '+name,!r.length,r.join(', '))};
 for(const [name,sel] of [['plain',null],['finger on vinyl','#vin'],['finger on fader','#sFader'],['finger on CUT','#sCut']])await attempt(name,async()=>{
  await deck(a);if(sel){const f={...await a.centre(sel),id:1},d={...await a.centre('#sDone'),id:2};await a.touch('touchStart',[f]);await wait(60);await a.touch('touchStart',[f,d]);await wait(40);await a.touch('touchEnd',[f]);await wait(60);await a.touch('touchEnd',[])}else await tap('#sDone');await usable(name)});
 await attempt('rotation',async()=>{await deck(a);await page.setViewportSize({width:844,height:390});await wait(300);await tap('#sDone');await page.setViewportSize({width:390,height:844});await wait(200);await usable('rotated in the deck')});
 await attempt('take',async()=>{await deck(a);await tap('#sTake');await wait(300);await tap('#sDone');await usable('while recording a take')});
 await attempt('pointercancel',async()=>{await deck(a);await ev(`(()=>{const b=$('sDone'),r=b.getBoundingClientRect(),o={clientX:r.x+9,clientY:r.y+9},T=new Touch({identifier:5,target:b,...o}),f=(C,t,x)=>b.dispatchEvent(new C(t,{bubbles:true,cancelable:true,...o,...x}));f(PointerEvent,'pointerdown',{pointerId:50});f(TouchEvent,'touchstart',{changedTouches:[T],touches:[T]});f(PointerEvent,'pointercancel',{pointerId:50});f(TouchEvent,'touchend',{changedTouches:[T],touches:[]})})()`);await usable('pointer cancelled on DONE');await ev('scrOn&&leaveDeck()')});
 await attempt('cancel load',async()=>{await wait(200);await ev('quickScratch();stop();0');await wait(800);await usable('STOP while loading');await ev('ein&&closeEd()')});
 }
 ok('Smart Bassline is not offered',!(await page.locator('#sqSmartBass').isVisible())&&await ev(`(()=>{$('sqSmartBass').onclick();const o=sbDialog.open;if(o)sbDialog.close();return !o})()`));
 ok('no script errors',!a.errors.length,a.errors.join(' | ').slice(0,200));
 await a.close();console.log(failed?failed+' FAILED':'ALL PASSED');process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
