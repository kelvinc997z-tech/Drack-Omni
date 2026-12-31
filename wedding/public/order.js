// Use template IDs, never the position of a guest-specific or optional block.
// Reorder existing nodes so event handlers and form state stay with the item.
function invitationOrder(areas,assets,classic){
 const names={
  intro:'Intro',cover:'Sampul',opening:'Pembuka',morning:'Sampul dalam','couple-caption':'Mempelai',events:'Acara',
  stream:'Siaran langsung','gallery-title':'Galeri','story-title':'Cerita cinta','family-caption':'Keluarga',
  'gifts-title':'Hadiah','guest-photos':'Foto & video tamu',rsvp:'RSVP & ucapan',closing:'Penutup',
  'canvas-mtursqiq-a':'Sampul','canvas-mtursqir-m':'Pembuka','canvas-mtursqir-14':'Mempelai',
  'canvas-mtursqir-19':'Acara','canvas-mtursqir-1k':'Galeri','canvas-mtursqis-27':'Cerita cinta',
  'canvas-mtursqis-2d':'RSVP & ucapan','canvas-mtursqis-2j':'Hadiah & siaran',
  'canvas-mtursqis-2p':'Penutup','canvas-mtursqis-2t':'Sponsor'
 }
 const groups=new Map(),cover=classic?'canvas-mtursqiq-a':'cover'
 const sections=[...areas].filter(([k])=>k!==cover&&k!=='intro').sort((a,b)=>a[1].compareDocumentPosition(b[1])&4?-1:1)
 function register(id,title,area,items,stack=false){
  if(items.length<2&&id!=='sections')return
  const entries=new Map(items.map(item=>[item.key,item]))
  if(entries.size!==items.length)return
  groups.set(id,{id,title,area,entries,stack,keys:[...entries.keys()]})
 }
 register('sections','Semua bagian',null,sections.map(([key,el])=>({
  key,el,name:names[key]||key,after:el.nextElementSibling?.matches('.guest-wishes')?el.nextElementSibling:null
 })))
 const roles={grid:'Foto galeri',date:'Hitung mundur',gift:'Pilihan hadiah',rsvp:'Formulir RSVP',maps:'Peta',wishFields:'Kolom ucapan',line:'Garis',shape:'Bentuk'}
 function describe(el,i){
  const id=el.dataset.art||el.querySelector('[data-art]')?.dataset.art
  const key=el.dataset.blockId||el.id||el.dataset.orderKey||id
  if(!key)return null
  let name=roles[el.dataset.type]
  if(el.matches('details'))name='Rincian hadiah'
  if(el.matches('.tiles,.wedding-grid,.gb-masonry'))name='Kumpulan foto'
  if(el.matches('.guest-upload'))name='Tombol unggah'
  if(el.id==='count')name='Hitung mundur'
  if(el.tagName==='FORM')name=el.id==='wish'?'Formulir ucapan':'Formulir RSVP'
  if(el.matches('video'))name='Video '+(i+1)
  if(el.matches('.zoom,img,.portrait,[data-type=image]'))name='Foto '+(i+1)
  if(el.matches('.mini-garden,svg,.arch'))name='Ilustrasi '+(i+1)
  return {key,el,id,name,originalZ:el.style.zIndex}
 }
 for(const [area,host] of areas){
  if(area==='intro')continue
  const title=names[area]||area
  const base=host.querySelector(':scope>.wb-children')||host
  for(const el of host.querySelectorAll('.guest-upload,.tiles,.wedding-grid,form,.mini-garden,.colors')){
   el.dataset.orderKey=el.id||el.classList[0]||'form'
  }
  function collect(parent){
   return [...parent.children].filter(e=>!e.matches('summary,.message,script,style,[hidden],.local-note')).map(describe).filter(Boolean)
  }
  const items=collect(base),flow=[],stack=[]
  for(const item of items){
   const css=getComputedStyle(item.el)
   item.order=+css.order||0
   item.z=parseInt(css.zIndex)||0
   if(css.position==='absolute')stack.push(item)
   else flow.push(item)
  }
  flow.sort((a,b)=>a.order-b.order)
  stack.sort((a,b)=>b.z-a.z)
  register('flow-'+area,title,area,flow)
  register('stack-'+area,title+' · lapisan',area,stack,true)
  for(const el of host.querySelectorAll('.tiles,.wedding-grid,.intro,.receiver,.event,.milestone,details,[data-type=group]>.wb-children,.gw__tabs,#count')){
   const list=collect(el)
   if(list.length<2)continue
   const gallery=el.matches('.tiles,.wedding-grid')
   const key=gallery?'photos':el.matches('details')?'details':el.parentElement.dataset.blockId||el.id||list[0].key
   const text=el.querySelector('[data-text],h3,b')?.textContent.trim().slice(0,28)
   let label=text
   if(gallery)label='Urutan foto & video'
   else if(el.matches('.intro'))label='Judul'
   else if(el.matches('.receiver'))label='Penerima'
   else if(el.id==='count')label='Hitung mundur'
   else if(el.closest('[data-type=maps]'))label='Peta'
   else if(el.matches('details,.gw__tabs'))label='Pilihan hadiah'
   else if(el.matches('.nfs-ep-wrap>.wb-children'))label='Episode'
   else if(el.querySelector(':scope>[data-type=group] [data-text="40"]'))label='Urutan acara'
   else if(el.querySelector(':scope>[data-type=image]'))label='Foto & judul '+text
   register('list-'+area+'-'+key,title+' · '+(label||'Isi'),area,list)
  }
 }
 function extras(){
  for(const key of groups.keys())if(key.startsWith('extras-'))groups.delete(key)
  const byArea=new Map()
  for(const a of assets.values()){
   const el=a.kind==='extra'?a.el:a.transfer?.id===a.id&&a.transfer.box
   if(!el)continue
   if(!byArea.has(a.area))byArea.set(a.area,[])
   byArea.get(a.area).push({key:a.id,id:a.id,el,z:parseInt(el.style.zIndex)||0})
  }
  for(const [area,items] of byArea){
   register('extras-'+area,names[area]+' · lapisan bebas',area,items.reverse().sort((a,b)=>b.z-a.z),true)
  }
 }
 function move(group,keys){
  const {entries,stack}=group
  if(stack){
   const defaults=[...entries.keys()]
   const custom=keys.some((k,i)=>k!==defaults[i])
   if(custom||group.custom)keys.forEach((k,i)=>{
    const item=entries.get(k)
    if(custom)item.el.style.setProperty('z-index',group.id==='stack-cover'?-1-i:keys.length-i+5,'important')
    else item.el.style.zIndex=item.originalZ
   })
   group.custom=custom
  }else if(group.id==='flow-canvas-mtursqiq-a'){
   if(keys.some((k,i)=>k!==group.keys[i])){
    keys.forEach((k,i)=>entries.get(k).el.style.setProperty('order',i,'important'))
   }
  }else if(keys.some((k,i)=>k!==group.keys[i])){
   const slots=group.keys.map(k=>{
    const item=entries.get(k),slot=document.createComment('slot')
    const position=item.el.artSlot||item.el
    position.before(slot)
    return slot
   })
   keys.forEach((k,i)=>{
    const {el,after}=entries.get(k)
    if(k===group.keys[i])slots[i].remove()
    else if(after)slots[i].replaceWith(el,after)
    else slots[i].replaceWith(el.artSlot||el)
   })
  }
  group.keys=keys
 }
 function apply(order={},legacy=''){
  extras()
  for(const group of groups.values()){
   const {id,entries}=group
   const defaults=[...entries.keys()]
   let keys=defaults
   if(order[id]){
    // Preserve original slots for newly enabled items and skip unavailable ones.
    const present=order[id].filter(k=>entries.has(k)),known=new Set(present)
    let i=0
    keys=defaults.map(k=>known.has(k)?present[i++]:k)
   }else if(id==='sections'&&entries.has('guest-photos')&&(legacy==='end'||entries.has(legacy)&&legacy!=='guest-photos')){
    keys=defaults.filter(k=>k!=='guest-photos')
    keys.splice(legacy==='end'?keys.length:keys.indexOf(legacy),0,'guest-photos')
   }
   move(group,keys)
  }
 }
 return {apply,groups,names,cover}
}
