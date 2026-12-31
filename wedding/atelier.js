export function invitationPage(layout){
 const embun=layout==='embun'
 return `<!doctype html><html lang="id" data-layout="${embun?'embun':'paper'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,"><title>Undangan Pernikahan</title>
<link rel="stylesheet" href="/paper.css">${embun?'<link rel="stylesheet" href="/embun.css">':''}<link rel="stylesheet" href="/artwork.css"><script defer src="/ornaments.js"></script><script src="/vectors.js" defer></script><script src="/order.js" defer></script><script src="/fonts/load.js" defer></script><script src="/artwork.js" defer></script><link rel="stylesheet" href="/guest-media.css"><script src="/guest-media.js" defer></script><script src="/photo.js" defer></script>
${embun?'<script src="/embun.js" defer></script>':'<script src="/garden.js" defer></script>'}<script src="/paper.js" defer></script>
</head><body><main>Memuat undangan…</main><output role="status"></output></body></html>`
}

export function validateTheme(input,fail){
 const result={}
 for(const [key,options] of Object.entries({layout:['classic','paper','embun'],color:['garden','white','blue','burgundy','ivory','midnight']})){
  if(!options.includes(input[key]))fail()
  result[key]=input[key]
 }
 for(const field of ['photos','family','gifts','dress','story','calendar','wishes','uploads','sound']){
  if(typeof input[field]!=='boolean')fail()
  result[field]=input[field]
 }
 for(const field of ['heading','open','dear','attire','familyList','colors','reception']){
  if(typeof input[field]!=='string'||input[field].length>(field==='familyList'?1500:250))fail()
  result[field]=input[field].trim()
 }
 for(const key of ['intro','introSound']){
  if(key in input&&typeof input[key]!=='boolean')fail()
  result[key]=input[key]!==false
 }
 if(!result.open||!result.heading)fail()
 if(result.reception&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(result.reception)||!Number.isFinite(Date.parse(result.reception))))fail()
 if(result.colors && !/^(#[0-9a-f]{6})(,#[0-9a-f]{6}){0,5}$/i.test(result.colors))fail()
 if(!Number.isInteger(input.limit)||input.limit<1||input.limit>20)fail()
 result.limit=input.limit
 return result
}

// SQLite in Durable Objects limits individual rows to 2 MB.
export async function music(req,store,admin,fail,json){
 const db=store.sql
 db('CREATE TABLE IF NOT EXISTS soundtrack (part INTEGER PRIMARY KEY, data BLOB)')
 if(req.method==='POST'){
  if(!admin)fail(403)
  const clear=req.headers.get('X-Remove')==='1'
  if(+req.headers.get('Content-Length')>8*1024*1024)fail(413)
  const bytes=new Uint8Array(await req.arrayBuffer())
  if(bytes.length>8*1024*1024)fail(413)
  if(!clear&&!(bytes.length>100&&((bytes[0]===255&&(bytes[1]&224)===224)||bytes.slice(0,3).join()==='73,68,51')))fail()
  store.ctx.storage.transactionSync(()=>{
   db('DELETE FROM soundtrack')
   if(!clear)for(let i=0;i<bytes.length;i+=1048576)db('INSERT INTO soundtrack VALUES (?,?)',i,bytes.slice(i,i+1048576))
   const cfg=store.get('config','config')
   cfg.music=!clear
   store.put('config',cfg,'config')
  })
  return json({ok:true})
 }
 const size=db('SELECT SUM(length(data)) AS size FROM soundtrack')[0].size
 if(!size)fail(404)
 const range=req.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/)
 const from=range?Number(range[1]):0,to=range?.[2]?Math.min(size-1,Number(range[2])):size-1
 if(from>to)fail(416)
 const body=new Uint8Array(to-from+1)
 for(const {part,data} of db('SELECT * FROM soundtrack WHERE part<=? AND part+length(data)>?',to,from)){
  body.set(new Uint8Array(data).subarray(Math.max(0,from-part),to-part+1),Math.max(0,part-from))
 }
 return new Response(body,{status:range?206:200,headers:{'Content-Type':'audio/mpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private,no-store','Accept-Ranges':'bytes',...(range?{'Content-Range':`bytes ${from}-${to}/${size}`}:{})}})
}
