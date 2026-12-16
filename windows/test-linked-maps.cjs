'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {LinkedMaps,scanMaps}=require('./linked-maps.cjs');
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ll-map-'));
 try{
  const portable=path.join(dir,'portable'),data=path.join(portable,'Data'),refs=path.join(portable,'Maps','MidSouth');
  await fs.mkdir(data,{recursive:true});await fs.mkdir(refs,{recursive:true});
  const file=path.join(refs,'Memphis.pmtiles'),other=path.join(refs,'Olive Branch.pmtiles'),bad=path.join(refs,'bad.pmtiles');
  const h=Buffer.alloc(200);h.write('PMTiles');h[7]=3;h[99]=2;
  await fs.writeFile(file,h);await fs.writeFile(other,h);await fs.writeFile(bad,Buffer.alloc(127));await fs.writeFile(path.join(refs,'ignore.txt'),'x');
  const scan=await scanMaps(path.join(portable,'Maps'));assert.equal(scan.files.length,3);assert.equal(scan.truncated,false);
  const lib=new LinkedMaps(data);assert.deepEqual(await lib.link([...scan.files,file]),{added:2,skipped:1});
  assert(lib.items.every(x=>x.relative),'all maps inside portable root have relative paths');
  const id=lib.items.find(x=>path.basename(x.file)==='Memphis.pmtiles').id;
  assert.equal((await lib.list()).filter(x=>x.available).length,2);
  const req=range=>new Request('https://local.test/',{headers:range?{Range:range}:{}});
  let r=await lib.serve(id,req('bytes=0-15'));assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 0-15/200');assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0,7).toString(),'PMTiles');
  assert.equal((await lib.serve(id,req())).status,400);
  assert.equal((await lib.serve(id,req('bytes=999-'))).status,416);
  assert.equal((await lib.serve('bad-id',req('bytes=0-5'))).status,404);
  const moved=path.join(dir,'moved');await fs.rename(portable,moved);
  const reopened=new LinkedMaps(path.join(moved,'Data'));assert.equal((await reopened.list()).filter(x=>x.available).length,2);
  r=await reopened.serve(id,req('bytes=0-6'));assert.equal(await r.text(),'PMTiles');
  const original=path.join(moved,'Maps','MidSouth','Memphis.pmtiles');await fs.rename(original,original+'.offline');
  assert.equal((await reopened.list()).find(x=>x.id===id).available,false);
  assert.equal((await reopened.serve(id,req('bytes=0-6'))).status,404);
  assert(reopened.unlink(id));assert.equal(reopened.items.length,1);reopened.clear();assert.equal(reopened.items.length,0);
  assert.deepEqual(await fs.readFile(original+'.offline'),h);
  console.log('Linked map catalog, relocation and bounded range checks passed');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
