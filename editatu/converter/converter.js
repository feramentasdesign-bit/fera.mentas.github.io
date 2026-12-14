"use strict";
/* Converter e comprimir — lógica da ferramenta. Partes comuns: compartilhado/editatu.js */
document.querySelectorAll('[data-asset]').forEach(i => i.src = ASSET[i.dataset.asset]);
{ const l=document.createElement('link'); l.rel='icon'; l.href=ASSET.fav; document.head.appendChild(l); }

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- configuração por categoria ---------- */
const EXT_MIME = {mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska',avi:'video/x-msvideo',wmv:'video/x-ms-wmv','3gp':'video/3gpp',mpg:'video/mpeg',mpeg:'video/mpeg',
  mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac',
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',heic:'image/heic',heif:'image/heif'};
/* alguns sistemas não informam o tipo do arquivo: nesse caso, o tipo vem da extensão */
const fixType = fs => [...fs].map(f => { const m = EXT_MIME[(f.name.split('.').pop()||'').toLowerCase()]; return (f.type || !m) ? f : new File([f], f.name, {type:m, lastModified:f.lastModified}); });
const CFG = {
  image:{ title:'Solte os arquivos aqui ou clique para escolher.', hint:'JPG, PNG, WebP e outros formatos de imagem', accept:'image/*,.heic,.avif', btn:'Converter imagens' },
  audio:{ title:'Solte o arquivo aqui ou clique para escolher.', hint:'MP3, WAV, OGG e outros formatos de áudio', accept:'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.opus', btn:'Converter áudio' },
  video:{ title:'Solte o arquivo aqui ou clique para escolher.', hint:'MP4, MOV, WebM e outros formatos de vídeo', accept:'video/*,.mov,.mkv,.m4v', btn:'Converter vídeos' }
};
const opts = {
  image:{fmt:'keep', q:100, w:0},
  audio:{fmt:'mp3', br:192, start:'', end:''},
  video:{fmt:'mp4', q:100, h:0, fps:0, br:192}
};
const items = {image:[], audio:[], video:[]};
const edAudio = () => !!(items.audio[0] && items.audio[0].editor);
let tab = 'video', busy = false, uid = 0, convCtl = null, convBusy = false;
const ABORT = {cur:null};
const BASE_TITLE = document.title;

const SUP = (() => { const t = m => typeof MediaRecorder!=='undefined' && MediaRecorder.isTypeSupported(m);
  return {mp4:t('video/mp4;codecs=avc1')||t('video/mp4'), webm:t('video/webm;codecs=vp9,opus')||t('video/webm'), opus:t('audio/webm;codecs=opus'), gif:typeof GIF!=='undefined', mp3:typeof lamejs!=='undefined'}; })();
const okFmt = v => v==='mov' ? SUP.mp4 : SUP[v]!==false;
const sel = (key, v, list) => list.map(([val,l]) => `<option value="${val}" ${String(opts[tab][key])===String(val)?'selected':''}>${l}</option>`).join('');

const CONTROLS = {
  image:()=>`
    <label>Formato de saída
      <select data-k="fmt">${sel('fmt',0,[['keep','Manter o original (só comprimir)'],['webp','WebP'],['jpeg','JPEG'],['png','PNG']])}</select></label>
    <label><span class="row">Qualidade <b id="qv">${opts.image.q}%</b></span>
      <input type="range" min="10" max="100" value="${opts.image.q}" data-k="q"></label>
    <label>Largura máxima
      <select data-k="w">${sel('w',0,[[0,'Original'],[3840,'3840 px'],[1920,'1920 px'],[1280,'1280 px'],[800,'800 px']])}</select></label>
    <p class="hint">A qualidade vale para JPEG, WebP e GIF. Para reduzir um PNG, diminua a largura. GIFs animados, ao manter o original, continuam animados e com a transparência.</p>`,
  audio:()=>`
    <label>Formato de saída
      <select data-k="fmt">${sel('fmt',0,[['mp3','MP3'],['opus','Opus (WebM, bem leve)'],['wav','WAV (sem compressão)']].filter(([v])=>okFmt(v)))}</select></label>
    <label>Taxa de bits
      <select data-k="br" ${opts.audio.fmt==='wav'?'disabled':''}>${sel('br',0,[[64,'64 kbps (menor)'],[128,'128 kbps'],[192,'192 kbps'],[256,'256 kbps'],[320,'320 kbps (melhor)']])}</select></label>
    <p class="hint">${opts.audio.fmt==='wav' ? 'WAV não é comprimido, então a taxa de bits não se aplica.' : 'Opus é gravado em tempo real; MP3 é rápido.'}</p>`,
  video:()=>{ const mp3 = opts.video.fmt==='mp3'; return `
    <label>Formato de saída
      <select data-k="fmt">${sel('fmt',0,[['mp4','MP4 (H.264)'],['webm','WebM'],['mov','MOV (H.264)'],['gif','GIF animado'],['mp3','Somente áudio (MP3)']].filter(([v])=>okFmt(v)))}</select></label>
    ${mp3 ? `<label>Taxa de bits
      <select data-k="br">${sel('br',0,[[64,'64 kbps (menor)'],[128,'128 kbps'],[192,'192 kbps'],[256,'256 kbps'],[320,'320 kbps (melhor)']])}</select></label>
    <p class="hint">Extrai só o som do trecho, sem gravar em tempo real.</p>` : `
    <label><span class="row">Qualidade <b id="qv">${opts.video.q}%</b></span>
      <input type="range" min="10" max="100" value="${opts.video.q}" data-k="q"></label>
    <label>Altura máxima
      <select data-k="h">${sel('h',0,[[0,'Original'],[1080,'1080p'],[720,'720p'],[480,'480p'],[360,'360p']])}</select></label>
    <label>Quadros por segundo
      <select data-k="fps">${sel('fps',0,[[0,'Original'],[30,'30 fps'],[24,'24 fps'],[15,'15 fps'],[10,'10 fps']])}</select></label>`}`; }
};

/* ---------- interface ---------- */
const normExt = e => ({jpeg:'jpg', m4v:'mp4'})[e] || e;
const outExt = () => { const o = opts[tab]; return tab==='image' ? (o.fmt==='keep' ? null : normExt(o.fmt)) : tab==='audio' ? (o.fmt==='opus' ? 'webm' : o.fmt) : o.fmt; };
const isCompress = list => { const x = outExt(); return list.length>0 && list.every(i => x===null || normExt(extOf(i.file.name))===x); };
const fmtSize = b => b>=1048576 ? (b/1048576).toFixed(1)+' MB' : Math.max(1,Math.round(b/1024))+' KB';
const extOf = n => (n.split('.').pop()||'').toLowerCase();
const baseOf = n => n.replace(/\.[^.]+$/,'');

function renderControls(){
  $('#drop b').textContent = CFG[tab].title;
  $('#file').multiple = tab==='image';
  $('#controls').innerHTML = CONTROLS[tab]();
  $('#dropHint').textContent = CFG[tab].hint;
  $('#file').accept = CFG[tab].accept;
}
function renderQueue(){
  const list = items[tab], q = $('#queue'), hasEd = list.length>0 && !!list[0].editor;
  $('#queue').hidden = hasEd || tab==='video' || !list.length; $('#drop').hidden = hasEd; $('#editor').hidden = !hasEd;
  if(!hasEd && ED.it && ED.it.tab!==tab) ED.suspend();
  if(hasEd){ q.innerHTML=''; const eit = list[0]; if(ED.it===eit) ED.update(); else if(eit._dom) ED.resume(eit); }
  else if(tab==='video'){ q.innerHTML=''; }
  else if(!list.length){ q.innerHTML=''; }
  else q.innerHTML = list.map(it => {
    let meta = fmtSize(it.file.size);
    if(it.state==='done'){ const d = Math.round((1-it.out.size/it.file.size)*100);
      meta += ` → ${fmtSize(it.out.size)} <span class="gain${d>0?'':' up'}">${d>0?'−'+d+'%':'+'+Math.abs(d)+'%'}</span>`; }
    if(it.state==='done' && it.stale) meta += ' · desatualizado (ajustes mudaram)';
    if(it.state==='working') meta += ' · processando…';
    if(it.state==='error') meta += ` · <span class="err">${esc(it.msg)}</span>`;
    const thumb = it.thumb ? `<img src="${it.thumb}" alt="">` : esc(extOf(it.file.name).slice(0,4).toUpperCase());
    return `<div class="item" data-id="${it.id}">
      <div class="thumb">${thumb}</div>
      <div><div class="name" title="${esc(it.file.name)}">${esc(it.file.name)}</div>
        <div class="meta">${meta}</div>
        ${it.state==='working'?`<div class="bar"><i id="p${it.id}"></i></div>`:''}</div>
      <div class="acts">
        ${it.state==='done'?`<a class="btn sm primary" href="${it.out.url}" download="${esc(it.out.name)}">Baixar</a>`:''}
        <button class="btn sm" data-rm="${it.id}" aria-label="Remover ${esc(it.file.name)}" ${busy?'disabled':''}>Remover</button>
      </div></div>`;
  }).join('');
  { const ids = [...q.querySelectorAll('[data-rm]')].map(b => b.dataset.rm), old = q._ids || []; q._ids = ids;
    if(q._seen) q.querySelectorAll('.item').forEach(el => { const b = el.querySelector('[data-rm]'); if(b && !old.includes(b.dataset.rm)) el.classList.add('enter'); });
    q._seen = true; }
  const n = list.length, done = list.some(i=>i.state==='done');
  const rb = $('#run');
  const cmp = isCompress(list), rk = convBusy ? 'x' : (cmp ? 'p' : 'c'), rch = rb.dataset.k && rb.dataset.k !== rk; rb.dataset.k = rk;
  if(convBusy){ rb.innerHTML = IC.x+'<span>Cancelar conversão</span>'; rb.disabled = false; rb.classList.remove('primary'); }
  else { rb.innerHTML = IC.conv+'<span>'+(cmp?'Comprimir':'Converter')+'</span>'; rb.classList.add('primary'); rb.disabled = busy || !list.some(i=>i.state!=='done' || i.stale); }
  if(rch){ rb.classList.remove('swap'); void rb.offsetWidth; rb.classList.add('swap'); }
  $('#all').hidden = n===0; $('#all').innerHTML = IC.dl+'<span>'+(n>1?'Baixar todos':'Baixar')+'</span>'; $('#all').disabled = !done; $('#all').classList.toggle('primary', done);
  $('#clear').hidden = n<2; $('#clear').disabled = busy;
  renderProg(list); updateEstimate();
}
const setStatus = t => { const el = $('#status'); el.textContent = t; if(t){ el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } };
const setProg = (it,r) => {
  const pct = Math.min(100,Math.round(r*100))+'%';
  const el = $('#p'+it.id); if(el) el.style.width = pct;
  const pb = $('#pgb'); if(pb && convBusy){ pb.style.width = pct; const pp = $('#pgp'); if(pp) pp.textContent = pct; if(pb.parentNode) pb.parentNode.setAttribute('aria-valuenow', parseInt(pct)); }
  const eta = $('#eta'+it.id), pe = $('#pge');
  it._t0 = it._t0 || performance.now();
  if(r>.04){ const sec = Math.round((performance.now()-it._t0)/1000*(1-r)/r), txt = '· faltam ~'+(sec>=60 ? Math.floor(sec/60)+' min '+(sec%60)+' s' : sec+' s');
    if(eta) eta.textContent = txt; if(pe && convBusy) pe.textContent = txt; }
};

/* progresso, resultado e erro ficam no painel, perto do botão Converter (sem precisar rolar a página) */
const gainTxt = (a,b) => { const d = Math.round((1-b/a)*100); return `<span class="gain${d>0?'':' up'}">${d>0?'−'+d+'%':'+'+Math.abs(d)+'%'}</span>`; };
function renderProg(list){
  const el = $('#prog'); if(!el) return;
  const w = list.find(i=>i.state==='working'), o = opts[tab];
  let h = '';
  if(w){
    const what = (tab==='video' && o.fmt==='mp3') ? 'Extraindo áudio' : isCompress(list) ? 'Comprimindo' : 'Convertendo';
    const nth = list.length>1 ? ` ${list.indexOf(w)+1}/${list.length}` : '';
    h = `<div class="work run"><img class="mascot" src="${ASSET.run}" alt="" width="64" height="58"><div class="grow"><div class="meta" role="status">${what+nth}</div><div class="pline"><div class="bar" role="progressbar" aria-label="Progresso da conversão" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="pgb"></i></div><b id="pgp">0%</b></div></div></div>`;
  } else if(list.length && list.every(i=>i.state==='done')){
    const stale = list.some(i=>i.stale), a = list.reduce((x,i)=>x+i.file.size,0), b = list.reduce((x,i)=>x+i.out.size,0);
    h = `<div class="work"><span class="okmark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1"/></svg></span><div class="grow"><div class="name">${stale?'Resultado anterior':'Pronto!'}</div><div class="meta">${list.length>1?list.length+' arquivos · ':''}${fmtSize(a)} → ${fmtSize(b)} ${gainTxt(a,b)}${stale?' · ajustes mudaram':''}</div></div></div>`;
  } else if(list.length===1 && list[0].editor && list[0].state==='error'){
    h = `<div class="work"><img class="mascot" src="${ASSET.err}" alt="" width="56" height="72"><div class="grow"><div class="name">Não deu certo desta vez</div><div class="meta err">${esc(list[0].msg)}</div></div></div>`;
  }
  const k = !h ? '' : h.includes('okmark') ? 'done' : h.includes('work run') ? 'run' : 'err', changed = el.dataset.k !== k;
  el.dataset.k = k; el.innerHTML = h; el.hidden = !h;
  if(changed && h){
    el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
    if(k==='done'){ const a = $('#all'); a.classList.remove('nudge'); void a.offsetWidth; a.classList.add('nudge'); }
  }
}

/* ---------- estimativas (vídeo, áudio e imagem) ---------- */
let estTok = 0, estTimer = 0;
const fmtDur = t => { t = Math.round(t); return t>=60 ? Math.floor(t/60)+' min '+(t%60)+' s' : t+' s'; };
const estDone = list => convBusy || !list.length || list.every(i=>i.state==='done' && !i.stale);
function updateEstimate(){
  const el = $('#estimate'); if(!el) return;
  clearTimeout(estTimer); estTok++;
  if(tab==='image') estImage(); else if(tab==='audio') estAudio(); else ED.estimate();
}
function audioDur(it){
  if(it.dur) return Promise.resolve(it.dur);
  return it._dp || (it._dp = new Promise(res => {
    const a = new Audio(), u = URL.createObjectURL(it.file); a.preload = 'metadata';
    a.onloadedmetadata = () => { it.dur = a.duration; URL.revokeObjectURL(u); res(it.dur); };
    a.onerror = () => { URL.revokeObjectURL(u); res(0); }; a.src = u;
  }));
}
async function estAudio(){
  const el = $('#estimate'), list = items.audio, tok = estTok, o = opts.audio;
  if(estDone(list)){ el.hidden = true; return; }
  let r0 = null, r1 = null;
  try{ r0 = parseTime(o.start); r1 = parseTime(o.end); }catch(e){}
  let secs = 0;
  for(const it of list){
    const d = await audioDur(it); if(tok!==estTok) return;
    if(!d || !isFinite(d)){ el.hidden = true; return; }
    secs += (it.editor && it.trim) ? it.trim.e-it.trim.s : Math.max(0, Math.min(d, r1===null ? d : r1)-(r0||0));
  }
  const bytes = o.fmt==='wav' ? secs*176400 : secs*o.br*125;
  el.hidden = false;
  el.textContent = `${o.fmt==='opus' ? 'Tempo: ~'+fmtDur(secs)+' · ' : ''}${list.length>1?'Tamanho total':'Tamanho'}: ~${fmtSize(bytes)} (aproximado)`;
}
function estImage(){
  const el = $('#estimate'), list = items.image, tok = estTok;
  if(estDone(list) || (opts.image.fmt==='keep' && list.some(i=>i.file.type==='image/gif'))){ el.hidden = true; return; }
  el.hidden = false; el.textContent = 'Calculando tamanho…';
  estTimer = setTimeout(async () => {
    try{
      let a = 0, b = 0;
      for(const it of list.slice(0,2)){ const r = await doImage(it); if(tok!==estTok) return; a += it.file.size; b += r.blob.size; }
      const total = list.reduce((x,i)=>x+i.file.size,0)*b/a;
      el.textContent = `${list.length>1?'Tamanho total':'Tamanho'}: ~${fmtSize(total)} (aproximado)`;
    }catch(e){ if(tok===estTok) el.hidden = true; }
  }, 300);
}

function openEditor(f){
  const it = {id:++uid, file:f, state:'ready', thumb:null, editor:true};
  items[tab].push(it); renderQueue(); renderControls(); ED.open(it);
}
function addFiles(files){
  files = [...files];
  if(tab==='video' || tab==='audio'){
    const one = tab==='video' ? 'vídeo' : 'áudio';
    if(items[tab].length){ setStatus('Remova o item atual para carregar outro.'); return; }
    const ok = files.filter(f => f.type.startsWith(tab+'/'));
    if(!ok.length){ setStatus('Isso não é um arquivo de '+one+'.'); return; }
    openEditor(ok[0]);
    setStatus(files.length>1 ? 'Só um '+one+' por vez: usei o primeiro e ignorei os outros.' : '');
    return;
  }
  for(const f of files){
    const ok = tab==='image' ? f.type.startsWith('image/') : tab==='audio' ? (f.type.startsWith('audio/')||f.type.startsWith('video/')) : (f.type.startsWith('video/')||f.type==='image/gif');
    if(!ok){ setStatus(`“${f.name}” não é um arquivo de ${({image:'imagem',audio:'áudio',video:'vídeo'})[tab]}.`); continue; }
    items[tab].push({id:++uid, file:f, state:'ready', thumb: tab==='image'?URL.createObjectURL(f):null});
  }
  renderQueue();
}

/* ---------- processamento ---------- */
const tick = () => new Promise(r => setTimeout(r));
const clamp16 = a => { const r = new Int16Array(a.length); for(let i=0;i<a.length;i++){ const x=Math.max(-1,Math.min(1,a[i])); r[i]=x<0?x*32768:x*32767; } return r; };

function encWav(b){
  const n=Math.min(2,b.numberOfChannels), len=b.length, d=new DataView(new ArrayBuffer(44+len*n*2));
  const w=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');d.setUint32(4,36+len*n*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,n,true);
  d.setUint32(24,b.sampleRate,true);d.setUint32(28,b.sampleRate*n*2,true);d.setUint16(32,n*2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,len*n*2,true);
  const ch=[...Array(n)].map((_,i)=>b.getChannelData(i)); let o=44;
  for(let i=0;i<len;i++) for(let c=0;c<n;c++){ const x=Math.max(-1,Math.min(1,ch[c][i])); d.setInt16(o,x<0?x*32768:x*32767,true); o+=2; }
  return new Blob([d],{type:'audio/wav'});
}

function parseTime(str){
  const t = String(str||'').trim().replace(',','.');
  if(!t) return null;
  const parts = t.split(':');
  if(parts.length>3 || parts.some(p => p==='' || isNaN(Number(p)) || Number(p)<0)) throw new Error('Tempo inválido: use 90 (segundos) ou 1:30.');
  return parts.reduce((acc,p) => acc*60 + Number(p), 0);
}

async function doAudio(it, cfg){
  const o = cfg || opts.audio, t0 = cfg ? cfg.t0 : parseTime(o.start), t1 = cfg ? cfg.t1 : parseTime(o.end), ctx = new (window.AudioContext||window.webkitAudioContext)();
  let buf;
  try{ buf = await ctx.decodeAudioData(await it.file.arrayBuffer()); }
  catch(e){ ctx.close(); throw new Error('Não foi possível ler o áudio deste arquivo.'); }
  if(t0!==null || t1!==null || o.fi || o.fo || o.norm || o.hp || (o.vol!==undefined && o.vol!==1)){
    const sr=buf.sampleRate, s0=Math.floor((t0||0)*sr), e0=t1===null ? buf.length : Math.min(buf.length, Math.floor(t1*sr));
    if(e0<=s0){ ctx.close(); throw new Error('O fim precisa ser maior que o início (o arquivo tem '+(buf.length/sr).toFixed(1)+' s).'); }
    const nb = ctx.createBuffer(buf.numberOfChannels, e0-s0, sr);
    const gain = o.vol===undefined ? 1 : o.vol; let g2=1;
    if(o.norm){ const c0=buf.getChannelData(0); let sum=0,pk=0; for(let i=s0;i<e0;i++){ const x=c0[i]; sum+=x*x; const ax=Math.abs(x); if(ax>pk) pk=ax; } const rms=Math.sqrt(sum/Math.max(1,e0-s0))||1e-6; g2=Math.max(.25,Math.min(4,.126/rms,.98/Math.max(pk,1e-6))); }
    for(let c=0;c<buf.numberOfChannels;c++){ const src=buf.getChannelData(c), d=nb.getChannelData(c); const n=e0-s0, fi=(o.fi||0)*sr, fo=(o.fo||0)*sr; for(let i=0;i<n;i++){ let f=1; if(fi && i<fi) f=i/fi; if(fo && n-i<fo) f=Math.min(f,(n-i)/fo); d[i]=src[s0+i]*gain*g2*f; } if(o.hp) hpf(d,sr,90); }
    buf = nb;
  }
  setProg(it,.1);
  if(o.fmt==='wav'){ ctx.close(); return {blob:encWav(buf), ext:'wav'}; }
  if(o.fmt==='mp3'){
    ctx.close();
    if(typeof lamejs==='undefined') throw new Error('A ferramenta de MP3 não carregou. Verifique a internet e recarregue a página.');
    const n=Math.min(2,buf.numberOfChannels), enc=new lamejs.Mp3Encoder(n,buf.sampleRate,o.br);
    const L=clamp16(buf.getChannelData(0)), R=n>1?clamp16(buf.getChannelData(1)):null, out=[];
    for(let i=0,k=0;i<L.length;i+=1152,k++){
      const x = n>1 ? enc.encodeBuffer(L.subarray(i,i+1152),R.subarray(i,i+1152)) : enc.encodeBuffer(L.subarray(i,i+1152));
      if(x.length) out.push(new Uint8Array(x));
      if(k%200===0){ setProg(it,.1+.9*i/L.length); if(ABORT.cur && ABORT.cur.v) throw new Error('Cancelado'); await tick(); }
    }
    const f=enc.flush(); if(f.length) out.push(new Uint8Array(f));
    return {blob:new Blob(out,{type:'audio/mpeg'}), ext:'mp3'};
  }
  // Opus (WebM): gravado em tempo real
  await ctx.resume();
  const mime='audio/webm;codecs=opus';
  if(!MediaRecorder.isTypeSupported(mime)) throw new Error('Este navegador não grava Opus.');
  const dest=ctx.createMediaStreamDestination(), src=ctx.createBufferSource(); src.buffer=buf; src.connect(dest);
  const rec=new MediaRecorder(dest.stream,{mimeType:mime,audioBitsPerSecond:o.br*1000}), parts=[];
  rec.ondataavailable=e=>{ if(e.data.size) parts.push(e.data); };
  const tPlay=ctx.currentTime, iv=setInterval(()=>{ setProg(it,(ctx.currentTime-tPlay)/buf.duration); if(ABORT.cur && ABORT.cur.v) src.stop(); },300);
  await new Promise(res=>{ rec.onstop=res; src.onended=()=>rec.stop(); rec.start(); src.start(); });
  clearInterval(iv); ctx.close();
  if(ABORT.cur && ABORT.cur.v) throw new Error('Cancelado');
  return {blob:new Blob(parts,{type:'audio/webm'}), ext:'webm'};
}

let gifWorker = null;
async function getGifWorker(){
  if(gifWorker) return gifWorker;
  const r = await fetch('https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js');
  gifWorker = URL.createObjectURL(new Blob([await r.text()],{type:'text/javascript'}));
  return gifWorker;
}

const NEUTRAL = {fi:0,fo:0,bri:100,con:100,sat:100,bw:false,spd:1,tilt:0,stabOn:false,stab:50};
const advOf = it => (it.adv && it.edit) ? it.edit.a : NEUTRAL;
const cssFilter = a => (a.bri===100 && a.con===100 && a.sat===100 && !a.bw) ? 'none' : `brightness(${a.bri/100}) contrast(${a.con/100}) saturate(${a.sat/100})${a.bw?' grayscale(1)':''}`;
function overlay(g,w,h,a,f){
  if(f<1){ g.fillStyle=`rgba(0,0,0,${1-f})`; g.fillRect(0,0,w,h); }
}
/* taxa de bits de saída proporcional à origem: a qualidade escolhida reduz em relação ao arquivo original */
function outBitrate(it, srcW, srcH, w, h, fps, q){
  const total = it.file.size*8/Math.max(.5, it.dur||1), srcVid = Math.max(total*.9, total-128000);
  const f = .1 + .9*Math.pow(q/100, 1.5);
  return Math.max(150000, Math.round(srcVid * (w*h)/(srcW*srcH) * (fps/30) * f));
}
function edCfg(it,o){
  const tr = it.trim || {s:0,e:it.dur||0};
  return {fmt:o.fmt, br:o.br, t0: tr.s>0.05 ? tr.s : null, t1: (it.dur && tr.e<it.dur-0.05) ? tr.e : null, vol: it.edit ? it.edit.vol : 1, fi: advOf(it).fi, fo: advOf(it).fo, norm: it.edit ? it.edit.norm : false, hp: it.edit ? it.edit.hp : false};
}
function frameGeom(v,e){
  const sw = e.rot%180!==0, pw = sw ? v.videoHeight : v.videoWidth, ph = sw ? v.videoWidth : v.videoHeight;
  if(e.ext){ let cw=pw, ch=ph; if(e.ext>=pw/ph) cw=ph*e.ext; else ch=pw/e.ext; return {pw,ph,cx:-(cw-pw)/2,cy:-(ch-ph)/2,cw,ch,ext:true}; }
  const c = e.crop || {x:0,y:0,w:1,h:1};
  return {pw, ph, cx:c.x*pw, cy:c.y*ph, cw:c.w*pw, ch:c.h*ph};
}
const defaultEdit = () => ({rot:0,flip:false,vol:1,crop:null,ar:null,ext:0,mode:'crop',blur:true,arKey:'none',norm:false,hp:false,a:{...NEUTRAL}});
const coverScale = (deg,W,H) => { const t=Math.abs(deg)*Math.PI/180; return Math.cos(t)+Math.max(W/H,H/W)*Math.sin(t); };
function fxOf(it,geo,stab){
  const A=advOf(it); let S=coverScale(A.tilt,geo.pw,geo.ph);
  if(stab && A.stabOn && A.stab>0) S*=1+2*(.02+.06*A.stab/100);
  return {flt:cssFilter(A), tilt:A.tilt, S};
}
function paintBg(g,v,e,geo,k){
  const s=Math.max(geo.cw/geo.pw, geo.ch/geo.ph)*1.2;
  g.setTransform(k,0,0,k,0,0); g.translate(geo.cw/2,geo.ch/2); g.scale(s*(e.flip?-1:1),s); g.rotate(e.rot*Math.PI/180);
  g.filter = `blur(${Math.round(geo.ch*k*0.04)}px)${e.flt&&e.flt!=='none'?' '+e.flt:''}`;
  g.drawImage(v,-v.videoWidth/2,-v.videoHeight/2);
  g.filter='none'; g.setTransform(1,0,0,1,0,0); g.fillStyle='rgba(0,0,0,.25)'; g.fillRect(0,0,Math.ceil(geo.cw*k)+2,Math.ceil(geo.ch*k)+2);
}
function paint(g,v,e,geo,k){
  if(geo.ext){
    if(e.blur!==false) paintBg(g,v,e,geo,k);
    else { g.setTransform(1,0,0,1,0,0); g.fillStyle='#000'; g.fillRect(0,0,Math.ceil(geo.cw*k)+2,Math.ceil(geo.ch*k)+2); }
  }
  g.setTransform(k,0,0,k,-geo.cx*k,-geo.cy*k);
  g.translate(geo.pw/2,geo.ph/2);
  g.rotate((e.tilt||0)*Math.PI/180); const S=e.S||1; g.scale(S,S);
  g.scale(e.flip?-1:1,1); g.rotate(e.rot*Math.PI/180);
  if(e.shift) g.translate(e.shift.x,e.shift.y);
  g.filter = e.flt || 'none';
  g.drawImage(v,-v.videoWidth/2,-v.videoHeight/2);
  g.filter = 'none';
  g.setTransform(1,0,0,1,0,0);
}
/* estabilização automática: estima o deslocamento entre quadros, suaviza o caminho da câmera e compensa a diferença */
function makeStab(v, pct){
  const a=.8+.17*pct/100, M=.02+.06*pct/100, cw=320, ch=Math.max(40,Math.round(cw*v.videoHeight/v.videoWidth));
  const c=document.createElement('canvas'); c.width=cw; c.height=ch; const g=c.getContext('2d',{willReadFrequently:true});
  const sc=v.videoWidth/cw, lim={x:M*v.videoWidth,y:M*v.videoHeight}, R=6, m=R+3;
  let prev=null; const P={x:0,y:0}, Q={x:0,y:0};
  const gray=()=>{ g.drawImage(v,0,0,cw,ch); const d=g.getImageData(0,0,cw,ch).data, o=new Uint8Array(cw*ch); for(let i=0,j=0;j<o.length;i+=4,j++) o[j]=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8; return o; };
  const sad=(A,B,dx,dy)=>{ let s=0; for(let y=m;y<ch-m;y+=2){ const ya=y*cw, yb=(y+dy)*cw+dx; for(let x=m;x<cw-m;x+=2) s+=Math.abs(A[ya+x]-B[yb+x]); } return s; };
  const sub=(f0,fm,fp)=>{ const d=fm-2*f0+fp; return d>0 ? Math.max(-.5,Math.min(.5,(fm-fp)/(2*d))) : 0; };
  return { step(){
    const cur=gray(); let mx=0,my=0;
    if(prev){
      let best=1e18,bx=0,by=0;
      for(let dy=-R;dy<=R;dy++) for(let dx=-R;dx<=R;dx++){ const s=sad(prev,cur,dx,dy); if(s<best){ best=s; bx=dx; by=dy; } }
      mx = Math.abs(bx)<R ? bx+sub(best,sad(prev,cur,bx-1,by),sad(prev,cur,bx+1,by)) : bx;
      my = Math.abs(by)<R ? by+sub(best,sad(prev,cur,bx,by-1),sad(prev,cur,bx,by+1)) : by;
    }
    prev=cur; P.x+=mx*sc; P.y+=my*sc;
    Q.x=a*Q.x+(1-a)*P.x; Q.y=a*Q.y+(1-a)*P.y;
    const sx=Math.max(-lim.x,Math.min(lim.x,Q.x-P.x)), sy=Math.max(-lim.y,Math.min(lim.y,Q.y-P.y));
    Q.x=P.x+sx; Q.y=P.y+sy; return {x:sx,y:sy};
  } };
}
function hpf(a,sr,fc){
  const w=2*Math.PI*fc/sr, cs=Math.cos(w), al=Math.sin(w)/(2*.7071), b0=(1+cs)/2, b1=-(1+cs), b2=b0, a0=1+al, a1=-2*cs, a2=1-al;
  let x1=0,x2=0,y1=0,y2=0; for(let i=0;i<a.length;i++){ const x=a[i], y=(b0*x+b1*x1+b2*x2-a1*y1-a2*y2)/a0; x2=x1; x1=x; y2=y1; y1=y; a[i]=y; }
}
async function normGainFor(it,ts,te){
  try{
    const ac=new (window.AudioContext||window.webkitAudioContext)(); const buf=await ac.decodeAudioData(await it.file.arrayBuffer()); ac.close();
    const sr=buf.sampleRate, ch=buf.getChannelData(0), s0=Math.floor(ts*sr), e0=Math.min(ch.length,Math.floor(te*sr)); let sum=0,pk=0;
    for(let i=s0;i<e0;i++){ const x=ch[i]; sum+=x*x; const ax=Math.abs(x); if(ax>pk) pk=ax; }
    const rms=Math.sqrt(sum/Math.max(1,e0-s0))||1e-6; return Math.max(.25,Math.min(4,.126/rms,.98/Math.max(pk,1e-6)));
  }catch(e){ return 1; }
}

async function doVideo(it, ov){
  const o = ov ? {...opts.video,...ov.o} : opts.video, gifOut = o.fmt==='gif', ab = (ov && ov.abort) || ABORT.cur;
  if(o.fmt==='mp3') return doAudio(it, edCfg(it,{fmt:'mp3',br:o.br}));
  const ed = it.edit || {rot:0,flip:false,vol:1,crop:null};
  const A = advOf(it);
  if(gifOut && typeof GIF==='undefined') throw new Error('A ferramenta de GIF não carregou. Verifique a internet e recarregue a página.');
  if(!gifOut && typeof MediaRecorder==='undefined') throw new Error('Este navegador não grava vídeo. Use o Chrome ou o Edge.');
  const url = URL.createObjectURL(it.file), v = document.createElement('video');
  v.src = url; v.playsInline = true; v.preload = 'auto';
  try{
    await new Promise((res,rej)=>{ v.onloadedmetadata=res; v.onerror=()=>{ const c=v.error&&v.error.code; rej(new Error(c===4 ? 'Este vídeo está num formato que o navegador não abre (comum em iPhone e gravações de tela). Tente no Chrome ou Edge, no computador.' : c===3 ? 'O vídeo parece corrompido ou está num formato que o navegador não abre.' : 'O navegador não consegue ler este vídeo (código '+(c||'?')+').')); }; });
    const geo = frameGeom(v,ed), edf = {...ed, ...fxOf(it,geo,!gifOut)};
    const stab = (A.stabOn && A.stab>0 && !gifOut) ? makeStab(v,A.stab) : null;
    const normG = (ed.norm && !gifOut) ? await normGainFor(it, ov?ov.ts:(it.trim?it.trim.s:0), ov?ov.te:(it.trim?it.trim.e:0)) : 1;
    let w=Math.round(geo.cw), h=Math.round(geo.ch), k=1;
    const maxH = o.h || (gifOut ? 480 : 0);
    if(maxH && h>maxH){ k=maxH/h; w=Math.round(w*k); h=maxH; }
    w += w%2; h += h%2;
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const g=c.getContext('2d'), dur=v.duration;
    if(!isFinite(dur)) throw new Error('Não foi possível descobrir a duração do vídeo.');
    const ts = ov ? ov.ts : Math.max(0, it.trim ? it.trim.s : 0), te = ov ? ov.te : Math.min(dur, it.trim ? it.trim.e : dur);
    const fade = t => { let f=1; if(A.fi>0) f=Math.min(f,(t-ts)/A.spd/A.fi); if(A.fo>0) f=Math.min(f,(te-t)/A.spd/A.fo); return Math.max(0,Math.min(1,f)); };
    const drawOut = t => { edf.shift = stab ? stab.step() : null; paint(g,v,edf,geo,k); overlay(g,w,h,A,fade(t)); };

    if(gifOut){
      const fps=o.fps||12, total=Math.max(1,Math.floor((te-ts)/A.spd*fps));
      if(total>600) throw new Error('Vídeo longo demais para GIF (máx. 600 quadros). Reduza o fps ou use um trecho menor.');
      const gif=new GIF({workers:2,quality:Math.max(1,Math.round(30-o.q*0.27)),width:w,height:h,workerScript:await getGifWorker()});
      for(let i=0;i<total;i++){
        if(ab && ab.v) throw new Error('Cancelado');
        const t=Math.min(ts+i*A.spd/fps,Math.max(0,te-0.05));
        if(Math.abs(v.currentTime-t)>0.001){ const sk=new Promise(r=>v.onseeked=r); v.currentTime=t; await sk; }
        drawOut(t); gif.addFrame(g,{copy:true,delay:Math.round(1000/fps)});
        setProg(it,.5*i/total);
      }
      const blob = await new Promise(r=>{ gif.on('progress',p=>setProg(it,.5+.5*p)); gif.on('finished',r); gif.render(); });
      return {blob, ext:'gif'};
    }

    const list = o.fmt==='webm' ? ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
                                : ['video/mp4;codecs=avc1,mp4a.40.2','video/mp4'];
    const mime = list.find(m=>MediaRecorder.isTypeSupported(m));
    if(!mime) throw new Error(`Este navegador não grava ${o.fmt.toUpperCase()}. Tente WebM.`);
    const fps=o.fps||30, ac=new (window.AudioContext||window.webkitAudioContext)();
    await ac.resume();
    if(ts>0.01){ const sk=new Promise(r=>v.onseeked=r); v.currentTime=ts; await sk; }
    const dest=ac.createMediaStreamDestination();
    const base=ed.vol*normG, gn=ac.createGain(); gn.gain.value=base*(A.fi>0?0:1);
    let node=ac.createMediaElementSource(v); if(ed.hp){ const hp=ac.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=90; node.connect(hp); node=hp; }
    node.connect(gn); gn.connect(dest);   // sem conectar à saída: não toca som
    const stream=c.captureStream();
    dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:outBitrate(it,v.videoWidth,v.videoHeight,w,h,fps,o.q),audioBitsPerSecond:128000});
    const parts=[]; rec.ondataavailable=e=>{ if(e.data.size) parts.push(e.data); };
    convCtl={ pause(){ if(rec.state==='recording'){ rec.pause(); v.pause(); } }, resume(){ if(rec.state==='paused'){ rec.resume(); v.play().catch(()=>{}); } }, cancel(){ if(rec.state!=='inactive') rec.stop(); v.pause(); } };
    let stop=false, iv=null, last=0, fin=()=>{};
    const hasRVFC = 'requestVideoFrameCallback' in v;
    const draw=()=>{
      if(stop) return;
      if((ab && ab.v) || v.currentTime>=te-0.02){ fin(); return; }
      const now=performance.now();
      if(now-last >= 1000/fps-5){ last=now; drawOut(v.currentTime); gn.gain.setTargetAtTime(base*fade(v.currentTime),ac.currentTime,.02); setProg(it,(v.currentTime-ts)/Math.max(.1,te-ts)); }
      if(hasRVFC) v.requestVideoFrameCallback(draw);
    };
    if(hasRVFC) v.requestVideoFrameCallback(draw); else iv=setInterval(draw,1000/fps);
    await new Promise((res,rej)=>{
      rec.onstop=res; fin=()=>{ if(rec.state!=='inactive') rec.stop(); v.pause(); }; v.onended=fin; v.ontimeupdate=()=>{ if(v.currentTime>=te-0.02) fin(); }; v.onerror=()=>rej(new Error('Erro ao reproduzir o vídeo.'));
      drawOut(v.currentTime); rec.start(500);
      v.playbackRate=A.spd; v.play().catch(()=>{ rec.stop(); rej(new Error('O navegador bloqueou a reprodução. Clique em Converter de novo.')); });
    }).finally(()=>{ stop=true; clearInterval(iv); ac.close(); convCtl=null; });
    if(ab && ab.v) throw new Error('Cancelado');
    const ext = o.fmt==='webm' ? 'webm' : o.fmt;
    return {blob:new Blob(parts,{type: mime.split(';')[0]}), ext};
  } finally { URL.revokeObjectURL(url); }
}

