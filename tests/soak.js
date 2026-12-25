// node tests/soak.js [iphone|iphone-land|ipad|ipad-land] [seconds]
// Random real touches over the main screens. After every STOP the output must be silent.
const {open}=require('./harness');
const V={iphone:[390,844],'iphone-land':[844,390],ipad:[820,1180],'ipad-land':[1180,820]};
const name=process.argv[2]||'iphone',secs=+process.argv[3]||40,[width,height]=V[name];
let seed=+process.env.SEED||7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)];
(async()=>{
 const a=await open({viewport:{width,height}}),{ev,tap,wait,page}=a,problems=[],count={};
 await a.cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
 await ev(`(()=>{const n=ctx.createAnalyser();n.fftSize=2048;outputGate.connect(n);const b=new Float32Array(2048);window.__peak=()=>{n.getFloatTimeDomainData(b);return Math.max(...b.map(Math.abs))};
  window.__gap=0;let last=0;const f=t=>{if(last)window.__gap=Math.max(window.__gap,t-last);last=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
 const vis=async s=>await page.locator(s).first().isVisible(),t=async(s,ms=35)=>{if(await vis(s)){await tap(s,ms);return true}return false};
 const stopCheck=async(btn,where)=>{if(!(await ev('transportActive()')))return;await tap(btn);await wait(260);const p=await ev('__peak()'),on=await ev('playing||sounding.size>0');if(on||p>.0005)problems.push('STOP '+where+' active='+on+' peak='+p.toFixed(4))};
 const acts={
  presets:async()=>{await t('#bStep');await wait(60);for(let k=0;k<4;k++){const id=pick(['boom','dub','step','jungle','dnb','reggae','jazz','trap','house']);if(!await vis('#sqSty')&&await vis('#sqTools'))await tap('#sqTools');await wait(60);await ev(`(()=>{const r=$('sqSty'),b=r.querySelector('[data-s=${id}]');r.scrollLeft=b.offsetLeft-r.offsetLeft-r.clientWidth/2+b.offsetWidth/2})()`);await wait(90);
    const box=await page.locator(`#sqSty [data-s=${id}]`).boundingBox();if(!box)continue;await tap(`#sqSty [data-s=${id}]`);await wait(110);if(await ev('sqStyle')!==id)problems.push('preset ignored '+id);if(!await ev('playing'))problems.push('preset silent '+id)}
   for(let k=0;k<2;k++)await ev('doUndo()');await stopCheck('#sqPlay','beat');await ev(`sqOptions(false)`);await tap('#sqX');await wait(60)},
  pads:async()=>{for(let k=0;k<5;k++){await tap(`#pads .pad:nth-child(${1+Math.floor(R()*8)})`,20+R()*90);await wait(30)}},
  play:async()=>{if(!await ev('transportActive()'))await tap('#bPlay');await wait(200+R()*300);await stopCheck('#bPlay','main')},
  scratch:async()=>{await ev('selPad(G(0))');await tap('#bPads');await page.waitForFunction(()=>__ev('scrOn'),null,{timeout:8000});await tap('#sMot');const p=await a.centre('#vin');await a.touch('touchStart',[p]);for(let k=0;k<12;k++){p.y+=Math.sin(k)*14;p.x+=Math.cos(k)*9;await a.touch('touchMove',[p])}await a.touch('touchEnd',[]);await tap('#sDone');await wait(200);if(await ev('scrOn||ein||document.body.classList.contains("scr")'))problems.push('deck still open')},
  mix:async()=>{await tap('#bMix');await wait(50);await tap('#pads .pad:nth-child(2)');await tap('#mxQuickDone');await wait(50)},
  background:async()=>{await ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))`);await wait(120);await ev(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))`);await wait(500);if(await ev('ctx.state')!=='running')problems.push('audio '+await ev('ctx.state'))}
 };
 const end=Date.now()+secs*1000;
 while(Date.now()<end&&problems.length<8){const k=pick(Object.keys(acts));count[k]=(count[k]||0)+1;try{await acts[k]()}catch(e){problems.push(k+': '+String(e.message).split('\n')[0]);await ev(`stop();if(scrOn||ein)closeEd();if(!$('sq').hidden)$('sqX').click();if(mixOn)$('bMix').click()`)}}
 await ev('stop()');await wait(300);
 console.log(name,JSON.stringify(count),'longest frame gap',Math.round(await ev('__gap')),'ms, voices left',await ev('sounding.size'),'| problems:',problems.length?problems:'none','| script errors:',a.errors.length?[...new Set(a.errors)]:'none');
 await a.close();process.exit(problems.length||a.errors.length?1:0)
})().catch(e=>{console.error(e);process.exit(1)});
