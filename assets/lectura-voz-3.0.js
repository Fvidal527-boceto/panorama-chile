(function(){
 const engine=window.speechSynthesis, supported=!!(engine&&window.SpeechSynthesisUtterance);
 const panel=document.querySelector('#player'), select=document.querySelector('#voice-select'), speed=document.querySelector('#voice-rate'), title=document.querySelector('#player-title'), status=document.querySelector('#player-status'), play=document.querySelector('#play-current'), pause=document.querySelector('#pause-current'), stop=document.querySelector('#stop-current');
 let voices=[], active=null, running=false, paused=false, version=0, queue=[], i=0;
 function refresh(){
   if(!supported){select.innerHTML='<option>Voz no disponible</option>';return;}
   const old=select.value;voices=engine.getVoices().filter(v=>/^es(?:[-_]|$)/i.test(v.lang));
   voices.sort((a,b)=>rank(b)-rank(a));select.textContent='';
   const opt=document.createElement('option');opt.value='auto';opt.textContent='Automática · mejor disponible';select.append(opt);
   voices.forEach(v=>{const o=document.createElement('option');o.value=v.voiceURI;o.textContent=v.name+' · '+v.lang;select.append(o);});
   if([...select.options].some(o=>o.value===old))select.value=old;
   if(!voices.length&&!running)status.textContent='El sistema puede cargar las voces al comenzar.';
 }
 function rank(v){return (/natural|enhanced|premium|neural|mejorada|siri/i.test(v.name)?100:0)+(/^es[-_]CL$/i.test(v.lang)?30:/^es[-_](MX|AR|US|CO)/i.test(v.lang)?20:0)+(v.localService?10:0)}
 function setState(t){status.textContent=t;pause.disabled=!running;stop.disabled=!running;pause.textContent=paused?'Continuar':'Pausar';play.textContent=running?'Reiniciar':'Escuchar';}
 function cancel(){version++;running=false;paused=false;if(supported)engine.cancel();setState('Lectura detenida');}
 function parts(article){if(!article)return ['PANORAMA. Información y contexto. Esta es una prueba de lectura con una voz en español. Puedes ajustar la velocidad y elegir otra voz disponible en tu dispositivo.'];return [article.querySelector('h3,h2').textContent,article.querySelector('.standfirst')?.textContent,...Array.from(article.querySelectorAll('.body-copy p')).map(p=>p.textContent),article.querySelector('.why p')?.textContent].filter(Boolean).map(t=>t.trim().replace(/\s+/g,' '));}
 function speakNext(token){
  if(token!==version||!running)return;
  const v=voices.find(x=>x.voiceURI===select.value)||voices[0];let complete=0;
  for(let n=0;n<queue.length;n++){
    const q=queue[n].replace(/\s+/g,' ').trim();const spoken=/[.!?…]$/.test(q)?q:q+'.';
    const u=new SpeechSynthesisUtterance(spoken);u.lang=v?.lang||'es-CL';if(v)u.voice=v;
    u.rate=Math.max(.66,Number(speed.value)-(active&&n<2?0.04:0));u.pitch=1;
    u.onstart=()=>{if(token===version&&!paused)setState('Leyendo · '+(v?.name||'voz del sistema'));};
    u.onend=()=>{if(token===version&&++complete===queue.length){running=false;paused=false;setState('Lectura finalizada');}};
    u.onerror=e=>{if(token===version){version++;engine.cancel();running=false;paused=false;setState('No se pudo iniciar la voz: '+(e.error==='not-allowed'?'abre la edición en Safari o Chrome.':'prueba otra voz del dispositivo.'));}};
    engine.speak(u);
  }
 }
 function start(article){
   panel.hidden=false;cancel();active=article;title.textContent=article?article.querySelector('h3,h2').textContent:'Prueba de voz';if(!supported){setState('Este navegador no permite lectura por voz.');return;}refresh();queue=parts(article);i=0;running=true;setState('Preparando lectura…');engine.resume();speakNext(version);
 }
 document.querySelectorAll('[data-listen]').forEach(b=>b.addEventListener('click',()=>start(document.getElementById(b.dataset.listen))));
 document.querySelector('#open-voice').addEventListener('click',()=>{panel.hidden=!panel.hidden;if(!panel.hidden){refresh();select.focus();}});
 document.querySelector('#close-player').addEventListener('click',()=>{cancel();panel.hidden=true;});
 play.addEventListener('click',()=>start(active));pause.addEventListener('click',()=>{if(!running)return;if(paused){engine.resume();paused=false;setState('Leyendo');}else{engine.pause();paused=true;setState('Pausado');}});
 stop.addEventListener('click',cancel);document.querySelector('#sample-voice').addEventListener('click',()=>start(null));speed.addEventListener('input',()=>{document.querySelector('#rate-value').textContent=Number(speed.value).toFixed(2)+'×';});
 if(supported){refresh();engine.addEventListener('voiceschanged',refresh);window.addEventListener('pagehide',()=>engine.cancel());}else{play.disabled=true;document.querySelector('#sample-voice').disabled=true;setState('No hay lector de voz en este navegador.');}
 let font=17;document.querySelector('#font-size').addEventListener('click',()=>{font=font===17?20:font===20?22:17;document.documentElement.style.setProperty('--body-size',font+'px');document.querySelector('#font-size').textContent='Texto '+(font===17?'normal':font===20?'grande':'mayor');});
 window.addEventListener('scroll',()=>{let h=document.documentElement.scrollHeight-innerHeight;document.querySelector('.progress').style.width=(h>0?scrollY/h*100:0)+'%';},{passive:true});
})();
