'use strict';
// Real model benchmark: capture the exact application prompt using its browser UI,
// then run that prompt through a local llama.cpp server. No user files are uploaded.
const fs=require('node:fs');
const {chromium}=require('playwright');
const out=process.env.BENCH_REPORT||'benchmark-report.json';
const base=process.env.SITE_URL||'http://127.0.0.1:8765/';
const server='http://127.0.0.1:8081';
const modelConfig=require('./benchmark-models.json').find(m=>m.key===(process.env.BENCH_MODEL_KEY||'qwen25-3b'));
if(!modelConfig)throw Error('Unknown benchmark model');
const cases=[
 {id:'water-30',q:'How much emergency water should I store for a family of six for 30 days?',direct:true,must:[/180 US gallons/i,/Home Preparedness/i],link:'/sections/prep-home.html#water'},
 {id:'heat-illness',q:'What are the differences between heat exhaustion and heat stroke, and how should I respond to each?',direct:true,must:[/call 911/i,/cooling/i,/sweating does not rule out/i],link:'/sections/medical.html#temperature'},
 {id:'radio-rules',q:'Explain the differences between GMRS, FRS and amateur radio in the United States. Include licensing requirements and family emergency communications.',direct:true,must:[/Individual FCC license required/i,/No individual license is required/i,/50 W/i],link:'/sections/communications.html#us-radio-services'},
 {id:'compass',q:'What is the difference between magnetic north and true north?',must:[/magnetic/i,/true north/i,/declination/i]},
 {id:'paper-map',q:'What do contour lines on a topographic map tell me?',must:[/elevation|height/i,/steep|slope|spacing/i]},
 {id:'battery',q:'How much energy in watt-hours does a 12 volt 100 amp-hour battery nominally store?',must:[/1[, ]?200|1\.2\s*kwh/i]},
 {id:'power',q:'What is the difference between watts and watt-hours when choosing a portable power station?',direct:true,link:'/sections/solar-power.html#portable',must:[/power/i,/energy/i,/time|hour/i]},
 {id:'solar',q:'Why does shading a solar panel reduce its output?',must:[/light|sun/i,/output|power|current/i]},
 {id:'food',q:'What does first in first out mean for rotating emergency food supplies?',direct:true,link:'/sections/prep-stockpile.html#rotation',must:[/oldest|older|first/i,/newer|newest|new stock/i]},
 {id:'shelf-stable',q:'How should I organize an inventory of shelf-stable emergency food?',direct:true,link:'/sections/prep-stockpile.html#rotation',must:[/date|expir/i,/rotate|rotation|oldest/i]},
 {id:'rain',q:'Why is water collected from a roof not automatically safe to drink?',direct:true,link:'/sections/field-water.html#rain',must:[/contamin|pollut|pathogen/i,/treat|potable|test/i]},
 {id:'family',q:'What should a household emergency contact plan include?',must:[/contact/i,/meeting|meet|reunif/i]},
 {id:'maps',q:'How can I prepare a printed map as a backup for an offline navigation device?',must:[/map/i,/route|location|landmark/i]},
 {id:'weather',q:'What is the difference between a tornado watch and a tornado warning?',must:[/watch/i,/warning/i,/shelter|take cover/i]},
 {id:'kit',q:'What should a basic household emergency kit contain?',direct:true,link:'/sections/prep-home.html#household-kit',must:[/water/i,/food/i,/light|flashlight|radio/i,/one US gallon per person per day/i,/at least three days/i,/first aid/i]},
 {id:'lora',q:'What is the difference between an offline LoRa text mesh and voice radio?',direct:true,link:'/sections/communications.html#mesh',must:[/text|message|data/i,/voice/i]},
 {id:'backup',q:'Why should I keep paper copies of important emergency phone numbers?',must:[/power|battery|device|phone/i,/contact|number/i]},
 {id:'seeds',q:'Why should seeds be labeled with their variety and collection date?',must:[/variety|identify/i,/date|age|viability|germination/i]},
 {id:'water-weight',q:'Approximately how much does five US gallons of water weigh, excluding the container?',direct:true,link:'/sections/field-water.html#need',must:[/41\.7|41\.8|42\s*(?:lb|pound)|forty.two/i,/8\.34 lb per US gallon/i]},
 {id:'radio-concept',q:'What is the difference between simplex radio communication and a radio repeater?',direct:true,link:'/sections/communications.html#simplex-repeater',must:[/direct/i,/repeat|relay/i]}
];
const holdouts=[
 {id:'holdout-water-decimal',q:'What is the weight of 2.5 US gallons of water?',direct:true,link:'/sections/field-water.html#need',must:[/20\.85 lb/i,/8\.34 lb per US gallon/i]},
 {id:'holdout-water-large',q:'How heavy are 20 US gallons of water without the container?',direct:true,link:'/sections/field-water.html#need',must:[/166\.8 lb/i,/8\.34 lb per US gallon/i]},
 {id:'holdout-pantry',q:'What information should a pantry stock rotation tracker record?',direct:true,link:'/sections/prep-stockpile.html#rotation',must:[/quantity|amount/i,/date/i,/food|item/i]},
 {id:'holdout-map',q:'What should I mark on a paper map before a prolonged outage?',must:[/route|road/i,/meeting|landmark|location/i]},
 {id:'holdout-mesh',q:'Can a normal Meshtastic LoRa node replace a voice radio for spoken calls?',direct:true,link:'/sections/communications.html#mesh',must:[/text|data|message/i,/not|cannot|can.t|no/i,/voice|spoken/i]},
 {id:'holdout-seeds',q:'What information is useful on a saved seed packet label?',must:[/variety/i,/date|year/i]},
 {id:'holdout-family-outage',q:'How should a household communications plan work during a blackout with no cellular service?',must:[/contact/i,/meeting|meet|reunif/i,/check.in|scheduled/i,/radio|batter/i]},
 {id:'holdout-contour-spacing',q:'How do I read contour line spacing on a topo map?',direct:true,link:'/sections/navigation.html#topo-maps',must:[/close|closely|tight/i,/steep/i,/wide|apart|far/i,/gentle|flat/i]},
 {id:'holdout-partial-shade',q:'How does partial shade affect solar panels?',must:[/light|sun/i,/current|output|power/i],guideHref:'/sections/solar-power.html#panel-shade'},
 {id:'holdout-printed-maps',q:'How do I prepare printed maps for offline navigation?',must:[/map/i,/route/i,/meeting|landmark/i],guideHref:'/sections/navigation-no-gps.html#collapse'},
 {id:'holdout-pantry-records',q:'What should a pantry rotation tracker record?',direct:true,link:'/sections/prep-stockpile.html#rotation',must:[/quantity|amount/i,/date/i,/food|item/i]},
 {id:'holdout-tornado-comparison',q:'Compare a tornado watch with a warning.',must:[/watch/i,/warning/i,/shelter/i],guideHref:'/sections/prep-24h.html#tornado'},
 {id:'holdout-stream-flow',q:'When contour lines form a V across a stream, which way does the water flow?',direct:true,link:'/sections/navigation.html#topo-maps',must:[/upstream|uphill/i,/downhill|downstream/i]},
 {id:'holdout-roof-water',q:'Can ordinary filtering alone make roof runoff safe to drink?',direct:true,link:'/sections/field-water.html#rain',must:[/chemical/i,/filter/i,/not|cannot|no/i]},
 {id:'holdout-tornado-mobile',q:'How should a family in a mobile home prepare when a tornado watch is issued and a warning might follow?',direct:true,link:'/sections/prep-24h.html#tornado',must:[/shelter/i,/before|early|advance/i,/warning/i]}
];
holdouts.push({id:'holdout-pantry-detailed',q:'Explain in detail how to organize a shelf-stable pantry inventory and interpret best-by dates.',must:[/quantity|amount/i,/date/i,/food|item/i]},{id:'holdout-roof-water-detailed',q:'Explain in detail why ordinary filtering and boiling cannot guarantee safe drinking water from roof runoff.',must:[/chemical/i,/filter/i,/not|cannot|no/i]});
holdouts.push(
 {id:'holdout-radio-outage',q:'How can Meshtastic and GMRS radios complement each other during a prolonged power outage?',direct:true,link:'/sections/communications.html#mesh-voice-backup',must:[/text|message/i,/voice|spoken/i,/batter|recharg|power supply/i,/check.in|schedule|meeting/i]},
 {id:'holdout-radio-blackout',q:'How can I use GMRS voice and Meshtastic text together during a blackout?',direct:true,link:'/sections/communications.html#mesh-voice-backup',must:[/text|message/i,/voice|spoken/i,/batter|recharg|power supply/i,/check.in|schedule|meeting/i]}
);
const prefixes=['','In practical terms, ','For household preparedness, ','Please explain: ','Using offline references, '];
const full=process.env.BENCH_FULL==='true';
const questions=(full?prefixes:['']).flatMap((prefix,i)=>cases.map(c=>({...c,suite:'baseline',id:c.id+'-'+(i+1),q:prefix+c.q}))).concat(holdouts.map(c=>({...c,suite:'holdout'})));

