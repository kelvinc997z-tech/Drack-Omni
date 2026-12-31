
function dawnScene(opt,name,recipient,date,dateField,field){
 const text=esc
 // One illustrated morning scene for both the envelope and the opening page.
 const calendar=date?new Date(date.slice(0,10)+'T12:00:00Z'):null
 const format=options=>calendar?.toLocaleDateString('id-ID',{...options,timeZone:'Asia/Jakarta'})
 const short=calendar?date.slice(0,10).split('-').reverse().join(' . '):null
 const long=calendar?`${format({weekday:'long'})} · ${format({day:'numeric',month:'long',year:'numeric'})}`:null
 const birds=part=>`<svg class="birds" data-decor="${part}-birds" aria-hidden="true" viewBox="0 0 360 94">
 <g class="swallow" data-piece="Burung" fill="var(--bird,#46593d)"><path d="M255 32 Q267 25 278 35 Q288 22 304 23 Q287 29 279 41 Q268 33 255 32"/></g>
 <g class="swallow" data-piece="Burung" fill="var(--bird,#c97441)"><path d="M180 59 Q189 58 195 65 Q201 59 210 60 Q200 63 195 69 Q190 63 180 59"/></g></svg>`
 const names=`<h1>${field(2)}<em>&amp;</em>${field(3)}</h1>`
 return {
  cover:`${birds('cover')}<div class="intro"><small data-option="heading">${text(opt.heading)}</small>${names}
    <div class="when" ${date?'data-decor="date"':''}>${date?text(short):field(dateField)}</div></div>
    <div class="receiver"><p data-option="dear">${text(opt.dear.replace(/\n/g,' '))}</p><strong>${recipient}</strong>
    <button id="open" data-option="open">${text(opt.open)}</button></div>`,
  opening:`<section class="morning">${birds('opening')}<div class="intro"><small data-label="save-date">Simpan tanggalnya</small>${names}<div class="when" ${date?'data-decor="date"':''}>${date?text(long):field(dateField)}</div></div>
    <button type="button" class="scroll-cue"><span data-label="scroll" style="font-size:inherit">Geser ke bawah</span> <span>⌄</span></button></section>`,
  wish:`<label class="embun-field"><span data-label="wish">Ucapan &amp; doa</span><textarea aria-label="Ucapan" placeholder="Tulis ucapan dan doa" maxlength="1000"></textarea></label>
    <span id="characters">0/1000</span>`,
  contact:`<label class="embun-field"><span data-label="name">Nama</span><input readonly value="${name}"></label>
    <label class="embun-field"><span data-label="phone">Nomor WhatsApp (opsional)</span><input type="tel" name="phone" autocomplete="tel"
     placeholder="08…" maxlength="24" pattern="\\+?[0-9 \\(\\)\\-]{6,24}"></label>`
 }
}

function bindDawn(){
 const cue=$('.scroll-cue')
 cue.onclick=()=>$('.opening').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 if($('#characters'))$('textarea').oninput=e=>$('#characters').textContent=e.target.value.length+'/1000'
 const reveal=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   entry.target.classList.add('in-view')
   reveal.unobserve(entry.target)
  }
 })
 document.querySelectorAll('.inside section:not(.morning)').forEach(el=>reveal.observe(el))
 return ()=>reveal.disconnect()
}

