/* Lek — Poucas Penas dos mares do Caribe. Mascote transparente animado + chat. */
(function(){
'use strict';
if(window.__lekPoucasPenas)return;window.__lekPoucasPenas=true;
var script=document.currentScript;
var context=(script&&script.dataset&&script.dataset.context)||(/gestao-parceiros|parceiros/.test(location.pathname)?'partner':'sales');
var SUPA=window.SUPABASE_URL||'https://dsiyqphktrpjohzpixyx.supabase.co';
var ANON=window.SUPABASE_ANON_KEY||'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
var WA='https://wa.me/5511994098125';
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function sceneUrl(name){var file=reduced?'lek2-static.webp':'lek3-'+name+'.webm';return (script&&script.src?new URL('../img/'+file,script.src).href:'vendas-bc-2027/img/'+file)+'?v=video18dez';}
var scenes={};['olhar','aceno','danca','luneta','bau','espreguica','mapa','lupa','chapeu','digitando'].forEach(function(n){scenes[n]=sceneUrl(n);});
var avatar=reduced?'<span class="lek-avatar-wrap"><img class="lek-avatar lek-layer lek-on" src="'+scenes.olhar+'" alt="" width="320" height="400"></span>':'<span class="lek-avatar-wrap"><video class="lek-avatar lek-layer lek-on" src="'+scenes.olhar+'" width="320" height="400" muted loop playsinline autoplay preload="auto" aria-hidden="true"></video><video class="lek-avatar lek-layer" width="320" height="400" muted loop playsinline preload="metadata" aria-hidden="true"></video></span>';
var css=document.createElement('style');css.textContent=
'#lek-btn{position:fixed;right:14px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:9998;width:92px;height:142px;border:0;background:transparent;box-shadow:none;cursor:pointer;padding:0;overflow:visible;-webkit-tap-highlight-color:transparent}'+
'#lek-btn .lek-avatar-wrap,#lek-head .lek-avatar-wrap{position:relative;display:block;width:100%;height:100%;background:transparent;overflow:visible}'+
'#lek-head .lek-avatar-wrap{width:58px;height:88px;flex:0 0 58px;margin:-8px 0 -14px}'+
'.lek-avatar{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:contain;opacity:0;transition:opacity .95s ease;filter:drop-shadow(0 10px 14px rgba(0,0,0,.38));pointer-events:none}.lek-avatar.lek-on{opacity:1}'+
'#lek-btn::after{content:"Lek";position:absolute;left:50%;bottom:0;transform:translateX(-50%);background:#f4c400;color:#071f2b;font:800 11px/1 Outfit,system-ui,sans-serif;letter-spacing:.04em;padding:4px 8px;border-radius:999px;box-shadow:0 6px 16px rgba(0,0,0,.3)}'+
'#lek-panel{position:fixed;right:18px;bottom:calc(154px + env(safe-area-inset-bottom));z-index:9999;width:min(404px,calc(100vw - 24px));height:min(620px,calc(100dvh - 170px));display:none;flex-direction:column;overflow:hidden;border-radius:24px;border:1px solid rgba(216,190,150,.5);background:radial-gradient(120% 70% at 85% 0%,rgba(20,120,130,.38),transparent 55%),linear-gradient(180deg,#0b2a3c,#071f2b 58%);color:#fff;box-shadow:0 28px 70px rgba(0,0,0,.5);font-family:Outfit,system-ui,sans-serif}'+
'#lek-panel.open{display:flex;animation:lek-in .22s ease-out}'+
'#lek-head{display:flex;align-items:center;gap:12px;padding:14px 16px 12px;border-bottom:1px solid rgba(216,190,150,.28);background:rgba(255,255,255,.025)}'+
'#lek-head b{font-family:"Bricolage Grotesque",Outfit,sans-serif;font-size:23px;line-height:1;letter-spacing:.01em}#lek-head small{display:block;color:#d8be96;margin-top:4px;font-size:11.5px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#lek-close{margin-left:auto;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.04);color:#fff;font-size:21px;cursor:pointer}'+
'#lek-msgs{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}.lek-msg{max-width:88%;padding:11px 13px;border-radius:17px;line-height:1.48;font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}.lek-msg.bot{align-self:flex-start;background:rgba(255,255,255,.085);border:1px solid rgba(216,190,150,.3);border-bottom-left-radius:6px}.lek-msg.me{align-self:flex-end;background:#f4c400;color:#071f2b;font-weight:650;border-bottom-right-radius:6px}.lek-msg a{color:#f4c400;font-weight:750;text-underline-offset:3px}.lek-msg.me a{color:#071f2b}'+
'.lek-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.lek-actions a{display:inline-flex;align-items:center;min-height:40px;padding:8px 11px;border-radius:11px;background:#f4c400;color:#071f2b!important;text-decoration:none;font-weight:800;font-size:13.5px}.lek-actions a.secondary{background:transparent;color:#fff!important;border:1px solid rgba(216,190,150,.55)}'+
'#lek-quick{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:2px 14px 11px}#lek-quick button{min-height:42px;border:1px solid rgba(216,190,150,.42);background:rgba(255,255,255,.055);color:#fff;border-radius:11px;padding:7px 6px;cursor:pointer;font:600 12.5px/1.2 Outfit,system-ui,sans-serif}#lek-quick button:hover{border-color:#f4c400;background:rgba(244,196,0,.1)}'+
'#lek-form{display:flex;gap:9px;padding:12px;border-top:1px solid rgba(216,190,150,.28);background:rgba(0,0,0,.14)}#lek-input{flex:1;min-width:0;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.24);background:rgba(0,0,0,.28);color:#fff;padding:0 13px;font:inherit;outline:none}#lek-input:focus{border-color:#f4c400;box-shadow:0 0 0 3px rgba(244,196,0,.18)}#lek-send{height:52px;border:0;border-radius:14px;background:#f4c400;color:#071f2b;font-weight:850;padding:0 17px;cursor:pointer}'+
'@keyframes lek-in{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}'+
'@media(max-width:640px){#lek-btn{right:8px;bottom:calc(78px + env(safe-area-inset-bottom));width:80px;height:126px}#lek-panel{left:12px;right:12px;width:auto;bottom:calc(208px + env(safe-area-inset-bottom));height:min(600px,calc(100dvh - 222px));border-radius:22px}#lek-quick{grid-template-columns:repeat(3,1fr)}}'+
'@media(prefers-reduced-motion:reduce){.lek-avatar,#lek-panel.open{animation:none!important}}';
document.head.appendChild(css);
var btn=document.createElement('button');btn.id='lek-btn';btn.type='button';btn.setAttribute('aria-label','Falar com o Lek, Poucas Penas');btn.innerHTML=avatar;
var panel=document.createElement('section');panel.id='lek-panel';panel.setAttribute('aria-label','Chat com o Lek');
var quick=context==='partner'?['Como cadastro?','Tarifas','Check-in','Quando recebo?','Equipe','Termos']:['Preços','Como pago?','Hospedagem','Minha compra','Voucher','Quero comprar'];
panel.innerHTML='<div id="lek-head">'+avatar+'<div><b>Lek</b><small>Poucas Penas dos mares do Caribe · 24h</small></div><button id="lek-close" type="button" aria-label="Fechar">×</button></div><div id="lek-msgs" aria-live="polite"></div><div id="lek-quick">'+quick.map(function(q){return '<button type="button">'+q+'</button>'}).join('')+'</div><form id="lek-form"><input id="lek-input" maxlength="600" autocomplete="off" placeholder="Pergunta aí, marujo..."><button id="lek-send" type="submit">Enviar</button></form>';
document.body.appendChild(btn);document.body.appendChild(panel);
var msgs=panel.querySelector('#lek-msgs'),input=panel.querySelector('#lek-input'),history=[];
var sceneTimer=0,idleTimer=0,currentScene='olhar',lastLekTouch=Date.now(),lastStretch=0,idleStep=0;
var idleCycle=['olhar','aceno','olhar','danca','olhar','luneta','bau'];
function preloadScene(name){if(reduced||!scenes[name])return;var v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=scenes[name];}
function fadeScene(name){
 document.querySelectorAll('.lek-avatar-wrap').forEach(function(wrap){
  var layers=wrap.querySelectorAll('.lek-avatar'),on=wrap.querySelector('.lek-on'),off=layers[0]===on?layers[1]:layers[0];
  function show(){try{off.currentTime=0;}catch(e){} var p=off.play&&off.play();if(p&&p.catch)p.catch(function(){});off.classList.add('lek-on');on.classList.remove('lek-on');setTimeout(function(){if(on.pause&&!on.classList.contains('lek-on'))on.pause();},1000);}
  if(off.getAttribute('src')===scenes[name]){show();return;}
  off.oncanplay=show;off.onerror=function(){};off.src=scenes[name];off.load&&off.load();
  if(off.readyState>=3)show();
 });
}
document.addEventListener('visibilitychange',function(){document.querySelectorAll('video.lek-avatar.lek-on').forEach(function(v){if(document.hidden)v.pause();else{var p=v.play();if(p&&p.catch)p.catch(function(){});}});});
function setScene(name,backMs){
 clearTimeout(sceneTimer);
 if(!reduced&&scenes[name]&&currentScene!==name){
  currentScene=name;fadeScene(name);
  btn.dataset.scene=name;panel.dataset.scene=name;
 }
 if(backMs)sceneTimer=setTimeout(function(){setScene('olhar');scheduleIdle(8500);},backMs);
}
function scheduleIdle(delay){
 clearTimeout(idleTimer);if(reduced)return;
 idleTimer=setTimeout(tickIdle,delay||8500);
}
function tickIdle(){
 if(document.hidden||busy){scheduleIdle(5000);return;}
 var now=Date.now();
 if(now-lastLekTouch>=30000&&now-lastStretch>=45000){
  lastStretch=now;setScene('espreguica',6200);return;
 }
 idleStep=(idleStep+1)%idleCycle.length;
 var next=idleCycle[idleStep];
 setScene(next);preloadScene(idleCycle[(idleStep+1)%idleCycle.length]);
 scheduleIdle(8500);
}
function touchLek(){lastLekTouch=Date.now();}
btn.dataset.scene='olhar';panel.dataset.scene='olhar';
scheduleIdle(8500);
if('requestIdleCallback' in window)requestIdleCallback(function(){preloadScene('aceno');},{timeout:3000});else setTimeout(function(){preloadScene('aceno');},1800);
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function linkify(s){
 return esc(s)
  .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/(https:\/\/(?:wa\.me\/5511994098125|rotalatina\.com\.br[^\s<]*|parceiros\.rotalatina\.com\.br[^\s<]*))/g,function(u){return '<a href="'+u+'" target="_blank" rel="noopener">'+(u===WA?'WhatsApp':'abrir link')+'</a>';});
}
function add(text,who,actions){
 var d=document.createElement('div');d.className='lek-msg '+who;d.innerHTML=linkify(text);
 if(actions&&actions.length){
  var box=document.createElement('div');box.className='lek-actions';
  actions.slice(0,3).forEach(function(a,i){
   if(!a||!/^https:\/\//.test(a.url||''))return;
   var link=document.createElement('a');link.href=a.url;link.target='_blank';link.rel='noopener';link.textContent=a.label||'Abrir';
   if(i>0)link.className='secondary';box.appendChild(link);
  });
  if(box.children.length)d.appendChild(box);
 }
 msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;return d;
}
add(context==='partner'?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Te ajudo com cadastro, tarifas, aprovação, equipe e check-in. Por onde começamos?':'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Posso te guiar nos pacotes, hospedagem, pagamento e voucher — sem te deixar perdido na ilha. Por onde você quer começar?','bot');
btn.onclick=function(){touchLek();panel.classList.toggle('open');if(panel.classList.contains('open')){preloadScene('digitando');setScene('mapa',2400);input.focus();}else if(!busy){setScene('olhar');scheduleIdle(8500);}};
panel.querySelector('#lek-close').onclick=function(){touchLek();panel.classList.remove('open');if(!busy){setScene('olhar');scheduleIdle(8500);}btn.focus();};
input.addEventListener('input',function(){touchLek();if(!busy)setScene('mapa',2200);});
function token(){
 try{for(var i=0;i<localStorage.length;i++){var v=localStorage.getItem(localStorage.key(i));if(!v||v.indexOf('access_token')<0)continue;var j=JSON.parse(v);var t=j.access_token||(j.currentSession&&j.currentSession.access_token)||(j.session&&j.session.access_token);if(t)return t;}}catch(e){}
 return null;
}
var busy=false;
function ask(text){
 text=String(text||'').trim();if(busy||!text)return;touchLek();clearTimeout(idleTimer);busy=true;add(text,'me');input.value='';
 panel.classList.add('typing','think');setScene('digitando');
 var wait=add('Lek está farejando o mapa...','bot');
 var headers={'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+(token()||ANON)};
 fetch(SUPA+'/functions/v1/jack-sparrow',{method:'POST',headers:headers,body:JSON.stringify({message:text,context:context,history:history.slice(-8)})})
 .then(function(r){return r.json();})
 .then(function(data){
  wait.remove();panel.classList.remove('think');
  var answer=data.answer||('Procurei no mapa e não achei, marujo. Chama no WhatsApp: '+WA);
  add(answer,'bot',data.actions);touchLek();setScene('chapeu',3800);
  history.push({role:'user',content:text},{role:'assistant',content:answer});history=history.slice(-8);
 })
 .catch(function(){wait.remove();touchLek();setScene('lupa',3800);add('O mar revoltou aqui, marujo. Chama no WhatsApp: '+WA,'bot',[{label:'Chamar no WhatsApp',url:WA}]);})
 .finally(function(){busy=false;panel.classList.remove('typing');input.focus();});
}
panel.querySelector('#lek-form').onsubmit=function(e){e.preventDefault();ask(input.value);};
panel.querySelectorAll('#lek-quick button').forEach(function(b){b.onclick=function(){ask(b.textContent);};});
})();
