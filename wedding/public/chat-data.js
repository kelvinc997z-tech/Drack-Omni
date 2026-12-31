import {norm,clean,dateWIB} from './chat-commands.js'
const rupiah=n=>'Rp'+n.toLocaleString('id-ID')
const scopeNames={akad:'Akad',ramah:'Ramah tamah',all:'Semua acara'}
const labels={guests:'Tamu',tasks:'Tugas',budget:'Biaya',photos:'Kiriman',book:'Ucapan',album:'Prewedding'}
function describe(area,x){
 if(area==='guests')return [x.name,x.group,scopeNames[x.scope],x.rsvp==='yes'?`Hadir (${x.count||1} orang)`:x.rsvp==='no'?'Tidak hadir':'Belum jawab',x.phone].filter(Boolean).join(' · ')
 if(area==='tasks')return [x.name,x.owner,x.date,x.done?'Selesai':x.date&&x.date<dateWIB()?'Terlambat':'Belum selesai'].filter(Boolean).join(' · ')
 if(area==='budget')return `${x.name} · ${rupiah(x.cost)}\nDibayar ${rupiah(x.paid)} · Sisa ${rupiah(x.cost-x.paid)}`
 if(area==='album')return x.name||'Foto prewedding'
 return `${x.name} · ${x.approved?'Ditampilkan':'Belum disetujui'}\n${area==='book'?x.message:x.kind==='video'?'Video':'Foto'}`
}
function filterData(rows,op,last){
 let list=rows
 if(op.group&&op.area==='guests'&&op.action==='list')list=list.filter(x=>norm(x.group)===norm(op.group))
 if(op.owner&&op.area==='tasks'&&op.action==='list')list=list.filter(x=>norm(x.owner)===norm(op.owner))
 if(op.scope&&op.area==='guests'&&op.action==='list')list=list.filter(x=>x.scope===op.scope)
 if(op.area==='photos'&&op.media)list=list.filter(x=>(x.kind==='video')===(op.media==='video'))
 const q=norm(op.match)
 if(q){
  if(['@last','itu','ini','tadi','terakhir','dia'].includes(q))list=list.filter(x=>op.area===last?.area&&x.id===last.id)
  else{
   const same=list.filter(x=>norm(x.name)===q)
   list=same.length?same:list.filter(x=>norm(x.name).includes(q))
  }
 }
 if(op.action==='list'){
  const f=op.filter
  if(f==='pending')list=list.filter(x=>op.area==='guests'?!x.rsvp:op.area==='tasks'?!x.done:op.area==='budget'?x.paid<x.cost:!x.approved)
  if(f==='yes'||f==='no')list=list.filter(x=>x.rsvp===f)
  if(f==='done')list=list.filter(x=>x.done)
  if(f==='overdue')list=list.filter(x=>x.date&&x.date<dateWIB()&&!x.done)
  if(f==='unpaid')list=list.filter(x=>x.paid<x.cost)
 }
 if(op.area==='tasks')return [...list].sort((a,b)=>Number(a.done)-Number(b.done)||(a.date||'z').localeCompare(b.date||'z'))
 return list
}
function overview(area,list){
 const n=list.length
 if(area==='guests'){
  const yes=list.filter(x=>x.rsvp==='yes'),no=list.filter(x=>x.rsvp==='no').length
  return `${n} undangan · ${yes.length} hadir (${yes.reduce((sum,x)=>sum+(x.count||1),0)} orang), ${no} tidak hadir, ${n-yes.length-no} belum jawab.`
 }
 if(area==='tasks')return `${list.filter(x=>x.done).length} dari ${n} tugas selesai. ${list.filter(x=>!x.done&&x.date&&x.date<dateWIB()).length} lewat tenggat.`
 if(area==='budget'){
  const cost=list.reduce((sum,x)=>sum+x.cost,0),paid=list.reduce((sum,x)=>sum+x.paid,0)
  return `Total ${rupiah(cost)} · Dibayar ${rupiah(paid)}\nSisa tagihan ${rupiah(cost-paid)}`
 }
 if(area==='album')return `${n} foto prewedding.`
 return `${n} ${area==='photos'?'kiriman':'ucapan'} · ${list.filter(x=>!x.approved).length} belum disetujui.`
}
function validate(area,x,limit){
 if(!x.name?.trim()||x.name.length>150)throw Error('Isi nama antara 1 dan 150 karakter.')
 if(area==='guests'){
  if(x.group.length>150)throw Error('Nama kelompok maksimal 150 karakter.')
  if(!Object.hasOwn(scopeNames,x.scope))throw Error('Pilih akad, resepsi, atau semua acara.')
  if(x.phone&&!/^[+0-9 ()-]{6,24}$/.test(x.phone))throw Error('Periksa nomor WhatsApp tamu.')
  if(x.rsvp!==undefined&&!['yes','no','pending'].includes(x.rsvp))throw Error('Pilih hadir, tidak hadir, atau belum jawab.')
  if(x.rsvp==='yes'&&(!Number.isInteger(x.count)||x.count<1||x.count>limit))throw Error(`Jumlah tamu harus antara 1 dan ${limit} orang.`)
 }
 if(area==='tasks'&&x.owner.length>150)throw Error('Nama penanggung jawab maksimal 150 karakter.')
 if(area==='tasks'&&x.date){
  const d=new Date(x.date+'T12:00Z')
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x.date)throw Error('Tanggal tidak valid. Coba 20 Mei 2027.')
 }
 if(area==='budget'){
  if(![x.paid,x.cost].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e13))throw Error('Sebutkan biaya dalam rupiah, misalnya “Tambah biaya Katering 10 juta DP 2 juta”.')
  if(x.paid>x.cost)throw Error('Pembayaran melebihi total biaya. Periksa nominalnya.')
 }
}
function propose(op,record,limit){
 const {area,action}=op
 const {id,...before}=record||{}
 if(action==='delete'&&id)return [{id,before,values:{},remove:true}]
 if(['photos','book'].includes(area)&&id&&['approve','hide'].includes(action))return [{id,before,values:{approved:action==='approve'}}]
 if(!['guests','tasks','budget'].includes(area)||action!==(id?'edit':'add'))throw Error('Pilih data yang ingin diubah atau buka menu terkait.')
 const name=op.name??before.name??''
 const names=!id&&area==='guests'?name.split(/[,;\n]+|\s+dan\s+/i).map(clean).filter(Boolean):[clean(name)]
 if(!names.length||names.length>20)throw Error('Tambahkan 1–20 nama dalam satu pesan.')
 if(names.length>1&&op.phone)throw Error('Tambahkan nomor WhatsApp per tamu.')
 return names.map(name=>{
  const values={name}
  if(area==='guests'){
   values.scope=op.scope??before.scope??'all'
   values.group=op.group??before.group??''
   if(op.phone!==undefined)values.phone=op.phone
   if(op.rsvp!==undefined||op.count!==undefined){
    values.rsvp=op.rsvp??'yes'
    values.count=values.rsvp==='yes'?op.count??(before.count||1):0
   }
  }else if(area==='tasks'){
   values.date=op.date??before.date??''
   values.owner=op.owner??before.owner??''
   values.done=op.done??before.done??false
  }else{
   values.cost=op.cost??before.cost
   values.paid=op.paid??before.paid??0
   if(op.increment!==undefined){
    if(op.paid!==undefined||op.increment<=0||!id)throw Error('Sebutkan satu nominal pembayaran tambahan untuk biaya yang sudah ada.')
    values.paid+=op.increment
   }
   if(op.settle)values.paid=values.cost
  }
  validate(area,{...before,...values},limit)
  if(id&&Object.entries(values).every(([k,v])=>before[k]===v))throw Error('Data sudah sesuai. Tidak ada yang perlu diubah.')
  return {id,before:id?before:undefined,values}
 })
}
export {labels,overview,describe,filterData,propose}
