async function zipEntries(f){const n=f.size,tail=new DataView(await f.slice(Math.max(0,n-66000)).arrayBuffer());let e=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50){e=i;break}
 if(e<0)throw new Error('not a zip file');
 let cnt=tail.getUint16(e+10,true),cdSize=tail.getUint32(e+12,true),cdOff=tail.getUint32(e+16,true);const base=Math.max(0,n-66000);
 if(cdOff===0xffffffff||cnt===0xffff){const l=e-20;if(l>=0&&tail.getUint32(l,true)===0x07064b50){const z=Number(tail.getBigUint64(l+8,true));const zv=new DataView(await f.slice(z,z+56).arrayBuffer());cnt=Number(zv.getBigUint64(32,true));cdSize=Number(zv.getBigUint64(40,true));cdOff=Number(zv.getBigUint64(48,true))}}
 if(cnt>100000||cdSize>48000000||cdOff+cdSize>n)throw Error("Directory too large");
 const cd=new DataView(await f.slice(cdOff,cdOff+cdSize).arrayBuffer()),out=[],td=new TextDecoder('utf-8');let p=0;
 for(let k=0;k<cnt&&p+46<=cd.byteLength;k++){if(cd.getUint32(p,true)!==0x02014b50)break;
  const meth=cd.getUint16(p+10,true);let cs=cd.getUint32(p+20,true),us=cd.getUint32(p+24,true);const nl=cd.getUint16(p+28,true),xl=cd.getUint16(p+30,true),cl=cd.getUint16(p+32,true);let lo=cd.getUint32(p+42,true);
  const name=td.decode(new Uint8Array(cd.buffer,cd.byteOffset+p+46,nl));
  let x=p+46+nl;const xe=x+xl;while(x+4<=xe){const id=cd.getUint16(x,true),sz=cd.getUint16(x+2,true);if(id===1){let q=x+4;if(us===0xffffffff){us=Number(cd.getBigUint64(q,true));q+=8}if(cs===0xffffffff){cs=Number(cd.getBigUint64(q,true));q+=8}if(lo===0xffffffff){lo=Number(cd.getBigUint64(q,true))}}x+=4+sz}
  out.push({crc:cd.getUint32(p+16,true),flags:cd.getUint16(p+8,true),name,meth,cs,us,lo});p+=46+nl+xl+cl}
 return out}
const fftC={};
function fftPlan(n){if(fftC[n])return fftC[n];const lg=Math.round(Math.log2(n)),rev=new Uint32Array(n);for(let i=0;i<n;i++){let r=0,x=i;for(let b=0;b<lg;b++){r=(r<<1)|(x&1);x>>=1}rev[i]=r}
 const cs=new Float64Array(n/2),sn=new Float64Array(n/2);for(let i=0;i<n/2;i++){cs[i]=Math.cos(2*Math.PI*i/n);sn[i]=Math.sin(2*Math.PI*i/n)}
 const w=new Float64Array(n);for(let i=0;i<n;i++)w[i]=.5-.5*Math.cos(2*Math.PI*i/n);return fftC[n]={n,rev,cs,sn,w}}
