'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {LinkedPdfs,scanPdfs}=require('./linked-pdfs.cjs');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ll-linked-'));
 try{
  const file=path.join(dir,'original.pdf');await fs.writeFile(file,'%PDF-1.4\nexample');
  const lib=new LinkedPdfs(dir);
  assert.deepEqual(await lib.link([file,file,path.join(dir,'bad.pdf')]),{added:1,skipped:1});
  const reopened=new LinkedPdfs(dir);assert.equal(reopened.items.length,1);
  const id=reopened.items[0].id;
  let r=await reopened.serve(id,new Request('https://local.test/',{headers:{Range:'bytes=0-4'}}));assert.equal(r.status,206);assert.equal(await r.text(),'%PDF-');
  r=await reopened.serve(id,new Request('https://local.test/',{headers:{Range:'bytes=999-'}}));assert.equal(r.status,416);
  r=await reopened.serve('not-an-id',new Request('https://local.test/'));assert.equal(r.status,404);
  assert((await reopened.html().text()).includes('original.pdf'));
  reopened.clear();assert.equal(new LinkedPdfs(dir).items.length,0);assert.equal(await fs.readFile(file,'utf8'),'%PDF-1.4\nexample');
  await lib.link([file]);await fs.unlink(file);
  r=await lib.serve(id,new Request('https://local.test/'));assert.equal(r.status,404);
  const portable=path.join(dir,'portable'),data=path.join(portable,'Data'),refs=path.join(portable,'References','Medical');
  await fs.mkdir(data,{recursive:true});await fs.mkdir(refs,{recursive:true});
  const original=path.join(refs,'manual.pdf');await fs.writeFile(original,'%PDF-1.4\nsample');
  await fs.writeFile(path.join(refs,'ignore.txt'),'ignore');
  const scanned=await scanPdfs(path.join(portable,'References'));assert.deepEqual(scanned.files,[original]);assert.equal(scanned.truncated,false);
  assert.equal((await scanPdfs(portable,{maxEntries:1})).truncated,true);
  const local=new LinkedPdfs(data);await local.link(scanned.files);assert(local.items[0].relative);
  const pid=local.items[0].id;assert((await local.html('manual').text()).includes('1 of 1 linked PDF(s)'));
  assert((await local.html('absent').text()).includes('0 of 1 linked PDF(s)'));
  assert(!(await local.html('<script>').text()).includes('<script>'));
  const moved=path.join(dir,'moved');await fs.rename(portable,moved);
  const relocated=new LinkedPdfs(path.join(moved,'Data'));
  r=await relocated.serve(pid,new Request('https://local.test/'));assert.equal(r.status,200);assert.equal(await r.text(),'%PDF-1.4\nsample');
  assert.equal(relocated.unlink(pid),true);assert.equal(relocated.unlink(pid),false);
  assert.equal(await fs.readFile(path.join(moved,'References','Medical','manual.pdf'),'utf8'),'%PDF-1.4\nsample');
  console.log('Linked PDF checks passed');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
