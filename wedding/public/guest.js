
const query=location.search
async function submitGuest(path,body){
 const file=body instanceof FormData
 const r=await fetch('/api/'+path+query,{method:'POST',headers:{'X-Hari':'1',...file?{}:{'Content-Type':'application/json'}},body:file?body:JSON.stringify(body)})
 if(!r.ok)throw Error(({403:'Gunakan tautan pribadi tamu untuk mengirim.',429:'Maksimal 12 foto per undangan.',413:'Foto terlalu besar.'})[r.status]||'Gagal mengirim. Coba lagi.')
}
const field=i=>$(`[data-text="${i}"]`)
function addPhotos(target,items){
 for(const item of items){
  const img=document.createElement('img')
  img.src=item.src;img.alt=item.name;img.onclick=()=>preview(img.src)
  target.append(img)
 }
}
async function init(){
 const r=await fetch('/api/invite'+query)
 if(!r.ok)throw Error('Undangan tidak tersedia')
 const {config,guest,album,photos,book}=await r.json()
 window.weddingTime=Date.parse(config.date+'+07:00')
 window.qr=config.values[113]||'/gift-qr'+query
 countdown()
 for(const [k,v] of Object.entries(config.values)){
  if(field(k))field(k).textContent=v
  const photo=$(`[data-photo="${k}"]`),a=$(`[data-link="${k}"]`)
  if(photo?.tagName==='IMG')photo.src=v
  else if(photo?.style.backgroundImage)photo.style.backgroundImage=photo.style.backgroundImage.replace(/url\([^)]*\)/,`url("${v}")`)
  if(a){if(a.tagName==='IFRAME')a.src=v;else a.href=v}
 }
 document.title=field(2).textContent+' & '+field(3).textContent
 if(guest)field(6).textContent=guest.name
 for(const input of [$('form input'),$('.wf-input')]){
  input.value=field(6).textContent;input.readOnly=true
 }
 if(guest?.rsvp)$(`input[value="${guest.rsvp}"]`).checked=true
 const scope=guest?.scope||'all'
 if(scope==='ramah')field(40).closest('[data-type=group]').hidden=true
 if(scope!=='akad')field(45).closest('[data-type=group]').style.display='block'
 for(let i=106;i<=111;i++)field(i).closest('.widget-block').hidden=!config.stream
 const stream=field(111).closest('a')
 stream.href=config.stream;stream.target='_blank';stream.rel='noopener'
 const gallery=$('.gb-masonry')
 gallery.classList.add('wedding-grid')
 gallery.replaceChildren()
 addPhotos(gallery,album.length?album:[19,34,120,112].map(i=>({src:config.values[i]||($(`[data-photo="${i}"]`).src||$(`[data-photo="${i}"]`).style.backgroundImage.match(/url\("([^"]+)/)[1]),name:'Prewedding'})))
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
  const choice=$('input[name=rsvp]:checked')
  if(!choice)return notice('Pilih konfirmasi kehadiran.')
  await submitGuest('respond',{rsvp:choice.value})
  notice('Konfirmasi kehadiran tersimpan.')
 }
 field(92).closest('a').onclick=async e=>{
  e.preventDefault()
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
 document.body.style.visibility='visible'
}
window.addEventListener('unhandledrejection',e=>notice(e.reason.message))
init().catch(e=>{document.body.style.visibility='visible';notice(e.message);console.error(e)})

