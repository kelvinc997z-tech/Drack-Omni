
const $=s=>document.querySelector(s)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icon=x=>`<i data-lucide="${x}"></i>`
const logo=`<div class="logo"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2"><circle cx="14" cy="23" r="11"/><circle cx="26" cy="23" r="11"/><path d="M20 12C10 6 17 1 20 6C23 1 30 6 20 12Z" fill="currentColor"/></svg>Drack Days</div>`
const pages={home:['Ringkasan','layout-dashboard'],theme:['Tema & fitur','palette'],studio:['Editor visual','panels-top-left'],editor:['Teks & foto','file-pen-line'],guests:['Daftar tamu','users'],tasks:['Planner','calendar-check'],budget:['Anggaran','wallet'],photos:['Foto & video tamu','camera'],book:['Buku tamu','book-heart'],stream:['Live streaming','video'],album:['Prewedding','images']}
const scopes={all:'Semua acara',akad:'Akad',ramah:'Ramah tamah'}
const sections=['Sampul','Halaman utama','Profil pasangan','Rundown & lokasi','Galeri','Cerita cinta','RSVP & ucapan','Hadiah & siaran','Penutup','Sponsor']
const money=n=>'Rp '+n.toLocaleString('id-ID')
const val=k=>D.config.values[k]??D.fields[k].value
const pic=k=>'/'+val(k).replace(/^\//,'')
const day=s=>new Date(s+'T12:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})
const dialog=$('dialog')
let D,page,group=0,timer,dirty=false,saving=false
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}})
document.addEventListener('input',e=>{if(e.target.closest('section form')&&e.target.id!=='group')dirty=true})
function discard(){
 if(saving||dirty&&!confirm('Tinggalkan perubahan yang belum disimpan?'))return false
 dirty=false;return true
}
function note(msg){clearTimeout(timer);$('output').textContent=msg;timer=setTimeout(()=>$('output').textContent='',3500)}
async function api(path,data){
 const form=data instanceof FormData
 const r=await fetch('/api/'+path,data?{method:'POST',headers:{'X-Hari':'1',...form?{}:{'Content-Type':'application/json'}},body:form?data:JSON.stringify(data)}:{})
 if(!r.ok){
  if([401,403].includes(r.status)&&path!=='auth'){alert('Sesi admin berakhir. Masuk lagi untuk melanjutkan.');location.reload()}
  if(r.status===429&&['dashboard-help','design-help'].includes(path))throw Error('Tunggu 2,5 detik sebelum mengirim permintaan AI berikutnya.')
  throw Error(({401:'Kunci admin salah.',409:'Data telah berubah. Ulangi perintah untuk memeriksa data terbaru.',413:'Ukuran berkas terlalu besar.',429:'Batas tercapai. Coba lagi nanti.',400:'Periksa isian, tautan HTTPS, atau format foto.'})[r.status]||'Gagal menyimpan data. Coba lagi.')
 }
 return r.json()
}
window.addEventListener('unhandledrejection',e=>{if(dialog.open)$('dialog .error').textContent=e.reason.message;else note(e.reason.message)})
async function upload(file){
 const blob=await compress(file,true)
 const f=new FormData();f.append('file',blob,'foto.'+(blob.type==='image/webp'?'webp':'jpg'))
 return (await api('upload',f)).src
}
async function start(){
 if(!(await api('auth')).admin){
  $('aside').hidden=true;$('aside').style.display='none'
  $('main').className='login'
  $('main').innerHTML=`<form class="box">${logo}<img src="/assets/eecfe030-fdfd-11f1-a23b-ababef2a9332.jpg"><h2>Masuk ke dashboard</h2><p>Kelola undangan dan persiapan hari istimewamu.</p><label>Kunci admin<input type="password" required autocomplete="current-password" placeholder="Masukkan kunci admin"></label><button class="wide">Masuk ${icon('arrow-right')}</button></form>`
  $('form').onsubmit=async e=>{e.preventDefault();await api('auth',{password:$('input').value.trim()});location.reload()}
  lucide.createIcons();return
 }
 await refresh()
 window.onhashchange=()=>{if(!discard())return history.replaceState(null,'','#'+page);group=0;refresh();scrollTo(0,0)}
}
async function refresh(){D=await api('admin');render()}
const action=(a,i,t='',cls='ghost')=>`<button type="button" class="${cls}" data-act="${a}" aria-label="${esc(t||({pencil:'Edit', 'trash-2':'Hapus',x:'Tutup',menu:'Menu',check:'Selesai'}[i]||(a.startsWith('toggle')?'Tandai selesai':a)))}">${i?icon(i):''}${t}</button>`
const empty=(i,t)=>`<div class="empty">${icon(i)}${t}</div>`
const shareOrigin=()=>D.guestHost?'https://'+D.guestHost:location.origin
function guestAddress(){
 const active=new URL(shareOrigin()).host
 return `<details class="guest-host box"><summary>${icon('globe')} Alamat tautan tamu <b>${esc(active)}</b></summary>
 <p>Undangan pribadi dan tautan unggah memakai alamat ini. Tautan unggah hanya menerima foto dan video, tanpa akses ke RSVP.</p>
 ${D.guestHost?'':`<label>Coba nama subdomain<div class="domain-test"><input id="host-name" placeholder="nama-pasangan" maxlength="63" autocomplete="off" spellcheck="false"><span>.drack.online</span></div></label>
 <small id="host-result">Pratinjau saja. Nama belum disimpan atau diaktifkan di Cloudflare.</small>`}</details>`
}
function render(){
 page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'home'
 $('aside').innerHTML=logo+Object.entries(pages).map(([k,[t,i]])=>({home:'<small>Menu utama</small>',photos:'<small>Kenangan</small>'}[k]||'')+`<a href="#${k}" class="${page===k?'active':''}">${icon(i)}${t}</a>`).join('')+`<footer>${action('logout','log-out','Keluar','ghost')}</footer>`
 $('header').innerHTML=`<div class="row">${action('menu','menu','','mobile ghost')}<h2>${pages[page][0]}</h2></div><div class="row"><button id="assistant-launch" aria-label="Asisten pernikahan">${icon('sparkles')}<span>Asisten</span></button><a class="btn outline" target="_blank" href="/" aria-label="Lihat undangan">${icon('eye')}<span>Lihat undangan</span></a><div class="avatar">${esc(val(2)[0])}${esc(val(3)[0])}</div></div>`
 const {guests,tasks,budget,photos,book,album,config}=D
 const yes=guests.filter(x=>x.rsvp==='yes').length,no=guests.filter(x=>x.rsvp==='no').length,n=guests.length
 const done=tasks.filter(x=>x.done).length
 const sum=k=>budget.reduce((a,b)=>a+b[k],0),cost=sum('cost'),paid=sum('paid')
 const stats=(list)=>`<div class="grid">${list.map(([k,i,t,num,info,color])=>`<a href="#${k}" class="stat"><div class="row"><span class="icon ${color||''}">${icon(i)}</span>${t}</div><b>${num}</b><small>${info}</small></a>`).join('')}</div>`
 const tools=(x,k=page)=>`<div class="row actions">${action('edit:'+k+':'+x.id,'pencil')}${action('delete:'+k+':'+x.id,'trash-2')}</div>`
 const plan=list=>list.map(x=>`<div class="spread line"><div class="row">${action('toggle:tasks:'+x.id,x.done?'check':'','','check '+(x.done?'checked':''))}<div><b class="${x.done?'done':''}">${esc(x.name)}</b><small>${esc([x.owner,x.date&&day(x.date)].filter(Boolean).join(' · '))}</small></div></div>${page==='tasks'?tools(x):''}</div>`).join('')||empty('calendar','Belum ada tugas')
 const title=(t,p,b)=>`<div class="spread title"><div><h2>${t}</h2><p>${p}</p></div>${b?action('edit:'+page,'plus',b,'primary'):''}</div>`
 const mod=x=>`<div class="row actions">${action('approve:'+page+':'+x.id,x.approved?'eye-off':'check',x.approved?'Sembunyikan':'Tampilkan','soft')}${action('delete:'+page+':'+x.id,'trash-2')}</div>`
 const link=k=>`<a class="row ghost" href="#${k}">Lihat semua ${icon('arrow-right')}</a>`
 const date=config.date.split('T')[0],days=Math.ceil((Date.parse(config.date+'+07:00')-Date.now())/86400000)
 let s=''
 if(page==='home'){
  s=`<div class="hero"><img src="${pic(19)}"><div class="eyebrow">${icon('heart')} ${days>0?days+' hari lagi':days===0?'Hari ini':'Acara telah berlalu'}</div><h1>${esc(val(2))} &amp; ${esc(val(3))}</h1><div class="row">${icon('calendar-days')} ${day(date)}</div>${action('editor','pencil-line','Edit undangan','primary')}</div>`
  s+=stats([['guests','users','Total tamu',n,guests.reduce((s,x)=>s+(x.rsvp==='yes'?x.count||1:0),0)+' orang hadir · '+no+' menolak'],['tasks','list-checks','Tugas selesai',done+' / '+tasks.length,(tasks.length-done)+' tugas tersisa','green'],['budget','wallet','Anggaran',money(cost),money(paid)+' dibayar','gold'],['photos','camera','Foto & video tamu',photos.length,photos.filter(x=>!x.approved).length+' menunggu persetujuan','blue']])
  s+=`<div class="split"><div class="box"><div class="spread"><h2>Daftar tugas</h2>${link('tasks')}</div>${plan([...tasks].sort((a,b)=>Number(a.done)-Number(b.done)||(a.date||'z').localeCompare(b.date||'z')).slice(0,4))}${action('edit:tasks','plus','Tambah tugas','ghost wide')}</div>
  <div class="box"><div class="spread"><h2>Konfirmasi tamu</h2>${link('guests')}</div><div class="row chart"><div class="ring" style="background:conic-gradient(#699e86 0 ${yes/(n||1)*100}%,#bd6578 0 ${(yes+no)/(n||1)*100}%,#eee8e6 0)"><div><b>${n}</b><small>Total tamu</small></div></div><div class="legend">${['Hadir','Tidak hadir','Belum jawab'].map((t,i)=>`<div class="spread"><span><i style="background:${['#699e86','#bd6578','#eee8e6'][i]}"></i>${t}</span><b>${[yes,no,n-yes-no][i]}</b></div>`).join('')}</div></div>${action('edit:guests','user-plus','Tambah tamu','outline wide')}</div></div>`
 }
 if(page==='tasks')s=title('Planner pernikahan','Tentukan penanggung jawab dan tenggat setiap tugas.','Tambah tugas')+`<div class="box"><b>${done} dari ${tasks.length} tugas selesai</b><progress value="${done}" max="${tasks.length||1}"></progress>${plan(tasks)}</div>`
 if(page==='budget')s=title('Anggaran pernikahan','Catat biaya dan pembayaran tiap kebutuhan.','Tambah biaya')+stats([['budget','wallet','Total biaya',money(cost),''],['budget','check','Dibayar',money(paid),'','green'],['budget','clock','Sisa tagihan',money(cost-paid),'','gold'],['budget','percent','Terbayar',(cost?Math.round(paid/cost*100):0)+'%','','blue']])+`<div class="box">${budget.map(x=>`<div class="spread line"><div><b>${esc(x.name)}</b><p>${money(x.cost)} · Terbayar ${money(x.paid)}</p></div>${tools(x)}</div>`).join('')||empty('wallet','Belum ada biaya')}</div>`
 if(page==='guests')s=title('Daftar tamu & tautan','Setiap tamu mendapat satu tautan pribadi sesuai pilihan acara.','Tambah tamu')+guestAddress()+`<div class="box"><input type="search" placeholder="Cari nama atau kelompok">${guests.map(x=>`<div class="spread line"><div><b>${esc(x.name)}</b> <span class="badge">${({yes:'Hadir · '+(x.count||1)+' orang',no:'Tidak hadir'})[x.rsvp]||'Belum jawab'}</span><small>${esc([x.group,scopes[x.scope],x.phone].filter(Boolean).join(' · '))}</small></div><div class="row actions">${action('copy:guests:'+x.id,'link','Salin link','soft')}${D.uploadsEnabled?action('drop:guests:'+x.id,'upload','Salin link unggah','outline'):''}<a target="_blank" href="/?i=${x.id}&preview=1" class="ghost" aria-label="Pratinjau tamu">${icon('external-link')}</a>${tools(x)}</div></div>`).join('')||empty('users','Tambahkan tamu untuk membuat tautan undangan.')}</div>`
 if(page==='book')s=title('Buku tamu','Hanya nama dan ucapan yang disetujui akan tampil di undangan.')+`<div class="box">${book.map(x=>`<div class="spread line"><div><b>${esc(x.name)}</b><p>${esc(x.message)}</p><small>${esc(x.address)}</small></div>${mod(x)}</div>`).join('')||empty('book-heart','Ucapan tamu akan muncul di sini.')}</div>`
 if(page==='photos'||page==='album')s=(page==='photos'?title('Foto & video tamu','Periksa setiap kiriman sebelum menampilkannya kepada tamu.'):title('Album prewedding','Foto yang ditambahkan langsung tampil di galeri undangan.','Tambah foto'))+`<div class="gallery">${D[page].map(x=>`<div class="box">${x.kind==='video'?`<video src="${x.src}" controls playsinline preload="none"></video>`:`<a target="_blank" href="${x.src}"><img src="${x.src}"></a>`}<h3>${esc(x.name)}</h3>${page==='photos'?`<a class="download-media" href="${x.src}" download>Unduh ${x.kind==='video'?'video':'foto'}</a>`:''}${page==='photos'?mod(x):action('delete:album:'+x.id,'trash-2','Hapus')}</div>`).join('')}</div>`+(D[page].length?'':empty('images','Belum ada foto'))
 if(page==='stream')s=title('Live streaming','Hubungkan tombol siaran dengan YouTube Live, Zoom, atau layanan lain.')+`<form class="box" id="stream"><label>URL siaran HTTPS<input name="stream" type="url" pattern="https://.*" value="${esc(config.stream)}" placeholder="https://…"></label><p>Kosongkan untuk menyembunyikan siaran. Ubah teks di Teks & foto → Hadiah & siaran.</p><br><button>Simpan tautan</button> ${config.stream?`<a href="${esc(config.stream)}" target="_blank" class="ghost">Uji tautan ↗</a>`:''}</form>`
 if(page==='theme')s=themePanel(config)
 if(page==='studio')s=studioPanel(config)
 if(page==='editor'){
  s=title('Editor undangan','Pilih bagian lalu simpan perubahan sebelum berpindah.')+`<form id="editor"><div class="spread editnav"><select aria-label="Bagian" id="group">${sections.map((t,i)=>`<option ${group===i?'selected':''} value="${i}">${t}</option>`).join('')}</select><button>${icon('save')} Simpan</button></div><div class="box">`
  if(group===0)s+=`<label>Tanggal & waktu hitung mundur (WIB)<input name="date" type="datetime-local" required value="${config.date}"></label><p>Teks tanggal acara dan siaran diedit terpisah.</p>`
  s+=D.fields.map((f,i)=>{
   if(f.group!==group||[51,52,53,64].includes(i))return ''
   const v=esc(val(i)),name=esc(({2:'Nama mempelai pertama',3:'Nama mempelai kedua',6:'Nama tamu pratinjau',8:'Foto kiri',9:'Foto kanan',19:'Ilustrasi utama',34:'Foto pasangan',41:'Tanggal akad',46:'Tanggal ramah tamah'})[i]||f.label)
   if(f.kind==='photo')return `<label>${name}<div class="row"><img class="thumb" src="${pic(i)}"><input type="file" accept="image/png,image/jpeg,image/webp" name="${i}"></div></label>`
   return `<label>${name}${f.value.length>50&&f.kind==='text'?`<textarea name="${i}">${v}</textarea>`:`<input name="${i}" type="${f.kind==='link'?'url':'text'}" value="${v}">`}</label>`
  }).join('')+'</div></form>'
 }
 $('section').innerHTML=s
 lucide.createIcons()
 $('#assistant-launch').onclick=async()=>{const {showChat}=await import('/admin-chat.js');showChat()}
 if(page==='theme')return mountTheme()
 window.onmessage=null
 if(page==='studio')return mountStudio()
 if($('#host-name'))$('#host-name').oninput=e=>{
  const label=e.target.value.toLowerCase().trim()
  $('#host-result').textContent=!label?'Pratinjau saja. Nama belum disimpan atau diaktifkan di Cloudflare.':
   label!=='wedding'&&/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)?'Contoh saja · https://'+label+'.drack.online/?i=… · Belum aktif':
   'Gunakan huruf, angka atau tanda hubung. Nama wedding dipakai dashboard.'
 }
 if($('#group'))$('#group').onchange=e=>{if(!discard()){e.target.value=group;return}group=+e.target.value;render();scrollTo(0,0)}
 if($('[type=search]'))$('[type=search]').oninput=e=>document.querySelectorAll('.line').forEach(el=>el.style.display=el.textContent.toLowerCase().includes(e.target.value.toLowerCase())?'':'none')
 if($('section form'))$('section form').onsubmit=async e=>{
  e.preventDefault()
  if(saving)return
  saving=true
  const btn=e.target.querySelector('button')
  btn.disabled=true
  try{
  const d={values:{}}
  for(let [k,v] of new FormData(e.target)){
   if(k==='stream'||k==='date')d[k]=v
   else if(v instanceof File){if(v.size)d.values[k]=await upload(v)}
   else if(v!==val(k))d.values[k]=v
  }
  await api('config',d);dirty=false;await refresh();note('Perubahan disimpan')
  }finally{saving=false;btn.disabled=false}
 }
}