async function doGifImage(it){
  const o = opts.image, f = it.file, KEY = [255,0,255];
  if(typeof ImageDecoder==='undefined') throw new Error('Este navegador não consegue ler os quadros do GIF. Use o Chrome ou o Edge.');
  if(typeof GIF==='undefined') throw new Error('A ferramenta de GIF não carregou. Verifique a internet e recarregue a página.');
  const buf = await f.arrayBuffer();
  let hasT = false;   // o primeiro quadro tem partes transparentes?
  const dec = new ImageDecoder({data:buf, type:'image/gif'});
  try{
    await dec.tracks.ready;
    const n = dec.tracks.selectedTrack.frameCount;
    if(n>600) throw new Error('GIF longo demais (máx. 600 quadros).');
    let gif=null, c, g, w=0, h=0;
    for(let i=0;i<n;i++){
      const {image} = await dec.decode({frameIndex:i});
      if(!gif){
        w = image.displayWidth; h = image.displayHeight;
        if(o.w && w>o.w){ h = Math.round(h*o.w/w); w = o.w; }
        c = document.createElement('canvas'); c.width = w; c.height = h; g = c.getContext('2d',{willReadFrequently:true});
        g.drawImage(image,0,0,w,h);
        { const a = g.getImageData(0,0,w,h).data; for(let p=3;p<a.length;p+=4) if(a[p]<128){ hasT = true; break; } }
        gif = new GIF({workers:2, quality:Math.max(1,Math.round(30-o.q*0.27)), width:w, height:h, workerScript:await getGifWorker(), transparent: hasT ? 0xFF00FF : null});
      }
      g.clearRect(0,0,w,h); g.drawImage(image,0,0,w,h);
      const delay = Math.max(20, Math.round((image.duration||100000)/1000)); image.close();
      if(hasT){
        const d = g.getImageData(0,0,w,h), a = d.data;
        for(let p=0;p<a.length;p+=4){
          if(a[p+3]<128){ a[p]=KEY[0]; a[p+1]=KEY[1]; a[p+2]=KEY[2]; }
          else if(a[p]===KEY[0] && a[p+1]===KEY[1] && a[p+2]===KEY[2]) a[p+2]=254;
          a[p+3]=255;
        }
        g.putImageData(d,0,0);
      }
      gif.addFrame(g,{copy:true, delay, dispose: hasT ? 2 : -1});
      setProg(it,.5*(i+1)/n);
    }
    const blob = await new Promise(r=>{ gif.on('progress',p=>setProg(it,.5+.5*p)); gif.on('finished',r); gif.render(); });
    return {blob, ext:'gif'};
  } finally { dec.close(); }
}

