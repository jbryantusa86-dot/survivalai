'use strict';
const assert=require('node:assert/strict');
const http=require('node:http');
const {articlePath,articleLink,results,passages,searchEngine,readBounded}=require('./zim-grounding.cjs');
(async()=>{
 const prefix='/ll-12345678-1234-1234-1234-123456789abc/';
 const paths=[];
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');paths.push(u.pathname);
  if(u.pathname===prefix+'catalog/v2/entries')return res.end('<feed><entry><link rel="alternate" href="'+prefix+'content/actual-book/home"/></entry></feed>');
  if(u.pathname===prefix+'search'){
   assert.equal(u.searchParams.get('books.name'),'actual-book');assert.equal(u.searchParams.get('pattern'),'orchard');
   return res.end('<a href="'+prefix+'content/actual-book/second"><b>Portable orchard reference</b></a><a href="https://example.com/content/actual-book/second">Remote</a><a href="'+prefix+'content/actual-book/second">Duplicate</a>');
  }
  if(u.pathname===prefix+'content/actual-book/second')return res.end('<html><script><p>orchard bogus marker in script</p></script><p>Orchard lantern reference marker.</p><p>Completely unrelated paragraph.</p></html>');
  if(u.pathname===prefix+'huge')return res.end('x'.repeat(8192));
  if(u.pathname===prefix+'redirect'){res.writeHead(302,{Location:'https://example.com/'});return res.end();}
  res.writeHead(404);res.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port+prefix,signal=new AbortController().signal;
  assert.equal(articlePath('content/book/Foo%20bar'),'content/book/Foo%20bar');
  for(const bad of ['../content/book/a','content/book/../a','content/book/%2e%2e/a','content/book/%2fetc','content/book/a?x','content/book/a#frag','content/book/a\\b','content/book/'])assert.equal(articlePath(bad),null,bad);
  assert.equal(articleLink('https://example.com/content/book/a',base),null);
  assert.equal(articleLink('/content/book/a',base),null);
  assert.equal(articleLink('content/book/a',base),'content/book/a');
  assert.equal(results('<a href="content/book/a">Article</a><a href="content/book/a">Duplicate</a>',base).length,1);
  assert.equal(passages('<script><p>orchard fake marker</p></script><p>orchard real reference marker</p>','orchard'),'orchard real reference marker');
  assert.equal(passages('<p>unrelated text of decent length</p>','orchard'),'');
  const item={id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',file:'different-file-name.zim'};
  const sources=await searchEngine(base,item,'orchard','battery',signal);
  assert.equal(sources.length,1);assert(sources[0].excerpt.includes('Orchard lantern'));assert(!sources[0].excerpt.includes('bogus'));
  assert.equal(new URL(sources[0].href,'lastlight://desktop/').searchParams.get('article'),'content/actual-book/second');
  assert.equal(paths.filter(p=>p.includes('/content/')).length,1);
  await assert.rejects(readBounded(base+'huge',base,signal,100),/too large/);
  await assert.rejects(readBounded(base+'redirect',base,signal));
  await assert.rejects(readBounded('https://example.com/',base,signal),/blocked/);
  const controller=new AbortController();controller.abort();await assert.rejects(searchEngine(base,item,'orchard','battery',controller.signal));
  console.log('ZIM grounding: bounded local retrieval, passage filtering, article links, cancellation and redirect blocking passed');
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
