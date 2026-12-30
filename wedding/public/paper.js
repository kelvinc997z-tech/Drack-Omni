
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
  const name=esc(guest?.name||v[6]),couple=esc(v[2])+' &amp; '+esc(v[3])
  const scope=guest?.scope||'all'
  const events=[{n:40,map:54,date:config.date},{n:45,map:55,date:opt.reception}].filter(e=>e.n===40?scope!=='ramah':scope!=='akad')
  const date=events[0].date
  if(embun&&opt.heading==='The Wedding Of'&&config.theme?.layout!=='embun'&&!options)opt.heading='Undangan Pernikahan'
  const dawn=embun?dawnScene(v,opt,name,date,v[events[0].n+1]):null
  const initials=esc(v[2][0])+esc(v[3][0])
  const pic=(src,alt='')=>`<img src="${esc(media(src))}" alt="${esc(alt)}" loading="lazy">`
  const link=(src,label)=>src?`<a href="${esc(src)}" class="pill" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:''
  const gallery=album.length?album:[19,34,120,112].map(k=>({src:v[k],name:'Prewedding'}))
  const tiles=items=>`<div class="tiles">${items.map(x=>`<button class="zoom" aria-label="Buka foto ${esc(x.name)}">${pic(x.src,x.name)}</button>`).join('')}</div>`
  const copy=(key,label)=>`<button type="button" data-copy="${key}">${label}</button>`
  const people=opt.familyList?opt.familyList.split('\n').filter(Boolean):[v[116],v[117]]
  document.title=v[2]+' & '+v[3]
  document.body.dataset.color=opt.color
  $('main').innerHTML=`
   <article class="cover">
    ${embun?dawn.cover:`<div class="arch"></div>${garden()}
    <div class="monogram">${initials}</div>
    <div class="intro"><small>${esc(opt.heading)}</small><h1>${esc(v[2])}<em>&amp;</em>${esc(v[3])}</h1></div>
    <div class="receiver"><p>${esc(opt.dear)}</p><strong>${name}</strong><button id="open">${esc(opt.open)}</button></div>`}
   </article>
   <article class="inside" hidden>
    ${dawn?.opening||''}
    <section class="opening">${embun?`<h2>${esc(v[15])}</h2>`:`<div class="monogram">${initials}</div><small>${esc(opt.heading)}</small><h2>${couple}</h2>`}
    ${opt.photos?`<div class="portrait">${pic(v[19])}</div>`:embun?'':'<div class="mini-garden">'+garden()+'</div>'}
    <blockquote>${esc(v[14])}</blockquote>${embun?'':`<small>${esc(v[15])}</small>`}</section>
    <section><small>Mempelai</small><h2>${embun?'Bismillahirrahmanirrahim':'The Bride &amp; Groom'}</h2><p>${esc(v[22])}</p>
    ${opt.photos?`<div class="portrait">${pic(v[34])}</div>`:''}
    ${[[24,29,30,31,38,33],[25,26,27,28,37,32]].map(([a,b,c,d,e,f])=>`${embun?`<h2 class="short-name">${esc(v[a===24?3:2])}</h2>`:''}<h3 class="full-name">${esc(v[a])}</h3><p>${esc([v[b],v[c],v[d]].join(' '))}</p>${link(v[e],v[f])}`).join('<div class="amp">&amp;</div>')}</section>
    <section id="events"><small>${embun?'Menuju hari bahagia':'Save the Date'}</small><h2>${embun?'Waktu &amp; Tempat':'Hari Bahagia'}</h2>
    ${date?'<div id="count"></div>':''}
    ${events.map(({n,map,date},i)=>`<div class="event"><h3>${esc(v[n])}</h3><p>${esc(v[n+1])}<br>${esc(v[n+2])}</p><p>${esc(v[n+3])}</p>
     ${link(v[map],v[n+4]||'Lihat Lokasi')}
     ${opt.calendar&&date?`<button data-date="${i}" class="outline">Simpan ke Kalender</button>`:''}</div>`).join('')}
    ${opt.dress?`<h3>Dress Code</h3><p>${esc(opt.attire)}</p><div class="colors">${(opt.colors||'').split(',').filter(x=>/^#[a-f0-9]{6}$/i.test(x)).map(c=>`<i style="background:${c}" title="${c}"></i>`).join('')}</div>`:''}</section>
    ${config.stream?`<section><h2>Live Streaming</h2><p>${esc([107,108,109,110].map(i=>v[i]).join(' '))}</p>${link(config.stream,v[111])}</section>`:''}
    ${opt.photos?`<section><small>${esc(v[58])}</small><h2>${embun?'Jejak Kebersamaan':'Our Gallery'}</h2>${tiles(gallery)}</section>`:''}
    ${opt.story?`<section><small>${esc(v[0])}</small><h2>${embun?'Dari Awal Hingga Kini':'Love Story'}</h2>${[67,69,71,73,75,77].map(i=>v[i]||v[i+1]?`<div class="milestone"><h3>${esc(v[i])}</h3><p>${esc(v[i+1])}</p></div>`:'').join('')}</section>`:''}
    ${opt.family?`<section><small>Keluarga</small><h2>Turut Mengundang</h2>${people.map(x=>`<p>${esc(x)}</p>`).join('')}</section>`:''}
    ${opt.gifts?`<section><h2>${embun?'Tanda Kasih':'Wedding Gift'}</h2><p>${esc(v[94])}</p><details><summary>Lihat hadiah</summary>
     ${[98,101].map(i=>`<div class="event"><b>${esc(v[i])}</b><p>${esc(v[i+1])}<br>${esc(v[i+2])}</p>${copy(i+1,'Salin nomor')}</div>`).join('')}
     <button id="qr">${esc(v[104])}</button><h3>${esc(v[96])}</h3><p>${esc(v[105])}</p>${copy(105,'Salin Alamat')}</details></section>`:''}
    ${opt.photos&&opt.uploads?`<section><h2>Foto Tamu</h2>${tiles(photos)}${readonly?'':`<label class="pill">Unggah foto<input id="upload" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><p>Foto tampil setelah disetujui.</p>`}</section>`:''}
    <section id="rsvp"><small>${esc(v[86])}</small><h2>${embun?'Sampaikan Kabar':'RSVP'}</h2>${embun?'':`<h3>${name}</h3>`}
     <form>${dawn?.contact||''}<div class="choice">${['yes','no'].map((key,i)=>`<label><input type="radio" name="rsvp" value="${key}" ${guest?.rsvp===key?'checked':''} required><span>${i?'Tidak Hadir':'Hadir'}</span></label>`).join('')}</div>
     <div id="party" hidden>Jumlah tamu<div class="step"><button type="button" id="less" aria-label="Kurangi jumlah tamu">−</button><b id="total"></b><button type="button" id="more" aria-label="Tambah jumlah tamu">+</button></div></div>
     ${embun&&opt.wishes?dawn.wish:''}<button>${embun?'Kirim Konfirmasi':esc(v[90])}</button><p role="status"></p></form>
     ${opt.wishes?`${embun?`<h3>${book.length} Ucapan</h3>`:`<h3>${esc(v[91])}</h3><form id="wish"><textarea placeholder="Tulis ucapan dan doa" aria-label="Ucapan" maxlength="1000" required></textarea><button>${esc(v[92])}</button><p role="status"></p></form>`}
     ${book.map(b=>`<div class="message"><b>${esc(b.name)}</b><p>${esc(b.message)}</p></div>`).join('')}`:''}
     ${readonly?'<p>Pratinjau · Respons tidak dikirim.</p>':''}</section>
    <section class="closing"><h2>Terima Kasih</h2><p>${esc(v[114])}</p><h2>${couple}</h2><small>${esc(v[0])}</small>${embun?'':`<div class="mini-garden">${garden()}</div>`}
    <button id="replay">Putar ulang</button>${readonly?'':'<button id="share" class="outline">Bagikan undangan</button>'}</section>
   </article>
   ${opt.sound&&config.music?`<audio preload="none" loop src="/api/music${q}"></audio><button hidden id="sound" aria-label="Nyalakan musik">♫</button>`:''}
   <dialog><button aria-label="Tutup">×</button><img alt="Pratinjau"></dialog>`
  if(embun)stopDawn=bindDawn()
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
   const tick=()=>{
    const s=Math.max(0,Math.floor((Date.parse(date+'+07:00')-Date.now())/1000))
    $('#count').innerHTML=[s/86400,s/3600%24,s/60%60,s%60].map((x,i)=>`<div><b>${String(Math.floor(x)).padStart(2,'0')}</b>${['Hari','Jam','Menit','Detik'][i]}</div>`).join('')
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

