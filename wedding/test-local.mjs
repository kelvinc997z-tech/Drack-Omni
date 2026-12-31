import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const base='http://localhost:'+(Number(process.env.TEST_PORT)||8787)+'/api/'
const headers={'X-Hari':'1','Content-Type':'application/json'}
const post=(path,d,h=headers)=>fetch(base+path,{headers:h,body:JSON.stringify(d),method:'POST'})
const login=await post('auth',{password:readFileSync(process.env.WEDDING_KEY_FILE,'utf8').trim()})
const admin={...headers,Cookie:login.headers.get('set-cookie').split(';')[0]}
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
 {'vector-decor-test_1':{stroke:'url(https://example.org/)'}},
 {'vector-decor-test_2':{points:[[1,'2']]}},
 {'vector-decor-test_3':{points:[[5000,0]]}},
 {'vector-decor-test_4':{lineWidth:-1}},
 {'vector-decor-test_5':{d:'M0 0'}},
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
for(const file of ['artwork.js','vectors.js','vector-editor.js','studio.js','premiere.css','premiere.js']){
 assert.equal((await fetch(new URL('/'+file,base))).status,200)
}
console.log('editor validation ok')
