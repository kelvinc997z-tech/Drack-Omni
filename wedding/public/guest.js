
const params=new URLSearchParams(location.search)
const query=params.has('i')?'?i='+encodeURIComponent(params.get('i')):''
const media=src=>src.startsWith('/media/')?src+query:src
const readonly=!query||params.has('preview')
async function submitGuest(path,body){

 const file=body instanceof FormData
 const r=await fetch('/api/'+path+query,{method:'POST',headers:{'X-Hari':'1',...file?{}:{'Content-Type':'application/json'}},body:file?body:JSON.stringify(body)})
 if(!r.ok)throw Error(({403:'Gunakan tautan pribadi tamu untuk mengirim.',429:'Maksimal 12 foto per undangan.',413:'Foto terlalu besar.'})[r.status]||'Gagal mengirim. Coba lagi.')
}
const field=i=>$(`[data-text="${i}"]`)
function addPhotos(target,items){
 for(const item of items){
  const img=document.createElement('img')
  img.src=media(item.src);img.alt=item.name;img.onclick=()=>preview(img.src)
  if(item.id)img.dataset.album=item.id
  target.append(img)
 }
}
async function init(){
 const r=await fetch('/api/invite'+query)
 if(!r.ok)throw Error('Undangan tidak tersedia')
 const {config,guest,album,photos,book}=await r.json()
 window.weddingTime=Date.parse(config.date+'+07:00')
 window.qr=config.values[113].startsWith('/media/')?media(config.values[113]):'/gift-qr'+query
 countdown()
 for(const [k,v] of Object.entries(config.values)){
  if(k==="64")continue
  if(field(k))field(k).textContent=v
  const photo=$(`[data-photo="${k}"]`),a=$(`[data-link="${k}"]`)
  if(photo?.tagName==='IMG')photo.src=media(v)
  else if(photo?.style.backgroundImage)photo.style.backgroundImage=photo.style.backgroundImage.replace(/url\([^)]*\)/,`url("${media(v)}")`)
  if(a&&v&&a.tagName==='A')a.href=v
 }
 document.title=field(2).textContent+' & '+field(3).textContent
 if(guest)field(6).textContent=guest.name
 for(const input of [$('form input'),$('.wf-input')]){
  input.value=field(6).textContent;input.readOnly=true
 }
 if(guest?.rsvp)$(`input[value="${guest.rsvp}"]`).checked=true
 const scope=guest?.scope||'all'
 if(scope==='ramah'){
  field(40).closest('[data-type=group]').hidden=true
  $('.nfs-cd').hidden=true
  field(16).closest('.widget-block').hidden=true
 }
 if(scope!=='all'){
  const locationLink=config.values[scope==='akad'?54:55]
  if(locationLink)$('[data-link="56"]').href=locationLink
 }
 if(scope!=='akad')field(45).closest('[data-type=group]').style.display='block'
 // The embedded map belongs to the reception. Do not load it for akad-only guests.
 const frame=$('.mp-frame')
 const map=frame.closest('[data-type=maps]')
 const mainLink=$('[data-link="56"]')
 for(const i of [54,55]){
  const link=$('[data-link="'+i+'"]')
  const show=link.hasAttribute('href')&&link.href!==mainLink.href
  link.closest('[data-type=link]').style.display=show?'block':'none'
 }
 mainLink.closest('[data-type=button]').hidden=!mainLink.hasAttribute('href')
 if(scope==='akad'||!config.values[57])map.hidden=true
 else{
  const detail=document.createElement('details')
  const summary=document.createElement('summary')
  summary.textContent='Peta lokasi'
  frame.title=summary.textContent
  detail.append(summary,frame.parentElement)
  // Keep the extra map shortcut beside the map, after both event-specific links.
  if(scope==='all'&&config.values[54]&&config.values[55]){
   detail.append(mainLink.closest('[data-type=button]'))
  }
  map.append(detail)
  detail.ontoggle=()=>{
   if(detail.open&&!frame.hasAttribute('src'))frame.src=config.values[57]
  }
 }
 for(let i=106;i<=111;i++)field(i).closest('.widget-block').hidden=!config.stream
 const stream=field(111).closest('a')
 stream.href=config.stream;stream.target='_blank';stream.rel='noopener'
 const gallery=$('.gb-masonry')
 gallery.classList.add('wedding-grid')
 gallery.replaceChildren()
 const slides=album.length?album:[19,34,120,112].map(i=>({src:config.values[i],name:'Prewedding'})).filter(item=>item.src)
 addPhotos(gallery,slides)
 all('.nfs-ep-thumb img').forEach((img,i)=>{
  if(slides.length&&!config.values[img.dataset.photo]?.startsWith('/media/')){
   img.src=media(slides[i%slides.length].src)
  }
  img.alt=''
 })
 const block=document.createElement('div')
 block.className='memories'
 block.innerHTML='<h2>Foto tamu</h2><p>Bagikan momen bersama kedua mempelai. Foto akan ditinjau sebelum ditampilkan.</p><label>Unggah foto<input type="file" accept="image/jpeg,image/png,image/webp" hidden></label><div class="wedding-grid"></div>'
 $('.nfs-galeri-seksi').after(block)
 addPhotos(block.querySelector('.wedding-grid'),photos)
 block.querySelector('input').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const body=new FormData()
  body.append('file',await compress(file),'foto.jpg')
  await submitGuest('upload',body)
  notice('Foto dikirim untuk ditinjau.')
  e.target.value=''
 }
 $('form').onsubmit=async e=>{
  e.preventDefault()
  if(readonly)return notice("Mode pratinjau. Respons tidak dikirim.")
  const choice=$('input[name=rsvp]:checked')
  if(!choice)return notice('Pilih konfirmasi kehadiran.')
  await submitGuest('respond',{rsvp:choice.value})
  notice('Konfirmasi kehadiran tersimpan.')
 }
 field(92).closest('a').onclick=async e=>{
  e.preventDefault()
  if(readonly)return notice("Mode pratinjau. Respons tidak dikirim.")
  const [,address,message]=all('.wf-input').map(el=>el.value.trim())
  if(!message)return notice('Tulis ucapan dahulu.')
  await submitGuest('respond',{address,message})
  notice('Ucapan dikirim untuk ditinjau.')
 }
 const wishes=document.createElement('div')
 wishes.className='memories'
 for(const entry of book){
  const b=document.createElement('b'),p=document.createElement('p')
  b.textContent=entry.name;p.textContent=entry.message;wishes.append(b,p)
 }
 if(book.length)field(92).closest('[data-type=canvas]').after(wishes)
 if(readonly){
  block.querySelector('label').remove()
  for(const el of [$('form'),$('.wf-fields')])el.insertAdjacentHTML('beforeend','<small class="local-note">Mode pratinjau · Respons tidak dikirim.</small>')
 }
 setupPremiere(config,openInvitation)
 applyArtwork(config,'classic')
 document.body.style.visibility='visible'
}
window.addEventListener('unhandledrejection',e=>notice(e.reason.message))
init().catch(()=>{
 document.body.innerHTML='<main class="memories"><p>Undangan gagal dimuat. Periksa koneksi dan tautan pribadi Anda.</p><button>Muat ulang</button></main>'
 $('button').onclick=()=>location.reload()
 document.body.style.visibility='visible'
})

