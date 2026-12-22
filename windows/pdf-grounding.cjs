'use strict';
const path=require('node:path');
const {words}=require('./guide-grounding.cjs');
const limits={battery:20,balanced:40,performance:60};
function pageRange(start,profile){
 if(!Number.isSafeInteger(start)||start<1||start>1000000||!Object.hasOwn(limits,profile))throw Error('Invalid PDF start page or performance profile.');
 return {start,count:limits[profile]};
}
function rankPages(item,scan,question,profile){
 const query=words(question),candidates=[];
 for(const p of scan.pages){
  if(!Number.isSafeInteger(p.page)||p.page<scan.start||p.page>scan.end||typeof p.text!=='string')continue;
  const text=p.text.slice(0,40000).replace(/\s+/g,' ').trim();
  if(text.length<24)continue;
  // Overlapping text windows keep surrounding context when a keyword is near a boundary.
  let best=null;
  for(let i=0;i<text.length;i+=360){
   const chunk=text.slice(i,i+720).trim(),lower=chunk.toLowerCase();
   const score=query.reduce((n,w)=>n+(lower.includes(w)?1:0),0);
   if(score&&(!best||score>best.score))best={chunk,score};
  }
  if(best)candidates.push({page:p.page,...best});
 }
 candidates.sort((a,b)=>b.score-a.score||a.page-b.page);
 let remaining=profile==='battery'?1200:2400;const sources=[];
 for(const hit of candidates){
  const name=path.basename(item.file),title=(name+' — page '+hit.page).slice(0,220);
  const budget=Math.min(720,remaining-title.length-80);if(budget<100)break;
  const excerpt=hit.chunk.slice(0,budget).trim();if(excerpt.length<24)continue;
  const href='/pdfs/reader.html?'+new URLSearchParams({linked:item.id,name,page:String(hit.page)});
  sources.push({id:sources.length+1,title,href,excerpt});remaining-=title.length+excerpt.length+80;
  if(sources.length>=3)break;
 }
 return sources;
}
function coverage(scan){
 return 'Searched PDF pages '+scan.start+'–'+scan.end+' of '+scan.total+'. '+(scan.textPages===0?'No searchable text in this range (image scans may need OCR).':scan.textPages+' page(s) contained searchable text.')+(scan.skipped?' '+scan.skipped+' page(s) could not be read.':'')+(scan.end<scan.total?' Set start page to '+(scan.end+1)+' to search the next range.':'');
}
module.exports={pageRange,rankPages,coverage};
