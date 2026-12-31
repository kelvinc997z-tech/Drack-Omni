let showDesignHelp=false,pendingDesign=''
function designPanel(){
 return `<details id="design-help" ${showDesignHelp?'open':''}><summary>${icon('sparkles')} Asisten desain ${icon('chevron-down')}</summary>
  <div class="help-content">
   <label for="instruction">Apa yang ingin diubah?</label>
   <textarea id="instruction" rows="3" maxlength="800" placeholder="Buat nama mempelai lebih elegan dengan warna emas…"></textarea>
   <div class="suggestions">${['Font nama mempelai Great Vibes','Galeri sebelum acara','Tambah ornamen mawar di sampul'].map(s=>`<button>${s}</button>`).join('')}</div>
   <label id="include-text" hidden><input type="checkbox"> Sertakan isi teks terpilih</label>
   <p>Perintah bebas diproses oleh Cloudflare AI. Jangan tulis data pribadi. Periksa hasil sebelum menyimpan.</p>
   <button id="run-design" disabled>${icon('sparkles')} Terapkan di kanvas</button>
   <div id="design-result" role="status"></div>
  </div>
 </details>`
}
// Common requests are processed locally, even if the model is unavailable.
function quickDesign(request,sections,catalog){
 const norm=v=>v.trim().toLowerCase()
 const prompt=norm(request).replace(/[.!]$/,'')
 const section=name=>Object.keys(sections).find(k=>norm(sections[k])===norm(name))
 const order=prompt.match(/^(?:(?:pindahkan|pindah|taruh|letakkan|geser) )?(?:bagian )?(.+?) (?:ke )?sebelum (?:bagian )?(.+)$/)
 if(order&&section(order[1])&&section(order[2]))return [{type:'order',section:section(order[1]),before:section(order[2])}]
 const move=prompt.match(/^(?:pindahkan|pindah|geser) (?:elemen |aset |ini |terpilih )*ke (?:bagian )?(.+)$/)
 if(move&&section(move[1]))return [{type:'move',section:section(move[1])}]
 const art=prompt.match(/^tambah(?:kan)? (?:ornamen )?(mawar|cincin|melati|merpati|pita|teratai) (?:di|ke) (.+)$/)
 if(art&&section(art[2]))return [{type:'ornament',ornament:({mawar:'rose',cincin:'rings',melati:'jasmine',merpati:'doves',pita:'ribbon',teratai:'lotus'})[art[1]],section:section(art[2]),top:20}]
 const text=request.trim().match(/^(?:ubah|ganti) teks(?: terpilih)? (?:jadi|menjadi) (.+)$/is)
 if(text)return [{type:'text',content:text[1]}]
 const style=prompt.match(/^(?:(?:ubah|ganti|pakai|gunakan) )?(font|warna|ukuran)(?: (nama (?:pengantin|mempelai|pasangan)|semua teks|judul|teks terpilih))? (?:(?:jadi|menjadi|ke|pakai) )?(.+)$/)
 if(!style)return
 const [,prop,who='',value]=style
 const target=who.startsWith('nama')?'names':who==='semua teks'?'allText':who==='judul'?'titles':'selected'
 const op={type:'style',target}
 if(prop==='font'){
  op.font=Object.keys(catalog).find(font=>norm(font)===value)
  if(!op.font)return
 }else if(prop==='warna'){
  const colors={emas:'#af853d',putih:'#ffffff',hitam:'#151515',merah:'#aa2941',hijau:'#425b40',biru:'#32598c',pink:'#d56a91'}
  op.color=colors[value]||value
  if(!/^#[a-f0-9]{6}$/.test(op.color))return
 }else{
  if(!/^\d{1,3}(?:px)?$/.test(value))return
  op.size=parseInt(value)
 }
 return [op]
}
function designStyle(op,catalog){
 const p={}
 if(op.font){
  const font=Object.keys(catalog).find(k=>k.toLowerCase()===String(op.font).toLowerCase())
  if(!font)throw Error('Font belum ada di katalog. Coba pilih nama lain.')
  p.font=font
 }
 if(op.color){
  if(!/^#[a-f0-9]{6}$/i.test(op.color))throw Error('Warna belum valid. Gunakan format #A78344.')
  p.color=op.color
 }
 for(const key of ['bold','italic'])if(typeof op[key]==='boolean')p[key]=op[key]
 for(const [key,min,max] of [['size',6,180],['scale',10,400],['x',-1500,1500],['y',-2000,2000]]){
  if(op[key]==null)continue
  if(!Number.isFinite(op[key])||op[key]<min||op[key]>max)throw Error('Ukuran atau posisi di luar batas editor.')
  p[key]=op[key]
 }
 return p
}
