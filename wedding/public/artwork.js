// Both the editor and invitation use this renderer. Preserve the template's own
// positioning by using the individual CSS transform properties for adjustments.
function applyArtwork(config,layout){
 const classic=layout==='classic'
 const root=document.querySelector(classic?'#main-wrap':'main')
 const find=s=>[...root.querySelectorAll(s)]
 const areas=new Map(),assets=new Map()
 if(classic){
  for(const el of find('[data-type=canvas]'))areas.set(el.dataset.blockId,el)
  const guests=root.querySelector('#guest-media')
  if(guests)areas.set('guest-photos',guests)
  for(const el of find('[data-type=shape],[data-type=line],[data-type=overlay_gradient]'))el.dataset.decor=el.dataset.blockId
  for(const [i,img] of find('.gb-masonry img').entries()){
   if(img.dataset.album)continue
   if(img.dataset.photo)continue
   const photo=[19,34,120,112][i]
   if(photo&&img.getAttribute('src')===media(config.values[photo]))img.dataset.photo=photo
  }
  for(const [sel,label] of [['.memories h2','guest-photos'],['.memories p','photo-help'],['.nfs-acara summary','map']]){
   const el=root.querySelector(sel)
   if(el)el.dataset.label=label
  }
 }else{
  areas.set('cover',root.querySelector('.cover'))
  for(const el of find('.inside>section')){
   const id=el.id||el.classList[0]||el.querySelector('[data-label]')?.dataset.label
   if(id)areas.set(id,el)
  }
  for(const name of ['cover','morning','closing']){
   const area=areas.get(name)
   if(area)area.dataset.decor=name+'-backdrop'
  }
 }
 for(const [name,area] of areas)area.dataset.area=name
 const guestArea=areas.get('guest-photos')
 const defaultNext=guestArea?.nextSibling
 const sections=[...areas].filter(([key,el])=>key!=='guest-photos'&&el.parentElement===guestArea?.parentElement)
 function reorder(before){
  if(!guestArea)return
  const target=sections.find(([key])=>key===before)?.[1]
  const next=before==='end'?null:target||defaultNext
  if(guestArea.nextSibling!==next)guestArea.parentNode.insertBefore(guestArea,next)
 }
 reorder(config.mediaBefore?.[layout])
 const types=['text','label','option','photo','album','link','decor']
 for(const el of find(types.map(k=>`[data-${k}]`).join(','))){
  const kind=types.find(k=>el.dataset[k])
  if(!kind)continue
  const key=el.dataset[kind],area=el.closest('[data-area]')?.dataset.area
  const id=kind+'-'+key+(!classic&&area?'--'+area:classic&&el.closest('.gb-masonry')?'--grid':'')
  const background=(kind==='photo'&&el.dataset.type==='canvas')||(kind==='decor'&&key.endsWith('-backdrop'))
  const text=['text','label','option'].includes(kind)
  const base={el,kind,key,id,text,background,area,original:el.style.cssText,value:text?el.textContent:null,source:el.getAttribute('src')}
  el.dataset.art=id
  assets.set(id,base)
 }
 const vectors=vectorBoard(root,assets)
 const layers=config.artwork?.[layout]||{}
 if(params.has('studio'))vectors.setup()
 else if(Object.keys(layers).some(id=>id.startsWith('vector-')||id.startsWith('decor-')))vectors.setup(layers)
 function paint(asset,p){
  const {el,background,kind}=asset
  const style=el.style
  const set=(k,v)=>style.setProperty(k,v,'important')
  if(background){
   if(p.src){set('background-image',`url("${media(p.src)}")`);set('background-size','cover')}
   if(p.scale)set('background-size',p.scale+'% auto')
   if(p.x||p.y)set('background-position',`calc(50% + ${p.x||0}px) calc(50% + ${p.y||0}px)`)
   if(p.hidden)set('background-image','none')
  }else{
   if(p.src&&kind==='extra'&&el.getAttribute('src')!==media(p.src))el.src=media(p.src)
   if(p.src&&el.tagName==='svg'){
    const replacement=document.createElementNS('http://www.w3.org/2000/svg','image')
    replacement.setAttribute('href',media(p.src))
    replacement.setAttribute('width','100%')
    replacement.setAttribute('height','100%')
    asset.children??=[...el.childNodes]
    el.replaceChildren(replacement)
   }
   if(p.hidden)set('visibility','hidden')
   if((p.x||p.y||p.scale||p.angle||p.align||p.width||p.z)&&el.tagName==='SPAN')set('display','inline-block')
   if(p.ornament){
    weddingArt.palette(el,p.tone||'rose')
    set('transform','none')
    set('translate',`calc(-50% + ${p.x||0}px) calc(-50% + ${p.y||0}px)`)
   }else if(p.x||p.y)set('translate',`${p.x||0}px ${p.y||0}px`)
   if(p.angle)set('rotate',p.angle+'deg')
   if(p.scale)set('scale',p.scale/100)
   if('opacity' in p)set('opacity',p.opacity/100)
   if('z' in p){
    if(getComputedStyle(el).position==='static')set('position','relative')
    set('z-index',p.z)
   }
   if(p.align){set('text-align',p.align);if(el.tagName==='SPAN')set('width','100%')}
   if(p.width)set('width',p.width+'%')
  }
  if(p.color){
   set('color',p.color)
   if(asset.kind==='decor'&&el.tagName==='svg'){
    if(el.classList.contains('birds'))set('--bird',p.color)
    for(const key of ['petal','lilac','peach','gold'])set('--'+key,p.color)
   }
  }
  if(p.fill)set('background-color',p.fill)
  if(p.font)set('font-family',`"${p.font}",sans-serif`)
  if(p.size)set('font-size',p.size+'px')
  if('bold' in p)set('font-weight',p.bold?700:400)
  if('italic' in p)set('font-style',p.italic?'italic':'normal')
  if('spacing' in p)set('letter-spacing',p.spacing+'px')
  if(p.leading)set('line-height',p.leading)
  if('content' in p){el.textContent=p.content;set('white-space','pre-wrap')}
 }
 function draw(layers,changes={}){
  for(const [id,asset] of assets){
   const {el,kind,key}=asset
   if(kind==='extra'){
    if(!layers[id]){vectors.remove(asset);el.remove();assets.delete(id)}
    continue
   }
   if(asset.dirty){
    el.style.cssText=asset.original
    if(asset.children)el.replaceChildren(...asset.children)
    if(asset.text)el.textContent=asset.value
    if(asset.source&&el.tagName==='IMG'&&!changes[kind]?.[key])el.setAttribute('src',asset.source)
   }
   const value=changes[kind]?.[key]
   if(value!==undefined){
    if(asset.text)el.textContent=value
    else if(el.tagName==='IMG'&&el.getAttribute('src')!==value)el.src=value
    else if(asset.background)el.style.backgroundImage=el.style.backgroundImage.replace(/url\([^)]*\)/,`url("${value}")`)
   }
   asset.dirty=!!layers[id]||value!==undefined
  }
  for(const [id,p] of Object.entries(layers)){
   if(id.startsWith('extra-')){
    const host=areas.get(p.anchor)
    if(!host)continue
    if(getComputedStyle(host).position==='static')host.style.position='relative'
    if(!assets.has(id)){
     const el=p.ornament?weddingArt.make(p.ornament):p.shape?makeVectorShape(p.shape):document.createElement(p.src?'img':'div')
     el.dataset.art=id
     host.append(el)
     const asset={el,id,key:id,area:p.anchor,kind:'extra',text:!p.src&&!p.shape&&!p.ornament,shape:p.shape,ornament:p.ornament}
     assets.set(id,asset)
     if(p.shape||p.ornament)vectors.register(el,asset)
    }
    assets.get(id).el.style.cssText=`position:absolute;top:${p.top??50}%;left:50%;transform:translate(-50%,-50%);width:55%;height:auto;z-index:10;pointer-events:none;overflow-wrap:anywhere;text-align:center;font:22px "DM Sans",sans-serif`
   }
   if(assets.has(id))paint(assets.get(id),p)
  }
  vectors.draw(layers)
 }
 draw(layers)
 window.artboard={assets,areas,draw,layout,vectors,reorder,sections,guestArea}
 window.dispatchEvent(new Event('artboard-ready'))
}
