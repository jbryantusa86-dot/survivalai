'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {extract,retrieve,prompt}=require('./guide-grounding.cjs');
(async()=>{
 const html='<h2 id="water">Water</h2><script>water fake</script><p>Store clean drinking water in food-grade containers.</p><p>Water storage requires extra space.</p><h3>More</h3><li>Keep water away from chemicals.</li><h2 id="other">Other</h2><p>Water wrong section marker.</p>';
 const hits=extract(html,'#water','water storage');assert(hits.some(s=>s.includes('food-grade')));assert(!hits.join(' ').includes('wrong section'));assert(!hits.join(' ').includes('fake'));assert.deepEqual(extract(html,'#absent','water'),[]);assert.deepEqual(extract(html,'#water','zebra'),[]);
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ll-guide-'));
 try{
  await fs.mkdir(path.join(root,'sections'));await fs.writeFile(path.join(root,'sections','prep-home.html'),html);
  const index={entries:[{title:'Water storage',file:'sections/prep-home.html',anchor:'#water',content:'water storage'},{title:'Water unsafe path',file:'../bad.html',anchor:'#water'}]};
  const sources=await retrieve(root,index,'water storage','battery');assert.equal(sources.length,1);assert.equal(sources[0].href,'/sections/prep-home.html#water');assert(sources[0].excerpt.includes('food-grade'));assert.equal(sources[0].id,1);
  const messages=prompt('water storage',sources);assert(messages[1].content.includes(sources[0].excerpt.split('\n')[0]));assert.throws(()=>prompt('unknown',[]),/No matching/);
  console.log('Guide grounding and excerpt boundaries passed');
 }finally{await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
