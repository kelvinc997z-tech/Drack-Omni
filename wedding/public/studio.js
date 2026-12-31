const studioThemes={classic:'Premiere',paper:'Paper Atelier',embun:'Embun Pagi'}
const studioTool=(id,symbol,title,label='')=>`<button type="button" id="${id}" title="${title}" aria-label="${title}" class="ghost">${icon(symbol)}${label}</button>`
function studioPanel(config){
 const active=config.theme?.layout||'classic'
 return `<div id="studio">
  <div class="studio-bar">
   <select id="design-theme" aria-label="Tema yang diedit">${Object.entries(studioThemes).map(([id,title])=>`<option value="${id}" ${active===id?'selected':''}>${title}${active===id?' · aktif':''}</option>`).join('')}</select>
   <div class="row history">${studioTool('undo','undo-2','Urungkan')}${studioTool('redo','redo-2','Ulangi')}</div>
   <small id="design-state" role="status"></small>
   <button id="publish">${icon('save')} Simpan</button>
  </div>
  <div class="studio-body">
   <div class="art-desk">
    <div class="stage-tabs"><button id="all-tab">Semua</button><button id="cover-tab">Sampul</button><button id="intro-tab" hidden>Intro</button><button id="inside-tab">Isi undangan</button></div>
    <iframe id="canvas" title="Kanvas undangan"></iframe>
    <small>Seret aset ke bagian lain · Tahan di tepi untuk menggulir</small>
   </div>
   <div class="inspector">
    ${designPanel()}
    <button id="ornament-library" type="button">${icon('flower-2')} Koleksi pernikahan ${icon('plus')}</button>
    <div class="studio-add">${studioTool('add-text','type','Tambah teks','Teks')}${studioTool('add-photo','image-plus','Tambah foto','Foto')}
     ${studioTool('add-shape','shapes','Tambah bentuk','Bentuk')}
     <input hidden id="new-file" type="file" accept="image/jpeg,image/png,image/webp">
    </div>
    <div id="shape-list" hidden>${Object.entries(studioShapes).map(([key,[name,symbol]])=>`<button class="ghost" data-shape="${key}">${icon(symbol)}${name}</button>`).join('')}</div>
    <details id="guest-position"><summary>${icon('list-ordered')} Urutan bagian & elemen</summary><div id="order-content"></div></details>
    <label>Lapisan<select id="layers"></select></label>
    <div id="properties"></div>
    <p class="studio-info">Tata letak disimpan per tema. Nama dan data acara dipakai bersama di semua tema. Saat mengganti foto, pilih satu elemen atau semua pemakaian foto tersebut. Pilih tema aktif di <a href="#theme">Tema & fitur</a>.</p>
   </div>
  </div></div>`
}