document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-act]')
 if(!btn||btn.dataset.act!=='menu')$('aside').classList.remove('open')
 if(!btn)return
 const [act,k,id]=btn.dataset.act.split(':')
 const x=D?.[k]?.find(v=>v.id===id)||{}
 if(act==='menu')return $('aside').classList.toggle('open')
 if(act==='logout'){if(!discard())return;await api('auth',{logout:true});location.reload();return}
 if(act==='editor'){location.hash='studio';return}
 if(act==='close')return dialog.close()
 if(act==='copy'||act==='drop'){
  const uploadOnly=act==='drop'
  if(uploadOnly&&!x.uploadKey)x.uploadKey=(await api('guest-link',{id})).key
  const url=shareOrigin()+(uploadOnly?'/unggah?u='+x.uploadKey:'/?i='+id)
  try{await navigator.clipboard.writeText(url);note('Tautan disalin')}catch{prompt('Salin tautan tamu',url)}
  return
 }
 if(act==='delete'&&!confirm('Hapus data ini?'))return
 if(['approve','toggle','delete'].includes(act)){
  await api('items/'+k,{...x,done:!x.done,approved:!x.approved,remove:act==='delete'})
  await refresh();return
 }
 if(act!=='edit')return
 function field(label,key,type='text',attrs=''){return `<label>${label}<input type="${type}" name="${key}" value="${esc(x[key])}" ${attrs}></label>`}
 const extra={
  guests:field('Kelompok','group')+`<label>Pilihan acara<select name="scope">${Object.entries(scopes).map(([s,t])=>`<option value="${s}" ${s===x.scope?'selected':''}>${t}</option>`).join('')}</select></label>`,
  tasks:field('Penanggung jawab','owner')+field('Tenggat','date','date'),
  budget:field('Biaya (Rp)','cost','number','required min=0')+field('Sudah dibayar (Rp)','paid','number','required min=0'),
  album:field('Foto','file','file','required accept="image/jpeg,image/png,image/webp"')
 }
 dialog.innerHTML=`<div class="spread"><h2>${id?'Edit':'Tambah'} ${pages[k][0]}</h2>${action('close','x')}</div><form>${field(({tasks:'Tugas',budget:'Kebutuhan',guests:'Nama tamu',album:'Keterangan'})[k],'name','text',k==='album'?'':'required')}${extra[k]}<p class="error"></p><button type="submit">Simpan</button></form>`
 lucide.createIcons();dialog.showModal()
 $('dialog form').onsubmit=async ev=>{
  ev.preventDefault()
  const d={...x,...Object.fromEntries(new FormData(ev.target))}
  const button=ev.target.querySelector('button')
  button.disabled=true
  try{
   if(k==='budget'){d.cost=+d.cost;d.paid=+d.paid;if(d.paid>d.cost)throw Error('Pembayaran melebihi biaya.')}
   if(k==='album'){d.src=await upload(d.file);delete d.file}
   await api('items/'+k,d);dialog.close();await refresh();note('Data tersimpan')
  }finally{button.disabled=false}
 }
})
start()

