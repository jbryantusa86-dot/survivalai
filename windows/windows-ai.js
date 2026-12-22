'use strict';
const $=id=>document.getElementById(id);
let token='',busy=false,available=false;
async function init(){
 try{const r=await fetch('/windows/ai/status');if(!r.ok)throw Error('Local AI unavailable');const d=await r.json();token=d.token;for(const book of d.zims||[]){const opt=document.createElement('option');opt.value=book.id;opt.textContent=book.name+(book.available?'':' (unavailable)');opt.disabled=!book.available;$('source').append(opt);}for(const book of d.pdfs||[]){const opt=document.createElement('option');opt.value='pdf:'+book.id;opt.textContent=book.name+(book.available?'':' (unavailable)');opt.disabled=!book.available;$('source').append(opt);}available=!!d.model?.available;
 $('model').textContent=d.model?d.model.name+(available?' · '+(d.model.size/1073741824).toFixed(2)+' GB'+(d.model.portable?' · portable link':''):' · unavailable'):'No model selected';
 $('ask').disabled=!available;
 try{const p=localStorage.getItem('ll-win-ai-profile');if(['battery','balanced','performance'].includes(p))$('profile').value=p;}catch{}
 updateRange();
 }catch(e){$('model').textContent=e.message;}
}
function showSources(items){
 $('refs').replaceChildren();
 for(const item of items){const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');a.href=item.href;a.textContent='['+item.id+'] '+item.title;p.className='excerpt';p.textContent=item.excerpt;li.append(a,p);$('refs').append(li);}
 if(!items.length)$('refs').textContent='No matching reference passages found.';
}
function updateRange(){$('pdf-range').hidden=!$('source').value.startsWith('pdf:');$('range-limit').textContent='Searches up to '+({battery:20,balanced:40,performance:60}[$('profile').value]||40)+' pages.';}
function setBusy(value){busy=value;$('ask').disabled=value||!available;$('search').disabled=value;$('stop').disabled=!value;$('source').disabled=value;$('profile').disabled=value;$('start-page').disabled=value;}
async function references(){
 const q=$('question').value.trim();if(!q||busy)return;
 setBusy(true);$('coverage').textContent='';$('refs').replaceChildren();$('answer').textContent='';$('status').textContent='Searching selected reference locally…';
 try{const r=await fetch('/windows/ai/references?'+new URLSearchParams({q,profile:$('profile').value,source:$('source').value,startPage:$('start-page').value}));const d=await r.json();if(!r.ok)throw Error(d.error||'Reference search unavailable');
 showSources(d.sources);$('coverage').textContent=d.coverage||'';$('status').textContent='Reference search complete.';
 }catch(e){$('status').textContent=e.message;}
 finally{setBusy(false);}
}
async function post(route,body){
 const r=await fetch('/windows/ai/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-LL-Token':token},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Local request failed');return d;
}
$('profile').addEventListener('change',()=>{try{localStorage.setItem('ll-win-ai-profile',$('profile').value);}catch{}updateRange();});
$('source').addEventListener('change',updateRange);
$('search').addEventListener('click',references);
$('ask').addEventListener('click',async()=>{
 const q=$('question').value.trim();if(!q||busy||!available)return;
 setBusy(true);$('coverage').textContent='';$('answer').textContent='';$('status').textContent='Searching references, then loading model and generating locally…';$('refs').replaceChildren();
 try{const d=await post('ask',{question:q,profile:$('profile').value,source:$('source').value,startPage:Number($('start-page').value)});$('answer').textContent=d.answer;showSources(d.sources);$('coverage').textContent=d.coverage||'';$('status').textContent='Local answer complete'+(Number.isFinite(d.generationMs)?' in '+(d.generationMs/1000).toFixed(1)+' seconds':'')+'. Check the excerpts and original source; citations can be wrong.';}
 catch(e){$('status').textContent=e.message;}
 finally{setBusy(false);}
});
$('stop').addEventListener('click',async()=>{try{$('status').textContent='Stopping local request…';await post('stop',{});}catch(e){$('status').textContent=e.message;}});
init();



