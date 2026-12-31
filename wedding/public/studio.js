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
    <div class="stage-tabs"><button id="cover-tab">Sampul</button><button id="inside-tab">Isi undangan</button></div>
    <iframe id="canvas" title="Kanvas undangan"></iframe>
    <small>Klik objek · Klik lagi untuk memilih bagian</small>
   </div>
   <div class="inspector">
    <button id="ornament-library" type="button">${icon('flower-2')} Koleksi pernikahan ${icon('plus')}</button>
    <div class="studio-add">${studioTool('add-text','type','Tambah teks','Teks')}${studioTool('add-photo','image-plus','Tambah foto','Foto')}
     ${studioTool('add-shape','shapes','Tambah bentuk','Bentuk')}
     <input hidden id="new-file" type="file" accept="image/jpeg,image/png,image/webp">
    </div>
    <div id="shape-list" hidden>${Object.entries(studioShapes).map(([key,[name,symbol]])=>`<button class="ghost" data-shape="${key}">${icon(symbol)}${name}</button>`).join('')}</div>
    <details id="guest-position"><summary>${icon('list-ordered')} Posisi foto & video tamu</summary><div id="order-content"></div></details>
    <label>Lapisan<select id="layers"></select></label>
    <div id="properties"></div>
    <p class="studio-info">Tata letak disimpan per tema. Perubahan pada nama, foto dan isi acara berlaku di semua tema. Pilih tema aktif di <a href="#theme">Tema & fitur</a>.</p>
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
  handle.hidden=(!r?.width&&!r?.height)||a.background||props().hidden||r.bottom<0||r.top>win.innerHeight||r.left>win.innerWidth||r.right<0
  if(!handle.hidden){
   handle.style.left=Math.min(win.innerWidth-12,r.right+3)+'px'
   handle.style.top=Math.min(win.innerHeight-12,r.bottom+3)+'px'
  }
 }
 function renderChanges(){
  board.draw(draft.layers,draft.changes)
  board.reorder(draft.mediaBefore)
  doc.querySelectorAll('.art-selected').forEach(el=>el.classList.remove('art-selected'))
  current()?.el.classList.add('art-selected')
  placeHandle()
 }
 function restore(step){
  if(!history[index+step]||saving)return
  const state=history[index+=step]
  const ordering=draft.mediaBefore!==state.draft.mediaBefore
  draft=structuredClone(state.draft)
  lastChange=null
  renderChanges()
  showPage(ordering||state.inside,ordering?null:state.selected)
  if(ordering){
   $('#guest-position').open=true
   board.guestArea?.scrollIntoView({block:'center',behavior:'instant'})
  }
  refreshOrder()
  updateStatus()
 }
 $('#undo').onclick=()=>restore(-1)
 $('#redo').onclick=()=>restore(1)
 function startLayout(){
  layout=layoutSelect.value
  selected=null
  board=null
  inside=false
  draft={mediaBefore:D.config.mediaBefore?.[layout]||'',layers:structuredClone(D.config.artwork?.[layout]||{}),changes:{text:{},photo:{},album:{},link:{},option:{}}}
  initial=JSON.stringify(draft)
  history=[]
  index=-1
  checkpoint()
  panel.textContent='Memuat kanvas…'
  frame.src='/?preview=1&studio=1&theme='+layout
 }
 layoutSelect.onchange=()=>{
  if(!discard()){layoutSelect.value=layout;return}
  startLayout()
 }
 const isCover=asset=>!!asset.el.closest(layout==='classic'?'.dl-cover':'article.cover')
 function listLayers(){
  const items=[...board.assets.values()].filter(a=>isCover(a)!==inside)
  const select=$('#layers')
  select.replaceChildren(new Option('Pilih elemen…',''))
  for(const a of items){
   const {kind,key,el}=a
   let name=a.text?el.textContent:({extra:'Foto tambahan',decor:'Dekorasi · '+key,album:'Album · '+el.alt,link:'Tautan · '+key,photo:'Foto · '+(D.fields[key]?.label||key)})[kind]
   if(a.ornament)name='Aset · '+weddingArt.items[a.ornament].title
   else if(a.scene)name='Vektor · '+(a.shape?studioShapes[a.shape][0]:a.scene.title)
   if(a.background)name='Latar · '+key
   if(name?.length>42)name=name.slice(0,40)+'…'
   select.add(new Option((draft.layers[a.id]?.hidden?'◌ ':'')+(name||'Teks kosong'),a.id))
  }
  select.value=ownerId()||''
 }
 function choose(id,reveal=false){
  selected=id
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
  cover.hidden=next
  content.hidden=!next
  if(next!==inside||!id)win.scrollTo({top:0,behavior:'instant'})
  inside=next
  if(!inside)$('#guest-position').open=false
  $('#inside-tab').ariaPressed=String(next)
  $('#cover-tab').ariaPressed=String(!next)
  selected=id||null
  listLayers()
  choose(selected)
 }
 $('#inside-tab').onclick=()=>showPage(true)
 $('#cover-tab').onclick=()=>showPage(false)
 function refreshOrder(){
  const container=$('#order-content')
  const area=board.guestArea
  if(!area){container.innerHTML='<p>Aktifkan unggahan tamu di <a href="#theme">Tema & fitur</a> untuk mengatur posisinya.</p>';return}
  const sections=board.sections
  const labels={opening:'Pembuka',morning:'Sampul dalam','couple-caption':'Mempelai',events:'Acara',stream:'Siaran langsung','gallery-title':'Galeri','story-title':'Cerita cinta','family-caption':'Keluarga','gifts-title':'Hadiah',rsvp:'RSVP & ucapan',closing:'Penutup'}
  const classic=['Pembuka','Mempelai','Acara','Galeri','Cerita cinta','RSVP & ucapan','Hadiah & siaran','Penutup','Sponsor']
  const rows=sections.map(([key],i)=>`<div class="order-row">${esc(layout==='classic'?classic[i]:labels[key]||key)}</div>`)
  let index=sections.filter(([,el])=>el.compareDocumentPosition(area)&4).length
  rows.splice(index,0,`<div id="media-row" class="order-row">${icon('grip-vertical')} Foto & video tamu
    <button title="Naik" aria-label="Naik" ${index===0?'disabled':''}>${icon('arrow-up')}</button>
    <button title="Turun" aria-label="Turun" ${index===sections.length?'disabled':''}>${icon('arrow-down')}</button></div>`)
  container.innerHTML='<p>Seret baris berwarna atau gunakan panah.</p><div class="sequence">'+rows.join('')+'</div><button class="ghost" id="reset-order">Posisi awal</button>'
  lucide.createIcons()
  const row=$('#media-row')
  function position(next,reset=false){
   if(next===index&&!reset)return
   draft.mediaBefore=reset?'':sections[next]?.[0]||'end'
   board.reorder(draft.mediaBefore)
   checkpoint()
   area.scrollIntoView({block:'center',behavior:'instant'})
   refreshOrder()
  }
  $('#reset-order').onclick=()=>position(0,true)
  row.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>position(index+(i?1:-1)))
  row.onpointerdown=e=>{
   if(e.target.closest('button')||e.button!==0)return
   e.preventDefault()
   row.setPointerCapture(e.pointerId)
   const siblings=[...container.querySelectorAll('.order-row')].filter(item=>item!==row)
   const y=e.clientY
   let next=index
   row.classList.add('moving')
   row.onpointermove=event=>{
    const dy=event.clientY-y
    const height=row.getBoundingClientRect().height
    next=clamp(index+Math.round(dy/height),0,sections.length)
    row.style.translate='0 '+clamp(dy,-index*height,(sections.length-index)*height)+'px'
    siblings.forEach((el,i)=>el.style.translate='0 '+(i>=next&&i<index?height:i>=index&&i<next?-height:0)+'px')
   }
   row.onpointercancel=refreshOrder
   row.onpointerup=()=>next===index?refreshOrder():position(next)
  }
 }
 $('#guest-position').ontoggle=e=>{
  if(!e.target.open||!board)return
  showPage(true)
  board.guestArea?.scrollIntoView({block:'center',behavior:'instant'})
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
  renderChanges();listLayers();choose(selected);checkpoint()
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
   panel.innerHTML=`<div class="studio-tip">${icon('mouse-pointer-2')}<b>Pilih teks, foto, atau dekorasi</b><p>Klik ilustrasi untuk memilih objek, lalu pilih bagian yang ingin diedit. Di ponsel, ketuk dulu sebelum menggeser.</p></div>`
   lucide.createIcons()
   return
  }
  const {el,kind,key,text,background}=a,p=props(),css=win.getComputedStyle(el)
  const number=(field,label,min,max,fallback,step=1)=>`<label>${label}<input type="number" data-prop="${field}" min="${min}" max="${max}" step="${step}" value="${p[field]??fallback}"></label>`
  const toggle=(field,symbol,name,pressed)=>`<button data-toggle="${field}" title="${name}" aria-label="${name}" aria-pressed="${!!pressed}" class="ghost">${icon(symbol)}</button>`
  const color=(field,label,fallback)=>`<label>${label}<input type="color" data-prop="${field}" value="${p[field]||fallback}"></label>`
  const rgb=css.color.match(/\d+/g)?.slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join('')
  const vector=kind==='vector',shape=a.scene?.owner.shape
  const geometry=vector?board.vectors.geometry(a):null
  const link=!vector&&el.closest('[data-link]')?.dataset.link
  const photo=!a.ornament&&!shape&&(kind==='photo'||kind==='album'||(kind==='extra'&&!text)||background||el.tagName==='svg')
  const src=draft.changes[kind]?.[key]||el.getAttribute('src')||p.src||(kind==='photo'?pic(key):'')
  const fonts=['DM Sans','Anton','Pinyon Script','Kaushan Script','Newsreader','Quicksand','Georgia','Arial']
  const font=css.fontFamily.split(',')[0].replace(/["']/g,'')
  const protectedButton=!vector&&!!el.closest('#open,.obtn-widget')
  panel.innerHTML=`<div class="spread tools"><b>${vector?esc(a.name):a.scene?'Ilustrasi':text?'Teks':background?'Latar':photo?'Foto':link?'Tautan':'Dekorasi'}</b>
    <div class="row">${studioTool('reset-layer','rotate-ccw','Atur ulang tampilan')}${kind==='extra'||shape?studioTool('delete-layer','trash-2','Hapus lapisan'):protectedButton?'':toggle('hidden',p.hidden?'eye':'eye-off',p.hidden?'Tampilkan':'Sembunyikan',p.hidden)}</div></div>
    ${a.ornament?`<label>Palet warna<select data-prop="tone">${Object.entries(weddingArt.tones).map(([id,[label]])=>`<option value="${id}" ${p.tone===id?'selected':''}>${label}</option>`).join('')}</select></label><button id="copy-art" class="ghost">${icon('copy')} Duplikat ornamen</button>`:''}
    ${vectorPicker(a,draft.layers)}
    ${vector?vectorControls(a,p,css,number,toggle,color,geometry):''}
    ${photo?`<label class="replace">${src?`<img src="${esc(src)}" alt="">`:''}Ganti foto<input type="file" id="replace" accept="image/jpeg,image/png,image/webp"></label>`:''}
    ${text?`<textarea id="content" aria-label="Isi teks" rows="2" maxlength="${kind==='option'?key==='familyList'?1500:250:3000}">${esc(el.textContent)}</textarea>
     ${key==='6'?'<small>Nama contoh. Tamu melihat nama dari tautan pribadi.</small>':''}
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
    ${background?'':number('opacity','Opasitas (%)',0,100,Math.round(css.opacity*100))+(vector?'':number('z','Urutan',0,99,Math.max(0,parseInt(css.zIndex)||0)))}
    ${kind==='extra'?number('width','Lebar (%)',5,100,55):''}</div>`
  lucide.createIcons()
  for(const select of panel.querySelectorAll('.vector-picker select')){
   select.onchange=()=>choose(select.value,true)
  }
  if(geometry)editControlPoints(a,geometry,p,(points,commit)=>{
   if(points)patch({points})
   else delete props().points
   renderChanges()
   if(commit)checkpoint()
   if(!points){inspect();$('#points').open=true}
  })
  panel.querySelector('[data-prop=size]')?.setAttribute('aria-label','Ukuran huruf')
  if($('#copy-art'))$('#copy-art').onclick=()=>{
   const id='extra-'+crypto.randomUUID()
   draft.layers[id]={...props(),x:clamp((p.x||0)+14,-1500,1500),y:clamp((p.y||0)+14,-2000,2000)}
   for(const [name,values] of Object.entries(draft.layers)){
    if(name.startsWith('vector-'+selected+'_'))draft.layers[name.replace(selected,id)]=structuredClone(values)
   }
   selected=id
   renderChanges();listLayers();choose(id);checkpoint()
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
   renderChanges();inspect();listLayers();checkpoint()
  }
  if($('#delete-layer'))$('#delete-layer').onclick=()=>{
   const id=ownerId()
   clearParts(id)
   delete draft.layers[id];selected=null
   renderChanges();listLayers();inspect();checkpoint()
  }
  if($('#replace'))$('#replace').onchange=e=>{
   const url=localFile(e.target.files[0])
   if(!url)return
   if(kind==='photo'||kind==='album')draft.changes[kind][key]=url
   else patch({src:url})
   renderChanges();inspect();checkpoint()
  }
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
    .wow,.inside section{animation:none!important;opacity:1!important;visibility:visible!important;transition:none!important}
    [data-art]{cursor:pointer!important}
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
   doc.addEventListener('load',placeHandle,true)
   doc.addEventListener('keydown',shortcut)
   doc.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation()},true)
   doc.addEventListener('pointerdown',e=>{
    if(e.target===handle&&current()&&!saving){
     e.preventDefault()
     handle.setPointerCapture(e.pointerId)
     const r=current().el.getBoundingClientRect()
     move={resize:true,x:e.clientX,y:e.clientY,w:r.width,h:r.height,scale:props().scale||100}
     return
    }
    const leaf=board.vectors.parts.get(e.target.closest('[data-vector]')?.dataset.vector)
    let part=leaf?.object,nextPart
    if(leaf?.scene.owner.ornament&&(!current()?.object||current().scene!==leaf.scene)){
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
    const el=part?.el||e.target.closest('[data-art^="extra-"]')||e.target.closest('button,a')?.querySelector('[data-art]')||e.target.closest('[data-art]')
    if(!el||e.button!==0||saving)return
    const id=part?.id||el.dataset.art
    if(!part&&!board.assets.has(id))return
    const drag=e.pointerType!=='touch'||id===selected
    choose(id)
    if(!drag)return
    e.preventDefault()
    doc.documentElement.setPointerCapture(e.pointerId)
    const inverse=part&&(part.wrapper||el).parentNode.getScreenCTM()?.inverse()
    move={nextPart,x:e.clientX,y:e.clientY,left:props().x||0,top:props().y||0,zoom:el.currentCSSZoom||1,inverse}
   },true)
   doc.addEventListener('pointermove',e=>{
    if(!move||!current())return
    const dx=e.clientX-move.x,dy=e.clientY-move.y
    if(!move.changed&&Math.abs(dx)+Math.abs(dy)<3)return
    move.changed=true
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
    if(move?.changed)checkpoint()
    else if(move?.nextPart&&e.type==='pointerup')choose(move.nextPart.id)
    move=null
   }
   doc.addEventListener('pointerup',endDrag)
   doc.addEventListener('pointercancel',endDrag)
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
   const data={design:{layout,layers,mediaBefore:draft.mediaBefore},values:{...changes.text,...changes.link},albumUpdates:{}}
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
