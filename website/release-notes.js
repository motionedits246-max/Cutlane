(() => {
  'use strict';
  const owner = 'motionedits246-max';
  const repo = 'Cutlane';
  const github = 'https://github.com/' + owner + '/' + repo;
  const api = 'https://api.github.com/repos/' + owner + '/' + repo + '/releases';
  const savedTag = 'v0.33.1';
  const tagPattern = /^v?\d+\.\d+\.\d+(?:[-.][\w.-]{1,48})?$/;
  const params = new URLSearchParams(location.search);
  let requested = tagPattern.test(params.get('tag') || '') ? params.get('tag') : '';
  const $ = id => document.getElementById(id);
  const sync = $('notes-sync'), picker = $('notes-picker'), select = $('release-select');
  const prose = $('release-body'), files = $('release-files'), panel = $('release-downloads');
  const rows = new Map();
  const bareRequest = {headers:{Accept:'application/vnd.github+json'},credentials:'omit'};
  let selection = 0;

  function buildVersionMenu() {
    const button=document.createElement('button');
    button.type='button';
    button.className='version-trigger';
    button.setAttribute('aria-haspopup','listbox');
    button.setAttribute('aria-controls','release-version-list');
    button.setAttribute('aria-expanded','false');
    const value=document.createElement('span'), chevron=document.createElement('span');
    chevron.className='version-chevron';
    chevron.setAttribute('aria-hidden','true');
    button.append(value,chevron);

    const list=document.createElement('ul');
    list.id='release-version-list';
    list.className='version-list';
    list.setAttribute('role','listbox');
    list.setAttribute('aria-label','Release versions');
    list.tabIndex=-1;
    list.hidden=true;
    picker.append(button,list);
    select.hidden=true;

    let active=-1, query='', lastType=0;
    const options=()=>Array.from(list.children);
    const clamp=(i,max)=>Math.min(Math.max(0,i),max);
    const optionId=i=>'release-version-option-'+i;
    function place(){
      if(list.hidden)return;
      const rect=button.getBoundingClientRect(), vw=document.documentElement.clientWidth;
      const down=window.innerHeight-rect.bottom-12, up=rect.top-12;
      const desired=Math.min(304,Math.max(92,list.scrollHeight));
      const above=down<desired && up>down;
      picker.toggleAttribute('data-opens-up',above);
      picker.toggleAttribute('data-align-end',rect.left+Math.max(rect.width,176)>vw-12);
      list.style.maxHeight=Math.max(80,Math.min(304,above?up:down))+'px';
    }
    function mark(i,reveal=true){
      const items=options();
      if(!items.length){active=-1;list.removeAttribute('aria-activedescendant');return;}
      active=clamp(i,items.length-1);
      items.forEach((row,index)=>row.toggleAttribute('data-active',index===active));
      const item=items[active];
      list.setAttribute('aria-activedescendant',item.id);
      if(reveal&&!list.hidden){
        const a=list.getBoundingClientRect(),b=item.getBoundingClientRect();
        if(b.top<a.top+4)list.scrollTop+=b.top-a.top-4;
        else if(b.bottom>a.bottom-4)list.scrollTop+=b.bottom-a.bottom+4;
      }
    }
    function paint(){
      const tracked=options()[active]?.dataset.value;
      list.replaceChildren(...Array.from(select.options,(opt,i)=>{
        const row=document.createElement('li'), title=document.createElement('span'), check=document.createElement('span');
        row.id=optionId(i);row.setAttribute('role','option');row.dataset.value=opt.value;
        row.setAttribute('aria-selected',String(opt.selected));
        title.textContent=opt.textContent;
        check.className='version-check';check.textContent='✓';check.setAttribute('aria-hidden','true');
        row.append(title,check);return row;
      }));
      value.textContent=select.selectedOptions[0]?.textContent||'Choose a version';
      button.setAttribute('aria-label','Release version: '+value.textContent);
      button.disabled=select.options.length===0;
      if(!list.hidden){const index=options().findIndex(x=>x.dataset.value===tracked);place();mark(index>=0?index:select.selectedIndex);}
    }
    function open(i=select.selectedIndex){
      if(button.disabled)return;
      list.hidden=false; button.setAttribute('aria-expanded','true');
      place();list.focus({preventScroll:true});mark(i);
    }
    function close(restore=false){
      if(list.hidden)return;
      list.hidden=true; button.setAttribute('aria-expanded','false');
      list.removeAttribute('aria-activedescendant');
      query='';
      if(restore)button.focus({preventScroll:true});
    }
    function choose(i){
      const option=select.options[i];
      if(!option)return;
      close(true);
      if(select.value!==option.value){
        select.value=option.value;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
    button.addEventListener('click',()=>list.hidden?open():close(true));
    button.addEventListener('keydown',e=>{
      const j={ArrowDown:select.selectedIndex,ArrowUp:select.selectedIndex,Home:0,End:select.options.length-1};
      if(j[e.key]!==undefined){e.preventDefault();open(j[e.key]);}
      else if(e.key==='Escape'&&!list.hidden){e.preventDefault();close(true);}
    });
    list.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();close(true);return;}
      if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(active);return;}
      const j={ArrowDown:active+1,ArrowUp:active-1,Home:0,End:select.options.length-1,PageDown:active+5,PageUp:active-5};
      if(j[e.key]!==undefined){e.preventDefault();mark(j[e.key]);return;}
      if(e.key.length===1&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
        const now=Date.now();
        query=now-lastType<650?query+e.key.toLowerCase():e.key.toLowerCase();
        lastType=now;
        const hit=options().findIndex(row=>row.dataset.value.toLowerCase().replace(/^v/,'').startsWith(query.replace(/^v/,'')));
        if(hit>=0){e.preventDefault();mark(hit);}
      }
    });
    list.addEventListener('mousedown',e=>{if(e.target.closest('[role=option]'))e.preventDefault();});
    list.addEventListener('click',e=>{
      const row=e.target.closest('[role=option]');
      if(row)choose(options().indexOf(row));
    });
    list.addEventListener('pointermove',e=>{
      const row=e.target.closest('[role=option]');
      if(row&&e.pointerType==='mouse')mark(options().indexOf(row),false);
    });
    document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target))close(false);});
    picker.addEventListener('focusout',e=>{if(!picker.contains(e.relatedTarget))close(false);});
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,{passive:true});
    return paint;
  }
  const paintMenu = buildVersionMenu();

  function linkDestination(href) {
    if (typeof href !== 'string' || !href || /[\u0000-\u0020]/.test(href)) return null;
    if(href.startsWith('#')) return href;
    try {
      const result = new URL(href,github+'/');
      if(result.protocol!=='https:' || result.username || result.password) return null;
      return result.href;
    } catch { return null; }
  }

  const md = typeof window.markdownit === 'function' ? window.markdownit({
    html:false, linkify:false, breaks:false, maxNesting:12
  }).disable('image') : null;
  if(md) {
    const validate=md.validateLink.bind(md);
    md.validateLink = href => validate(href) && Boolean(linkDestination(href));
    md.renderer.rules.link_open = (tokens,index,options,env,self)=>{
      const token=tokens[index];
      const href=linkDestination(token.attrGet('href'));
      if(href) token.attrSet('href',href);
      if(href?.startsWith('https://')) token.attrSet('rel','noopener noreferrer');
      return self.renderToken(tokens,index,options);
    };
    md.core.ruler.push('release_headings', state=>{
      for(const token of state.tokens) {
        if(token.type==='heading_open'||token.type==='heading_close'){
          token.tag='h'+Math.min(6,Math.max(3,Number(token.tag.slice(1))+1));
        }
      }
    });
  }

  function bodyMarkup(note,title) {
    const lines=(typeof note==='string'?note:'').slice(0,65536).trim().split(/\r?\n/);
    const first=lines[0]?.match(/^#\s+(.+?)\s*#*$/);
    if(first && first[1].trim().toLowerCase()===title.toLowerCase()) lines.shift();
    const value=lines.join('\n').trim();
    if(!value)return null;
    return md?.render(value) ?? null;
  }

  function assetLink(asset,tag) {
    const href=linkDestination(asset?.browser_download_url);
    if(!href || !href.startsWith(github+'/releases/download/'+encodeURIComponent(tag)+'/')) return null;
    const name = typeof asset.name==='string' ? asset.name.trim().slice(0,180) : '';
    if(!name)return null;
    const description = /checksums?|sha256/i.test(name)?'SHA-256 checksums':
      /setup.*\.exe$/i.test(name)?'Windows installer':/portable|\.zip$/i.test(name)?'Portable package':name;
    const li=document.createElement('li'), a=document.createElement('a'), label=document.createElement('span');
    const title=document.createElement('strong'), detail=document.createElement('small'), arrow=document.createElement('span');
    title.textContent=description;
    const size=Number.isSafeInteger(asset.size)&&asset.size>1024 ? ' · '+(asset.size/1024**2).toFixed(1)+' MB' : '';
    detail.textContent=name+size;arrow.className='file-arrow';arrow.textContent='↓';arrow.setAttribute('aria-hidden','true');
    a.href=href;label.append(title,detail);a.append(label,arrow);li.append(a);
    return li;
  }

  function render(r) {
    const tag=r.tag_name;
    const title=typeof r.name==='string' && r.name.trim() ? r.name.trim().slice(0,150) : 'Cutlane '+tag.replace(/^v/,'');
    $('release-tag').textContent=tag;
    $('release-title').textContent=title;
    $('release-channel').textContent=r.prerelease?'Pre-release':'Stable';
    $('release-origin').href=github+'/releases/tag/'+encodeURIComponent(tag);
    const date=new Date(r.published_at);
    $('release-date').textContent=typeof r.published_at==='string' && Number.isFinite(+date)?
      new Intl.DateTimeFormat('en',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(date):'';
    document.title=title+' · Cutlane release notes';
    const rendered=bodyMarkup(r.body,title);
    if(rendered!==null)prose.innerHTML=rendered;
    else prose.textContent=typeof r.body==='string'&&r.body.trim()?r.body.trim().slice(0,65536):'No release notes were published for this version.';
    const items=(Array.isArray(r.assets)?r.assets:[]).slice(0,25).map(a=>assetLink(a,tag)).filter(Boolean);
    files.replaceChildren(...items);panel.hidden=items.length===0;
  }

  function merge(entries){
    for(const row of (Array.isArray(entries)?entries:[]).slice(0,25)){
      if(!row || row.draft===true || !tagPattern.test(row.tag_name??'')) continue;
      rows.set(row.tag_name,row);
    }
  }
  function refreshPicker(tag){
    const sorted=Array.from(rows.values()).sort((a,b)=>String(b.published_at??'').localeCompare(String(a.published_at??''))||b.tag_name.localeCompare(a.tag_name));
    if(!sorted.length)return;
    select.replaceChildren(...sorted.map(row=>{
      const option=document.createElement('option');option.value=row.tag_name;option.textContent=row.tag_name+(row.prerelease?' (pre-release)':'');return option;
    }));
    select.value=tag;
    picker.hidden=false;
    $('version-fallback').hidden=true;
    paintMenu();
  }
  function show(tag){const row=rows.get(tag);if(!row)return false;render(row);refreshPicker(tag);return true;}
  function newest(){return Array.from(rows.values()).filter(row=>!row.prerelease).sort((a,b)=>String(b.published_at??'').localeCompare(String(a.published_at??'')))[0]?.tag_name||savedTag;}
  function updateUrl(tag){const here=new URL(location.href);here.searchParams.set('tag',tag);history.replaceState(null,'',here);}
  function deadline(){const ctrl=new AbortController();setTimeout(()=>ctrl.abort(),6500);return ctrl.signal;}

  select.addEventListener('change',()=>{
    const tag=select.value;if(!show(tag))return;
    selection++;
    requested=tag;
    updateUrl(tag);
  });

  async function start(){
    const revision=selection;
    sync.textContent='Checking GitHub…';
    const embedded=$('saved-releases');
    try {
      merge(JSON.parse(embedded.textContent));
      show(requested&&rows.has(requested)?requested:newest());
    } catch { /* Static note remains available. */ }
    try {
      const response=await fetch(api+'?per_page=20',{...bareRequest,signal:deadline()});
      if(!response.ok) throw Error('GitHub returned an error.');
      const data=await response.json();
      if(!Array.isArray(data))throw Error('No release list.');
      merge(data);
      if(requested&&!rows.has(requested)){
        const x=await fetch(api+'/tags/'+encodeURIComponent(requested),{...bareRequest,signal:deadline()});
        if(x.ok)merge([await x.json()]);
      }
      const tag=selection!==revision?select.value:(requested&&rows.has(requested)?requested:newest());
      show(tag);
      sync.textContent=requested&&!rows.has(requested)?'Version unavailable. Showing an available release.':'Synced from GitHub';
    } catch {
      sync.textContent=requested&&!rows.has(requested)?'Version unavailable. Showing a saved release.':'Showing saved GitHub notes';
    }
  }
  void start();
})();
