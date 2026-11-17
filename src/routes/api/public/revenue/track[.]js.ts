import { createFileRoute } from "@tanstack/react-router";

// Script de rastreamento para colar no site: guarda UTMs/origem e envia todo formulário submetido.
const SCRIPT = `(function(){
  var s=document.currentScript; if(!s) return; var key=s.getAttribute("data-key"); var base=s.src.replace(/\\/track\\.js.*$/,"");
  if(!key) return; var ls=window.localStorage, qs=new URLSearchParams(location.search), utm={};
  ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","gclid","fbclid"].forEach(function(k){var v=qs.get(k); if(v) utm[k]=v;});
  try{ if(Object.keys(utm).length) ls.setItem("az_utm",JSON.stringify(utm)); else utm=JSON.parse(ls.getItem("az_utm")||"{}"); }catch(e){}
  var vid; try{ vid=ls.getItem("az_vid"); if(!vid){ vid=Math.random().toString(36).slice(2)+Date.now().toString(36); ls.setItem("az_vid",vid);} }catch(e){}
  var ref; try{ ref=sessionStorage.getItem("az_ref"); if(!ref){ ref=document.referrer||""; sessionStorage.setItem("az_ref",ref);} }catch(e){}
  document.addEventListener("submit",function(ev){
    var f=ev.target; if(!f||f.tagName!=="FORM"||f.hasAttribute("data-azify-ignore")) return;
    var fields={}; new FormData(f).forEach(function(v,k){ if(typeof v==="string" && !/pass|senha|card|cartao|cvv|cpf/i.test(k)) fields[k]=v.slice(0,2000); });
    if(!Object.keys(fields).length) return;
    var body=JSON.stringify({ form:f.getAttribute("data-azify-form")||f.getAttribute("name")||f.id||document.title, page:location.href, referrer:ref||"", visitor:vid,
      submissionId:(vid||"x")+"-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), utm:utm, fields:fields });
    var url=base+"/forms/"+key;
    try{ if(navigator.sendBeacon && navigator.sendBeacon(url,new Blob([body],{type:"text/plain"}))) return; }catch(e){}
    fetch(url,{method:"POST",body:body,keepalive:true,headers:{"Content-Type":"text/plain"}});
  },true);
})();`;

export const Route = createFileRoute("/api/public/revenue/track.js")({
  server: {
    handlers: {
      GET: async () => new Response(SCRIPT, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } }),
    },
  },
});
