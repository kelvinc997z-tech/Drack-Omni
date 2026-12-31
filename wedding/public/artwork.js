// Both the editor and invitation use this renderer. Preserve the template's own
// positioning by using the individual CSS transform properties for adjustments.
function applyArtwork(config,layout){
 const classic=layout==='classic'
 const root=document.querySelector(classic?'#main-wrap':'main')
 const intro=classic&&document.querySelector('#premiere')
 const find=s=>[...root.querySelectorAll(s),...(intro?intro.querySelectorAll(s):[])]
 const areas=new Map(),assets=new Map()
 if(classic){
  for(const el of find('[data-type=canvas]'))areas.set(el.dataset.blockId,el)
  if(intro)areas.set('intro',intro)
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
 }
 for(const [name,area] of areas){
  area.dataset.area=name
  if(!area.dataset.photo)area.dataset.decor=name+'-backdrop'
 }
 for(const [i,el] of find('.db-cd small,.amp,h1 em,.scroll-cue span:last-child').entries())el.dataset.label='detail-'+i
 for(const el of find('.guest-upload>button:first-of-type'))el.dataset.label='upload-button'
 for(const el of find('.colors i'))el.dataset.decor='swatch-'+[...el.parentNode.children].indexOf(el)
 for(const timer of find('.db-countdown,#count'))timer.dataset.decor='clock'
 const guests=areas.get('guest-photos')
 for(const el of guests?.querySelectorAll('img,video')||[]){
  const key=el.getAttribute('src').split('?')[0].split('/').pop().split('.')[0]
  if(/^[a-z0-9-]{1,48}$/i.test(key))el.dataset.decor='memory-'+key
 }
 const types=['text','label','option','photo','album','link','decor']
 for(const el of find(types.map(k=>`[data-${k}]`).join(','))){
  const kind=types.find(k=>el.dataset[k])
  if(!kind)continue
  const key=el.dataset[kind],area=el.closest('[data-area]')?.dataset.area
  const id=kind+'-'+key+(!classic&&area?'--'+area:classic&&el.closest('.gb-masonry')?'--grid':'')
  const background=(kind==='photo'&&el.dataset.type==='canvas')||(kind==='decor'&&key.endsWith('-backdrop'))
  const text=['text','label','option'].includes(kind)||kind==='decor'&&/^(cover-monogram|opening-monogram|date)$/.test(key)
  const field=key==='intro-initials'?el.querySelector('#letters'):el
  const base={el,field,kind,key,id,text,background,area,original:el.style.cssText,value:text?field.textContent:null,source:el.getAttribute('src')}
  el.dataset.art=id
  assets.set(id,base)
 }
 const vectors=vectorBoard(root,assets)
 const layers=config.artwork?.[layout]||{}
 if(params.has('studio'))vectors.setup()
 else if(Object.keys(layers).some(id=>id.startsWith('vector-')||id.startsWith('decor-')))vectors.setup(layers)
 const order=invitationOrder(areas,assets,classic)
 const placements=templatePlacements(assets,areas,layers,params.has('studio'))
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
   if(p.src&&el.tagName==='IMG'&&el.getAttribute('src')!==media(p.src))el.src=media(p.src)
   if(p.src&&el.tagName==='svg'&&!asset.text){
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
  if(p.font){
   weddingFonts.load(p.font)
   set('font-family',`"${p.font}",sans-serif`)
   if(weddingFonts.handwriting.includes(p.font)){
    set('text-transform','none')
    set('letter-spacing','normal')
    if(classic&&['2','3'].includes(asset.key))set('font-size','24px')
   }
  }
  if(p.size)set('font-size',p.size+'px')
  if('bold' in p)set('font-weight',p.bold?700:400)
  if('italic' in p)set('font-style',p.italic?'italic':'normal')
  if('spacing' in p)set('letter-spacing',p.spacing+'px')
  if(p.leading)set('line-height',p.leading)
  if('content' in p){
   const field=asset.field||el
   field.textContent=p.content
   if(asset.key==='upload-button')el.dataset.caption=p.content
   set('white-space','pre-wrap')
  }
  if(asset.key==='intro-initials'){
   if(p.color)asset.field.style.fill=p.color
   if(p.font)asset.field.style.fontFamily=style.fontFamily
   if(p.size)asset.field.style.fontSize=style.fontSize
   if('spacing' in p)asset.field.style.letterSpacing=style.letterSpacing
  }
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
    if(asset.text)asset.field.textContent=asset.value
    if(key==='intro-initials')asset.field.style.cssText=''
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
  placements.apply(layers)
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
    const a=assets.get(id)
    if(a.el.parentElement!==host){host.append(a.el);a.area=p.anchor}
    a.el.style.cssText=`position:absolute;top:${p.top??50}%;left:${p.left??50}%;transform:translate(-50%,-50%);width:55%;height:auto;z-index:10;pointer-events:none;overflow-wrap:anywhere;text-align:center;font:22px "DM Sans",sans-serif`
   }
   if(assets.has(id))paint(assets.get(id),p)
  }
  vectors.draw(layers)
 }
 draw(layers)
 order.apply(config.orders?.[layout],config.mediaBefore?.[layout])
 window.artboard={assets,areas,draw,layout,vectors,order}
 window.dispatchEvent(new Event('artboard-ready'))
}

