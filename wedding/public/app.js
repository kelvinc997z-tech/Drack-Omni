const $ = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
function resize(){
  const scale = Math.min(document.documentElement.clientWidth/390,1.24)
  document.documentElement.style.setProperty('--scale',scale)
  document.documentElement.style.setProperty('--screen',innerHeight/scale+'px')
}
resize()
window.addEventListener('resize',resize)
$('.obtn-widget').onclick = e => {
  e.preventDefault()
  $('.dl-cover').hidden = true
  $('.dl-content').hidden = false
  scrollTo({top:0,behavior:'instant'})
  const observer = new IntersectionObserver(entries => entries.forEach(({target,isIntersecting})=>{
    if(isIntersecting){target.classList.add('reveal');observer.unobserve(target)}
  }))
  all('.dl-content .wow').forEach(el=>observer.observe(el))
}
function countdown(){
  if(!Number.isFinite(window.weddingTime))return
  const seconds = Math.max(0,Math.floor((window.weddingTime-Date.now())/1000))
  const parts = [seconds/86400,seconds/3600%24,seconds/60%60,seconds%60]
  all('.db-cd span').forEach((el,i)=>el.textContent=String(Math.floor(parts[i])).padStart(2,'0'))
}
setInterval(countdown,1000)
let timer
function notice(message){
  $('output').textContent = message
  clearTimeout(timer)
  timer=setTimeout(()=>$('output').textContent='',4000)
}
function preview(src){
  $('dialog img').src=src
  $('dialog').showModal()
}
$('dialog').onclick=()=>$('dialog').close()
all('.gb-mimg').forEach(img=>img.onclick=()=>preview(img.src))
$('.gw__qrbtn').onclick=()=>preview(window.qr)
all('.gw__tab').forEach((tab,i)=>tab.onclick=()=>{
  all('.gw__panel').forEach((panel,j)=>panel.hidden=i!==j)
  all('.gw__tab').forEach((t,j)=>t.classList.toggle('is-active',i===j))
})
all('.gw__copy').forEach(btn=>btn.onclick=async()=>{
  const number=btn.parentElement.querySelector('span').textContent
  try {await navigator.clipboard.writeText(number);notice('Nomor disalin')}
  catch {prompt('Salin nomor ini',number)}
})
