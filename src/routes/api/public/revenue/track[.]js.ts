import { createFileRoute } from "@tanstack/react-router";

// Script de rastreamento para colar no site: guarda UTMs/origem e envia todo formulário submetido.
const SCRIPT = `(function(){
  var s=document.currentScript; if(!s) return; var key=s.getAttribute("data-key"); var base=s.src.replace(/\\/track\\.js.*$/,"");
  if(!key) return; var ls=window.localStorage, qs=new URLSearchParams(location.search), utm={};
  ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","gclid","fbclid"].forEach(function(k){var v=qs.get(k); if(v) utm[k]=v;});
  try{ if(Object.keys(utm).length) ls.setItem("az_utm",JSON.stringify(utm)); else utm=JSON.parse(ls.getItem("az_utm")||"{}"); }catch(e){}
  var vid; try{ vid=ls.getItem("az_vid"); if(!vid){ vid=Math.random().toString(36).slice(2)+Date.now().toString(36); ls.setItem("az_vid",vid);} }catch(e){}
  var ref; try{ ref=sessionStorage.getItem("az_ref"); if(!ref){ ref=document.referrer||""; sessionStorage.setItem("az_ref",ref);} }catch(e){}
  var IGN=/pass|senha|card|cartao|cvv|cpf|hs_context/i;
  function snap(f){ var fields={}; try{ new FormData(f).forEach(function(v,k){ if(typeof v!=="string"||!k||IGN.test(k)) return; v=v.slice(0,2000); if(!v) return; fields[k]=fields[k]?(fields[k]+", "+v).slice(0,2000):v; }); }catch(e){}
    return fields; }
  var pending=null, sent={};
  function prep(f){ if(!f||f.tagName!=="FORM"||f.hasAttribute("data-azify-ignore")) return null; var fields=snap(f); if(!Object.keys(fields).length) return null;
    var sig=JSON.stringify(fields); if(pending&&pending.sig===sig) return pending;
    pending={ sig:sig, form:f.getAttribute("data-azify-form")||f.getAttribute("name")||f.id||document.title, fields:fields, f:f,
      id:(vid||"x")+"-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6) }; return pending; }
  function send(p){ if(!p||sent[p.id]) return; sent[p.id]=1;
    var body=JSON.stringify({ form:p.form.slice(0,120), page:location.href, referrer:ref||"", visitor:vid, submissionId:p.id, utm:utm, fields:p.fields });
    var url=base+"/forms/"+key;
    try{ if(navigator.sendBeacon && navigator.sendBeacon(url,new Blob([body],{type:"text/plain"}))) return; }catch(e){}
    try{ fetch(url,{method:"POST",body:body,keepalive:true,headers:{"Content-Type":"text/plain"}}); }catch(e){} }
  function hasContact(p){ return Object.keys(p.fields).some(function(k){ var v=p.fields[k]; return /@/.test(v) || /^[+0-9 ().-]{10,}$/.test(v); }); }
  // 1) envio padrão
  document.addEventListener("submit",function(ev){ send(prep(ev.target)); },true);
  // 2) formulários enviados por JavaScript (HubSpot, RD, Elementor...): captura no clique do botão
  document.addEventListener("click",function(ev){
    var b=ev.target&&ev.target.closest&&ev.target.closest('button,input[type=submit],[role=button]'); if(!b) return;
    var f=b.form||b.closest("form"); if(!f) return; var t=(b.getAttribute("type")||"").toLowerCase();
    if(t&&t!=="submit"&&b.tagName!=="BUTTON") return; if(t==="button"&&!/enviar|send|submit|quero|falar|cadastr|solicit|continuar/i.test(b.innerText||b.value||"")) return;
    var p=prep(f); if(!p||!hasContact(p)) return;
    setTimeout(function(){ if(sent[p.id]) return; var ok=true; try{ ok=f.checkValidity(); }catch(e){}
      var err=f.querySelector('[aria-invalid=true],.hs-error-msg,.hsfc-ErrorAlert,.error:not(:empty)');
      if(ok&&!err) send(p); },2500);
  },true);
  // 3) eventos de sucesso do HubSpot
  window.addEventListener("message",function(e){ var d=e.data; if(d&&d.type==="hsFormCallback"&&d.eventName==="onFormSubmitted"&&pending) send(pending); });
  window.addEventListener("hs-form-event:on-submission:success",function(){ if(pending) send(pending); });
})();`;

export const Route = createFileRoute("/api/public/revenue/track.js")({
  server: {
    handlers: {
      GET: async () => new Response(SCRIPT, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } }),
    },
  },
});
