'use strict';
const {allowed,startReader,resolveEngine}=require('./kiwix-reader.cjs');
const path=require('node:path');
const {words,plain}=require('./guide-grounding.cjs');
function articlePath(value){
 if(typeof value!=='string'||value.length>2048||!/^content\/[^/?#]+\/.+/.test(value)||/[?#\\\x00-\x20]/.test(value))return null;
 try{if(value.split('/').some(p=>{const d=decodeURIComponent(p);return !d||d==='.'||d==='..'||/[\\/\x00-\x1f]/.test(d)}))return null;}catch{return null;}
 return value;
}
function articleLink(href,base){
 try{
  const url=new URL(href,base+'search'),root=new URL(base);
  if(!allowed(url.href,base)||url.search)return null;
  return articlePath(url.pathname.slice(root.pathname.length));
 }catch{return null;}
}
function attr(tag,name){const m=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27)','i').exec(tag);return m?plain(m[1]??m[2]):'';}
function results(html,base){
 const out=[],seen=new Set();
 for(const m of html.matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a\s*>/gi)){
  const article=articleLink(attr(m[1],'href'),base),title=plain(m[2]).slice(0,160);
  if(!article||!title||seen.has(article))continue;
  seen.add(article);out.push({article,title});if(out.length>=6)break;
 }
 return out;
}
function passages(html,question){
 const cleaned=html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|svg|figure|nav|footer|header|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
 const query=words(question);
 const ranked=Array.from(cleaned.matchAll(/<(p|li|tr)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi),m=>plain(m[2])).filter(s=>s.length>=24&&s.length<=4000)
 .map((s,i)=>({s,i,score:query.reduce((n,w)=>n+(s.toLowerCase().includes(w)?1:0),0)})).filter(x=>x.score>0);
 ranked.sort((a,b)=>b.score-a.score||a.i-b.i);
 return ranked.slice(0,2).map(x=>x.s.slice(0,520)).join('\n');
}
async function readBounded(url,base,signal,max=2*1024*1024){
 if(!allowed(url,base))throw Error('Non-local Kiwix request blocked.');
 const response=await fetch(url,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(5500)])});
 if(!response.ok){await response.body?.cancel();throw Error('Kiwix returned '+response.status);}
 if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw Error('Kiwix response too large.');}
 if(!response.body)throw Error('Empty Kiwix response.');
 const reader=response.body.getReader();let size=0;const parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('Kiwix response too large.');parts.push(Buffer.from(value));}}
 finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(parts).toString('utf8');
}
async function searchEngine(base,item,question,profile,signal){
 const terms=words(question).slice(0,8).join(' ');
 if(!terms)return [];
 const catalog=await readBounded(base+'catalog/v2/entries',base,signal,256*1024);
 // A single-archive server advertises its content root in the OPDS entry.
 const bookLinks=Array.from(catalog.matchAll(/<link\b([^>]*?)\/?\s*>/gi),m=>attr(m[1],'href'));
 let book='';
 for(const href of bookLinks){try{const u=new URL(href,base),b=new URL(base);
  if(!allowed(u.href,base))continue;
  const match=/^content\/([^/]+)(?:\/|$)/.exec(u.pathname.slice(b.pathname.length));
  if(match){book=decodeURIComponent(match[1]);break;}
 }catch{}}
 if(!book)book=path.basename(item.file,'.zim');
 const search=new URL('search',base);search.searchParams.set('books.name',book);search.searchParams.set('pattern',terms);
 const html=await readBounded(search.href,base,signal,512*1024);
 const hits=results(html,base);const selected=[];let remaining=profile==='battery'?1200:2400;
 for(const hit of hits){
  signal.throwIfAborted();
  const title=(hit.title+' — '+path.basename(item.file)).slice(0,220);
  const budget=Math.min(850,remaining-title.length-80);if(budget<100)break;
  try{
   const article=await readBounded(new URL(hit.article,base).href,base,signal);
   const excerpt=passages(article,question).slice(0,budget).trim();
   if(!excerpt)continue;
   selected.push({id:selected.length+1,title,href:'/open-zim.html?'+new URLSearchParams({id:item.id,article:hit.article}),excerpt});
   remaining-=title.length+excerpt.length+80;if(selected.length>=3)break;
  }catch(e){signal.throwIfAborted();}
 }
 return selected;
}
async function retrieveZim(resources,zims,id,question,profile,signal){
 const item=zims.items.find(x=>x.id===id);if(!item)throw Error('Select a linked Kiwix archive.');
 let engine;
 try{
  signal.throwIfAborted();
  engine=await startReader(await resolveEngine(resources),zims.original(item),{signal});
  signal.throwIfAborted();
  return await searchEngine(engine.base,item,question,profile,signal);
 }finally{engine?.stop();}
}
module.exports={articlePath,articleLink,results,passages,searchEngine,retrieveZim,readBounded};
