'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const rawIndex=fs.readFileSync(path.join(root,'ediciones/indice.json'),'utf8');
const index=JSON.parse(rawIndex);
const base='https://fvidal527-boceto.github.io/panorama-chile/';
const netlify='https://panoramachile.netlify.app/';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
const targets=[
 {name:'GitHub Pages portada',url:base,required:['PANORAMA','Nueva edición disponible:']},
 {name:'GitHub Pages índice',url:base+'ediciones/indice.json',expectedHash:hash(rawIndex)},
 ...['matinal','vespertina'].flatMap(type=>{
  const item=index.latest[type];
  if(!item)return [];
  const expectedHash=hash(fs.readFileSync(path.join(root,item.url),'utf8'));
  return [{name:'GitHub Pages '+type+' histórico',url:base+item.url,expectedHash},
          {name:'GitHub Pages '+type+' alias',url:base+'ediciones/actual/'+type+'.html',expectedHash}];
 }),
 {name:'Netlify puente',url:netlify,required:['PANORAMA',base]}
];
function verifyText(target,body){
 if(target.expectedHash&&hash(body)!==target.expectedHash)return {ok:false,why:'SHA-256 público distinto al repositorio (índice o archivo anterior/inconsistente)'};
 if(target.required&&!target.required.every(w=>body.includes(w)))return {ok:false,why:'contenido esperado ausente'};
 return {ok:true,why:'contenido verificado'};
}
async function tryGet(target,attempt){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),16000);
 try{
  const u=new URL(target.url);u.searchParams.set('ver',index.updated_at);u.searchParams.set('check',Date.now()+'-'+attempt);
  const res=await fetch(u,{signal:controller.signal,redirect:'follow',cache:'no-store',headers:{'User-Agent':'PANORAMA-publication-check/2.0','Cache-Control':'no-cache'}});
  if(!res.ok)return {ok:false,why:'HTTP '+res.status};
  const html=await res.text(),result=verifyText(target,html);
  return {ok:result.ok,why:'HTTP '+res.status+', '+result.why+', '+html.length+' caracteres'};
 }catch(e){return {ok:false,why:String(e.message||e)}}finally{clearTimeout(timer)}
}
async function checkRendered(){
 const where=process.env.RUNNER_TEMP||'/tmp';
 const {chromium}=require(path.join(where,'panorama-visual','node_modules','playwright-core'));
 let chrome=process.env.CHROME_BIN||'';
 if(!chrome)for(const bin of ['google-chrome','google-chrome-stable','chromium','chromium-browser']){
  try{chrome=execFileSync('which',[bin],{encoding:'utf8'}).trim();if(chrome)break;}catch{}
 }
 if(!chrome)throw Error('No hay Chrome/Chromium para comprobar la portada pública.');
 const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const expected=Object.values(index.latest).filter(Boolean).sort((a,b)=>b.fecha.localeCompare(a.fecha)||(a.tipo===b.tipo?0:a.tipo==='vespertina'?-1:1))[0];
 const expectedPath=new URL(expected.url,base).pathname;
 try{
  for(const target of [{name:'GitHub Pages',url:base,embedded:false},{name:'Netlify',url:netlify,embedded:true}]){
   const page=await browser.newPage({viewport:{width:1280,height:850}});
   try{
    await page.goto(target.url+'?check='+Date.now(),{waitUntil:'domcontentloaded',timeout:25000});
    const surface=target.embedded?page.frameLocator('iframe').first():page;
    for(const [type,id] of [['matinal','matmeta'],['vespertina','vesmeta']]){
     const item=index.latest[type];if(item){const label=surface.locator('#'+id).filter({hasText:item.titulo});await label.waitFor({timeout:20000});if((await label.innerText()).trim()!==item.titulo)throw Error(target.name+': fecha incorrecta en '+type);}
    }
    const title=surface.locator('#reading-title').filter({hasText:expected.titulo});await title.waitFor({timeout:20000});if((await title.innerText()).trim()!==expected.titulo)throw Error(target.name+': título activo incorrecto');
    const src=await surface.locator('#reader').getAttribute('src');
    if(!src||new URL(src,base).pathname!==expectedPath)throw Error(target.name+': lector apunta a '+src+' y no a '+expectedPath);
    const reader=surface.frameLocator('#reader');
    await reader.locator('h1').filter({hasText:'PANORAMA'}).waitFor({timeout:20000});
    const rendered=await reader.locator('body').innerText({timeout:10000});
    const [y,m,d]=expected.fecha.split('-').map(Number);
    const date=d+' de '+['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][m-1]+' de '+y;
    if(!rendered.includes(date))throw Error(target.name+': fecha del diario renderizado no corresponde a '+date);
    console.log(target.name+': la portada y el lector muestran '+expected.titulo);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
async function main(){
 let pending=[...targets];
 for(let attempt=1;attempt<=9;attempt++){
  const results=await Promise.all(pending.map(async t=>({t,got:await tryGet(t,attempt)})));
  for(const {t,got} of results)console.log('Intento '+attempt+' '+t.name+' '+got.why);
  pending=results.filter(x=>!x.got.ok).map(x=>x.t);
  if(!pending.length)break;
  if(attempt<9)await pause(18000);
 }
 if(pending.length)throw Error('No se pudo comprobar disponibilidad pública actualizada de: '+pending.map(x=>x.name).join(', '));
 let last;
 for(let attempt=1;attempt<=3;attempt++){
  try{await checkRendered();last=null;break;}catch(e){last=e;console.warn('Comprobación de lector '+attempt+': '+e.message);if(attempt<3)await pause(10000);}
 }
 if(last)throw last;
 console.log('PUBLICACION PUBLICA COMPROBADA: índice, histórico, alias y lector actualizado en GitHub Pages y Netlify.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={hash,verifyText,tryGet,targets};
