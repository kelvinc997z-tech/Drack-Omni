// Two short layers of filtered noise for a cinema impact and a rising air sweep.
function premiereEffect(){
 const Audio=window.AudioContext||window.webkitAudioContext
 if(!Audio)return
 const ctx=new Audio()
 ctx.resume().catch(()=>{})
 const start=ctx.currentTime
 const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
 const samples=noise.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 function sweep(offset,duration,attack,from,to,level){
  const source=ctx.createBufferSource()
  const filter=ctx.createBiquadFilter()
  const gain=ctx.createGain()
  source.buffer=noise
  source.connect(filter).connect(gain).connect(ctx.destination)
  const time=start+offset
  filter.type='lowpass'
  filter.frequency.setValueAtTime(from,time)
  filter.frequency.exponentialRampToValueAtTime(to,time+duration)
  gain.gain.setValueAtTime(0,time)
  gain.gain.linearRampToValueAtTime(level,time+attack)
  gain.gain.exponentialRampToValueAtTime(.0001,time+duration)
  source.start(time,0,duration)
 }
 sweep(.12,1.6,.045,270,48,1.15)
 sweep(1.45,1.85,.9,160,6100,.29)
 sweep(2.32,1.15,.05,190,42,1.2)
 return ()=>ctx.close().catch(()=>{})
}

function setupPremiere(config,openInvitation){
 const cover=$('.obtn-widget')
 const title=[config.values[2],config.values[3]].map(s=>s.trim())
 const initials=title.map(s=>Array.from(s)[0]||'').join('').toUpperCase()
 const overlay=document.createElement('dialog')
 overlay.id='premiere'
 overlay.setAttribute('aria-label','Intro pernikahan '+title.join(' dan '))
 overlay.innerHTML=`
  <div class="cinema-halo"></div>
  <div class="cinema-emblem" aria-hidden="true">
   <svg data-label="intro-initials" viewBox="0 0 300 240">
    <defs>
     <linearGradient id="silk" x2="1" y2=".17">
      <stop stop-color="#84000c"/><stop offset=".16" stop-color="#ff1a2e"/>
      <stop offset=".31" stop-color="#b10010"/><stop offset=".47" stop-color="#fa001b"/>
      <stop offset=".56" stop-color="#88000c"/><stop offset=".74" stop-color="#fa0617"/>
      <stop offset=".87" stop-color="#d1000c"/><stop offset="1" stop-color="#59000a"/>
     </linearGradient>
     <pattern id="fibers" width="3.8" height="240" patternUnits="userSpaceOnUse">
       <rect width=".65" height="240" fill="#ffbf84" opacity=".23"/>
       <rect x="1.2" width="1.3" height="240" fill="#510002" opacity=".3"/>
     </pattern>
     <text id="letters" text-anchor="middle" x="150" y="202" font-family="Anton,sans-serif" font-size="200" letter-spacing="-3"></text>
     <clipPath id="strip"><use href="#letters"/></clipPath>
    </defs>
    <use href="#letters" fill="#49000a" x="3" y="3"/>
    <use href="#letters" fill="url(#silk)"/>
    <use href="#letters" fill="url(#fibers)"/>
    <g clip-path="url(#strip)"><path class="shimmer" d="M0 0h42l-80 240h-42Z" fill="#ffa18e" opacity=".45"/></g>
   </svg>
   <div class="cinema-couple" data-label="intro-title"></div>
  </div>
  <div class="cinema-lights" aria-hidden="true"></div>
  <button type="button" class="skip-intro"><b data-label="intro-skip" style="font-weight:inherit">Lewati</b> <span aria-hidden="true">›</span></button>`
 overlay.querySelector('#letters').textContent=initials||'♥'
 overlay.querySelector('.cinema-couple').textContent=title.join('  &  ')
 // Narrow, uneven bundles of light cross the camera at different depths.
 const hues=['#280306','#82000d','#ff0022','#fd1217','#fb3914','#ff922b','#fde3a4','#df276a','#7c29b6','#363ae6','#168aff','#68edff','#1830bf','#630872','#ff0060','#db0019','#480006']
 const lights=overlay.querySelector('.cinema-lights')
 for(let i=0;i<98;i++){
  const ray=document.createElement('i')
  const x=(i+.37*Math.cos(i*7.7))/98
  ray.style.cssText=`left:${x*100}%;width:${.1+(i*31%11)*.15}%;color:${hues[Math.floor(x*hues.length)]};opacity:${.22+(i*43%78)/100};--drift:${(x-.5)*145}vw`
  lights.append(ray)
 }
 const controls=document.createElement('div')
 controls.id='premiere-controls'
 controls.hidden=true
 controls.innerHTML=`<button type="button" aria-label="Putar ulang intro" title="Putar ulang intro"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/></svg></button>
 <button type="button" aria-label="Putar musik" title="Putar musik" hidden>♫</button>`
 document.body.append(overlay,controls)
 const replay=controls.firstElementChild
 const music=controls.lastElementChild
 const audio=new Audio()
 audio.loop=true
 audio.preload='none'
 if(config.music)audio.src='/api/music'+query
 function syncMusic(){
  music.textContent=audio.paused?'♫':'Ⅱ'
  music.title=music.ariaLabel=audio.paused?'Putar musik':'Jeda musik'
 }
 audio.onpause=audio.onplay=syncMusic
 music.onclick=()=>audio.paused?audio.play().catch(()=>notice('Musik belum bisa diputar.')):audio.pause()
 let settings=config.theme||{}
 let running=false,opened=false,stopEffect,deadline
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 function apply(options){
  settings=options
  replay.hidden=settings.intro===false
  music.hidden=!(settings.sound&&config.music)
  if(music.hidden)audio.pause()
 }
 apply(settings)
 if(parent!==window){
  window.addEventListener('message',e=>{
   if(e.origin===location.origin&&e.source===parent&&e.data?.atelier)apply(e.data.atelier)
  })
  parent.postMessage({ready:true},location.origin)
 }
 function finish(){
  if(!running)return
  running=false
  clearTimeout(deadline)
  stopEffect?.()
  stopEffect=null
  if(overlay.open)overlay.close()
  document.documentElement.classList.remove('intro-playing')
  if(!opened){
   opened=true
   openInvitation()
   controls.hidden=false
  }
  if(!audio.paused)audio.volume=1
 }
 function start(){
  if(running)return
  running=true
  const skip=settings.intro===false||(!opened&&reduced.matches)||!overlay.showModal
  if(!opened&&!music.hidden){
   audio.volume=skip?1:.24
   audio.play().catch(syncMusic)
  }
  if(skip)return finish()
  deadline=setTimeout(finish,3700)
  document.documentElement.classList.add('intro-playing')
  overlay.showModal()
  if(settings.introSound!==false){
   try{stopEffect=premiereEffect()}catch{/* Allow silent playback on restricted browsers. */}
  }
 }
 overlay.querySelector('button').onclick=finish
 overlay.oncancel=e=>{e.preventDefault();finish()}
 overlay.onanimationend=e=>{if(e.animationName==='premiere-end')finish()}
 cover.onclick=e=>{e.preventDefault();start()}
 replay.onclick=start
}
