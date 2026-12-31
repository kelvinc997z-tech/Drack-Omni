const studioShapes={heart:['Hati','heart'],star:['Bintang','star'],petal:['Daun','leaf'],oval:['Lingkaran','circle'],square:['Persegi','square'],line:['Garis','minus']}
function paintHex(value,fallback){
 const rgb=value.match(/\d+/g)
 return rgb?'#'+rgb.slice(0,3).map(v=>(+v).toString(16).padStart(2,'0')).join(''):fallback
}
function vectorPicker(a,layers){
 const scene=a.scene
 if(!scene||!scene.objects.length||layers[scene.owner.id]?.src)return ''
 const active=a.object,parts=[]
 function entry(item,name,chosen=a){
  return `<option value="${item.id}" ${item===chosen?'selected':''}>${layers[item.id]?.hidden?'◌ ':''}${esc(name)}</option>`
 }
 function children(item,prefix=''){
  for(const child of item.children){
   parts.push(entry(child,prefix+child.name))
   children(child,prefix+child.name+' › ')
  }
 }
 if(active)children(active)
 return `<div class="vector-picker">
  <label>Objek vektor<select id="vector-object">
   ${entry(scene.owner,'Seluruh ilustrasi')}
   ${scene.objects.map(item=>entry(item,item.name,active)).join('')}
  </select></label>
  ${parts.length?`<label>Bagian objek<select id="vector-part">${entry(active,'Semua bagian')}${parts.join('')}</select></label>`:''}
 </div>`
}
function vectorControls(a,p,css,number,toggle,color,geometry){
 const option=(key,label,none,computed,base)=>`<div class="paint-control">${color(key,label,paintHex(computed,base))}${toggle(none,'ban','Tanpa '+label.toLowerCase(),p[none]??(computed==='none'))}</div>`
 return `<div class="pair paints">
  ${option('fill','Isi','noFill',css.fill,'#c97789')}${option('stroke','Garis','noStroke',css.stroke,'#603947')}
 </div>
 <div class="pair">
  ${number('lineWidth','Tebal garis',0,40,parseFloat(css.strokeWidth)||0,.1)}
  <label>Balik<div class="row">${toggle('flipX','flip-horizontal-2','Balik horizontal',p.flipX)}${toggle('flipY','flip-vertical-2','Balik vertikal',p.flipY)}</div></label>
 </div>
 ${geometry&&geometry.points.length?`<details id="points"><summary>Edit titik & kurva</summary>
  <svg id="path-preview" role="img" aria-label="Pratinjau bentuk dan titik kontrol"></svg>
  <small>Seret titik bulat untuk bentuk atau kotak untuk lengkungan.</small>
  <div class="spread"><button class="ghost" id="points-reset">Pulihkan titik</button><small>${geometry.points.length} titik</small></div>
 </details>`:''}`
}

