/* Jack Sparrow — widget de ajuda. Avatar pirata original em SVG animado. */
(function(){
'use strict';
if(window.__jackSparrow)return;window.__jackSparrow=true;
var script=document.currentScript;
var context=(script&&script.dataset&&script.dataset.context)||(/gestao-parceiros|parceiros/.test(location.pathname)?'partner':'sales');
var SUPA=window.SUPABASE_URL||'https://dsiyqphktrpjohzpixyx.supabase.co';
var ANON=window.SUPABASE_ANON_KEY||'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
var WA='https://wa.me/5511994098125';
var avatar='<svg class="jack-avatar" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="#0a2636"/><path d="M18 48 Q60 8 102 48 Q82 38 60 42 Q38 38 18 48Z" fill="#071f2b" stroke="#f4c400" stroke-width="3"/><circle cx="60" cy="34" r="8" fill="#fff"/><circle cx="57" cy="33" r="1.8" fill="#071f2b"/><circle cx="63" cy="33" r="1.8" fill="#071f2b"/><path d="M55 40h10M57 40v4M60 40v4M63 40v4" stroke="#071f2b" stroke-width="1.6"/><ellipse cx="60" cy="72" rx="27" ry="30" fill="#c98a5a"/><path d="M33 66 Q30 104 48 112 Q44 88 42 72Z M87 66 Q90 104 72 112 Q76 88 78 72Z" fill="#2b1a12"/><path d="M40 92 Q60 118 80 92 Q76 112 60 114 Q44 112 40 92Z" fill="#2b1a12"/><g class="jack-eyes"><circle cx="49" cy="68" r="3.4" fill="#071f2b"/><circle cx="71" cy="68" r="3.4" fill="#071f2b"/></g><path class="jack-brow" d="M42 60q7-4 14 0M64 60q7-4 14 0" stroke="#2b1a12" stroke-width="3" fill="none" stroke-linecap="round"/><path class="jack-mouth" d="M50 86q10 7 20 0" stroke="#071f2b" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="88" cy="82" r="4" fill="none" stroke="#f4c400" stroke-width="2.5"/><path d="M86 48l6 22" stroke="#f4c400" stroke-width="3" stroke-linecap="round"/></svg>';
var css=document.createElement('style');css.textContent=
'#jack-btn{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:9998;width:68px;height:68px;border-radius:50%;border:2px solid #f4c400;background:#071f2b;box-shadow:0 14px 34px rgba(0,0,0,.38);cursor:pointer;padding:3px}'+
'#jack-btn .jack-avatar,#jack-head .jack-avatar{width:100%;height:100%;display:block;transform-origin:50% 85%;animation:jack-sway 3.6s ease-in-out infinite}'+
'#jack-head .jack-avatar{width:52px;height:52px}'+
'.jack-eyes{transform-origin:60px 68px;animation:jack-blink 4.8s infinite}'+
'#jack-panel{position:fixed;right:18px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:9999;width:min(390px,calc(100vw - 24px));height:min(560px,calc(100dvh - 120px));display:none;flex-direction:column;overflow:hidden;border-radius:22px;border:1px solid rgba(216,190,150,.55);background:linear-gradient(180deg,#0a2636,#071f2b);color:#fff;box-shadow:0 24px 60px rgba(0,0,0,.45);font-family:Outfit,system-ui,sans-serif}'+
'#jack-panel.open{display:flex}#jack-head{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid rgba(216,190,150,.35)}'+
'#jack-head b{font-family:"Bricolage Grotesque",Outfit,sans-serif;font-size:20px}#jack-head small{display:block;color:#d8be96}#jack-close{margin-left:auto;width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font-size:22px;cursor:pointer}'+
'#jack-msgs{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}.jack-msg{max-width:86%;padding:11px 13px;border-radius:16px;line-height:1.45;font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}.jack-msg.bot{align-self:flex-start;background:rgba(255,255,255,.09);border:1px solid rgba(216,190,150,.35)}.jack-msg.me{align-self:flex-end;background:#f4c400;color:#071f2b;font-weight:600}.jack-msg a{color:#f4c400;font-weight:700}.jack-msg.me a{color:#071f2b}'+
'#jack-quick{display:flex;gap:8px;overflow:auto;padding:0 14px 10px}.jack-quick button{flex:0 0 auto;border:1px solid rgba(244,196,0,.65);background:transparent;color:#fff;border-radius:999px;padding:9px 12px;cursor:pointer;font:inherit;font-size:13px}'+
'#jack-form{display:flex;gap:9px;padding:12px;border-top:1px solid rgba(216,190,150,.35)}#jack-input{flex:1;min-width:0;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.25);color:#fff;padding:0 13px;font:inherit}#jack-send{height:52px;border:0;border-radius:14px;background:#f4c400;color:#071f2b;font-weight:800;padding:0 16px;cursor:pointer}'+
'#jack-panel.typing .jack-mouth{animation:jack-talk .28s ease-in-out infinite alternate}#jack-panel.typing .jack-avatar{animation-duration:1.1s}'+
'#jack-panel.happy .jack-brow{transform:translateY(-2px)}#jack-panel.think .jack-avatar{transform:rotate(-3deg)}'+
'@keyframes jack-sway{0%,100%{transform:rotate(-2deg) translateY(0)}50%{transform:rotate(2deg) translateY(-2px)}}@keyframes jack-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}@keyframes jack-talk{from{transform:translateY(0)}to{transform:translateY(2px)}}'+
'@media(max-width:640px){#jack-btn{right:14px;bottom:calc(84px + env(safe-area-inset-bottom));width:62px;height:62px}#jack-panel{right:12px;bottom:calc(154px + env(safe-area-inset-bottom))}}'+
'@media(prefers-reduced-motion:reduce){#jack-btn .jack-avatar,#jack-head .jack-avatar,.jack-eyes,#jack-panel.typing .jack-mouth{animation:none!important}}';
document.head.appendChild(css);
var btn=document.createElement('button');btn.id='jack-btn';btn.type='button';btn.setAttribute('aria-label','Falar com Jack Sparrow');btn.innerHTML=avatar;
var panel=document.createElement('section');panel.id='jack-panel';panel.setAttribute('aria-label','Chat Jack Sparrow');
var quick=context==='partner'?['Como cadastro?','Preço privativo e coletivo','Check-in do hóspede','Quando recebo?']:['Preços dos pacotes','Como pago?','Minha compra','Hospedagem','Voucher'];
panel.innerHTML='<div id="jack-head">'+avatar+'<div><b>Jack Sparrow</b><small>Ajuda da Rota Latina · 24h</small></div><button id="jack-close" type="button" aria-label="Fechar">×</button></div><div id="jack-msgs" aria-live="polite"></div><div id="jack-quick">'+quick.map(function(q){return '<button type="button">'+q+'</button>'}).join('')+'</div><form id="jack-form"><input id="jack-input" maxlength="600" autocomplete="off" placeholder="Pergunta aí, marujo..."><button id="jack-send" type="submit">Enviar</button></form>';
document.body.appendChild(btn);document.body.appendChild(panel);
var msgs=panel.querySelector('#jack-msgs'),input=panel.querySelector('#jack-input');
function add(text,who){
 var d=document.createElement('div');d.className='jack-msg '+who;
 d.innerHTML=String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(WA,'<a href="'+WA+'" target="_blank" rel="noopener">WhatsApp</a>');
 msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;return d;
}
add(context==='partner'?'Arrr! Sou o Jack. Dúvida de cadastro, tarifa, aprovação ou check-in? Pergunta aí, marujo.':'Arrr! Sou o Jack. Dúvida de pacote, hospedagem, pagamento ou voucher? Pergunta aí, marujo.','bot');
btn.onclick=function(){panel.classList.toggle('open');if(panel.classList.contains('open'))input.focus();};
panel.querySelector('#jack-close').onclick=function(){panel.classList.remove('open');btn.focus();};
function token(){
 try{for(var i=0;i<localStorage.length;i++){var v=localStorage.getItem(localStorage.key(i));if(!v||v.indexOf('access_token')<0)continue;var j=JSON.parse(v);var t=j.access_token||(j.currentSession&&j.currentSession.access_token)||(j.session&&j.session.access_token);if(t)return t;}}catch(e){}
 return null;
}
var busy=false;
function ask(text){
 if(busy||!text.trim())return;busy=true;add(text,'me');input.value='';
 panel.classList.add('typing','think');
 var wait=add('Jack está lendo o mapa...','bot');
 var headers={'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+(token()||ANON)};
 fetch(SUPA+'/functions/v1/jack-sparrow',{method:'POST',headers:headers,body:JSON.stringify({message:text,context:context})})
 .then(function(r){return r.json();})
 .then(function(data){wait.remove();panel.classList.remove('think');panel.classList.add('happy');add(data.answer||('Não achei no mapa. WhatsApp: '+WA),'bot');setTimeout(function(){panel.classList.remove('happy')},1600);})
 .catch(function(){wait.remove();add('O mar revoltou aqui, marujo. Chama no WhatsApp: '+WA,'bot');})
 .finally(function(){busy=false;panel.classList.remove('typing');input.focus();});
}
panel.querySelector('#jack-form').onsubmit=function(e){e.preventDefault();ask(input.value);};
panel.querySelectorAll('#jack-quick button').forEach(function(b){b.onclick=function(){ask(b.textContent);};});
})();
