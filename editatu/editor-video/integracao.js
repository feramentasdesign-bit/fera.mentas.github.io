"use strict";
/* ===== Integração do editor ao Edi.Tatu: voltar às funções, avisos e medidas da tela ===== */
(function(){
  const go=()=>{ location.href="index.html"; };
  const ask=()=>{
    if(busy) return toast("Espere a exportação terminar ou cancele.");
    if(P.clips.length) $("#ldlg").showModal(); else go();
  };
  $("#lok").onclick=go; $("#lno").onclick=()=>$("#ldlg").close();
  document.addEventListener("fera:home",ask);
  addEventListener("beforeunload",e=>{ if(exporting){ e.preventDefault(); e.returnValue=""; } });
  screen(2); openLib(true); fitZoom(); rerender();
})();
