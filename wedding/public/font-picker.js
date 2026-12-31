async function openFonts(sample,current,choose){
 const modal=document.createElement('dialog')
 modal.id='font-library'
 const types={'Handwriting':'Tulisan tangan',Serif:'Serif','Sans Serif':'Sans serif',Display:'Dekoratif',Monospace:'Monospace'}
 const catalog=await weddingFonts.catalog()
 const names=Object.keys(catalog)
 const picks=[...weddingFonts.picks,...weddingFonts.bundled]
 const categories=['Pilihan pernikahan','Semua',...Object.values(types)]
 const perPage=12
 let offset=0
 modal.innerHTML=`<div class="spread"><h2>Koleksi font</h2><button class="ghost" aria-label="Tutup">${icon('x')}</button></div>
  <div class="font-filter"><input type="search" id="font-search" aria-label="Cari font" placeholder="Cari di ${names.length.toLocaleString('id-ID')} font…">
  <select aria-label="Kategori font" id="font-category">${categories.map(k=>`<option>${k}</option>`).join('')}</select></div>
  <div id="font-grid"></div><div class="spread"><small role="status"></small><div class="row">
  <button id="font-prev" class="ghost" aria-label="Sebelumnya">${icon('chevron-left')}</button>
  <button id="font-next" class="ghost" aria-label="Selanjutnya">${icon('chevron-right')}</button></div></div>`
 document.body.append(modal)
 modal.addEventListener('close',()=>modal.remove(),{once:true})
 modal.querySelector('button').onclick=()=>modal.close()
 lucide.createIcons()
 const search=$('#font-search'),filter=$('#font-category'),grid=$('#font-grid')
 const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
 function display(){
  const query=normalize(search.value)
  const list=(filter.selectedIndex===0?picks:names).filter(name=>normalize(name).includes(query)&&(filter.selectedIndex<2||types[catalog[name]]===filter.value))
  const visible=list.slice(offset,offset+perPage)
  grid.replaceChildren()
  for(const name of visible){
   const b=document.createElement('button')
   b.ariaPressed=String(current===name)
   b.dataset.font=name
   b.innerHTML=`<small>${esc(name)}</small><span></span>`
   const example=b.querySelector('span')
   example.textContent=sample.trim()||'Selamanya'
   example.style.fontFamily=`"${name}",serif`
   b.onclick=()=>{modal.close();choose(name)}
   grid.append(b)
   weddingFonts.load(name).then(async ok=>{
    if(ok){
     try{await document.fonts.load(`28px "${name}"`,example.textContent.slice(0,40))}catch{ok=false}
    }
    if(!ok){b.disabled=true;example.textContent='Gagal dimuat'}
   })
  }
  grid.scrollTop=0
  if(!list.length)grid.innerHTML='<p>Tidak ada font yang cocok.</p>'
  modal.querySelector('[role=status]').textContent=list.length?`${offset+1}–${offset+visible.length} dari ${list.length.toLocaleString('id-ID')} font`:'0 font'
  $('#font-prev').disabled=!offset
  $('#font-next').disabled=offset+perPage>=list.length
 }
 let timer
 search.oninput=()=>{
  clearTimeout(timer)
  if(filter.selectedIndex===0&&search.value)filter.selectedIndex=1
  timer=setTimeout(()=>{if(modal.open){offset=0;display()}},200)
 }
 filter.onchange=()=>{offset=0;display()}
 $('#font-prev').onclick=()=>{offset-=perPage;display()}
 $('#font-next').onclick=()=>{offset+=perPage;display()}
 display()
 modal.showModal()
}
