'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {LinkedZims,scanZims}=require('./linked-zims.cjs');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ll-zims-'));
 try{
  const portable=path.join(dir,'portable'),data=path.join(portable,'Data'),refs=path.join(portable,'References','Kiwix');
  await fs.mkdir(data,{recursive:true});await fs.mkdir(refs,{recursive:true});
  const good=path.join(refs,'wikimed.zim'),bad=path.join(refs,'bad.zim');
  const header=Buffer.alloc(80);header.writeUInt32LE(0x044d495a);
  await fs.writeFile(good,header);await fs.writeFile(bad,Buffer.alloc(80));await fs.writeFile(path.join(refs,'ignored.pdf'),'ignore');
  const scan=await scanZims(path.join(portable,'References'));
  assert.equal(scan.files.length,2);assert.equal(scan.truncated,false);
  assert.equal((await scanZims(portable,{maxEntries:1})).truncated,true);
  const lib=new LinkedZims(data);assert.deepEqual(await lib.link([...scan.files,good]),{added:1,skipped:1});
  assert.equal(lib.items.length,1);assert(lib.items[0].relative);
  assert.equal(new LinkedZims(data).items.length,1);
  assert((await lib.html('wikimed').text()).includes('1 of 1 linked ZIM(s)'));
  assert((await lib.html('absent').text()).includes('0 of 1 linked ZIM(s)'));
  assert(!(await lib.html('<script>').text()).includes('<script>'));
  const moved=path.join(dir,'moved');await fs.rename(portable,moved);
  const reopened=new LinkedZims(path.join(moved,'Data'));
  assert((await reopened.html().text()).includes('Portable link'));
  const original=path.join(moved,'References','Kiwix','wikimed.zim');
  assert.deepEqual(await fs.readFile(original),header);
  await fs.rename(original,original+'.offline');
  assert((await reopened.html().text()).includes('Original missing'));
  reopened.clear();assert.equal(new LinkedZims(path.join(moved,'Data')).items.length,0);
  assert.deepEqual(await fs.readFile(original+'.offline'),header);
  console.log('Linked ZIM catalog checks passed');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
