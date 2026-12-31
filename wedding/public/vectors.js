// Geometry is always taken from our templates. Only numeric control point
// coordinates are read from the saved design.
const vectorShapes={
 heart:'M50 91 C38 79 5 60 5 31 C5 8 33 1 50 22 C67 1 95 8 95 31 C95 60 62 79 50 91 Z',
 star:'M50 3 L62 36 L97 38 L69 60 L79 95 L50 75 L21 95 L31 60 L3 38 L38 36 Z',
 petal:'M8 89 Q-2 17 93 7 Q88 100 8 89 Z M8 89 L70 30',
 oval:'M50 5 C110 5 110 95 50 95 C-10 95 -10 5 50 5 Z',
 square:'M7 7 L93 7 L93 93 L7 93 Z',
 line:'M3 50 L97 50'
}
function vectorPath(d){
 const tokens=d.match(/[a-z]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/ig)||[]
 const ops=[],points=[],controls=[]
 let x=0,y=0,sx=0,sy=0,cmd,i=0
 const next=()=>Number(tokens[i++])
 const round=n=>Math.round(n*1000)/1000
 while(i<tokens.length){
  if(/[a-z]/i.test(tokens[i][0]))cmd=tokens[i++]
  const type=cmd?.toUpperCase()
  if(type==='Z'){ops.push({op:'Z',ids:[]});x=sx;y=sy;cmd=null;continue}
  const size={M:1,L:1,H:1,V:1,T:1,Q:2,S:2,C:3,A:1}[type]
  if(!size)return null
  const rel=type!==cmd
  let op=type
  if(type==='A')op+=' '+[next(),next(),next(),next(),next()].join(' ')
  if(type==='H'||type==='V')op='L'
  const ids=[]
  for(let j=0;j<size;j++){
   const px=type==='V'?x:next()+(rel?x:0)
   const py=type==='H'?y:next()+(rel?y:0)
   if(!Number.isFinite(px+py))return null
   ids.push(points.length)
   controls.push(j<size-1)
   points.push([round(px),round(py)])
   if(j===size-1){x=px;y=py}
  }
  if(type==='M'){sx=x;sy=y;cmd=rel?'l':'L'}
  ops.push({op,ids})
 }
 const path=coords=>ops.map(({op,ids})=>op+' '+ids.map(i=>coords[i].join(' ')).join(' ')).join(' ')
 return {points,controls,path}
}

function makeVectorShape(shape){
 const el=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const path=document.createElementNS(el.namespaceURI,'path')
 el.setAttribute('viewBox','0 0 100 100')
 el.setAttribute('aria-hidden','true')
 path.setAttribute('d',vectorShapes[shape])
 path.setAttribute('fill',shape==='line'?'none':'#b45370')
 path.setAttribute('stroke',shape==='line'?'#b45370':'none')
 path.setAttribute('stroke-width',shape==='line'?3:1)
 path.setAttribute('stroke-linecap','round')
 path.setAttribute('stroke-linejoin','round')
 el.append(path)
 return el
}

