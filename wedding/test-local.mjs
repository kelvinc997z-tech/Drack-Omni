import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const base='http://localhost:8787/api/'
const headers={'X-Hari':'1','Content-Type':'application/json'}
const post=(path,d,h=headers)=>fetch(base+path,{headers:h,body:JSON.stringify(d),method:'POST'})
const login=await post('auth',{password:readFileSync(process.env.WEDDING_KEY_FILE,'utf8').trim()})
const admin={...headers,Cookie:login.headers.get('set-cookie').split(';')[0]}
for (const scope of ['akad','ramah','all']){
 const {id}=await (await post('items/guests',{name:'QA',scope},admin)).json()
 const {config,guest}=await (await fetch(base+'invite?i='+id)).json()
 assert.equal(guest.scope,scope)
 assert.equal(!!config.values[40],scope!=='ramah')
 assert.equal(!!config.values[45],scope!=='akad')
 assert.equal((await post('respond?i='+id,{rsvp:'yes'})).status,200)
 assert.equal((await post('items/guests',{id,remove:true},admin)).status,200)
 assert.equal((await post('respond?i='+id,{rsvp:'yes'})).status,403)
 console.log(scope,'ok')
}
