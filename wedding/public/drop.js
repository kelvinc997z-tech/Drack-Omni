async function openGuestDrop(){
 const query='?u='+encodeURIComponent(new URLSearchParams(location.search).get('u')||'')
 const res=await fetch('/api/drop'+query)
 if(!res.ok)throw Error()
 const {name,remaining}=await res.json()
 document.getElementById('greeting').textContent='Halo, '+name+'! Pilih kenangan dari kamera atau galeri kamu.'
 const target=document.querySelector('.guest-upload')
 guestUploader(target,query,remaining)
 target.hidden=false
 document.querySelector('footer').hidden=false
}
openGuestDrop().catch(()=>document.getElementById('greeting').textContent='Tautan unggah tidak tersedia. Periksa koneksi atau minta tautan baru dari kedua mempelai.')
