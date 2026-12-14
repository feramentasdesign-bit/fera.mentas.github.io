"use strict";
/* Edi.Tatu — partes comuns: medidas da tela de soltar, barra verde dos controles e aviso ao arrastar arquivos. */
(function(){
  const $=s=>document.querySelector(s), root=document.documentElement;
  function fitHome(){
    const v=$('#v2:not([hidden])'); if(v) root.style.setProperty('--bar',Math.max(0,Math.round(v.getBoundingClientRect().top+scrollY))+'px');
  }
  addEventListener('resize',fitHome); addEventListener('DOMContentLoaded',fitHome); addEventListener('load',fitHome);
  if(document.fonts) document.fonts.ready.then(fitHome);
  fitHome(); window.Edi={fitHome};
  /* aviso visual enquanto se arrasta arquivos sobre a página */
  let n=0; const has=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files'), off=()=>{n=0;document.body.classList.remove('dragging');};
  addEventListener('dragenter',e=>{ if(has(e)){ n++; document.body.classList.add('dragging'); } });
  addEventListener('dragleave',e=>{ if(has(e)&&--n<=0) off(); });
  addEventListener('drop',off,true); addEventListener('dragend',off);
  /* barra verde preenchida nos controles deslizantes */
  const paint=el=>{ const min=+el.min||0, max=el.max===''?100:+el.max; el.style.setProperty('--p',(((+el.value)-min)/((max-min)||1)*100)+'%'); };
  const all=()=>document.querySelectorAll('input[type=range]').forEach(paint);
  document.addEventListener('input',e=>{ if(e.target.type==='range') paint(e.target); });
  addEventListener('DOMContentLoaded',()=>{ new MutationObserver(all).observe(document.body,{childList:true,subtree:true}); all(); });
  setInterval(all,400);
})();
