import {localPlan,norm} from './chat-commands.js'
import {labels,overview,describe,filterData,propose} from './chat-data.js'
const sample={
 home:['Ringkasan persiapan','Siapa yang belum RSVP?','Tugas belum selesai','Berapa sisa tagihan?'],
 guests:['Siapa yang belum RSVP?','Tambah tamu Rina, Dimas grup Teman resepsi','Rina hadir 2 orang','Salin link Rina'],
 tasks:['Tugas belum selesai','Tambah tugas Pesan katering PIC Ayu tenggat besok','Selesaikan tugas Pesan katering'],
 budget:['Berapa sisa tagihan?','Tambah biaya Dekorasi 12,5 juta DP 3 juta','Bayar Dekorasi 500 ribu'],
 photos:['Foto tamu pending','Setujui foto dari Rina'],book:['Ucapan belum disetujui','Setujui ucapan dari Rina'],
 album:['Daftar prewedding','Tambah foto prewedding'],theme:['Lihat tema','Pakai tema Embun Pagi','Aktifkan unggahan tamu'],
 stream:['Lihat siaran','Atur siaran https://example.com/live'],studio:['Buka editor visual','Font nama mempelai Great Vibes'],
 editor:['Buka editor','Ubah lokasi akad jadi Gedung Serbaguna']
}
const features={uploads:'Unggahan tamu',photos:'Galeri',wishes:'Ucapan',story:'Cerita cinta',intro:'Intro',sound:'Musik',family:'Keluarga',calendar:'Kalender',dress:'Busana',gifts:'Hadiah'}
const layouts={classic:'Premiere',paper:'Paper Atelier',embun:'Embun Pagi'}
let chat,input,log,send,previous,last,busy=false,proposal,context
function showChat(){
 if(!chat)build()
 if(!log.childElementCount)welcome()
 if(context!==page){
  previous=null
  context=page
  $('#chat-context').textContent=pages[page][0]
  $('#chat-prompts').replaceChildren()
  for(const text of sample[page]||sample.home)button($('#chat-prompts'),text,()=>{input.value=text;input.focus()})
 }
 chat.showModal()
 if(innerWidth>680)input.focus()
 scrollEnd()
}
function build(){
 chat=document.createElement('dialog')
 chat.id='admin-chat'
 chat.setAttribute('aria-label','Asisten pernikahan')
 chat.innerHTML=`<div class="ch-head"><div class="ch-mark">${icon('sparkles')}</div><div><h2>Asisten pernikahan</h2><small id="chat-context"></small></div>
 <button id="chat-clear" title="Percakapan baru" aria-label="Percakapan baru">${icon('square-pen')}</button>
 <button id="chat-close" aria-label="Tutup asisten">${icon('x')}</button></div>
 <div id="chat-log" role="log" aria-live="polite"></div>
 <div class="ch-foot"><div id="chat-prompts"></div>
 <form id="chat-form"><textarea id="chat-input" rows="2" maxlength="800" aria-label="Pesan untuk asisten" placeholder="Ketik permintaan Anda…" required></textarea><button id="chat-send" aria-label="Kirim pesan">${icon('send')}</button></form>
 <label><input type="checkbox" id="chat-ai" checked> Gunakan AI Cloudflare untuk perintah bebas</label>
 <small>Hanya pesan bebas yang dikirim ke AI. Hindari data sensitif. Riwayat hilang saat halaman dimuat ulang.</small></div>`
 document.body.append(chat)
 input=$('#chat-input');log=$('#chat-log');send=$('#chat-send')
 $('#chat-close').onclick=()=>chat.close()
 $('#chat-clear').onclick=()=>{
  if(busy)return
  last=null;previous=null;proposal=null;input.value=''
  log.replaceChildren();welcome();input.focus()
 }
 $('#chat-form').onsubmit=e=>{e.preventDefault();submit(input.value)}
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit(input.value)}
 }
 lucide.createIcons()
}
function scrollEnd(){
 requestAnimationFrame(()=>{
  const line=log.lastElementChild
  if(line&&line.offsetHeight>log.clientHeight-32)line.scrollIntoView({block:'start'})
  else log.scrollTop=log.scrollHeight
 })
}
function node(parent,tag,text,cls=''){
 const el=document.createElement(tag)
 el.className=cls
 el.textContent=text
 parent.append(el)
 return el
}
function button(parent,label,handler,cls=''){
 const b=node(parent,'button',label,cls)
 b.type='button'
 b.onclick=()=>run(handler)
 return b
}
function say(text,cls=''){
 const el=node(log,'div',text,'ch-line '+cls)
 scrollEnd()
 return el
}
function welcome(){
 const box=say('','welcome')
 node(box,'h3','Apa yang ingin Anda atur?')
 node(box,'p','Tanyakan perkembangan acara atau tulis perubahan. Saya akan menampilkan rinciannya sebelum Anda menyimpan.')
 const quick=node(box,'div','','ch-quick')
 for(const [area,iconName,text] of [['guests','users','Tamu belum jawab'],['tasks','calendar-check','Tugas belum selesai'],['budget','wallet','Sisa tagihan']]){
  const b=button(quick,'',()=>submit(text))
  b.innerHTML=`${icon(iconName)}<span>${text}</span>${icon('arrow-up-right')}`
 }
 button(quick,'Buka asisten desain',()=>design(''),'ch-design')
 lucide.createIcons()
}
async function run(fn){
 if(busy)return
 try{await fn()}catch(e){say(e.message,'error')}
}
function lock(on){
 busy=on;send.disabled=on;$('#chat-clear').disabled=on
 chat.setAttribute('aria-busy',String(on))
}
function retire(message='Pratinjau dibatalkan.'){
 if(!proposal)return
 proposal.querySelector('.ch-actions')?.remove()
 node(proposal,'small',message)
 proposal=null
}
function preview(title,text,commit,remove=false){
 retire()
 const box=say('','ch-plan')
 node(box,'strong',title)
 node(box,'p',text)
 if(remove)node(box,'small','Penghapusan bersifat permanen.'+(title.includes('Tamu')?' Tautan tamu juga akan dinonaktifkan.':''))
 const row=node(box,'div','','ch-actions')
 proposal=box
 button(row,'Batal',retire)
 button(row,remove?'Hapus permanen':'Simpan perubahan',async()=>{
  if(proposal!==box)return
  if(dirty||saving)throw Error('Simpan atau batalkan perubahan yang masih terbuka di dashboard terlebih dahulu.')
  lock(true)
  try{
   const result=await commit()
   proposal=null
   row.remove()
   node(box,'small','Tersimpan')
   const saved=say(result.text,'success')
   if(result.guest)guestLinks(saved,result.guest)
   if(!dirty&&!saving)await refresh()
  }catch(e){
   if(proposal===box)retire('Muat ulang data sebelum mencoba lagi.')
   throw e
  }finally{lock(false)}
 },remove?'ch-danger':'ch-primary')
 scrollEnd()
 return box
}
function design(prompt){
 chat.close()
 if(page==='studio'){
  $('#design-help').open=true
  $('#instruction').value=prompt
  $('#instruction').focus()
 }else{
  showDesignHelp=true
  pendingDesign=prompt
  location.hash='studio'
 }
}
function go(k){
 chat.close()
 if(k==='studio')design('')
 else location.hash=k
}
function menu(k,text){
 const box=say(text)
 button(box,'Buka '+pages[k][0],()=>go(k))
 return box
}
function guestLinks(box,x){
 for(const [label,upload] of [['Salin undangan',false],['Salin tautan unggah',true]]){
  if(upload&&!D.uploadsEnabled)continue
  button(box,label,async()=>{
   const token=upload?(await api('guest-link',{id:x.id})).key:x.id
   const link=shareOrigin()+(upload?'/unggah?u=':'/?i=')+token
   try{await navigator.clipboard.writeText(link);say('Tautan disalin. Bagikan hanya kepada tamu tersebut.')}
   catch{const v=node(box,'input','');v.value=link;v.readOnly=true;v.select()}
  })
 }
}
function media(parent,area,x){
 if(!['photos','album'].includes(area)||!x.src)return
 const thumb=node(parent,x.kind==='video'?'video':'img','')
 thumb.src=x.src
 if(x.kind==='video'){thumb.controls=true;thumb.preload='none'}
 else thumb.alt=x.name||'Foto'
}
function listRows(box,area,rows,select){
 let offset=0
 function next(){
  for(const x of rows.slice(offset,offset+6)){
   const card=node(box,'div','','ch-record')
   media(card,area,x)
   if(select)button(card,describe(area,x)+' · #'+x.id.slice(-6),()=>select(x),'ch-choice')
   else{
    node(card,'div',describe(area,x))
    if(area==='guests')guestLinks(card,x)
    if(area==='tasks'||area==='budget'||area==='book'||area==='photos'){
     const op=area==='tasks'?{action:'edit',done:!x.done}:area==='budget'?{action:'edit',settle:true}:{action:x.approved?'hide':'approve'}
     const label=area==='tasks'?(x.done?'Buka kembali':'Tandai selesai'):area==='budget'?'Catat pelunasan':x.approved?'Sembunyikan':'Setujui'
     if(area!=='budget'||x.paid<x.cost)button(card,label,()=>recordPlan({...op,area},x,rows))
    }
   }
  }
  offset+=6
  if(rows.length>offset){
   const moreBtn=button(box,'Lihat berikutnya',()=>{moreBtn.remove();const prev=box.lastElementChild;next();prev.nextElementSibling?.scrollIntoView({block:'start'})})
  }
 }
 next()
}
function recordPlan(op,x,rows){
 const {area}=op
 if(x)last={area,id:x.id}
 if(['link','uploadLink'].includes(op.action)&&area==='guests'){
  const box=say(describe(area,x))
  guestLinks(box,x)
  return
 }
 const items=propose(op,x,D.config.theme?.limit||2)
 const removed=op.action==='delete'
 let text=items.map(item=>{
  const old=item.before&&describe(area,item.before)
  if(removed)return old
  return (old?`Semula\n${old}\n\nMenjadi\n`:'')+describe(area,{...item.before,...item.values})
 }).join('\n')
 if(op.action==='add'){
  const names=new Set(rows.map(x=>norm(x.name)))
  if(items.some(i=>{const key=norm(i.values.name);if(names.has(key))return true;names.add(key);return false}))text+='\n\nPerhatian, ada nama yang sama. Periksa sebelum menyimpan.'
 }
 const box=preview((removed?'Hapus ':x?'Ubah ':'Tambah ')+(items.length>1?items.length+' ':'')+labels[area],text,async()=>{
  const results=await api('chat-apply',{area,items})
  last=removed||results.length!==1?null:{area,id:results[0].id}
  return {text:removed?'Data dihapus.':`${results.length} data tersimpan di ${pages[area][0]}.`,guest:area==='guests'?last:null}
 },removed)
 if(x)media(box,area,x)
}
function settings(op,data){
 const {area}=op,c=data.config,t={...defaults,...c.theme}
 let key,value,detail
 if(area==='stream'){
  if(op.action==='list')return menu(area,c.stream||'Siaran belum diaktifkan.')
  if(typeof op.stream!=='string')return menu(area,'Contoh “Atur siaran https://example.com/live”.')
  if(op.stream&&!/^https:\/\/[^/\s]+\S*$/i.test(op.stream))throw Error('Gunakan tautan HTTPS yang valid.')
  key='stream';value=op.stream
  detail=`${c.stream||'Belum diatur'} → ${value||'Nonaktif'}`
 }else if(area==='theme'){
  if(op.action==='list')return menu(area,`Tema aktif · ${layouts[t.layout]}\n${Object.keys(features).filter(k=>t[k]).map(k=>features[k]).join(', ')}`)
  key='theme';value={...t}
  if(Object.hasOwn(layouts,op.layout)){value.layout=op.layout;detail=`${layouts[t.layout]} → ${layouts[value.layout]}`}
  else if(Object.hasOwn(features,op.feature)&&typeof op.enabled==='boolean'){
   value[op.feature]=op.enabled
   detail=`${features[op.feature]} → ${op.enabled?'Aktif':'Nonaktif'}`
  }else return menu(area,'Pilih Premiere, Paper Atelier, atau Embun Pagi.')
 }else if(area==='editor'&&Number.isInteger(op.field)){
  key='values';value={[op.field]:op.value}
  detail=`${op.label}\n${c.values[op.field]??data.fields[op.field].value} → ${op.value}`
  if([41,42,46,47].includes(op.field))detail+='\nHanya teks undangan yang berubah. Hitung mundur tetap sama.'
 }else return menu(area,'Gunakan editor untuk memilih teks atau berkas foto.')
 preview('Ubah '+pages[area][0],detail+'\n\nBerlaku pada undangan tamu.',async()=>{
  await api('config',{[key]:value,expected:{[key]:c[key]??null}})
  return {text:'Pengaturan undangan tersimpan.'}
 })
}
async function processMessage(prompt){
 const opLocal=localPlan(prompt,page,previous)
 if(opLocal?.help)return welcome()
 let op=opLocal
 if(!op){
  if(!$('#chat-ai').checked||/https?:|@|(?:\d[ -]?){8,}/i.test(prompt))return say('Coba format perintah cepat. Contohnya “Tambah tamu Rina grup Teman” atau “Tambah tugas Pesan bunga PIC Ani”.')
  op=await api('dashboard-help',{prompt,menu:page,previous})
  if(op.unavailable)return say('AI belum tersedia. Perintah cepat di bawah tetap bisa digunakan.')
  if(op.message)return say(op.message)
 }
 const {area,action}=op
 if(!Object.hasOwn(pages,area))throw Error('Menu belum dikenali.')
 previous=area
 if(action==='open')return menu(area,'Buka menu untuk mengelola data lebih lengkap.')
 if(area==='studio'||action==='design'){
  const box=say('Lanjutkan di kanvas untuk meninjau hasil desain.')
  return button(box,'Bawa ke editor visual',()=>design(prompt))
 }
 const data=await api('admin')
 if(area==='home')return say(['guests','tasks','budget'].map(k=>pages[k][0]+'\n'+overview(k,data[k])).join('\n\n'))
 if(['theme','stream','editor'].includes(area))return settings(op,data)
 if(area==='album'&&action==='add'){
  const box=say('Pilih foto dari perangkat. Foto tampil setelah formulir disimpan.')
  return button(box,'Pilih foto',()=>{
   if(dirty||saving)throw Error('Simpan dulu perubahan di dashboard.')
   chat.close()
   const trigger=document.createElement('button')
   trigger.dataset.act='edit:album'
   trigger.hidden=true
   document.body.append(trigger)
   trigger.click()
   trigger.remove()
  })
 }
 const rows=data[area]
 if(action==='add')return recordPlan(op,null,rows)
 const matches=filterData(rows,op,last)
 if(action==='list'){
  last=matches.length===1?{area,id:matches[0].id}:null
  const box=say(matches.length?overview(area,matches):area==='budget'&&!op.match?'Tidak ada tagihan yang sesuai. Sisa Rp0.':'Belum ada data yang sesuai.')
  listRows(box,area,matches)
  return
 }
 if(!matches.length){
  last=null
  return menu(area,'Data tidak ditemukan. Cek nama atau gunakan menu ini.')
 }
 if(matches.length===1&&op.match)return recordPlan(op,matches[0],rows)
 last=null
 const box=say('Pilih satu data yang dimaksud.')
 listRows(box,area,matches,x=>recordPlan(op,x,rows))
}
async function submit(raw){
 const prompt=raw.trim()
 if(!prompt||busy)return
 input.value=''
 if(/^(simpan|simpan perubahan|konfirmasi)$/i.test(prompt)){
  const save=proposal?.querySelector('.ch-primary')
  if(save)save.click()
  else say(proposal?'Untuk menghapus, gunakan tombol Hapus permanen.':'Belum ada perubahan untuk disimpan.')
  return
 }
 retire()
 say(prompt,'mine')
 if(/^(batal|batalkan)$/i.test(prompt)){say('Tidak ada perubahan yang disimpan.');return}
 lock(true)
 const thinking=say('Memeriksa…','thinking')
 try{await processMessage(prompt)}
 catch(err){say(err.message,'error')}
 finally{
  thinking.remove()
  lock(false)
  if(innerWidth>680)input.focus()
  scrollEnd()
 }
}

export {showChat}
