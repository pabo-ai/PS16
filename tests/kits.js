// Kits that arrive late must land where they were chosen, or not at all.
// Usage: node tests/kits.js   (PS16_REF=<git ref> runs it on an older build)
const {open}=require('./harness.js');
(async()=>{const res=[],ok=(n,v,d='')=>{res.push(!!v);console.log(`${v?'ok   ':'FAIL '} ${n}${v?'':' '+d}`)};
 const session=async(name,fn)=>{const a=await open();let gate=null,fail=false;
  await a.page.route('**/packs/**',async r=>{if(/packs\.json/.test(r.request().url()))return r.continue();if(gate)await gate.p;if(fail)return r.abort();r.continue().catch(()=>{})});
  const t={...a,hold(){let go;const p=new Promise(r=>go=r);gate={p,go}},release(){gate?.go();gate=null},fail(v){fail=v},
   kit:async i=>{await a.ev('openKits()');await a.page.waitForSelector(`#ktL [data-pk="${i}"]`,{state:'attached'});await a.ev(`$('ktL').querySelector('[data-pk="${i}"]').click()`);await a.wait(150)},
   // what a group holds: sound names, in pad order
   group:g=>a.ev(`pads.slice(pageBase(${g}),pageBase(${g})+16).map(p=>p?p.name+p.data.length:'').join('|')`),
   settle:()=>a.wait(1800)};
  try{await fn(t);ok(name+': no script errors',!a.errors.length,a.errors.join())}catch(e){ok(name,false,e.message.split('\n')[0])}await a.close()};
 await Promise.all([
 session('group change',async t=>{
  const A=await t.group(0);await t.ev("setGrpRaw(1);ui()");await t.kit(3);await t.settle();const own=await t.group(1);ok('kit loads into the open group',own!=='|'.repeat(15));
  await t.ev("setGrpRaw(0);ui()");await t.ev("setGrpRaw(2);ui()");t.hold();await t.kit(5);await t.ev("setGrpRaw(1);ui()");t.release();await t.settle();
  ok('sounds in the group you moved to stay',await t.group(1)===own);ok('the kit reaches the group it was chosen for',await t.group(2)!=='|'.repeat(15));
  ok('group A untouched',await t.group(0)===A);ok('message names the right group',/GROUP C/.test(await t.ev("$('lMsg').textContent")),await t.ev("$('lMsg').textContent"))}),
 session('newest kit',async t=>{
  await t.ev("setGrpRaw(3);ui()");await t.kit(4);await t.settle();const four=await t.group(3);await t.kit(6);await t.settle();const six=await t.group(3);ok('kits differ',four!==six);
  t.hold();await t.kit(4);const slow=t.release;await t.kit(6);slow();await t.settle();ok('the last kit chosen wins',await t.group(3)===six);
  await t.ev('doUndo()');await t.wait(300);ok('undo brings the pads back',await t.group(3)===six)}),
 session('new beat',async t=>{
  await t.ev("setGrpRaw(1);ui()");t.hold();await t.kit(5);await t.ev("nbOpen()");await t.wait(200);await t.ev("$('nbNew').click()");await t.wait(500);t.release();await t.settle();await t.wait(800);
  ok('a new beat stays clean',await t.group(1)==='|'.repeat(15),await t.group(1));ok('and gets its starting kit',await t.group(0)!=='|'.repeat(15))}),
 session('failed download',async t=>{
  const A=await t.group(0);t.fail(true);await t.kit(5);await t.settle();ok('a failed download changes nothing',await t.group(0)===A);
  ok('and says so',/FAILED/.test(await t.ev("$('lMsg').textContent")),await t.ev("$('lMsg').textContent"));t.fail(false);await t.kit(5);await t.settle();ok('and can be tried again',await t.group(0)!==A)}),
 session('my kit and editor',async t=>{
  const A=await t.group(0);await t.ev("mkSave(0,'mine')");await t.wait(300);await t.ev("setGrpRaw(1);ui()");await t.ev("openKits()");await t.wait(300);
  await t.ev("$('ktMine').querySelector('.mkL').click();setGrpRaw(2);ui()");await t.settle();ok('own kit reaches its group',await t.group(1)===A);ok('and no other',await t.group(2)==='|'.repeat(15));
  await t.ev("setGrpRaw(0);ui()");t.hold();await t.kit(5);await t.ev('openIn(0)');t.release();await t.settle();ok('open editor shows the new sound',await t.ev("$('nm').value===pads[0].name"));await t.ev('closeEd()')})
 ]);
 console.log(res.every(Boolean)?'ALL PASSED':'SOME FAILED');process.exit(res.every(Boolean)?0:1)})();
