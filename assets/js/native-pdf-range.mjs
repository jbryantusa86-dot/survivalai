import * as pdfjs from '../vendor/pdfjs/pdf.mjs';
export const CHUNK=512*1024;
function bridgeRead(id,begin,end,embedded){
 const count=end-begin;
 const encoded=embedded?globalThis.LastLightPdf.readZimChunk(embedded.zimId,embedded.path,begin,count):globalThis.LastLightPdf.readChunk(id,begin,count);
 if(typeof encoded!=='string'||!encoded||encoded.startsWith('!'))throw Error((encoded||'No data from Android').replace(/^!/,''));
 const raw=atob(encoded);if(raw.length!==count)throw Error('Incomplete Android file read');
 const bytes=new Uint8Array(count);for(let i=0;i<count;i++)bytes[i]=raw.charCodeAt(i);return bytes;
}
export class AndroidPdfRange extends pdfjs.PDFDataRangeTransport{
 constructor(id,size,name,onError,embedded=null){
  super(size,bridgeRead(id,0,Math.min(CHUNK,size),embedded),true,name);
  this.embedded=embedded;
  this.id=id;this.failed=false;this.cancelled=false;this.onError=onError;
 }
 requestDataRange(begin,end){
  setTimeout(async()=>{
   if(this.cancelled||this.failed)return;
   try{
    if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(end)||begin<0||end>this.length||end<=begin)throw Error('Invalid PDF range');
    const data=new Uint8Array(end-begin);
    for(let p=begin;p<end;p+=CHUNK){if(this.cancelled||this.failed)return;data.set(bridgeRead(this.id,p,Math.min(end,p+CHUNK),this.embedded),p-begin);await new Promise(r=>setTimeout(r,0));}
    if(!this.cancelled&&!this.failed)this.onDataRange(begin,data);
   }catch(e){this.failed=true;this.onError(e);}
  },0);
 }
 abort(){this.cancelled=true;}
}
