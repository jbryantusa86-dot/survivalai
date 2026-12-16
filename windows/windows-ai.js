'use strict';
const $=id=>document.getElementById(id);
let token='',busy=false,available=false;
async function init(){
 try{const r=await fetch('/windows/ai/status');if(!r.ok)throw Error('Local AI unavailable');const d=await r.json();token=d.token;available=!!d.model?.available;
 $('model').textContent=d.model?d.model.name+(available?' · '+(d.model.size/1073741824).toFixed(2)+' GB'+(d.model.portable?' · portable link':''):' · unavailable'):'No model selected';
 $('ask').disabled=!available;
 try{const p=localStorage.getItem('ll-win-ai-profile');if(['battery','balanced','performance'].includes(p))$('profile').value=p;}catch{}
 }catch(e){$('model').textContent=e.message;}
}
async function references(){
 const q=$('question').value.trim();$('refs').replaceChildren();
 if(!q)return;
 try{const r=await fetch('/windows/ai/references?q='+encodeURIComponent(q));if(!r.ok)throw Error('Guide search unavailable');const d=await r.json();
 for(const item of d){const li=document.createElement('li'),a=document.createElement('a');a.href=item.href;a.textContent=item.title;li.append(a);$('refs').append(li);}
 if(!d.length)$('refs').textContent='No related guide entries found.';
 }catch(e){$('refs').textContent=e.message;}
}
async function post(route,body){
 const r=await fetch('/windows/ai/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-LL-Token':token},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Local request failed');return d;
}
$('profile').addEventListener('change',()=>{try{localStorage.setItem('ll-win-ai-profile',$('profile').value);}catch{}});
$('search').addEventListener('click',references);
$('ask').addEventListener('click',async()=>{
 const q=$('question').value.trim();if(!q||busy||!available)return;
 busy=true;$('ask').disabled=true;$('stop').disabled=false;$('answer').textContent='';$('status').textContent='Loading model and generating locally…';void references();
 try{const d=await post('ask',{question:q,profile:$('profile').value});$('answer').textContent=d.answer;$('status').textContent='Local answer complete. Verify important details.';}
 catch(e){$('status').textContent=e.message;}
 finally{busy=false;$('ask').disabled=!available;$('stop').disabled=true;}
});
$('stop').addEventListener('click',async()=>{try{await post('stop',{});$('status').textContent='Stopping local model…';}catch(e){$('status').textContent=e.message;}});
init();
