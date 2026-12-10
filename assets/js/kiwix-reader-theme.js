/* Native Kiwix reader only. Injected by the isolated archive WebView.
   No bridge, network requests or original archive changes. */
(function(){
  if(window.llKiwixTheme)return;
  const changed=new Map();
  let dark=false,night=false,observer=null,timer=0;
  const rgb=s=>{const a=String(s).match(/\d+(?:\.\d+)?/g);return a&&a.length>=3?a.slice(0,4).map(Number):null;};
  const luminance=c=>c.slice(0,3).map(n=>{n=n/255;return n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4);}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  const opaque=c=>c&&(c.length===3||c[3]>=.9);
  function set(el,property,value){
    let old=changed.get(el);if(!old){old=new Map();changed.set(el,old);}
    if(!old.has(property))old.set(property,[el.style.getPropertyValue(property),el.style.getPropertyPriority(property)]);
    el.style.setProperty(property,value,'important');
  }
  function restore(){
    for(const [el,props] of changed)for(const [name,[value,priority]] of props){if(value)el.style.setProperty(name,value,priority);else el.style.removeProperty(name);}
    changed.clear();
  }
  function surface(el){
    for(let p=el;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(opaque(c))return c;}
    return dark?[20,25,28]:[255,255,255];
  }
  function filter(){
    if(document.getElementById('ll-reader-night'))return;
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),f=document.createElementNS(ns,'filter'),mx=document.createElementNS(ns,'feColorMatrix');
    svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';svg.setAttribute('aria-hidden','true');
    f.id='ll-reader-night';f.setAttribute('color-interpolation-filters','sRGB');mx.setAttribute('type','matrix');
    mx.setAttribute('values','0.32 0.54 0.14 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0');
    f.append(mx);svg.append(f);document.body.append(svg);
  }
  function apply(){
    if(!document.body)return;
    observer?.disconnect();restore();
    if(dark){
      // Archive catalogues often use custom classes or inline white panels.
      // Inspect actual computed backgrounds, not a guess at their class names.
      const elements=Array.from(document.body.querySelectorAll('*')).filter(el=>el instanceof HTMLElement&&!el.matches('script,style,img,video,canvas,iframe,object,embed,input,select,textarea')&&!el.closest('svg')).slice(0,10000);
      for(const el of elements){
        const style=getComputedStyle(el),c=rgb(style.backgroundColor);
        if(opaque(c)&&luminance(c)>.55&&style.backgroundImage==='none')set(el,'background-color','#242b30');
      }
      for(const el of elements){
        if(!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
        const fg=rgb(getComputedStyle(el).color),bg=surface(el);
        if(fg&&contrast(fg,bg)<4.5){
          const light=[231,232,233],ink=[25,29,32];
          set(el,'color',contrast(light,bg)>=contrast(ink,bg)?'#e7e8e9':'#191d20');
        }
      }
    }
    if(night)filter();
    if(dark){observer=new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(apply,100);});observer.observe(document.body,{childList:true,subtree:true});}
  }
  window.llKiwixTheme=function(d,n){
    dark=!!d;night=!!n;clearTimeout(timer);observer?.disconnect();apply();
  };
})();