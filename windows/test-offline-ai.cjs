'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {ModelLink,checkModel,serverArgs,references,settings,waitForChildClose}=require('./offline-ai.cjs');
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ll-ai-'));
 try{
  const dir=path.join(root,'portable'),data=path.join(dir,'Data'),models=path.join(dir,'Models');await fs.mkdir(data,{recursive:true});await fs.mkdir(models);
  const file=path.join(models,'tiny test.gguf'),bad=path.join(models,'bad.gguf'),header=Buffer.alloc(32);header.write('GGUF');header.writeUInt32LE(3,4);
  await fs.writeFile(file,header);await fs.writeFile(bad,Buffer.alloc(32));
  await assert.rejects(checkModel(bad),/GGUF/);
  const link=new ModelLink(data);assert.equal(await link.get(),null);
  const selected=await link.select(file);assert(selected.available&&selected.portable);
  const args=serverArgs(selected.file,34567,'a'.repeat(64),'battery');
  assert.equal(args[args.indexOf('--host')+1],'127.0.0.1');assert.equal(args[args.indexOf('--n-gpu-layers')+1],'0');assert(settings('battery').threads<=2);
  assert.throws(()=>serverArgs(selected.file,34567,'bad','battery'));
  const moved=path.join(root,'moved');await fs.rename(dir,moved);
  const relink=new ModelLink(path.join(moved,'Data'));assert((await relink.get()).available);
  await relink.clear();assert.equal(await relink.get(),null);assert.deepEqual(await fs.readFile(path.join(moved,'Models','tiny test.gguf')),header);
  assert.deepEqual(references({entries:[{title:'Water storage',file:'sections/prep-home.html',anchor:'#water',content:'drinking water'},{title:'Water',file:'../bad.html'}]},'water'),[{title:'Water storage',href:'/sections/prep-home.html#water'}]);
  await waitForChildClose(Promise.resolve(),20);await assert.rejects(waitForChildClose(new Promise(()=>{}),15),/did not shut down/);
  console.log('Offline AI model catalog, profiles, reference checks and process-close timeout passed');
 }finally{await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

