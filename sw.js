// 只缓存构建清单中的同源 GET 资源。视频、训练记录均不经过此缓存。
const base=self.registration.scope
const prefix='volley-v3:'+base+':'
const cacheKey=prefix+'4d42426f8fce3aa2'
const lengths={"index.html": 60838, "volley.svg": 318, "manifest.webmanifest": 273, "static/vendor/vision_bundle.js": 137809, "static/vendor/pose_landmarker_lite.task": 5777746, "static/vendor/wasm/vision_wasm_internal.js": 204284, "static/vendor/wasm/vision_wasm_internal.wasm": 9574032, "static/vendor/wasm/vision_wasm_nosimd_internal.js": 204137, "static/vendor/wasm/vision_wasm_nosimd_internal.wasm": 9448638}
const url=path=>new URL(path,base).href
const pending=new Map()
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheKey)await caches.delete(key)
  await self.clients.claim()
})()))

async function getBytes(path){
  // 压缩的 WebAssembly 适合首次移动网络加载。兼容不支持流解压的旧浏览器。
  if(path.endsWith('.wasm') && 'DecompressionStream' in self){
    try{
      const zipped=await fetch(url(path+'.pack'))
      if(zipped.ok){
        const raw=await new Response(zipped.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        if(raw.byteLength===lengths[path])return raw
      }
    }catch{}
  }
  const resp=await fetch(url(path),{cache:'no-cache'})
  if(!resp.ok)throw Error('HTTP '+resp.status)
  const raw=await resp.arrayBuffer()
  if(raw.byteLength!==lengths[path])throw Error('incomplete')
  return raw
}
const formats={html:'text/html; charset=utf-8',js:'text/javascript',svg:'image/svg+xml',wasm:'application/wasm',webmanifest:'application/manifest+json'}
async function ensure(path){
  const cache=await caches.open(cacheKey)
  const old=await cache.match(url(path))
  if(old)return old
  if(!pending.has(path)){
    const job=getBytes(path).then(async data=>{
      const mime=formats[path.split('.').pop()]||'application/octet-stream'
      const res=new Response(data,{headers:{'Content-Type':mime,'Content-Length':String(data.byteLength)}})
      await cache.put(url(path),res)
    }).finally(()=>pending.delete(path))
    pending.set(path,job)
  }
  await pending.get(path)
  const saved=await cache.match(url(path))
  if(!saved)throw Error('Cache unavailable')
  return saved
}
self.addEventListener('message',e=>{
  if(e.data?.type!=='download'||!e.ports[0])return
  const port=e.ports[0]
  const files=Object.keys(lengths).filter(p=>!p.includes('/wasm/')||p.includes('nosimd')!==e.data.simd)
  e.waitUntil((async()=>{
    let n=0
    await Promise.all(files.map(async path=>{
      await ensure(path)
      port.postMessage({n:++n,total:files.length})
    }))
    port.postMessage({done:true})
  })().catch(()=>port.postMessage({error:true})))
})
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(base))return
  const key=e.request.url.slice(base.length).split('?')[0]||'index.html'
  if(!Object.prototype.hasOwnProperty.call(lengths,key))return
  e.respondWith(ensure(key).catch(()=>fetch(e.request)))
})
