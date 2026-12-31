// Never send dashboard records or internal identifiers to the model.
const instruction=`Classify ONE Indonesian wedding admin message. Return only JSON. Never claim execution. Schema
{"area":"guests|tasks|budget|photos|book|album|stream|theme|editor|studio|home","action":"list|add|edit|delete|link|uploadLink|approve|hide|open|design","match":"existing name","name":"new name or title","filter":"pending|yes|no|done|unpaid|overdue","group":"guest group","scope":"all|akad|ramah","rsvp":"yes|no|pending","count":2,"owner":"task owner","date":"YYYY-MM-DD","done":true,"cost":2500000,"paid":500000,"increment":100000,"layout":"paper|embun|classic","feature":"uploads|photos|wishes|story|intro|sound|gifts|family|calendar|dress","enabled":true}.
Only include fields expressly requested. Use JSON numbers. jt/juta=1000000 rb/ribu/k=1000. paid is absolute amount already paid, increment is ADDITIONAL payment. Never guess amounts. name for add, match for list/edit/delete, name on edit only for rename. Use match="@last" only for explicit references to the last item. Planner=tasks, mark done via edit done true. Scope ramah=reception only. Moderate by sender name. List for questions and summaries, never invent data. For design use studio/design. For ambiguous or unsupported requests only return {"message":"brief clarification in Indonesian"}. No external sending, no bulk deletion. Dates in WIB.`
const areas=['guests','tasks','budget','photos','book','album','stream','theme','editor','studio','home']
function interpretDashboard(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Bad response')
 if(!areas.includes(raw.area)||!['list','add','edit','delete','link','uploadLink','approve','hide','open','design'].includes(raw.action)){
  return {message:typeof raw.message==='string'?raw.message.slice(0,240):'Mohon sebutkan menu dan data yang ingin diubah.'}
 }
 const plan={area:raw.area,action:raw.action}
 for(const field of ['match','name','filter','group','scope','rsvp','owner','date','layout','feature']){
  if(typeof raw[field]==='string'&&raw[field].trim())plan[field]=raw[field].trim().slice(0,150)
 }
 for(const field of ['cost','paid','increment','count'])if(Number.isSafeInteger(raw[field]))plan[field]=raw[field]
 for(const field of ['done','enabled'])if(typeof raw[field]==='boolean')plan[field]=raw[field]
 return plan
}
async function dashboardHelp(store,req,fail,json,ask){
 if(!store.env.AI)return json({unavailable:true})
 if(+req.headers.get('Content-Length')>5000)fail(413)
 const {prompt,menu,previous}=await req.json()
 if(!areas.includes(menu)||previous&&!areas.includes(previous)||typeof prompt!=='string'||!prompt.trim()||prompt.length>800)fail()
 const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10)
 return ask(store,fail,json,instruction,JSON.stringify({today,menu,previous,request:prompt}),interpretDashboard)
}
export {dashboardHelp,interpretDashboard}
