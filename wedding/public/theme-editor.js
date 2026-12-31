
const palettes={
 garden:['Garden Confetti','#e9a8b3'],white:['Putih','#f7f8f9'],blue:['Blue Reverie','#a6c5e3'],
 burgundy:['Burgundy Whisper','#8c3a55'],ivory:['Ivory Aurelia','#e5c98a'],midnight:['Midnight Gilded','#162849']
}
const defaults={layout:'classic',intro:true,introSound:true,color:'garden',heading:'The Wedding Of',open:'Buka Undangan',dear:'Kepada Yth.\nBapak/Ibu/Saudara/i',photos:true,calendar:true,dress:false,attire:'',colors:'#e7b2b7,#afbc97,#f3dbaf',family:true,familyList:'',story:true,gifts:true,wishes:true,uploads:true,sound:false,limit:2,reception:''}
function themePanel(config){
 const t={...defaults,...config.theme}
 const checkbox=(k,label)=>`<label class="toggle"><input type="checkbox" name="${k}" ${t[k]?'checked':''}>${label}</label>`
 const textField=(k,label)=>`<label>${label}<input name="${k}" maxlength="250" required value="${esc(t[k])}"></label>`
 return `<form id="atelier"><div class="spread title"><div><h2>Desain undangan</h2><p>Perubahan berlaku untuk semua tautan setelah disimpan.</p></div><button type="submit">${icon('save')} Simpan tema</button></div>
 <div class="theme-grid"><div>
 <div class="box"><h2>Tema untuk tamu</h2><label><select name="layout" aria-label="Tema untuk tamu">
 <option value="classic" ${t.layout==='classic'?'selected':''}>Premiere · sinematik</option>
 <option value="paper" ${t.layout==='paper'?'selected':''}>Paper Atelier</option>
 <option value="embun" ${t.layout==='embun'?'selected':''}>Embun Pagi</option></select></label>
 <p id="theme-help"></p>
 <div class="swatches">${Object.entries(palettes).map(([k,[name,c]])=>`<label><input type="radio" name="color" value="${k}" ${k===t.color?'checked':''}><span><i style="background:${c}"></i>${name}</span></label>`).join('')}</div>
 <div class="premiere-settings">${checkbox('intro','Tampilkan intro sinematik')}${checkbox('introSound','Efek suara intro')}</div>
 ${checkbox('photos','Tampilkan foto dan galeri')}<div>${checkbox('uploads','Terima foto dan video tamu')}</div>
 </div>
 <div class="box"><h2>Sampul & acara</h2>${textField('heading','Judul sampul')}<label>Sapaan<textarea name="dear" maxlength="250">${esc(t.dear)}</textarea></label>${textField('open','Teks tombol pembuka')}
 <label>Jumlah maksimal orang per RSVP<input type="number" required min="1" max="20" name="limit" value="${t.limit}"></label>
 ${checkbox('calendar','Simpan ke kalender')}<label>Mulai ramah tamah (WIB)<input type="datetime-local" name="reception" value="${esc(t.reception)}"></label>
 <p>Kalender akad memakai waktu hitung mundur. Lengkapi waktu di atas untuk kalender ramah tamah. Samakan dengan teks tanggal di <a href="#editor"><u>Editor undangan</u></a>.</p>
 </div>
 <div class="box"><h2>Isi undangan</h2>
 ${checkbox('dress','Tampilkan dress code')}<label>Panduan busana<input name="attire" maxlength="250" placeholder="Misalnya batik pastel" value="${esc(t.attire)}"></label>
 <div class="row" id="dyes">${t.colors.split(',').map(c=>`<input aria-label="Warna busana" type="color" name="dye" value="${esc(c)}">`).join('')}</div>
 ${checkbox('family','Turut mengundang')}<label>Nama keluarga, satu per baris<textarea name="familyList" maxlength="1500" placeholder="Kosongkan untuk memakai nama orang tua">${esc(t.familyList)}</textarea></label>
 ${checkbox('story','Kisah cinta')}${checkbox('gifts','Hadiah, rekening & alamat')}${checkbox('wishes','Buku tamu & ucapan')}
 </div>
 <div class="box music-settings"><h2>Musik latar</h2>${checkbox('sound','Putar setelah undangan dibuka')}
 <label>Unggah MP3 milikmu, maksimal 8 MB<input type="file" name="mp3" accept="audio/mpeg,.mp3"></label>
 ${config.music?'<audio src="/api/music" controls preload="none"></audio>'+checkbox('remove','Hapus musik saat disimpan'):'<p>Belum ada musik yang diunggah.</p>'}</div></div>
 <div class="paper-preview"><div class="spread"><b id="theme-title"></b><button type="button" id="restart" class="ghost" aria-label="Putar ulang">${icon('rotate-ccw')}</button></div><iframe title="Pratinjau undangan"></iframe></div>
 </div></form>`
}
function mountTheme(){
 const form=$('#atelier')
 const frame=form.querySelector('iframe')
 function options(){
  const data=new FormData(form)
  const theme={}
  for(const [key,value] of Object.entries(defaults)){
   theme[key]=typeof value==='boolean'?data.has(key):data.get(key)
  }
  theme.limit=Number(theme.limit)
  theme.colors=data.getAll('dye').join(',')
  return theme
 }
 function update(){frame.contentWindow.postMessage({atelier:options()},location.origin)}
 const layout=form.elements.layout
 const titles={paper:'Paper Atelier',embun:'Embun Pagi',classic:'Premiere'}
 function changeLayout(){
  const key=layout.value
  const heading=form.elements.heading
  if(['The Wedding Of','Undangan Pernikahan'].includes(heading.value))heading.value=key==='embun'?'Undangan Pernikahan':'The Wedding Of'
  $('#theme-help').textContent={
   paper:'Paper Atelier · Pinyon Script dan Newsreader. Pilih palet warna untuk undangan.',
   embun:'Embun Pagi · Kaushan Script dan Quicksand. Warna krem dan hijau lumut mengikuti ilustrasi.',
   classic:'Ketuk tombol sampul untuk melihat intro dengan inisial pasangan. Efek suara bisa diatur terpisah dari musik latar.'
  }[key]
  form.querySelector('.swatches').hidden=key!=='paper'
  form.querySelector('.premiere-settings').hidden=key!=='classic'
  form.querySelectorAll('.theme-grid > div:first-child > .box:not(:first-child):not(.music-settings), .theme-grid .box:first-child > .toggle').forEach(el=>el.hidden=key==='classic')
  frame.title=$('#theme-title').textContent='Pratinjau '+titles[key]
  frame.src='/?theme='+key+'&preview=1'
 }
 changeLayout()
 form.oninput=e=>{if(e.target===layout)changeLayout();else update()}
 window.onmessage=e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.ready)update()}
 $('#restart').onclick=()=>{frame.src=frame.src}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(saving)return
  saving=true
  const button=form.querySelector('[type=submit]')
  button.disabled=true
  try{
   const data=new FormData(form),file=data.get('mp3'),theme=options()
   if(file.size&&data.has('remove'))throw Error('Pilih unggah atau hapus musik.')
   if(file.size||data.has('remove')){
    if(file.size>8388608)throw Error('Batas ukuran MP3 adalah 8 MB.')
    const r=await fetch('/api/music',{method:'POST',headers:{'X-Hari':'1','X-Remove':data.has('remove')?'1':'0'},body:file.size?file:null})
    if(!r.ok)throw Error('Musik gagal disimpan. Periksa file MP3.')
   }
   await api('config',{theme})
   dirty=false;await refresh();note('Tema disimpan')
  }finally{button.disabled=false;saving=false}
 }
}

