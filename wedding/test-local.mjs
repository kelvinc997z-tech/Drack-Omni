import assert from 'node:assert/strict'
import {parsePlan,ask} from './design-help.js'
import {saveArtwork} from './artwork-store.js'
import {guestHost,guestRoute} from './guest-domain.js'
assert.throws(()=>parsePlan({response:'{"actions":[{"type":"publish"}]}'}))
assert.deepEqual(parsePlan({response:'{"actions":[{"type":"style","size":24,"html":"test"}]}'}).actions,[{type:'style',size:24}])
const configTest={orders:{paper:{sections:['rsvp','opening']}}}
const designTest={layout:'embun',layers:{'vector-decor-cover-birds--cover_0':{rank:1}},order:{sections:['guest-photos','morning'],'flow-cover':['option-dear--cover','option-heading--cover']}}
designTest.layers['photo-19--opening']={anchor:'story-title',left:33.3,top:49,boxWidth:72,boxRatio:.8}
saveArtwork(configTest,designTest,assert.fail,assert.fail,assert.fail)
assert.deepEqual(configTest.artwork.embun['photo-19--opening'],designTest.layers['photo-19--opening'])
assert.deepEqual(configTest.orders.embun,designTest.order)
assert.deepEqual(configTest.orders.paper.sections,['rsvp','opening'])
assert.equal(guestHost({}),'')
assert.equal(guestHost({GUEST_SUBDOMAIN:'wedding'}),'')
assert.equal(guestHost({GUEST_SUBDOMAIN:'bad.host'}),'')
assert.equal(guestHost({GUEST_SUBDOMAIN:'tamu-1'}),'tamu-1.drack.online')
for(const path of ['/admin','/admin.html','/api/admin','/api/config','/api/auth','/api/guest-link'])assert.ok(!guestRoute(path))
for(const path of ['/','/unggah','/api/drop','/api/video','/api/respond','/ornaments.js','/order.js','/guest-media.js'])assert.ok(guestRoute(path))
import {readFileSync} from 'node:fs'
const base='http://localhost:'+(Number(process.env.TEST_PORT)||8787)+'/api/'
const headers={'X-Hari':'1','Content-Type':'application/json'}
const post=(path,d,h=headers)=>fetch(base+path,{headers:h,body:JSON.stringify(d),method:'POST'})
assert.equal((await post('design-help',{prompt:'ubah font'})).status,401)
const login=await post('auth',{password:readFileSync(process.env.WEDDING_KEY_FILE,'utf8').trim()})
const admin={...headers,Cookie:login.headers.get('set-cookie').split(';')[0]}
import {interpretDashboard} from './dashboard-help.js'
import {localPlan,rupiah} from './public/chat-commands.js'
import {filterData,propose} from './public/chat-data.js'

