'use strict';
const assert=require('node:assert/strict');
const {pageRange,rankPages,coverage}=require('./pdf-grounding.cjs');
const {allowedRequest,createPdfExtractor}=require('./pdf-extractor.cjs');
const {prompt}=require('./guide-grounding.cjs');
const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',item={id,file:'sample manual.pdf'};
const base='lastlight://desktop',scan={start:2,end:4,total:99,textPages:2,skipped:1,pages:[{page:2,text:'Cedar lantern reference marker. Keep the complete reference nearby.'},{page:3,text:'Unrelated paragraph that does not match.'},{page:1,text:'Cedar lantern outside this selected range.'}]};
assert.deepEqual(pageRange(1,'battery'),{start:1,count:20});
assert.deepEqual(pageRange(12,'balanced'),{start:12,count:40});
assert.deepEqual(pageRange(1,'performance'),{start:1,count:60});
for(const value of [0,-1,1.5,NaN,'2',1000001])assert.throws(()=>pageRange(value,'battery'));
assert.throws(()=>pageRange(1,'invalid'));
const hits=rankPages(item,scan,'cedar lantern','battery');
assert.equal(hits.length,1);assert.equal(hits[0].id,1);assert(hits[0].excerpt.includes('Cedar lantern'));assert(hits[0].title.endsWith('page 2'));
const url=new URL(hits[0].href,base);assert.equal(url.searchParams.get('page'),'2');assert.equal(url.searchParams.get('linked'),id);assert.equal(url.pathname,'/pdfs/reader.html');
assert(prompt('cedar lantern',hits)[1].content.includes(hits[0].excerpt));assert.deepEqual(rankPages(item,scan,'unknown','balanced'),[]);
assert(coverage(scan).includes('2–4 of 99'));assert(coverage(scan).includes('start page to 5'));assert(coverage(scan).includes('1 page(s) could not be read'));
assert(coverage({...scan,textPages:0}).includes('OCR'));
const many={...scan,start:1,end:10,pages:Array.from({length:10},(_,i)=>({page:i+1,text:'cedar lantern '+('reference '.repeat(300))}))};
const bounded=rankPages(item,many,'cedar lantern','battery');assert(bounded.length<=3);assert(bounded.reduce((sum,x)=>sum+x.title.length+x.excerpt.length+80,0)<=1200);
assert(allowedRequest(base+'/windows-pdf-extract.html',id));assert(allowedRequest(base+'/assets/vendor/pdfjs/pdf.worker.mjs',id));assert(allowedRequest(base+'/linked-pdf/'+id+'.pdf',id));
for(const bad of ['https://example.com/a',base+'/windows/ai/status',base+'/linked-pdf/ffffffff-ffff-ffff-ffff-ffffffffffff.pdf',base+'/assets/js/app.js',base+'/windows-pdf-extract.html?x=1'])assert(!allowedRequest(bad,id),bad);
assert(!allowedRequest(base+'/linked-pdf/'+id+'.pdf',null));assert(!allowedRequest(base+'/windows-pdf-extract.html',id,'POST'));
(async()=>{
 let destroyed=0,requestHandler;
 const isolated={setProxy:async()=>{},setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){},webRequest:{onBeforeRequest(cb){requestHandler=cb;}},protocol:{handle(){}}};
 class FakeWindow{
  constructor(){this.dead=false;this.webContents={setWindowOpenHandler(){},on(){},executeJavaScript:async script=>{assert(script.includes(id));return {...scan,end:21};}};}
  async loadURL(){let allowed;requestHandler({url:base+'/linked-pdf/'+id+'.pdf',method:'GET'},result=>allowed=!result.cancel);assert(allowed);}
  isDestroyed(){return this.dead;}destroy(){this.dead=true;destroyed++;}
 }
 const run=await createPdfExtractor(FakeWindow,{fromPartition:()=>isolated},'.',{items:[item]});
 const signal=new AbortController().signal;
 const result=await run(id,'cedar lantern','battery',2,signal);
 assert.equal(result.sources.length,1);assert.equal(destroyed,1);assert(result.coverage.includes('2–21 of 99'));
 let blocked;requestHandler({url:base+'/linked-pdf/'+id+'.pdf',method:'GET'},r=>blocked=r.cancel);assert(blocked);
 const controller=new AbortController();controller.abort();await assert.rejects(run(id,'cedar','battery',2,controller.signal));assert.equal(destroyed,1);
 console.log('PDF grounding: page ranges, citations, context bounds, isolation allowlist and cleanup passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