async function doImage(it){
  const o = opts.image, f = it.file;
  if(f.type==='image/gif' && o.fmt==='keep') return doGifImage(it);
  let type = {keep:null, webp:'image/webp', jpeg:'image/jpeg', png:'image/png'}[o.fmt];
  if(!type) type = ['image/jpeg','image/png','image/webp'].includes(f.type) ? f.type : 'image/webp';
  const bmp = await createImageBitmap(f);
  let w = bmp.width, h = bmp.height;
  if(o.w && w>o.w){ h = Math.round(h*o.w/w); w = o.w; }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if(type==='image/jpeg'){ g.fillStyle='#fff'; g.fillRect(0,0,w,h); }
  g.drawImage(bmp,0,0,w,h);
  let blob = await new Promise(r => c.toBlob(r, type, o.q/100));
  if(!blob || blob.type!==type) throw new Error('Este navegador não gera este formato.');
  if(type===f.type && type!=='image/png' && o.q<100 && blob.size>=f.size){
    let lo=.3, hi=o.q/100, best=null;
    for(let i=0;i<6;i++){ const m=(lo+hi)/2, b=await new Promise(r=>c.toBlob(r,type,m)); if(b && b.size<f.size){ best=b; lo=m; } else hi=m; }
    if(best) blob=best;
  }
  const ext = type.split('/')[1].replace('jpeg','jpg');
  return {blob, ext};
}

