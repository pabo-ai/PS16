// Records what leaves the app, sample by sample, and checks nothing goes above full scale.
// Usage: node tests/loudness.js   (PS16_REF=<git ref> measures an older build)
const {open}=require('./harness.js');
const tapSrc=`registerProcessor('t-peak',class extends AudioWorkletProcessor{constructor(){super();this.z();this.port.onmessage=()=>{this.port.postMessage({p:this.p,o:this.o,n:this.n,e:this.e});this.z()}}
 z(){this.p=0;this.o=0;this.n=0;this.e=0}
 process(i){for(const c of i[0])for(const v of c){const a=Math.abs(v);if(a>this.p)this.p=a;if(a>1)this.o++;this.e+=v*v;this.n++}return true}})`;
async function run(name,opts){
 const a=await open(opts),{ev,wait}=a,out=[];
 await a.tap('#bPlay');await wait(400);await a.tap('#bPlay');await wait(300);
 await ev(`(async()=>{await ctx.audioWorklet?.addModule;const add=window.__add||(m=>ctx.audioWorklet.addModule(m));await add('data:text/javascript,'+encodeURIComponent(${JSON.stringify(tapSrc)}));const n=new AudioWorkletNode(ctx,'t-peak',{numberOfOutputs:0});outputGate.connect(n);window.__take=()=>new Promise(r=>{n.port.onmessage=e=>r(e.data);n.port.postMessage(0)})})()`);
 const measure=async(label,setup,ms=5600)=>{await ev(setup);await ev('__take()');await ev("$('bPlay').click()");await wait(ms);const r=await ev('__take()');await ev('stop()');await wait(250);
  const db=x=>(20*Math.log10(x)).toFixed(2),ok=r.p<=1;out.push(ok);console.log(`${ok?'ok   ':'FAIL '} ${name}: ${label}: peak ${r.p.toFixed(3)} (${db(r.p)} dBFS), samples over ${r.o}, rms ${db(Math.sqrt(r.e/Math.max(1,r.n)))} dB`)};
 await measure('beat, metronome off','seq.click=false');
 await measure('beat, metronome 70%',"seq.click=true;seq.mvol=70;seq.msnd='click'");
 for(const s of ['click','wood','beep'])await measure('loud beat, metronome 100% '+s,`pads.forEach(p=>p&&(p.vol=1));seq.click=true;seq.mvol=100;seq.msnd='${s}'`,3000);
 if(a.errors.length){out.push(false);console.log('FAIL  script errors',a.errors)}
 await a.close();return out.every(Boolean)
}
(async()=>{const r=await Promise.all([run('limiter',{}),
 run('fallback limiter',{init:()=>{const o=AudioWorklet.prototype.addModule;window.__add=u=>o.call(__ev('ctx').audioWorklet,u);AudioWorklet.prototype.addModule=function(){return Promise.reject(Error('off'))}}})]);
 console.log(r.every(Boolean)?'ALL PASSED':'SOME FAILED');process.exit(r.every(Boolean)?0:1)})();
