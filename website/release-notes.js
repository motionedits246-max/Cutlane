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
