const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
function sample(){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>','<< /Length 15 >>\nstream\n0 0 50 50 re f\nendstream'];
 let s='%PDF-1.4\n',offsets=[0];
 objects.forEach((v,i)=>{offsets.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+v+'\nendobj\n';});
 const x=Buffer.byteLength(s);s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return Buffer.from(s);
}
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'last-light-pdf-'));const file=path.join(dir,'reader-test.pdf');fs.writeFileSync(file,sample());const browser=await chromium.launch({headless:true});try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:8765/pdfs/reader.html');
 await page.locator('#pdf-file').setInputFiles(file);
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 assert(await page.locator('#pdf-canvas').isVisible());
 await page.locator('#next').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 assert(await page.locator('#next').isDisabled());
 await context.setOffline(true);
 await page.locator('#zoom-in').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('125%'));
 await page.locator('#prev').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 1 of 2'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'phone viewport overflow');
 assert.deepEqual(errors,[]);
 await context.setOffline(false);
 await page.locator('#next').click();
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 await page.reload();
 await page.locator('#pdf-file').setInputFiles(file);
 await page.waitForFunction(()=>document.querySelector('#reader-status').textContent.startsWith('Page 2 of 2'));
 assert.deepEqual(errors,[]);console.log('PDF reader smoke test passed: local rendering, paging, offline zoom, mobile width, resume');
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
