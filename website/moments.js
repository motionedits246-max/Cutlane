(() => {
  'use strict';
  const menu=document.querySelector('.glass-grade');
  const screen=document.querySelector('.glass-deck-screen');
  const header=document.querySelector('.topbar');
  if(menu&&screen){
    const buttons=Array.from(menu.querySelectorAll('button'));
    for(const button of buttons)button.addEventListener('click',()=>{
      screen.dataset.grade=button.dataset.gradeView;
      for(const item of buttons)item.setAttribute('aria-pressed',String(item===button));
    });
    menu.hidden=false;
  }
  if(header){const onScroll=()=>header.classList.toggle('scrolled',window.scrollY>12);onScroll();window.addEventListener('scroll',onScroll,{passive:true});}
  const stack=document.querySelector('.stack-art');
  if(stack&&'IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){stack.classList.add('seen');observer.disconnect();}},{threshold:.23});
    observer.observe(stack);
  }else stack?.classList.add('seen');
})();