// An existing installation may have already exhausted the former daily allowance.
{
 let usage={day:new Date().toISOString().slice(0,10),count:40,at:Date.now()-3000}
 let calls=0
 const model={run:async()=>{calls++;return {response:{area:'tasks',action:'list',actions:[]}}}}
 const store={env:{AI:model},get:()=>usage,put:(_,value)=>{usage=value}}
 const request=interpret=>ask(store,status=>{throw Error(String(status))},x=>x,'test','test',interpret)
 assert.deepEqual(await request(interpretDashboard),{area:'tasks',action:'list'})
 assert.deepEqual(Object.keys(usage),['at'])
 await assert.rejects(request(),/429/)
 usage.at-=3000
 assert.deepEqual((await request()).actions,[])
 assert.equal(calls,2)
 console.log('Dashboard and design AI past 40 requests, shared cooldown ok')
}
assert.deepEqual(interpretDashboard({area:'tasks',action:'edit',id:'secret',done:true,remove:true}),{area:'tasks',action:'edit',done:true})
assert.equal(localPlan('Berapa sisa tagihan?','home').area,'budget')
assert.equal(localPlan('Tamu belum jawab','home').filter,'pending')
assert.equal(localPlan('Ucapan belum disetujui','home').area,'book')
assert.equal(localPlan('Tambah foto prewedding','home').action,'add')
assert.equal(rupiah('12,5 juta'),12500000)
assert.equal(rupiah('Rp 1.200.000'),1200000)
assert.equal(rupiah('-2 jt'),null)
const cost=propose(localPlan('Tambah biaya Dekorasi 12,5 juta DP 3 juta'))[0].values
assert.deepEqual(cost,{name:'Dekorasi',cost:12500000,paid:3000000})
assert.equal(propose(localPlan('Bayar lagi 500 ribu'),{id:'x',...cost})[0].values.paid,3500000)
assert.throws(()=>propose(localPlan('Bayar Dekorasi 10 juta'),{id:'x',...cost}))
assert.throws(()=>propose(localPlan('Tambah tugas Pilih bunga PIC Ayu 31 Februari 2027')))
const guests=propose(localPlan('Tambah tamu Budi dan Rani grup Teman khusus akad'))
assert.equal(guests.length,2)
assert.equal(guests[1].values.scope,'akad')
assert.equal(guests[1].values.group,'Teman')
const sameNames=[{name:'Budi',id:'1'},{name:'Budi',id:'2'},{name:'Budi S',id:'3'}]
assert.equal(filterData(sameNames,localPlan('Budi hadir 2 orang')).length,2)
assert.equal(filterData(sameNames,localPlan('Ubah grupnya jadi Teman'),{area:'guests',id:'1'}).length,1)
for(const path of ['chat-apply','dashboard-help']){
 assert.ok(!guestRoute('/api/'+path))
 assert.equal((await post(path,{})).status,401)
}
const chatPost=(area,items)=>post('chat-apply',{area,items},admin)
const snapshot=async()=> (await fetch(base+'admin',{headers:admin})).json()
const start=await snapshot()
assert.equal((await chatPost('guests',[guests[0],{values:{name:'Bad',scope:'invalid'}}])).status,400)
assert.equal((await snapshot()).guests.length,start.guests.length)
assert.equal((await chatPost('budget',[{values:{...cost,paid:cost.cost+1}}])).status,400)
assert.equal((await post('config',{expected:{stream:'invalid'},stream:''},admin)).status,409)
const [sample]=await (await chatPost('guests',[guests[0]])).json()
try{
 const original=(await snapshot()).guests.find(x=>x.id===sample.id)
 const change=propose(localPlan('Budi hadir 1 orang'),original,2)
 assert.equal((await chatPost('guests',change)).status,200)
 assert.equal((await chatPost('guests',change)).status,409)
 assert.equal((await post('respond?i='+sample.id,{rsvp:'no'})).status,200)
 assert.equal((await chatPost('guests',propose(localPlan('Hapus tamu Budi'),original))).status,409)
 assert.equal((await snapshot()).guests.find(x=>x.id===sample.id).rsvp,'no')
}finally{
 assert.equal((await post('items/guests',{...sample,remove:true},admin)).status,200)
}
console.log('Chat commands, admin access, rollback and stale previews ok')
for(const layout of ['paper','embun']){
 const page=await fetch(new URL('/?theme='+layout,base),{headers:admin})
 assert.ok((await page.text()).includes('data-layout="'+layout+'"'))
}
for(const font of ['kaushan-script','quicksand','pinyon-script','newsreader']){
 const file=await fetch(new URL('/fonts/'+font+'.woff2',base))
 assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0,4).toString(),'wOF2')
}
for (const scope of ['akad','ramah','all']){
 const {id}=await (await post('items/guests',{name:'QA',scope},admin)).json()
 const {config,guest}=await (await fetch(base+'invite?i='+id)).json()
 assert.equal(guest.scope,scope)
 assert.equal(!!config.values[40],scope!=='ramah')
 assert.equal(!!config.values[45],scope!=='akad')
 const limit=config.theme?.limit||2
 assert.equal((await post('respond?i='+id,{rsvp:'yes',count:limit+1})).status,400)
 assert.equal((await post('respond?i='+id,{rsvp:'yes',count:limit,phone:'+62 812 0000 0000'})).status,200)
 const updated=await (await fetch(base+'invite?i='+id)).json()
 assert.equal(updated.guest.count,limit)
 assert.ok(!('phone' in updated.guest))
 const dashboard=await (await fetch(base+'admin',{headers:admin})).json()
 assert.equal(dashboard.guests.find(g=>g.id===id).phone,'+62 812 0000 0000')
 assert.equal((await post('respond?i='+id,{rsvp:'no'})).status,200)
 assert.equal((await (await fetch(base+'invite?i='+id)).json()).guest.count,0)
 assert.equal((await post('items/guests',{id,remove:true},admin)).status,200)
 assert.equal((await post('respond?i='+id,{rsvp:'yes'})).status,403)
 console.log(scope,'ok')
}

