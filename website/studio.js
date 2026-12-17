(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const slate = document.querySelector('.slate-control');
  const picture = document.querySelector('.slate-image');
  const header = document.querySelector('.topbar');
  const stack = document.querySelector('.stack-art');
  const urls = Array.from({length:11}, (_,i) => `./assets/studio/frame-${String(i).padStart(2,'0')}.webp`);
  let index = 0, raf = 0, pRaf = 0, opened = false, touched = false, loaded = false;
  let x = 0, y = 0, sx = 0, sy = 0, pointer = null, suppressClick = false;
  let desiredOpen = false;
  const images = urls.map(url => { const image = new Image(); image.src = url; return image; });
  const smooth = (t) => t*t*(3-2*t);
  const clamp = (v,max) => Math.max(-max,Math.min(max,v));
  function applyFrame(i) {
    if (i!==index) { index=i; picture.src=urls[i]; }
  }
  function setOpen(open) {
    opened=open; desiredOpen=open;
    slate.setAttribute('aria-pressed',String(open));
    if (!loaded) return;
    cancelAnimationFrame(raf);
    const to=open?10:0;
    if (reduce.matches) { applyFrame(to); return; }
    let start=0;
    const from=index, duration=500;
    function tween(now) {
      if (!start) start=now;
      const portion=Math.min((now-start)/duration,1);
      applyFrame(Math.round(from+(to-from)*smooth(portion)));
      if (portion<1) raf=requestAnimationFrame(tween);
    }
    raf=requestAnimationFrame(tween);
  }
  Promise.all(images.map(im=>im.decode())).then(() => {
    loaded=true;
    if(touched){setOpen(desiredOpen);return;}
    if(!reduce.matches) setTimeout(() => { if(!touched && !document.hidden) setOpen(true); },170);
  }).catch(() => {
    if(images[10].naturalWidth){
      loaded=true;
      slate.addEventListener('click',()=>{
        cancelAnimationFrame(raf);
        applyFrame(opened ? 10 : 0);
      });
    }
  });
  function updateTilt(a,b) {
    x=clamp(a,12); y=clamp(b,9);
    cancelAnimationFrame(pRaf);
    pRaf=requestAnimationFrame(() => {
      if (reduce.matches) return;
      slate.style.setProperty('--ry',`${x}deg`);
      slate.style.setProperty('--rx',`${y}deg`);
      slate.style.setProperty('--dx',`${x*.45}px`);
      slate.style.setProperty('--dy',`${-y*.32}px`);
    });
  }
  slate.addEventListener('click', () => {
    if (suppressClick){suppressClick=false;return;}
    touched=true;setOpen(!opened);
  });
  slate.addEventListener('pointermove',event=>{
    if(reduce.matches)return;
    const box=slate.getBoundingClientRect();
    if(fine.matches&&event.pointerType==='mouse'){
      const nx=(event.clientX-box.left)/box.width-.5;
      const ny=(event.clientY-box.top)/box.height-.5;
      updateTilt(nx*22,ny*-15);
    }else if(pointer===event.pointerId){
      const dx=event.clientX-sx, dy=event.clientY-sy;
      if(Math.abs(dx)>9&&Math.abs(dx)>Math.abs(dy)){
        suppressClick=true;updateTilt(dx/3.5,0);
      }
    }
  });
  slate.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'){
      pointer=event.pointerId; sx=event.clientX;sy=event.clientY;suppressClick=false;
    }
  });
  function release(event){if(pointer===event.pointerId){pointer=null;updateTilt(0,0);if(event.type==='pointercancel')suppressClick=false;}}
  slate.addEventListener('pointerup',release);
  slate.addEventListener('pointercancel',release);
  slate.addEventListener('pointerleave',()=>updateTilt(0,0));
  slate.addEventListener('keydown',event=>{
    const keys={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,3],ArrowDown:[0,-3]};
    if(event.key==='Escape'){touched=true;updateTilt(0,0);setOpen(false);return;}
    if(reduce.matches || !keys[event.key])return;
    event.preventDefault();const [a,b]=keys[event.key];updateTilt(x+a,y+b);
  });
  slate.addEventListener('blur',()=>updateTilt(0,0));
  reduce.addEventListener('change',()=>{touched=true;setOpen(opened);updateTilt(0,0);});
  const nav=()=>header.classList.toggle('scrolled',window.scrollY>12);
  window.addEventListener('scroll',nav,{passive:true});
  nav();
  if('IntersectionObserver' in window){
    const watcher=new IntersectionObserver((entries)=>{
      if(entries.some(e=>e.isIntersecting)){stack.classList.add('seen');watcher.disconnect();}
    },{threshold:.26});
    watcher.observe(stack);
  }else stack.classList.add('seen');
})();
