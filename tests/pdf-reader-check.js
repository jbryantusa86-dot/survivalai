const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
function sample(padding=0,withText=false){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>','<< /Length 15 >>\nstream\n0 0 50 50 re f\nendstream'];
 if(withText){
  const stream='BT /F1 8 Tf 10 100 Td (marmot beacon calibration) Tj ET';
  for(const i of [2,3])objects[i]=objects[i].replace('/Contents 5 0 R','/Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R');
  objects[4]='<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream';
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 }
 let s='%PDF-1.4\n',offsets=[0];
 objects.forEach((v,i)=>{offsets.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+v+'\nendobj\n';});
 if(padding)s+=('% padding\n').repeat(Math.ceil(padding/10));
 const x=Buffer.byteLength(s);s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return Buffer.from(s);
}
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'last-light-pdf-'));const file=path.join(dir,'reader-test.pdf');fs.writeFileSync(file,sample());const browser=await chromium.launch({headless:true});try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:8765/pdfs/reader.html');
 await page.locator('#pdf-file').setInputFiles(file);
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 assert(await page.locator('.pdf-page[data-page="1"] canvas').isVisible());
 await page.evaluate(()=>{const a=document.querySelector('#page-area');a.scrollTop=document.querySelector('.pdf-page[data-page="2"]').offsetTop;});
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await page.locator('#prev').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 await page.locator('#full-screen').click();
 assert(await page.locator('#exit-full').isVisible());assert(!(await page.locator('.reader-top').isVisible()));
 await page.locator('#exit-full').click();assert(await page.locator('.reader-top').isVisible());
 await page.locator('#next').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 assert(await page.locator('#next').isDisabled());
 await context.setOffline(true);
 assert(await page.locator('#zoom-in').isVisible(),'Zoom must be visible without opening menu');
 await page.locator('#zoom-in').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('125%'));
 assert.equal(await page.locator('#zoom-level').textContent(),'125%');
 assert.equal(await page.locator('#page').inputValue(),'2','Zoom in must preserve current page');
 await page.locator('#fit').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('100%'));
 assert.equal(await page.locator('#page').inputValue(),'2','Fit width must not jump to previous page');
 await page.locator('#zoom-out').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('80%'));
 assert.equal(await page.locator('#page').inputValue(),'2','Zoom out on short page must preserve current page');
 await page.locator('#fit').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('100%'));
 assert.equal(await page.locator('#page').inputValue(),'2','Fit width after zoom out must preserve current page');
 await page.locator('#zoom-in').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('125%'));
 assert.equal(await page.locator('#page').inputValue(),'2','Repeated zoom must preserve current page');
 await page.locator('#prev').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'phone viewport overflow');
 assert.deepEqual(errors,[]);
 await page.locator('#menu-toggle').click();await page.locator('#reader-extras summary').click();
 await page.locator('#mark').click();
 assert.equal(await page.locator('#marks option').count(),2);
 await page.locator('#find-query').fill('not found');
 await page.locator('#find').click();
 await page.waitForFunction(()=>document.querySelector('#find-status').textContent.includes('No searchable text found'));
 await context.setOffline(false);
 await page.locator('#next').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await page.reload();
 await page.locator('#pdf-file').setInputFiles(file);
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await page.locator('#menu-toggle').click();await page.locator('#reader-extras summary').click();
 assert.equal(await page.locator('#marks option').count(),2);
 await page.locator('#marks').selectOption('1');await page.locator('#go-mark').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 await page.locator('#menu-toggle').click();await page.locator('#mark').click();assert.equal(await page.locator('#marks option').count(),1);
 await page.locator('#personal-library summary').click();
 await page.locator('#save-copy').click();
 await page.waitForFunction(()=>document.querySelector('#library-status').textContent.includes('1 saved copy'));
 await page.reload();
 await page.locator('#personal-library summary').click();
 await page.waitForFunction(()=>document.querySelectorAll('.saved-read').length===1);
 await context.setOffline(true);
 await page.locator('.saved-read').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 await page.locator('#next').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await page.locator('#menu-toggle').click();page.once('dialog',dialog=>dialog.accept());
 await page.locator('.saved-remove').click();
 await page.waitForFunction(()=>document.querySelector('#library-status').textContent.includes('0 saved copies'));
 assert(fs.existsSync(file),'Original PDF must remain untouched');
 await context.setOffline(false);
 assert.deepEqual(errors,[]);
 // Exercise the actual native-reader JS path, using a mocked Android bridge.
 // Reject all /native network requests so a regression to fetch cannot pass.
 const nativeContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const fixture=sample(2*1024*1024,true),id='11111111-1111-1111-1111-111111111111';
 await nativeContext.addInitScript(({encoded,id})=>{
  const raw=atob(encoded);window.__nativeReads=0;
  window.LastLightPdf={describeZimPdf:(key,entry)=>JSON.stringify({name:entry,size:raw.length}),readZimChunk:(key,entry,start,count)=>btoa(raw.slice(start,start+count)),describe:key=>JSON.stringify(key===id?{name:'Linked book.pdf',size:raw.length}:{error:'Missing'}),
   readChunk:(key,start,count)=>{window.__nativeReads++;return key===id?btoa(raw.slice(start,start+count)):'!Missing';}};
 },{encoded:fixture.toString('base64'),id});
 await nativeContext.route('https://last-light.reference.local/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/native/resources.json')return route.fulfill({contentType:'application/json',body:JSON.stringify(await libraryFixtures())});
  if(url.pathname==='/native/zims.json')return route.fulfill({json:[{id:'22222222-2222-2222-2222-222222222222',name:'Embedded test.zim',size:999999,available:true}]});
  if(url.pathname==='/native/zim-pdfs.json')return route.fulfill({json:{status:'Complete',files:[{path:'docs/field.pdf',name:'Field handbook.pdf',size:fixture.length}]}});
  if(url.pathname.startsWith('/native/'))return route.abort();
  const p=path.join(process.cwd(),url.pathname);
  if(!fs.existsSync(p)||!fs.statSync(p).isFile())return route.fulfill({status:404,body:'Missing'});
  const type=/\.m?js$/.test(p)?'application/javascript':p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/octet-stream';
  return route.fulfill({status:200,contentType:type,body:fs.readFileSync(p)});
 });
 const vm=require('node:vm');
 function libraryFixtures(){const sandbox={window:{}};vm.runInNewContext(fs.readFileSync('assets/js/library-data.js','utf8'),sandbox);const original=sandbox.window.LIBRARY_PDFS[0];return [{id,name:original.file,size:fixture.length,available:true},...Array.from({length:20},(_,i)=>({id:'personal-'+i,name:'Personal reference '+i+'.pdf',size:1000,available:true}))];}
 const library=await nativeContext.newPage();
 await library.goto('https://last-light.reference.local/literature.html');
 await library.waitForFunction(()=>document.querySelector('#personal-library-count').textContent.includes('20 personal PDFs'));
 assert.equal(await library.locator('#personal-library-section').evaluate(e=>e.open),false);
  // New installations default to List; both views must remain usable.
  assert(await library.locator('#native-collection-grid .pdf-card').first().isVisible(),'Default List view should be visible');
  assert(!(await library.locator('#native-original-shelf .shelf-book').first().isVisible()),'Shelf should be hidden in List view');
  await library.locator('#native-original-heading .view-toggle-btn[data-mode="shelf"]').click();
  assert(await library.locator('#native-original-shelf .shelf-book').first().isVisible(),'Shelf view must still work');
  await library.locator('#native-original-heading .view-toggle-btn[data-mode="list"]').click();
  assert(await library.locator('#native-collection-grid .pdf-card').first().isVisible(),'Switching back to List must work');
 await library.locator('#personal-library-section > summary').click();
 assert.equal(await library.locator('#native-resources-grid .pdf-card:visible').count(),12);
 await library.locator('#personal-show-more').click();assert.equal(await library.locator('#native-resources-grid .pdf-card:visible').count(),20);
 await library.locator('#personal-pdf-search').fill('Personal reference 19');assert.equal(await library.locator('#native-resources-grid .pdf-card:visible').count(),1);
  await library.locator('#native-resources-grid .pdf-card:visible button', {hasText:'Edit'}).click();
  await library.locator('#modal-category-input').selectOption('comms');
  await library.locator('#add-modal-overlay button', {hasText:'Save'}).click();
  await library.waitForFunction(()=>document.querySelector('#native-resources-grid .pdf-card[data-category="comms"]'));
  await library.locator('#personal-pdf-search').fill('');
  await library.locator('#personal-category').selectOption('comms');
  assert.equal(await library.locator('#native-resources-grid .pdf-card:visible').count(),1);
  await library.locator('#personal-category').selectOption('all');

 await library.locator('#personal-pdf-search').fill('');await library.locator('#personal-show-originals').check();
 assert.equal(await library.locator('#native-resources-grid .pdf-card[data-original="1"]:visible').count(),1);
 const outcome=await library.evaluate(async id=>{
  const mod=await import('/assets/js/personal-pdf-index.mjs');
  const item=(await mod.linkedPdfs()).find(x=>x.id===id);
  const result=await mod.indexLinked([item]);const again=await mod.indexLinked([item]);return {result,again};
 },id);
 assert.equal(outcome.result.added,1,JSON.stringify(outcome));assert.equal(outcome.again.skipped,1);
 await library.reload();
 const pdfSearch=await library.evaluate(async()=>{const mod=await import('/assets/js/personal-pdf-index.mjs');return mod.searchPersonalPdfs('marmot beacon calibration');});
 assert(pdfSearch.hits.some(h=>h.id===id&&h.page===1&&h.text.includes('marmot beacon calibration')),JSON.stringify(pdfSearch));
 const excerptChecks=await library.evaluate(async()=>{
  const {bestPdfExcerpt}=await import('/assets/js/personal-pdf-index.mjs');
  const original='Noise '.repeat(200)+'Marmot beacon calibration is required.';
  const late=bestPdfExcerpt(original,['marmot','beacon','calibration']);
  return {substring:bestPdfExcerpt('A cart and carpet',['car']).coverage,plural:bestPdfExcerpt('Batteries need safe storage',['battery','storage']).coverage,late:late.coverage,exact:original.includes(late.text),length:late.text.length};
 });
 assert.deepEqual(excerptChecks,{substring:0,plural:2,late:3,exact:true,length:excerptChecks.length});
 assert(excerptChecks.length<=500,'PDF excerpt exceeded prompt budget');

 const embeddedResult=await library.evaluate(async()=>{
  const mod=await import('/assets/js/personal-pdf-index.mjs');const catalogue=await mod.discoverEmbeddedPdfs();
  return {catalogue,result:await mod.indexLinked(catalogue.items),saved:await mod.embeddedIndexStatus()};
 });
 assert.equal(embeddedResult.catalogue.items.length,1);assert.equal(embeddedResult.result.added,1,JSON.stringify(embeddedResult));assert.equal(embeddedResult.saved[0].textPages,2);
 await library.reload();
 const embeddedSearch=await library.evaluate(async()=>{const mod=await import('/assets/js/personal-pdf-index.mjs');return mod.searchPersonalPdfs('field handbook marmot beacon calibration');});
 assert(embeddedSearch.hits.some(h=>h.zimId&&h.path==='docs/field.pdf'&&h.text.includes('marmot beacon calibration')),JSON.stringify(embeddedSearch));
 await library.close();
 const linked=await nativeContext.newPage();
 await linked.goto('https://last-light.reference.local/pdfs/reader.html?native='+id);
 await linked.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 assert(await linked.locator('.pdf-page[data-page="1"] canvas').isVisible());
 assert(await linked.evaluate(()=>window.__nativeReads>1));
 await linked.locator('#next').click();await linked.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await linked.goto('https://last-light.reference.local/pdfs/reader.html?native='+id+'&page=1');
 await linked.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 await linked.goto('https://last-light.reference.local/pdfs/reader.html?zim=22222222-2222-2222-2222-222222222222&entry=docs%2Ffield.pdf&page=2');
 await linked.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await nativeContext.close();
 console.log('PDF reader smoke test passed: local rendering, paging, offline zoom, mobile width, resume, bookmarks, scanned-page search, personal library offline reopen and removal');
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