function fft(P,re,im,inv){const{n,rev,cs,sn}=P;for(let i=0;i<n;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
 const sg=inv?1:-1;for(let sz=2;sz<=n;sz<<=1){const h=sz>>1,st=n/sz;for(let i=0;i<n;i+=sz){for(let k=0,q=0;k<h;k++,q+=st){const wr=cs[q],wi=sg*sn[q],a=i+k,b=a+h,xr=re[b]*wr-im[b]*wi,xi=re[b]*wi+im[b]*wr;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}}}
const maxBytes=96*1024*1024;
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let b=0;b<8;b++)i=i&1?(i>>>1)^0xedb88320:i>>>1;return i});
async function zipRead(file,en){
 if(en.us>maxBytes||en.flags&1||![0,8].includes(en.meth))throw Error('Unsupported ZIP entry');
 const h=new DataView(await file.slice(en.lo,en.lo+30).arrayBuffer());
 if(h.getUint32(0,true)!==0x04034b50)throw Error('ZIP header');
 const st=en.lo+30+h.getUint16(26,true)+h.getUint16(28,true);
 let stream=file.slice(st,st+en.cs).stream();
 if(en.meth)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
 const data=new Uint8Array(en.us),reader=stream.getReader();let pos=0,crc=-1;
 try{for(;;){
  const {done,value}=await reader.read();if(done)break;
  data.set(value,pos);pos+=value.length;
  for(let i=0;i<value.length;i++)crc=crcTable[(crc^value[i])&255]^(crc>>>8)
 }}finally{await reader.cancel().catch(()=>{})}
 if(pos!==en.us||(~crc>>>0)!==en.crc)throw Error('Damaged ZIP');
 return data.buffer
}
async function readItem({file,entry,buf}){
 if((file?.size>maxBytes&&!entry)||buf?.byteLength>maxBytes)throw Error('96 MB limit');
 const data=buf||(entry?await zipRead(file,entry):await file.arrayBuffer());
 if(!data.byteLength)throw Error('Empty');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
 return {data,hash}
}
self.onmessage=async({data:m})=>{
 try{
  const result=m.job==='aiff'?aiff(m.buf):m.job==='zip'?await zipEntries(m.file):m.job==='analyse'?analyse(m.samples,m.rate,m.duration):m.job==='pitch'?pitch(m):await readItem(m);
  self.postMessage({id:m.id,result},result.data?[result.data]:result.channels?.map(x=>x.buffer)||[])
 }catch(e){self.postMessage({id:m.id,error:e.message})}
}
function aiff(buf){
 const d=new DataView(buf),tag=i=>String.fromCharCode(...new Uint8Array(buf,i,4));
 if(!['AIFF','AIFC'].includes(tag(8)))return {data:buf};
 let channels,frames,bits,sr,start,end,little=false;
 for(let i=12;i+8<=buf.byteLength;){
  const n=d.getUint32(i+4),p=i+8;
  if(p+n>buf.byteLength)throw Error('Incomplete AIFF');
  if(tag(i)==='COMM'&&n>=18){
   channels=d.getUint16(p);frames=d.getUint32(p+2);bits=d.getUint16(p+6);
   sr=Math.round(Number(d.getBigUint64(p+10))*2**(d.getUint16(p+8)-16383-63));
   if(tag(8)==='AIFC'){
    const fmt=tag(p+18);if(!['NONE','twos','sowt'].includes(fmt))return {data:buf};little=fmt==='sowt'
   }
  }
  if(tag(i)==='SSND'&&n>=8){start=p+8+d.getUint32(p);end=p+n}
  i=p+n+(n&1)
 }
 const width=bits/8,len=frames*channels*width;
 if(!start||!channels||channels>8||![1,2,3,4].includes(width)||!sr||sr>384000||!len||start+len>end||len>maxBytes)throw Error('Invalid AIFF');
 const data=new ArrayBuffer(44+len),w=new DataView(data),out=new Uint8Array(data),src=new Uint8Array(buf,start,len);
 w.setUint32(0,0x52494646);w.setUint32(4,len+36,true);w.setUint32(8,0x57415645);w.setUint32(12,0x666d7420);w.setUint32(16,16,true);
 w.setUint16(20,1,true);w.setUint16(22,channels,true);w.setUint32(24,sr,true);w.setUint32(28,sr*channels*width,true);
 w.setUint16(32,channels*width,true);w.setUint16(34,bits,true);w.setUint32(36,0x64617461);w.setUint32(40,len,true);
 for(let i=0;i<len;i+=width)for(let j=0;j<width;j++)out[44+i+j]=src[i+(little?j:width-1-j)]^(bits===8?128:0);
 return {data}
}
// Phase-align overlapping grains on channel 1. Use the same offset for stereo.
function pitch({channels,sr,st}){
 const n=channels[0].length,r=2**(st/12),hop=Math.min(Math.round(sr*.024),Math.max(16,n>>3)),out=channels.map(()=>new Float32Array(n)),sum=new Float32Array(n);
 for(let pos=0;pos<n+hop;pos+=hop){
  const limit=Math.max(0,Math.floor(n-2*hop*r-2)),base=Math.min(limit,Math.max(0,Math.round(pos-hop*r)));
  let start=base,score=-Infinity;
  if(pos&&pos<n)for(let j=Math.max(0,base-(hop>>1));j<=Math.min(limit,base+(hop>>1));j+=2){
   let a=0,b=1e-12,c=1e-12;
   for(let k=0;k<hop;k+=12){const x=channels[0][j+Math.floor(k*r)],y=out[0][pos-hop+k];a+=x*y;b+=x*x;c+=y*y}
   const sim=a/Math.sqrt(b*c)-.08*Math.abs(j-base)/hop;
   if(sim>score){score=sim;start=j}
  }
  for(let j=0;j<2*hop;j++){
   const i=pos-hop+j;if(i<0||i>=n)continue;
   const t=start+j*r,k=Math.floor(t),w=.5-.5*Math.cos(Math.PI*j/hop);
   if(k+1>=n)continue;
   sum[i]+=w;
   for(let c=0;c<channels.length;c++)out[c][i]+=w*(channels[c][k]+(channels[c][k+1]-channels[c][k])*(t-k))
  }
 }
 for(const a of out)for(let i=0;i<n;i++)a[i]/=sum[i]||1;
 return {channels:out}
}
function tempo(x,sr){
 const hop=Math.round(sr*.01),on=[];let prev=0,peak=0;
 for(let j=0;j+hop<=x.length;j+=hop){
  let e=0;for(let i=j;i<j+hop;i++)e+=x[i]*x[i];
  e=Math.sqrt(e);on.push(Math.max(0,e-prev));prev=e;peak=Math.max(peak,on.at(-1))
 }
 if(!peak||on.filter(v=>v>peak*.27).length<3)return null;
 let best=.30,bpm=null;
 for(let lag=30;lag<=104;lag++){
  let dot=0,norm=0;
  for(let i=lag;i<on.length;i++){
   const p=Math.max(on[i-lag],.86*(on[i-lag+1]||0),.86*(on[i-lag-1]||0));
   dot+=on[i]*p;norm+=on[i]*on[i]
  }
  const score=dot/(norm+1e-9);
  if(score>best){best=score;bpm=Math.round(6000/lag)}
 }
 return bpm
}
function analyse(x,sr,duration){
 const wave=new Uint8Array(160),spectrum=Array(7).fill(0),chroma=Array(12).fill(0);
 let sum=0,pk=0,clip=0,attack=0,first=0;
 for(let i=0;i<x.length;i++){const v=Math.abs(x[i]);sum+=v*v;if(v>pk){pk=v;attack=i}if(v>.99)clip++}
 while(first<x.length&&Math.abs(x[first])<pk*.035)first++;
 for(let i=0;i<x.length;i++){const j=Math.floor(i*160/x.length);wave[j]=Math.max(wave[j],Math.round(255*Math.abs(x[i])/(pk||1)))}
 const crest=pk/(Math.sqrt(sum/x.length)||1),n=8192,P=fftPlan(n),re=new Float64Array(n),im=new Float64Array(n),mag=new Float64Array(n/2);
 let total=1e-12,centroid=0,tonal=0;
 const hop=Math.max(n/2,Math.ceil(x.length/64));
 for(let offset=Math.max(0,first-1024);offset<x.length;offset+=hop){
  re.fill(0);im.fill(0);
  const len=Math.min(n,x.length-offset);if(len<120)break;
  for(let j=0;j<len;j++)re[j]=x[j+offset]*P.w[Math.floor(j*n/len)];
  fft(P,re,im,false);
  for(let j=1;j<n/2;j++){
   const hz=j*sr/n,p=mag[j]=re[j]*re[j]+im[j]*im[j];
   spectrum[hz<110?0:hz<260?1:hz<580?2:hz<1200?3:hz<2800?4:hz<6000?5:6]+=p;
   total+=p;centroid+=hz*p
  }
  for(let j=2;j<n/2-1&&j*sr/n<2100;j++){
   const a=mag[j-1],b=mag[j],c=mag[j+1];if(b<=a||b<=c||b<1e-9)continue;
   const hz=(j+.5*Math.log(a/c)/(Math.log(a*c/(b*b))||1))*sr/n;if(!Number.isFinite(hz)||hz<32)continue;
   const note=Math.round(69+12*Math.log2(hz/440));chroma[note%12]+=b;tonal+=b
  }
 }
 centroid/=total;spectrum.forEach((v,i)=>spectrum[i]=v/total);
 let key=null;
 if(tonal/total>.26&&duration>.08&&pk>.0001){
  const root=chroma.indexOf(Math.max(...chroma));
  if(chroma[root]/tonal>.68)key=root;
  else{
   const guesses=[];
   for(let i=0;i<12;i++)for(const third of [3,4]){
    const [a,b,c]=[0,third,7].map(j=>chroma[(i+j)%12]/tonal);
    if(Math.min(a,b,c)>.065)guesses.push({k:i+(third===3?24:12),score:a+b+c})
   }
   guesses.sort((a,b)=>b.score-a.score);
   if(guesses[0]?.score>.58&&guesses[0].score-(guesses[1]?.score||0)>.075)key=guesses[0].k
  }
 }
 const bpm=duration>=1.4?tempo(x,sr):null,tags=[],low=spectrum[0],high=spectrum[5]+spectrum[6];
 let category='';
 if(pk>.0001){
  if(low>.48)tags.push('deep');
  if(crest>3.2&&(attack-first)/sr<.08)tags.push('punchy');
  if(centroid<850)tags.push('dark');
  if(centroid>2250||high>.4)tags.push('bright');
  if(spectrum[1]+spectrum[2]>.36&&high<.17)tags.push('warm');
  if(clip/x.length>.005)tags.push('distorted');
  if(high<.12&&centroid>260)tags.push('vintage');
  if(high>.02&&high<.17&&crest>4)tags.push('dusty');
  if(duration>1.8&&crest<5&&!bpm)tags.push('atmospheric');
  if(key!=null&&centroid<210)category='Bass';
  if(key==null&&duration<1.6&&crest>2.1)category=low>.38?'Kick':high>.64?'Hi-hat':high>.12?'Snare':'Percussion';
  if(bpm&&key==null)category='Drums'
 }
 return {duration,bpm,key,tags,category,wave,vec:[...spectrum,Math.min(1,crest/12),Math.min(1,duration/5),tonal/total,Math.min(1,(attack-first)/sr*6)]}
}
