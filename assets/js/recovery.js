/* Personal Android recovery inventory; no credentials, file URIs or source files. */
(function(){
  'use strict';
  if(location.hostname!=='last-light.reference.local')return;
  const MAX=1024*1024, MAX_ITEMS=2000, MAX_NOTES=200000, NOTES_KEY='ll-library-notes';
  const fields=Object.freeze({
    'display-mode':['','mode-day','mode-hc','mode-nv'],
    'font-size':['','font-lg','font-xl'],
    'll-ai-performance':['fast-prompt','low-power','balanced','fast-answer'],
    'll-ai-keep-awake':['on','off'],
    'll-ai-kiwix':['on','off'],
    'll-map-theme':['light','dark','grayscale','white'],
    'll-map-remember-view':['on','off']
  });
  const groups={pdfs:'/native/resources.json',zims:'/native/zims.json',maps:'/native/maps.json'};
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  function validateInventory(v){
    if(!object(v)||Object.keys(v).length!==3)throw Error('Invalid inventory');
    const out={};
    for(const k of Object.keys(groups)){
      if(!Array.isArray(v[k])||v[k].length>MAX_ITEMS)throw Error('Invalid '+k+' inventory');
      out[k]=v[k].map(r=>{
        if(!object(r)||typeof r.name!=='string'||!r.name.trim()||r.name.length>512||!Number.isSafeInteger(r.size)||r.size< -1||typeof r.available!=='boolean')throw Error('Invalid file record');
        return {name:r.name,size:r.size,available:r.available};
      });
    }
    return out;
  }
  function validateBackup(v){
    if(!object(v)||v.format!=='last-light-recovery'||v.version!==1||!object(v.settings))throw Error('Not a supported Last Light recovery backup.');
    const settings={};
    for(const [k,value] of Object.entries(v.settings)){
      if(!own(fields,k)||!fields[k].includes(value))throw Error('Unsupported preference in backup.');
      settings[k]=value;
    }
    if(own(v,'notes')&&(typeof v.notes!=='string'||v.notes.length>MAX_NOTES))throw Error('Invalid or oversized personal notes.');
    return {settings,inventory:validateInventory(v.inventory),notes:own(v,'notes')?v.notes:null};
  }
  const $=id=>document.getElementById(id);
  document.addEventListener('DOMContentLoaded',()=>{
    const panel=$('ll-recovery-panel');if(!panel)return;
    panel.hidden=false;
    let inventory=null,loading=false,comparison=null;
    const status=$('ll-recovery-status'),result=$('ll-recovery-result'),save=$('ll-recovery-save'),grid=$('ll-recovery-inventory');
    const render=(data,expected)=>{
      grid.replaceChildren();
      for(const k of Object.keys(groups)){
        const records=data[k],bad=records.filter(r=>!r.available);
        const line=document.createElement('p');line.textContent=k.toUpperCase()+': '+(records.length-bad.length)+' accessible / '+records.length+' linked';grid.append(line);
        if(bad.length){const list=document.createElement('ul');for(const r of bad){const li=document.createElement('li');li.textContent=r.name+' — unavailable; reconnect storage or relink';list.append(li);}grid.append(list);}
        if(expected){
          const missing=expected[k].filter(r=>!records.some(n=>n.available&&n.name===r.name&&n.size===r.size));
          const detail=document.createElement('details');const title=document.createElement('summary');title.textContent=missing.length+' backup '+k.toUpperCase()+' file(s) not matched';detail.append(title);
          const list=document.createElement('ul');for(const r of missing){const li=document.createElement('li');li.textContent=r.name;list.append(li);}detail.append(list);grid.append(detail);
        }
      }
    };
    async function refresh(expected=comparison){
      if(loading)return false;
      comparison=expected;loading=true;inventory=null;save.hidden=true;status.textContent='Checking linked files…';grid.replaceChildren();
      try{
        const entries=await Promise.all(Object.entries(groups).map(async ([k,url])=>{
          const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10000);
          try{const r=await fetch(url,{cache:'no-store',signal:ctl.signal});if(!r.ok)throw Error(k+' list unavailable');const items=await r.json();
            if(!Array.isArray(items))throw Error(k+' list invalid');
            return [k,items.map(v=>({name:v.name,size:Number.isSafeInteger(v.size)?v.size:-1,available:v.available===true}))];
          }finally{clearTimeout(timer);}
        }));
        inventory=validateInventory(Object.fromEntries(entries));render(inventory,expected);save.hidden=false;
        status.textContent='Inventory checked. Accessible means the original can be opened, not that its contents are fully validated.';
        return true;
      }catch(e){status.textContent='Cannot check all linked files. Check storage and retry. No links were changed.';return false;}
      finally{loading=false;}
    }
    window.llRecoveryBackup=()=>{
      if(!inventory)return null;
      const settings={};for(const k of Object.keys(fields)){const v=localStorage.getItem(k);if(fields[k].includes(v))settings[k]=v;}
      const data={format:'last-light-recovery',version:1,exportedAt:new Date().toISOString(),settings,inventory};
      if($('ll-recovery-notes')?.checked){const notes=localStorage.getItem(NOTES_KEY)||'';if(notes.length>MAX_NOTES)return null;data.notes=notes;}
      return new TextEncoder().encode(JSON.stringify(data)).length<=MAX?data:null;
    };
    panel.addEventListener('toggle',()=>{if(panel.open&&!inventory&&!loading)refresh();});
    $('ll-recovery-refresh').addEventListener('click',()=>refresh());
    save.addEventListener('click',e=>{if(!window.llRecoveryBackup()){e.preventDefault();result.textContent='Inventory not ready or backup too large.';}});
    window.addEventListener('ll-recovery-export',e=>{result.textContent=e.detail?.message||'Export finished.';});
    $('ll-recovery-restore').addEventListener('click',()=>$('ll-recovery-file').click());
    $('ll-recovery-file').addEventListener('change',async e=>{
      const file=e.target.files?.[0];e.target.value='';if(!file)return;
      try{
        if(loading)throw Error('Library check in progress; try again.');
        if(file.size>MAX)throw Error('Backup exceeds 1 MB.');
        const parsed=validateBackup(JSON.parse(await file.text()));
        const pairs=Object.entries(parsed.settings);
        if(pairs.length&&confirm('Restore '+pairs.length+' saved preference(s)? This replaces only those preferences. Linked files, books and waypoints are unchanged.')){
          const old=pairs.map(([k])=>[k,localStorage.getItem(k)]);
          try{for(const [k,v] of pairs)localStorage.setItem(k,v);}
          catch(err){for(const [k,v] of old){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(_){}}throw Error('Could not save preferences.');}
          result.textContent='Preferences restored. Reopen the app to apply display and AI settings. Comparing backup inventory…';
        }else result.textContent='Preferences unchanged. Comparing backup inventory…';
        if(parsed.notes!==null&&confirm('Restore personal notes from this backup? This replaces the current personal notes. Cancel to keep your existing notes.')){
          try{localStorage.setItem(NOTES_KEY,parsed.notes);const input=$('kb-notes');if(input)input.value=parsed.notes;result.textContent+=' Personal notes restored.';}catch(err){result.textContent+=' Personal notes could not be saved.';}
        }
        await refresh(parsed.inventory);
      }catch(err){result.textContent='Backup rejected: '+err.message;}
    });
  });
})();