// Reject malformed designs atomically, including attempts to bind remote images.
for(const layers of [
 {'text-2':{font:'Fake CSS Font'}},
 {'text-2':{anchor:'<iframe>'}},
 {'photo-8':{anchor:'opening',left:-1}},
 {'photo-8':{anchor:'opening',top:101}},
 {'photo-8':{anchor:'opening',boxWidth:Infinity}},
 {'photo-8':{anchor:'opening',boxRatio:0}},
 {'vector-decor-test_1':{rank:-1}},
 {'vector-decor-test_1':{stroke:'url(https://example.org/)'}},
 {'vector-decor-test_2':{points:[[1,'2']]}},
 {'vector-decor-test_3':{points:[[5000,0]]}},
 {'vector-decor-test_4':{lineWidth:-1}},
 {'vector-decor-test_5':{d:'M0 0'}},
 {'extra-art':{anchor:'cover',ornament:'<svg>'}},
 {'extra-art':{anchor:'cover',ornament:'rose',tone:'url(test)'}},
 {'extra-shape':{anchor:'cover',shape:'image'}},
 {'extra-shape':{anchor:'cover',shape:'heart',content:'x'}},
 {'text-2':{color:'url(https://example.org/)'}},
 {'text-2':{x:5000}},
 {'text-2':{content:'Teks tidak boleh mengganti nama lewat format'}},
 {'extra-pic':{anchor:'cover',src:'https://example.org/image.jpg'}},
 {'decor-cover':{src:'/media/00000000-0000-0000-0000-000000000000.jpg'}},
 {'photo-8':{html:'<script>'}}
]){
 assert.equal((await post('config',{design:{layout:'classic',layers}},admin)).status,400)
}
for(const order of [[],{sections:['same','same']},{sections:[1]},{sections:['<script>']},{unknown:['a']},{'flow-cover':'invalid'}]){
 assert.equal((await post('config',{design:{layout:'classic',layers:{},order}},admin)).status,400)
}
for(const file of ['order.js','guest-media.js','drop.js','ornaments.js','artwork.js','vectors.js','vector-editor.js','studio.js','premiere.css','premiere.js']){
 assert.equal((await fetch(new URL('/'+file,base))).status,200)
}
console.log('editor validation ok')

// Upload-only URLs share the guest's quota but never act as RSVP credentials.
if((await (await fetch(base+'admin',{headers:admin})).json()).uploadsEnabled){
 const {id}=await (await post('items/guests',{name:'QA media',scope:'all'},admin)).json()
 let record,key
 try{
  key=(await (await post('guest-link',{id},admin)).json()).key
  assert.ok(key&&key!==id)
  assert.equal((await post('guest-link',{id})).status,403)
  assert.equal((await fetch(base+'invite?u='+key)).status,403)
  assert.equal((await post('respond?i='+key,{rsvp:'yes'})).status,403)
  const upload=data=>fetch(base+'video?u='+key,{method:'POST',headers:{'X-Hari':'1','Content-Type':'video/mp4'},body:data})
  assert.equal((await upload(Buffer.from('not a movie'))).status,415)
  // Synthetic MP4 container header for byte-range and moderation tests.
  const block=1024*1024
  const clip=Buffer.alloc(block+528)
  clip.write('ftypisom',4)
  clip.fill(23,block-3,block+2)
  assert.equal((await upload(clip)).status,200)
  record=(await (await fetch(base+'admin',{headers:admin})).json()).photos.find(x=>x.guest===id)
  assert.equal(record.kind,'video')
  assert.equal((await (await fetch(base+'drop?u='+key)).json()).remaining,11)
  const url=new URL(record.src+'?i='+id,base)
  assert.equal((await fetch(url)).status,404)
  assert.equal((await post('items/photos',{id:record.id,approved:true},admin)).status,200)
  const range=await fetch(url,{headers:{Range:'bytes='+(block-8)+'-'+(block+7)}})
  assert.equal(range.status,206)
  assert.deepEqual(Buffer.from(await range.arrayBuffer()),clip.subarray(block-8,block+8))
  assert.equal((await fetch(url,{headers:{Range:'bytes=9999999-'}})).status,416)
  assert.equal((await post('items/photos',{id:record.id,approved:false},admin)).status,200)
  assert.equal((await fetch(url)).status,404)
 }finally{
  if(record)await post('items/photos',{id:record.id,remove:true},admin)
  await post('items/guests',{id,remove:true},admin)
 }
 assert.equal((await fetch(base+'drop?u='+key)).status,403)
 console.log('upload links, moderation and video ranges ok')
}