function cancelConv(){
  if(!ABORT.cur) return;
  ABORT.cur.v = true; setStatus('Cancelando…');
  if(convCtl && convCtl.cancel) convCtl.cancel();
}
async function runAll(){
  busy = true; convBusy = true; ABORT.cur = {v:false}; renderQueue();
  const kind = tab;
  for(const it of items[kind]){
    if(ABORT.cur.v) break;
    if(it.state==='done' && !it.stale) continue;
    it._t0 = 0; it.state = 'working'; renderQueue();
    try{
      const r = kind==='image' ? await doImage(it) : kind==='audio' ? await doAudio(it, it.editor ? edCfg(it,opts.audio) : undefined) : await doVideo(it);
      if(it.out) URL.revokeObjectURL(it.out.url);
      const same = extOf(it.file.name)===r.ext;
      it.out = {blob:r.blob, size:r.blob.size, url:URL.createObjectURL(r.blob),
        name: baseOf(it.file.name)+((it.trim&&(it.trim.s>0.05||it.trim.e<it.dur-0.05))?'-trecho':(same?'-comprimido':''))+'.'+r.ext};
      it.state = 'done'; it.stale = false;
    }catch(e){
      if(e && e.message==='Cancelado'){ it.state = it.out ? 'done' : 'ready'; if(it.out) it.stale = true; }
      else { it.state = 'error'; it.msg = (e && e.message) ? e.message : 'Falha na conversão.'; console.error(e); }
    }
    renderQueue();
  }
  const cancelled = ABORT.cur && ABORT.cur.v;
  busy = false; convBusy = false; ABORT.cur = null; renderQueue();
  setStatus(cancelled ? 'Conversão cancelada.' : '');
}

