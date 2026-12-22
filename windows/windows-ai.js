'use strict';
const $=id=>document.getElementById(id);
let token='',busy=false,available=false;
async function init(){
 try{const r=await fetch('/windows/ai/status');if(!r.ok)throw Error('Local AI unavailable');const d=await r.json();token=d.token;for(const book of d.zims||[]){const opt=document.createElement('option');opt.value=book.id;opt.textContent=book.name+(book.available?'':' (unavailable)');opt.disabled=!book.available;$('source').append(opt);}available=!!d.model?.available;
 $('model').textContent=d.model?d.model.name+(available?' · '+(d.model.size/1073741824).toFixed(2)+' GB'+(d.model.portable?' · portable link':''):' · unavailable'):'No model selected';
 $('ask').disabled=!available;
 try{const p=localStorage.getItem('ll-win-ai-profile');if(['battery','balanced','performance'].includes(p))$('profile').value=p;}catch{}
 }catch(e){$('model').textContent=e.message;}
}
function showSources(items){
 $('refs').replaceChildren();
 for(const item of items){const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');a.href=item.href;a.textContent='['+item.id+'] '+item.title;p.className='excerpt';p.textContent=item.excerpt;li.append(a,p);$('refs').append(li);}
 if(!items.length)$('refs').textContent='No matching reference passages found.';
}
function setBusy(value){busy=value;$('ask').disabled=value||!available;$('search').disabled=value;$('stop').disabled=!value;$('source').disabled=value;$('profile').disabled=value;}
async function references(){
 const q=$('question').value.trim();if(!q||busy)return;
 setBusy(true);$('refs').replaceChildren();$('answer').textContent='';$('status').textContent='Searching selected reference locally…';
 try{const r=await fetch('/windows/ai/references?'+new URLSearchParams({q,profile:$('profile').value,source:$('source').value}));const d=await r.json();if(!r.ok)throw Error(d.error||'Reference search unavailable');
 showSources(d);$('status').textContent='Reference search complete.';
 }catch(e){$('status').textContent=e.message;}
 finally{setBusy(false);}
}
async function post(route,body){
 const r=await fetch('/windows/ai/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-LL-Token':token},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Local request failed');return d;
}
$('profile').addEventListener('change',()=>{try{localStorage.setItem('ll-win-ai-profile',$('profile').value);}catch{}});
$('search').addEventListener('click',references);
$('ask').addEventListener('click',async()=>{
 const q=$('question').value.trim();if(!q||busy||!available)return;
 setBusy(true);$('answer').textContent='';$('status').textContent='Searching references, then loading model and generating locally…';$('refs').replaceChildren();
 try{const d=await post('ask',{question:q,profile:$('profile').value,source:$('source').value});$('answer').textContent=d.answer;showSources(d.sources);$('status').textContent='Local answer complete. Check the excerpts and original source; citations can be wrong.';}
 catch(e){$('status').textContent=e.message;}
 finally{setBusy(false);}
});
$('stop').addEventListener('click',async()=>{try{await post('stop',{});$('status').textContent='Stopping local request…';}catch(e){$('status').textContent=e.message;}});
init();

