'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {argsFor,allowed,localUrl,verifyArchive,startReader}=require('./kiwix-reader.cjs');
(async()=>{
 const root='/ll-12345678-1234-1234-1234-123456789abc',base=localUrl(34567,root);
 assert(allowed(base+'content/article',base));
 assert(!allowed('https://example.com/',base,true));
 assert(!allowed('http://localhost:34567'+root+'/',base));
 assert(!allowed('http://127.0.0.1:34568'+root+'/',base));
 assert(!allowed('http://127.0.0.1:34567/elsewhere',base));
 assert(!allowed('http://bad@127.0.0.1:34567'+root+'/',base));
 assert(!allowed(base+'../outside',base));
 assert(!allowed('data:text/html,hi',base));assert(allowed('data:image/png,x',base,true));
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ll-reader-'));
 try{
  const file=path.join(dir,'my archive & name.zim'),bad=path.join(dir,'bad.zim');
  const header=Buffer.alloc(80);header.writeUInt32LE(0x044d495a);
  await fs.writeFile(file,header);await fs.writeFile(bad,Buffer.alloc(80));
  const real=await require('./portable-paths.cjs').realPath(file);
  assert.deepEqual(argsFor(34567,root,real),['--address=127.0.0.1','--port=34567','--urlRootLocation='+root,'--blockexternal',real]);
  assert.throws(()=>argsFor(80,root,real));assert.throws(()=>argsFor(34567,'/bad',real));
  assert.equal(await verifyArchive(real),real);
  await assert.rejects(verifyArchive(await fs.realpath(bad)),/Not a readable ZIM/);
  await assert.rejects(startReader(path.join(dir,'missing.exe'),real),/engine missing/);
  console.log('Kiwix reader boundary and missing-runtime checks passed');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