/* ---------- editor de vídeo ---------- */
const ico = (p, f, z=18) => `<svg viewBox="0 0 24 24" width="${z}" height="${z}" ${f?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${p}</svg>`;
const IC = {
  play: ico('<path d="M8 5v14l11-7z"/>',1), pause: ico('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',1),
  vol: ico('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  rot: ico('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
  flip: ico('<path d="M12 3v18"/><path d="M8 7 3 12l5 5z"/><path d="M16 7l5 5-5 5z"/>'),
  crop: ico('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>'),
  fade: ico('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
  filt: ico('<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  spd: ico('<path d="M12 14l4-4"/><path d="M3.3 17a10 10 0 1 1 17.4 0"/>'),
  playL: ico('<path d="M8 5v14l11-7z"/>',1,64), pauseL: ico('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',1,64),
  dl: ico('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  trash: ico('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>'),
  swap: ico('<path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/>'),
  conv: ico('<path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"/><path d="M21 21v-5h-5"/>'),
  align: ico('<path d="M4 16 20 8"/><path d="M4 20h16"/>'),
  eye: ico('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  x: ico('<path d="M6 6l12 12M18 6 6 18"/>'),
  img: ico('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>'),
  norm: ico('<path d="M4 14v4M9 8v10M14 4v14M19 10v8"/>'),
  hp: ico('<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h7"/>'),
  blur: ico('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  bw: ico('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M21 3v15a3 3 0 0 1-3 3H3z" fill="currentColor"/>'),
  stab: ico('<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>'),
  undo: ico('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  expand: ico('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  free: ico('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/>')
};
const ratioIc = (w,h) => { const k=18/Math.max(w,h), rw=w*k, rh=h*k; return ico(`<rect x="${(12-rw/2).toFixed(1)}" y="${(12-rh/2).toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="2"/>`); };
const ED = {
  it:null, v:null, raf:0, ro:null,
  fmt(t){ const d=Math.floor(t*10)/10, m=Math.floor(d/60); return String(m).padStart(2,'0')+':'+(d-m*60).toFixed(1).padStart(4,'0'); },
  pause(){ if(this.v) this.v.pause(); },
  close(){
    closePrev();
    cancelAnimationFrame(this.raf); if(this.ro){ this.ro.disconnect(); this.ro=null; }
    const was=this.it; if(was && was.url) URL.revokeObjectURL(was.url);
    this.it=null; this.v=null; this.estimate();
    const r=$('#editor'); r.innerHTML=''; r.hidden=true;
    if(was) renderControls();
  },
  /* guarda o editor aberto (ajustes, trecho, onda) para voltar a ele ao trocar de aba */
  suspend(){
    const it=this.it, root=$('#editor'); if(!it) return;
    closePrev(true);
    cancelAnimationFrame(this.raf); if(this.ro){ this.ro.disconnect(); this.ro=null; }
    if(this.v) this.v.pause();
    const frag=document.createDocumentFragment(); while(root.firstChild) frag.appendChild(root.firstChild);
    it._dom=frag; this.it=null; this.v=null; root.hidden=true;
  },
  resume(it){
    const root=$('#editor'); if(this.it && this.it!==it) this.suspend();
    if(this.it===it || !it._dom) return;
    while(root.firstChild) root.removeChild(root.firstChild);
    root.appendChild(it._dom); it._dom=null; root.hidden=false;
    this.it=it; this.v=$('#edV'); this.sw=$('#edStage').clientWidth;
    this.layout(); this.sync(); this.update(); if(it.tab==='video') this.fitUI(); if(!it._thumbsDone) this.thumbs();
    this.ro=new ResizeObserver(en=>{ this.sw=en[0].contentRect.width; this.layout(); this.sync(); }); this.ro.observe($('#edStage'));
  },
  async open(it){
    if(this.it && this.it!==it) this.suspend();
    it.tab=tab; it.edit=defaultEdit(); it.adv=!!this.advPref;
    this.it=it; it.url=URL.createObjectURL(it.file);
    const isV = it.tab==='video', root=$('#editor'); root.hidden=false;
    root.innerHTML=`
      <div class="ed-top"><div><div class="name" title="${esc(it.file.name)}">${esc(it.file.name)}</div><div class="meta">${fmtSize(it.file.size)}</div></div>
        <div class="acts"><button class="btn" id="edSwap">${IC.swap}<span>Trocar ${isV?'vídeo':'áudio'}</span></button><button class="btn" id="edRm">${IC.trash}<span>Remover</span></button></div></div>
      <div class="stage${isV?'':' is-audio'}" id="edStage" tabindex="0" aria-label="${isV?'Pré-visualização. Espaço toca ou pausa, setas andam quadro a quadro.':'Player de áudio. Espaço toca ou pausa.'}">
        <div class="wrap" id="edWrap"><canvas id="edBg" class="bgcv" hidden></canvas><video id="edV" playsinline preload="auto"></video>
          <div class="crop" id="edCrop" hidden><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div>
          <button class="playbtn" id="edPlay" aria-label="Tocar trecho" title="Tocar trecho (espaço)">${IC.playL}</button></div>
          ${isV?`<div class="smore-box"><button class="smore" id="edMore" aria-haspopup="menu" aria-expanded="false" aria-controls="edMoreMenu" aria-label="Mais opções do preview" title="Mais opções"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button><div class="smenu" id="edMoreMenu" role="menu" hidden><button class="smitem" role="menuitem" id="edPng">${IC.img}<span>Salvar quadro (PNG)</span></button></div></div>`:''}</div>
      <div id="edLock" style="display:contents">
        <div class="tlwrap"><div class="tl" id="edTl" aria-label="Linha do tempo">
          <div class="strip" id="edStrip"><canvas id="edWave"></canvas></div>
          <div class="shade" id="edShL" style="left:0"></div><div class="shade" id="edShR" style="right:0"></div>
          <div class="sel" id="edSel"></div><div class="ph" id="edPh"></div>
          <button class="h" data-h="s" id="edH_s" role="slider" aria-label="Início do trecho" title="Início do trecho (setas ajustam 0,1 s; Shift, 1 s)"></button>
          <button class="h" data-h="e" id="edH_e" role="slider" aria-label="Fim do trecho" title="Fim do trecho (setas ajustam 0,1 s; Shift, 1 s)"></button>
        </div></div>
        <div class="tl-info"><span class="t" id="edT_s"></span><span class="len" id="edLen"></span><span class="t" id="edT_e"></span></div>
        <div class="tgroup">
          <div class="thead"><div class="acts" style="align-items:center;gap:var(--s2)"><span class="gl">Ferramentas</span><button class="btn ghost" id="edResetAll" title="Voltar todos os ajustes ao padrão" hidden>Redefinir tudo</button></div>
            <label class="switch"><input type="checkbox" role="switch" id="edAdv"${this.advPref?' checked':''}><span class="trk"></span><span>Edição avançada</span></label></div>
          <div class="tgrid" role="toolbar" aria-label="Ferramentas">
            <button class="btn tool" id="tVol" data-panel="pVol" aria-expanded="false">${IC.vol}<span>Som</span></button>
            ${isV?`<span id="edFx" style="display:contents">
              <button class="btn tool" id="edRot">${IC.rot}<span>Girar</span></button>
              <button class="btn tool" id="edFlip" aria-pressed="false">${IC.flip}<span>Espelhar</span></button>
              <button class="btn tool" id="tCrop" data-panel="pCrop" aria-expanded="false">${IC.crop}<span>Enquadrar</span></button></span>`:''}
            <span id="edAdvA" style="display:contents"><button class="btn tool" id="tFade" data-panel="pFade" aria-expanded="false">${IC.fade}<span>Fade</span></button></span>
            ${isV?`<span id="edAdvV" style="display:contents">
              <button class="btn tool" id="tFilt" data-panel="pFilt" aria-expanded="false">${IC.filt}<span>Filtros</span></button>
              <button class="btn tool" id="tAlin" data-panel="pAlin" aria-expanded="false">${IC.align}<span>Alinhar</span></button>
              <button class="btn tool" id="tSpd" data-panel="pSpd" aria-expanded="false">${IC.spd}<span>Velocidade</span></button></span>`:''}
          </div>
        <div class="tpanel" id="pVol" hidden>
          <label><span class="row">Volume <b id="edVolV">100%</b></span><input type="range" id="edVol" min="0" max="150" value="100"></label>
          <div class="tset">
            <label class="tbtn"><input type="checkbox" data-e="norm">${IC.norm}<span>Normalizar volume</span></label>
            <label class="tbtn"><input type="checkbox" data-e="hp">${IC.hp}<span>Reduzir ruído grave</span></label></div>
          <p class="hint">Normalizar deixa o volume uniforme. Reduzir ruído grave ajuda com vento e ronco. Para ouvir o efeito, use Pré-visualizar resultado (Edição avançada).</p>
        </div>
        ${isV?`<div class="tpanel" id="pCrop" hidden>
          <div class="tset" role="group" aria-label="Proporção do quadro">
            <button type="button" class="tbtn" data-ar="none" aria-pressed="true">${IC.img}<span>Original</span></button><button type="button" class="tbtn" data-ar="free" aria-pressed="false">${IC.free}<span>Livre</span></button>
            <button type="button" class="tbtn" data-ar="1:1" aria-pressed="false">${ratioIc(1,1)}<span>1:1</span></button><button type="button" class="tbtn" data-ar="4:5" aria-pressed="false">${ratioIc(4,5)}<span>4:5</span></button>
            <button type="button" class="tbtn" data-ar="9:16" aria-pressed="false">${ratioIc(9,16)}<span>9:16</span></button><button type="button" class="tbtn" data-ar="16:9" aria-pressed="false">${ratioIc(16,9)}<span>16:9</span></button></div>
          <div class="tset" role="group" aria-label="Modo do enquadramento">
            <button type="button" class="tbtn" data-mode="crop" aria-pressed="true" disabled>${IC.crop}<span>Cortar</span></button><button type="button" class="tbtn" data-mode="extend" aria-pressed="false" disabled>${IC.expand}<span>Estender</span></button>
            <label class="tbtn" id="edBlurL" hidden><input type="checkbox" data-e="blur" checked>${IC.blur}<span>Fundo desfocado</span></label></div>
          <p class="hint">Cortar: arraste o retângulo sobre o vídeo. Estender: mantém o vídeo inteiro e preenche as bordas.</p>
        </div>`:''}
        <div id="edAdvG" style="display:contents" hidden>
        <div class="tpanel" id="pFade" hidden>
          <label><span class="row">Fade de entrada <b data-o="fi">0 s</b></span><input type="range" min="0" max="5" step=".5" value="0" data-a="fi"></label>
          <label><span class="row">Fade de saída <b data-o="fo">0 s</b></span><input type="range" min="0" max="5" step=".5" value="0" data-a="fo"></label>
          <p class="hint">Suaviza o começo e o fim do trecho, ${isV?'na imagem e no som':'no som'}.</p>
        </div>
        ${isV?`<div class="tpanel" id="pFilt" hidden>
          <label><span class="row">Brilho <b data-o="bri">100%</b></span><input type="range" min="50" max="150" value="100" data-a="bri"></label>
          <label><span class="row">Contraste <b data-o="con">100%</b></span><input type="range" min="50" max="150" value="100" data-a="con"></label>
          <label><span class="row">Saturação <b data-o="sat">100%</b></span><input type="range" min="0" max="200" value="100" data-a="sat"></label>
          <div class="tset"><button type="button" class="tbtn" data-bw aria-pressed="false">${IC.bw}<span>Preto e branco</span></button><button type="button" class="tbtn" id="edFiltReset">${IC.undo}<span>Redefinir</span></button></div>
        </div>
        <div class="tpanel" id="pAlin" hidden>
          <label><span class="row">Inclinação <b data-o="tilt">0°</b></span><input type="range" min="-15" max="15" step=".5" value="0" data-a="tilt"></label>
          <label><span class="row">Intensidade <b data-o="stab">50%</b></span><input type="range" min="10" max="100" step="5" value="50" data-a="stab" disabled></label>
          <div class="tset"><label class="tbtn"><input type="checkbox" data-a="stabOn">${IC.stab}<span>Estabilizar</span></label><button type="button" class="tbtn" id="edAlinReset">${IC.undo}<span>Redefinir</span></button></div>
          <p class="hint">Estabilizar corrige tremidas sozinho. A inclinação aparece ao vivo; a estabilização, só em Pré-visualizar resultado. As duas ampliam levemente a imagem. Não vale para GIF.</p>
        </div>
        <div class="tpanel" id="pSpd" hidden><div class="tset" role="group" aria-label="Velocidade">
          <button type="button" class="tbtn num" data-sp="0.5" aria-pressed="false"><span>0,5x</span></button>
          <button type="button" class="tbtn num" data-sp="0.75" aria-pressed="false"><span>0,75x</span></button>
          <button type="button" class="tbtn num" data-sp="1" aria-pressed="true"><span>1x</span></button>
          <button type="button" class="tbtn num" data-sp="1.25" aria-pressed="false"><span>1,25x</span></button>
          <button type="button" class="tbtn num" data-sp="1.5" aria-pressed="false"><span>1,5x</span></button>
          <button type="button" class="tbtn num" data-sp="2" aria-pressed="false"><span>2x</span></button>
          </div>
          <p class="hint">Também muda a duração do arquivo convertido.</p></div>`:''}
        </div>
        </div>
        <div class="prevrow" id="edPrevG" hidden><button class="btn prevbtn" id="edPrev">${IC.eye}<span>Pré-visualizar resultado</span></button><p class="hint prevhint">Gera uma amostra de até 6 s com os ajustes aplicados.</p></div>
      </div>
      <div class="res" id="edRes" aria-live="polite"></div>`;
    const v=this.v=$('#edV'); v.src=it.url;
    try{
      await new Promise((res,rej)=>{ v.onloadedmetadata=res; v.onerror=()=>rej(); });
      if(!isFinite(v.duration) || (isV && !v.videoWidth)) throw 0;
    }catch(e){
      if(this.it!==it) return;
      items[it.tab]=[]; this.close(); renderQueue();
      setStatus(isV ? 'Este vídeo está num formato que o navegador não abre (comum em iPhone e gravações de tela). Tente no Chrome ou Edge, no computador.' : 'Este navegador não consegue ler este áudio. Tente outro arquivo ou converta antes para MP3 ou WAV.');
      return;
    }
    if(this.it!==it) return;
    it.dur=v.duration; it.trim={s:0,e:v.duration};
    this.bind(); this.layout(); this.sync(); this.update(); this.thumbs(); if(isV) this.fitUI();
    this.ro=new ResizeObserver(en=>{ this.sw=en[0].contentRect.width; this.layout(); this.sync(); }); this.ro.observe($('#edStage'));
  },
  layout(){
    const it=this.it, v=this.v; if(!it||!v||!v.videoWidth) return;
    const st=$('#edStage'), e=it.edit, g=frameGeom(v,e), Wd=e.ext?g.cw:g.pw, Hd=e.ext?g.ch:g.ph;
    const k=Math.min(Math.max(120,this.sw||st.clientWidth)/Wd, Math.max(160,innerHeight*.46)/Hd);
    const W=Wd*k, H=Hd*k, bw=v.videoWidth*k, bh=v.videoHeight*k, A=advOf(it), S=coverScale(A.tilt,g.pw,g.ph);
    const wr=$('#edWrap'); wr.style.width=W+'px'; wr.style.height=H+'px'; wr.style.background=(e.ext&&e.blur===false)?'#000':'';
    v.style.cssText=`width:${bw}px;height:${bh}px;left:${(W-bw)/2}px;top:${(H-bh)/2}px;transform:rotate(${A.tilt}deg) scale(${S}) scaleX(${e.flip?-1:1}) rotate(${e.rot}deg);filter:${cssFilter(A)}`;
    { const bg=$('#edBg'); if(bg) bg.style.filter = 'blur(14px)' + (cssFilter(A)==='none' ? '' : ' '+cssFilter(A)); }
    this.drawBg();
  },
  drawBg(){
    const it=this.it, v=this.v, c=$('#edBg'); if(!it||!v||!c||c.hidden||!v.videoWidth) return;
    const e=it.edit, g=frameGeom(v,e), cw=96, ch=Math.max(8,Math.round(96*g.ch/g.cw));
    if(c.width!==cw||c.height!==ch){ c.width=cw; c.height=ch; }
    const x=c.getContext('2d'), s=Math.max(g.cw/g.pw,g.ch/g.ph)*1.2, k=cw/g.cw;
    x.setTransform(k,0,0,k,0,0); x.translate(g.cw/2,g.ch/2); x.scale(s*(e.flip?-1:1),s); x.rotate(e.rot*Math.PI/180);
    x.drawImage(v,-v.videoWidth/2,-v.videoHeight/2); x.setTransform(1,0,0,1,0,0);
  },
  bind(){
    const it=this.it, v=this.v, tl=$('#edTl'), self=this, isV=it.tab==='video';
    $('#edRm').onclick=()=>{ if(busy) return; items[it.tab]=[]; self.close(); setStatus(''); renderQueue(); };
    $('#edSwap').onclick=()=>{ if(busy) return; items[it.tab]=[]; self.close(); setStatus(''); renderQueue(); $('#file').click(); };
    $('#edPlay').onclick=()=>self.toggle();
    $('#edVol').oninput=ev=>{ const p=Number(ev.target.value); it.edit.vol=p/100; v.volume=Math.min(1,p/100); $('#edVolV').textContent=p+'%'; self.touch(); };
    v.onplay=()=>{ const b=$('#edPlay'); b.innerHTML=IC.pauseL; b.setAttribute('aria-label','Pausar'); b.title='Pausar (espaço)'; $('#edWrap').classList.add('playing'); self.loop(); };
    v.onpause=()=>{ const b=$('#edPlay'); b.innerHTML=IC.playL; b.setAttribute('aria-label','Tocar trecho'); b.title='Tocar trecho (espaço)'; $('#edWrap').classList.remove('playing'); };
    document.querySelectorAll('#editor [data-panel]').forEach(b=>b.onclick=()=>self.openTool(b));
    v.onseeked=()=>{ self.playhead(); self.drawBg(); };
    for(const k of ['s','e']){
      $('#edH_'+k).onkeydown=ev=>{
        const d = ev.key==='ArrowLeft' ? -1 : ev.key==='ArrowRight' ? 1 : 0; if(!d) return;
        ev.preventDefault(); self.setTrim(k, it.trim[k] + d*(ev.shiftKey?1:.1));
      };
    }
    $('#edStage').onkeydown=ev=>{
      if(ev.code==='Space'){ if(ev.target.closest('button')) return; ev.preventDefault(); self.toggle(); }
      else if(ev.key==='ArrowLeft'||ev.key==='ArrowRight'){ ev.preventDefault(); v.pause(); v.currentTime=Math.max(0,Math.min(it.dur, v.currentTime+(ev.key==='ArrowLeft'?-1:1)*(ev.shiftKey?1:1/30))); }
    };
    let drag=null;
    const pos=ev=>{ const r=tl.getBoundingClientRect(); return Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width))*it.dur; };
    tl.addEventListener('pointerdown',ev=>{
      const h=ev.target.closest('[data-h]');
      if(h){ drag=h.dataset.h; h.setPointerCapture(ev.pointerId); h.focus(); }
      else { drag='p'; tl.setPointerCapture(ev.pointerId); v.pause(); v.currentTime=pos(ev); }
      ev.preventDefault();
    });
    tl.addEventListener('pointermove',ev=>{ if(!drag) return; const t=pos(ev); if(drag==='p'){ v.currentTime=t; } else self.setTrim(drag,t); });
    ['pointerup','pointercancel'].forEach(n=>tl.addEventListener(n,()=>{ drag=null; }));
    $('#edAdv').onchange=ev=>{ it.adv=ev.target.checked; self.advPref=it.adv; savePrefs(); if(!it.adv) self.closeAdv(); self.update(); self.touch(); };
    const lock=$('#edLock');
    lock.addEventListener('input',ev=>{
      const t=ev.target, k=t.dataset && t.dataset.a, ke=t.dataset && t.dataset.e;
      if(ke){ it.edit[ke]=t.checked; if(ke==='blur'){ self.layout(); self.fitUI(); } self.touch(); return; }
      if(!k) return;
      it.edit.a[k] = t.type==='checkbox' ? t.checked : t.dataset.t==='s' ? t.value : Number(t.value);
      self.syncAdv(); self.touch();
    });
    $('#edPrev').onclick=()=>previewResult();
    $('#edResetAll').onclick=()=>self.resetAll();
    lock.addEventListener('click',ev=>{
      const b=ev.target.closest('[data-bw],[data-sp],#edFiltReset,#edAlinReset'); if(!b) return; const a=it.edit.a;
      if(b.id==='edAlinReset'){ Object.assign(a,{tilt:0,stabOn:false,stab:50}); lock.querySelector('[data-a=tilt]').value=0; lock.querySelector('[data-a=stab]').value=50; lock.querySelector('[data-a=stabOn]').checked=false; }
      else if(b.dataset.bw!==undefined) a.bw=!a.bw; else if(b.dataset.sp) a.spd=Number(b.dataset.sp);
      else { Object.assign(a,{bri:100,con:100,sat:100,bw:false}); lock.querySelectorAll('[data-a=bri],[data-a=con],[data-a=sat]').forEach(x=>x.value=100); }
      self.syncAdv(); self.touch();
    });
    if(!isV) return;
    { const mb=$('#edMore'), mm=$('#edMoreMenu'), set=o=>{ if(o) FX.pop(mm,'top right'); else FX.unpop(mm); mb.setAttribute('aria-expanded',o); };
      mb.onclick=ev=>{ ev.stopPropagation(); set(mm.hidden); if(!mm.hidden) $('#edPng').focus(); };
      mm.onclick=ev=>ev.stopPropagation();
      mm.addEventListener('focusout',ev=>{ if(!mm.contains(ev.relatedTarget) && ev.relatedTarget!==mb) set(false); });
      mm.addEventListener('keydown',ev=>{ if(ev.key==='Escape'){ ev.stopPropagation(); set(false); mb.focus(); } });
      $('#edPng').onclick=()=>{ self.frame('image/png'); set(false); mb.focus(); }; }
    $('#edRot').onclick=()=>{ const e=it.edit; e.rot=(e.rot+90)%360; e.crop=null; e.ar=null; e.ext=0; e.arKey='none'; self.fitUI(); self.layout(); self.syncCrop(); self.touch(); };
    $('#edFlip').onclick=()=>{ const e=it.edit; e.flip=!e.flip; if(e.crop) e.crop.x=1-e.crop.x-e.crop.w; $('#edFlip').setAttribute('aria-pressed',e.flip); self.layout(); self.syncCrop(); self.touch(); };
    document.querySelectorAll('#editor [data-ar]').forEach(b=>b.onclick=()=>self.setAspect(b.dataset.ar));
    document.querySelectorAll('#editor [data-mode]').forEach(b=>b.onclick=()=>{ it.edit.mode=b.dataset.mode; self.applyFit(); });
    const cr=$('#edCrop'), wrap=$('#edWrap'); let cd=null;
    const np=ev=>{ const r=wrap.getBoundingClientRect(); return {x:Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width)), y:Math.min(1,Math.max(0,(ev.clientY-r.top)/r.height))}; };
    cr.addEventListener('pointerdown',ev=>{ const c=it.edit.crop; if(!c) return; cd={mode:ev.target.dataset.c||'move', c0:{...c}, p0:np(ev)}; cr.setPointerCapture(ev.pointerId); ev.preventDefault(); });
    cr.addEventListener('pointermove',ev=>{ if(cd) self.dragCrop(cd,np(ev)); });
    ['pointerup','pointercancel'].forEach(n=>cr.addEventListener(n,()=>{ cd=null; }));
  },
  resetAll(){
    const it=this.it, lock=$('#edLock'); it.edit=defaultEdit();
    lock.querySelectorAll('[data-a]').forEach(x=>{ const d=NEUTRAL[x.dataset.a]; if(x.type==='checkbox') x.checked=!!d; else x.value=d; });
    lock.querySelectorAll('[data-e]').forEach(x=>{ x.checked = x.dataset.e==='blur'; });
    $('#edVol').value=100; $('#edVolV').textContent='100%'; this.v.volume=1;
    const fl=$('#edFlip'); if(fl) fl.setAttribute('aria-pressed','false');
    if(it.tab==='video') this.fitUI();
    this.syncAdv(); this.layout(); this.syncCrop(); this.touch();
  },
  setAspect(val){ this.it.edit.arKey=val; this.applyFit(); },
  applyFit(){
    const e=this.it.edit, g=frameGeom(this.v,{...e,ext:0}), val=e.arKey||'none';
    if(val==='free') e.mode='crop';
    if(val==='none'){ e.crop=null; e.ar=null; e.ext=0; }
    else if(val==='free'){ e.ar=null; e.ext=0; if(!e.crop) e.crop={x:.1,y:.1,w:.8,h:.8}; }
    else {
      const [a,b]=val.split(':').map(Number), ar=a/b;
      if(e.mode==='extend'){ e.crop=null; e.ar=null; e.ext=ar; }
      else { e.ext=0; e.ar=ar; const w=Math.min(g.pw,g.ph*ar), h=w/ar; e.crop={x:(g.pw-w)/2/g.pw,y:(g.ph-h)/2/g.ph,w:w/g.pw,h:h/g.ph}; }
    }
    this.fitUI(); this.layout(); this.syncCrop(); this.touch();
  },
  fitUI(){
    const e=this.it.edit, val=e.arKey||'none', ratio=val!=='none'&&val!=='free';
    this.markAr(val);
    document.querySelectorAll('#editor [data-mode]').forEach(b=>{ b.setAttribute('aria-pressed',b.dataset.mode===e.mode); b.disabled=!ratio; });
    const bl=$('#edBlurL'); if(bl) bl.hidden=!(ratio && e.mode==='extend');
    const bg=$('#edBg'); if(bg) bg.hidden=!(e.ext && e.blur!==false);
    this.drawBg();
  },
  markAr(val){ document.querySelectorAll('#editor [data-ar]').forEach(b=>b.setAttribute('aria-pressed', b.dataset.ar===val)); },
  openTool(btn){
    const p=$('#'+btn.dataset.panel), open=p.hidden;
    document.querySelectorAll('#editor .tpanel').forEach(x=>{ if(x!==p) FX.collapse(x); });
    document.querySelectorAll('#editor [data-panel]').forEach(b=>b.setAttribute('aria-expanded','false'));
    if(open){ FX.expand(p); btn.setAttribute('aria-expanded','true'); } else FX.collapse(p);
  },
  syncTools(){
    const it=this.it; if(!it||!$('#tVol')) return;
    $('#tVol').dataset.on = it.edit.vol!==1 || it.edit.norm || it.edit.hp;
    const tc=$('#tCrop'); if(tc) tc.dataset.on = !!it.edit.crop || !!it.edit.ext;
    const a=it.edit.a, on=(id,v)=>{ const b=$('#'+id); if(b) b.dataset.on=v; };
    on('tFade',a.fi>0||a.fo>0); on('tFilt',a.bri!==100||a.con!==100||a.sat!==100||a.bw); on('tAlin',a.tilt!==0||a.stabOn); on('tSpd',a.spd!==1);
    { const rb=$('#edResetAll'), e=it.edit; if(rb) rb.hidden = !(e.vol!==1||e.norm||e.hp||e.crop||e.ext||e.rot||e.flip||a.fi>0||a.fo>0||a.bri!==100||a.con!==100||a.sat!==100||a.bw||a.tilt!==0||a.stabOn||a.spd!==1); }
  },
  closeAdv(){
    ['pFade','pFilt','pAlin','pSpd'].forEach(id=>{ const p=$('#'+id); if(p) p.hidden=true; });
    ['tFade','tFilt','tAlin','tSpd'].forEach(id=>{ const b=$('#'+id); if(b) b.setAttribute('aria-expanded','false'); });
  },
  syncAdv(){
    const it=this.it, root=$('#edLock'); if(!it||!this.v||!root) return;
    const a=it.edit.a;
    root.querySelectorAll('[data-o]').forEach(b=>{ const k=b.dataset.o, x=a[k]; b.textContent=(k==='fi'||k==='fo') ? String(x).replace('.',',')+' s' : k==='tilt' ? (x>0?'+':'')+String(x).replace('.',',')+'°' : x+'%'; });
    const sb=root.querySelector('[data-a=stab]'); if(sb) sb.disabled=!a.stabOn;
    const sc=root.querySelector('[data-a=stabOn]'); if(sc) sc.disabled = opts.video.fmt==='gif';
    root.querySelectorAll('[data-bw]').forEach(b=>b.setAttribute('aria-pressed',a.bw));
    root.querySelectorAll('[data-sp]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.sp)===a.spd));
    this.syncTools();
    this.v.playbackRate=advOf(it).spd; this.layout();
    const wave = it.tab==='audio' || (it.adv && opts.video.fmt==='mp3');
    $('#edStrip').classList.toggle('wave',wave); if(wave) this.wave();
  },
  async wave(){
    const it=this.it;
    if(it.wave){ this.drawWave(); return; }
    if(it.wave===false || it._waving) return;
    it._waving=true;
    try{
      const ac=new (window.AudioContext||window.webkitAudioContext)();
      const buf=await ac.decodeAudioData(await it.file.arrayBuffer()); ac.close();
      const ch=buf.getChannelData(0), N=600, bs=Math.max(1,Math.floor(ch.length/N)), st=Math.max(1,Math.floor(bs/40)), pk=new Float32Array(N);
      let mx=0.0001; for(let i=0;i<N;i++){ let m=0; for(let j=i*bs;j<(i+1)*bs && j<ch.length;j+=st){ const x=Math.abs(ch[j]); if(x>m) m=x; } pk[i]=m; if(m>mx) mx=m; }
      for(let i=0;i<N;i++) pk[i]/=mx;
      it.wave=pk;
    }catch(e){ it.wave=false; setStatus('Não foi possível gerar a forma de onda deste arquivo.'); }
    it._waving=false;
    if(this.it===it) this.drawWave();
  },
  drawWave(){
    const it=this.it, c=$('#edWave'); if(!c||!it||!it.wave) return;
    const W=(c.clientWidth||600)*2, H=120; c.width=W; c.height=H;
    const g=c.getContext('2d'), N=it.wave.length, bw=W/N;
    g.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--wave').trim()||'#566377';
    for(let i=0;i<N;i++){ const h=Math.max(3,it.wave[i]*H*.9); g.fillRect(i*bw,(H-h)/2,Math.max(1,bw-1),h); }
  },
  dragCrop(cd,p){
    const e=this.it.edit, g=frameGeom(this.v,e), {c0,p0,mode}=cd, mn=.05;
    if(mode==='move'){
      e.crop={...c0, x:Math.min(1-c0.w,Math.max(0,c0.x+p.x-p0.x)), y:Math.min(1-c0.h,Math.max(0,c0.y+p.y-p0.y))};
    } else {
      const ox=mode[1]==='w' ? c0.x+c0.w : c0.x, oy=mode[0]==='n' ? c0.y+c0.h : c0.y;
      const dx=p.x>=ox?1:-1, dy=p.y>=oy?1:-1, mxW=dx>0?1-ox:ox, mxH=dy>0?1-oy:oy;
      const kk=e.ar ? g.pw/(g.ph*e.ar) : 0;
      let w=Math.abs(p.x-ox), h=Math.abs(p.y-oy);
      if(e.ar){ w=Math.max(w,h/kk); h=w*kk; if(w>mxW){ w=mxW; h=w*kk; } if(h>mxH){ h=mxH; w=h/kk; } }
      else { w=Math.min(w,mxW); h=Math.min(h,mxH); }
      w=Math.max(mn,w); h=e.ar ? w*kk : Math.max(mn,h);
      e.crop={x:dx>0?ox:ox-w, y:dy>0?oy:oy-h, w, h};
    }
    this.syncCrop(); this.touch();
  },
  syncCrop(){
    const el=$('#edCrop'), c=this.it&&this.it.edit.crop; if(!el) return;
    el.hidden=!c; if(c) el.style.cssText=`left:${c.x*100}%;top:${c.y*100}%;width:${c.w*100}%;height:${c.h*100}%`;
  },
  touch(){ const it=this.it; this.syncTools(); this.estimate(); if(it && it.state==='done' && !it.stale){ it.stale=true; renderQueue(); } else if(it && it.state==='error'){ it.state='ready'; renderQueue(); } },
  toggle(){
    const v=this.v, {s,e}=this.it.trim;
    if(v.paused){ if(v.currentTime<s-0.05 || v.currentTime>=e-0.05) v.currentTime=s; v.play(); } else v.pause();
  },
  loop(){
    cancelAnimationFrame(this.raf);
    const step=()=>{
      const v=this.v; if(!v||!this.it) return;
      this.playhead(); this.drawBg();
      if(!v.paused){
        if(v.currentTime>=this.it.trim.e){ v.pause(); v.currentTime=this.it.trim.e; }
        else this.raf=requestAnimationFrame(step);
      }
    };
    this.raf=requestAnimationFrame(step);
  },
  estimate(){
    const el=$('#estimate'); if(!el) return;
    if(tab!=='video'){ updateEstimate(); return; }
    const it=this.it, v=this.v, o=opts.video;
    if(convBusy || (it && it.state==='done' && !it.stale)){ el.hidden=true; return; }
    if(!it || it.tab!=='video' || !v || !v.videoWidth || o.fmt==='mp3' || o.fmt==='gif'){ el.hidden=true; return; }
    const A=advOf(it), tr=it.trim, secs=(tr.e-tr.s)/A.spd, geo=frameGeom(v,it.edit), fps=o.fps||30;
    let w=geo.cw, h=geo.ch; if(o.h && h>o.h){ w=w*o.h/h; h=o.h; }
    const bytes=(outBitrate(it,v.videoWidth,v.videoHeight,w,h,fps,o.q)+128000)*secs/8, t=Math.round(secs);
    el.hidden=false; el.textContent=`Tempo: ~${t>=60 ? Math.floor(t/60)+' min '+(t%60)+' s' : t+' s'} · Tamanho: ~${fmtSize(bytes)} (aproximado)`;
  },
  setTrim(k,t){
    const it=this.it, tr=it.trim, mn=.1;
    if(k==='s') tr.s=Math.min(Math.max(0,t),tr.e-mn); else tr.e=Math.max(Math.min(it.dur,t),tr.s+mn);
    this.v.currentTime=tr[k]; this.sync(); this.playhead(); this.touch();
  },
  playhead(){ if(this.v&&this.it) $('#edPh').style.left=(this.v.currentTime/this.it.dur*100)+'%'; },
  sync(){
    const it=this.it, {s,e}=it.trim, d=it.dur, ps=s/d*100, pe=e/d*100;
    $('#edSel').style.cssText=`left:calc(${ps}% - 8px);width:calc(${pe-ps}% + 16px)`; $('#edTl').style.setProperty('--cw', ($('#edTl').clientWidth*(pe-ps)/100+16)+'px');
    $('#edShL').style.width=ps+'%'; $('#edShR').style.width=(100-pe)+'%';
    for(const [k,p,t] of [['s',ps,s],['e',pe,e]]){
      const h=$('#edH_'+k); h.style.left=`calc(${p}% - 8px)`;
      h.setAttribute('aria-valuemin',0); h.setAttribute('aria-valuemax',d.toFixed(1)); h.setAttribute('aria-valuenow',t.toFixed(1));
      $('#edT_'+k).textContent=this.fmt(t).replace('.',',');
    }
    this.estimate();
    { const ln=(e-s).toFixed(1).replace('.',','); $('#edLen').innerHTML='<span class="sr">Duração do trecho: </span>'+ln+' s'; }
  },
  async thumbs(){
    const it=this.it, strip=$('#edStrip'), tv=document.createElement('video'); strip.querySelectorAll('img').forEach(i=>i.remove());
    tv.muted=true; tv.preload='auto'; tv.src=it.url;
    const w=document.createElement('span'); w.className='strip-wait'; strip.appendChild(w);
    await new Promise(r=>{ tv.onloadeddata=r; tv.onerror=r; setTimeout(r,4000); });
    const N=14, cw=120, ch=68, vw=tv.videoWidth, vh=tv.videoHeight; if(!vw){ w.remove(); it._thumbsDone=true; return; }
    for(let i=0;i<N;i++){
      if(this.it!==it) return;
      await new Promise(r=>{ tv.onseeked=r; tv.currentTime=(i+.5)/N*it.dur; setTimeout(r,2500); });
      const c=document.createElement('canvas'); c.width=cw; c.height=ch;
      const k=Math.max(cw/vw,ch/vh); c.getContext('2d').drawImage(tv,(cw-vw*k)/2,(ch-vh*k)/2,vw*k,vh*k);
      const im=new Image(); im.alt=''; im.src=c.toDataURL('image/jpeg',.6); strip.appendChild(im); w.remove();
    }
    it._thumbsDone=true;
  },
  frame(type){
    const v=this.v, e=this.it.edit, geo=frameGeom(v,e), c=document.createElement('canvas');
    c.width=Math.round(geo.cw); c.height=Math.round(geo.ch);
    const g=c.getContext('2d'); if(type==='image/jpeg'){ g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); }
    const A=advOf(this.it); paint(g,v,{...e,...fxOf(this.it,geo,false)},geo,1); overlay(g,c.width,c.height,A,1);
    const name=baseOf(this.it.file.name)+'-'+this.fmt(v.currentTime).replace(':','m').replace('.','s')+(type==='image/png'?'.png':'.jpg');
    c.toBlob(b=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }, type, .95);
  },
  update(){
    const it=this.it, r=$('#edRes'); if(!it || !r) return;
    $('#edLock').inert = busy; $('#edSwap').disabled=busy; $('#edRm').disabled=busy;
    const mp3 = opts.video.fmt==='mp3', fx=$('#edFx'); if(fx) fx.hidden = mp3;
    const pc=$('#pCrop'); if(pc && mp3){ pc.hidden=true; $('#tCrop').setAttribute('aria-expanded','false'); }
    $('#edPlay').disabled = busy; { const mo=$('#edMore'); if(mo){ mo.disabled=busy; if(busy) $('#edMoreMenu').hidden=true; } }
    const adv=!!it.adv; FX.toggle($('#edPrevG'), adv); $('#edAdvG').hidden=!adv; $('#edAdvA').hidden=!adv; const av=$('#edAdvV'); if(av) av.hidden=!adv||mp3;
    if(!adv) this.closeAdv(); else if(mp3) ['pFilt','pAlin','pSpd'].forEach(id=>{ const p=$('#'+id); if(p) p.hidden=true; });
    this.syncAdv();
    const audioOnly = it.tab==='audio' || opts.video.fmt==='mp3';
    r.innerHTML='';
    this.estimate();
  }
};

/* ---------- pré-visualização do resultado ---------- */
let prevAbort = null, prevUrl = null, prevOpener = null;
function closePrev(instant){
  if(prevAbort) prevAbort.v = true;
  const w = $('#prevWin'); if(!w) return;
  const was = !w.hidden;
  if(instant || !was){ FX.stop(w); w.hidden = true; $('#prevBody').innerHTML = ''; }
  else FX.unpop(w).then(() => { if(w.hidden) $('#prevBody').innerHTML = ''; });
  if(was && prevOpener && prevOpener.isConnected) prevOpener.focus();
  if(prevUrl){ URL.revokeObjectURL(prevUrl); prevUrl = null; }
}
async function previewResult(){
  const it = ED.it, v = ED.v; if(!it || busy) return;
  closePrev(true);
  const tr = it.trim, len = Math.min(6, tr.e-tr.s), start = Math.max(tr.s, Math.min(v.currentTime, tr.e-len));
  const audioOnly = it.tab==='audio' || opts.video.fmt==='mp3';
  const ab = {v:false}; prevAbort = ab;
  const win = $('#prevWin'), body = $('#prevBody'); prevOpener = document.activeElement; FX.pop(win, 'bottom right'); win.tabIndex = -1; win.focus();
  body.innerHTML = `<div class="work run"><img class="mascot" src="${ASSET.run}" alt="" width="72" height="66"><div class="grow"><div class="meta">Gerando amostra de ${len.toFixed(1).replace('.',',')} s…</div><div class="bar"><i id="p${it.id}"></i></div><button class="btn sm" id="prevCancel" style="margin-top:8px">Cancelar</button></div></div>`;
  $('#prevCancel').onclick = closePrev;
  busy = true; renderQueue();
  try{
    const r = audioOnly ? await doAudio(it,{...edCfg(it,{fmt:'wav',br:128}), t0:start, t1:start+len})
                        : await doVideo(it,{ts:start, te:start+len, abort:ab, o:{fmt:'webm', q:60, h:Math.min(480,opts.video.h||480), fps:24}});
    if(ab.v) return;
    prevUrl = URL.createObjectURL(r.blob);
    body.innerHTML = (audioOnly ? `<audio controls autoplay src="${prevUrl}"></audio>` : `<video controls autoplay loop playsinline src="${prevUrl}"></video>`)
      + '<p class="hint">'+(audioOnly ? 'Amostra curta, só para conferir os ajustes.' : 'Amostra em resolução reduzida.')+' O arquivo final usa os seus ajustes e a qualidade escolhida. Feche para voltar a ajustar.</p>';
  }catch(e){ if(!ab.v) body.innerHTML = `<p class="meta err">${(e && e.message) || 'Não foi possível gerar a amostra.'}</p>`; }
  finally{ busy = false; renderQueue(); }
}
document.addEventListener('keydown', e => { if(e.key==='Escape' && $('#prevWin') && !$('#prevWin').hidden) closePrev(); });
$('#prevClose').onclick = closePrev;

/* ---------- eventos ---------- */
document.querySelectorAll('#app .tab').forEach(b => b.onclick = () => {
  if(busy) return;
  ED.pause();
  tab = b.dataset.tab;
  document.querySelectorAll('#app .tab').forEach(x => x.setAttribute('aria-selected', x===b));
  setStatus(''); renderControls(); renderQueue();
  if(ED.it && ED.it.tab===tab) ED.layout();
});
$('#controls').addEventListener('input', e => {
  const k = e.target.dataset.k; if(!k) return;
  const v = e.target.value;
  opts[tab][k] = (k==='fmt'||k==='start'||k==='end') ? v : Number(v);
  if(k==='q') $('#qv').textContent = v+'%';
  if((tab==='video'||tab==='audio') && k==='fmt') renderControls();
  savePrefs();
  // mudar ajustes reabre os arquivos já convertidos
  items[tab].forEach(i => { if(i.state==='done') i.stale = true; });
  renderQueue();
});
const drop = $('#drop'), fileIn = $('#file');
drop.onclick = () => fileIn.click();
drop.onkeydown = e => { if(e.key==='Enter'||e.key===' '){ e.preventDefault(); fileIn.click(); } };
fileIn.onchange = () => { routeFiles(fileIn.files); fileIn.value=''; };
['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => routeFiles(e.dataTransfer.files));
$('#queue').addEventListener('click', e => {
  const id = e.target.dataset.rm; if(!id) return;
  const row = e.target.closest('.item'), go = () => { items[tab] = items[tab].filter(i => i.id!=id); renderQueue(); };
  if(!row || reduced()) return go();
  e.target.disabled = true; FX.collapse(row); setTimeout(go, 170);
});
$('#run').onclick = () => convBusy ? cancelConv() : runAll();
$('#clear').onclick = () => { items[tab] = []; if(ED.it && ED.it.tab===tab) ED.close(); setStatus(''); renderQueue(); };
$('#all').onclick = async () => {
  for(const it of items[tab].filter(i=>i.state==='done')){
    const a = document.createElement('a'); a.href = it.out.url; a.download = it.out.name; a.click();
    await new Promise(r => setTimeout(r, 350));
  }
};

let PREF_TAB = null;
(function loadPrefs(){
  try{
    const p = JSON.parse(localStorage.getItem('editatu.prefs')||'null'); if(!p) return;
    for(const k of ['image','audio','video']) if(p.opts && p.opts[k]) Object.assign(opts[k], p.opts[k]);
    opts.audio.start = opts.audio.end = ''; ED.advPref = !!p.adv;
    if(['video','audio','image'].includes(p.tab)) PREF_TAB = p.tab;
  }catch(e){}
  if(!SUP.mp4 && opts.video.fmt==='mp4') opts.video.fmt = SUP.webm ? 'webm' : 'gif';
  if(!okFmt(opts.video.fmt)) opts.video.fmt = 'webm';
  if(!okFmt(opts.audio.fmt)) opts.audio.fmt = 'wav';
})();
function savePrefs(){ try{ localStorage.setItem('editatu.prefs', JSON.stringify({opts, adv:!!ED.advPref, tab:tab})); }catch(e){} }
renderControls(); renderQueue();


/* ---------- home ---------- */
const KIND = {video:'Vídeo', audio:'Áudio', image:'Imagem'};
const kindOf = f => f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('image/') ? 'image' : null;

/* ---------- movimento ---------- */
const EASE = 'cubic-bezier(.16,1,.3,1)', EASE_IN = 'cubic-bezier(.4,0,1,1)';
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const FX = {
  stop(el){ (el._fx || []).forEach(a => a.cancel()); el._fx = []; },
  run(el, kf, o){ const a = el.animate(kf, o); (el._fx = el._fx || []).push(a); return a; },
  /* painéis que abrem e fecham empurrando o conteúdo */
  expand(el){
    this.stop(el); el.hidden = false;
    if(reduced()){ this.run(el, [{opacity:0},{opacity:1}], {duration:120}); return; }
    const cs = getComputedStyle(el), h = el.offsetHeight, pt = cs.paddingTop, pb = cs.paddingBottom;
    el.style.overflow = 'hidden';
    const a = this.run(el, [{height:'0px', paddingTop:'0px', paddingBottom:'0px', opacity:0},{height:h+'px', paddingTop:pt, paddingBottom:pb, opacity:1}], {duration:220, easing:EASE});
    a.finished.catch(()=>{}).finally(() => { el.style.overflow = ''; });
  },
  collapse(el){
    if(el.hidden) return; this.stop(el);
    if(reduced()){ el.hidden = true; return; }
    const cs = getComputedStyle(el), h = el.offsetHeight, pt = cs.paddingTop, pb = cs.paddingBottom;
    el.style.overflow = 'hidden';
    const a = this.run(el, [{height:h+'px', paddingTop:pt, paddingBottom:pb, opacity:1},{height:'0px', paddingTop:'0px', paddingBottom:'0px', opacity:0}], {duration:160, easing:EASE_IN});
    a.finished.then(() => { el.hidden = true; }).catch(()=>{}).finally(() => { el.style.overflow = ''; });
  },
  toggle(el, show){ if(show && el.hidden) this.expand(el); else if(!show && !el.hidden) this.collapse(el); },
  /* menus e janelas pequenas: entram com fade e escala curta, saem mais rápido */
  pop(el, origin){
    this.stop(el); el.style.transformOrigin = origin || 'center'; el.hidden = false;
    this.run(el, reduced() ? [{opacity:0},{opacity:1}] : [{opacity:0, scale:.96},{opacity:1, scale:1}], {duration: reduced() ? 120 : 180, easing:EASE});
  },
  unpop(el){
    if(el.hidden) return Promise.resolve(); this.stop(el);
    if(reduced()){ el.hidden = true; return Promise.resolve(); }
    const a = this.run(el, [{opacity:1, scale:1},{opacity:0, scale:.97}], {duration:110, easing:EASE_IN});
    return a.finished.then(() => { el.hidden = true; }).catch(()=>{});
  }
};
/* troca de tela com transição (Chrome/Edge); nos outros navegadores vira um fade simples */
function vt(fn){
  const root = document.documentElement;
  if(document.startViewTransition && !reduced()){
    root.classList.add('vt');
    try{ const t = document.startViewTransition(() => { fn(); }); t.finished.finally(() => root.classList.remove('vt')); return; }
    catch(e){ root.classList.remove('vt'); }
  }
  fn();
  const r = $('#app');
  r.animate([{opacity:0},{opacity:1}], {duration:180, easing:EASE});
}

function enterApp(t){
  tab = t; ED.pause();
  document.querySelectorAll('#app .tab').forEach(x => x.setAttribute('aria-selected', x.dataset.tab===t));
  setStatus(''); renderControls(); renderQueue();
  if(ED.it && ED.it.tab===tab) ED.layout();
}
function routeFiles(files){
  files = fixType(files);
  const ks = files.map(kindOf).filter(Boolean);
  if(!ks.length){ setStatus('Formato não reconhecido. Use um arquivo de vídeo, áudio ou imagem.'); return; }
  const t = ks.includes(tab) ? tab : ks[0];   /* arquivo de outro tipo: troca para a aba certa */
  if(t!==tab){ if(busy){ setStatus('Espere a conversão terminar para trocar de aba.'); return; } enterApp(t); }
  const use = files.filter(f => kindOf(f)===t);
  addFiles(use);
  if(use.length<files.length){ const cur = $('#status').textContent; setStatus((cur ? cur+' ' : '')+'Arquivos de outros tipos foram ignorados.'); }
}
function askLeave(){
  return new Promise(res => {
    const w = $('#askWin'), opener = document.activeElement; FX.pop(w); $('#askYes').focus();
    const done = v => { FX.unpop(w); w.onkeydown = null; if(opener && opener.focus) opener.focus(); res(v); };
    $('#askYes').onclick = () => done(true); $('#askNo').onclick = () => done(false);
    w.onkeydown = e => { if(e.key==='Escape') done(false); };
  });
}
async function goHome(){
  if(busy) return;
  if(Object.values(items).some(a => a.length) && !(await askLeave())) return;
  location.href = 'index.html';
}
document.addEventListener('fera:home', goHome);
enterApp(PREF_TAB || 'video');
function tabKeys(sel){
  const tabs=[...document.querySelectorAll(sel)], sync=()=>tabs.forEach(t=>{ t.tabIndex = t.getAttribute('aria-selected')==='true' ? 0 : -1; });
  tabs.forEach(t=>{
    new MutationObserver(sync).observe(t,{attributes:true,attributeFilter:['aria-selected']});
    t.addEventListener('keydown',e=>{
      const i=tabs.indexOf(t), n={ArrowRight:(i+1)%tabs.length,ArrowDown:(i+1)%tabs.length,ArrowLeft:(i-1+tabs.length)%tabs.length,ArrowUp:(i-1+tabs.length)%tabs.length,Home:0,End:tabs.length-1}[e.key];
      if(n===undefined) return; e.preventDefault(); tabs[n].focus(); tabs[n].click();
    });
  });
  sync();
}
tabKeys('#app .tab');
addEventListener('dragover', e => { if(e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
addEventListener('drop', e => {
  const handled = e.defaultPrevented; e.preventDefault(); if(handled || !e.dataTransfer || !e.dataTransfer.files.length) return;
  routeFiles(e.dataTransfer.files);
});
document.addEventListener('visibilitychange', () => {
  if(!convCtl) return;
  if(document.hidden){ convCtl.pause(); document.title = 'Conversão pausada · Edi.Tatu'; setStatus('Conversão pausada: volte a esta aba para continuar.'); }
  else { convCtl.resume(); document.title = BASE_TITLE; setStatus(''); }
});
addEventListener('beforeunload', e => { if(busy){ e.preventDefault(); e.returnValue = ''; } });
$('#prevClose').innerHTML = IC.x; $('#run').innerHTML = IC.conv+'<span>Converter</span>'; $('#clear').innerHTML = IC.trash+'<span>Limpar lista</span>';


/* celular: leva Converter, estimativa e Baixar para a barra fixa; no computador, devolve ao painel */
(function(){
  const mq=matchMedia('(max-width:820px)'), dock=$('#dock'), row=$('#dockRow'), fb=document.querySelector('.footer-btns');
  const place=()=>{ if(mq.matches){ dock.insertBefore($('#estimate'),row); dock.insertBefore($('#prog'),row); row.append($('#run'),$('#all')); } else { fb.prepend($('#estimate'),$('#prog'),$('#run'),$('#all')); } };
  mq.addEventListener('change',place); place();
  if(window.ResizeObserver) new ResizeObserver(()=>{ const h=dock.offsetHeight; if(h>0) document.documentElement.style.setProperty('--dockh',h+'px'); }).observe(dock);
})();

