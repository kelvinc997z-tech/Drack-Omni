const sections={home:'ringkasan|dashboard',guests:'tamu|undangan|rsvp',tasks:'tugas|planner|task',budget:'biaya|anggaran|budgeting|budget|pengeluaran|tagihan|pembayaran',photos:'foto tamu|video tamu|foto dan video tamu',book:'ucapan|buku tamu',album:'prewedding|album',stream:'live streaming|siaran|streaming',theme:'tema|fitur',studio:'desain|editor visual',editor:'teks dan foto|editor'}
const aliases=Object.entries(sections).flatMap(([area,names])=>names.split('|').map(n=>[area,n])).sort((a,b)=>b[1].length-a[1].length)
const norm=v=>String(v||'').trim().toLowerCase()
const clean=v=>v.trim().replace(/^["“]|["”.,;]$/g,'').trim()
const dateWIB=(days=0)=>new Date(Date.now()+7*3600000+days*86400000).toISOString().slice(0,10)
function rupiah(raw){
 const m=norm(raw).match(/^(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(jt|juta|rb|ribu|k|miliar|milyar)?$/)
 if(!m)return null
 let n=m[1]
 if(/^\d{1,3}([.]\d{3})+$/.test(n))n=n.replaceAll('.','')
 else if(m[2]&&/^\d+[.,]\d{1,2}$/.test(n))n=n.replace(',','.')
 else if(!/^\d+$/.test(n))return null
 return Math.round(+n*({jt:1e6,juta:1e6,rb:1000,ribu:1000,k:1000,miliar:1e9,milyar:1e9}[m[2]]||1))
}
function calendar(raw){
 const text=norm(raw)
 if(text==='besok'||text==='hari ini'||text==='lusa')return dateWIB(text==='besok'?1:text==='lusa'?2:0)
 if(/^\d{4}-\d\d-\d\d$/.test(text))return text
 const m=text.match(/^(\d{1,2})[ /-]([a-z]+|\d{1,2})[ /-](\d{4})$/)
 if(!m)return null
 const month=+m[2]||'januari februari maret april mei juni juli agustus september oktober november desember'.split(' ').findIndex(v=>m[2].length>=3&&v.startsWith(m[2]))+1
 return `${m[3]}-${String(month).padStart(2,'0')}-${m[1].padStart(2,'0')}`
}
function resolveArea(text){
 return aliases.find(([,n])=>new RegExp(`\\b${n}\\b`,'i').test(text))?.[0]
}
const amount='(?:rp\\.?\\s*)?\\d+(?:[.,]\\d+)*\\s*(?:juta|jt|ribu|rb|k|miliar|milyar)?'
function localPlan(input,page,last){
 const q=clean(input.replace(/\?+$/,'').replace(/^tolong\s+(?=tambah|ubah|hapus|lihat|cek|bayar|cari|tandai)/i,'')),s=norm(q)
 if(!s||/^(bantuan|help|halo|contoh|bisa apa.*)$/.test(s))return {help:true}
 if(/^(ringkasan|ringkas semua|status persiapan|laporan)$/.test(s))return {action:'list',area:'home'}
 const nav=s.match(/^(?:buka|ke|masuk ke) (?:menu )?((?!kembali ).+)$/)
 if(nav&&resolveArea(nav[1]))return {action:'open',area:resolveArea(nav[1])}
 let m
 if(/^(?:tambah(?:kan)?|unggah|upload) (?:foto )?prewedding$/.test(s))return {area:'album',action:'add'}
 if(/^(?:tandai |sudah )?selesai$/.test(s))return {area:'tasks',action:'edit',match:'@last',done:true}
 if(/^(?:lunasi|tandai lunas)$/.test(s))return {area:'budget',action:'edit',match:'@last',settle:true}
 if((m=q.match(new RegExp('^(?:bayar|cicil|tambah pembayaran)(?: lagi)? ('+amount+')(?: lagi)?$','i'))))return {area:'budget',action:'edit',match:'@last',increment:rupiah(m[1])}
 if((m=q.match(/^(?:ubah|ganti|atur) (?:grup|kelompok)(?:nya)? (?:jadi |ke )?(.+)$/i)))return {area:'guests',action:'edit',match:'@last',group:m[1]}
 if((m=q.match(/^(?:ubah|ganti|atur) (?:pic|penanggung jawab)(?:nya)? (?:jadi |ke )?(.+)$/i)))return {area:'tasks',action:'edit',match:'@last',owner:m[1]}
 if((m=q.match(/^(?:atur|pasang|ubah|ganti|set|tambah(?:kan)?) (?:link |url )?(?:live streaming|streaming|siaran)(?: (?:jadi|ke))? (https:\/\/\S+)$/i)))return {area:'stream',action:'edit',stream:m[1]}
 if(/^(?:hapus|matikan|sembunyikan) (?:link )?(?:siaran|live streaming|streaming)$/.test(s))return {area:'stream',action:'edit',stream:''}
 if((m=s.match(/^(?:pakai|gunakan|ganti|ubah|aktifkan) (?:tema )?(?:ke |jadi )?(paper atelier|embun pagi|premiere|netflix)$/)))return {area:'theme',action:'edit',layout:m[1]==='paper atelier'?'paper':m[1]==='embun pagi'?'embun':'classic'}
 if((m=s.match(/^(aktifkan|matikan|nonaktifkan) (?:fitur )?(.+)$/))){
  const feature={'unggahan tamu':'uploads','upload tamu':'uploads','foto tamu':'uploads','musik':'sound','intro':'intro','hadiah':'gifts','galeri':'photos','cerita cinta':'story','ucapan':'wishes','keluarga':'family','kalender':'calendar','dress code':'dress'}[m[2]]
  if(feature)return {area:'theme',action:'edit',feature,enabled:m[1]==='aktifkan'}
 }
 if((m=q.match(/^(?:ganti|ubah|atur) (nama mempelai pertama|nama mempelai kedua|tanggal akad|lokasi akad|lokasi resepsi|tanggal resepsi|jam akad|jam resepsi) (?:jadi |menjadi |ke )?(.+)$/i))){
  const field={'nama mempelai pertama':2,'nama mempelai kedua':3,'tanggal akad':41,'lokasi akad':43,'lokasi resepsi':48,'tanggal resepsi':46,'jam akad':42,'jam resepsi':47}[norm(m[1])]
  return {area:'editor',action:'edit',field,value:clean(m[2]),label:m[1]}
 }
 if(/^(?:ubah |ganti |atur )?(?:desain|ukuran|warna|font|ornamen)\b|^(?:tambah(?:kan)? (?:ornamen|teks)|pindah(?:kan)? (?:galeri|aset|elemen))\b/.test(s))return {area:'studio',action:'design'}
 if((m=q.match(/^(?:(?:salin|ambil|buat|lihat|minta) )?(?:link|tautan) (unggah |upload |undangan )?(?:untuk )?(?:tamu )?(.+)$/i)))return {area:'guests',action:/unggah|upload/i.test(m[1])?'uploadLink':'link',match:clean(m[2])}
 if((m=q.match(/^(setujui|tampilkan|sembunyikan|tolak) (foto|video|ucapan)(?: tamu)? (?:dari )?(.+)$/i))&&!/^(?:pending|belum|menunggu|semua)/i.test(m[3]))return {area:norm(m[2])==='ucapan'?'book':'photos',action:/tolak|sembunyikan/i.test(m[1])?'hide':'approve',match:clean(m[3]),media:norm(m[2])}
 if((m=q.match(/^(?:tandai |ubah )?(?:tamu |rsvp )?(.+?) (?:jadi |menjadi )?(tidak hadir|hadir|belum jawab)(?: (\d+)(?: orang)?)?$/i))&&!/^(siapa|berapa|daftar|lihat|tampilkan|cek|total|jumlah|tamu yang|yang|tamu$|rsvp$)/i.test(m[1])){
  const rsvp=norm(m[2])==='hadir'?'yes':norm(m[2])==='tidak hadir'?'no':'pending'
  return {area:'guests',action:'edit',match:m[1],rsvp,count:m[3]?+m[3]:undefined}
 }
 if((m=q.match(/^(?:selesaikan|centang|tandai selesai|buka kembali) (?:tugas )?(.+)$/i))||(m=q.match(/^tandai (?:tugas )?(.+?) (?:sudah )?selesai$/i)))return {area:'tasks',action:'edit',match:m[1],done:!s.startsWith('buka kembali')}
 if((m=q.match(new RegExp('^(?:catat )?(?:bayar|tambah pembayaran|bayar lagi|cicil) (?:biaya )?(.+?) (?:sebesar )?('+amount+')$','i'))))return {area:'budget',action:'edit',match:m[1],increment:rupiah(m[2])}
 if((m=q.match(/^(?:lunasi|tandai lunas) (?:biaya )?(.+)$/i)))return {area:'budget',action:'edit',match:m[1],settle:true}
 if((m=q.match(/^(?:ubah|ganti) (?:nama )?(tamu|tugas|biaya|anggaran) (.+?) (?:jadi|menjadi) (.+)$/i))&&!/^(?:rp|\d|akad|resepsi|selesai|grup|kelompok)/i.test(m[3]))return {area:resolveArea(m[1]),action:'edit',match:m[2],name:m[3]}
 const intent=q.match(/^(tambah(?:kan)?|undang|catat|buat|hapus|ubah|edit|atur|ganti|pindahkan) (?:data )?(tamu|tugas|planner|biaya|budget|anggaran|pengeluaran|ucapan|foto tamu|video tamu|prewedding)[: ]+(.+)$/is)
 if(intent){
  const area=resolveArea(intent[2]),action=norm(intent[1])==='hapus'?'delete':/^(ubah|edit|atur|ganti|pindahkan)$/i.test(intent[1])?'edit':'add'
  const op={area,action}
  let rest=clean(intent[3])
  if(action==='delete')return {...op,match:rest}
  if(area==='guests'){
   rest=rest.replace(/\s+(?:wa|hp|telepon|whatsapp)\s+([+0-9 ()-]{6,24})/i,(_,n)=>{op.phone=n.trim();return ''})
   rest=rest.replace(/\s+(?:untuk |ke |khusus |hanya |acara )*(akad nikah|akad|resepsi|ramah tamah|semua acara)(?: saja)?$/i,(_,s)=>{op.scope=/akad/i.test(s)?'akad':/semua/i.test(s)?'all':'ramah';return ''})
   rest=rest.replace(/\s+(?:ke |dari |masuk )?(?:kelompok|grup|group|kategori)[: ]+(.+)$/i,(_,v)=>{op.group=clean(v);return ''})
   if(/\b(?:untuk|ke|grup|kelompok|akad|resepsi|dengan|nomor|hp|wa)\b/i.test(rest))return
  }else if(area==='tasks'){
   rest=rest.replace(/\s+(?:(?:tenggat|deadline|tanggal|tgl|paling lambat|pada)[: ]+)?(\d{4}-\d\d-\d\d|\d{1,2}[ /-](?:[a-z]+|\d{1,2})[ /-]\d{4}|besok|lusa|hari ini)(?=,|\s|$)/i,(_,d)=>{op.date=calendar(d);return ''})
   rest=rest.replace(/\s+(?:pic|oleh|untuk|penanggung jawab)[: ]+(.+)$/i,(_,v)=>{op.owner=clean(v);return ''})
   if(/\b(?:deadline|tenggat|minggu depan|tanggal|paling lambat)\b/i.test(rest))return
  }else if(area==='budget'){
   const paid=rest.match(new RegExp('[, ]+(?:sudah |telah )?(?:dp|bayar|dibayar|terbayar|uang muka)[: ]+('+amount+')$','i'))
   if(paid){op.paid=rupiah(paid[1]);rest=clean(rest.slice(0,paid.index))}
   const cost=rest.match(new RegExp('[, ]+(?:sebesar |jadi |menjadi |total |senilai )?('+amount+')$','i'))
   if(cost){op.cost=rupiah(cost[1]);rest=clean(rest.slice(0,cost.index))}
   if(!cost&&!paid||/\b(?:rp|jt|juta|ribu|rb|dp|bayar)\b/i.test(rest))return
  }else return
  if(action==='edit'&&Object.keys(op).length===2)return
  op[action==='add'?'name':'match']=clean(rest)
  return op
 }
 const area=resolveArea(q)||(/\b(?:hadir|konfirmasi|jawab|undangan|grup)\b/.test(s)?'guests':/\b(?:lunas|terbayar|dibayar)\b/.test(s)?'budget':/\b(?:selesai|terlambat|tenggat)\b/.test(s)?'tasks':last||page)
 if((m=q.match(/^(?:cari|lihat data|detail) (?:tamu |tugas |biaya )?(.+)$/i)))return {area:area==='home'?'guests':area,action:'list',match:m[1]}
 if(/^(?:ucapan|video tamu|tagihan|berapa|jumlah|ringkas|lihat|total|sisa|tampilkan|daftar|siapa|apa saja|cek|status|laporan|yang |tamu |tugas |anggaran|budget|planner|rsvp|biaya |foto tamu|buku tamu|prewedding|tema$|siaran$)/i.test(q)){
  const filter=/belum (?:lunas|dibayar)|sisa tagihan/.test(s)?'unpaid':/terlambat|lewat tenggat/.test(s)?'overdue':/belum|menunggu|pending/.test(s)?'pending':/tidak hadir/.test(s)?'no':/hadir/.test(s)?'yes':/selesai/.test(s)?'done':''
  const group=q.match(/(?:grup|kelompok) (.+)$/i)?.[1]
  const owner=area==='tasks'?q.match(/(?:pic|penanggung jawab) (.+)$/i)?.[1]:undefined
  const scope=area==='guests'?(/\bakad\b/.test(s)?'akad':/\b(?:resepsi|ramah tamah)\b/.test(s)?'ramah':undefined):undefined
  return {area,action:'list',filter,group,owner,scope}
 }
}
export {localPlan,norm,clean,dateWIB,rupiah}
