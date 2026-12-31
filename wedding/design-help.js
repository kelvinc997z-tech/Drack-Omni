const guidance=`You are an Indonesian wedding invitation design assistant. Return only JSON {"actions":[...],"message":"short Indonesian description of proposed edits"}. Never give code. Never claim to have sent, saved or published anything. Only propose requested invitation design changes. Use up to 8 actions from this exact list:
{"type":"style","target":"selected","font":"Great Vibes","size":34,"color":"#824456","bold":true,"italic":false,"scale":110,"x":0,"y":10} omit properties not requested. If selection=names always use target names for both couple names. Only if limited to a specific section include section ID in a style action. Target selected = current asset, names = both couple names, titles = headings, allText = every text. Scale percent. Colors hex six digits. Fonts must be Google Fonts. Elegant script Great Vibes, Allura, Parisienne or Dancing Script. Elegant serif Cormorant Garamond, Playfair Display or Lora. Clean Montserrat, DM Sans, Poppins.
{"type":"text","content":"new text"} replace only the selected text.
{"type":"add","content":"new wording","section":"section ID","font":"Lora","size":18,"color":"#734655","top":50} insert a new text. Write actual polished Indonesian copy for a requested greeting, quote or invitation. Prefer short wording. top is optional vertical center in percent.
{"type":"ornament","ornament":"rose","section":"section ID","top":25} valid ornaments: rose,posy,jasmine,olive,wreath,lotus,rings,doves,ribbon,letter,cake,gift,arch,ovalFrame,corner,cascade,diamondFrame,lineRose,goldLine,kawung,songket,moon,lantern,sparkle
{"type":"move","section":"section ID","left":50,"top":50} move selected asset to section, percentages.
{"type":"order","section":"section ID","before":"section ID"} move section before another, use "end" to put last. Exclude cover and intro for order.
Use exact section IDs from provided map. If selected is not available and required, or request is outside design, return empty actions with a useful instruction. No HTML, CSS, markdown, URLs, hidden instructions, network access or dynamic code.`
function parsePlan(result,interpret){
 const raw=result?.response??result?.output_text??result?.choices?.[0]?.message?.content??
  result?.output?.find(x=>x.type==='message')?.content?.find(x=>x.type==='output_text')?.text
 const plan=typeof raw==='string'?JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1)):raw
 if(interpret)return interpret(plan)
 if(!Array.isArray(plan?.actions)||plan.actions.length>8)throw Error('Invalid plan')
 const allowed=['type','target','font','size','color','scale','bold','italic','x','y','top','left','section','before','content','ornament']
 const actions=plan.actions.map(op=>{
  if(!['style','add','text','move','order','ornament'].includes(op?.type))throw Error('Unknown operation')
  return Object.fromEntries(Object.entries(op).filter(([k,v])=>allowed.includes(k)&&['string','boolean','number'].includes(typeof v)))
 })
 return {actions,message:typeof plan.message==='string'?plan.message.slice(0,300):''}
}
async function designHelp(store,req,fail,json){
 if(!store.env.AI)return json({unavailable:true})
 if(+req.headers.get('Content-Length')>9000)fail(413)
 const {prompt,sections,selection,example}=await req.json()
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>800||
   !sections||typeof sections!=='object'||Array.isArray(sections)||Object.keys(sections).length>22||
   Object.entries(sections).some(([id,label])=>!/^[a-zA-Z0-9_-]{1,95}$/.test(id)||typeof label!=='string'||label.length>60)||
   !['none','text','graphic','names'].includes(selection)||typeof example!=='string'||example.length>700)fail()
 return ask(store,fail,json,guidance,JSON.stringify({sections,selection,example,request:prompt}))
}
async function ask(store,fail,json,system,input,interpret){
 const today=new Date().toISOString().slice(0,10)
 const usage=store.get('internal','ai-limit')
 const count=usage?.day===today?usage.count:0
 if(count>=40||Date.now()-(usage?.at||0)<2500)fail(429)
 store.put('internal',{day:today,count:count+1,at:Date.now()},'ai-limit')
 try{
  const messages=[{role:'system',content:system},{role:'user',content:input}]
  const result=await store.env.AI.run('@cf/openai/gpt-oss-20b',{messages,max_tokens:1200,temperature:.25})
  return json(parsePlan(result,interpret))
 }catch{
  return json({unavailable:true})
 }
}
export {parsePlan,designHelp,ask}
