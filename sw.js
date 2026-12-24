// This worker handles only the release page and its existing audio pack.
// Images are immutable URLs and stay under the browser's own HTTP cache policy.
const base=self.registration.scope, prefix='starlight-pop:/lxxxl:', release='5be49e75e4ef', name=prefix+release;
const voice=new URL('sound-72a92e709bc0.js',base).href;
function entry(url){
 const u=new URL(url);
 if(u.search && u.search!=='?v=1.3.4')return false;
 u.search='';u.hash='';
 return u.href===base||u.href===base+'index.html'
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys().catch(()=>[]);
 await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k).catch(()=>{})));
 await self.clients.claim()
})()));
async function store(cache,key,res){
 if(!res.ok||res.redirected||res.type!=='basic')return;
 if(key===base){
  if(!res.headers.get('Content-Type')?.includes('text/html'))return;
  // Never seed a new cache from an older browser HTTP response or an error page.
  if(!(await res.clone().text()).includes('data-release="'+release+'"'))return;
 }
 if(key===voice&&!res.headers.get('Content-Type')?.includes('javascript'))return;
 await cache.put(key,res)
}
self.addEventListener('message',event=>{
 if(event.data?.type!=='warm'||!event.source?.url||!entry(event.source.url))return;
 const url=event.source.url;
 event.waitUntil((async()=>{
  const cache=await caches.open(name);
  if(!await cache.match(base)){
   const current=event.data.release===release;
   await store(cache,base,await fetch(current?url:base,{cache:current?'force-cache':'reload'}))
  }
  // Reuse the sound response only if already downloaded by a non-muted page.
  if(!await cache.match(voice)){
   const response=await fetch(voice,{mode:'same-origin',cache:'only-if-cached'});
   await store(cache,voice,response)
  }
 })().catch(()=>{}))
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const page=req.mode==='navigate'&&entry(req.url);
 if(!page&&req.url!==voice)return;
 const key=page?base:voice;
 // Normal launches can start immediately. A reload asks for fresh content first.
 const hit=caches.open(name).then(cache=>cache.match(key)).catch(()=>null);
 const fresh=async()=>{
  const response=await fetch(req);
  if(response.ok&&!response.redirected){
   const copy=response.clone();
   event.waitUntil(caches.open(name).then(cache=>store(cache,key,copy)).catch(()=>{}))
  }
  return response
 };
 event.respondWith((async()=>{
  const cached=await hit;
  if(!cached)return fresh();
  if(page&&(req.cache==='reload'||req.cache==='no-cache')){
   try{const response=await fresh();if(response.ok)return response}catch{}
  }
  return cached
 })())
});
