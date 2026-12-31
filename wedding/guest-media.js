// The invitation and the separate upload-only link share one quota per guest.
export const mediaLimit=12
const chunk=1024*1024,maxSize=20000000
export function uploadsOn(cfg){
 const t=cfg.theme
 return t?.uploads!==false&&(!t||t.layout==='classic'||t.photos!==false)
}
export function remaining(store,id){
 return Math.max(0,mediaLimit-store.list('photos').filter(item=>item.guest===id).length)
}
export function requireUploader(store,id,fail){
 const guest=store.get('guests',id)
 if(!guest||!uploadsOn(store.get('config','config')))fail(403)
 if(!remaining(store,id))fail(429)
 return guest
}
function format(bytes){
 const header=new TextDecoder().decode(bytes.slice(4,12))
 if(bytes.length>24&&header.startsWith('ftyp')){
  const brand=header.slice(4)
  if(brand==='qt  ')return 'mov'
  if(/^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV|3gp[456])$/.test(brand))return 'mp4'
 }
 if(bytes.length>24&&bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163&&new TextDecoder().decode(bytes.slice(0,256)).includes('webm'))return 'webm'
}
const mime={mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm'}
export async function saveVideo(req,store,id,fail,json){
 requireUploader(store,id,fail)
 const length=Number(req.headers.get('Content-Length'))
 if(!Number.isSafeInteger(length)||length<=0||length>maxSize)fail(413)
 const bytes=new Uint8Array(await req.arrayBuffer())
 if(bytes.length!==length)fail(413)
 const ext=format(bytes)
 if(!ext)fail(415)
 const guest=requireUploader(store,id,fail)
 const key=crypto.randomUUID()
 const src='/media/'+key+'.'+ext
 store.ctx.storage.transactionSync(()=>{
  for(let pos=0;pos<length;pos+=chunk)
   store.sql('INSERT INTO clips (id,offset,data) VALUES (?,?,?)',key,pos,bytes.slice(pos,pos+chunk))
  store.put('photos',{src,kind:'video',size:length,guest:id,name:guest.name,approved:false},key)
 })
 return json({ok:true})
}
export function playVideo(req,store,path,admin,fail){
 const [id,ext]=path.slice(7).split('.')
 const record=store.get('photos',id)
 if(record?.kind!=='video'||record.src!==path||(!admin&&!record.approved))fail(404)
 const size=record.size,range=req.headers.get('Range')
 const match=range?.match(/^bytes=(\d*)-(\d*)$/)
 let start=0,end=size-1
 if(match){
  start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]))
  if(match[1]&&match[2])end=Math.min(end,Number(match[2]))
 }
 const headers={'Content-Type':mime[ext],'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 if(start>end||range&&!match)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}})
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 // Only read the needed blocks, including the short probe used by iOS Safari.
 let offset=Math.floor(start/chunk)*chunk
 const stream=new ReadableStream({
  pull(controller){
   const row=store.sql('SELECT data FROM clips WHERE id=? AND offset=?',id,offset)[0]
   if(!row)return controller.error(new Error('Video telah dihapus.'))
   controller.enqueue(new Uint8Array(row.data).subarray(Math.max(0,start-offset),end-offset+1))
   offset+=chunk
   if(offset>end)controller.close()
  }
 })
 return new Response(stream,{status:range?206:200,headers:{...headers,'Content-Length':String(end-start+1)}})
}
