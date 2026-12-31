import fontCatalog from './public/fonts/catalog.json' with {type:'json'}
// Only store bounded design properties. No arbitrary HTML, selectors or CSS.
const ranges={
 x:[-1500,1500],y:[-2000,2000],scale:[10,400],angle:[-180,180],opacity:[0,100],
 size:[6,180],spacing:[-5,30],leading:[.6,4],z:[0,99],width:[5,100],top:[0,100],left:[0,100],boxWidth:[1,150],boxRatio:[.001,1000]
}
const choices={
 font:Object.keys(fontCatalog),
 align:['left','center','right'],bold:[true,false],italic:[true,false],hidden:[true,false]
}
function validateVector(props,fail){
 for(const [key,value] of Object.entries(props)){
  if(['x','y','scale','angle','opacity','lineWidth'].includes(key)){
   const [min,max]=key==='lineWidth'?[0,40]:ranges[key]
   if(!Number.isFinite(value)||value<min||value>max)fail()
  }else if(['flipX','flipY','noFill','noStroke','hidden'].includes(key)){
   if(typeof value!=='boolean')fail()
  }else if(['fill','stroke'].includes(key)){
   if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))fail()
  }else if(key==='rank'){
   if(!Number.isInteger(value)||value<0||value>9999)fail()
  }else if(key==='points'){
   if(!Array.isArray(value)||!value.length||value.length>1024)fail()
   for(const pt of value){
    if(!Array.isArray(pt)||pt.length!==2||pt.some(n=>!Number.isFinite(n)||Math.abs(n)>4096))fail()
   }
  }else fail()
 }
}
export function saveArtwork(latest,design,publish,discard,fail){
 const {layout,layers}=design
 if(!['classic','paper','embun'].includes(layout)||!layers||typeof layers!=='object'||Array.isArray(layers)||Object.keys(layers).length>5000||JSON.stringify(layers).length>150000)fail()
 const {order}=design
 if(order!==undefined){
  if(!order||typeof order!=='object'||Array.isArray(order)||JSON.stringify(order).length>64000||Object.keys(order).length>180)fail()
  for(const [scope,keys] of Object.entries(order)){
   if(!/^(sections|(?:flow|list|stack|extras)-[a-zA-Z0-9_-]{1,130})$/.test(scope)||!Array.isArray(keys)||keys.length>1000||new Set(keys).size!==keys.length)fail()
   if(keys.some(key=>typeof key!=='string'||!/^[a-zA-Z0-9_-]{1,115}$/.test(key)))fail()
  }
  latest.orders={...latest.orders,[layout]:order}
 }
 const previous=latest.artwork?.[layout]||{}
 for(const [id,props] of Object.entries(layers)){
  if(/^vector-(decor|extra)-[a-zA-Z0-9_-]{1,90}_\d{1,5}$/.test(id)){
   if(!props||typeof props!=='object'||Array.isArray(props))fail()
   validateVector(props,fail)
   continue
  }
  if(!/^(text|photo|link|option|label|decor|album|extra)-[A-Za-z0-9_-]{1,90}$/.test(id)||!props||typeof props!=='object'||Array.isArray(props))fail()
  const extra=id.startsWith('extra-')
  if(extra&&(!props.anchor||['src','shape','content','ornament'].filter(k=>k in props).length!==1))fail()
  for(const [key,value] of Object.entries(props)){
   if(Object.hasOwn(ranges,key)){
    const [min,max]=ranges[key]
    if(!Number.isFinite(value)||value<min||value>max)fail()
   }else if(Object.hasOwn(choices,key)){
    if(!choices[key].includes(value))fail()
   }else if(key==='color'||key==='fill'){
    if(typeof value!=='string'||!/^#[a-f0-9]{6}$/i.test(value))fail()
   }else if(key==='content'&&(extra||id.startsWith('label-')||/^decor-(cover-monogram|opening-monogram|date)--/.test(id))){
    if(typeof value!=='string'||value.length>3000)fail()
   }else if(key==='ornament'&&extra){
    if(!['rose','posy','jasmine','olive','wreath','lotus','rings','doves','ribbon','letter','cake','gift','arch','ovalFrame','corner','cascade','diamondFrame','lineRose','goldLine','kawung','songket','moon','lantern','sparkle'].includes(value))fail()
   }else if(key==='tone'&&extra&&props.ornament){
    if(!['rose','forest','blue','wine','gold'].includes(value))fail()
   }else if(key==='shape'&&extra){
    if(!['heart','star','petal','oval','square','line'].includes(value))fail()
   }else if(key==='anchor'){
    if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,95}$/.test(value))fail()
   }else if(key==='src'&&(extra||/^(decor|photo|album)-/.test(id))){
    if(typeof value!=='string'||!/^\/media\/[0-9a-f-]{36}\.(jpg|webp)$/.test(value))fail()
    if(previous[id]?.src!==value)publish(value)
   }else fail()
  }
 }
 for(const [id,item] of Object.entries(previous)){
  if(item.src&&layers[id]?.src!==item.src)discard(item.src)
 }
 latest.artwork={...latest.artwork,[layout]:layers}
}
