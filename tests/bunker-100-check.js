// Deterministic question-level regression checks, not generated-answer evaluation.
// Synthetic retrieval fixtures deliberately isolate the ranking stage.
function run(h) {
 const checks=[];
 const add=(category,q,fn)=>checks.push({category,q,fn});
 for(const people of [1,2,4,6,8])for(const days of [3,7,14,30,90]){
  const q='How much emergency water should I store for '+people+' people for '+days+' days?';
  add('water calculation',q,()=>h.waterStorageAnswer(q)?.includes('= '+(people*days).toLocaleString('en-US')+' US gallons minimum'));
 }
 const exclusions=[
 'How do I disinfect stored water for an emergency?',
 'How do I boil stored water during an emergency?',
 'How do I filter stored water for a family?',
 'How do I purify stored water for a household?',
 'Is chemical contamination in stored water dangerous during an emergency?',
 'Can bleach disinfect stored water for a family?',
 'How do I repair a water heater used for emergency storage?',
 'Can rainwater be stored for emergency drinking?',
 'What pipe should I use for emergency water storage?',
 'What plumbing is required for emergency water storage?',
 'What tank sizing is needed for emergency water storage?',
 'How do I store food for a family for 30 days?',
 'How do I store batteries for an emergency?',
 'What is a compass bearing?',
 'How do I test contaminated stored water for an emergency?'
 ];
 for(const q of exclusions)add('route isolation',q,()=>h.waterStorageAnswer(q)===null);
 const topics=[
 ['Heat exhaustion','What is heat exhaustion?','How do I recognize heat exhaustion?'],
 ['Carbon monoxide','What is carbon monoxide?','How can I recognize carbon monoxide exposure?'],
 ['Battery storage','How should I manage battery storage?','How should I store batteries safely?'],
 ['Compass bearings','How do I read compass bearings?','What is a compass bearing?'],
 ['Food rotation','How do I manage food rotation?','Explain food rotation for my household.'],
 ['Flood evacuation','How do I prepare for flood evacuation?','Explain flood evacuation planning.'],
 ['Tornado warning','What is a tornado warning?','Explain tornado warnings and shelter.'],
 ['Smoke alarms','How do smoke alarms work?','What is a smoke alarm?'],
 ['Solar panels','How do solar panels work?','What is a solar panel?'],
 ['Water filtration','Explain water filtration.','How does water filtration work?'],
 ['First aid kit','What is a first aid kit?','How do I organize first aid kits?'],
 ['Winter clothing','What is winter clothing?','Explain winter clothing layers.'],
 ['Emergency radio','How do I choose an emergency radio?','How do emergency radios work?'],
 ['Rainwater collection','Explain rainwater collection.','How does rainwater collection work?'],
 ['Seed saving','Explain seed saving.','How does seed saving work?'],
 ['Food preservation','Explain food preservation.','What is food preservation?'],
 ['Family communication','Explain family communication.','How do I plan family communication?'],
 ['Vehicle payload','Explain vehicle payload.','How do I calculate vehicle payload?'],
 ['Refrigerator temperature','What is refrigerator temperature?','How do I monitor refrigerator temperatures?'],
 ['Map symbols','Explain map symbols.','What is a map symbol?']
 ];
 // Synthetic text includes explicit subject terms, plus a few normal variations.
 const fixtures=topics.map(([title],i)=>({title,text:title+' reference: '+title+'. '+(i===2?'Battery storage and safely store batteries.':i===6?'Shelter and tornado warnings.':i===11?'Winter clothing layers.':i===16?'Family communication plan.':''),type:['pdf','zim','original'][i%3]}));
 const pdfs=fixtures.filter(x=>x.type==='pdf').map(x=>({book:x.title,text:x.text}));
 const zims=fixtures.filter(x=>x.type==='zim').map(x=>({title:x.title,text:x.text}));
 const original=fixtures.filter(x=>x.type==='original').map(x=>({s:x.title,t:x.text}));
 const titleOf=x=>x?.h.book||x?.h.title||x?.h.s;
 for(const [title,...questions] of topics)for(const q of questions)add('fixture retrieval',q,()=>titleOf(h.rankAndroidEvidence(q,pdfs,zims,original)[0])===title);
 const duplicateSource={id:'archive-a',path:'solar',book:'Solar reference',title:'Solar panels',text:'Solar panels convert sunlight to electricity.'};
 add('source identity','Repeated exact Kiwix article',()=>h.rankAndroidEvidence('solar panels',[],[duplicateSource,{...duplicateSource}],[]).length===1);
 add('source identity','Distinct titles with identical text and no locator',()=>h.rankAndroidEvidence('solar panels',[],[{title:'Solar panels A',text:duplicateSource.text},{title:'Solar panels B',text:duplicateSource.text}],[]).length===2);
 // Separate source identity from the model's compact prompt budget.
 const sameArchiveTitle=()=>h.rankAndroidEvidence('solar panels',[],[duplicateSource,{...duplicateSource,id:'archive-b'}],[]);
 add('source identity','Identical excerpts from different archives retain both source identities',()=>{const r=sameArchiveTitle();return r.length===2&&new Set(r.map(x=>x.h.id)).size===2;});
 add('source identity','Reference-only mode preserves distinct archives with identical excerpts',()=>{const r=h.selectAndroidEvidence(sameArchiveTitle(),false,true,false);return r.length===2&&new Set(r.map(x=>x.h.id)).size===2;});
 add('source identity','Detailed AI prompt does not repeat the same excerpt across archives',()=>h.selectAndroidEvidence(sameArchiveTitle(),true,false,true).length===1);
 add('source identity','Detailed answer distinguishes archives with same title and different relevant passages',()=>{const r=h.rankAndroidEvidence('solar panels',[],[duplicateSource,{...duplicateSource,id:'archive-b',text:'Solar panels produce electricity when sunlight reaches the cells.'}],[]);const selected=h.selectAndroidEvidence(r,true,false,true);return selected.length===2&&new Set(selected.map(x=>x.h.id)).size===2;});
 add('source identity','Detailed AI prompt prefers independent relevant evidence over repeated text',()=>{const r=h.rankAndroidEvidence('solar panels',[],[duplicateSource,{...duplicateSource,id:'archive-b'},{...duplicateSource,id:'archive-c',text:'Solar panels produce electricity when sunlight reaches the cells.'}],[]);const selected=h.selectAndroidEvidence(r,true,false,true);return selected.length===2&&selected[1].h.id==='archive-c';});
 const unrelated=['What is a violin concerto?','Explain Renaissance painting.','What is a lunar eclipse?','How does a sewing machine work?','What is a ballet recital?','Explain algebraic topology.','What is a coral reef?','How do penguins migrate?','Explain ceramic glazing.','What is a jazz chord?','How does a telescope work?','What is a parliamentary coalition?','Explain poetry meter.','What is a prime number?','What is a chess opening?','Explain ocean tides.','What is a dental crown?','What is a butterfly chrysalis?','Explain classical sculpture.','What is a violin bow?'];
 for(const q of unrelated)add('irrelevant reference rejection',q,()=>h.rankAndroidEvidence(q,pdfs,zims,original).length===0);
 // Keep the original 100 checks; add independent prompt-context regression cases.
 for(const [q,expected] of [["Why?",true],["Why does that happen?",true],["Why is it unsafe?",true],["Why not?",true],["What about winter?",true],["Continue",true],["Why does shading a solar panel reduce its output?",false],["Why is water collected from a roof not automatically safe to drink?",false],["Why should seeds be labeled with their variety and collection date?",false],["Why should I keep paper copies of important emergency phone numbers?",false],["What is magnetic declination?",false],["Why are batteries rated in amp-hours?",false]])add('follow-up context isolation',q,()=>h.isAndroidFollowUp(q)===expected);
 const guideEntry={title:'Topographic Maps',file:'sections/navigation.html',anchor:'#topo-maps',content:'contour lines elevation map scale',tags:['topographic','contour']};
 const guideQ='What do contour lines on a topographic map tell me?';
 const candidates=[{...guideEntry,file:'https://example.org/sections/navigation.html'},{...guideEntry,anchor:''},{...guideEntry,file:'sections/security.html'},guideEntry];
 add('bundled guide retrieval','Only local allowed anchored sections',()=>h.guideCandidates(guideQ,candidates).length===1&&h.guideCandidates(guideQ,candidates)[0]===guideEntry);
 add('bundled guide retrieval','Reject unrelated topic',()=>h.guideCandidates('What is a violin concerto?',[guideEntry]).length===0);
 add('bundled guide retrieval','Select relevant actual text',()=>h.guideSnippet(guideQ,guideEntry,['Contour lines connect points of equal elevation.','Lines close together = steep slope. Lines far apart = gentle slope.','Unrelated appendix']).text.includes('steep slope'));
 add('bundled guide retrieval','Bound passage size',()=>h.guideSnippet(guideQ,guideEntry,['Contour lines connect points of equal elevation. '.repeat(30)]).text.length<=520);
 add('bundled guide retrieval','No empty excerpt',()=>h.guideSnippet(guideQ,guideEntry,[])===null);
 add('bundled guide retrieval','Reject title-only match',()=>h.guideSnippet(guideQ,guideEntry,['An unrelated appendix on pottery.'])===null);
 for(const [ai,potable,library,expected] of [[true,true,false,true],[true,true,true,false],[false,true,false,false],[true,false,false,false]])
  add('water evidence isolation',JSON.stringify({ai,potable,library}),()=>h.curatedWaterOnly(ai,potable,library)===expected);
 const urgentEntry={title:'Tornado Warning — Shelter Immediately',content:'tornado warning shelter',urgent:true};
 const urgentQ='What is a tornado warning?';
 const urgentBlocks=['Shelter immediately in a basement or small interior room on the lowest floor.','Stay away from windows.','Additional details. '.repeat(50),'Tornado warning means a tornado warning has been issued.'];
 add('urgent evidence preservation','Retain opening protective action',()=>h.guideSnippet(urgentQ,urgentEntry,urgentBlocks)?.text.startsWith('Shelter immediately'));
 add('urgent evidence preservation','Keep urgent excerpt bounded',()=>h.guideSnippet(urgentQ,urgentEntry,urgentBlocks)?.text.length<=520);
 add('urgent evidence preservation','No relevance bypass',()=>h.guideSnippet('What is a violin concerto?',urgentEntry,urgentBlocks)===null);
 const weightCases=[['How much does 2.5 US gallons of water weigh?', '20.85 lb'],['Weight of twelve gallons of water', '100.08 lb'],['How heavy are 20 US gallons of water without the container?', '166.8 lb'],['How much does five US gallons of water weigh, excluding the container?', '41.7 lb']];
 for(const [q,w] of weightCases)add('deterministic water weight',q,()=>h.waterWeightAnswer(q)?.includes(w));
 for(const q of ['How much does five imperial gallons of water weigh?','Weight of five gallons of seawater','Weight of five gallons of water including the container','Can my floor support 50 gallons of water weight?','How much water should I store for five people?','What does my reference library say five gallons of water weigh?','Weight of half a gallon of water','Weight of 1/2 gallon of water','Weight of 1,000 gallons of water','How much does 2 gallons of water weigh in kilograms?'])add('water weight route isolation',q,()=>h.waterWeightAnswer(q)===null);
 add('bundled source specificity','Reject blood-collection labels as seed evidence',()=>!h.relevantGeneralBundled('Why should seeds be labeled with variety and collection date?',{s:'Emergency War Surgery',t:'Label with variety and collection date'}));
 add('bundled source specificity','Reject reverse print copies as emergency phone evidence',()=>!h.relevantGeneralBundled('Why keep paper copies of emergency phone numbers?',{s:"Henley's Formulas, Recipes & Processes",t:'Paper copies of phone numbers'}));
 add('bundled source specificity','Accept relevant manual and passage',()=>h.relevantGeneralBundled('How do I use a compass bearing?',{s:'Compass navigation manual',t:'Use a compass to follow a bearing.'}));
 for(const q of ['How much does twenty five gallons of water weigh?','How much does one hundred five gallons of water weigh?','How much does 5 to 10 gallons of water weigh?','How much does negative five gallons of water weigh?','Weight of two point five gallons of water','Weight of 5 or 10 gallons of water'])add('water weight quantity ambiguity',q,()=>h.waterWeightAnswer(q)===null);
 add('water weight quantity ambiguity','Unambiguous standalone quantity retained',()=>h.waterWeightAnswer('What is the weight of five US gallons of water?')?.includes('41.7 lb'));
 const contactEntry={file:'sections/communications.html',anchor:'#family-comms',title:'Family communications plan',content:'family emergency contacts phone numbers paper copies battery failure device backup meeting points'};
 add('guide query normalization','Retain phone and paper concepts despite generic modifiers',()=>h.guideCandidates('Why should I keep paper copies of important emergency phone numbers?',[contactEntry]).length===1);
 const mapEntry={file:'sections/navigation-no-gps.html',anchor:'#collapse',title:'Paper map backup and navigation during extended outages',content:'prepare printed paper maps mark backup offline navigation device alternate routes flood hazards official road closures meeting points location landmarks'};
 add('guide query normalization','Paper map backup query finds relevant topic',()=>h.guideCandidates('What should I mark on a paper map before a prolonged outage?',[mapEntry]).length===1);
 const kitQ='What should a basic household emergency kit contain?';
 for(const prefix of ['', 'In practical terms, ', 'For household preparedness, ', 'Please explain: ', 'Using offline references, ']){
  add('household kit route',prefix+kitQ,()=>h.householdKitQuery(prefix+kitQ));
  add('guide normalization',prefix+'What is the difference between a tornado watch and a tornado warning?',()=>h.guideQuery(prefix+'What is the difference between a tornado watch and a tornado warning?')===h.guideQuery('What is the difference between a tornado watch and a tornado warning?'));
 }
 for(const q of ['What should a vehicle emergency kit contain?','What should my home first aid kit contain?','What emergency supplies should I buy for my household for six months?','What does my reference library say a household emergency kit should contain?','What is the price of a household emergency kit?','How should I program a radio?'])add('household kit route isolation',q,()=>!h.householdKitQuery(q));
 for(const q of ['What should a household emergency contact plan include if cellular service and electricity are unavailable?','How do I make a family communications plan for a blackout?','What should a household emergency contact plan include?','What should a family communication plan include?','Using offline references, What should a household emergency contact plan include?'])add('family guide-first routing',q,()=>h.generalFamilyPlan(q));
 for(const q of ['What should a household emergency kit contain?','How do I program a GMRS radio for a family communications plan?','What does my library say about a household emergency contact plan?','Quote a family communications plan from a book','Search my PDFs for a family contact plan','Create a family communications plan for six people','Compare satellite devices for a family communications plan','Make a detailed family communications plan','What should a school family contact plan include?','What is magnetic north?','Why keep paper copies of emergency phone numbers?','How much should I budget for a family communications plan?'])add('family guide-first isolation',q,()=>!h.generalFamilyPlan(q));
 const guideFirstCases=[["What do contour lines on a topographic map tell me?","/sections/navigation.html#topo-maps"],["How do I read contour line spacing on a topo map?","/sections/navigation.html#topo-maps"],["Explain what contour lines indicate about elevation.","/sections/navigation.html#topo-maps"],["What does FIFO mean for food supplies?","/sections/prep-stockpile.html#rotation"],["How should I organize my shelf-stable food inventory?","/sections/prep-stockpile.html#rotation"],["What should a pantry rotation tracker record?","/sections/prep-stockpile.html#rotation"],["Why does shading a solar panel reduce its output?","/sections/solar-power.html#panel-shade"],["How does partial shade affect solar panels?","/sections/solar-power.html#panel-shade"],["What happens to solar panel power output in shadows?","/sections/solar-power.html#panel-shade"],["What should I mark on a paper map before a prolonged outage?","/sections/navigation-no-gps.html#collapse"],["How do I prepare printed maps for offline navigation?","/sections/navigation-no-gps.html#collapse"],["What is the difference between a tornado watch and a tornado warning?","/sections/prep-24h.html#tornado"],["Compare a tornado watch with a warning.","/sections/prep-24h.html#tornado"],["Using offline references, What do contour lines on a topographic map tell me?","/sections/navigation.html#topo-maps"],["What should a household emergency contact plan include?","/sections/communications.html#family-comms"]];
 for(const [q,href] of guideFirstCases)add('expanded guide-first routing',q,()=>h.guideFirstTopic(q)?.href===href);
 for(const q of ["Quote my book about contour lines on a topo map.","What contour interval in feet should I use on my topo map?","Calculate the elevation from contour lines on a map.","How do I read contour lines to identify a valley?","What is the safest way to eat expired pantry food using FIFO?","How should I rotate frozen meat?","How many months should I store shelf-stable food in my inventory?","How should I wire two solar panels with partial shade?","What MPPT controller should I buy for shaded solar panels?","What percentage of output is lost when a solar panel is shaded?","How do I download offline maps and prepare paper maps?","What coordinates should I mark on a paper map for an outage?","Is there a tornado watch or warning in my area today?","What should I do during a tornado warning in a mobile home?","What does my library say about a tornado watch and warning?","Explain contour lines on a topographic map and how to organize pantry food inventory.","Create a detailed family communications plan.","How do I repair a radio?","What is a violin concerto?"])add('expanded guide-first isolation',q,()=>h.guideFirstTopic(q)===null);
 for(const [s,stopped,elapsed,unchanged,expected] of [[{"available":true,"state":"ready","text":"complete"},false,120000,65000,"ready"],[{"available":true,"state":"ready","text":""},false,120000,65000,"empty"],[{"available":true,"state":"ready","text":"complete"},true,120000,65000,"stopped"],[{"available":true,"state":"error","error":"failure"},false,120000,65000,"error"],[{"available":true,"state":"stopped","text":"fragment"},false,120000,65000,"stopped"],[{"available":false,"state":"loading"},false,1000,1000,"disconnected"],[{"available":true,"state":"loading","text":""},false,89999,89999,"running"],[{"available":true,"state":"processing","text":""},false,90000,90000,"first-text-timeout"],[{"available":true,"state":"generating","text":"partial"},false,120000,59999,"running"],[{"available":true,"state":"generating","text":"partial"},false,120000,60000,"generation-stall"],[{"available":true,"state":"generating","text":"partial"},true,1000,1000,"stopped"],[{"available":true,"state":"generating","text":"partial"},false,240000,10,"running"],[{"available":true,"state":"ready","text":"  "},false,1000,1000,"empty"]])add('native inference watchdog',JSON.stringify({s,stopped,elapsed,unchanged}),()=>h.androidInferenceOutcome(s,stopped,elapsed,unchanged)===expected);
 for(const outcome of ['stopped','disconnected','error','empty','first-text-timeout','generation-stall','start-rejected'])add('inference fallback integrity',outcome,()=>{const message=h.androidFallbackMessage(outcome,{text:'INCOMPLETE MODEL FRAGMENT'},'REFERENCE PASSAGE');return message.includes('REFERENCE PASSAGE')&&!message.includes('INCOMPLETE MODEL FRAGMENT');});
 for(const [href,water,expected] of [['/sections/navigation.html#topo-maps',false,'water flows downhill away'],['/sections/prep-24h.html#tornado',false,'before severe weather'],['/sections/prep-stockpile.html#rotation',false,'quality, not safety'],[null,true,'does not remove toxic chemicals'],['/sections/solar-power.html#panel-shade',false,'']])add('source safety constraints',String(href),()=>expected?h.guideSafetyInstruction(href,water).includes(expected):h.guideSafetyInstruction(href,water)==='');
 for(const q of ["Why is water collected from a roof not automatically safe to drink?","Can ordinary filtering alone make roof runoff safe to drink?","Is rainwater safe to drink?","Can I drink roof runoff?"])add('reviewed roof reference',q,()=>h.reviewedReferenceTopic(q)?.selector==='#roof-water-safety');
 for(const q of ["How should I organize my shelf-stable food inventory?","What does first in first out mean for rotating emergency food supplies?","What information should a pantry stock rotation tracker record?","What should a pantry rotation tracker record?"])add('reviewed pantry reference',q,()=>h.reviewedReferenceTopic(q)?.selector==='#pantry-rotation-reference');
 for(const q of ["Explain in detail why roof runoff is unsafe to drink.","How can I treat roof runoff to drink?","Can I drink roof runoff after using bleach?","Can I drink roof runoff? Search my library.","What does my book say about pantry rotation?","How should I rotate frozen meat?","How should I organize a pantry food inventory and how do I treat roof runoff for drinking?","How do I calculate rainwater collection capacity?"])add('reviewed route isolation',q,()=>h.reviewedReferenceTopic(q)===null);
 for(const [q,selector] of [['When contour lines form a V across a stream, which way does the water flow?','#contour-stream-reference'],['What is the difference between watts and watt-hours when choosing a portable power station?','#portable-power-reference'],['What is the difference between simplex radio communication and a radio repeater?','#simplex-repeater'],['How can I use GMRS voice and Meshtastic text together during a blackout?','#mesh-voice-reference'],['How should a family in a mobile home prepare when a tornado watch is issued and a warning might follow?','#tornado-watch-reference']])add('reviewed technical reference',q,()=>h.reviewedReferenceTopic(q)?.selector===selector);
 for(const [q,selector] of [['How do I read contour line spacing on a topo map?','#contour-stream-reference'],['Can a normal Meshtastic LoRa node replace a voice radio for spoken calls?','#mesh-text-reference']])add('release reference checks',q,()=>h.reviewedReferenceTopic(q)?.selector===selector);
 for(const q of ["Can ordinary filtering alone make roof runoff safe to drink?","Explain in detail why roof runoff is unsafe to drink."])add('roof drinking intent without water token',q,()=>h.roofDrinkingIntent(q));
 for(const [q,href] of [["Can a normal Meshtastic LoRa node replace a voice radio for spoken calls?","/sections/communications.html#mesh"],["What is the difference between watts and watt-hours when choosing a portable power station?","/sections/solar-power.html#portable"]])add('technical source retrieval',q,()=>h.guideFirstTopic(q)?.href===href);
 for(const q of ["prepare for a power outage","Explain in detail how to prepare for a power outage","What supplies should my family have for a blackout?","How do I prepare my household for loss of power?"])add('general outage routing',q,()=>h.householdOutageQuery(q));
 for(const q of ["How can Meshtastic and GMRS radios complement each other during a prolonged power outage?","How can I use GMRS voice and Meshtastic text together during a blackout?","How can LoRa and GMRS work together for communication when the grid goes down?","What are the benefits of using Meshtastic alongside GMRS for backup communications?"])add('combined radio routing',q,()=>!h.householdOutageQuery(q)&&h.guideFirstTopic(q)?.href==='/sections/communications.html#mesh-voice-backup');
 for(const q of ["How do I program GMRS and Meshtastic during a blackout?","How do I choose an antenna for GMRS and Meshtastic?","Compare GMRS licensing requirements with Meshtastic.","How should I use GMRS and Meshtastic during a blackout? Search my library.","How should I use GMRS and Meshtastic during a blackout and keep insulin refrigerated?"])add('combined radio isolation',q,()=>h.guideFirstTopic(q)===null);
 for(const q of ["How long will food remain safe in my freezer during a power outage?","How can I use a power station during a blackout?","How do I run my CPAP when the grid goes down?","How can I operate my generator during a power outage?","How should I use paper maps during a power outage?","What should I do about water treatment during a blackout?","How should I prepare for a blackout? Search my library.","What does my book recommend for a power outage?","How can I plan radio communications during a power outage?","How do I recharge radio batteries during a power outage?"])add('specialist outage isolation',q,()=>!h.householdOutageQuery(q));
 const summary={},failures=[];
 for(const c of checks){const group=summary[c.category]||={passed:0,total:0};group.total++;let ok=false;try{ok=!!c.fn();}catch(e){}if(ok)group.passed++;else failures.push({category:c.category,q:c.q});}
 return {total:checks.length,passed:checks.length-failures.length,summary,failures};
}

if(typeof module!=='undefined')module.exports=run;
if(typeof require!=='undefined'&&require.main===module){
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const bot=fs.readFileSync(path.join(__dirname,'../assets/js/bunker-bot.js'),'utf8');
 const start=bot.indexOf('  function waterStorageAnswer(q)'),end=bot.indexOf('  function showSelectedOriginal(hits)');
 if(start<0||end<=start)throw Error('Evidence helpers unavailable');
 const h=vm.runInNewContext(bot.slice(start,end)+'\n({waterStorageAnswer,rankAndroidEvidence,selectAndroidEvidence,isAndroidFollowUp,guideCandidates,guideSnippet,curatedWaterOnly,waterWeightAnswer,relevantGeneralBundled,guideQuery,householdKitQuery,generalFamilyPlan,guideFirstTopic,androidInferenceOutcome,androidFallbackMessage,guideSafetyInstruction,roofDrinkingIntent,reviewedReferenceTopic,householdOutageQuery,combinedRadioTopic})');
 const result=run(h);console.log(JSON.stringify(result,null,2));
 if(result.total!==296||result.failures.length)process.exitCode=1;
}
