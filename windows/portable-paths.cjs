'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {promisify}=require('node:util');
const nativeRealpath=promisify(fs.realpath.native);
function normalize(p,platform=process.platform){
 if(platform==='win32'){
  if(/^\\\\\?\\UNC\\/i.test(p))p='\\\\'+p.slice(8);
  else if(/^\\\\\?\\[a-z]:\\/i.test(p))p=p.slice(4);
  return path.win32.normalize(p);
 }
 return path.posix.normalize(p);
}
function samePath(a,b,platform=process.platform){
 const x=normalize(a,platform),y=normalize(b,platform);
 return platform==='win32'?x.toLowerCase()===y.toLowerCase():x===y;
}
const realPath=async p=>normalize(await nativeRealpath(p));
const realPathSync=p=>normalize(fs.realpathSync.native(p));
function relativeInside(root,file,platform=process.platform){
 const p=platform==='win32'?path.win32:path.posix;
 const rel=p.relative(normalize(root,platform),normalize(file,platform));
 if(!rel||p.isAbsolute(rel)||rel.split(/[\\/]/).some(x=>!x||x==='.'||x==='..')||rel.includes(':')||rel.includes('\0'))return null;
 return rel;
}
module.exports={realPath,realPathSync,samePath,relativeInside};
