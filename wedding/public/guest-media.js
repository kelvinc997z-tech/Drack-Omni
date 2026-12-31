function guestUploader(target,query,remaining,preview=false){
 if(preview){
  target.innerHTML='<button type="button" disabled>Pilih foto atau video</button><small>Unggah lewat tautan pribadi tamu.</small>'
  return
 }
 target.innerHTML=`<input type="file" id="upload" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.mov" hidden>
 <button type="button" class="pick-media">Pilih foto atau video</button>
 <small class="format-hint">JPG, PNG, WebP, MP4, MOV atau WebM<br>Maksimal 20 MB per file</small>
 <div class="upload-list"></div>
 <button type="button" class="send-media" hidden>Kirim</button>
 <p role="status"></p>`
 const pick=target.querySelector('.pick-media'),input=target.querySelector('input'),list=target.querySelector('.upload-list')
 const send=target.querySelector('.send-media'),status=target.querySelector('[role=status]')
 let queue=[],busy=false
 function post(file,body,video){
  return new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest()
   const failed=()=>reject(new Error(({400:'File tidak valid.',403:'Tautan sudah tidak aktif.',413:'File terlalu besar.',415:'Gunakan MP4, MOV atau WebM.',429:'Batas unggahan tercapai.'})[xhr.status]||'Gagal mengirim. Periksa koneksi.'))
   xhr.open('POST','/api/'+(video?'video':'upload')+query)
   xhr.setRequestHeader('X-Hari','1')
   xhr.upload.onprogress=e=>{if(e.lengthComputable)file.state.textContent=Math.round(100*e.loaded/e.total)+'%'}
   xhr.onload=()=>xhr.status===200?resolve():failed()
   xhr.onerror=xhr.onabort=xhr.ontimeout=failed
   xhr.timeout=240000
   xhr.send(body)
  })
 }
 function refresh(){
  pick.disabled=busy||remaining<=queue.length
  send.hidden=!queue.length
  send.disabled=busy
  send.textContent=busy?'Mengirim…':`Kirim ${queue.length} file`
  pick.textContent=remaining?queue.length?'Tambah file':pick.dataset.caption||'Pilih foto atau video':'Batas unggahan tercapai'
  target.querySelector('.format-hint').dataset.count=`Sisa ${remaining} dari 12 file`
  for(const item of queue)item.remove.disabled=busy
 }
 function discard(item){
  item.row.remove()
  URL.revokeObjectURL(item.preview.src)
  queue=queue.filter(x=>x!==item)
  refresh()
 }
 pick.onclick=()=>input.click()
 input.onchange=()=>{
  status.textContent=''
  for(const file of input.files){
   if(queue.length>=remaining){status.textContent='Batas 12 file per undangan. Sebagian file belum dipilih.';break}
   if(!file.size||file.size>20000000){status.textContent='File kosong atau melebihi 20 MB tidak ditambahkan.';continue}
   const video=file.type.startsWith('video/')||/\.(mp4|webm|mov)$/i.test(file.name)
   const row=document.createElement('div'),preview=document.createElement(video?'video':'img')
   preview.src=URL.createObjectURL(file)
   if(video){preview.muted=true;preview.playsInline=true;preview.controls=true;preview.preload='metadata'}
   const name=document.createElement('span'),state=document.createElement('small'),remove=document.createElement('button')
   name.textContent=file.name
   state.textContent=(video?'Video':'Foto')+' · '+(file.size/1000000).toFixed(1)+' MB'
   name.append(state)
   remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Hapus '+file.name)
   row.append(preview,name,remove)
   const item={file,video,row,state,preview,remove}
   remove.onclick=()=>discard(item)
   queue.push(item);list.append(row)
  }
  input.value=''
  refresh()
 }
 send.onclick=async()=>{
  if(busy)return
  busy=true;refresh()
  let count=0
  for(const item of [...queue]){
   try{
    item.state.textContent='Menyiapkan…'
    let body=item.file
    if(!item.video){
     body=new FormData()
     body.append('file',await compress(item.file),'foto.jpg')
    }
    await post(item,body,item.video)
    remaining--;count++
    discard(item)
   }catch(err){item.state.textContent=err.message}
  }
  busy=false;refresh()
  status.textContent=(count?count+' file terkirim untuk ditinjau. ':'')+(queue.length?'Periksa file yang belum terkirim dan coba lagi.':'Terima kasih sudah berbagi!')
 }
 refresh()
}
function guestVideo(src,name){
 const el=document.createElement('video')
 el.controls=true
 el.playsInline=true
 el.preload='none'
 el.src=src
 el.setAttribute('aria-label','Video dari '+name)
 return el
}
