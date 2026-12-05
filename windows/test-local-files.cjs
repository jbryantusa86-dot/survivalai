'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const {resolveLocal,serve,isLocal}=require('./local-files.cjs');
(async()=>{
const root=await fs.mkdtemp(path.join(os.tmpdir(),'ll-local-'));
try{
 await fs.writeFile(path.join(root,'index.html'),'offline');
 assert.equal(resolveLocal(root,'lastlight://desktop/'),path.join(root,'index.html'));
 for(const u of ['https://desktop/index.html','lastlight://other/index.html','lastlight://desktop:123/index.html','lastlight://desktop/%2e%2e%2fsecret','lastlight://desktop/a%5c..%5csecret','lastlight://desktop/C%3a/private','lastlight://desktop/%00','lastlight://desktop/.git/config','lastlight://desktop/%zz'])assert.equal(resolveLocal(root,u),null,u);
 assert(!isLocal('lastlight://user@desktop/index.html'));
 let r=await serve(root,{url:'lastlight://desktop/index.html',method:'GET'});assert.equal(r.status,200);assert.equal(await r.text(),'offline');assert(r.headers.get('content-security-policy').includes("connect-src 'self' blob: data:"));
 r=await serve(root,{url:'lastlight://desktop/missing.html',method:'GET'});assert.equal(r.status,404);
 r=await serve(root,{url:'lastlight://desktop/index.html',method:'POST'});assert.equal(r.status,405);
 console.log('Local protocol checks passed');
}finally{await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
