const BASE="/caderno/";
const CASCA='caderno-casca-3',PAGINA='caderno-pagina',meu=n=>n.startsWith('caderno-')||n==='casca-1'||n==='pagina';
const FIXOS=[BASE+'manifest.webmanifest',BASE+'icones/icone-192.png',
  ...['mynerve-latin','mynerve-latin-ext','patrick-hand-latin','patrick-hand-latin-ext','sue-ellen-francisco-latin','sue-ellen-francisco-extra'].map(f=>`${BASE}fontes/${f}.woff2`)];
const versao=t=>+(t.match(/<meta name="versao" content="(\d+)">/)?.[1]||0),inteira=t=>t.includes('<!--fim-do-caderno-->');
const nota=t=>{const m=t.match(/<meta name="novidade" content="([^"]*)">/);return m?m[1].replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&amp;/g,'&'):''};
const resposta=t=>new Response(t,{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"base-uri 'none'; object-src 'none'; frame-ancestors 'none'"}});

self.addEventListener('install',e=>e.waitUntil((async()=>{
  await(await caches.open(CASCA)).addAll(FIXOS.map(u=>new Request(u,{cache:'no-cache'})));
  const p=await caches.open(PAGINA);
  if(!await p.match(BASE)){const t=await(await fetch(BASE,{cache:'reload'})).text();if(inteira(t))await p.put(BASE,resposta(t))}
  await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const n of await caches.keys())if(meu(n)&&n!==CASCA&&n!==PAGINA)await caches.delete(n);await clients.claim()})()));

let indo=null;
const conferir=()=>indo??=(async()=>{
  try{
    const p=await caches.open(PAGINA),c=await p.match(BASE),velho=c?await c.text():'',tem=versao(velho);
    const n=await fetch(BASE+'versao.txt',{cache:'no-store'}).catch(()=>null);
    if(n?.ok&&+(await n.text())>tem){const r=await fetch(BASE,{cache:'no-store'}),t=r.ok?await r.text():'',v=versao(t);
      if(v>tem&&inteira(t)&&await serve(t)){await p.put(BASE,resposta(t));for(const j of await clients.matchAll({type:'window'}))j.postMessage({tipo:'nova',v,nota:nota(t)});return{v,nota:nota(t)}}}
    return{v:tem,nota:nota(velho)}
  }finally{indo=null}})();
self.addEventListener('message',e=>{if(e.data?.tipo==='confere')e.waitUntil(conferir().then(a=>e.source?.postMessage(a.v>e.data.v?{tipo:'nova',...a}:{tipo:'igual'})))});

self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(u.origin!==location.origin||e.request.method!=='GET')return;
  if(e.request.mode==='navigate'){
    if(u.pathname!==BASE)return;
    e.respondWith(caches.open(PAGINA).then(p=>p.match(BASE)).then(c=>c||fetch(e.request)));
    e.waitUntil(conferir().catch(()=>{}));return}
  if(u.pathname.startsWith('/_blob/')){e.respondWith(foto(u.pathname.slice(7)).catch(()=>new Response('',{status:504})));return}
  if(u.pathname.startsWith(BASE)&&/^(fontes|icones)\/|^manifest/.test(u.pathname.slice(BASE.length)))e.respondWith(caches.open(CASCA).then(k=>k.match(e.request,{ignoreSearch:true})).then(c=>c||fetch(e.request)))});

const banco=()=>new Promise((ok,nao)=>{const q=indexedDB.open('caderno',1);
  q.onupgradeneeded=()=>{const d=q.result;d.createObjectStore('r',{keyPath:'p'});d.createObjectStore('f',{keyPath:'id'});d.createObjectStore('k')};
  q.onsuccess=()=>ok(q.result);q.onerror=()=>nao(q.error)});
const pega=(d,l,k)=>new Promise((ok,nao)=>{const q=d.transaction(l).objectStore(l).get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>nao(q.error)});
async function foto(id){
  if(!/^[0-9a-f]{32}$/.test(id))return new Response('',{status:404});
  const d=await banco();
  try{
    const tem=await pega(d,'f',id);if(tem)return new Response(tem.blob,{headers:{'content-type':'image/jpeg'}});
    const r=await fetch(await pega(d,'k','nuvem')+'/api/foto/'+id,{headers:{'x-chave':await pega(d,'k','chave')||''}});if(!r.ok)return new Response('',{status:404});
    const blob=await r.blob();await new Promise(ok=>{const t=d.transaction('f','readwrite');t.objectStore('f').put({id,blob,u:0});t.oncomplete=t.onabort=ok});
    return new Response(blob,{headers:{'content-type':'image/jpeg'}})
  }finally{d.close()}}
async function serve(t){
  const m=t.match(/<script type="application\/json" id="cofre">([^<]+)</);if(!m)return true;
  const d=await banco();let chave,tem;
  try{chave=await pega(d,'k','chave');tem=await new Promise((ok,nao)=>{const q=d.transaction('r').objectStore('r').count();q.onsuccess=()=>ok(q.result);q.onerror=()=>nao(q.error)})}finally{d.close()}
  if(!chave)return!tem;
  const C=JSON.parse(m[1]),te=new TextEncoder(),b=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),raiz=await crypto.subtle.importKey('raw',te.encode(chave),'HKDF',false,['deriveKey']);
  for(const p of C.p)try{
    const a=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:b(p.s),info:te.encode('caderno/porta/1')},raiz,{name:'AES-GCM',length:256},false,['decrypt']);
    const k=await crypto.subtle.importKey('raw',await crypto.subtle.decrypt({name:'AES-GCM',iv:b(p.i)},a,b(p.k)),'AES-GCM',false,['decrypt']);
    await crypto.subtle.decrypt({name:'AES-GCM',iv:b(C.i),additionalData:te.encode('caderno/'+C.v)},k,b(C.d));return true}catch{}
  return false}
