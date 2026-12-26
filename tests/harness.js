// Shared harness: serves the working tree (or any git ref) and opens the real app in Chromium.
// Nothing here is loaded by the app. `ev` evaluates inside the app's own scope.
const http=require('http'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.wav':'audio/wav','.png':'image/png','.webmanifest':'application/manifest+json'};
const ref=process.env.PS16_REF; // e.g. PS16_REF=origin/v71 runs the same checks on the old build
const html=()=>{
 const src=ref?execFileSync('git',['show',ref+':index.html'],{cwd:root,maxBuffer:1e8}).toString():fs.readFileSync(path.join(root,'index.html'),'utf8');
 const at=src.lastIndexOf('/* ---------- boot ---------- */');
 return src.slice(0,at)+'window.__ev=s=>eval(s);\n'+src.slice(at);
};
async function open(opts={}){
 const server=http.createServer((q,r)=>{
  const p=decodeURIComponent(new URL(q.url,'http://x').pathname);
  if(p==='/'||p==='/index.html'){r.writeHead(200,{'content-type':'text/html'});return r.end(html())}
  const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);
 });
 await new Promise(d=>server.listen(0,'127.0.0.1',d));
 const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block',...opts});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 if(opts.init)await page.addInitScript(opts.init);
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>window.__ev&&__ev('bootReady'),null,{timeout:60000});
 const cdp=await context.newCDPSession(page);
 const ev=s=>page.evaluate(s=>window.__ev(s),s);
 const centre=async sel=>{const b=await page.locator(sel).boundingBox();if(!b)throw Error('not visible: '+sel);return{x:b.x+b.width/2,y:b.y+b.height/2}};
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
 const wait=ms=>page.waitForTimeout(ms);
 const tap=async(sel,ms=40)=>{const p=await centre(sel);await touch('touchStart',[p]);await wait(ms);await touch('touchEnd',[])};
 return{page,cdp,ev,centre,touch,tap,wait,errors,close:async()=>{await browser.close();server.close()}};
}
module.exports={open};
