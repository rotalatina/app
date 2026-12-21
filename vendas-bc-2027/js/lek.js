/* Lek — Poucas Penas dos mares do Caribe. Mascote transparente animado + chat. */
(function(){
'use strict';
if(window.__lekPoucasPenas)return;window.__lekPoucasPenas=true;
var script=document.currentScript;
var context=(script&&script.dataset&&script.dataset.context)||(/gestao-parceiros|parceiros/.test(location.pathname)||location.hostname.indexOf('parceiros.')===0?'partner':'sales');
var SUPA=window.SUPABASE_URL||'https://dsiyqphktrpjohzpixyx.supabase.co';
var ANON=window.SUPABASE_ANON_KEY||'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
var WA='https://wa.me/5511994098125';
var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var POSTER='data:image/webp;base64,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';
var canWebm=false;try{canWebm=!!document.createElement('video').canPlayType('video/webm; codecs="vp9"');}catch(e){}
function assetUrl(file){return script&&script.src?new URL('../img/'+file,script.src).href:'vendas-bc-2027/img/'+file;}
function sceneUrl(name){if(reduced)return POSTER;return canWebm?'https://videos.rotalatina.com.br/lek4-'+name+'.webm':assetUrl('lek2-'+name+'.webp');}
var scenes={};['olhar','aceno','danca','luneta','bau','espreguica','mapa','lupa','chapeu','digitando'].forEach(function(n){scenes[n]=sceneUrl(n);});
var avatar=reduced?'<span class="lek-avatar-wrap"><img class="lek-avatar lek-layer lek-on" src="'+POSTER+'" alt="" width="400" height="500"></span>':'<span class="lek-avatar-wrap">'+(canWebm?'<video class="lek-avatar lek-layer lek-on" src="'+scenes.olhar+'" width="400" height="500" muted loop playsinline autoplay preload="auto" aria-hidden="true"></video><video class="lek-avatar lek-layer" width="400" height="500" muted loop playsinline preload="metadata" aria-hidden="true"></video>':'<img class="lek-avatar lek-layer lek-on" src="'+scenes.olhar+'" alt="" width="400" height="500"><img class="lek-avatar lek-layer" alt="" width="400" height="500">')+'</span>';
var css=document.createElement('style');css.textContent=
'#lek-btn{position:fixed;right:6px;bottom:calc(6px + env(safe-area-inset-bottom));z-index:9998;width:116px;height:150px;border:0;background:transparent;box-shadow:none;cursor:pointer;padding:0;overflow:visible;-webkit-tap-highlight-color:transparent;transition:opacity .18s ease,transform .18s ease,visibility .18s}'+
'#lek-btn.lek-hidden{opacity:0;visibility:hidden;pointer-events:none;transform:translateY(14px) scale(.96)}'+
'#lek-btn .lek-avatar-wrap,#lek-head .lek-avatar-wrap{position:relative;display:block;width:100%;height:100%;background:transparent;overflow:visible}'+
'#lek-head .lek-avatar-wrap{width:54px;height:72px;flex:0 0 54px;margin:-6px 0 -10px}'+
'.lek-avatar{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:contain;opacity:0;transition:opacity .95s ease;filter:drop-shadow(0 10px 14px rgba(0,0,0,.38));pointer-events:none}.lek-avatar.lek-on{opacity:1}'+
'#lek-btn::after{content:"Lek";position:absolute;left:50%;bottom:0;transform:translateX(-50%);background:#f4c400;color:#071f2b;font:800 11px/1 Outfit,system-ui,sans-serif;letter-spacing:.04em;padding:4px 8px;border-radius:999px;box-shadow:0 6px 16px rgba(0,0,0,.3)}'+
'#lek-panel{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom));z-index:9999;width:min(420px,calc(100vw - 24px));height:min(640px,calc(100dvh - 36px));display:none;flex-direction:column;overflow:hidden;border-radius:24px;border:1px solid rgba(216,190,150,.5);background:radial-gradient(120% 70% at 85% 0%,rgba(20,120,130,.38),transparent 55%),linear-gradient(180deg,#0b2a3c,#071f2b 58%);color:#fff;box-shadow:0 28px 70px rgba(0,0,0,.5);font-family:Outfit,system-ui,sans-serif}'+
'#lek-panel.open{display:flex;animation:lek-in .22s ease-out}'+
'#lek-head{display:flex;align-items:center;gap:12px;padding:14px 16px 12px;border-bottom:1px solid rgba(216,190,150,.28);background:rgba(255,255,255,.025)}'+
'#lek-head b{font-family:"Bricolage Grotesque",Outfit,sans-serif;font-size:23px;line-height:1;letter-spacing:.01em}#lek-head small{display:block;color:#d8be96;margin-top:4px;font-size:11.5px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#lek-close{margin-left:auto;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.04);color:#fff;font-size:21px;cursor:pointer}'+
'#lek-msgs{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:18px 16px 14px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}.lek-msg{max-width:88%;padding:11px 13px;border-radius:17px;line-height:1.48;font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}.lek-msg.bot{align-self:flex-start;background:rgba(255,255,255,.085);border:1px solid rgba(216,190,150,.3);border-bottom-left-radius:6px}.lek-msg.me{align-self:flex-end;background:#f4c400;color:#071f2b;font-weight:650;border-bottom-right-radius:6px}.lek-msg a{color:#f4c400;font-weight:750;text-underline-offset:3px}.lek-msg.me a{color:#071f2b}'+
'.lek-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.lek-actions a{display:inline-flex;align-items:center;min-height:40px;padding:8px 11px;border-radius:11px;background:#f4c400;color:#071f2b!important;text-decoration:none;font-weight:800;font-size:13.5px}.lek-actions a.secondary{background:transparent;color:#fff!important;border:1px solid rgba(216,190,150,.55)}'+
'#lek-quick{padding:8px 14px 4px}#lek-quick-toggle{width:100%;min-height:48px;display:flex;align-items:center;gap:10px;border:1px solid rgba(216,190,150,.45);background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.035));color:#fff;border-radius:14px;padding:0 14px;cursor:pointer;font:700 14px Outfit,system-ui,sans-serif;text-align:left}#lek-quick-toggle small{color:#d8be96;font-weight:600}#lek-quick-toggle .lek-chev{margin-left:auto;color:#f4c400;font-size:20px;line-height:1;transition:transform .25s ease}#lek-quick.open .lek-chev{transform:rotate(180deg)}#lek-quick-list{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s ease}#lek-quick.open #lek-quick-list{grid-template-rows:1fr}#lek-quick-inner{overflow:hidden;min-height:0}#lek-quick-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding-top:8px}#lek-quick-grid button{min-height:48px;border:1px solid rgba(216,190,150,.38);background:rgba(255,255,255,.05);color:#fff;border-radius:12px;padding:8px 10px;cursor:pointer;font:650 13.5px/1.25 Outfit,system-ui,sans-serif;text-align:left}#lek-quick-grid button:hover,#lek-quick-grid button:focus-visible{border-color:#f4c400;background:rgba(244,196,0,.11);outline:none}'+
'#lek-form{display:flex;gap:9px;padding:12px 12px 6px;border-top:1px solid rgba(216,190,150,.28);background:rgba(0,0,0,.14)}#lek-input{flex:1;min-width:0;height:52px;border-radius:14px;border:1px solid rgba(255,255,255,.24);background:rgba(0,0,0,.28);color:#fff;padding:0 13px;font:inherit;outline:none}#lek-input:focus{border-color:#f4c400;box-shadow:0 0 0 3px rgba(244,196,0,.18)}#lek-send{height:52px;border:0;border-radius:14px;background:#f4c400;color:#071f2b;font-weight:850;padding:0 17px;cursor:pointer}#lek-note{margin:0;padding:0 12px 9px;background:rgba(0,0,0,.14);color:rgba(255,255,255,.52);font-size:10.5px;line-height:1.3;text-align:center}'+
'@keyframes lek-in{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}'+
'@media(max-width:640px){#lek-btn{right:2px;bottom:calc(74px + env(safe-area-inset-bottom));width:102px;height:134px}#lek-panel{left:12px;right:12px;width:auto;bottom:calc(86px + env(safe-area-inset-bottom));height:min(640px,calc(100dvh - 98px));border-radius:22px}#lek-msgs{padding:16px 14px 12px}}'+
'@media(prefers-reduced-motion:reduce){.lek-avatar,#lek-panel.open{animation:none!important}#lek-btn{transition:none}}';
document.head.appendChild(css);
var btn=document.createElement('button');btn.id='lek-btn';btn.type='button';btn.setAttribute('aria-label','Falar com o Lek, Poucas Penas');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','lek-panel');btn.innerHTML=avatar;
var panel=document.createElement('section');panel.id='lek-panel';panel.setAttribute('aria-label','Chat com o Lek');panel.setAttribute('aria-hidden','true');
var quick=context==='partner'?['Dashboard','Cadastrar','Minha conta','Aceitar convite','Redefinir senha','Como cadastro?','Tarifas','Minhas reservas','Check-in','Área da pousada','Área do restaurante','Área de transporte','Outros parceiros','Quando recebo?','Equipe','Termos do Parceiro','Termos de Uso','Privacidade']:['O que tem aqui?','Rádio e ritmos','Preços','Como pago?','Hospedagem','Minha compra','Voucher','Quero comprar','Pousada para 4'];
panel.innerHTML='<div id="lek-head">'+avatar+'<div><b>Lek</b><small>Poucas Penas dos mares do Caribe · 24h</small></div><button id="lek-close" type="button" aria-label="Fechar">×</button></div><div id="lek-msgs" aria-live="polite"></div><div id="lek-quick"><button id="lek-quick-toggle" type="button" aria-expanded="false" aria-controls="lek-quick-list"><span>Dúvidas rápidas</span><small>toque para abrir</small><span class="lek-chev" aria-hidden="true">⌄</span></button><div id="lek-quick-list"><div id="lek-quick-inner"><div id="lek-quick-grid">'+quick.map(function(q){return '<button type="button">'+q+'</button>'}).join('')+'</div></div></div></div><form id="lek-form"><input id="lek-input" maxlength="600" autocomplete="off" placeholder="Pergunta aí, marujo..."><button id="lek-send" type="submit">Enviar</button></form><p id="lek-note">O Lek está em treinamento e pode cometer erros.</p>';
document.body.appendChild(btn);document.body.appendChild(panel);
var msgs=panel.querySelector('#lek-msgs'),input=panel.querySelector('#lek-input'),history=[],personName='',helpAttempts=0,askedName=false,queue=[],processing=false,seq=0;
var STORE_KEY='lek-chat-'+context+'-v1',chatMessages=[],pendingTexts=[],restoredOpen=false,restoredDraft='',restoredQuick=false;
try{var savedSession=JSON.parse(sessionStorage.getItem(STORE_KEY)||'null'),savedLocal=null;
 try{savedLocal=JSON.parse(localStorage.getItem(STORE_KEY)||'null');}catch(e2){}
 /* Link do Lek pode abrir aba nova: sessionStorage nao atravessa aba.
    Espelho local com validade de 2h faz a conversa atravessar; vale o mais novo. */
 var nowMs=Date.now();
 if(savedLocal&&(!savedLocal.savedAt||nowMs-savedLocal.savedAt>2*60*60*1000))savedLocal=null;
 var saved=(savedLocal&&(!savedSession||(savedLocal.savedAt||0)>(savedSession.savedAt||0)))?savedLocal:savedSession;
 if(saved&&saved.v===1){
  if(Array.isArray(saved.messages))chatMessages=saved.messages.filter(function(m){return m&&(m.who==='me'||m.who==='bot')&&typeof m.text==='string'&&m.text;}).slice(-40);
  if(Array.isArray(saved.history))history=saved.history.filter(function(m){return m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string';}).slice(-16);
  if(Array.isArray(saved.pending))pendingTexts=saved.pending.filter(function(t){return typeof t==='string'&&t.trim();}).slice(-4);
  helpAttempts=Math.max(0,Number(saved.helpAttempts)||0);askedName=!!saved.askedName;seq=Math.max(0,Number(saved.seq)||0);
  restoredOpen=!!saved.open;restoredDraft=typeof saved.draft==='string'?saved.draft.slice(0,600):'';restoredQuick=!!saved.quickOpen;
  if(saved.personName)personName=String(saved.personName).slice(0,30);
 }
}catch(e){}
function persistChat(openOverride){
 var payload=JSON.stringify({v:1,greetingV:2,savedAt:Date.now(),messages:chatMessages.slice(-40),history:history.slice(-16),pending:pendingTexts.slice(-4),helpAttempts:helpAttempts,askedName:askedName,seq:seq,open:typeof openOverride==='boolean'?openOverride:panel.classList.contains('open'),draft:input.value.slice(0,600),quickOpen:panel.querySelector('#lek-quick').classList.contains('open'),personName:personName||''});
 try{sessionStorage.setItem(STORE_KEY,payload);}catch(e){}
 try{localStorage.setItem(STORE_KEY,payload);}catch(e){}
}
function isInternalUrl(u){
 try{var x=new URL(siteUrl(u),location.href);return x.origin===location.origin||/(^|\.)rotalatina\.com\.br$/.test(x.hostname);}catch(e){return false;}
}
var sceneTimer=0,idleTimer=0,currentScene='olhar',openCount=0;
/* Idle sem interacao: olhar 1min -> espreguica -> danca -> olhar 1min. Nada mais. */
var IDLE_LOOK_MS=60000,IDLE_STRETCH_MS=6500,IDLE_DANCE_MS=9500;
function prepareLayer(el){if(!el)return;if(el.tagName==='VIDEO'){el.muted=true;el.defaultMuted=true;el.loop=true;el.playsInline=true;el.setAttribute('muted','');el.setAttribute('playsinline','');el.setAttribute('webkit-playsinline','');}}
function playLayer(el){prepareLayer(el);if(el&&el.tagName==='VIDEO'){var p;try{p=el.play();}catch(e){}if(p&&p.catch)p.catch(function(){setTimeout(function(){try{var q=el.play();if(q&&q.catch)q.catch(function(){});}catch(e){}},350);});}}
function preloadScene(name){if(reduced||!scenes[name])return;if(canWebm){var v=document.createElement('video');prepareLayer(v);v.preload='metadata';v.src=scenes[name];}else{var i=new Image();i.src=scenes[name];}}
function fadeScene(name){
 document.querySelectorAll('.lek-avatar-wrap').forEach(function(wrap){
  var layers=wrap.querySelectorAll('.lek-avatar'),on=wrap.querySelector('.lek-on'),off=layers[0]===on?layers[1]:layers[0];if(!off)return;
  prepareLayer(off);
  var done=false;
  function show(){if(done)return;done=true;try{off.currentTime=0;}catch(e){}off.dataset.scene=name;if(!(panel.classList.contains('open')&&btn.contains(wrap)))playLayer(off);off.classList.add('lek-on');if(on)on.classList.remove('lek-on');setTimeout(function(){if(on&&on.pause&&!on.classList.contains('lek-on'))on.pause();},1000);}
  function fail(){if(done)return;done=true;if(on)currentScene=on.dataset.scene||'olhar';}
  if(off.getAttribute('src')===scenes[name]){show();return;}
  off.oncanplay=show;off.onloadeddata=show;off.onload=show;off.onerror=fail;
  off.src=scenes[name];if(off.load)off.load();
  if(off.readyState>=2)show();
  setTimeout(function(){if(!done&&(off.readyState>=2||off.complete))show();},1800);
 });
}
function playVisible(){document.querySelectorAll('video.lek-avatar.lek-on').forEach(function(v){if(panel.classList.contains('open')&&btn.contains(v))return;playLayer(v);});}
document.addEventListener('visibilitychange',function(){if(document.hidden){clearTimeout(idleTimer);document.querySelectorAll('video.lek-avatar').forEach(function(v){v.pause();});}else{playVisible();if(!processing&&['olhar','espreguica','danca'].indexOf(currentScene)>=0)startIdle();}});
['pointerdown','touchstart','keydown'].forEach(function(ev){document.addEventListener(ev,playVisible,{once:true,passive:true});});
document.querySelectorAll('video.lek-avatar').forEach(function(v){prepareLayer(v);v.addEventListener('canplay',function(){if(v.classList.contains('lek-on'))playLayer(v);});v.addEventListener('error',function(){if(v.classList.contains('lek-on'))fadeScene(currentScene);},true);});
playVisible();setTimeout(playVisible,600);setTimeout(playVisible,1800);
function setScene(name,backMs){
 clearTimeout(sceneTimer);
 if(!reduced&&scenes[name]&&currentScene!==name){
  currentScene=name;fadeScene(name);
  btn.dataset.scene=name;panel.dataset.scene=name;
 }
 if(backMs)sceneTimer=setTimeout(startIdle,backMs);
}
function startIdle(){
 clearTimeout(sceneTimer);clearTimeout(idleTimer);
 setScene('olhar');
 if(reduced)return;
 idleTimer=setTimeout(function(){
  setScene('espreguica');
  idleTimer=setTimeout(function(){
   setScene('danca');
   idleTimer=setTimeout(startIdle,IDLE_DANCE_MS);
  },IDLE_STRETCH_MS);
 },IDLE_LOOK_MS);
}
function interactScene(name,backMs){clearTimeout(idleTimer);setScene(name,backMs);}
btn.dataset.scene='olhar';panel.dataset.scene='olhar';
document.querySelectorAll('.lek-avatar.lek-on').forEach(function(el){el.dataset.scene='olhar';});
startIdle();
if('requestIdleCallback' in window)requestIdleCallback(function(){preloadScene('espreguica');preloadScene('danca');},{timeout:4000});else setTimeout(function(){preloadScene('espreguica');preloadScene('danca');},2500);
['mouseenter','focus'].forEach(function(ev){btn.addEventListener(ev,function(){preloadScene('aceno');preloadScene('luneta');preloadScene('lupa');preloadScene('digitando');});});
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function siteUrl(u){
 try{
  var x=new URL(u,location.href);
  if(!/(^|\.)rotalatina\.com\.br$/.test(x.hostname))return u;
  var root=script&&script.src?new URL('../../',script.src):new URL('/',location.href);
  var path=x.pathname.replace(/^\//,'');
  var parceiro=x.hostname.indexOf('parceiros.')===0;
  var admin=x.hostname.indexOf('admin.')===0;
  var prod=/(^|\.)rotalatina\.com\.br$/.test(location.hostname)||root.hostname==='rotalatina.com.br';
  /* Subdominio e raiz propria no Cloudflare Pages: link de parceiro fica em
     parceiros.rotalatina.com.br, sem o prefixo de pasta do servidor local. */
  if(parceiro)path=path.replace(/^painel-admin\/gestao-parceiros\//,'');
  if(admin)path=path.replace(/^painel-admin\//,'');
  if(parceiro&&!prod)path='painel-admin/gestao-parceiros/'+path;
  /* Arquivo explicito sempre: pasta sem index.html abre indice de diretorio no servidor local do Max. */
  if(parceiro&&(path===''||path==='painel-admin/gestao-parceiros/'))path+='painel-parceiro/index.html';
  else if(path===''||path.charAt(path.length-1)==='/')path+='index.html';
  if(parceiro&&prod)return 'https://parceiros.rotalatina.com.br/'+path+x.search+x.hash;
  if(admin&&prod)return 'https://admin.rotalatina.com.br/'+path+x.search+x.hash;
  return new URL(path+x.search+x.hash,root).href;
 }catch(e){return u;}
}
function linkify(s){
 return esc(s)
  .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,function(m,label,u){return isInternalUrl(u)?'<a href="'+siteUrl(u)+'" class="lek-internal">'+label+'</a>':'<a href="'+siteUrl(u)+'" target="_blank" rel="noopener">'+label+'</a>';})
  .replace(/(https:\/\/(?:wa\.me\/5511994098125|rotalatina\.com\.br[^\s<]*|parceiros\.rotalatina\.com\.br[^\s<]*))/g,function(u){return isInternalUrl(u)?'<a href="'+siteUrl(u)+'" class="lek-internal">abrir link</a>':'<a href="'+siteUrl(u)+'" target="_blank" rel="noopener">WhatsApp</a>';});
}
function add(text,who,actions,isWait){
 var d=document.createElement('div');d.className='lek-msg '+who;d.innerHTML=linkify(text);
 if(actions&&actions.length){
  var box=document.createElement('div');box.className='lek-actions';
  actions.slice(0,3).forEach(function(a,i){
   if(!a||!/^https:\/\//.test(a.url||''))return;
   var link=document.createElement('a');link.href=siteUrl(a.url);link.textContent=a.label||'Abrir';
   /* Link interno navega na MESMA aba e fecha o chat para a pessoa ver
      a tela de destino; a conversa fica salva e volta ao reabrir.
      Externo (WhatsApp) continua em aba nova. */
   if(isInternalUrl(a.url)){link.className='lek-internal';link.addEventListener('click',closeForInternalLink);}
   else{link.target='_blank';link.rel='noopener';}
   if(i>0)link.classList.add('secondary');box.appendChild(link);
  });
  if(box.children.length)d.appendChild(box);
 }
 msgs.appendChild(d);msgs.scrollTop=msgs.scrollHeight;
 if(!isWait){chatMessages.push({who:who,text:String(text||'').slice(0,4000),actions:(actions||[]).filter(function(a){return a&&/^https:\/\//.test(a.url||'');}).slice(0,3).map(function(a){return{label:String(a.label||'Abrir').slice(0,60),url:String(a.url).slice(0,500)};})});chatMessages=chatMessages.slice(-40);persistChat();}
 return d;
}
var greetingEl=null;
if(chatMessages.length||pendingTexts.length){
 var restoreList=chatMessages.slice();chatMessages=[];
 /* Saudação salva antiga não volta: primeira mensagem do Lek sendo
    apresentação vira saudação atual (refreshGreeting), resto intacto. */
 restoreList.forEach(function(m,i){
  if(i===0&&m.who==='bot'&&/^(Arrr!|Oi[,!]?|Olá[,!]?)/.test(m.text)&&/Sou o Lek/.test(m.text)){greetingEl=add('Arrr! Sou o Lek.','bot');}
  else add(m.text,m.who,m.actions);
 });
}else{greetingEl=add('Arrr! Sou o Lek.','bot');}
function closeForInternalLink(e){if(e&&(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0))return;setChatOpen(false);}
msgs.addEventListener('click',function(e){var a=e.target.closest?e.target.closest('a.lek-internal'):null;if(a)closeForInternalLink(e);});
window.addEventListener('pagehide',function(){persistChat();});
function setChatOpen(open,restore){
 panel.classList.toggle('open',open);
 btn.classList.toggle('lek-hidden',open);
 btn.setAttribute('aria-expanded',open?'true':'false');
 if(open)btn.setAttribute('aria-hidden','true');else btn.removeAttribute('aria-hidden');
 panel.setAttribute('aria-hidden',open?'false':'true');
 if(open){
  btn.querySelectorAll('video.lek-avatar').forEach(function(v){v.pause();});
  openCount++;preloadScene('lupa');preloadScene('digitando');
  if(!processing)interactScene(openCount%2?'aceno':'luneta',4200);
  playVisible();
 }else{
  playVisible();
  if(!processing&&['olhar','espreguica','danca'].indexOf(currentScene)>=0)startIdle();
 }
 persistChat();
}
btn.onclick=function(){setChatOpen(true);};
panel.querySelector('#lek-close').onclick=function(){setChatOpen(false);btn.focus();};
panel.addEventListener('keydown',function(e){if(e.key==='Escape'&&panel.classList.contains('open')){setChatOpen(false);btn.focus();}});
input.addEventListener('input',function(){persistChat();if(!processing)interactScene('mapa',3000);});
function token(){
 try{
  var ref=(SUPA.match(/https:\/\/([^.]+)\.supabase\.co/)||[])[1];
  var keys=ref?['sb-'+ref+'-auth-token']:[];
  for(var i=0;i<keys.length;i++){var v=localStorage.getItem(keys[i]);if(!v)continue;var j=JSON.parse(v);var t=j.access_token||(j.currentSession&&j.currentSession.access_token)||(j.session&&j.session.access_token);if(!t)continue;
   var exp=j.expires_at||(j.currentSession&&j.currentSession.expires_at)||(j.session&&j.session.expires_at);
   if(!exp){try{exp=JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp;}catch(e){}}
   if(!exp||Number(exp)>Date.now()/1000+60)return t;
  }
 }catch(e){}
 return null;
}
function cleanPersonName(raw){var first=String(raw||'').trim().split(/\s+/)[0]||'';var clean=first.replace(/[^\p{L}'-]/gu,'').slice(0,30);return clean.length>=2?clean.charAt(0).toUpperCase()+clean.slice(1):'';}
function loggedName(){
 try{var t=token();if(!t)return '';var part=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');while(part.length%4)part+='=';var claims=JSON.parse(decodeURIComponent(escape(atob(part))));var meta=claims.user_metadata||{};return cleanPersonName(meta.full_name||meta.name||'');}catch(e){return '';}
}
function rememberName(name){
 name=cleanPersonName(name);if(!name)return '';personName=name;
 try{sessionStorage.setItem('lek-person-name-'+context,name);}catch(e){}persistChat();
 return name;
}
function knownName(){
 if(personName)return personName;
 var fromLogin=loggedName();if(fromLogin)return rememberName(fromLogin);
 try{return rememberName(sessionStorage.getItem('lek-person-name-'+context)||'');}catch(e){return '';}
}
function nameFromText(text){
 var m=String(text||'').match(/(?:meu nome (?:é|e)|me chamo|sou (?:o|a)?|pode me chamar de)\s+([\p{L}'-]{2,30})/iu);
 if(m&&!/^(dono|dona|parceiro|parceira|cliente|marujo|funcionario|funcionaria|recepcionista|gerente|validador|validadora|proprietario|proprietaria|iniciante|casado|casada|solteiro|solteira)$/i.test(m[1]))return cleanPersonName(m[1]);
 if(askedName&&/^\s*[\p{L}'-]{2,30}\s*[.!]?\s*$/u.test(text))return cleanPersonName(text);
 return '';
}
function withName(answer){
 var name=knownName(),out=String(answer||'').trim();if(!name||!out)return out;
 if(new RegExp('\\b'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(out))return out;
 var greet=out.match(/^(Arrr!|Oi,?|Olá,?|Boa!|Claro,?|Consigo,?|Vamos[^.!?]*[.!?]|Entendi[^.!?]*[.!?]|Boa pergunta,?)/i);
 if(greet)return greet[0].replace(/[,!]?$/,'')+', '+name+'! '+out.slice(greet[0].length).trimStart();
 return name+', '+out.charAt(0).toLowerCase()+out.slice(1);
}
function refreshGreeting(){
 if(!greetingEl)return;
 var name=knownName();
 var onAcc=context!=='partner'&&/minha-conta\.html$/.test(location.pathname);
 var onSum=context!=='partner'&&/resumo\.html$/.test(location.pathname);
 var onAdd=context!=='partner'&&/adicionais\.html$/.test(location.pathname);
 var onInn=context!=='partner'&&/pousada\.html$/.test(location.pathname);
 var onLod=context!=='partner'&&/hospedagem\.html$/.test(location.pathname);
 var onPkg=context!=='partner'&&/vendas-bc-2027\/(index\.html)?$/.test(location.pathname);
 var onTerms=context!=='partner'&&/(^|\/)termos\.html$/.test(location.pathname);
 var onGal=context!=='partner'&&/galeria-bc\.html$/.test(location.pathname);
 var onBc=context!=='partner'&&/(^|\/)bc\.html$/.test(location.pathname);
 var onHome=context!=='partner'&&!/vendas-bc-2027|painel-admin/.test(location.pathname)&&/(^|\/)(index\.html)?$/.test(location.pathname)&&!/(bc|galeria-bc|termos)\.html$/.test(location.pathname);
 var onInvite=context==='partner'&&/aceitar-convite/.test(location.pathname);
 var onReset=context==='partner'&&/redefinir-senha/.test(location.pathname);var onDashboard=context==='partner'&&/painel-parceiro\/(index\.html)?$/.test(location.pathname);var onRegister=context==='partner'&&/cadastro-estabelecimento/.test(location.pathname);var onAccount=context==='partner'&&/painel-parceiro\/minha-conta/.test(location.pathname);var onEstablishment=context==='partner'&&/painel-parceiro\/estabelecimento/.test(location.pathname);var onRestaurant=context==='partner'&&/gestao-parceiros\/restaurantes/.test(location.pathname);var onTransport=context==='partner'&&/gestao-parceiros\/transporte-maritimo/.test(location.pathname);var onTerms=context==='partner'&&/termos-compromisso-parceiro/.test(location.pathname);var onUsageTerms=context==='partner'&&/termos-de-uso/.test(location.pathname);var onPrivacy=context==='partner'&&/politica-de-privacidade/.test(location.pathname);var onOther=context==='partner'&&/gestao-parceiros\/outros-parceiros/.test(location.pathname);
 if(name){greetingEl.innerHTML=linkify(onPrivacy?'Arrr, '+name+'! Sou o Lek. Você está lendo a Política de Privacidade da gestão, versão preliminar: aqui não aceita nada — o aceite é a caixinha na criação da conta. Qual seção você quer que eu explique?':onUsageTerms?'Arrr, '+name+'! Sou o Lek. Você está lendo os Termos de Uso da gestão, versão preliminar: aqui não aceita nada — o aceite é a caixinha na criação da conta. Qual seção você quer que eu explique?':onTerms?'Arrr, '+name+'! Sou o Lek. Você está lendo os Termos de Compromisso do Parceiro, versão 1.1: aqui não aceita nada — o aceite é a caixinha no cadastro. Qual cláusula você quer que eu explique?':onOther?'Arrr, '+name+'! Sou o Lek. Você está na área de outros parceiros: Visão Geral confere serviço e disponibilidade; Atendimentos lê voucher e escolhe o atendimento no cartão. Qual aba está aberta?':onTransport?'Arrr, '+name+'! Sou o Lek. Você está na área de transporte marítimo: Visão Geral confere embarcação, rotas e píer; Embarque lê voucher e escolhe o serviço no cartão. Qual aba está aberta?':onRestaurant?'Arrr, '+name+'! Sou o Lek. Você está na área do restaurante: Visão Geral confere horários e cadastro; Validação lê a refeição do dia. Qual aba está aberta?':onEstablishment?'Arrr, '+name+'! Sou o Lek. Você está na área do estabelecimento: me diz a aba — Visão Geral, Hóspedes & Reservas ou Check-in / Check-out — que eu te guio.':onRegister?'Arrr, '+name+'! Sou o Lek. Você está no cadastro de estabelecimento: me diz seu segmento e em qual etapa travou que eu te guio campo a campo.':onAccount?'Arrr, '+name+'! Sou o Lek. Você está na Minha conta da gestão: e-mail é só leitura, nome e telefone se corrigem nos campos e guardam no Salvar alterações. O que você quer mudar?':onDashboard?'Arrr, '+name+'! Sou o Lek. Você está no dashboard da gestão: me diz se quer achar um estabelecimento, entender uma situação ou abrir a Caixa de entrada que eu te guio.':onReset?'Arrr, '+name+'! Sou o Lek. Você está em Redefinir senha: me diz o que a tela mostra — validando, link inválido, campos da nova senha ou senha redefinida — que eu te guio. Nunca manda sua senha aqui.':onInvite?'Arrr, '+name+'! Sou o Lek. Você está no convite de colaborador: confere o resumo e me diz o que a tela mostra que eu te guio no aceite.':context!=='partner'?'Arrr, '+name+'! Sou o Lek, um só para o site inteiro: rádio, roteiro, pacotes, hospedagem, pagamento, voucher ou Minha Conta — pergunta o tema que eu respondo, esteja você onde estiver. Travou numa tela, me diz onde clico aqui que eu guio.':'Arrr, '+name+'! Sou o Lek. Te ajudo com cadastro, tarifas, aprovação, equipe e check-in. Por onde começamos?');}
 else{askedName=true;greetingEl.innerHTML=linkify(onPrivacy?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: quer que eu explique alguma seção da Política de Privacidade ou onde fica o aceite?':onUsageTerms?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: quer que eu explique alguma seção dos Termos de Uso ou onde fica o aceite?':onTerms?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: quer que eu explique alguma cláusula dos Termos ou onde fica o aceite?':onOther?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer validar atendimento, ver histórico ou autorizar equipe?':onTransport?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer validar embarque, ver histórico ou autorizar equipe?':onRestaurant?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer validar refeição, ver histórico ou autorizar equipe?':onEstablishment?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer ver hóspedes, bloquear quarto, troca ou check-in?':onRegister?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: qual é o segmento e em qual etapa do cadastro você travou?':onAccount?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer mudar nome, telefone, e-mail ou senha?':onDashboard?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer achar um estabelecimento, entender uma situação ou abrir a Caixa de entrada?':onReset?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: a tela mostra validando, link inválido ou os campos da nova senha?':onInvite?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: a tela do convite mostra criar senha, entrar ou Aceitar convite?':context!=='partner'?'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe, Como posso te chamar?':'Arrr! Sou o Lek, Poucas Penas dos mares do Caribe. Como posso te chamar? E me conta: você quer entrar, criar conta ou recuperar senha?');}
 if(chatMessages.length&&chatMessages[0].who==='bot'){chatMessages[0].text=greetingEl.textContent;}if(history.length&&history[0].role==='assistant'&&/Sou o Lek/.test(history[0].content))history[0].content=greetingEl.textContent;persistChat();
}
refreshGreeting();

function localFieldReason(t){
 var why=/por que|porque|pra que|para que|precisa|preciso|obrigatorio|obrigatoria|opcional|posso deixar|deixar em branco|sem preencher|nao tenho|nao possuo|o que coloco|o que ponho|o que escrevo|como preencho|como preencher|serve pra|serve para|necessario|tem que|posso pular|posso nao|e se eu nao|se eu nao tiver|mei serve|serve o mei|posso usar|posso colocar|como funciona|como e/.test(t);
 if(!why&&t.split(/\s+/).length>6)return null;
 if(context==='partner'){
  var gestao=[{label:'Abrir gestão',url:'https://parceiros.rotalatina.com.br/painel-parceiro/'},{label:'Cadastrar estabelecimento',url:'https://parceiros.rotalatina.com.br/cadastro-estabelecimento/'}];
  var wa=[{label:'Chamar no WhatsApp',url:WA}];
  if(/cnpj|mei|cpf no lugar|colocar cpf|usar cpf/.test(t))return{answer:'Porque o CNPJ/MEI identifica qual estabelecimento está assumindo a parceria, parceiro. Ele entra no cadastro que os Termos de Compromisso usam para identificar o Parceiro e ajuda a organizar o pagamento e o recibo ou documento fiscal, quando ele for aplicável. É o campo obrigatório deste cadastro e precisa ser o CNPJ/MEI do próprio estabelecimento. Se você só tem MEI, coloca o CNPJ do MEI. Se não tem CNPJ/MEI, não coloca o de outra pessoa nem um número inventado — chama no WhatsApp para ver seu caso: '+WA,actions:gestao.concat(wa)};
  if(/cadastur/.test(t))return{answer:'O CADASTUR é o registro no Ministério do Turismo. Se tem, informe os 14 números e a situação; se não tem, marque “Não possuo CADASTUR”.',actions:gestao};
  if(/segmento|categoria|tipo de estabelecimento/.test(t))return{answer:'O segmento diz se você é pousada, restaurante/bar, transporte marítimo ou outro serviço, para a gestão abrir os campos certos de cada tipo.',actions:gestao};
  if(/nome do estabelecimento|nome da pousada/.test(t))return{answer:'O nome identifica seu estabelecimento no cadastro e na gestão. Coloque o nome que você usa no atendimento.',actions:gestao};
  if(/responsavel|telefone pessoal/.test(t))return{answer:'Responsável e telefone pessoal mostram quem responde pela conta. Não é o WhatsApp comercial de atendimento.',actions:gestao};
  if(/apresentacao|descricao/.test(t))return{answer:'A apresentação conta ambiente, diferenciais e capacidade do estabelecimento. É obrigatória para o cadastro não ficar só preço e foto.',actions:gestao};
  if(/whatsapp comercial|telefone comercial/.test(t))return{answer:'O WhatsApp comercial é o contato de atendimento do estabelecimento e é obrigatório. Use um número com DDD que realmente seja atendido.',actions:gestao};
  if(/email comercial|e mail comercial/.test(t))return{answer:'O e-mail comercial é opcional neste formulário, mas, se preencher, precisa ser válido e lido de verdade.',actions:gestao};
  if(/google maps|link do maps/.test(t))return{answer:'O link do Google Maps é opcional e ajuda a localizar o estabelecimento. Sem o link certo, pode deixar em branco.',actions:gestao};
  if(/instagram|facebook|tiktok|site oficial|rede social/.test(t))return{answer:'Redes sociais e site são opcionais: completam identificação e canais do estabelecimento. Preencha só os seus de verdade.',actions:gestao};
  if(/endereco|cep|logradouro|bairro|localidade|cidade|estado/.test(t))return{answer:'O endereço identifica onde o estabelecimento fica e entra nos dados da parceria. Para pousada, CEP, logradouro, bairro/localidade, cidade e estado são obrigatórios.',actions:gestao};
  if(/forma de reservas|modalidade|hibrido|privativo|coletivo/.test(t))return{answer:'A forma de reservas diz como os quartos podem ser vendidos: híbrido vende vaga coletiva e quarto inteiro; somente privativo vende o quarto fechado; somente coletivo vende por pessoa. Isso muda tarifa, vagas e capacidade.',actions:gestao};
  if(/horario.*check|check in|check out/.test(t))return{answer:'Os horários dizem quando o hóspede pode entrar e até quando precisa sair. No evento, o recomendado é check-in a partir das 11h e check-out até as 16h; coloque o que sua pousada cumpre.',actions:gestao};
  if(/tarifa coletiva|preco coletivo/.test(t))return{answer:'A tarifa coletiva é o preço por pessoa na vaga compartilhada e entra na reserva de cada hóspede do coletivo.',actions:gestao};
  if(/tarifa privativa|preco privativo|quarto para [1-6]|tabela privativa/.test(t))return{answer:'Na tabela privativa, o preço é do quarto inteiro conforme a capacidade. Linha em branco quer dizer que quartos daquele tamanho não entram na venda privativa.',actions:gestao};
  if(/comodidade/.test(t))return{answer:'Comodidades contam o que o lugar realmente oferece. Só coloque o que existe de verdade.',actions:gestao};
  if(/foto|imagem/.test(t))return{answer:'As fotos mostram estabelecimento e quartos como eles são. Use foto real, clara e atual.',actions:gestao};
  if(/motivo da alteracao/.test(t))return{answer:'O motivo da alteração registra o que mudou e por quê, para o histórico do cadastro ficar claro.',actions:gestao};
  if(/aceite dos termos|aceitar os termos|caixinha|termos de compromisso/.test(t))return{answer:'A caixinha é o aceite eletrônico dos Termos de Compromisso: você declara que leu, concorda e pode representar o estabelecimento. Sem marcar, não envia para análise.',actions:gestao};
  if(/equipe|pessoa autorizada|funcionario|recepcao/.test(t))return{answer:'Nome e e-mail da equipe liberam o acesso da pessoa certa, na função certa. Ela entra com o e-mail convidado.',actions:gestao};
  if(/senha/.test(t))return{answer:'A senha protege sua conta da gestão. Confirmar evita travar sua entrada por erro de digitação. Não passe sua senha para ninguém.',actions:gestao};
  if(/especialidade|culinaria|lugares sentados|turnos|embarcacao|passageiros|pier|rotas|travessias|passeios|tipo de servico|disponibilidade/.test(t))return{answer:'Esses campos dizem exatamente o que seu serviço consegue entregar: especialidade/capacidade/horários, embarcação/rotas ou tipo de serviço e disponibilidade. Coloque só o que consegue cumprir.',actions:gestao};
  if(/tantos dados|tanta informacao|esse campo|esse dado|isso no cadastro/.test(t))return{answer:'Cada campo tem um trabalho, parceiro: identificar estabelecimento e responsável, registrar contato e endereço, montar quartos/tarifas ou o serviço e deixar o aceite provado. Asterisco é obrigatório; opcional pode ficar vazio. Me diz o nome do campo que eu explico aquele.',actions:gestao};
  return null;
 }
 var conta=[{label:'Abrir Minha Conta',url:'https://rotalatina.com.br/vendas-bc-2027/minha-conta.html'}];
 var pac=[{label:'Ver pacotes',url:'https://rotalatina.com.br/vendas-bc-2027/#formatos'}];
 if(/cpf|passaporte|documento/.test(t))return{answer:'O documento identifica você na ficha e ajuda a equipe a conferir sua inscrição nas listas, sem confundir com outra pessoa de mesmo nome. Pode ser CPF ou passaporte; não mande o número aqui no chat.',actions:conta};
 if(/nascimento|idade/.test(t))return{answer:'A data de nascimento confirma sua idade na ficha: é necessário ter 18 anos ou mais na data do evento/inscrição.',actions:conta};
 if(/emergencia|parentesco/.test(t))return{answer:'O contato de emergência é quem a equipe procura se algo acontecer com você. Nome, relação e telefone precisam ser de uma pessoa real e alcançável.',actions:conta};
 if(/nome completo|meu nome/.test(t))return{answer:'O nome completo identifica você na compra, no voucher e nas listas. Coloque como está no documento.',actions:conta};
 if(/email|e mail/.test(t))return{answer:'O e-mail é a chave da sua conta: compra, convite, voucher e código ficam ligados a ele. Cada participante precisa do próprio e-mail.',actions:conta};
 if(/whatsapp|telefone|celular/.test(t))return{answer:'WhatsApp/telefone é o contato rápido sobre compra e evento. Use um número que você realmente atende.',actions:conta};
 if(/senha|criar conta|preciso de conta/.test(t))return{answer:'A conta com senha protege sua compra: nela ficam pedidos, hospedagem e voucher, ligados ao e-mail da compra.',actions:conta};
 if(/cidade|estado|provincia|pais/.test(t))return{answer:'Cidade, estado e país completam sua identificação na ficha. A cidade pode aparecer para quem divide a pousada, junto do nível e das participações anteriores.',actions:conta};
 if(/nivel de danca|meu nivel/.test(t))return{answer:'O nível de dança mostra seu momento: iniciante, intermediário, avançado ou profissional/instrutor. Não é prova; marque o nível real.',actions:conta};
 if(/participacoes anteriores|ja participei|primeira edicao/.test(t))return{answer:'Participações anteriores contam se é sua primeira edição ou se você já veio antes.',actions:conta};
 if(/indicacao|quem indicou/.test(t))return{answer:'A indicação só registra como você chegou ao evento. Não muda pacote nem preço.',actions:conta};
 if(/ja comprei|ja comprou|comprou o ingresso/.test(t))return{answer:'Essa pergunta situa sua ficha como participante. Compra própria confirmada marca o “sim” automaticamente.',actions:conta};
 if(/autorizacao de imagem|uso de imagem/.test(t))return{answer:'Autorização de imagem é opcional. Se não quiser, deixe desmarcado — não trava sua ficha.',actions:conta};
 if(/termos|aceitar os termos|caixinha/.test(t))return{answer:'Aceitar os termos é obrigatório na ficha: eles trazem regras de pagamento, desistência, hospedagem, embarque e conduta.',actions:conta};
 if(/embarque|onibus sp|onibus rj/.test(t))return{answer:'O embarque diz em qual ônibus seu nome entra: São Paulo ou Rio de Janeiro, ida e volta do mesmo destino.',actions:pac};
 if(/codigo do quarto|codigo compartilhado/.test(t))return{answer:'O código do quarto liga você ao quarto privativo que outra pessoa comprou, só para quem ela cadastrou com nome, celular e e-mail.',actions:conta};
 if(/perfil do quarto|feminino|masculino|misto/.test(t))return{answer:'O perfil do coletivo é sua preferência de quarto compartilhado: feminino, masculino ou misto, respeitada na alocação.',actions:pac};
 if(/acompanhante|participante/.test(t))return{answer:'Nome, celular e e-mail de cada participante servem para cada um receber o próprio convite/voucher e entrar com a própria conta.',actions:pac};
 if(/foto de perfil|apelido|capa/.test(t))return{answer:'Foto, apelido e capa são para te reconhecer na Minha Conta e entre participantes. Não mudam compra nem voucher.',actions:conta};
 if(/tantos dados|tanta informacao|esse campo|esse dado|isso na ficha/.test(t))return{answer:'Cada campo tem um trabalho, marujo: identificar você, ligar compra e voucher à conta, montar listas e deixar contato de emergência. Asterisco é obrigatório; imagem é opcional. Me diz o nome do campo que eu explico aquele.',actions:conta};
 return null;
}
function localAnswer(text){
 var t=String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
 var pac=[{label:'Ver pacotes',url:'https://rotalatina.com.br/vendas-bc-2027/#formatos'}];
 var conta=[{label:'Abrir Minha Conta',url:'https://rotalatina.com.br/vendas-bc-2027/minha-conta.html'}];
 if(context==='partner'){
  var gestao=[{label:'Abrir gestão',url:'https://parceiros.rotalatina.com.br/painel-parceiro/'},{label:'Cadastrar estabelecimento',url:'https://parceiros.rotalatina.com.br/cadastro-estabelecimento/'}];
  if(/^(oi+|ola+|opa+|e ai|fala lek|bom dia|boa tarde|boa noite)( lek| parceiro)?$/.test(t))return{answer:'Oi, parceiro! Sou o Lek da gestão. Posso te guiar no cadastro, tarifas, hóspedes e reservas, equipe e check-in. O que você quer resolver primeiro?',actions:gestao};
  if(/radio|musica|ritmo|galeria|depoimento|instagram|youtube|pacote|comprar|aparece no site|site dos clientes|outras pousadas/.test(t))return{answer:'Isso é assunto do site dos clientes, parceiro, e o Lek da gestão não responde por lá. Aqui eu te ajudo só com a sua gestão: cadastro, tarifas, hóspedes e reservas, equipe, check-in e termos.',actions:gestao};
  if(/minha conta|trocar meu email|mudar meu email|nome e sobrenome|telefone com ddd|nao registrado|excluir minha conta|dados da minha conta|salvar alteracoes|dados atualizados/.test(t)){
   var acc=[{label:'Abrir Minha conta',url:'https://parceiros.rotalatina.com.br/painel-parceiro/minha-conta/'},{label:'Abrir dashboard',url:'https://parceiros.rotalatina.com.br/painel-parceiro/'}];
   if(/cadastro-estabelecimento/.test(location.pathname))return{answer:'Você está no cadastro, parceiro: categoria, identificação com CNPJ/MEI, contato, operação do segmento, fotos, Termos e Enviar para análise. Rascunho guarda sem publicar. Em qual etapa travou?',actions:gestao};
   if(/trocar meu email|mudar meu email/.test(t))return{answer:'Nesta página o e-mail é só leitura: trocar exige confirmação nos dois endereços, o antigo e o novo. Não cria conta nova achando que transfere tudo — não transfere. Se o e-mail da tela não é o seu, sai e entra com o do cadastro ou do convite; troca de verdade é no WhatsApp: '+WA,actions:acc.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/nome e sobrenome/.test(t))return{answer:'A tela pede nome e sobrenome para identificar a pessoa da conta. Só o primeiro nome não salva: corrige o campo Nome completo e toca em Salvar alterações, esperando Dados atualizados.',actions:acc};
   if(/telefone com ddd/.test(t))return{answer:'São 10 ou 11 números com DDD, por exemplo (21) 99999-9999. A tela formata sozinha; digita só os números e salva.',actions:acc};
   if(/nao registrado/.test(t))return{answer:'Não registrado é aceite sem registro nos dados desta conta — conta antiga ou de convite pode aparecer assim. Não há caixinha para aceitar nesta página e isso sozinho não prova irregularidade.',actions:acc};
   if(/excluir minha conta/.test(t))return{answer:'Não há botão de excluir a conta nesta página. Chama o humano no WhatsApp antes de apagar qualquer coisa: '+WA,actions:acc.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/dados da minha conta/.test(t))return{answer:'Isso eu confiro só da sua conta, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; detalhe completo fica em Minha conta.',actions:acc};
   return{answer:'Na Minha conta da gestão: e-mail só leitura, nome completo e telefone editáveis e guardados só no Salvar alterações, aceites de Uso e Privacidade só como registro. O que você quer mudar?',actions:acc};
  }
  if(/dashboard|meu estabelecimento sumiu|nao aparece meu estabelecimento|cadastrei e nao aparece|pendentes|suspensos|metricas|correcoes solicitadas|sino|caixa de entrada|quarto vendido|excluir estabelecimento|lixeira|acesso revogado|nao tem botao de cadastrar|validador|erro ao carregar/.test(t)){
   var dash=[{label:'Abrir dashboard',url:'https://parceiros.rotalatina.com.br/painel-parceiro/'},{label:'Caixa de entrada',url:'https://parceiros.rotalatina.com.br/painel-parceiro/#caixa-entrada'}];
   if(/sumiu|nao aparece|nao acho/.test(t))return{answer:'Confere o e-mail na saudação do topo, limpa busca e filtros para Todos os tipos e Todas as situações e recarrega. Colaborador pode ter tido o acesso revogado pelo dono. Me diz o que a tela mostra, sem senha.',actions:dash};
   if(/pendentes/.test(t))return{answer:'Pendentes junta rascunho, aguardando análise, em análise e correções solicitadas. É contagem de estabelecimentos, não de reservas; o cartão diz a situação exata.',actions:dash};
   if(/suspensos/.test(t))return{answer:'O cartão Suspensos junta rejeitado, suspenso e arquivado. O motivo fica no cartão e no parecer da Caixa de entrada.',actions:dash};
   if(/correcoes/.test(t))return{answer:'Lê a mensagem no cartão ou na Caixa de entrada, toca em Abrir cadastro ou Editar, ajusta o que foi pedido e reenvia para análise.',actions:dash};
   if(/quarto vendido/.test(t))return{answer:'Esse aviso não mostra nome nem e-mail de quem comprou. Abre o estabelecimento e confere Hóspedes & Reservas; não vou inventar comprador.',actions:dash};
   if(/excluir/.test(t))return{answer:'O modal avisa: exclusão definitiva não tem volta e é recusada com termos, reserva, código ou resgate vinculado. Cancelar fecha sem excluir. Para só tirar do ar, pede arquivamento ou suspensão ao admin.',actions:dash};
   if(/lixeira/.test(t))return{answer:'Item Na lixeira tem Recuperar dentro do prazo de 5 dias; Prazo expirado não recupera mais por ali.',actions:dash};
   if(/revogado/.test(t))return{answer:'Acesso revogado é autorização encerrada pelo proprietário. Só ele libera de novo; eu não reativo acesso.',actions:dash};
   if(/nao tem botao de cadastrar/.test(t))return{answer:'Colaborador convidado não cria estabelecimento novo; trabalha só nos lugares onde foi autorizado. Por isso o botão some.',actions:dash};
   if(/validador/.test(t))return{answer:'Validador exclusivo vê Validação e Abrir leitor. Cadastro, tarifas e caixa de entrada não fazem parte dessa função.',actions:dash};
   if(/erro ao carregar/.test(t))return{answer:'Recarrega uma vez e confere a internet; persistindo, sai e entra de novo. Me diz a frase exata da tela.',actions:dash};
   return{answer:'No dashboard você vê métricas, Meus Estabelecimentos e Caixa de entrada. Me diz o que quer resolver: achar um estabelecimento, entender uma situação ou abrir uma mensagem?',actions:dash};
  }
  if(/outros parceiros|outros comercios|outros servicos|validar atendimento|quantos atendimentos|resumo do meu servico|detalhe opcional/.test(t)){
   if(/quantos atendimentos|resumo do meu servico/.test(t))return{answer:'Isso eu confiro só do seu serviço, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o detalhe fica em Atendimentos → Histórico.',actions:gestao};
   if(/detalhe opcional/.test(t))return{answer:'O Detalhe é opcional: anota a variação do atendimento quando o serviço pede complemento. Não substitui escolher o atendimento certo no cartão.',actions:gestao};
   return{answer:'Na área de outros parceiros: Visão Geral confere serviço, disponibilidade, descrição, contatos, fotos e pareceres; Atendimentos lê o QR um por um, escolhe o atendimento no cartão e mostra Histórico e Equipe. Qual aba está aberta?',actions:gestao};
  }
  if(/area de transporte|area do transporte|validar embarque|validar flexboat|onde escolho ida ou volta|nenhum servico de validacao habilitado|historico de embarques|quem ja embarcou|quantos embarques/.test(t)){
   if(/nenhum servico de validacao habilitado/.test(t))return{answer:'Esta operação não tem serviço de baixa ligado agora, parceiro — não é câmera quebrada e não registra embarque errado. Confere cadastro e status na Visão Geral.',actions:gestao};
   if(/quantos embarques/.test(t))return{answer:'Isso eu confiro só da sua operação, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o detalhe fica em Embarque → Histórico.',actions:gestao};
   return{answer:'Na área de transporte marítimo: Visão Geral confere embarcação, capacidade, píer, rotas, passeios, contatos, fotos e pareceres; Embarque lê o QR um por um, escolhe ida, volta, escuna ou outro serviço no cartão e mostra Histórico e Equipe. Qual aba está aberta?',actions:gestao};
  }
  if(/area do restaurante|validar refeicao|validar o almoco|validar o jantar|nenhuma refeicao hoje|historico de atendimentos|quem ja comeu|quantas refeicoes|quantos atendimentos/.test(t)){
   if(/nenhuma refeicao/.test(t))return{answer:'O seletor só mostra refeição de hoje no horário de São Paulo e habilitada para este restaurante; das 15h ele abre no jantar. Fora do evento ou sem serviço habilitado, não registra — não é câmera quebrada.',actions:gestao};
   if(/historico|quem ja comeu/.test(t))return{answer:'Em Validação → Histórico: contagem, nome, refeição e horário de cada baixa, com Atualizar para reler. Validador exclusivo não vê o Histórico.',actions:gestao};
   if(/quantas refeicoes|quantos atendimentos/.test(t))return{answer:'Isso eu confiro só do seu restaurante, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o detalhe fica em Validação → Histórico.',actions:gestao};
   return{answer:'Na área do restaurante: Visão Geral confere especialidade, capacidade, horários de sexta e sábado, contatos, fotos e pareceres; Validação escolhe a refeição do dia, lê o QR um por um e mostra Histórico e Equipe. Qual aba está aberta?',actions:gestao};
  }
  if(/area da pousada|bloquear quarto|bloquear unidade|liberar bloqueio|troca de quarto|solicitacao de troca|aguardando alocacao|historico de pareceres|autorizar pessoa|pessoas autorizadas|onde vejo os hospedes|relatorio de ocupacao/.test(t)){
   if(/bloquear/.test(t)&&!/liberar/.test(t))return{answer:'No Mapa de Hóspedes & Reservas: cartão da unidade vazia, Bloquear unidade, início, término, motivo e Confirmar bloqueio. Quarto vendido ou ocupado não bloqueia.',actions:gestao};
   if(/liberar bloqueio/.test(t))return{answer:'No cartão da unidade bloqueada, Liberar bloqueio e Confirmar liberação. Cancelar no modal não libera nada.',actions:gestao};
   if(/troca/.test(t))return{answer:'Em Solicitações de troca: Nova solicitação, reserva, quarto de destino, motivo e Enviar. Aprovar não executa: só Executar troca muda o hóspede de quarto.',actions:gestao};
   if(/aguardando alocacao/.test(t))return{answer:'Aguardando alocação é coletivo ainda sem quarto designado; quem aloca é a administração. Os nomes ficam no grupo Aguardando alocação da Lista.',actions:gestao};
   if(/autorizar pessoa|pessoas autorizadas/.test(t))return{answer:'Em Check-in / Check-out → Equipe: + Autorizar Pessoa, nome, e-mail e função Validador e/ou Gerente. Ela entra com o mesmo e-mail convidado.',actions:gestao};
   if(/onde vejo os hospedes/.test(t))return{answer:'Em Hóspedes & Reservas: Lista mostra nomes por quarto; Mapa mostra ocupantes no cartão de cada unidade.',actions:gestao};
   return{answer:'Na área do estabelecimento: Visão Geral confere cadastro, tarifas, fotos e pareceres; Hóspedes & Reservas vê mapa, lista, relatórios e trocas; Check-in / Check-out lê voucher. Qual aba está aberta?',actions:gestao};
  }
  if(/minha pousada|meu estabelecimento|minhas reservas|meus hospedes|tem reservas|quantas reservas|ocupacao/.test(t))return{answer:'Isso eu confiro só dos seus estabelecimentos, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; os detalhes ficam em Hóspedes & Reservas.',actions:gestao};
  if(/link invalido|link expirado|link ja usado|abri a pagina direto|nao recebi o email de recuperacao|email de recuperacao nao chegou|nao pedi troca de senha|nao solicitei|senha diferente da atual|mesma senha de antes|sessao expirada ao salvar|senha redefinida|troquei a senha e agora|validando link|quanto tempo o link vale|pedi varios links|encaminhar o link|voce troca a senha para mim/.test(t)){
   var rec=[{label:'Recuperar senha',url:'https://parceiros.rotalatina.com.br/criar-conta/#forgot'}];
   if(/nao pedi|nao solicitei/.test(t))return{answer:'Se você não pediu, ignora e apaga o e-mail, parceiro: sua senha atual continua a mesma e nada muda sem abrir o link e salvar uma senha nova. Não clica no botão nem encaminha o link.',actions:gestao};
   if(/nao recebi|nao chegou/.test(t))return{answer:'Confere se o e-mail é o do cadastro ou do convite, olha spam/lixo eletrônico e espera alguns minutos. A tela não confirma se o e-mail existe, por segurança. Se ainda não veio, pede de novo em Esqueci minha senha e usa o e-mail mais recente.',actions:rec};
   if(/senha diferente|mesma senha/.test(t))return{answer:'A senha nova precisa ser diferente da atual, parceiro — igual não muda nada. Escolhe uma senha nova com pelo menos 8 caracteres e repete igual no segundo campo.',actions:rec};
   if(/senha redefinida|troquei a senha/.test(t))return{answer:'Deu certo! A página leva ao login sozinha em poucos segundos, ou toca em Voltar ao login e entra com o e-mail da conta e a senha nova. A sessão do link encerra ao salvar, por segurança.',actions:gestao};
   if(/validando link/.test(t))return{answer:'A página está conferindo o link do e-mail. Espera terminar sem recarregar várias vezes; se cair em link inválido, pede um novo em Solicitar novo link.',actions:rec};
   if(/quanto tempo/.test(t))return{answer:'Não vou inventar prazo: o que manda é a tela. Se disser expirado ou já usado, pede um link novo e salva a senha sem demorar.',actions:rec};
   if(/encaminhar|voce troca/.test(t))return{answer:'Não: o link é pessoal, abre a troca da sua conta e vale uma vez. Quem digita e salva a senha nova é você; nunca manda senha nem código do link no chat.',actions:rec};
   return{answer:'Isso é link expirado, já usado ou página aberta sem o link do e-mail, parceiro. Toca em Solicitar novo link, pede outro pelo e-mail cadastrado e usa o e-mail mais recente, salvando a senha sem demorar.',actions:rec};
  }
  if(/esqueci minha senha|recuperar senha|nova senha/.test(t))return{answer:'Na aba Entrar, toca em Esqueci minha senha, coloca o e-mail cadastrado e aperta Enviar link. Abre o link do e-mail, cria a nova senha com pelo menos 8 caracteres, repete igual e salva.',actions:[{label:'Recuperar senha',url:'https://parceiros.rotalatina.com.br/criar-conta/#forgot'}]};
  if(/email ja cadastrado|ja tenho conta|nao consigo entrar|senha errada/.test(t))return{answer:'Não cria outra conta: volta para Entrar com esse e-mail, usa Mostrar para conferir a senha e, se não lembrar, recupera pelo Esqueci minha senha. Me diz a frase exata da tela, nunca sua senha.',actions:gestao};
  if(/como entro|fazer login|entrar na gestao/.test(t))return{answer:'Na aba Entrar, e-mail da conta ou do convite, senha e botão amarelo Entrar. Você lembra a senha ou quer recuperar?',actions:gestao};
  if(/criar conta|nao tenho conta|cadastrar minha pousada/.test(t))return{answer:'Primeiro cria a conta da pessoa na aba Criar conta; o estabelecimento cadastra depois, dentro da gestão. Nome e sobrenome, e-mail, WhatsApp com DDD, senha, repetir e marcar os dois aceites.',actions:[{label:'Criar conta',url:'https://parceiros.rotalatina.com.br/criar-conta/#signup'}]};
  if(/me ensina a cadastrar|passo a passo do cadastro|como faco o cadastro|quero cadastrar|me guia no cadastro/.test(t))return{answer:'Vamos por etapas, parceiro, uma de cada vez. Etapa 1: sua conta na aba Criar conta — nome e sobrenome, e-mail, WhatsApp com DDD, senha e os dois aceites. Etapa 2: dentro da gestão, Cadastrar estabelecimento e escolher o segmento. Você já tem conta ou vai criar a primeira?',actions:gestao};
  if(/nao tenho cnpj|nao tenho mei|sem cnpj|sem mei/.test(t))return{answer:'O cadastro pede CNPJ/MEI do estabelecimento, parceiro: é ele que identifica quem assume a parceria nos Termos. Não coloca CPF nem CNPJ de outra pessoa. Sem CNPJ/MEI ainda, chama o humano no WhatsApp: '+WA+' — e eu sigo te guiando nas outras etapas.',actions:gestao.concat([{label:'Chamar no WhatsApp',url:WA}])};
  if(/nao sei quanto cobrar|que tarifa|qual preco coloco|quanto cobro/.test(t))return{answer:'O preço é do evento inteiro, duas diárias de 14 a 16/05/2027, parceiro. Privativo é o quarto inteiro pela capacidade, só nos tamanhos que você tem; coletivo é por pessoa. Baixa temporada: preço competitivo lota mais. Quer que eu guie na forma de reservas primeiro?',actions:gestao};
  if(/travei no cadastro|nao consigo avancar no cadastro/.test(t))return{answer:'A ordem é: conta, segmento, identificação CNPJ/MEI, contato, endereço e forma de reservas, horários, preços e quartos, fotos, comodidades, Termos e Enviar para análise. Salvar rascunho guarda para depois. Me diz a etapa e a frase exata da tela.',actions:gestao};
  if(/cadastro|cadastrar|estabelecimento/.test(t))return{answer:'Passo a passo: conta, segmento, identificação, contato, quartos e tarifas, fotos, comodidades, aceite os Termos do Parceiro e envie para análise. Me diz em qual etapa você está que eu guio uma por vez.',actions:gestao};
  if(/tarifa|preco|privativo|coletivo/.test(t))return{answer:'Privativo é preço do quarto inteiro pela capacidade. Coletivo é preço por pessoa.',actions:gestao};
  if(/check in|checkin|check out|hospede|reserva|leitor|qr|voucher/.test(t))return{answer:'Na gestão, abra o check-in e leia o QR ou digite o código curto de cada hóspede, um por um. Hóspedes e reservas ficam em Hóspedes & Reservas.',actions:gestao};
  if(/aceitar convite|recebi um convite|recebi convite|convite de colaborador|convite indisponivel|convite invalido|convite vencido|link incompleto|outro email no convite|validador de voucher|funcao gerente|encaminhar meu convite|perdi o link do convite/.test(t)){
   if(/link incompleto/.test(t))return{answer:'Isso quer dizer que o endereço veio sem o código do convite, parceiro. Abre o link original inteiro que você recebeu; se perdeu o e-mail, pede para quem convidou reenviar para o mesmo e-mail.',actions:gestao};
   if(/convite indisponivel|convite invalido|convite vencido/.test(t))return{answer:'Convite indisponível costuma ser vencido, já usado ou cancelado — ou link aberto pela metade. Confere o link inteiro e a validade; se venceu ou foi usado, só quem convidou resolve enviando um novo.',actions:gestao};
   if(/outro email/.test(t))return{answer:'Para este convite, não: o acesso nasce ligado ao e-mail convidado. Se o e-mail está errado, quem convidou corrige e envia um novo convite.',actions:gestao};
   if(/validador de voucher/.test(t))return{answer:'Validador de voucher lê e valida voucher/código de hóspede no check-in, check-out e atendimentos, sem mandar no cadastro.',actions:gestao};
   if(/gerente/.test(t))return{answer:'Gerente ajuda na operação do estabelecimento na gestão, no que o dono liberou. A função certa é a do resumo do convite.',actions:gestao};
   if(/encaminhar/.test(t))return{answer:'Não encaminha: o convite é pessoal, ligado ao seu nome e e-mail. Outra pessoa precisa do convite dela.',actions:gestao};
   return{answer:'Abre o link inteiro do convite, confere estabelecimento, função, seu nome, e-mail e validade no resumo, e segue o passo da tela: criar senha e Salvar e aceitar, entrar/criar conta com o e-mail do convite, ou Aceitar convite. O que sua tela mostra agora?',actions:gestao};
  }
  if(/equipe|convite|funcionario|recepcao/.test(t))return{answer:'O dono convida a equipe por nome e e-mail na gestão. A pessoa cria a conta com o e-mail convidado e o acesso libera no primeiro login.',actions:gestao};
  if(/politica de privacidade|dados coletados|finalidade dos dados|base legal|lgpd|direitos do titular|controladora|encarregado|dpo|apagar meus dados|eliminar meus dados|acessar meus dados|vendem meus dados|retencao de dados/.test(t)){
   var priv=[{label:'Privacidade',url:'https://parceiros.rotalatina.com.br/politica-de-privacidade.html'},{label:'Criar conta',url:'https://parceiros.rotalatina.com.br/criar-conta/#signup'}];
   if(/ja aceitei|meu aceite/.test(t))return{answer:'Isso eu confiro só da sua conta, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o registro também aparece em Minha conta da gestão.',actions:priv};
   if(/dados coletados|quais dados/.test(t))return{answer:'A página diz: nome completo, e-mail e telefone/WhatsApp para identificação e contato, e informações operacionais dos estabelecimentos vinculados. Não completo a lista de cabeça.',actions:priv};
   if(/finalidade|base legal|lgpd|para que usam/.test(t))return{answer:'Finalidades escritas: autenticação e segurança da conta, comunicação operacional sobre cadastros, aprovações e reservas, e obrigações legais/execução contratual na LGPD.',actions:priv};
   if(/vendem|propaganda|spam/.test(t))return{answer:'A página não fala em venda de dados nem propaganda, parceiro: as finalidades são conta segura, comunicação operacional e obrigação legal/contratual. Caso concreto, WhatsApp: '+WA,actions:priv.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/controladora|encarregado|dpo|email lgpd/.test(t))return{answer:'Na página, controladora e encarregado (DPO) ainda aparecem como pendentes de preenchimento, parceiro — não vou inventar. Caso concreto, chama no WhatsApp: '+WA,actions:priv.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/direitos do titular|acessar meus dados|corrigir meus dados|apagar meus dados|eliminar meus dados/.test(t))return{answer:'A política prevê solicitar confirmação de tratamento, acesso, correção ou eliminação pelo canal oficial, observadas retenções legais. Como o canal está pendente na tela, pedido concreto é com o humano no WhatsApp: '+WA+' Nunca manda documento ou senha no chat.',actions:priv.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/retencao|compartilham|cookie/.test(t))return{answer:'Nesta página preliminar não há prazo de retenção, lista de compartilhamento nem cookies detalhados, parceiro — não vou inventar. Caso concreto, WhatsApp: '+WA,actions:priv.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/termos de uso/.test(t))return{answer:'Política de Privacidade e Termos de Uso são documentos diferentes, parceiro: Privacidade trata dos dados, Uso é a regra do portal. Na criação da conta as caixinhas são separadas e as duas obrigatórias.',actions:priv};
   if(/compromisso/.test(t))return{answer:'A Privacidade é dos dados da pessoa na gestão, aceita na criação da conta. Termos de Compromisso são do estabelecimento, aceitos no cadastro antes de Enviar para análise. Um não substitui o outro.',actions:priv};
   return{answer:'Você está lendo a Política de Privacidade da gestão, parceiro: versão preliminar sujeita a revisão jurídica, 3 seções, sem caixinha nesta página. Aceitar é na aba Criar conta, marcando “Li e aceito a Política de Privacidade” e, separados, os Termos de Uso. Qual seção você quer que eu explique?',actions:priv};
  }
  if(/termos de uso|versao preliminar|compartilhar meu login|compartilhar minha senha|credencial intransferivel|uso nao autorizado|operadora responsavel|email juridico/.test(t)){
   var uso=[{label:'Termos de Uso',url:'https://parceiros.rotalatina.com.br/termos-de-uso.html'},{label:'Criar conta',url:'https://parceiros.rotalatina.com.br/criar-conta/#signup'}];
   if(/ja aceitei|meu aceite/.test(t))return{answer:'Isso eu confiro só da sua conta, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o registro também aparece em Minha conta da gestão.',actions:uso};
   if(/compartilhar|credencial/.test(t))return{answer:'Não compartilha, parceiro: credenciais são pessoais e intransferíveis e a senha fica em sigilo. Equipe entra por convite, cada um com a própria conta e o e-mail convidado.',actions:uso};
   if(/uso nao autorizado/.test(t))return{answer:'Troca a senha pelo Esqueci minha senha se ainda tiver o e-mail, sai dos aparelhos e avisa imediatamente pelo WhatsApp: '+WA+' Nunca manda senha no chat.',actions:uso.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/operadora|email juridico/.test(t))return{answer:'Na página, operadora responsável e contato oficial ainda aparecem como pendentes de preenchimento, parceiro — não vou inventar. Caso concreto, chama no WhatsApp: '+WA,actions:uso.concat([{label:'Chamar no WhatsApp',url:WA}])};
   if(/privacidade/.test(t))return{answer:'Termos de Uso e Política de Privacidade são documentos diferentes, parceiro: Uso é a regra do portal, Privacidade trata dos dados. Na criação da conta as caixinhas são separadas e as duas obrigatórias.',actions:uso};
   if(/compromisso/.test(t))return{answer:'Termos de Uso são da pessoa no portal, aceitos na criação da conta. Termos de Compromisso são do estabelecimento, aceitos no cadastro antes de Enviar para análise. Um não substitui o outro.',actions:uso};
   return{answer:'Você está lendo os Termos de Uso da gestão, parceiro: versão preliminar sujeita a revisão jurídica, 4 seções, sem caixinha nesta página. Aceitar é na aba Criar conta, marcando “Li e aceito os Termos de Uso” e, separada, a Política de Privacidade. Qual seção você quer que eu explique?',actions:uso};
  }
  if(/termos de compromisso|clausula|comissao|multa|nova versao dos termos|ja aceitei|meu aceite|imprimir os termos|foro dos termos|caixinha de aceite|salvar rascunho aceita/.test(t)){
   var trm=[{label:'Termos do Parceiro',url:'https://parceiros.rotalatina.com.br/termos-compromisso-parceiro/'},{label:'Cadastrar estabelecimento',url:'https://parceiros.rotalatina.com.br/cadastro-estabelecimento/'}];
   if(/ja aceitei|meu aceite/.test(t))return{answer:'Isso eu confiro só dos seus estabelecimentos, parceiro, e só com você logado na gestão. Entra na sua conta e me pergunta de novo; o status também aparece no bloco dos Termos dentro do cadastro.',actions:trm};
   if(/comissao/.test(t))return{answer:'Não há comissão da Rota Latina sobre hospedagem ou serviço nestes Termos. O devido é o das reservas/serviços mantidos, sem comissão.',actions:trm};
   if(/multa/.test(t))return{answer:'Não há multa fixa nos Termos. Erro ou má-fé pode suspender o cadastro e gerar ressarcimento do prejuízo comprovado, inclusive realocação.',actions:trm};
   if(/nova versao/.test(t))return{answer:'Alteração relevante gera nova versão e exige novo aceite antes de nova publicação ou envio. Reserva confirmada segue a versão da época da confirmação.',actions:trm};
   if(/imprimir|pdf/.test(t))return{answer:'No fim da página dos Termos, Imprimir / salvar PDF guarda só o documento. Imprimir não registra aceite.',actions:trm};
   if(/rascunho/.test(t))return{answer:'Salvar rascunho não é aceite: só guarda o cadastro incompleto. Aceite é caixinha marcada + Enviar para análise.',actions:trm};
   if(/foro/.test(t))return{answer:'Primeiro boa-fé pelos canais oficiais; sem acordo, os Termos elegem o foro de São Paulo/SP.',actions:trm};
   return{answer:'Na página dos Termos você só lê as 14 cláusulas da versão 1.1, parceiro. Aceitar é a caixinha no cadastro do estabelecimento, antes de Enviar para análise. Qual cláusula você quer que eu explique?',actions:trm};
  }
  if(/repasse|receber|quando recebo|pagamento/.test(t))return{answer:'O pagamento à pousada é feito faltando 1 dia para o evento, conforme os Termos do Parceiro.',actions:gestao};
  if(/termos|contrato|comissao|privacidade/.test(t))return{answer:'Os Termos do Parceiro ficam na gestão e o aceite é obrigatório antes de enviar para análise. Não há comissão sobre a pousada ou comércio.',actions:gestao};
  if(/obrigado|obrigada|valeu/.test(t))return{answer:'Arrr, por nada, parceiro! Se travar na gestão, chama o Lek.',actions:[]};
  return{answer:'Entendi sua pergunta, parceiro, mas não achei isso na biblioteca da gestão — não vou chutar. Me diz em qual tela você está e a frase exata que ela mostra, que eu tento de novo do seu lado.',actions:[]};
 }
 if(/^(oi+|ola+|opa+|e ai|fala lek|bom dia|boa tarde|boa noite)( lek| marujo)?$/.test(t))return{answer:context==='partner'?'Oi, parceiro! Sou o Lek. Posso te guiar no cadastro, tarifas, aprovação, equipe e check-in. O que você quer resolver primeiro?':'Oi, marujo! Sou o Lek. Posso te ajudar com pacote, hospedagem, pagamento ou voucher. O que você quer saber?',actions:pac};
 if(/onde clico|o que faco aqui|to perdido|estou perdido|nessa tela|nesta tela|nessa pagina|nesta pagina|o que tem aqui|me ajuda aqui/.test(t)){var pc0=pageContext();if(/minha-conta/.test(pc0.path))return{answer:'Você está na Minha Conta, marujo. Use as abas para Roteiro, Compras, Hospedagem, Participantes, Vouchers, Mensagens, Ficha e Perfil. Me diz o que quer achar que eu te levo pela mão.',actions:conta};if(/resumo/.test(pc0.path))return{answer:'Você está no resumo. Confira pacote, hospedagem, adicionais, participantes, embarque e pagamento; só pague quando o total estiver certo.',actions:pac};if(/adicionais/.test(pc0.path))return{answer:'Você está nos adicionais, etapa 3 de 4: tudo opcional, pode avançar sem nenhum para o resumo.',actions:pac};if(/pousada/.test(pc0.path))return{answer:'Você está na página da pousada: privativo escolhe o quarto no card, coletivo escolhe a pousada no cartão de tarifa. Depois avance e confira o total.',actions:pac};if(/hospedagem/.test(pc0.path))return{answer:'Aqui você escolhe coletivo ou privativo; no coletivo, feminino, masculino ou misto. Depois toque numa pousada para ver quartos e vagas.',actions:pac};if(/vendas-bc-2027/.test(pc0.path))return{answer:'Você está nos pacotes: compare Experience, Confort, Essencial e Monte e toque no pacote para seguir. Quer o mais completo, o meio-termo ou montar do seu jeito?',actions:pac};if(/galeria-bc/.test(pc0.path))return{answer:'Você está na galeria: filtre edição e dia, toque numa foto para ampliar e use Ver mais momentos para carregar mais.',actions:[{label:'Ver galeria',url:'https://rotalatina.com.br/galeria-bc.html'}]};if(/termos/.test(pc0.path))return{answer:'Você está nos Termos: página de leitura. Me diz o tema — cancelamento, bagagem, idade, quórum — que eu explico simples.',actions:[{label:'Ler os termos',url:'https://rotalatina.com.br/termos.html'}]};if(/(^|\/)bc\.html$/.test(pc0.path))return{answer:'Você está na página da próxima edição: vivência, fotos de momentos e depoimentos; preço e compra ficam em Escolher meu pacote.',actions:[{label:'Ver Bachatas do Caribe',url:'https://rotalatina.com.br/bc.html'}].concat(pac)};return{answer:'Você está na página inicial: no topo ficam menu, rádio e Minha Conta; o botão amarelo leva ao evento e rolando tem essência, galeria e depoimentos. O que você quer fazer?',actions:[{label:'Ver Bachatas do Caribe',url:'https://rotalatina.com.br/bc.html'}].concat(pac)};}
 if(/gestao de parceiros|painel do parceiro|caixa de entrada|meus estabelecimentos|minha pousada ja tem reserva|reservas da minha pousada/.test(t))return{answer:'Isso fica na gestão de parceiros, marujo, e o Lek do site dos clientes não entra lá. Aqui eu te ajudo com pacotes, hospedagem, pagamento, voucher e Minha Conta.',actions:pac};
 if(/garantir acesso prioritario|tres dimensoes|quem viveu conta|professor de 2027|dj de 2027|quando e o bachatas|quando e o evento|escuna privativa/.test(t)){
  if(/professor|dj de 2027/.test(t))return{answer:'Os nomes dessa página são de depoimentos de edições passadas, marujo — não é escalação de 2027. Professor e DJ da próxima edição ainda não foram colocados nas páginas do site; esse tesouro deve ser revelado mais perto do evento.',actions:[{label:'Ver depoimentos',url:'https://rotalatina.com.br/bc.html#depoimentos'}]};
  return{answer:'O Bachatas do Caribe 2027 é de 14 a 16 de maio de 2027, em Araçatiba, Ilha Grande. A página da próxima edição mostra a vivência, as fotos de momentos e os depoimentos; preço e pacotes ficam em Escolher meu pacote.',actions:[{label:'Ver Bachatas do Caribe',url:'https://rotalatina.com.br/bc.html'}].concat(pac)};
 }
 if(/o que tem aqui|onde compro aqui|cade o preco|nao tem preco|conhecer o bachatas|conhecer a proxima edicao|nossa essencia|explorar album|album completo|815 fotos|cursor escuna|barquinho no mouse|escuna no mouse|video sem som|dono de hospedagem|negocio turistico|o que e esse site|pagina inicial/.test(t)){
  var onHomeLocal=!/vendas-bc-2027|painel-admin/.test(location.pathname)&&/(^|\/)(index\.html)?$/.test(location.pathname)&&!/(bc|galeria-bc|termos)\.html$/.test(location.pathname);
  if(/onde compro|cade o preco|nao tem preco/.test(t))return{answer:'Compra é pelo menu Bachatas do Caribe → Escolher meu pacote, marujo. No celular: menu do topo → 02 Bachatas do Caribe → Escolher meu pacote.',actions:pac};
  if(/cursor|barquinho|escuna no mouse/.test(t))return{answer:'Não é vírus, marujo: é o cursor escuna de enfeite das páginas principais, só no computador. Não baixa nada e não aparece na compra nem na Minha Conta.',actions:[{label:'Ir para o início',url:'https://rotalatina.com.br/'}]};
  if(/album|815 fotos|600 fotos/.test(t))return{answer:'É a galeria da página inicial com as edições 2024 a 2026; são 815 momentos no álbum completo. Toca em Explorar álbum completo para ver tudo.',actions:[{label:'Ver galeria',url:'https://rotalatina.com.br/galeria-bc.html'}]};
  if(/dono de hospedagem|negocio turistico/.test(t))return{answer:'Essa parte é para dono de hospedagem ou negócio turístico: o botão Conhecer a Rota Latina Media abre audiovisual com drone e posicionamento em outra aba. Não é compra de pacote nem cadastro de parceiro do evento; parceria no evento é com o humano no WhatsApp: '+WA,actions:[{label:'Rota Latina Media',url:'https://media.rotalatina.com.br/home.html'},{label:'Chamar no WhatsApp',url:WA}]};
  if(/video sem som/.test(t))return{answer:'Vídeo de abertura do site é sem som mesmo, marujo — só imagem do clima da ilha. Som é a rádio: play no topo no computador, ou menu → Rádio Ao Vivo no celular.',actions:[{label:'Abrir o site e ouvir',url:'https://rotalatina.com.br/'}]};
  if(onHomeLocal)return{answer:'Você está na página inicial, marujo. No topo ficam menu, rádio e Minha Conta; o botão amarelo Conhecer o Bachatas do Caribe leva ao evento; rolando tem Nossa essência, o cartão do evento, a galeria das edições, depoimentos e a parte de donos de hospedagem. O que você quer fazer?',actions:[{label:'Ver Bachatas do Caribe',url:'https://rotalatina.com.br/bc.html'}].concat(pac)};
 }
 if(/(escuna|barco)/.test(t)&&/(onde|vai para|destino|parada|lagoa|mergulho|nadar|banheiro|musica|dj)/.test(t))return{answer:'A escuna de domingo do Bachatas 2027 para para mergulho na Lagoa Verde, marujo — nas edições passadas a parada era a Lagoa Azul. Tem banheiro a bordo e DJ tocando salsa, bachata, forró e axé o tempo todo, com o Jack Sparrow na diversão. Cerveja pode levar, só em lata ou plástico — vidro é proibido e cooler está liberado. Comida de fora não pode levar.',actions:pac};
 if(/crianca|menor de idade|levar meu filho|levar minha filha/.test(t))return{answer:'Zero criança e zero pet, marujo: a dinâmica do evento não permite, e os Termos restringem a participação a quem tem 18 anos completos até o embarque. E se chover, os locais do evento são cobertos.',actions:pac};
 if(/chuva|chover|se chover|tempo ruim|temporal/.test(t))return{answer:'Se chover, os locais do evento são cobertos, marujo — a festa não depende de céu aberto.',actions:pac};
 if(/transferir|passar meu ingresso|outra pessoa no meu lugar/.test(t))return{answer:'Pode transferir o ingresso, marujo, pelo procedimento oficial que atualiza os dados e mantém o registro — não é só mandar print ou código para a outra pessoa. Chama o humano para fazer: '+WA,actions:[{label:'Chamar no WhatsApp',url:WA}]};
 if(/flexboat/.test(t)&&/(mala|bagagem|mochila|perdi|perder|atrasado|horario|que horas)/.test(t))return{answer:'No flexboat é só mala de mão e uma mochila, marujo. O embarque é às 10h da sexta em Angra — perdeu o horário, já era, não tem próximo garantido. Chega com folga.',actions:pac};
 if(/(water bike|caiaque)/.test(t)&&/(nadar|colete|dupla|tempo|duracao|quantas vezes)/.test(t))return{answer:'Não precisa saber nadar, marujo: tem colete. São 30 minutos, uma vez só, e pode ir em dupla.',actions:pac};
 if(/vegano|vegana|vegetariano|vegetariana/.test(t))return{answer:'Opção vegana não temos, marujo — e bebida nas refeições é à parte.',actions:pac};
 if(/(sem par|sem parceiro|sem parceira|nao tenho par|rodizio)/.test(t))return{answer:'Pode ir sem par, marujo: nas aulas fazemos rodízio para todo mundo dançar com todo mundo. Para o baile, leva sapato: os temas ainda não foram decididos, mas serão locais onde é melhor dançar de sapato.',actions:pac};
 if(/bebida|bebidas|cerveja|vinho|cooler|caipirinha/.test(t)){
  if(/incluida|incluido|inclusa|incluso|vem no pacote/.test(t))return{answer:'Bebida não está incluída por padrão, marujo — os Termos deixam refeição avulsa e bebida fora, salvo plano completo de alimentação dito expressamente no pacote.',actions:[{label:'Ler os termos',url:'https://rotalatina.com.br/termos.html'}]};
  if(/escuna|barco/.test(t))return{answer:'Na escuna pode, marujo: cerveja só em lata ou plástico, vidro é proibido e cooler está liberado. Comida de fora não pode levar.',actions:pac};
  if(/baile|festa/.test(t))return{answer:'No baile não pode levar bebida, marujo — o local já vende lá dentro.',actions:pac};
  return{answer:'Depende de onde, marujo: na escuna pode cerveja em lata ou plástico, com cooler liberado e vidro proibido; no baile não pode, o local vende. Você está pensando em levar para onde: escuna, baile ou pousada?',actions:[]};
 }
 if(/dinheiro vivo|em especie|aceita cartao|aceita pix|cartao na ilha|pix na ilha|maquininha|caixa eletronico|sacar dinheiro/.test(t))return{answer:'Aceita cartão na ilha, marujo. O sinal pega muito bem em Araçatiba e tem Wi-Fi. Tem mercearias, mas não tem farmácia: leva sua farmacinha particular.',actions:pac};
 if(/sinal de celular|pega sinal|tem sinal|internet la|tem internet|wifi|wi fi|pega celular|operadora/.test(t))return{answer:'O sinal pega muito bem em Araçatiba, marujo, e tem Wi-Fi. Dá para se comunicar sem virar náufrago digital.',actions:pac};
 if(/que roupa|roupa pro baile|roupa para o baile|roupa da festa|dress code|sapato|descalco|descalca|salto|tenis pra dancar|tenis para dancar|tema da festa|temas das festas/.test(t))return{answer:'Os temas das festas ainda não foram decididos, marujo. O que já dá para adiantar: serão locais onde é melhor dançar de sapato.',actions:pac};
 if(/toalha|lencol|roupa de cama|travesseiro|cobertor|kit de quarto/.test(t))return{answer:'O kit de quarto depende de cada hospedagem, marujo — a maioria tem toalha, cobertor e o que precisa; olha a descrição da pousada que você escolher. A entrada também depende do check-in de cada pousada; o recomendado do evento é a partir das 11h da sexta.',actions:pac};
 if(/cachorro|gato|\bpet\b|meu animal/.test(t))return{answer:'Zero pet, marujo: a dinâmica do evento não permite levar animal. Criança também não pode, pela mesma dinâmica.',actions:pac};
 if(/farmacia|mercado perto|tem mercado|padaria|mercearia|posto de saude|hospital perto|remedio/.test(t))return{answer:'Em Araçatiba tem mercearias, marujo, mas não tem farmácia — leva sua farmacinha particular com o que você usa.',actions:pac};
 if(/trocar de pacote|troca de pacote|mudar de pacote|upgrade de pacote|trocar meu pacote/.test(t))return{answer:'Depende do momento, marujo. Se você ainda está escolhendo, voltar e trocar de pacote zera as escolhas da tentativa e você monta de novo. Se já comprou, essa troca não está descrita nas páginas do site e eu não vou prometer. Você já comprou ou ainda está escolhendo?',actions:[]};
 if(/comprei errado|compra errada|errei a compra|errei no pedido|comprei e me arrependi/.test(t))return{answer:'Calma, marujo, vamos resolver. Cancelamento e arrependimento seguem os Termos, com direito de arrependimento de 7 dias nas compras pela internet conforme a lei. Me conta o que saiu errado — pacote, nome de quem vai ou pagamento — que eu te digo o caminho certo.',actions:[{label:'Ler os termos',url:'https://rotalatina.com.br/termos.html'}]};
 if(/amigo quer ir|amiga quer ir|quer ir tambem|levar um amigo|levar uma amiga|mais uma pessoa quer/.test(t))return{answer:'Pode trazer, marujo: cada pessoa compra o próprio pacote, e vocês escolhem a hospedagem juntos no fluxo. Se você já comprou quarto privativo com vaga sobrando, cadastra o acompanhante em Minha Conta → Hospedagem com nome, celular e e-mail. Vocês vão dividir o quarto ou cada um no seu?',actions:pac};
 if(/chegar um dia antes|chegar antes do evento|um dia antes|noite extra|dormir um dia a mais|ficar um dia a mais/.test(t))return{answer:'A hospedagem do evento é de 14 a 16 de maio, marujo, com check-in recomendado a partir das 11h da sexta. Noite extra antes ou depois não está publicada nas páginas do site — não vou prometer vaga nem preço. Você quer chegar na quinta ou ficar até a segunda?',actions:[]};
 if(/guardar a mala|guardar mala|guarda volume|onde deixo a mala|deixar a mala/.test(t))return{answer:'Guardar mala fora do horário do quarto não está descrito nas páginas do site, marujo. O que está publicado: check-in a partir das 11h da sexta e check-out até as 16h do domingo. Você precisa guardar antes de entrar ou depois de sair?',actions:[]};
 if(/(onibus|embarque|flexboat|guarulhos|barra funda|novotel|azenha)/.test(t)&&/(onde|sai|saida|horario|que horas|ponto|local|pega|embarca|mapa|endereco|banheiro|comida|trocar|trajeto|caminho)/.test(t))return{answer:'Ônibus semi-leito com banheiro, marujo. Pode levar sua comida, mas não servem comida a bordo. Em SP, Guarulhos embarca na garagem da Azenha Turismo e o ônibus sai às 22h da quinta 13/mai — chegou depois das 22h, perdeu ali e só embarca na Barra Funda, às 23h30, com parada no Graal no caminho. No Rio, sai sexta 14/mai às 06h00 em frente ao Novotel Porto Atlântico. Dá para trocar o ponto de embarque e também embarcar no trajeto para Angra, avisando antes e em local seguro para o ônibus parar — vale para SP e para o RJ. Destino direto ao píer de Angra dos Reis, e de lá o flexboat atravessa para Araçatiba. Quer o mapa de qual ponto: Guarulhos, Barra Funda ou Rio?',actions:[{label:'Mapa Guarulhos (Azenha)',url:'https://www.google.com/maps/search/?api=1&query=Azenha+Turismo+Guarulhos+SP'},{label:'Mapa Barra Funda',url:'https://www.google.com/maps/search/?api=1&query=Barra+Funda+Sao+Paulo+SP'},{label:'Mapa Rio (Novotel)',url:'https://www.google.com/maps/search/?api=1&query=Novotel+RJ+Porto+Atlantico'}]};
 if(/onde eu desco|onde desco|desce onde|onde o onibus para|onibus vai ate onde/.test(t))return{answer:'O ônibus não te deixa na porta da pousada, marujo: o caminho é ônibus até a travessia e depois flexboat para Araçatiba, na Ilha Grande. Na compra você escolhe embarcar em São Paulo ou no Rio de Janeiro. Quer que eu te mostre os pacotes com transporte incluso?',actions:pac};
 if(/pagar so metade|pagar metade|metade agora|entrada e o resto|pagar uma parte/.test(t))return{answer:'Dá para não pagar tudo de uma vez, marujo: no resumo você escolhe Pix parcelado, com quitação até 11/05/2027, ou cartão em até 12x. O site mostra cada parcela antes de você confirmar, e nada fica registrado antes de o pagamento ser confirmado. Quer abrir os pacotes e simular?',actions:pac};
 if(/comida de fora|levar comida|trazer comida|marmita|lanche pra escuna|lanche para a escuna|comida no onibus/.test(t))return{answer:'Depende de onde, marujo: no ônibus pode levar sua comida, mas não servem comida a bordo. Na escuna não pode levar comida de fora. E nas refeições do evento, bebida é à parte e opção vegana não temos.',actions:pac};
 var bringM=t.match(/(?:posso|da pra|pode) (?:levar|trazer) (?:a |o |minha |meu |uma |um )?([a-z ]{3,40})/);
 if(bringM&&!/amigo|amiga|namorada|namorado|esposa|marido|filho|filha|crianca/.test(t)){var itemB=bringM[1].trim().replace(/ (pra|para|pro|na|no|em) .*$/,'').trim();if(itemB&&itemB.split(/\s+/).length<=4)return{answer:'Boa pergunta. Procurei nas páginas do site e levar '+itemB+' não está descrito por lá — não vou chutar uma regra que não foi publicada. Você está pensando em usar onde: escuna, baile ou pousada?',actions:[]};}
 if(/radio|musica|ritmo|estacao|sintonizador|ouvir|escutar/.test(t))return{answer:'Tem rádio no topo das páginas principais, marujo. No computador, aperte o play ao lado da estação e toque em Ritmos para trocar entre Bachata, Reggaeton, Bachata Fusion, Samba, Pagode, Merengue, Salsa, Sertanejo e Vanera ou Forró eletrônico. No celular, abra o menu do topo e toque em Rádio Ao Vivo.',actions:[{label:'Abrir o site e ouvir',url:'https://rotalatina.com.br/'}]};
 if(/menu|navegar|pagina inicial|o que tem no site|mapa do site/.test(t))return{answer:'No topo ficam Início, Bachatas do Caribe e Minha Conta. Dentro de Bachatas do Caribe: Próxima Edição, Galeria de Edições, Depoimentos, Escolher meu pacote e Termos. No celular, tudo mora no menu do topo, junto com a Rádio Ao Vivo.',actions:[{label:'Ir para o início',url:'https://rotalatina.com.br/'}]};
 if(/depoimento|quem ja foi|quem viveu/.test(t))return{answer:'Os depoimentos em vídeo ficam na página Bachatas do Caribe, na parte Quem Viveu Conta Como Foi.',actions:[{label:'Ver depoimentos',url:'https://rotalatina.com.br/bc.html#depoimentos'}]};
 if(/instagram|youtube|rede social|canal oficial|playlist/.test(t))return{answer:'Os canais oficiais são Instagram @rotalatina_ e YouTube @RotaLatina. Eles ficam no menu e no rodapé do site.',actions:[{label:'Instagram',url:'https://www.instagram.com/rotalatina_/'},{label:'YouTube',url:'https://www.youtube.com/@RotaLatina'}]};
 if(/galeria|foto|video|edicoes anteriores/.test(t))return{answer:'A Galeria de Edições mostra fotos, vídeos e momentos das edições em Ilha Grande, dentro de Bachatas do Caribe no menu.',actions:[{label:'Ver galeria',url:'https://rotalatina.com.br/galeria-bc.html'}]};
 if(/media|drone|audiovisual|dono de hospedagem/.test(t))return{answer:'Para audiovisual, drone e posicionamento de hospedagens, o caminho é a Rota Latina Media — no menu do celular aparece como Donos de Hospedagens.',actions:[{label:'Rota Latina Media',url:'https://media.rotalatina.com.br/home.html'}]};
 if(/tudo bem|como vai|como voce esta/.test(t))return{answer:'Tudo certo por aqui, marujo — penas no lugar e mapa aberto. E você: quer ajuda para escolher pacote, hospedagem ou pagamento?',actions:pac};
 var pkgFacts={experience:{name:'Experience',price:'R$ 1.966',inc:'hospedagem, ônibus ida e volta e flexboat, almoço e jantar, aulas, os dois bailes, escuna e water bike ou caiaque',miss:''},confort:{name:'Confort',price:'R$ 1.571',inc:'hospedagem, ônibus ida e volta e flexboat, aulas, os dois bailes e escuna',miss:'almoço e jantar não estão inclusos'},essencial:{name:'Essencial',price:'R$ 1.185',inc:'ônibus ida e volta e flexboat, aulas, os dois bailes e escuna',miss:'hospedagem não está inclusa — dá para acrescentar no fluxo ou cuidar da sua'},monte:{name:'Monte seu pacote',price:'a partir de R$ 650',inc:'aulas e os dois bailes',miss:'hospedagem e transporte não estão inclusos na base — você acrescenta só o que quiser'}};
 var pkgNamed=(t.match(/experience|confort|essencial|monte/)||[])[0]||'';
 var pkgConfused=/como assim|nao vem|nao tem|nao inclui|sem hospedagem|sem transporte|se vira por fora|por fora/.test(t);
 var pkgIncludes=/inclui|incluso|inclusa|vem com|tem hospedagem|tem transporte|tem onibus|o que entra|o que vem/.test(t);
 if(/mais completo/.test(t)&&/quanto|custa|preco|valor|qual|pacote/.test(t))return{answer:'O mais completo é o Experience: R$ 1.966 por pessoa. E sim, ele já vem com hospedagem, ônibus ida e volta e flexboat, além de almoço e jantar, aulas, os dois bailes, escuna e water bike ou caiaque. Quer abrir ele e ver com calma?',actions:pac};
 if(/mais barato|mais em conta/.test(t)&&/quanto|custa|preco|valor|qual|pacote/.test(t))return{answer:'O mais barato é o Monte seu pacote, a partir de R$ 650 por pessoa. Na base ele tem aulas e os dois bailes; hospedagem e transporte você acrescenta só se quiser. Quer montar do seu jeito ou prefere algo já organizado?',actions:pac};
 var pkgHist=history.map(function(m){return m.content||'';}).join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 var pkgCode=pkgNamed||((pkgConfused||pkgIncludes)?((pkgHist.match(/experience|confort|essencial|monte/)||[])[0]||''):'');
 if(pkgCode&&(pkgConfused||pkgIncludes)){var pf=pkgFacts[pkgCode];return{answer:(pkgConfused?(pf.miss?'Boa, vamos separar sem confundir: ':'Vem sim — eu que falei confuso antes, desculpa. '):'')+'No '+pf.name+' ('+pf.price+' por pessoa) já está incluso: '+pf.inc+'.'+(pf.miss?' Só atenção: '+pf.miss+'.':' Não precisa se virar por fora com hospedagem nem transporte.')+' Ficou claro agora ou quer que eu compare com outro pacote?',actions:pac};}
 if(pkgNamed&&/quanto|custa|preco|valor/.test(t)){var pf2=pkgFacts[pkgNamed];return{answer:'O '+pf2.name+' custa '+pf2.price+' por pessoa e já vem com '+pf2.inc+'.'+(pf2.miss?' Só atenção: '+pf2.miss+'.':'')+' Quer abrir os pacotes?',actions:pac};}
 if(/roteiro|programacao/.test(t))return{answer:'Sexta: check-in, almoço, aulas, jantar e baile. Sábado: aulas de manhã, almoço, tarde livre, jantar e baile. Domingo: escuna, almoço, check-out, flexboat e ônibus. Na Minha Conta, o roteiro mostra só o que você realmente comprou.',actions:conta};
 if(/pago|pagar|pagamento|pix|cartao|parcela/.test(t))return{answer:'Você escolhe no resumo: Pix à vista, Pix parcelado ou cartão. O site mostra os valores antes de pagar e nada fica registrado antes da confirmação.',actions:pac};
 if(/(quarto|pousada|hospedagem|dormir|vaga)/.test(t)&&/(quantos|quantas|disponive|sobrou|restam|tem algum|ainda tem|hoje|casal|casais|pra mim e|para mim e|eu e ela|eu e ele|so pra nos|so para nos)/.test(t))return{answer:'Entendi: você quer saber o que tem disponível de verdade'+(/casal|casais|pra mim e|para mim e|eu e ela|eu e ele|so pra nos|so para nos/.test(t)?', quarto de casal só para vocês dois':'')+'. Não consegui consultar as vagas reais neste instante — não vou inventar quantidade nem pousada. Abre a hospedagem no fluxo para ver os quartos livres, ou chama no WhatsApp: '+WA,actions:[{label:'Ver hospedagem',url:'https://rotalatina.com.br/vendas-bc-2027/hospedagem.html'},{label:'Chamar no WhatsApp',url:WA}]};
 if(/hospedagem|pousada|quarto|dormir/.test(t)&&!/vaga para/.test(t))return{answer:'Experience e Confort incluem hospedagem. Essencial e Monte podem adicionar. Primeiro escolha o pacote e depois o site abre as pousadas do seu formato.',actions:pac};
 if(/voucher|codigo|ingresso/.test(t))return{answer:'Depois da compra quitada, o voucher com QR e código curto fica em Minha Conta → Vouchers.',actions:conta};
 if(/como compro|como comprar|quero comprar|me ensina a comprar|passo a passo da compra|por onde comeco a comprar|me guia na compra/.test(t))return{answer:'Vamos juntos, uma etapa por vez, marujo. Primeiro você precisa escolher um pacote: Experience R$ 1.966 tudo incluso, Confort R$ 1.571 com hospedagem e transporte sem refeições, Essencial R$ 1.185 com transporte sem hospedagem, ou Monte a partir de R$ 650 com aulas e bailes. Depois vem hospedagem, adicionais, resumo e pagamento. Qual pacote combina com você — ou quer ajuda para escolher?',actions:pac};
 if(/nao sei qual pacote|qual pacote escolher|me ajuda a escolher o pacote/.test(t))return{answer:'Eu te ajudo, marujo. Me responde: quer hospedagem inclusa ou por fora? Refeição inclusa importa? Orçamento apertado ou tudo organizado? Com isso recomendo um só: Experience R$ 1.966, Confort R$ 1.571, Essencial R$ 1.185, Monte a partir de R$ 650, por pessoa.',actions:pac};
 if(/como funciona o resumo|o que e o resumo|explica o resumo|resumo da compra/.test(t))return{answer:'O resumo é a conferência final, marujo: Pacote, Acomodação, Adicionais, Seu fim de semana dia a dia, Ônibus com embarque São Paulo ou Rio, Quem vai com nome, celular e e-mail de cada um, e o Total. Pagamento: Pix à vista sem acréscimo, Pix parcelado 2 a 6 vezes com acréscimo único de 1% até 11/05/2027, ou cartão até 12 vezes na InfinitePay. Nada registra antes de o pagamento confirmar. Quer que eu explique algum cartão?',actions:pac};
 if(/medo de pagar|e seguro pagar|tenho medo de pagar/.test(t))return{answer:'Você monta e confere tudo no resumo antes, marujo, e só no fim o site te leva com transição avisada para a tela preta da InfinitePay. Confere valor e recebedor; estranhou, não paga e chama no WhatsApp: '+WA+' Nada registra antes da confirmação. Quer que eu acompanhe etapa por etapa?',actions:pac};
 if(/quero parcelar|posso parcelar|pagar aos poucos/.test(t))return{answer:'Pix parcelado 2 a 6 vezes com acréscimo único de 1%, quitando até 11/05/2027, ou cartão até 12 vezes na InfinitePay, marujo. Você escolhe no resumo. Começamos pelo pacote?',actions:pac};
 if(/ja comprei e agora|comprei e agora|depois de pagar/.test(t))return{answer:'Com o pagamento confirmado, a compra aparece na Minha Conta: Compras, Hospedagem com pousada e código, e Vouchers com QR quando quitado, marujo.',actions:conta};
 if(/ajuda|escolher|nao sei|duvida|como funciona/.test(t)&&!/vaga|preco|valor|custa|quanto/.test(t))return{answer:'Vamos por partes, sem pressa. Você quer o pacote mais completo, o meio-termo organizado ou o mais barato para montar do seu jeito?',actions:pac};
 if(/preco|valor|custa|quanto|pacote/.test(t))return{answer:'São quatro jeitos de ir, marujo: Experience R$ 1.966, Confort R$ 1.571, Essencial R$ 1.185 e Monte a partir de R$ 650, por pessoa. Experience e Confort já vêm com hospedagem e transporte; Essencial vem com transporte, sem hospedagem; Monte é aulas e bailes e você acrescenta o resto. Quer que eu compare pelo que você faz questão de ter?',actions:pac};
 if(/pago|pagar|pagamento|pix|cartao|parcela/.test(t))return{answer:'Você escolhe no resumo: Pix à vista, Pix parcelado ou cartão. O site mostra os valores antes de pagar e nada fica registrado antes da confirmação.',actions:pac};
 if(/(pousada|quarto|hospedagem).*(vaga|para [0-9]|pra [0-9]|quatro|disponivel|cabe)|vaga para/.test(t))return{answer:'Não consegui consultar as vagas reais agora, marujo — não vou inventar disponibilidade. Abre a hospedagem no fluxo para ver pousadas e vagas, ou chama no WhatsApp: '+WA,actions:[{label:'Ver hospedagem',url:'https://rotalatina.com.br/vendas-bc-2027/hospedagem.html'},{label:'Chamar no WhatsApp',url:WA}]};
 if(/hospedagem|pousada|quarto|dormir/.test(t))return{answer:'Experience e Confort incluem hospedagem. Essencial e Monte podem adicionar. Primeiro escolha o pacote e depois o site abre as pousadas do seu formato.',actions:pac};
 if(/voucher|codigo|ingresso|conta/.test(t))return{answer:'Depois da compra quitada, o voucher com QR e código curto fica em Minha Conta → Vouchers.',actions:conta};
 if(/obrigado|obrigada|valeu/.test(t))return{answer:'Arrr, por nada, marujo! Se travar em qualquer tela, chama o Lek.',actions:[]};
 return{answer:'Entendi sua pergunta, marujo. Procurei nas páginas do site e isso ainda não foi publicado por lá — não vou chutar uma resposta. Me conta um detalhe a mais do seu caso, do seu jeito, que eu tento de novo.',actions:[]};
}

function pageContext(){
 var q=new URLSearchParams(location.search||'');
 var active=document.querySelector('[data-tab][aria-selected="true"],[data-tab].is-active');var viewPanel=document.querySelector('[data-view-panel]:not([hidden])');
 var st={};try{st=(window.BC_SALE_STATE&&window.BC_SALE_STATE.getState&&window.BC_SALE_STATE.getState())||{};}catch(e){}
 var addons=Array.isArray(st.addons)?st.addons:[];
 return {
  path:location.pathname,
  title:document.title,
  tab:active?active.getAttribute('data-tab'):'',view:viewPanel?viewPanel.getAttribute('data-view-panel'):'',sessionActive:!!document.getElementById('gp-active-session-banner'),
  packageCode:q.get('pacote')||st.packageCode||'',
  ticketCount:Number(st.ticketCount||0)||0,
  mode:q.get('mode')||(st.lodging&&st.lodging.mode)||'',
  profile:q.get('profile')||(st.lodging&&st.lodging.profile)||'',
  innId:q.get('inn')||(st.lodging&&(st.lodging.innId||st.lodging.publicLodgingId))||'',
  establishmentId:context==='partner'?(q.get('id')||''):'' ,
  inviteState:(function(){function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('accept-loading'))return 'loading';if(vis('accept-invalid'))return 'invalid';if(vis('form-set-password'))return 'set-password';if(vis('accept-confirm-box'))return 'confirm';if(vis('accept-auth-box'))return vis('form-accept-signup')?'auth-signup':'auth-login';return '';})(),
  resetState:(function(){function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('reset-loading-box'))return 'loading';if(vis('reset-invalid-box'))return 'invalid';if(vis('reset-success-box'))return 'success';if(vis('reset-password-form'))return 'form';return '';})(),
  dashboardState:(function(){if(context!=='partner'||!/painel-parceiro\/(index\.html)?$/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('dash-loading'))return 'loading';var eye=(document.querySelector('.gp-dash-hero .gp-eyebrow')||{}).textContent||'';if(/NOVO PARCEIRO/.test(eye))return 'new';if(/VALIDADOR/.test(eye))return 'scanner';if(location.hash==='#caixa-entrada')return 'inbox';if(vis('establishments-empty')&&!vis('establishments-list'))return 'empty';return 'list';})(),
  registerState:(function(){if(context!=='partner'||!/cadastro-estabelecimento/.test(location.pathname))return '';var st=(document.getElementById('est-form-status')||{}).textContent||'';if(/Correções solicitadas/.test(st))return 'corrections';if(/Rascunho salvo/.test(st))return 'draft';if(/Cadastro incompleto/.test(st))return 'error';var h=(document.getElementById('page-heading')||{}).textContent||'';var btn=(document.getElementById('btn-submit-est')||{}).textContent||'';if(/^Editar:/.test(h)&&/Salvar alterações/.test(btn))return 'edit';return 'form';})(),
  registerType:(function(){if(context!=='partner'||!/cadastro-estabelecimento/.test(location.pathname))return '';var el=document.getElementById('est-type-select');return el?el.value:'pousada';})(),
  establishmentState:(function(){if(context!=='partner'||!/painel-parceiro\/estabelecimento/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('est-area-loading'))return 'loading';if(vis('est-area-not-found'))return 'not-found';var tab=document.querySelector('[data-tab].active,[data-tab][aria-selected="true"]');var tv=tab?tab.getAttribute('data-tab'):'';if(tv==='visao-geral')return 'visao-geral';if(tv==='hospedes-reservas'){var hv=document.querySelector('[data-hosp-view].is-active');return hv?hv.getAttribute('data-hosp-view'):'mapa';}if(tv==='checkin-checkout'){var cv=document.querySelector('[data-checkin-view].is-active');var v=cv?cv.getAttribute('data-checkin-view'):'in';return v==='out'?'checkout':v==='equipe'?'equipe':'checkin';}return '';})(),
  restaurantState:(function(){if(context!=='partner'||!/gestao-parceiros\/restaurantes/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('est-area-loading'))return 'loading';if(vis('est-area-not-found'))return 'not-found';var tab=document.querySelector('[data-tab].active,[data-tab][aria-selected="true"]');var tv=tab?tab.getAttribute('data-tab'):'';if(tv==='visao-geral')return 'visao-geral';if(tv==='validacao'){var eq=document.getElementById('panel-cadastro-equipe');if(eq&&eq.open)return 'equipe';return 'validacao';}return '';})(),
  transportState:(function(){if(context!=='partner'||!/gestao-parceiros\/transporte-maritimo/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('est-area-loading'))return 'loading';if(vis('est-area-not-found'))return 'not-found';var tab=document.querySelector('[data-tab].active,[data-tab][aria-selected="true"]');var tv=tab?tab.getAttribute('data-tab'):'';if(tv==='visao-geral')return 'visao-geral';if(tv==='validacao'){var eq=document.getElementById('panel-cadastro-equipe');if(eq&&eq.open)return 'equipe';return 'embarque';}return '';})(),
  otherState:(function(){if(context!=='partner'||!/gestao-parceiros\/outros-parceiros/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}if(vis('est-area-loading'))return 'loading';if(vis('est-area-not-found'))return 'not-found';var tab=document.querySelector('[data-tab].active,[data-tab][aria-selected="true"]');var tv=tab?tab.getAttribute('data-tab'):'';if(tv==='visao-geral')return 'visao-geral';if(tv==='validacao'){var eq=document.getElementById('panel-cadastro-equipe');if(eq&&eq.open)return 'equipe';return 'atendimentos';}return '';})(),
  accountState:(function(){if(context!=='partner'||!/painel-parceiro\/minha-conta/.test(location.pathname))return '';function vis(id){var e=document.getElementById(id);return !!(e&&!e.hidden);}var load=document.getElementById('account-loading');if(load&&!load.hidden&&/Erro ao iniciar/.test(load.textContent||''))return 'error';if(vis('account-loading'))return 'loading';if(vis('account-content'))return 'form';return '';})(),
  termsState:(context==='partner'&&/termos-compromisso-parceiro/.test(location.pathname))?'documento':'',
  usageTermsState:(context==='partner'&&/termos-de-uso/.test(location.pathname))?'documento':'',
  privacyState:(context==='partner'&&/politica-de-privacidade/.test(location.pathname))?'documento':'',
  homeState:(context!=='partner'&&!/vendas-bc-2027|painel-admin/.test(location.pathname)&&/(^|\/)(index\.html)?$/.test(location.pathname)&&!/(bc|galeria-bc|termos)\.html$/.test(location.pathname))?'home':'',
  clientState:(function(){if(context==='partner')return '';var pth=location.pathname;if(/(^|\/)bc\.html$/.test(pth))return 'bc';if(/galeria-bc\.html$/.test(pth))return 'galeria';if(/(^|\/)termos\.html$/.test(pth))return 'termos';if(/vendas-bc-2027\/(index\.html)?$/.test(pth))return 'pacotes';if(/hospedagem\.html$/.test(pth))return 'hospedagem';if(/pousada\.html$/.test(pth))return 'pousada';if(/adicionais\.html$/.test(pth))return 'adicionais';if(/resumo\.html$/.test(pth))return 'resumo';if(/minha-conta\.html$/.test(pth))return 'minha-conta';return '';})(),
  step:st.step||'',
  lodgingAddon:addons.some(function(a){return /hospedagem/.test(String(a&&(a.code||a.key||a.label||a.name)||'').toLowerCase());})
 };
}
function ask(text){
 text=String(text||'').trim();if(!text)return;
 var saidName=nameFromText(text);if(saidName){rememberName(saidName);askedName=false;refreshGreeting();}
 clearTimeout(idleTimer);clearTimeout(sceneTimer);
 add(text,'me');input.value='';input.blur();
 pendingTexts.push(text);persistChat();
 var waitEl=add('Lek está procurando no mapa...','bot',null,true);
 var job={id:++seq,text:text,wait:waitEl};
 queue.push(job);persistChat();
 processQueue();
}
function processQueue(){
 if(processing||!queue.length)return;
 processing=true;
 var job=queue.shift(),text=job.text,wait=job.wait;
 panel.classList.add('typing','think');setScene('lupa');
 function finish(answer,actions,scene,unresolved){
  setScene('digitando');
  setTimeout(function(){
   wait.remove();panel.classList.remove('think','typing');
   var finalAnswer=withName(answer);
   add(finalAnswer,'bot',actions);
   history.push({role:'user',content:text},{role:'assistant',content:finalAnswer});history=history.slice(-16);
   helpAttempts=unresolved?helpAttempts+1:0;
   var pi=pendingTexts.indexOf(text);if(pi>=0)pendingTexts.splice(pi,1);persistChat();
   processing=false;
   if(queue.length){processQueue();}
   else{interactScene(scene,5600);}
  },420);
 }
 function request(auth){
  return fetch(SUPA+'/functions/v1/jack-sparrow',{method:'POST',headers:{'Content-Type':'application/json',apikey:ANON,Authorization:'Bearer '+auth},body:JSON.stringify({message:text,context:context,history:history.slice(-8),page:pageContext(),personName:knownName(),helpAttempts:helpAttempts,seq:job.id})})
  .then(function(r){return r.json().catch(function(){return {};}).then(function(data){if(!r.ok||!data.answer)throw new Error('lek-'+r.status);return data;});});
 }
 var userToken=token();
 request(userToken||ANON)
 .catch(function(err){
  if(userToken)return request(ANON);
  throw err;
 })
 .then(function(data){
  if(data.personName)rememberName(data.personName);
  finish(data.answer,data.actions,(data.actions&&data.actions.length)?'bau':'chapeu',!!data.unresolved);
 })
 .catch(function(){
  var local=localAnswer(text);
  var unresolved=/me conta um pouquinho mais|não consegui consultar|nao consegui consultar|não vou chutar|ainda não foi publicado|não está descrito|não achei publicado/.test(local.answer);
  if(unresolved&&helpAttempts>=1){
   local.answer+=' Se preferir, chama o humano no WhatsApp: '+WA+' — e eu continuo aqui tentando contigo.';
   local.actions=(local.actions||[]).concat([{label:'Chamar no WhatsApp',url:WA}]).slice(0,3);
  }
  finish(local.answer,local.actions,'chapeu',unresolved);
 });
}
panel.querySelector('#lek-form').onsubmit=function(e){e.preventDefault();ask(input.value);};
var quickBox=panel.querySelector('#lek-quick'),quickToggle=panel.querySelector('#lek-quick-toggle');
quickToggle.onclick=function(){var open=quickBox.classList.toggle('open');quickToggle.setAttribute('aria-expanded',open?'true':'false');quickToggle.querySelector('small').textContent=open?'toque para fechar':'toque para abrir';persistChat();};
panel.querySelectorAll('#lek-quick-grid button').forEach(function(b){b.onclick=function(){quickBox.classList.remove('open');quickToggle.setAttribute('aria-expanded','false');quickToggle.querySelector('small').textContent='toque para abrir';persistChat();ask(b.textContent);};});
if(restoredDraft)input.value=restoredDraft;
if(restoredQuick){quickBox.classList.add('open');quickToggle.setAttribute('aria-expanded','true');quickToggle.querySelector('small').textContent='toque para fechar';}
if(restoredOpen)setChatOpen(true,true);
if(pendingTexts.length){
 var resume=pendingTexts.slice();pendingTexts=[];
 resume.forEach(function(t){var w=add('Lek está procurando no mapa...','bot',null,true);pendingTexts.push(t);queue.push({id:++seq,text:t,wait:w});});
 persistChat();processQueue();
}
})();