// Piece ids are local to each illustration, so optional sections and guest
// visibility do not renumber paths on other pages.
function vectorBoard(root,assets){
 const parts=new Map(),scenes=new Map()
 const tags='path,rect,circle,ellipse,polygon,polyline,line'
 const names={circle:'Lingkaran',rect:'Persegi',ellipse:'Elips',path:'Jalur',line:'Garis'}
 const icons={'suit heart fill':'Hati','geo alt fill':'Lokasi','info circle':'Info','play fill':'Putar',files:'Salin','box arrow in up':'Kirim'}
 const titles={sprig:'Rangkaian atas',conservatory:'Taman',birds:'Burung'}
 function register(svg,owner,needed){
  const key=owner.id
  if(scenes.has(key)||needed&&!needed.has(key))return
  const scene={owner,svg,objects:[],title:titles[svg.classList[0]]||owner.name||'Bentuk'}
  owner.scene=scene
  scenes.set(key,scene)
  const counts={},groups=new Map()
  let index=0
  for(const el of svg.querySelectorAll(tags+',g[data-piece]')){
   const id='vector-'+key+'_'+index++
   const label=el.dataset.piece||names[el.localName]||'Bentuk'
   const parent=parts.get(el.parentElement.closest('[data-vector]')?.dataset.vector)
   const siblings=parent?parent.counts:counts
   const n=siblings[label]=(siblings[label]||0)+1
   const part={id,kind:'vector',key:id,scene,el,parent,counts:{},children:[],name:label+' '+n}
   const container=el.parentElement
   if(!groups.has(container))groups.set(container,[])
   part.peers=groups.get(container)
   part.rank=part.peers.length
   part.peers.push(part)
   part.object=parent?.object||part
   if(parent)parent.children.push(part)
   else scene.objects.push(part)
   el.dataset.vector=id
   parts.set(id,part)
  }
 }
 function remove(owner){
  if(!scenes.delete(owner.id))return
  for(const [id,part] of parts)if(part.scene.owner===owner)parts.delete(id)
 }
 function setup(layers){
  // Only index edited illustrations for guests. The studio needs all objects.
  const needed=layers&&new Set(Object.keys(layers).filter(k=>k.startsWith('vector-')).map(k=>k.slice(7,k.lastIndexOf('_'))))
  const counts={}
  for(const svg of root.querySelectorAll('svg')){
   let owner=assets.get(svg.dataset.art||svg.closest('[data-type="shape"]')?.dataset.art)
   if(!owner){
    const name=svg.getAttribute('aria-label')||'ikon'
    const block=svg.closest('[data-block-id]')?.dataset.blockId||'page'
    const key=block+'-'+name.replace(/[^a-z0-9]/gi,'-')
    counts[key]=(counts[key]||0)+1
    const id='decor-'+key+'-'+counts[key]
    owner={id,el:svg,key,kind:'decor',original:svg.style.cssText,name:'Ikon · '+(icons[name]||name)}
    svg.dataset.art=id
    assets.set(id,owner)
   }
   register(svg,owner,needed)
  }
 }
 // A separate transform group preserves the original rotations, mirrors and
 // animations. Use the parent's coordinate system for pointer displacement.
 function transform(part,p){
  if(!(p.x||p.y||p.angle||p.scale||p.flipX||p.flipY))return
  const {el}=part
  if(!part.wrapper){
   part.wrapper=document.createElementNS(el.namespaceURI,'g')
   el.before(part.wrapper)
   part.wrapper.append(el)
  }
  const style=part.wrapper.style
  style.transformBox='fill-box'
  style.transformOrigin='center'
  style.translate=`${p.x||0}px ${p.y||0}px`
  style.rotate=(p.angle||0)+'deg'
  const scale=(p.scale||100)/100
  style.scale=`${p.flipX?-scale:scale} ${p.flipY?-scale:scale}`
 }
 // SVG paints siblings from back to front. Never move paths between
 // groups, since they can inherit different transforms and clip paths.
 function ordered(part,layers){
  const rank=p=>layers[p.id]?.rank??p.rank
  return [...part.peers].sort((a,b)=>rank(a)-rank(b))
 }
 const touched=new Set(),changedOrder=new Set()
 function draw(layers){
  for(const part of touched){
   part.el.style.cssText=part.original
   if(part.d)part.el.setAttribute('d',part.d)
   if(part.wrapper)part.wrapper.style.cssText=''
  }
  touched.clear()
  // Apply parent colours first, then more specific edits to individual paths.
  const changes=Object.keys(layers).map(id=>parts.get(id)).filter(p=>p?.el.isConnected)
  for(const p of changes)if(layers[p.id].rank!==undefined)changedOrder.add(p.peers)
  for(const peers of changedOrder){
   const desired=ordered(peers[0],layers)
   const node=p=>p.wrapper||p.el
   const current=[...peers].sort((a,b)=>node(a).compareDocumentPosition(node(b))&4?-1:1)
   if(desired.every((p,i)=>p===current[i]))continue
   const slots=current.map(p=>{
    const marker=document.createComment('part')
    node(p).before(marker)
    return marker
   })
   desired.forEach((p,i)=>slots[i].replaceWith(node(p)))
  }
  changedOrder.clear()
  for(const p of changes)if(layers[p.id].rank!==undefined)changedOrder.add(p.peers)
  const depth=p=>p.parent?depth(p.parent)+1:0
  for(const part of changes.sort((a,b)=>depth(a)-depth(b))){
   const p=layers[part.id]
   const {el}=part
   part.original??=el.style.cssText
   touched.add(part)
   transform(part,p)
   if(p.hidden)el.style.display='none'
   if(p.opacity!=null)el.style.opacity=p.opacity/100
   if(p.fill||p.noFill)el.style.fill=p.noFill?'none':p.fill
   if(p.stroke||p.noStroke)el.style.stroke=p.noStroke?'none':p.stroke
   if(p.lineWidth!=null)el.style.strokeWidth=p.lineWidth
   if(el.localName==='g'&&(p.fill||p.stroke||p.noFill||p.noStroke||p.lineWidth!=null)){
    for(const node of el.querySelectorAll(tags)){
     const child=parts.get(node.dataset.vector)
     if(!child)continue
     child.original??=node.style.cssText
     touched.add(child)
     if(node.getAttribute('fill')!=='none'&&(p.fill||p.noFill))node.style.fill=el.style.fill
     if(p.stroke||p.noStroke)node.style.stroke=el.style.stroke
     if(p.lineWidth!=null)node.style.strokeWidth=p.lineWidth
    }
   }
   if(p.points){
    const data=geometry(part)
    if(data&&data.points.length===p.points.length)el.setAttribute('d',data.path(p.points))
   }
  }
 }
 function geometry(part){
  if(part.el.localName!=='path')return null
  part.d??=part.el.getAttribute('d')
  return part.geometry??=vectorPath(part.d)
 }
 return {parts,scenes,setup,register,remove,draw,geometry,ordered}
}
