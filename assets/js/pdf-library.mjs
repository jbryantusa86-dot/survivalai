// Browser-only library. Metadata and bytes are separate stores so listing does not
// load every PDF. Save/delete are atomic. No automatic copying or uploading.
let connection;
function db(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('Local database unavailable'));return;}
  const r=indexedDB.open('last-light-personal-pdfs',1);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('meta',{keyPath:'id'});d.createObjectStore('files');};
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();connection=null;};resolve(r.result);};
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other Last Light tabs and retry.'));
 }).catch(e=>{connection=null;throw e;});
 return connection;
}
async function transaction(stores,mode,work){
 const d=await db();return new Promise((resolve,reject)=>{
  const tx=d.transaction(stores,mode);let result;
  tx.oncomplete=()=>resolve(result?.result);
  tx.onerror=()=>reject(tx.error||Error('Database operation failed'));
  tx.onabort=()=>reject(tx.error||Error('Database operation cancelled'));
  try{result=work(tx);}catch(e){tx.abort();reject(e);}
 });
}
export const listPdfs=()=>transaction(['meta'],'readonly',tx=>tx.objectStore('meta').getAll());
export const readPdf=id=>transaction(['files'],'readonly',tx=>tx.objectStore('files').get(id));
export async function savePdf(file,key){
 if(!(file instanceof Blob)||!file.size)throw Error('Empty PDF');
 const id=globalThis.crypto.randomUUID();
 const meta={id,name:file.name||'PDF',size:file.size,modified:file.lastModified||0,key,saved:Date.now()};
 await transaction(['meta','files'],'readwrite',tx=>{tx.objectStore('meta').add(meta);tx.objectStore('files').add(file,id);});
 return meta;
}
export const removePdf=id=>transaction(['meta','files'],'readwrite',tx=>{tx.objectStore('meta').delete(id);tx.objectStore('files').delete(id);});
