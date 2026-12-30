
const $=s=>document.querySelector(s)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const params=new URLSearchParams(location.search)
const q=params.has('i')?'?i='+encodeURIComponent(params.get('i')):''
const readonly=!q||params.has('preview')
const media=s=>s.startsWith('/media/')?s+q:s
let timer
function notify(msg){
 $('output').textContent=msg
 clearTimeout(timer);timer=setTimeout(()=>$('output').textContent='',3500)
}
async function send(route,body){
 if(readonly)throw Error('Pratinjau saja. Gunakan tautan tamu untuk mengirim.')
 const file=body instanceof FormData
 const res=await fetch('/api/'+route+q,{method:'POST',headers:{'X-Hari':'1',...file?{}:{'Content-Type':'application/json'}},body:file?body:JSON.stringify(body)})
 if(!res.ok)throw Error(res.status===429?'Batas 12 foto tercapai.':'Gagal mengirim. Periksa isian dan coba lagi.')
}
function saveDate(date,title,place){
 const instant=Date.parse(date+'+07:00')
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace('.000','')
 const escapeICS=s=>s.replace(/[\\,;]/g,'\\$&').replace(/\r?\n/g,'\\n')
 const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Satu Hari//Wedding//ID','BEGIN:VEVENT','UID:'+instant+'@wedding.drack.online','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(instant),'SUMMARY:'+escapeICS(title),'LOCATION:'+escapeICS(place),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}))
 a.download='undangan.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function load(){
 const r=await fetch('/api/invite'+q)
 if(!r.ok)throw Error('Undangan tidak ditemukan')
 const data=await r.json()
 const embun=document.documentElement.dataset.layout==='embun'
 let interval,stopDawn
 function render(options){
  clearInterval(interval)
  stopDawn?.()
  $('audio')?.pause()
  const {guest,config,album,photos,book}=data,v=config.values
  const opt={photos:true,gifts:true,family:true,calendar:true,story:true,uploads:true,wishes:true,color:'garden',limit:2,heading:'The Wedding Of',open:'Buka Undangan',dear:'Kepada Yth.\nBapak/Ibu/Saudara/i',...config.theme,...options}
  const field=(i,tag='span',fallback='')=>`<${tag} data-text="${i}">${esc(v[i]||fallback)}</${tag}>`
  const name=esc(guest?.name||v[6]),recipient=field(6)
  const couple=field(2)+' &amp; '+field(3)
  const scope=guest?.scope||'all'
  const events=[{n:40,map:54,date:config.date},{n:45,map:55,date:opt.reception}].filter(e=>e.n===40?scope!=='ramah':scope!=='akad')
  const date=events[0].date
  if(embun&&opt.heading==='The Wedding Of'&&config.theme?.layout!=='embun'&&!options)opt.heading='Undangan Pernikahan'
  const dawn=embun?dawnScene(opt,name,recipient,date,events[0].n+1,field):null
  const initials=esc(v[2][0])+esc(v[3][0])
  const pic=(src,alt='',attribute='')=>`<img ${attribute} src="${esc(media(src))}" alt="${esc(alt)}" loading="lazy">`
  const photo=i=>pic(v[i],'',`data-photo="${i}"`)
  const link=(key,label,fallback)=>{
   const src=key===null?config.stream:v[key]
   return src?`<a ${key===null?'':`data-link="${key}"`} href="${esc(src)}" class="pill" target="_blank" rel="noopener noreferrer">${field(label,'span',fallback)}</a>`:''
  }
  const gallery=album.length?album:[19,34,120,112].map(index=>({index,src:v[index],name:'Prewedding'}))
  const tiles=items=>`<div class="tiles">${items.map(x=>{
   const attribute=items===photos?'':items===album?`data-album="${esc(x.id)}"`:`data-photo="${x.index}"`
   return `<button class="zoom" aria-label="Buka foto ${esc(x.name)}">${pic(x.src,x.name,attribute)}</button>`
  }).join('')}</div>`
  const copy=(key,label)=>`<button type="button" data-copy="${key}" data-label="${key===105?'copy-address':'copy-number-'+key}">${label}</button>`
  const people=opt.familyList?`<p data-option="familyList">${esc(opt.familyList)}</p>`:field(116,'p')+field(117,'p')
  document.title=v[2]+' & '+v[3]
  document.body.dataset.color=opt.color
  $('main').innerHTML=`
   <article class="cover">
    ${embun?dawn.cover:`<div class="arch" data-decor="arch"></div>${garden()}
    <div class="monogram" data-decor="cover-monogram">${initials}</div>
    <div class="intro"><small data-option="heading">${esc(opt.heading)}</small><h1>${field(2)}<em>&amp;</em>${field(3)}</h1></div>
    <div class="receiver"><p data-option="dear">${esc(opt.dear)}</p><strong>${recipient}</strong><button id="open" data-option="open">${esc(opt.open)}</button></div>`}
   </article>
   <article class="inside" hidden>
    ${dawn?.opening||''}
    <section class="opening">${embun?field(15,'h2'):`<div class="monogram" data-decor="opening-monogram">${initials}</div><small data-option="heading">${esc(opt.heading)}</small><h2>${couple}</h2>`}
    ${opt.photos?`<div class="portrait">${photo(19)}</div>`:embun?'':'<div class="mini-garden">'+garden()+'</div>'}
    ${field(14,'blockquote')}${embun?'':field(15,'small')}</section>
    <section><small data-label="couple-caption">Mempelai</small><h2 data-label="couple-title">${embun?'Bismillahirrahmanirrahim':'The Bride &amp; Groom'}</h2>${field(22,'p')}
    ${opt.photos?`<div class="portrait">${photo(34)}</div>`:''}
    ${[[24,29,30,31,38,33],[25,26,27,28,37,32]].map(([a,b,c,d,e,f])=>`${embun?`<h2 class="short-name" data-text="${a===24?3:2}">${esc(v[a===24?3:2])}</h2>`:''}<h3 class="full-name" data-text="${a}">${esc(v[a])}</h3><p>${[b,c,d].map(i=>field(i)).join(' ')}</p>${link(e,f)}`).join('<div class="amp">&amp;</div>')}</section>
    <section id="events"><small data-label="events-caption">${embun?'Menuju hari bahagia':'Save the Date'}</small><h2 data-label="events-title">${embun?'Waktu &amp; Tempat':'Hari Bahagia'}</h2>
    ${date?'<div id="count"></div>':''}
    ${events.map(({n,map,date},i)=>`<div class="event">${field(n,'h3')}<p>${field(n+1)}<br>${field(n+2)}</p>${field(n+3,'p')}
     ${link(map,n+4,'Lihat Lokasi')}
     ${opt.calendar&&date?`<button data-date="${i}" class="outline" data-label="calendar">Simpan ke Kalender</button>`:''}</div>`).join('')}
    ${opt.dress?`<h3 data-label="dress-code">Dress Code</h3><p data-option="attire">${esc(opt.attire)}</p><div class="colors">${(opt.colors||'').split(',').filter(x=>/^#[a-f0-9]{6}$/i.test(x)).map(c=>`<i style="background:${c}" title="${c}"></i>`).join('')}</div>`:''}</section>
    ${config.stream?`<section><h2 data-label="stream">Live Streaming</h2><p>${[107,108,109,110].map(i=>field(i)).join(' ')}</p>${link(null,111)}</section>`:''}
    ${opt.photos?`<section>${field(58,'small')}<h2 data-label="gallery-title">${embun?'Jejak Kebersamaan':'Our Gallery'}</h2>${tiles(gallery)}</section>`:''}
    ${opt.story?`<section>${field(0,'small')}<h2 data-label="story-title">${embun?'Dari Awal Hingga Kini':'Love Story'}</h2>${[67,69,71,73,75,77].map(i=>v[i]||v[i+1]?`<div class="milestone">${field(i,'h3')}${field(i+1,'p')}</div>`:'').join('')}</section>`:''}
    ${opt.family?`<section><small data-label="family-caption">Keluarga</small><h2 data-label="family-title">Turut Mengundang</h2>${people}</section>`:''}
    ${opt.gifts?`<section><h2 data-label="gifts-title">${embun?'Tanda Kasih':'Wedding Gift'}</h2>${field(94,'p')}<details><summary data-label="gift-toggle">Lihat hadiah</summary>
     ${[98,101].map(i=>`<div class="event">${field(i,'b')}<p>${field(i+1)}<br>${field(i+2)}</p>${copy(i+1,'Salin nomor')}</div>`).join('')}
     <button id="qr" data-text="104">${esc(v[104])}</button>${field(96,'h3')}${field(105,'p')}${copy(105,'Salin Alamat')}</details></section>`:''}
    ${opt.photos&&opt.uploads?`<section><h2 data-label="guest-photos">Foto Tamu</h2>${tiles(photos)}${readonly?'':`<label class="pill"><span data-label="upload">Unggah foto</span><input id="upload" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><p data-label="upload-help">Foto tampil setelah disetujui.</p>`}</section>`:''}
    <section id="rsvp">${field(86,'small')}<h2 data-label="rsvp-title">${embun?'Sampaikan Kabar':'RSVP'}</h2>${embun?'':`<h3>${recipient}</h3>`}
     <form>${dawn?.contact||''}<div class="choice">${['yes','no'].map((key,i)=>`<label><input type="radio" name="rsvp" value="${key}" ${guest?.rsvp===key?'checked':''} required><span data-label="rsvp-${key}">${i?'Tidak Hadir':'Hadir'}</span></label>`).join('')}</div>
     <div id="party" hidden><span data-label="party-size">Jumlah tamu</span><div class="step"><button type="button" id="less" aria-label="Kurangi jumlah tamu">−</button><b id="total"></b><button type="button" id="more" aria-label="Tambah jumlah tamu">+</button></div></div>
     ${embun&&opt.wishes?dawn.wish:''}<button ${embun?'data-label="rsvp-submit"':'data-text="90"'}>${embun?'Kirim Konfirmasi':esc(v[90])}</button><p role="status"></p></form>
     ${opt.wishes?`${embun?`<h3>${book.length} <span data-label="wishes">Ucapan</span></h3>`:`${field(91,'h3')}<form id="wish"><textarea placeholder="Tulis ucapan dan doa" aria-label="Ucapan" maxlength="1000" required></textarea>${field(92,'button')}<p role="status"></p></form>`}
     ${book.map(b=>`<div class="message"><b>${esc(b.name)}</b><p>${esc(b.message)}</p></div>`).join('')}`:''}
     ${readonly?'<p>Pratinjau · Respons tidak dikirim.</p>':''}</section>
    <section class="closing"><h2 data-label="thanks">Terima Kasih</h2>${field(114,'p')}<h2>${couple}</h2>${field(0,'small')}${embun?'':`<div class="mini-garden">${garden()}</div>`}
    <button id="replay" data-label="replay">Putar ulang</button>${readonly?'':'<button id="share" class="outline" data-label="share">Bagikan undangan</button>'}</section>
   </article>
   ${opt.sound&&config.music?`<audio preload="none" loop src="/api/music${q}"></audio><button hidden id="sound" aria-label="Nyalakan musik">♫</button>`:''}
   <dialog><button aria-label="Tutup">×</button><img alt="Pratinjau"></dialog>`
  if(embun)stopDawn=bindDawn()
  else for(const part of ['cover','opening','closing']){
   for(const svg of document.querySelectorAll('.'+part+' svg'))svg.dataset.decor=part+'-'+svg.classList[0]
  }
  const sound=$('#sound'),audio=$('audio')
  async function play(){
   if(!audio)return
   try{if(audio.paused)await audio.play();else audio.pause()}catch{notify('Musik belum bisa diputar.')}
   sound.textContent=audio.paused?'♫':'Ⅱ'
   sound.ariaLabel=audio.paused?'Nyalakan musik':'Jeda musik'
  }
  if(sound)sound.onclick=play
  $('#open').onclick=()=>{
   $('#open').disabled=true
   $('.cover').classList.add('opening-now')
   if(sound){sound.hidden=false;play()}
   setTimeout(()=>{
    $('.cover').hidden=true;$('.inside').hidden=false;scrollTo(0,0)
   },matchMedia('(prefers-reduced-motion: reduce)').matches?0:750)
  }
  $('#replay').onclick=()=>{
   scrollTo(0,0);$('.cover').classList.remove('opening-now');$('#open').disabled=false
   $('.cover').hidden=false;$('.inside').hidden=true
   if(sound){audio.pause();audio.currentTime=0;sound.hidden=true}
  }
  if($('#share'))$('#share').onclick=async()=>{
   if(!confirm('Tautan ini bersifat pribadi. Penerima dapat mengubah RSVP atas nama Anda. Bagikan?'))return
   if(navigator.share)await navigator.share({title:document.title,url:location.href})
   else await clipboard(location.href)
  }
  async function clipboard(value){
   try{await navigator.clipboard.writeText(value);notify('Berhasil disalin')}catch{prompt('Salin teks ini',value)}
  }
  $('main').onclick=e=>{
   const t=e.target.closest('button')
   if(!t)return
   if(t.hasAttribute('data-copy'))clipboard(v[t.dataset.copy])
   if(t.hasAttribute('data-date')){
    const item=events[t.dataset.date]
    saveDate(item.date,v[item.n]+' · '+document.title,v[item.n+3])
   }
   if(t.classList.contains('zoom')||t.id==='qr'){
    $('dialog img').src=t.id==='qr'?(v[113].startsWith('/media/')?media(v[113]):'/gift-qr'+q):t.querySelector('img').src
    $('dialog').showModal()
   }
  }
  $('dialog').onclick=()=>$('dialog').close()
  if(date){
   $('#count').innerHTML=['Hari','Jam','Menit','Detik'].map((unit,i)=>`<div><b></b><span data-label="count-${i}">${unit}</span></div>`).join('')
   const digits=$('#count').querySelectorAll('b')
   const tick=()=>{
    const s=Math.max(0,Math.floor((Date.parse(date+'+07:00')-Date.now())/1000))
    const remaining=[s/86400,s/3600%24,s/60%60,s%60]
    digits.forEach((digit,i)=>digit.textContent=String(Math.floor(remaining[i])).padStart(2,'0'))
   }
   tick();interval=setInterval(tick,1000)
  }
  let count=Math.min(opt.limit,guest?.count||1)
  function sync(){
   $('#party').hidden=$('form').rsvp.value!=='yes'
   $('#total').textContent=count
   $('#more').disabled=count>=opt.limit
   $('#less').disabled=count<=1
  }
  $('form').onchange=sync
  $('#less').onclick=()=>{count--;sync()}
  $('#more').onclick=()=>{count++;sync()}
  sync()
  for(const f of document.forms)f.onsubmit=async e=>{
   e.preventDefault()
   const msg=f.querySelector('p'),wish=f.id==='wish'
   const d=wish?{message:$('textarea').value.trim()}:{rsvp:f.rsvp.value,count}
   if(wish&&!d.message)return
   if(embun){
    const phone=f.elements.phone.value.trim()
    if(phone)d.phone=phone
    if(opt.wishes)d.message=$('textarea').value.trim()
   }
   try{await send('respond',d);msg.textContent=d.message&&!wish?'Konfirmasi tersimpan. Ucapan dikirim untuk ditinjau.':wish?'Ucapan terkirim untuk ditinjau.':'Terima kasih, konfirmasi tersimpan.'}catch(err){msg.textContent=err.message}
  }
  if($('#upload'))$('#upload').onchange=async e=>{
   if(!e.target.files.length)return
   try{
    const form=new FormData()
    form.append('file',await compress(e.target.files[0]),'foto.jpg')
    await send('upload',form);notify('Foto terkirim untuk ditinjau.')
   }catch(err){notify(err.message)}
   e.target.value=''
  }
  window.applyArtwork?.(config,embun?'embun':'paper')
 }
 render()
 if(parent!==window){
  window.onmessage=e=>{
   if(e.origin!==location.origin||e.source!==parent||!e.data?.atelier)return
   const opened=!$('.inside').hidden,y=scrollY
   render(e.data.atelier)
   if(opened){$('.inside').hidden=false;$('.cover').hidden=true;if($('#sound'))$('#sound').hidden=false;scrollTo(0,y)}
  }
  parent.postMessage({ready:true},location.origin)
 }
}
load().catch(()=>{$('main').textContent='Undangan gagal dimuat. Periksa tautan atau muat ulang halaman.'})