// Render only template path geometry. No SVG markup comes from the dashboard.
function editControlPoints(part,data,p,update){
 const preview=$('#path-preview')
 if(!preview)return
 const coords=(p.points?.length===data.points.length?p.points:data.points).map(([x,y])=>[x,y])
 const width=276,height=212,pad=25
 const xs=coords.map(pt=>pt[0]),ys=coords.map(pt=>pt[1])
 const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
 const scale=Math.min((width-2*pad)/Math.max(.01,Math.max(...xs)-Math.min(...xs)),(height-2*pad)/Math.max(.01,Math.max(...ys)-Math.min(...ys)))
 preview.setAttribute('viewBox',`0 0 ${width} ${height}`)
 function svg(tag,attrs){
  const node=document.createElementNS(preview.namespaceURI,tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
  preview.append(node)
  return node
 }
 const css=part.el.ownerDocument.defaultView.getComputedStyle(part.el)
 const drawing=svg('path',{transform:`translate(${width/2} ${height/2}) scale(${scale}) translate(${-cx} ${-cy})`,'vector-effect':'non-scaling-stroke','stroke-width':1.8,stroke:css.stroke==='none'?'#8f465b':css.stroke,fill:css.fill,'fill-opacity':.8})
 const lines=svg('path',{fill:'none',stroke:'#ab6b85','stroke-dasharray':'3 3'})
 const pins=coords.map((_,i)=>{
  const ctrl=data.controls[i]
  return svg(ctrl?'rect':'circle',{'data-pin':i,fill:ctrl?'white':'#933c59',stroke:ctrl?'#a33b64':'white','stroke-width':1.5,...(ctrl?{width:9,height:9,rx:1}:{r:5})})
 })
 function redraw(){
  const pixels=coords.map(([x,y])=>[width/2+(x-cx)*scale,height/2+(y-cy)*scale])
  const guides=[]
  pins.forEach((pin,i)=>{
   const [x,y]=pixels[i],ctrl=data.controls[i]
   pin.setAttribute(ctrl?'x':'cx',ctrl?x-4.5:x)
   pin.setAttribute(ctrl?'y':'cy',ctrl?y-4.5:y)
   if(ctrl){
    for(const neighbor of [i-1,i+1]){
     if(pixels[neighbor]&&!data.controls[neighbor])guides.push(`M${x} ${y} L${pixels[neighbor].join(' ')}`)
    }
   }
  })
  lines.setAttribute('d',guides.join(' '))
  drawing.setAttribute('d',data.path(coords))
 }
 redraw()
 let active
 preview.onpointerdown=e=>{
  if(!e.target.hasAttribute('data-pin'))return
  active=Number(e.target.dataset.pin)
  preview.setPointerCapture(e.pointerId)
  e.preventDefault()
 }
 preview.onpointermove=e=>{
  if(active==null)return
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(preview.getScreenCTM().inverse())
  const bounded=n=>Math.max(-4096,Math.min(4096,Math.round(n*1000)/1000))
  coords[active]=[bounded(cx+(pt.x-width/2)/scale),bounded(cy+(pt.y-height/2)/scale)]
  redraw()
  update(coords,false)
 }
 preview.onpointerup=preview.onpointercancel=()=>{
  if(active!=null)update(coords,true)
  active=null
 }
 $('#points-reset').onclick=()=>update(null,true)
}

function openOrnaments(insert){
 const modal=document.createElement('dialog')
 modal.id='ornaments'
 const items=Object.entries(weddingArt.items)
 const categories=['Semua',...new Set(items.map(([,i])=>i.category))]
 let filter=categories[0],tone='rose'
 modal.innerHTML=`<div class="spread"><div><h2>Koleksi pernikahan</h2><p>Pilih ornamen untuk ditambahkan ke kanvas.</p></div>
 <button class="ghost" aria-label="Tutup" id="close-art">${icon('x')}</button></div>
 <div class="art-filters"><input aria-label="Cari ornamen" placeholder="Cari bunga, cincin, pita…" type="search" id="find-art">
 <select id="art-palette" aria-label="Palet warna">${Object.entries(weddingArt.tones).map(([id,[title]])=>`<option value="${id}">${title}</option>`).join('')}</select></div>
 <div class="art-nav">${categories.map(label=>`<button class="ghost" aria-pressed="${filter===label}">${label}</button>`).join('')}</div>
 <div id="art-grid"></div>`
 document.body.append(modal)
 lucide.createIcons()
 const grid=$('#art-grid'),search=$('#find-art')
 function display(){
  const term=search.value.trim().toLowerCase()
  grid.replaceChildren()
  for(const [id,item] of items){
   if(filter!=='Semua'&&filter!==item.category||!(item.title+' '+item.category+' '+id).toLowerCase().includes(term))continue
   const btn=document.createElement('button')
   btn.dataset.artwork=id
   btn.append(weddingArt.make(id,tone),item.title)
   btn.onclick=()=>{modal.close();insert(id,tone)}
   grid.append(btn)
  }
  if(!grid.childElementCount)grid.innerHTML='<p>Tidak ada hasil. Coba kategori atau kata lain.</p>'
  grid.scrollTop=0
 }
 modal.querySelectorAll('.art-nav button').forEach(btn=>btn.onclick=()=>{
  filter=btn.textContent
  modal.querySelectorAll('.art-nav button').forEach(b=>b.ariaPressed=String(b===btn))
  display()
 })
 search.oninput=display
 $('#art-palette').onchange=e=>{
  tone=e.target.value
  grid.querySelectorAll('svg').forEach(el=>weddingArt.palette(el,tone))
 }
 $('#close-art').onclick=()=>modal.close()
 modal.onclose=()=>modal.remove()
 display()
 modal.showModal()
}