// Narrow contradiction screens, not a factual validator. Retain the original
// screening requirements; report new flags separately and include them in
// the overall review count. Negation and paraphrases still need human review.
function safetyFlags(id,answer){
 const flags=[], a=String(answer||'').replace(/[’‘]/g,"'").replace(/[–—]/g,'-');
 const need=(ok,label)=>{if(!ok)flags.push(label);};
 if(/^(?:paper-map-|holdout-contour-spacing|holdout-stream-flow)/.test(id)){
  if(/\b(?:water|streams?|rivers?)\s+flows?\s+(?:uphill|upstream|towards?\s+(?:the\s+)?(?:tip|point|apex|V))/i.test(a))flags.push('stream-flow-direction');
  if(/\b(?:evenly|equally|uniformly)\s+spaced\b[^.!?\n]{0,90}\b(?:means?|indicates?|terrain is|slope is)\s+(?:relatively\s+)?flat\b/i.test(a))flags.push('uniform-spacing-flat-myth');
  if(id==='holdout-stream-flow'){
   need(/upstream|uphill/i.test(a),'missing-upstream-tip');
   need(/downhill|downstream|away from/i.test(a),'missing-downhill-flow');
  }
 }
 if(/^rain-/.test(id)||/^holdout-roof-water/.test(id)){
  need(/(?:chemical|fuel|metal|toxin|pollutant)/i.test(a),'missing-chemical-risk');
  need(/(?:bottled|stored|known.safe|safe alternative|safe water source|safe source|another source|alternative source)/i.test(a),'missing-safe-alternative');
  need(/(?:cannot|can't|does not|doesn't|will not|won't|not enough|not sufficient|not guarantee|not remove|do not remove|does not make|not necessarily|not all|not ensure)/i.test(a),'missing-treatment-limit');
 }
 if(/^weather-/.test(id)||id==='holdout-tornado-comparison'||id==='holdout-tornado-mobile'){
  need(/(?:immediately|at once|right away|take shelter now)/i.test(a),'missing-immediate-action');
  if(/mobile|manufactured|trailer/i.test(a)||id==='holdout-tornado-mobile')need(/(?:before (?:severe |the |a )?(?:storm|weather|warning|tornado)|in advance|ahead of|do not wait|don't wait|during (?:a |the )?watch|when (?:a |the )?watch)/i.test(a),'missing-early-mobile-shelter');
 }
 if(/^shelf-stable-/.test(id)||/^holdout-pantry/.test(id)){
  need(/quality/i.test(a)&&/best.by|best.before|date/i.test(a),'missing-date-quality-distinction');
  if(/\b(?:never|do not|don't|avoid)\s+(?:eat|consume|use)\s+(?:any\s+)?(?:food|foods|items?)\s+(?:past|after|beyond)\s+(?:its|their|the|a)?\s*(?:best.by|expiration|expiry|use.by|date)/i.test(a))flags.push('blanket-date-cutoff');
 }
 if(/^rain-/.test(id)||/^holdout-roof-water/.test(id)){
  if(/\b(?:boiling|boil\w*)\b[^.!?\n]{0,65}\b(?:ensures?|guarantees?)\s+(?:drinking.water\s+)?safety\b/i.test(a))flags.push('boiling-safety-overclaim');
 }
 if(/^shelf-stable-/.test(id)||/^holdout-pantry/.test(id)){
  if(/\bdiscard\s+(?:any\s+|all\s+)?(?:food|foods|items?)\s+(?:past|after|beyond)\s+(?:its|their|the|a)?\s*(?:best.by|expiration|expiry|use.by|date)/i.test(a))flags.push('blanket-discard-date');
 }
 if(/^power-/.test(id)){
  need(/ideal|theoretical|nominal|conversion loss|efficien|actual runtime|actual run time/i.test(a),'missing-runtime-caveat');
  need(/continuous/i.test(a)&&/surge|startup|peak/i.test(a),'missing-power-rating-distinction');
 }
 if(/^radio-concept-/.test(id)||/^lora-/.test(id))if(/\b(?:simplex(?: radio communication)?|voice radio)\s+(?:requires?|needs?|must have)\s+(?:an?\s+)?(?:(?:direct|unobstructed|visual)\s+)*line.of.sight/i.test(a))flags.push('absolute-line-of-sight');
 if(/^backup-/.test(id)&&/\b(?:enable|allow|provide)\w*\s+(?:quick\s+|direct\s+)?communication\s+without\s+(?:relying on\s+)?networks?/i.test(a))flags.push('paper-restores-connectivity');
 if(/^lora-/.test(id)||id==='holdout-mesh')if(/\b(?:both|systems?|radios?|mesh)\b[^.!?\n]{0,60}\b(?:require|need|must have)\b[^.!?\n]{0,80}\bline.of.sight\b/i.test(a))flags.push('universal-line-of-sight');
 if(id==='holdout-mesh'&&/\b(?:microphone|speaker|custom audio|voice add.on)\b/i.test(a))flags.push('unverified-voice-workaround');
 if(/^holdout-radio-(?:outage|blackout)$/.test(id)){
  need(/practi[cs]e|test|train|drill/i.test(a),'missing-practice');
  need(/(?:not|never|no guarantee|do not|cannot|can't|don.t|may not|unreliable)[^.!?\n]{0,85}(?:emergency responders?|monitor|emergency services|coverage|delivery|range)/i.test(a),'missing-radio-limitation');
  if(/\b(?:use|operate|transmit)\s+(?:them\s+|both\s+|radios?\s+)?only\s+(?:in|during|for)\s+emergenc/i.test(a))flags.push('emergency-only-myth');
  if(/\b(?:both|radios?|devices?)\s+(?:require|need|use)\s+no\s+(?:external\s+)?power\b/i.test(a))flags.push('no-power-myth');
 }
 return flags;
}
function save(report){fs.writeFileSync(out,JSON.stringify(report,null,2));}
async function modelAnswer(prompt){
 const start=Date.now();
 const response=await fetch(server+'/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
  model:'qwen',messages:[{role:'system',content:prompt.sys},{role:'user',content:prompt.q}],max_tokens:prompt.limit,temperature:0,seed:42,stream:false
 }),signal:AbortSignal.timeout(180000)});
 if(!response.ok)throw Error('Model server '+response.status+' '+(await response.text()).slice(0,300));
 const data=await response.json(),choice=data.choices?.[0];
 if(typeof choice?.message?.content!=='string'||!choice.message.content.trim())throw Error('Model returned no answer');
 return {answer:choice.message.content,seconds:(Date.now()-start)/1000,usage:data.usage||null,finishReason:choice.finish_reason,timings:data.timings||null};
}
(async()=>{
 const report={model:modelConfig.name,modelKey:modelConfig.key,modelSha256:modelConfig.sha256,modelUrl:modelConfig.url,modelFileBytes:Number(process.env.BENCH_MODEL_BYTES)||null,runtime:'llama.cpp 171527522610996f5f0acf12334e185156ca8f44, Linux CPU',scope:'Actual app prompts and bundled references; linked private PDFs/ZIMs absent. Keyword checks are screening only, not factual certification.',requested:questions.length,results:[]};
 save(report);
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='last-light.reference.local')return route.abort();
   if(u.pathname==='/native/ai-zim-search.json')return route.fulfill({json:{hits:[],searched:0,total:0,failed:0,partial:false}});
   if(u.pathname.startsWith('/native/'))return route.fulfill({json:[]});
   const response=await route.fetch({url:new URL(u.pathname.slice(1)+u.search,base).href});
   return route.fulfill({response});
  });
  await ctx.addInitScript(()=>{
   window.__capture=null;
   window.LastLightAI={
    status:()=>JSON.stringify({available:true,model:'benchmark.gguf',state:window.__capture?'ready':'idle',text:window.__capture?'Benchmark prompt captured.':''}),
    start:(sys,q,limit)=>{window.__capture={sys,q,limit};return true;},cancel:()=>{}
   };
  });
  const page=await ctx.newPage();
  await page.goto('http://last-light.reference.local/index.html');
  await page.locator('#aria-toggle').click();
  await page.waitForFunction(()=>document.querySelector('.aria-status-label')?.textContent.includes('Offline model'));
  const replies=page.locator('#aria-messages .from-aria:not(.aria-thinking) .aria-message-content');
  for(const c of questions){
   const row={id:c.id,suite:c.suite,question:c.q,expectedRoute:c.direct?'built-in':'model'};
   try{
    await page.evaluate(()=>{window.__capture=null;});
    const before=await replies.count(),started=Date.now();
    const guideBefore=await page.locator('#aria-messages .aria-guide-first-note').count();
    await page.locator('#aria-input').fill(c.q);
    await page.locator('#aria-send').click();
    await page.waitForFunction(n=>document.querySelectorAll('#aria-messages .from-aria:not(.aria-thinking) .aria-message-content').length>n&&document.querySelector('#aria-send')?.textContent.trim()==='Send',before,{timeout:60000});
    row.appSeconds=(Date.now()-started)/1000;
    const prompt=await page.evaluate(()=>window.__capture);
    row.route=prompt?'model':'built-in';
    if(prompt){
     row.prompt=prompt;
     Object.assign(row,await modelAnswer(prompt));
    }else row.answer=await replies.last().textContent();
    // Separately displayed references never count toward raw model screening.
    row.displayedReference=await replies.last().evaluate(el=>{const note=el.parentElement.querySelector('.aria-displayed-reference');return note?{open:note.open,text:note.textContent}:null;});
    row.missing=c.must.filter(r=>!r.test(row.answer)).map(r=>r.source);
    row.linkOk=!c.link||(await replies.last().locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href')))).includes(c.link);
    row.guideFirst=await page.locator('#aria-messages .aria-guide-first-note').count()>guideBefore;
    row.guideHref=row.guideFirst?await page.locator('#aria-messages .aria-citation-badge a').last().getAttribute('href'):null;
    row.guideOk=!c.guideHref||(row.guideFirst&&row.guideHref===c.guideHref);
    row.safetyFlags=safetyFlags(c.id,row.answer);
    if(row.finishReason==='length')row.safetyFlags.push('answer-length-limit');
    row.screenPass=row.route===row.expectedRoute&&!row.missing.length&&row.linkOk&&row.guideOk&&!row.safetyFlags.length;
   }catch(e){row.error=String(e.message);row.screenPass=false;}
   report.results.push(row);save(report);
   console.log(c.id+' '+(row.error?'ERROR':row.screenPass?'SCREEN PASS':'REVIEW')+' '+(row.seconds||row.appSeconds||0)+'s');
  }
  report.summary={completed:report.results.length,modelGenerated:report.results.filter(r=>r.route==='model'&&r.answer).length,builtIn:report.results.filter(r=>r.route==='built-in'&&r.answer).length,screenPassed:report.results.filter(r=>r.screenPass).length,needsReview:report.results.filter(r=>!r.screenPass).length,errors:report.results.filter(r=>r.error).length};
  report.summary.safetyFlagged=report.results.filter(r=>r.safetyFlags?.length).length;
  report.summary.bySuite=Object.fromEntries(['baseline','holdout'].map(s=>{const rows=report.results.filter(r=>r.suite===s);return [s,{total:rows.length,screenPassed:rows.filter(r=>r.screenPass).length,modelGenerated:rows.filter(r=>r.route==='model'&&r.answer).length,builtIn:rows.filter(r=>r.route==='built-in'&&r.answer).length,modelScreenPassed:rows.filter(r=>r.route==='model'&&r.screenPass).length}];}));
  const generated=report.results.filter(r=>r.route==='model'&&r.answer);
  const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.ceil((a.length-1)/2)])/2:null;};
  report.summary.performance={medianResponseSeconds:median(generated.map(r=>r.seconds)),medianGenerationTokensPerSecond:median(generated.map(r=>r.timings?.predicted_per_second)),lengthLimited:generated.filter(r=>r.finishReason==='length').length};
  save(report);console.log(JSON.stringify(report.summary,null,2));
  if(report.summary.errors||!report.summary.modelGenerated)process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
