import * as pdfjs from '/assets/vendor/pdfjs/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('/assets/vendor/pdfjs/pdf.worker.mjs',location.href).href;
globalThis.llExtract=async function(id,start,count){
 if(!/^[a-f0-9-]{36}$/.test(id)||!Number.isSafeInteger(start)||start<1||!Number.isSafeInteger(count)||count<1||count>60)throw Error('Invalid local extraction request.');
 const source=new URL('/linked-pdf/'+id+'.pdf',location.href).href;
 const task=pdfjs.getDocument({url:source,isEvalSupported:false,disableAutoFetch:true,disableStream:true,disableFontFace:true,useSystemFonts:false,useWasm:false});
 try{
  const doc=await task.promise,total=doc.numPages;
  if(start>total)throw Error('Start page exceeds this PDF’s '+total+' pages.');
  const end=Math.min(total,start+count-1),pages=[];let skipped=0,textPages=0;
  for(let page=start;page<=end;page++){
   let p;
   try{
    p=await doc.getPage(page);const content=await p.getTextContent();let text='';
    for(const item of content.items){
     if(typeof item.str!=='string')continue;
     text+=(item.str+' ').slice(0,40000-text.length);
     if(text.length>=40000)break;
    }
    if(text.trim()){textPages++;pages.push({page,text});}
   }catch{skipped++;}
   finally{p?.cleanup();}
  }
  return {start,end,total,textPages,skipped,pages};
 }finally{await task.destroy().catch(()=>{});}
};