function mountStudio(){
 const frame=$('#canvas'),layoutSelect=$('#design-theme'),panel=$('#properties')
 let layout,board,doc,win,inside=false,selected,history,index,lastChange,move,handle
 let draft,initial
 const files=new Map()
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
 const current=()=>board?.assets.get(selected)||board?.vectors.parts.get(selected)
 const ownerId=()=>current()?.scene?.owner.id||selected
 const props=()=>draft.layers[selected]||{}
 const help=$('#design-help'),instruction=$('#instruction'),applyHelp=$('#run-design'),result=$('#design-result')
 function openHelp(){
  help.open=true
  instruction.focus()
  help.scrollIntoView({block:'nearest'})
 }
 if(showDesignHelp){
  showDesignHelp=false
  instruction.value=pendingDesign
  pendingDesign=''
  openHelp()
 }
 for(const btn of help.querySelectorAll('.suggestions button'))btn.onclick=()=>{
  instruction.value=btn.textContent
  instruction.focus()
 }
 instruction.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();applyHelp.click()}
 }
 function applyPlan(actions,catalog,sections){
  const base=draft,chosen=current(),original=selected
  let focus=chosen?.id,destination
  const keys=[...board.order.groups.get('sections').keys]
  const checkArea=id=>{
   if(!Object.hasOwn(sections,id))throw Error('Bagian tidak ditemukan di tema ini.')
   return id
  }
  const percent=n=>Number.isFinite(n)?clamp(n,0,100):50
  const textValue=op=>{
   if(typeof op.content!=='string'||!op.content.trim()||op.content.length>1500)throw Error('Teks kosong atau terlalu panjang.')
   return op.content.trim()
  }
  draft=structuredClone(base)
  try{
   for(const op of actions){
    if(op.type==='style'){
     const style=designStyle(op,catalog)
     const items=op.target==='selected'||!op.target?[chosen].filter(Boolean):[...board.assets.values()].filter(a=>{
      if(!a.text||op.section&&a.area!==checkArea(op.section))return false
      if(op.target==='names')return a.kind==='text'&&['2','3','12'].includes(a.key)||a.key==='intro-title'
      if(op.target==='titles')return a.el.matches('h1,h2,h3')||a.kind==='text'&&['39','58','65','85','91','93','106','121'].includes(a.key)
      return op.target==='allText'
     })
     if(!items.length)throw Error('Pilih elemen di kanvas terlebih dahulu.')
     if(!Object.keys(style).length)throw Error('Sebutkan font, warna, atau ukuran yang diinginkan.')
     for(const item of items){
      if(item.kind==='vector'||item.background||!item.text&&('font' in style||'size' in style||'bold' in style||'italic' in style))throw Error('Pilih teks atau seluruh ilustrasi yang ingin diubah.')
      draft.layers[item.id]={...draft.layers[item.id],...style}
     }
     focus=items.find(a=>a.id===original)?.id||items[0].id
    }else if(op.type==='text'){
     if(!chosen?.text)throw Error('Pilih teks di undangan dulu.')
     const content=textValue(op)
     if(chosen.kind==='option'&&chosen.key!=='familyList'&&content.length>250)throw Error('Maksimal 250 karakter untuk teks ini.')
     if(['option','text'].includes(chosen.kind))draft.changes[chosen.kind][chosen.key]=content
     else draft.layers[chosen.id]={...draft.layers[chosen.id],content}
     focus=chosen.id
    }else if(op.type==='move'){
     if(!chosen?.transfer&&chosen?.kind!=='extra')throw Error('Pilih aset yang bisa dipindah, misalnya foto, judul, atau ornamen.')
     placeAsset(chosen,checkArea(op.section),percent(op.left),percent(op.top))
     focus=chosen.id
    }else if(op.type==='order'){
     const from=keys.indexOf(op.section)
     if(from<0||op.before===op.section||op.before!=='end'&&!keys.includes(op.before))throw Error('Pilih dua bagian isi undangan yang berbeda.')
     keys.splice(from,1)
     keys.splice(op.before==='end'?keys.length:keys.indexOf(op.before),0,op.section)
     draft.order.sections=keys
     draft.mediaBefore=''
     destination=op.section
     focus=null
    }else if(op.type==='add'||op.type==='ornament'){
     const anchor=checkArea(op.section||areaAtCenter()[0])
     const layer={anchor,top:percent(op.top),left:percent(op.left),z:12}
     if(op.type==='add'){
      Object.assign(layer,{content:textValue(op),size:19,color:layout==='classic'?'#ffffff':'#354332',width:76},designStyle(op,catalog))
     }else{
      if(!Object.hasOwn(weddingArt.items,op.ornament))throw Error('Ornamen belum ada dalam koleksi.')
      Object.assign(layer,{ornament:op.ornament,tone:'rose',width:weddingArt.items[op.ornament].width})
     }
     focus='extra-'+crypto.randomUUID()
     draft.layers[focus]=layer
    }else throw Error('Perintah belum didukung di editor ini.')
   }
   if(JSON.stringify(draft)===JSON.stringify(base)){draft=base;return false}
   if(JSON.stringify(draft.layers).length>150000)throw Error('Kapasitas desain penuh. Kurangi jumlah perubahan.')
   renderChanges()
   const area=board.assets.get(focus)?.area||destination
   showPage(inside==='all'&&area!=='intro'?'all':pageFor(area),focus)
   if(focus)choose(focus,true)
   else board.areas.get(destination)?.scrollIntoView({block:'center',behavior:'instant'})
   refreshOrder()
   checkpoint()
   return true
  }catch(err){
   draft=base
   selected=original
   renderChanges()
   throw err
  }
 }
 applyHelp.onclick=async()=>{
  const prompt=instruction.value.trim()
  if(!prompt||!board||saving)return instruction.focus()
  const version=board,start=index,id=selected,a=current()
  const sections=Object.fromEntries([board.order.cover,...board.order.groups.get('sections').keys].map(k=>[k,board.order.names[k]||k]))
  const example=a?.text&&$('#include-text input').checked?(a.field||a.el).textContent.slice(0,700):''
  applyHelp.disabled=true
  result.textContent='Menyiapkan pratinjau…'
  try{
   const catalog=await weddingFonts.catalog()
   const quick=quickDesign(prompt,sections,catalog)
   const names=/\b(?:kedua )?nama (?:kedua )?(?:mempelai|pengantin|pasangan)\b/i.test(prompt)&&!/\b(?:pria|wanita|perempuan|laki-laki)\b/i.test(prompt)
   const selection=names?'names':a?.text?'text':a?'graphic':'none'
   const plan=quick?{actions:quick}:await api('design-help',{prompt,sections,selection,example})
   // Explicit group requests take precedence over a single focused layer.
   if(names)for(const op of plan.actions||[]){
    if(op.type!=='style')continue
    if(!op.target||op.target==='selected')op.target='names'
    if(op.target==='names'&&/\b(?:di |pada |bagian )(?:sampul|cover)\b/i.test(prompt)&&!/\bsampul dalam\b/i.test(prompt))op.section=board.order.cover
   }
   if(board!==version||start!==index||selected!==id||saving||move||!help.isConnected||instruction.value.trim()!==prompt)throw Error('Kanvas sudah berubah. Jalankan kembali permintaan.')
   if(plan.unavailable)throw Error('AI belum tersedia. Coba perintah cepat di atas.')
   if(!plan.actions?.length){result.textContent=plan.message||'Coba sebutkan bagian dan perubahan yang diinginkan.';return}
   const changed=applyPlan(plan.actions,catalog,sections)
   result.textContent=changed?`${quick?'Perintah cepat':'AI'} · ${plan.actions.length} perubahan di kanvas. Periksa lalu simpan, atau tekan Urungkan.`:'Tampilan sudah sesuai.'
   if(changed){
    const first=document.createElement('strong')
    first.textContent=prompt.length>104?prompt.slice(0,101)+'…':prompt
    result.prepend(first)
    instruction.value=''
   }
  }catch(err){result.textContent=err.message}
  finally{applyHelp.disabled=false}
 }
 function updateStatus(){
  dirty=JSON.stringify(draft)!==initial
  $('#design-state').textContent=dirty?'Belum disimpan':'Tersimpan'
  $('#undo').disabled=!index
  $('#redo').disabled=index===history.length-1
  $('#publish').disabled=!dirty||saving
 }
 function checkpoint(key){
  const now=Date.now()
  if(key&&lastChange?.key===key&&now-lastChange.at<700&&index===history.length-1)history.pop()
  else history.splice(index+1)
  history.push({draft:structuredClone(draft),selected,inside})
  if(history.length>65)history.shift()
  index=history.length-1
  lastChange={key,at:now}
  updateStatus()
 }
 function placeHandle(){
  if(!handle)return
  const a=current(),r=a?.el.getBoundingClientRect()
  handle.hidden=!!move?.ghost||(!r?.width&&!r?.height)||a.background||props().hidden||r.bottom<0||r.top>win.innerHeight||r.left>win.innerWidth||r.right<0
  if(!handle.hidden){
   handle.style.left=Math.min(win.innerWidth-12,r.right+3)+'px'
   handle.style.top=Math.min(win.innerHeight-12,r.bottom+3)+'px'
  }
 }
 function renderChanges(){
  board.draw(draft.layers,draft.changes)
  board.order.apply(draft.order,draft.mediaBefore)
  doc.querySelectorAll('.art-selected').forEach(el=>el.classList.remove('art-selected'))
  current()?.el.classList.add('art-selected')
  placeHandle()
 }
 function restore(step){
  if(!history[index+step]||saving||move)return
  const state=history[index+=step]
  const ordering=JSON.stringify(draft.order)!==JSON.stringify(state.draft.order)||draft.mediaBefore!==state.draft.mediaBefore
  draft=structuredClone(state.draft)
  lastChange=null
  renderChanges()
  showPage(state.inside,state.selected)
  if(state.focusPlacement&&current())choose(selected,true)
  if(ordering){
   $('#guest-position').open=true
   reveal(board.order.groups.get(scope)?.entries.get(focusKey))
  }
  refreshOrder()
  updateStatus()
 }
 $('#undo').onclick=()=>restore(-1)
 $('#redo').onclick=()=>restore(1)
 function startLayout(){
  applyHelp.disabled=true
  result.textContent=''
  layout=layoutSelect.value
  selected=null
  board=null
  inside=false
  draft={order:structuredClone(D.config.orders?.[layout]||{}),mediaBefore:D.config.mediaBefore?.[layout]||'',layers:structuredClone(D.config.artwork?.[layout]||{}),changes:{text:{},photo:{},album:{},link:{},option:{}}}
  initial=JSON.stringify(draft)
  history=[]
  index=-1
  checkpoint()
  panel.textContent='Memuat kanvas…'
  $('#order-content').replaceChildren()
  frame.src='/?preview=1&studio=1&theme='+layout
 }
 layoutSelect.onchange=()=>{
  if(!discard()){layoutSelect.value=layout;return}
  scope='sections'
  focusKey=null
  startLayout()
 }
 const pageFor=area=>area==='intro'?'intro':area!==board.order.cover
 function listLayers(){
  const items=[...board.assets.values()].filter(a=>{
   const page=pageFor(a.el.closest('[data-area]')?.dataset.area)
   return inside==='all'?page!=='intro':page===inside
  })
  items.sort((a,b)=>a.el.compareDocumentPosition(b.el)&4?-1:1)
  const categories=new Map()
  const select=$('#layers')
  select.replaceChildren(new Option('Pilih elemen…',''))
  for(const a of items){
   const {kind,key,el}=a
   let name=a.text?(a.field||el).textContent:({extra:'Foto tambahan',decor:'Dekorasi · '+key,album:'Album · '+el.alt,link:'Tautan · '+key,photo:'Foto · '+(D.fields[key]?.label||key)})[kind]
   if(a.ornament)name='Aset · '+weddingArt.items[a.ornament].title
   else if(a.scene)name='Vektor · '+(a.shape?studioShapes[a.shape][0]:a.scene.title)
   const area=el.closest('[data-area]')?.dataset.area
   if(a.background)name='Latar bagian'
   if(a.key==='clock')name='Hitung mundur'
   if(key.startsWith('memory-'))name=el.tagName==='VIDEO'?'Video tamu':'Foto tamu'
   if(!categories.has(area)){
    const group=document.createElement('optgroup')
    group.label=board.order.names[area]||'Lainnya'
    categories.set(area,group)
    select.append(group)
   }
   if(name?.length>42)name=name.slice(0,40)+'…'
   categories.get(area).append(new Option((draft.layers[a.id]?.hidden?'◌ ':'')+(name||'Teks kosong'),a.id))
  }
  select.value=ownerId()||''
 }
 function choose(id,reveal=false){
  selected=id
  $('#include-text').hidden=!current()?.text
  $('#include-text input').checked=false
  doc.querySelectorAll('.art-selected').forEach(el=>el.classList.remove('art-selected'))
  const a=current()
  if(a){
   a.el.classList.add('art-selected')
   if(reveal){
    const details=a.el.closest('details')
    if(details)details.open=true
    a.el.scrollIntoView({block:'center',behavior:'instant'})
   }
  }
  placeHandle()
  $('#layers').value=ownerId()||''
  inspect()
 }
 $('#layers').onchange=e=>choose(e.target.value,true)
 function showPage(next,id){
  if(!board)return
  const classic=layout==='classic'
  const cover=doc.querySelector(classic?'.dl-cover':'article.cover')
  const content=doc.querySelector(classic?'.dl-content':'article.inside')
  cover.hidden=next!==false&&next!=='all'
  content.hidden=next!==true&&next!=='all'
  $('#all-tab').ariaPressed=String(next==='all')
  $('#intro-tab').hidden=!classic
  if(classic)doc.querySelector('#premiere').open=next==='intro'
  $('#intro-tab').ariaPressed=String(next==='intro')
  if(next!==inside||!id)win.scrollTo({top:0,behavior:'instant'})
  inside=next
  $('#inside-tab').ariaPressed=String(next===true)
  $('#cover-tab').ariaPressed=String(!next)
  selected=id||null
  listLayers()
  choose(selected)
 }
 $('#all-tab').onclick=()=>{
  $('#guest-position').open=false
  showPage('all')
 }
 $('#intro-tab').onclick=()=>{
  $('#guest-position').open=false
  showPage('intro')
 }
 $('#inside-tab').onclick=()=>board&&$('#guest-position').open?switchScope('sections'):showPage(true)
 $('#cover-tab').onclick=()=>board&&$('#guest-position').open?switchScope('flow-'+board.order.cover):showPage(false)
 let scope='sections',focusKey
 function reveal(item){
  const group=board.order.groups.get(scope)
  if(!group||!item)return
  const content=pageFor(board.assets.get(item.id)?.area||group.area)
  if(content!==inside)showPage(content)
  if(item.id)choose(item.id,true)
  else{
   choose(null)
   item.el.scrollIntoView({block:'center',behavior:'instant'})
  }
  focusKey=item.key
  placeHandle()
 }
 function refreshOrder(){
  if(!board)return
  const container=$('#order-content')
  const {groups,names}=board.order
  if(!groups.has(scope))scope='sections'
  const group=groups.get(scope),keys=group.keys
  const scroll=container.querySelector('.sequence')?.scrollTop||0
  const title=group.title
  const more=key=>scope==='sections'&&[...groups.values()].find(g=>g.area===key)
  const rows=keys.map((key,i)=>{
   const item=group.entries.get(key)
   const a=board.assets.get(item.id)
   const text=item.name||(a?.ornament?weddingArt.items[a.ornament].title:a?.shape?studioShapes[a.shape][0]:a?.text?(a.field||a.el).textContent:item.el.textContent.trim().replace(/\s+/g,' '))||'Elemen '+(i+1)
   const thumb=item.el.matches('img')?item.el:item.el.querySelector('img')
   const sub=more(key)
   return `<div class="order-row${key===focusKey?' active':''}" data-key="${esc(key)}">
     <span class="grip">${icon('grip-vertical')}</span>
     <button class="name" title="${esc(text.slice(0,100))}">${thumb&&scope!=='sections'?`<img src="${esc(thumb.src)}" alt="">`:''}<span>${esc(text.slice(0,65))}</span></button>
     ${sub?`<button data-scope="${esc(sub.id)}" title="Atur isi" aria-label="Atur isi ${esc(text)}">${icon('layers')}</button>`:''}
     <button title="Naik" aria-label="Naik" data-step="-1" ${i===0?'disabled':''}>${icon('arrow-up')}</button>
     <button title="Turun" aria-label="Turun" data-step="1" ${i===keys.length-1?'disabled':''}>${icon('arrow-down')}</button></div>`
  })
  container.innerHTML=`<select id="sort-group" aria-label="Urutan yang diatur"></select>
    <p>${group.stack?'Lapisan teratas tampil di depan. Geser posisi di kanvas.':'Seret pegangan atau tekan panah. Ketuk nama untuk melihatnya.'}</p>
    <div class="sequence" role="group" aria-label="${esc(title)}">${rows.join('')}</div>
    <div class="spread">${scope==='sections'?'':`<button id="all-parts" class="ghost">Semua bagian</button>`}<button class="ghost" id="reset-order">${icon('rotate-ccw')} Urutan awal</button></div>`
  const select=$('#sort-group')
  select.add(new Option('Semua bagian','sections'))
  for(const area of [board.order.cover,...(layout==='classic'?['intro']:[]),...groups.get('sections').keys]){
   const options=document.createElement('optgroup')
   options.label=names[area]||area
   for(const g of groups.values())if(g.area===area)options.append(new Option(g.title,g.id))
   if(options.children.length)select.append(options)
  }
  select.value=scope
  select.onchange=()=>switchScope(select.value)
  if($('#all-parts'))$('#all-parts').onclick=()=>switchScope('sections')
  lucide.createIcons()
  const list=container.querySelector('.sequence'),nodes=[...list.children]
  list.scrollTop=scroll
  function position(from,to,reset=false){
   const key=keys[from]
   if(reset)delete draft.order[scope]
   else{
    const sorted=[...keys]
    sorted.splice(from,1)
    sorted.splice(to,0,key)
    draft.order[scope]=sorted
   }
   if(scope==='sections')draft.mediaBefore=''
   renderChanges()
   listLayers()
   reveal(group.entries.get(key))
   checkpoint()
   refreshOrder()
   const active=container.querySelector('.active')
   if(active){
    const view=active.parentElement,box=active.getBoundingClientRect(),bounds=view.getBoundingClientRect()
    if(box.top<bounds.top)view.scrollTop-=bounds.top-box.top
    if(box.bottom>bounds.bottom)view.scrollTop+=box.bottom-bounds.bottom
   }
  }
  $('#reset-order').onclick=()=>position(Math.max(0,keys.indexOf(focusKey)),0,true)
  nodes.forEach((row,i)=>{
   row.querySelector('.name').onclick=()=>{
    reveal(group.entries.get(keys[i]))
    nodes.forEach(n=>n.classList.toggle('active',n===row))
   }
   const sub=row.querySelector('[data-scope]')
   if(sub)sub.onclick=()=>switchScope(sub.dataset.scope)
   for(const btn of row.querySelectorAll('[data-step]'))btn.onclick=()=>position(i,i+Number(btn.dataset.step))
   const grip=row.querySelector('.grip')
   grip.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    const y=e.clientY,top=list.scrollTop,height=row.getBoundingClientRect().height
    let next=i,clientY=y,raf
    row.classList.add('moving')
    const update=()=>{
     if(!row.isConnected)return
     const bounds=list.getBoundingClientRect()
     if(clientY<bounds.top+16)list.scrollTop-=5
     if(clientY>bounds.bottom-16)list.scrollTop+=5
     const dy=clientY-y+list.scrollTop-top
     next=clamp(i+Math.round(dy/height),0,keys.length-1)
     nodes.forEach((el,j)=>{
      const distance=i===j?clamp(dy,-i*height,(keys.length-1-i)*height):j>=next&&j<i?height:j>i&&j<=next?-height:0
      el.style.translate='0 '+distance+'px'
     })
     raf=requestAnimationFrame(update)
    }
    grip.onpointermove=event=>clientY=event.clientY
    grip.onpointercancel=()=>{cancelAnimationFrame(raf);refreshOrder()}
    grip.onlostpointercapture=()=>{cancelAnimationFrame(raf);if(row.isConnected)refreshOrder()}
    grip.onpointerup=event=>{
     cancelAnimationFrame(raf)
     clientY=event.clientY
     update()
     cancelAnimationFrame(raf)
     if(next===i)refreshOrder()
     else position(i,next)
    }
    raf=requestAnimationFrame(update)
   }
  })
 }
 function switchScope(id){
  const changed=scope!==id
  scope=id
  if(changed||!$('#sort-group')){
   focusKey=null
   refreshOrder()
  }
  const group=board.order.groups.get(scope)
  $('#order-content .sequence').scrollTop=0
  showPage(pageFor(group.area))
  if(group.area)board.areas.get(group.area).scrollIntoView({block:'center',behavior:'instant'})
 }
 $('#guest-position').ontoggle=e=>{
  if(e.target.open&&board)switchScope(scope)
 }
 function measure(a){
  const unit=a.transfer,node=unit?.node||a.el
  const rect=node.getBoundingClientRect(),zoom=node.currentCSSZoom||1
  const area=board.areas.get(a.area).getBoundingClientRect()
  const width=node.offsetWidth*zoom||rect.width,height=node.offsetHeight*zoom||rect.height
  const size={}
  if(width&&area.width){
   size.boxWidth=clamp(100*width/area.width,1,150)
   if(unit?.framed&&height)size.boxRatio=clamp(width/height,.001,1000)
  }
  return {node,rect,size}
 }
 function placeAsset(a,anchor,left,top,size){
  const unit=a.transfer,id=unit?.id||a.id
  const dimensions=unit&&!unit.box?size||measure(a).size:{}
  const percent=v=>clamp(Math.round(v*1000)/1000,0,100)
  draft.layers[id]={...draft.layers[id],...dimensions,anchor,left:percent(left),top:percent(top),x:0,y:0}
  if(id!==a.id&&draft.layers[a.id])Object.assign(draft.layers[a.id],{x:0,y:0})
 }
 function finishPlacement(a,reveal){
  Object.assign(history[index],{inside,selected:a.id,focusPlacement:true})
  renderChanges()
  const target=pageFor(a.area)
  if(target!==inside&&(inside!=='all'||target==='intro'))showPage(target,selected)
  listLayers()
  choose(a.id,reveal)
  refreshOrder()
  checkpoint()
  history[index].focusPlacement=true
 }
 // The floating preview stays in viewport coordinates, outside clipped photo
 // frames. Only the final drop changes the live node and the undo history.
 function startPreview(d){
  const {node,rect:r}=d
  const ghost=doc.createElement('div'),label=doc.createElement('div')
  ghost.id='drag-asset';label.id='drop-label'
  ghost.setAttribute('aria-hidden','true')
  const copy=node.cloneNode(true)
  const css=win.getComputedStyle(node)
  for(const k of ['font-family','font-size','line-height','font-style','font-weight','letter-spacing','color','text-align','text-transform','object-fit','border-radius','background-color','object-position']){
   copy.style.setProperty(k,css.getPropertyValue(k),'important')
  }
  const zoom=node.currentCSSZoom||1
  for(const el of [copy,...copy.querySelectorAll('*')]){
   el.removeAttribute('id')
   el.classList.remove('art-selected')
   el.removeAttribute('data-art')
  }
  ghost.style.width=r.width+'px'
  ghost.style.height=r.height+'px'
  for(const [k,v] of Object.entries({zoom,position:'relative',inset:'auto',display:css.display==='inline'?'block':css.display,margin:'0',width:r.width/zoom+'px',height:r.height/zoom+'px','max-width':'none','max-height':'none',transform:'none',translate:'none',scale:'none','box-sizing':'border-box'}))copy.style.setProperty(k,v,'important')
  ghost.append(copy)
  doc.body.append(ghost,label)
  node.classList.add('drag-origin')
  handle.hidden=true
  Object.assign(d,{ghost,label})
 }
 function previewAt(d){
  const x=d.clientX,y=d.clientY
  const left=d.rect.left+x-d.x,top=d.rect.top+y-d.y
  d.ghost.style.left=left+'px'
  d.ghost.style.top=top+'px'
  const hit=[...board.areas].find(([id,host])=>{
   if(id==='intro'||y<0||y>win.innerHeight)return false
   const b=host.getBoundingClientRect()
   return b.height&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom
  })
  if(d.host!==hit?.[1]){
   d.host?.classList.remove('drop-zone')
   d.host=hit?.[1]
   d.host?.classList.add('drop-zone')
  }
  d.label.textContent=hit?(hit[0]===d.a.area?'Geser di ':'Pindah ke ')+(board.order.names[hit[0]]||hit[0]):'Lepaskan di dalam bagian'
 }
 function scrollDrag(d){
  if(move!==d||!d.ghost)return
  const edge=54,y=d.clientY,h=win.innerHeight
  const speed=y<edge?y-edge:y>h-edge?y-(h-edge):0
  if(speed){
   win.scrollBy(0,clamp(speed*.28,-16,16))
   previewAt(d)
  }
  d.raf=win.requestAnimationFrame(()=>scrollDrag(d))
 }
 function closePreview(d,commit){
  win.cancelAnimationFrame(d.raf)
  d.ghost.remove()
  d.label.remove()
  d.node.classList.remove('drag-origin')
  d.host?.classList.remove('drop-zone')
  if(!commit||!d.host){
   win.scrollTo({top:d.scroll,behavior:'instant'})
   placeHandle()
   return
  }
  const a=d.a,anchor=d.host.dataset.area
  const dx=d.clientX-d.x,dy=d.clientY-d.y
  const x=d.rect.left+d.rect.width/2+dx,y=d.rect.top+d.rect.height/2+dy
  if(anchor===a.area&&!a.transfer?.box&&a.kind!=='extra'){
   patch({x:clamp(Math.round(d.left+dx/d.zoom),-1500,1500),y:clamp(Math.round(d.top+(dy+win.scrollY-d.scroll)/d.zoom),-2000,2000)})
  }else{
   const b=d.host.getBoundingClientRect()
   placeAsset(a,anchor,100*(x-b.left)/b.width,100*(y-b.top)/b.height,d.size)
  }
  finishPlacement(a,false)
  // Removing a block from normal flow may shorten the section above the drop.
  const r=d.node.getBoundingClientRect()
  if(a.transfer?.box)win.scrollBy(0,r.top+r.height/2-y)
  placeHandle()
 }
 function areaAtCenter(){
  const y=win.innerHeight/2
  return [...board.areas.entries()].find(([,el])=>{
   const r=el.getBoundingClientRect()
   return r.top<=y&&r.bottom>=y
  })||[...board.areas.entries()].find(([,el])=>el.getBoundingClientRect().height>0)
 }
 function add(src,shape,ornament,tone){
  if(!board)return
  $('#guest-position').open=false
  const [anchor,host]=areaAtCenter()
  const r=host.getBoundingClientRect()
  const top=clamp(Math.round(100*(win.innerHeight/2-r.top)/r.height),5,95)
  selected='extra-'+crypto.randomUUID()
  if(ornament){
   draft.layers[selected]={anchor,top,ornament,tone,width:weddingArt.items[ornament].width,z:12}
  }else if(shape){
   draft.layers[selected]={anchor,top,shape,width:25,z:12}
   renderChanges()
   selected=current().scene.objects[0].id
  }else draft.layers[selected]={anchor,top,width:src?46:70,z:12,...(src?{src}:{content:'Teks baru',size:24,color:layout==='classic'?'#ffffff':'#354332'})}
  renderChanges();listLayers();choose(selected);refreshOrder();checkpoint()
  if(!src&&!shape&&!ornament)$('#content').select()
 }
 $('#ornament-library').onclick=()=>{
  if(!board)return
  openOrnaments((id,tone)=>{
   $('#guest-position').open=false
   add(null,null,id,tone)
  })
 }
 function localFile(file){
  if(!file)return
  if(file.size>20000000){note('Pilih foto maksimal 20 MB.');return}
  const src=URL.createObjectURL(file)
  files.set(src,file)
  return src
 }
 $('#add-shape').onclick=()=>{
  const options=$('#shape-list')
  options.hidden=!options.hidden
  $('#add-shape').ariaPressed=String(!options.hidden)
 }
 $('#shape-list').onclick=e=>{
  const shape=e.target.closest('[data-shape]')?.dataset.shape
  if(!shape)return
  add(null,shape)
  $('#add-shape').click()
 }
 $('#add-text').onclick=()=>add()
 $('#add-photo').onclick=()=>$('#new-file').click()
 $('#new-file').onchange=e=>{
  const src=localFile(e.target.files[0])
  if(src)add(src)
  e.target.value=''
 }
 function inspect(){
  const a=current()
  if(!a){
   panel.innerHTML=`<div class="studio-tip">${icon('mouse-pointer-2')}<b>Pilih teks, foto, atau dekorasi</b><p>Pilih Semua untuk menyeret aset dari sampul ke isi undangan. Di ponsel, ketuk aset dulu lalu seret. Ketuk lagi untuk mengedit bagian vektor.</p></div>`
   lucide.createIcons()
   return
  }
  const {el,kind,key,text,background}=a,p=props(),css=win.getComputedStyle(a.field||el)
  const number=(field,label,min,max,fallback,step=1)=>`<label>${label}<input type="number" data-prop="${field}" min="${min}" max="${max}" step="${step}" value="${p[field]??fallback}"></label>`
  const toggle=(field,symbol,name,pressed)=>`<button data-toggle="${field}" title="${name}" aria-label="${name}" aria-pressed="${!!pressed}" class="ghost">${icon(symbol)}</button>`
  const color=(field,label,fallback)=>`<label>${label}<input type="color" data-prop="${field}" value="${p[field]||fallback}"></label>`
  const rgb=css.color.match(/\d+/g)?.slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join('')
  const vector=kind==='vector',shape=a.scene?.owner.shape
  const peers=vector?board.vectors.ordered(a,draft.layers):[]
  const geometry=vector?board.vectors.geometry(a):null
  const link=!vector&&el.closest('[data-link]')?.dataset.link
  const photo=!text&&!a.ornament&&!shape&&(kind==='photo'||kind==='album'||(kind==='extra'&&!text)||background||el.tagName==='svg'||el.tagName==='IMG'&&!key.startsWith('memory-'))
  const replaceScope=(kind==='photo'||kind==='album')&&(background||el.tagName==='IMG')
  const src=p.src||draft.changes[kind]?.[key]||el.getAttribute('src')||(kind==='photo'?pic(key):'')
  const fonts=[...new Set([p.font,...weddingFonts.picks,...weddingFonts.bundled].filter(Boolean))]
  const font=css.fontFamily.split(',')[0].replace(/["']/g,'')
  const unit=a.transfer
  const movable=unit||kind==='extra'
  const position=unit?draft.layers[unit.id]||{}:p
  const protectedButton=!vector&&!!el.closest('#open,.obtn-widget')
  panel.innerHTML=`<div class="spread tools"><b>${vector?esc(a.name):a.scene?'Ilustrasi':text?'Teks':background?'Latar':photo?'Foto':link?'Tautan':'Dekorasi'}</b>
    <div class="row">${studioTool('reset-layer','rotate-ccw','Atur ulang tampilan')}${kind==='extra'||shape?studioTool('delete-layer','trash-2','Hapus lapisan'):protectedButton?'':toggle('hidden',p.hidden?'eye':'eye-off',p.hidden?'Tampilkan':'Sembunyikan',p.hidden)}</div></div>
    ${movable?`<label>Pindah ke bagian<select id="asset-area">${[board.order.cover,...(layout==='classic'&&!unit?['intro']:[]),...board.order.groups.get('sections').keys].map(k=>`<option value="${esc(k)}" ${k===(position.anchor||unit?.source)?'selected':''}>${esc(board.order.names[k]||k)}</option>`).join('')}</select></label>`:''}
    ${unit&&position.anchor?`<button id="return-home" class="ghost">${icon('undo-2')} Kembali ke posisi asal</button>`:''}
    ${background?color('fill','Warna latar bagian','#ffffff'):''}
    ${a.ornament?`<label>Palet warna<select data-prop="tone">${Object.entries(weddingArt.tones).map(([id,[label]])=>`<option value="${id}" ${p.tone===id?'selected':''}>${label}</option>`).join('')}</select></label><button id="copy-art" class="ghost">${icon('copy')} Duplikat ornamen</button>`:''}
    ${vectorPicker(a,draft.layers)}
    ${peers.length>1?`<div class="pair"><button data-depth="-1" class="ghost" ${peers[0]===a?'disabled':''}>${icon('chevron-down')} Mundur</button><button data-depth="1" class="ghost" ${peers.at(-1)===a?'disabled':''}>${icon('chevron-up')} Maju</button></div>`:''}
    ${vector?vectorControls(a,p,css,number,toggle,color,geometry):''}
    ${replaceScope?`<label>Ganti foto untuk<select id="photo-scope"><option value="one">Elemen ini saja</option><option value="all">Semua pemakaian foto ini</option></select></label>`:''}
    ${photo?`<label class="replace">${src?`<img src="${esc(src)}" alt="">`:''}Ganti foto<input type="file" id="replace" accept="image/jpeg,image/png,image/webp"></label>`:''}
    ${text?`<textarea id="content" aria-label="Isi teks" rows="2" maxlength="${kind==='option'?key==='familyList'?1500:250:3000}">${esc((a.field||el).textContent)}</textarea>
     ${key==='6'?'<small>Nama contoh. Tamu melihat nama dari tautan pribadi.</small>':''}
     <button id="open-fonts" class="ghost">${icon('type')} Jelajahi semua font ${icon('chevron-right')}</button>
     <div class="type-row"><select aria-label="Jenis huruf" data-prop="font"><option value="">Font tema</option>${fonts.map(f=>`<option ${font===f?'selected':''}>${f}</option>`).join('')}</select>
      ${number('size','',6,180,Math.round(parseFloat(css.fontSize)))}</div>
     <div class="text-tools">${toggle('bold','bold','Tebal',parseInt(css.fontWeight)>550)}${toggle('italic','italic','Miring',css.fontStyle==='italic')}
     ${['left','center','right'].map((k,i)=>toggle(k,'align-'+k,['Rata kiri','Rata tengah','Rata kanan'][i],css.textAlign===k)).join('')}</div>
     <div class="pair">${color('color','Warna teks','#'+(rgb||'222222'))}${color('fill','Warna latar','#ffffff')}
     ${number('spacing','Jarak huruf',-5,30,parseFloat(css.letterSpacing)||0,.1)}${number('leading','Jarak baris',.6,4,+(parseFloat(css.lineHeight)/parseFloat(css.fontSize)||1.3).toFixed(2),.05)}</div>`:''}
    ${link?`<label>Tautan HTTPS<input id="href" type="url" value="${esc(draft.changes.link[link]??val(link))}"></label>`:''}
    ${kind==='decor'&&!background&&(!a.scene||['sprig','conservatory','birds'].includes(el.classList[0]))?color(el.tagName==='svg'?'color':'fill','Warna dekorasi','#d7a78f'):''}
    <h3>Posisi & ukuran</h3><div class="pair">
    ${number('x','X',-1500,1500,0)}${number('y','Y',-2000,2000,0)}
    ${number('scale','Skala (%)',10,400,100)}${background?'':number('angle','Rotasi (°)',-180,180,0)}
    ${background?'':number('opacity','Opasitas (%)',0,100,Math.round(css.opacity*100))+(vector?'':number('z','Kedalaman',0,99,Math.max(0,parseInt(css.zIndex)||0)))}
    ${kind==='extra'?number('width','Lebar (%)',5,100,55):''}</div>`
  lucide.createIcons()
  for(const select of panel.querySelectorAll('.vector-picker select')){
   select.onchange=()=>choose(select.value,true)
  }
  for(const btn of panel.querySelectorAll('[data-depth]'))btn.onclick=()=>{
   const i=peers.indexOf(a),j=i+Number(btn.dataset.depth)
   const other=peers[j]
   if(!other)return
   for(const [part,rank] of [[a,j],[other,i]]){
    const p=draft.layers[part.id]??={}
    if(rank===part.rank)delete p.rank
    else p.rank=rank
    if(!Object.keys(p).length)delete draft.layers[part.id]
   }
   renderChanges();inspect();checkpoint()
  }
  if(geometry)editControlPoints(a,geometry,p,(points,commit)=>{
   if(points)patch({points})
   else delete props().points
   renderChanges()
   if(commit)checkpoint()
   if(!points){inspect();$('#points').open=true}
  })
  panel.querySelector('[data-prop=size]')?.setAttribute('aria-label','Ukuran huruf')
  if($('#open-fonts'))$('#open-fonts').onclick=()=>openFonts((a.field||el).textContent,font,name=>{
   if(a!==current()||saving)return
   patch({font:name})
   renderChanges();inspect();checkpoint()
  })
  if($('#asset-area'))$('#asset-area').onchange=e=>{
   placeAsset(a,e.target.value,50,50)
   finishPlacement(a,true)
  }
  if($('#return-home'))$('#return-home').onclick=()=>{
   for(const k of ['anchor','top','left','boxWidth','boxRatio','x','y'])delete position[k]
   if(!Object.keys(position).length)delete draft.layers[unit.id]
   finishPlacement(a,true)
  }
  if($('#copy-art'))$('#copy-art').onclick=()=>{
   const id='extra-'+crypto.randomUUID()
   draft.layers[id]={...props(),x:clamp((p.x||0)+14,-1500,1500),y:clamp((p.y||0)+14,-2000,2000)}
   for(const [name,values] of Object.entries(draft.layers)){
    if(name.startsWith('vector-'+selected+'_'))draft.layers[name.replace(selected,id)]=structuredClone(values)
   }
   selected=id
   renderChanges();listLayers();choose(id);refreshOrder();checkpoint()
  }
  function clearParts(id){
   for(const key of Object.keys(draft.layers))if(key.startsWith('vector-'+id+'_'))delete draft.layers[key]
  }
  $('#reset-layer').onclick=()=>{
   if(kind==='extra'){
    const {anchor,top,content,src,shape,ornament}=props()
    if(ornament||shape)clearParts(selected)
    draft.layers[selected]={anchor,top,...(ornament?{ornament,width:weddingArt.items[ornament].width,z:12,tone:'rose'}:shape?{shape,width:25}:src?{src}:{content})}
   }else delete draft.layers[selected]
   if(unit&&position.anchor&&unit.id===selected){finishPlacement(a,true);return}
   renderChanges();inspect();listLayers();checkpoint()
  }
  if($('#delete-layer'))$('#delete-layer').onclick=()=>{
   const id=ownerId()
   clearParts(id)
   delete draft.layers[id];selected=null
   renderChanges();listLayers();inspect();refreshOrder();checkpoint()
  }
  if($('#replace'))$('#replace').onchange=e=>{
   const url=localFile(e.target.files[0])
   if(!url)return
   if((kind==='photo'||kind==='album')&&$('#photo-scope')?.value!=='one'){
    delete props().src
    draft.changes[kind][key]=url
   }else patch({src:url})
   renderChanges();inspect();refreshOrder();checkpoint()
  }
  if($('#content'))$('#content').onchange=refreshOrder
  if($('#content'))$('#content').oninput=e=>{
   if(kind==='option'||kind==='text')draft.changes[kind][key]=e.target.value
   else patch({content:e.target.value})
   renderChanges();listLayers();checkpoint(selected+'-content')
  }
  if($('#href'))$('#href').oninput=e=>{
   draft.changes.link[link]=e.target.value
   checkpoint(selected+'-href')
  }
 }
 function patch(values){draft.layers[selected]={...props(),...values}}
 panel.addEventListener('click',e=>{
  const btn=e.target.closest('[data-toggle]')
  if(!btn)return
  const key=btn.dataset.toggle
  if(key==='noFill'||key==='noStroke'){
   const prop=key==='noFill'?'fill':'stroke'
   const off=btn.ariaPressed!=='true'
   patch({[key]:off})
   if(!off){
    patch({[prop]:panel.querySelector('[data-prop='+prop+']').value})
    if(prop==='stroke'&&!parseFloat(win.getComputedStyle(current().el).strokeWidth))patch({lineWidth:1})
   }
  }else if(['left','center','right'].includes(key))patch({align:key})
  else patch({[key]:btn.ariaPressed!=='true'})
  renderChanges();inspect();listLayers();checkpoint()
 })
 panel.addEventListener('input',e=>{
  const t=e.target,k=t.dataset.prop
  if(!k||!selected)return
  if(!t.value)delete props()[k]
  else patch({[k]:t.type==='number'?clamp(+t.value,+t.min,+t.max):t.value})
  if(current().kind==='vector'&&(k==='fill'||k==='stroke')){
   const none=k==='fill'?'noFill':'noStroke'
   patch({[none]:false})
   panel.querySelector('[data-toggle='+none+']').ariaPressed='false'
   if(k==='stroke'&&!parseFloat(win.getComputedStyle(current().el).strokeWidth)){
    patch({lineWidth:1})
    panel.querySelector('[data-prop=lineWidth]').value=1
   }
  }
  renderChanges()
  if(current().kind==='vector'&&$('#path-preview')){
   const css=win.getComputedStyle(current().el)
   const path=$('#path-preview path')
   path.setAttribute('fill',css.fill)
   path.setAttribute('stroke',css.stroke==='none'?'#8f465b':css.stroke)
  }
  checkpoint(selected+k)
 })
 panel.addEventListener('change',e=>{
  const t=e.target
  if(t.type==='number'&&t.value)t.value=props()[t.dataset.prop]
 })
 function shortcut(e){
  if($('#admin-chat')?.open)return
  if(move){
   if(e.key==='Escape')move.cancel()
   return
  }
  if(page!=='studio'||saving||e.target.closest?.('textarea,input,select'))return
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();restore(e.shiftKey?1:-1)}
  if(!current())return
  const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
  if(!delta)return
  e.preventDefault()
  const n=e.shiftKey?10:1
  patch({x:clamp((props().x||0)+delta[0]*n,-1500,1500),y:clamp((props().y||0)+delta[1]*n,-2000,2000)})
  renderChanges();inspect();checkpoint(selected+'-arrow')
 }
 frame.onload=()=>{
  win=frame.contentWindow
  doc=frame.contentDocument
  function ready(){
   board=win.artboard
   if(!board||layout!==board.layout)return
   applyHelp.disabled=false
   handle=doc.createElement('div')
   handle.id='art-resize'
   handle.title='Seret untuk mengubah ukuran'
   doc.body.append(handle)
   win.addEventListener('scroll',placeHandle)
   win.addEventListener('resize',placeHandle)
   const css=doc.createElement('style')
   css.textContent=`
    *{user-select:none!important;scroll-behavior:auto!important;animation:none!important;transition:none!important}
    #art-resize{position:fixed;z-index:999999;width:16px;height:16px;transform:translate(-50%,-50%);box-sizing:border-box;border-radius:50%;border:2px solid #d54172;background:white;box-shadow:0 1px 4px #42071c52;cursor:nwse-resize;touch-action:none}
    #art-resize:before{content:'';position:absolute;inset:-6px}
    #premiere .cinema-lights,#premiere .shimmer{display:none}
    #premiere .cinema-couple{transform:translateX(-50%)}
    .wow,.inside section{animation:none!important;opacity:1!important;visibility:visible!important;transition:none!important}
    [data-art]{cursor:pointer!important}
    [data-placed]>*,[data-placed] [data-art]{pointer-events:auto!important}
    .drag-origin{visibility:hidden!important}
    .drop-zone{outline:2px solid #bf3d64!important;outline-offset:-3px!important}
    #drop-label{position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#692a42;color:white;border-radius:18px;padding:8px 14px;box-shadow:0 3px 10px #34132230;font:600 12px "DM Sans",sans-serif;white-space:nowrap;z-index:1000002;pointer-events:none}
    #drag-asset{position:fixed;z-index:1000001;pointer-events:none;opacity:.92;outline:2px solid #d54172;outline-offset:2px;filter:drop-shadow(0 6px 10px #42132625)}
    #drag-asset *{pointer-events:none!important}
    [data-art] img,img[data-art]{-webkit-user-drag:none}
    [data-art].art-selected [data-vector],[data-art].art-selected [data-vector] *{touch-action:none!important}
    svg [data-vector]{cursor:pointer;pointer-events:visiblePainted}
    .swallow[data-vector] path,svg.bi [data-vector],svg[data-art^=extra-] path{pointer-events:bounding-box}
    svg [data-vector]:hover:not(:has([data-vector]:hover)){outline:1px solid #d54172}
    [data-vector].art-selected{outline:2px solid #d54172!important;outline-offset:2px;cursor:move!important;touch-action:none}
    [data-vector].art-selected *{cursor:move!important;touch-action:none}
    [data-art]:has([data-vector]:hover):not(.art-selected){outline:none!important}
    svg[data-art^=extra-]{overflow:visible}
    svg[data-art^=extra-]:not(.art-selected){pointer-events:none!important}
    svg[data-art^=extra-] [data-vector]{pointer-events:visiblePainted}
    [data-art^=extra-],.art-selected{pointer-events:auto!important}
    [data-area][data-art].art-selected{touch-action:pan-y!important}
    [data-art]:hover:not(:has([data-art]:hover)){outline:1px dashed #d06685!important;outline-offset:3px}
    [data-art].art-selected{outline:2px solid #e75c8b!important;outline-offset:3px;cursor:move!important;touch-action:none}
    iframe{pointer-events:none}
   `
   doc.head.append(css)
   doc.querySelectorAll('details:not(:has(iframe))').forEach(el=>el.open=true)
   doc.querySelectorAll('.gw__panel').forEach(el=>el.hidden=false)
   showPage(inside,selected)
   refreshOrder()
   doc.fonts.ready.then(placeHandle)
   doc.fonts.addEventListener('loadingdone',placeHandle)
   doc.addEventListener('load',placeHandle,true)
   doc.addEventListener('keydown',shortcut)
   doc.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation()},true)
   doc.addEventListener('pointerdown',e=>{
    if(move||!e.isPrimary||e.button!==0||saving)return
    if(e.target===handle&&current()){
     e.preventDefault()
     handle.setPointerCapture(e.pointerId)
     const r=current().el.getBoundingClientRect()
     move={pointer:e.pointerId,cancel:()=>endDrag({pointerId:e.pointerId}),resize:true,x:e.clientX,y:e.clientY,w:r.width,h:r.height,scale:props().scale||100}
     return
    }
    const leaf=board.vectors.parts.get(e.target.closest('[data-vector]')?.dataset.vector)
    let part=leaf?.object,nextPart
    if(leaf&&(leaf.scene.owner.transfer||leaf.scene.owner.kind==='extra')&&(!current()?.object||current().scene!==leaf.scene)){
     if(current()===leaf.scene.owner)nextPart=part
     part=null
    }else if(leaf&&part===current()?.object){
     const path=[]
     for(let p=leaf;p;p=p.parent)path.unshift(p)
     const i=path.indexOf(current())
     // A tap descends one level. A drag moves the existing selection.
     if(i<0)part=path[1]||leaf
     else{part=current();nextPart=path[i+1]}
    }
    const el=part?.el||leaf?.scene.owner.el||e.target.closest('[data-art^="extra-"]')||e.target.closest('button,a')?.querySelector('[data-art]')||e.target.closest('[data-art]')
    if(!el||e.button!==0||saving)return
    const id=part?.id||el.dataset.art
    if(!part&&!board.assets.has(id))return
    const drag=e.pointerType!=='touch'||id===selected&&!board.assets.get(id)?.background
    choose(id)
    if(!drag)return
    e.preventDefault()
    doc.documentElement.setPointerCapture(e.pointerId)
    const inverse=part&&(part.wrapper||el).parentNode.getScreenCTM()?.inverse()
    const a=current(),canMove=(a.transfer||a.kind==='extra')&&inside!=='intro'
    move={pointer:e.pointerId,cancel:()=>endDrag({pointerId:e.pointerId}),nextPart,x:e.clientX,y:e.clientY,left:props().x||0,top:props().y||0,zoom:el.currentCSSZoom||1,inverse,
     a,scroll:win.scrollY,...(canMove?measure(a):{})}
   },true)
   doc.addEventListener('pointermove',e=>{
    if(!move||move.pointer!==e.pointerId||!current())return
    const dx=e.clientX-move.x,dy=e.clientY-move.y
    if(!move.changed&&Math.abs(dx)+Math.abs(dy)<3)return
    move.changed=true
    if(move.node){
     move.clientX=e.clientX
     move.clientY=e.clientY
     if(!move.ghost){
      startPreview(move)
      move.raf=win.requestAnimationFrame(()=>scrollDrag(move))
     }
     previewAt(move)
     return
    }
    if(move.resize){
     const {w,h}=move
     const scale=clamp(Math.round(move.scale*(1+2*(w*dx+h*dy)/(w*w+h*h))),10,400)
     patch({scale})
     renderChanges()
     panel.querySelector('[data-prop=scale]').value=scale
     return
    }
    const m=move.inverse
    const x=clamp(Math.round(move.left+(m?m.a*dx+m.c*dy:dx/move.zoom)),-1500,1500)
    const y=clamp(Math.round(move.top+(m?m.b*dx+m.d*dy:dy/move.zoom)),-2000,2000)
    patch({x,y})
    renderChanges()
    panel.querySelector('[data-prop=x]').value=x
    panel.querySelector('[data-prop=y]').value=y
   })
   function endDrag(e){
    if(!move||move.pointer!==e.pointerId)return
    const d=move,commit=e.type==='pointerup'
    move=null
    if(d.ghost){
     if(commit){d.clientX=e.clientX;d.clientY=e.clientY;previewAt(d)}
     closePreview(d,commit)
    }else if(d.changed&&commit)checkpoint()
    else if(d.changed){
     draft=structuredClone(history[index].draft)
     renderChanges()
     inspect()
    }else if(d.nextPart&&commit)choose(d.nextPart.id)
   }
   for(const type of ['pointerup','pointercancel','lostpointercapture'])doc.addEventListener(type,endDrag)
   win.addEventListener('blur',()=>move?.cancel())
  }
  if(win.artboard)ready()
  else win.addEventListener('artboard-ready',ready,{once:true})
 }
 document.onkeydown=shortcut
 window.addEventListener('hashchange',function cleanup(){
  if(page==='studio'&&location.hash==='#studio')return
  document.onkeydown=null
  for(const url of files.keys())URL.revokeObjectURL(url)
  window.removeEventListener('hashchange',cleanup)
 })
 $('#publish').onclick=async()=>{
  if(!dirty||saving)return
  const changes=draft.changes
  if(Object.values(changes.link).some(url=>!/^https:\/\/\S+$/i.test(url)))return note('Isi tautan dengan alamat HTTPS.')
  if(['heading','open'].some(k=>changes.option[k]?.trim()===''))return note('Isi judul dan tombol sampul.')
  saving=true
  $('#studio').inert=true
  $('#design-state').textContent='Menyimpan…'
  try{
   const layers=structuredClone(draft.layers)
   const data={design:{layout,layers,order:draft.order,mediaBefore:draft.mediaBefore},values:{...changes.text,...changes.link},albumUpdates:{}}
   if(Object.keys(changes.option).length)data.theme={...defaults,...D.config.theme,...changes.option}
   for(const [key,url] of Object.entries(changes.photo))data.values[key]=await upload(files.get(url))
   for(const [key,url] of Object.entries(changes.album))data.albumUpdates[key]=await upload(files.get(url))
   for(const layer of Object.values(layers))if(files.has(layer.src))layer.src=await upload(files.get(layer.src))
   await api('config',data)
   dirty=false
   const y=win.scrollY
   D=await api('admin')
   for(const url of files.keys())URL.revokeObjectURL(url)
   files.clear()
   const prev=inside,id=selected
   startLayout()
   inside=prev;selected=id
   frame.addEventListener('load',()=>{
    const w=frame.contentWindow,scroll=()=>w.scrollTo({top:y,behavior:'instant'})
    if(w.artboard)scroll()
    else w.addEventListener('artboard-ready',scroll,{once:true})
   },{once:true})
   note('Desain tersimpan')
  }finally{
   saving=false;$('#studio').inert=false;updateStatus()
  }
 }
 startLayout()
}