// Keep one live element per asset. A marker in its template slot keeps reset,
// ordering and undo independent of where the element is currently displayed.
function templatePlacements(assets,areas,layers,studio){
 const units=new Map()
 const retained=['font-family','font-size','font-weight','font-style','line-height','color','text-align','text-transform','letter-spacing','text-shadow','white-space','object-fit','object-position','border-radius']
 const pinned='form,summary,.obtn-widget,#open,#premiere,.guest-upload,.gw,.wf-fields,.scroll-cue,button:not(.zoom,[data-date],#replay),[data-type=wishFields],[data-text="92"]'
 for(const a of assets.values()){
  const {el}=a
  const source=el.closest('[data-area]')
  if(!source||a.background||el.closest(pinned)||el.matches('[data-type=overlay_gradient]'))continue
  // A picture travels with its crop frame, and a link with its hit area.
  const node=el.closest('a,button.zoom,.portrait,.image-block,.db-countdown,#count')||el
  if(node.matches('a:not([href]),.obtn-widget')||node.contains(source))continue
  const owner=assets.get(node.dataset.art)||a
  if(!studio&&!layers[owner.id]?.anchor)continue
  if(!units.has(node)){
   let blocked=false
   for(let parent=node;parent&&parent!==source;parent=parent.parentElement){
    if(parent.hidden||parent.style.display==='none'||getComputedStyle(parent).display==='none'){blocked=true;break}
   }
   // A guest's invitation scope can hide one of the events.
   if(blocked)continue
   const css=getComputedStyle(node)
   const styles=retained.map(k=>[k,css.getPropertyValue(k)])
   const framed=node.matches('img,video,svg,.portrait,.image-block,.zoom,.arch,[data-type=shape],[data-type=line]')
   units.set(node,{node,id:owner.id,source:source.dataset.area,styles,framed,
    original:node.style.cssText,display:css.display,owner,members:[]})
  }
  const unit=units.get(node)
  a.area=unit.source
  unit.members.push(a)
  a.transfer=unit
 }
 function apply(values){
  for(const unit of units.values()){
   const {node,id,source,owner}=unit
   const p=values[id]
   const host=p?.anchor&&areas.get(p.anchor)
   if(!host||p.anchor==='intro'){
    if(unit.box){
     unit.marker.replaceWith(node)
     delete node.artSlot
     unit.box.remove()
     unit.box=null
     for(const a of unit.members)a.area=source
     if(node!==owner.el)node.style.cssText=unit.original
    }
    continue
   }
   if(!unit.box){
    unit.marker=document.createComment('template position')
    node.artSlot=unit.marker
    node.before(unit.marker)
    unit.box=document.createElement('div')
    unit.box.dataset.placed=id
    unit.box.append(node)
   }
   const {box}=unit
   if(host!==box.parentElement)host.append(box)
   for(const a of unit.members)a.area=p.anchor
   if(getComputedStyle(host).position==='static')host.style.position='relative'
   box.style.cssText=`position:absolute;top:${p.top??50}%;left:${p.left??50}%;width:${p.boxWidth??50}%;transform:translate(-50%,-50%);z-index:${p.z??12};pointer-events:none;overflow-wrap:anywhere`
   if(unit.framed&&p.boxRatio)box.style.aspectRatio=String(p.boxRatio)
   const set=(k,v)=>node.style.setProperty(k,v,'important')
   for(const [k,v] of unit.styles)set(k,v)
   set('position','relative')
   set('inset','auto')
   set('margin','0')
   set('width','100%')
   set('max-width','none')
   set('max-height','none')
   set('height',unit.framed&&p.boxRatio?'100%':'auto')
   set('box-sizing','border-box')
   set('display',['inline','none'].includes(unit.display)?'block':unit.display)
   if(node.matches('a,button,video')||node.onclick)set('pointer-events','auto')
  }
 }
 return {apply}
}
