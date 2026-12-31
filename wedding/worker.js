import {guestHost,guestRoute} from './guest-domain.js'
import {remaining,requireUploader,uploadsOn,saveVideo,playVideo} from './guest-media.js'
import {dashboardHelp} from './dashboard-help.js'
import {designHelp,ask} from './design-help.js'
import {saveArtwork} from './artwork-store.js'
import {invitationPage,validateTheme,music} from './atelier.js'
import gift from './gift.js'
import {DurableObject} from 'cloudflare:workers';import html from './index.html';import fields from './fields.json';import hash from './admin-hash.js';

const fail=(n=400)=>{throw new Response('Gagal',{status:n})}
const str=(v,n=150)=>typeof v==='string'&&v.length<=n?v.trim():fail()
const url=v=>!v||/^https:\/\/\S+$/i.test(v)?v:fail()
const json=v=>Response.json(v,{headers:{'cache-control':'no-store'}})
const types=['guests','budget','tasks','photos','album','book']
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
const router={
 async fetch(req,env){
  const u=new URL(req.url),p=u.pathname
  if(u.hostname===guestHost(env)&&!guestRoute(p))return new Response('Tidak ditemukan',{status:404})
  if(p==='/unggah'){
   const file=await env.ASSETS.fetch(new URL('/drop.html',u))
   return new Response(file.body,{headers:{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Cache-Control':'private,no-store'}})
  }
  if(p==='/admin'||p==='/admin/')return env.ASSETS.fetch(new URL('/admin.html',u))
  if(p==='/'||p==='/gift-qr'||p.startsWith('/api/')||p.startsWith('/media/'))return env.WEDDING.getByName('couple').fetch(req)
  return env.ASSETS.fetch(req)
 }
}
class Wedding extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.sql=(...args)=>ctx.storage.sql.exec(...args).toArray()
  this.sql('CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY,kind TEXT,body TEXT)')
  this.sql('CREATE TABLE IF NOT EXISTS images (src TEXT PRIMARY KEY, data BLOB, owner TEXT)')
  this.sql('CREATE TABLE IF NOT EXISTS clips (id TEXT, offset INTEGER, data BLOB, PRIMARY KEY (id,offset))')
  this.sql('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expiry INTEGER)')
  if(!this.get('config','config')){
   this.put('config',{date:'2027-07-02T08:00',values:{},stream:''},'config')
   for(const name of ['Konfirmasi tanggal ramah tamah','Finalisasi daftar tamu','Pilih foto prewedding','Uji tautan live streaming'])this.put('tasks',{name,date:'',owner:'',done:false})
  }
 }
 get(k,id){const r=this.sql('SELECT body FROM records WHERE kind=? AND id=?',k,id||'')[0];return r&&JSON.parse(r.body)}
 list(k){return this.sql('SELECT id,body FROM records WHERE kind=? ORDER BY rowid DESC',k).map(r=>({...JSON.parse(r.body),id:r.id}))}
 put(k,item,id=crypto.randomUUID()){
  this.sql('INSERT OR REPLACE INTO records VALUES (?,?,?)',id,k,JSON.stringify(item))
  return {id}
 }
 async fetch(req){
  try{return await this.handle(req)}catch(e){if(e instanceof Response)return e;console.error(e.message);return new Response('Gagal',{status:500})}
 }
 async handle(req){
  const u=new URL(req.url),p=u.pathname,post=req.method==='POST',id=u.searchParams.get('i')
  if(post&&req.headers.get('X-Hari')!=='1')fail(403)
  if(!post&&req.method!=='GET')fail(405)
  const token=req.headers.get('cookie')?.match(/(?:^|; *)hari=([a-f0-9-]+)/)?.[1]||''
  const guestOnly=u.hostname===guestHost(this.env)
  const admin=!guestOnly&&this.sql('SELECT 1 FROM sessions WHERE token=? AND expiry>?',token,Date.now()).length>0
  if(p==='/api/auth'){
   if(!post)return json({admin})
   const d=await req.json()
   this.sql('DELETE FROM sessions WHERE expiry<=? OR token=?',Date.now(),token)
   let t=''
   if(!d.logout){
    if(await digest(str(d.password,100))!==(this.env.ADMIN_HASH||hash))fail(401)
    t=crypto.randomUUID()
    this.sql('INSERT INTO sessions VALUES(?,?)',t,Date.now()+86400000)
   }
   const r=json({})
   r.headers.set('Set-Cookie',`hari=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${t?86400:0}${u.protocol==='https:'?'; Secure':''}`)
   return r
  }
  if(p==='/api/design-help'||p==='/api/dashboard-help'){
   if(!admin)fail(401)
   if(!post)fail(405)
   if(p==='/api/dashboard-help')return dashboardHelp(this,req,fail,json,ask)
   return designHelp(this,req,fail,json)
  }
  if(p==='/api/guest-link'&&post&&admin){
   const data=await req.json()
   const target=this.get('guests',data.id)||fail(404)
   if(!uploadsOn(this.get('config','config')))fail(403)
   if(!target.uploadKey){
    target.uploadKey=crypto.randomUUID()
    this.put('guests',target,data.id)
    this.put('upload-keys',{guest:data.id},target.uploadKey)
   }
   return json({key:target.uploadKey})
  }
  let guest=this.get('guests',id)
  // Resolve a separate capability exclusively for uploads. Never treat it as an invitation.
  const uploadKey=u.searchParams.get('u')
  const uploader=uploadKey?this.get('upload-keys',uploadKey)?.guest:(guest&&id)
  if(p==='/api/drop'){
   const target=this.get('guests',uploader)
   if(!target||!uploadsOn(this.get('config','config')))fail(403)
   return json({name:target.name,remaining:remaining(this,uploader)})
  }
  if(post&&p==='/api/video')return saveVideo(req,this,uploader,fail,json)
  if(uploadKey&&!(post&&p==='/api/upload'&&uploader))fail(403)
  if(p==='/'){
   const landing=guestOnly?'<html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><p>Gunakan tautan pribadi dari kedua mempelai.</p></html>':'<html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin.css"><main class="login"><div class="box"><h1>Drack Days</h1><p>Gunakan tautan pribadi dari kedua mempelai untuk membuka undangan.</p><br><a class="btn" href="/admin">Masuk sebagai admin</a></div></main></html>'
   const layout=admin&&u.searchParams.has('theme')?u.searchParams.get('theme'):this.get('config','config').theme?.layout
   const view=['paper','embun'].includes(layout)?invitationPage(layout):html
   return new Response(guest||admin?view:landing,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Frame-Options':'SAMEORIGIN'}})
  }
  if(p==='/api/chat-apply'&&!admin)fail(401)
  if(!admin&&!guest&&!uploadKey)fail(p==='/api/admin'?401:403)
  if(p==='/api/music')return music(req,this,admin,fail,json)
  if(p.startsWith('/media/')){
   if(/\.(mp4|mov|webm)$/.test(p))return playVideo(req,this,p,admin,fail)
   const r=this.sql('SELECT owner,data FROM images WHERE src=?',p)[0]
   if(!r||(!admin&&r.owner!=='public'))fail(404)
   return new Response(r.data,{headers:{'Content-Type':p.endsWith('.webp')?'image/webp':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private,no-store'}})
  }
  if(p==='/gift-qr'&&!admin&&this.get('config','config').theme?.gifts===false&&this.get('config','config').theme.layout!=='classic')fail(404)
  if(p==='/gift-qr'&&this.get('config','config').values[113])fail(404)
  if(p==='/gift-qr')return new Response(Uint8Array.from(atob(gift),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private,no-store'}})
  const config=this.get('config','config')
  if(p==='/api/invite'){
   const values=Object.fromEntries(fields.map((f,i)=>[i,config.values[i]??f.value]))
   if(guest&&config.theme&&config.theme.layout!=='classic'&&!config.theme.gifts){
    for(let i=93;i<=105;i++)values[i]=''
   }
   if(guest){
    values[6]=guest.name
    for(const i of (guest.scope==='akad'?[45,46,47,48,49,55]:guest.scope==='ramah'?[40,41,42,43,44,54]:[]))values[i]=''
   }
   const visitor=guest&&{name:guest.name,scope:guest.scope,rsvp:guest.rsvp,count:guest.count}
   const layout=admin&&!guest&&u.searchParams.has('theme')?u.searchParams.get('theme'):config.theme?.layout||'classic'
   const artwork=admin&&!guest?config.artwork:{[layout]:config.artwork?.[layout]}
   return json({config:{...config,artwork,values},guest:visitor,remaining:guest?remaining(this,id):0,album:this.list('album'),photos:this.list('photos').filter(x=>x.approved).map(({name,src,kind})=>({name,src,kind})),book:this.list('book').filter(x=>x.approved).map(({name,message})=>({name,message}))})
  }
  if(p==='/api/admin'&&admin)return json({fields,config,guestHost:guestHost(this.env),uploadsEnabled:uploadsOn(config),...Object.fromEntries(types.map(t=>[t,this.list(t)]))})
  if(!post)fail(405)
  if(p==='/api/upload'){
   if(uploader)requireUploader(this,uploader,fail)
   if(+req.headers.get('Content-Length')>1900000)fail(413)
   const file=(await req.formData()).get('file')
   const webp=admin&&!uploader&&file?.type==='image/webp'
   if(!file||(!webp&&file.type!=='image/jpeg')||file.size>1800000||file.size<4)fail(413)
   const bytes=await file.arrayBuffer()
   const sender=uploader&&requireUploader(this,uploader,fail)
   if(webp){
    const header=new DataView(bytes)
    if(bytes.byteLength<16||header.getUint32(0)!==0x52494646||header.getUint32(8)!==0x57454250||header.getUint32(12)>>>8!==0x565038)fail()
   }else if(new Uint8Array(bytes,0,2).join()!=='255,216')fail()
   const src='/media/'+crypto.randomUUID()+(webp?'.webp':'.jpg')
   this.ctx.storage.transactionSync(()=>{
    this.sql('INSERT INTO images VALUES (?,?,?)',src,bytes,uploader||'admin')
    if(sender)this.put('photos',{src,guest:uploader,name:sender.name,approved:false})
   })
   return json({src})
  }
  const d=await req.json()
  if(p==='/api/respond'&&guest){
   guest=this.get('guests',id)||fail(403)
   if(d.rsvp){
    if(!['yes','no'].includes(d.rsvp))fail()
    const count=d.rsvp==='no'?0:(d.count??1)
    if(!Number.isInteger(count)||count<0||(d.rsvp==='yes'&&count<1)||count>(this.get('config','config').theme?.limit||2))fail()
    const phone=d.phone===undefined?guest.phone:str(d.phone,24)
    if(phone&&!/^\+?[0-9 ()-]{6,24}$/.test(phone))fail()
    const message=d.message===undefined?'':str(d.message,1000)
    this.ctx.storage.transactionSync(()=>{
     this.put('guests',{...guest,rsvp:d.rsvp,count,phone},id)
     if(message)this.put('book',{name:guest.name,guest:id,message,approved:false},'msg-'+id)
    })
   }else{
    const message=str(d.message,1000)||fail()
    this.put('book',{name:guest.name,guest:id,address:str(d.address||'',300),message,approved:false},'msg-'+id)
   }
   return json({})
  }
  if(!admin)fail(401)
  const publish=src=>{
   if(!this.sql("UPDATE images SET owner='public' WHERE src=? AND owner='admin' RETURNING src",src).length)fail()
  }
  if(p==='/api/config')return this.ctx.storage.transactionSync(()=>{
   const latest=this.get('config','config')
   if(d.expected){
    for(const key of Object.keys(d.expected)){
     if(!['stream','theme','date','values'].includes(key)||JSON.stringify(latest[key]??null)!==JSON.stringify(d.expected[key]))fail(409)
    }
   }
   const discard=src=>this.sql('DELETE FROM images WHERE src=?',src)
   if(d.design){
    saveArtwork(latest,d.design,publish,discard,fail)
    const {layout,mediaBefore}=d.design
    if(mediaBefore!==undefined){
     if(typeof mediaBefore!=='string'||!/^[a-zA-Z0-9_-]{0,95}$/.test(mediaBefore))fail()
     latest.mediaBefore={...latest.mediaBefore,[layout]:mediaBefore}
    }
   }
   for(const [albumId,src] of Object.entries(d.albumUpdates||{})){
    const photo=this.get('album',albumId)||fail()
    publish(src)
    discard(photo.src)
    this.put('album',{...photo,src},albumId)
   }
   if(d.theme)latest.theme=validateTheme(d.theme,fail)
   if(d.date){
    if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d.date)||!Number.isFinite(Date.parse(d.date)))fail()
    latest.date=d.date
   }
   if('stream' in d)latest.stream=url(str(d.stream,1500))
   for(const [k,v] of Object.entries(d.values||{})){
    if(!/^\d+$/.test(k)||!fields[k])fail()
    if(fields[k].kind==='link')url(v)
    if(fields[k].kind==='photo'){
     publish(v)
     if(latest.values[k])this.sql('DELETE FROM images WHERE src=?',latest.values[k])
    }
    latest.values[k]=str(v,3000)
   }
   return json(this.put('config',latest,'config'))
  })
  if(p==='/api/chat-apply'){
   const {area,items}=d
   if(!types.includes(area)||!Array.isArray(items)||!items.length||items.length>20)fail()
   // Check the preview against current data inside the same transaction.
   return this.ctx.storage.transactionSync(()=>{
    const results=items.map(({id,before,values,remove})=>{
     if(id!==undefined&&(typeof id!=='string'||!id))fail()
     if(!values||typeof values!=='object'||Array.isArray(values)||values.id||values.remove||!id&&remove)fail()
     if(items.length>1&&(id||!['guests','tasks','budget'].includes(area)))fail()
     if(id){
      const current=this.get(area,id)
      if(!current||JSON.stringify(current)!==JSON.stringify(before))fail(409)
     }
     if(area==='album'&&!remove)fail()
     return this.saveItem(area,{...values,id,remove},publish,true)
    })
    return json(results)
   })
  }
  const k=p.split('/')[3]
  if(!p.startsWith('/api/items/')||!types.includes(k))fail(404)
  return json(this.saveItem(k,d,publish,false))
 }
 saveItem(k,d,publish,chat){
  const x=d.id?this.get(k,d.id)||fail(404):{}
  if(d.remove&&d.id){
   this.sql('DELETE FROM records WHERE id=?',d.id)
   if(k==='guests'&&x.uploadKey)this.sql("DELETE FROM records WHERE kind='upload-keys' AND id=?",x.uploadKey)
   if(k==='photos'&&x.kind==='video')this.sql('DELETE FROM clips WHERE id=?',d.id)
   if(x.src)this.sql('DELETE FROM images WHERE src=?',x.src)
   return {}
  }
  if(k==='book'||k==='photos'){
   if(!d.id)fail()
   x.approved=!!d.approved
   if(x.src)this.sql('UPDATE images SET owner=? WHERE src=?',x.approved?'public':x.guest,x.src)
  }else{
   x.name=str(d.name)
   if(!x.name&&k!=='album')fail()
   if(k==='album'){publish(d.src);x.src=d.src}
   if(k==='guests'){
    if(!['all','akad','ramah'].includes(d.scope))fail()
    x.scope=d.scope;x.group=str(d.group||'')
    if(chat&&'phone' in d){
     const phone=str(d.phone,24)
     if(phone&&!/^[+0-9 ()-]{6,24}$/.test(phone))fail()
     x.phone=phone
    }
    if(chat&&'rsvp' in d){
     if(!['yes','no','pending'].includes(d.rsvp))fail()
     const limit=this.get('config','config').theme?.limit||2
     if(d.rsvp==='yes'&&(!Number.isInteger(d.count)||d.count<1||d.count>limit))fail()
     if(d.rsvp==='pending')delete x.rsvp
     else x.rsvp=d.rsvp
     x.count=d.rsvp==='yes'?d.count:0
    }
   }
   if(chat&&k==='tasks'&&d.date){
    const parsed=new Date(d.date+'T12:00Z')
    if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==d.date)fail()
   }
   if(k==='tasks'){x.date=str(d.date||'',10);x.owner=str(d.owner||'');x.done=!!d.done}
   if(k==='budget'){
    if(![d.cost,d.paid].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e13)||d.paid>d.cost)fail()
    x.cost=d.cost;x.paid=d.paid
   }
  }
  return this.put(k,x,d.id)
 }
}

export {Wedding};export default router
