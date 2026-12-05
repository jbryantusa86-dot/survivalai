'use strict';
const path=require('node:path');
const fs=require('node:fs/promises');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.pdf':'application/pdf','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8','.mp4':'video/mp4','.webm':'video/webm','.glb':'model/gltf-binary','.gltf':'model/gltf+json'};
function isLocal(value){try{const u=new URL(value);return u.protocol==='lastlight:'&&u.hostname==='desktop'&&!u.port&&!u.username&&!u.password;}catch{return false;}}
function resolveLocal(root,value){
  if(!isLocal(value))return null;
  const u=new URL(value);let name;
  try{name=decodeURIComponent(u.pathname).replace(/^\/+/,'')||'index.html';}catch{return null;}
  if(name.includes('\\')||name.includes('\0')||name.includes(':')||name.split('/').some(p=>p==='..'||p==='.'||p.startsWith('.')))return null;
  const target=path.resolve(root,name),rel=path.relative(root,target);
  if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))return null;
  return target;
}
async function serve(root,request){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const file=resolveLocal(root,request.url);
  if(!file)return new Response('Forbidden',{status:403});
  try{
    const realRoot=await fs.realpath(root),realFile=await fs.realpath(file),rel=path.relative(realRoot,realFile);
    if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))return new Response('Forbidden',{status:403});
    const stat=await fs.stat(realFile);if(!stat.isFile())return new Response('Not found',{status:404});
    const headers={'Content-Type':types[path.extname(realFile).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff','Content-Length':String(stat.size),'Cache-Control':'no-store'};
    headers['Content-Security-Policy']="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; frame-src 'self' blob:; base-uri 'self'; form-action 'none'";
    return new Response(request.method==='HEAD'?null:await fs.readFile(realFile),{status:200,headers});
  }catch(e){return new Response('Not found',{status:404});}
}
module.exports={isLocal,resolveLocal,serve};
