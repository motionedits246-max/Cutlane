(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const nav = $('#navigation');
  const menu = $('.hamburger');
  const setMenu = (expanded) => {
    nav.toggleAttribute('data-open', expanded);
    menu.setAttribute('aria-expanded', String(expanded));
    menu.setAttribute('aria-label', expanded ? 'Close menu' : 'Open menu');
    menu.querySelector('use').setAttribute('href', expanded ? '#cross' : '#bars');
  };
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.hasAttribute('data-open')) { setMenu(false); menu.focus(); }
  });
  document.documentElement.classList.add('js');
  const mobile = window.matchMedia('(max-width: 640px)');
  mobile.addEventListener('change', () => setMenu(false));

  const range = $('.scrubber');
  const track = $('.track-area');
  const image = $('.screen-image');
  const screen = $('.screen');
  const time = $('.time');
  const sceneNo = $('.scene-number');
  const play = $('.play-button');
  const tabs = $$('.tab');
  const title = $('#mode-title');
  const description = $('#mode-description');
  const grade = $('#grade');
  const gradeValue = $('#grade-value');
  const easing = $('#easing');
  const curve = $('#curve');
  const curveDot = $('#curve-dot');
  const scenes = [
    { src: './assets/hero.webp', alt: 'A winding road through dark volcanic mountains' },
    { src: './assets/coast.webp', alt: 'Aerial view of waves breaking along a coast' },
    { src: './assets/alpine.webp', alt: 'A green alpine valley below the Dolomites' }
  ];
  const modes = {
    edit: ['Three shots. One sequence.', 'Scrub through the cuts and title reveal in a sample timeline.'],
    color: ['Grade the footage.', 'Change the grade intensity, then compare it with the original.'],
    motion: ['Shape the title reveal.', 'Choose an easing curve and scrub the first shot to see the title’s timing change.']
  };
  const curves = { ease:'M8 53 C52 53 105 11 152 11', linear:'M8 53 L152 11', out:'M8 53 C49 11 103 11 152 11' };
  const ease = { ease:t=>t*t*(3-2*t), linear:t=>t, out:t=>1-(1-t)**3 };
  let mode = 'edit', localTime = 0, scene = 0, lastFrame = 0, frameId = null, playing = false, gradeLevel = 70;
  let lastAnnouncement = '';

  function timecode(seconds) {
    const frame = Math.min(Math.round(seconds * 24), 288);
    return `00:${String(Math.floor(frame / 24)).padStart(2,'0')}:${String(frame % 24).padStart(2,'0')}`;
  }
  function render() {
    const n = Math.min(Math.floor(localTime / 4), scenes.length - 1);
    if (n !== scene) {
      scene = n;
      image.src = scenes[scene].src;
      image.alt = scenes[scene].alt;
      sceneNo.textContent = `0${scene+1} / 03`;
    }
    track.style.setProperty('--position', `${localTime/12*100}%`);
    range.value = String(localTime);
    time.textContent = timecode(localTime);
    const announcement = `${localTime.toFixed(1)} seconds, shot ${scene + 1}`;
    if ((!playing || Math.floor(localTime * 2) % 2 === 0) && lastAnnouncement !== announcement) {
      range.setAttribute('aria-valuetext', announcement);
      lastAnnouncement = announcement;
    }
    const eased = ease[easing.value](Math.min(1,localTime / 2.2));
    const titleVisible = scene === 0 ? (mode === 'motion' || playing ? 0.12 + eased * 0.88 : 1) : 0;
    screen.style.setProperty('--title-opacity', String(titleVisible));
    screen.style.setProperty('--title-y', reduced.matches ? '0px' : `${(1 - eased) * (mode === 'motion' ? 29 : 13)}px`);
    screen.style.setProperty('--demo-scale', reduced.matches ? '1.02' : String(1.012 + (localTime % 4) * (mode === 'motion' ? .027 : .012)));
    const strength = mode === 'color' ? gradeLevel / 100 : 0;
    screen.style.setProperty('--demo-filter', strength ? `sepia(${strength*.52}) saturate(${1 + strength*.45}) contrast(${1 + strength*.23}) brightness(${1 + strength*.06})` : 'none');
    if(mode === 'motion') {
      const dotPosition = Math.min(1,localTime/2.2);
      const length = curve.getTotalLength();
      let low = 0, high = length, point;
      for (let i=0;i<9;i++) {
        const mid=(low+high)/2;
        point=curve.getPointAtLength(mid);
        if (point.x < 8+144*dotPosition) low=mid; else high=mid;
      }
      curveDot.setAttribute('cx', point.x.toFixed(1));
      curveDot.setAttribute('cy', point.y.toFixed(1));
    }
  }
  function animate(now) {
    if (!playing) return;
    if (lastFrame) localTime = Math.min(12,localTime + Math.min((now - lastFrame)/1000,.1));
    lastFrame = now;
    if (localTime >= 12) { setPlaying(false); render(); return; }
    render();
    frameId = requestAnimationFrame(animate);
  }
  function setPlaying(value) {
    playing = value;
    cancelAnimationFrame(frameId);
    lastFrame = 0;
    if (playing && localTime >= 12) localTime = 0;
    play.setAttribute('aria-label', playing ? 'Pause sample' : 'Play sample');
    play.querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
    if (playing) frameId = requestAnimationFrame(animate);
  }
  play.addEventListener('click', () => { setPlaying(!playing); render(); });
  range.addEventListener('input', () => { setPlaying(false); localTime = Number(range.value); render(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPlaying(false); });

  function activate(tab) {
    mode = tab.dataset.mode;
    tabs.forEach(item => {
      const selected = tab === item;
      item.tabIndex = selected ? 0 : -1;
      item.setAttribute('aria-selected', String(selected));
    });
    $('#demo-panel').setAttribute('aria-labelledby', tab.id);
    [title.textContent, description.textContent] = modes[mode];
    $('.grade-tools').hidden = mode !== 'color';
    $('.motion-tools').hidden = mode !== 'motion';
    if (mode === 'motion') { setPlaying(false); localTime = 1.1; }
    render();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', e => {
      let i;
      if (e.key === 'ArrowLeft') i = (index + tabs.length - 1) % tabs.length;
      if (e.key === 'ArrowRight') i = (index + 1) % tabs.length;
      if (e.key === 'Home') i = 0;
      if (e.key === 'End') i = tabs.length - 1;
      if (i !== undefined) { e.preventDefault(); activate(tabs[i]); tabs[i].focus(); }
    });
  });
  function updateGrade(value) {
    gradeLevel = Number(value);
    grade.value = String(gradeLevel);
    gradeValue.value = `${gradeLevel}%`;
    render();
  }
  grade.addEventListener('input', () => updateGrade(grade.value));
  $('#grade-reset').addEventListener('click', () => updateGrade(0));
  $('#grade-apply').addEventListener('click', () => updateGrade(70));
  easing.addEventListener('change', () => { curve.setAttribute('d', curves[easing.value]); render(); });
  render();

  const hero = $('.hero');
  const photo = $('.hero-photo');
  let moveFrame = 0;
  function stopMove() { cancelAnimationFrame(moveFrame); photo.style.removeProperty('--hero-x'); photo.style.removeProperty('--hero-y'); }
  hero.addEventListener('pointermove', (event) => {
    if (reduced.matches || !canHover.matches || event.pointerType !== 'mouse') return;
    const {clientX, clientY} = event;
    cancelAnimationFrame(moveFrame);
    moveFrame = requestAnimationFrame(() => {
      const box = hero.getBoundingClientRect();
      photo.style.setProperty('--hero-x', `${(0.5-(clientX-box.left)/box.width)*15}px`);
      photo.style.setProperty('--hero-y', `${(0.5-(clientY-box.top)/box.height)*12}px`);
    });
  });
  hero.addEventListener('pointerleave', stopMove);
  if ('IntersectionObserver' in window) {
    document.documentElement.classList.toggle('motion-ok', !reduced.matches);
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('seen'); observer.unobserve(entry.target); }
    }), {threshold:.19});
    $$('.section-top,.feature').forEach(ele => observer.observe(ele));
  }
  reduced.addEventListener('change', () => {
    document.documentElement.classList.toggle('motion-ok', !reduced.matches && 'IntersectionObserver' in window);
    stopMove(); if (reduced.matches) setPlaying(false); render();
  });
})();
