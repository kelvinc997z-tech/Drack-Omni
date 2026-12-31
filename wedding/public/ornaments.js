// Original SVG cutouts. Keep the drawing order stable for saved path edits.
const weddingArt=(()=>{
 const tones={
  rose:['Rosé','#b6576c','#edb8b5','#fff4df','#637d66','#b1bd94','#be914c','#75453e'],
  forest:['Zaitun','#416856','#97b59b','#fff4d4','#254f41','#adb88b','#c8a259','#464830'],
  blue:['Porselen','#436192','#a7c8dd','#f8f4ed','#567983','#a5baca','#bd9556','#263d63'],
  wine:['Burgundi','#891e38','#d26670','#ffe2ba','#365543','#74946e','#d69d4d','#5f1b2b'],
  gold:['Emas','#b67d28','#e4bd75','#fff4ce','#85662d','#cfab66','#d19e43','#775122']
 }
 const [red,pink,ivory,leaf,mint,gold,ink]=Array.from({length:7},(_,i)=>`var(--art${i})`)
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
 const path=(d,fill='none',stroke=ink,w=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
 const dot=(x,y,r,f=gold,s='none',w=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`
 const group=(name,content,transform='')=>`<g data-piece="${name}" transform="${transform}">${content}</g>`
 const at=(x,y,s=1,a=0)=>`translate(${x} ${y}) rotate(${a}) scale(${s})`
 const reflect=svg=>svg+`<g transform="translate(160 0) scale(-1 1)">${svg}</g>`
 const star=(x,y,s=1)=>group('Kilau',path('M0 -12 Q1 -1 8 0 Q1 1 0 12 Q-1 1 -8 0 Q-1 -1 0 -12Z',gold,'none'),at(x,y,s))
 const heart=(x,y,s=1)=>group('Hati',path('M0 9 C-22 -6 -4 -15 0 -6 C5 -15 21 -6 0 9Z',red,'none'),at(x,y,s))
 const sprout=(x,y,a,s=1,f=leaf)=>group('Daun',path('M0 0 Q-15 -11 2 -31 Q14 -14 0 0Z',f,leaf,.6)+path('M0 1 L2 -24 M1 -10 L-4 -15 M1 -15 L6 -21','none',ivory,.7),at(x,y,s,a))
 const bloom=(x,y,s=1,f=pink,n=7)=>group('Bunga',repeat(n,i=>group('Kelopak',path('M0 1 C-17 -12 -11 -28 0 -25 C12 -27 15 -9 0 1Z',f,ink,.7)+path('M0 -3 Q-3 -11 0 -19 M1 -5 L5 -13','none',ivory,1),`rotate(${i*360/n})`))+dot(0,0,7,gold,ink,.8)+repeat(7,i=>dot(4.5*Math.sin(i),4.5*Math.cos(i),1.2,ivory)),at(x,y,s,17))
 const rose=(x,y,s=1,a=0)=>group('Mawar',repeat(3,j=>repeat(5,i=>group('Kelopak',path('M-18 -5 C-29 -22 -13 -32 0 -30 C30 -30 24 -6 8 2 Q-10 7 -18 -5Z',[pink,red,pink][j],ink,.9)+path('M-16 -14 Q-10 -27 7 -26','none',ivory,1.4),`rotate(${i*72+j*37}) scale(${1-j*.27})`)))+path('M-8 4 C-15 -16 15 -16 7 1 C2 12 -9 5 0 -2 Q3 0 2 3',red,ink,1.1),at(x,y,s,a))
 const branch=group('Ranting',path('M0 0 Q12 -44 61 -74','none',leaf,1.7)+sprout(6,-16,-12,.86)+sprout(14,-30,79,.86,mint)+sprout(23,-41,-9,.8,mint)+sprout(35,-53,78,.7)+sprout(48,-65,15,.66)+sprout(54,-70,60,.7,mint)+dot(28,-65,3)+dot(51,-49,2.6))
 const spray=(x,y,s,a=0)=>group('Rangkaian',branch,at(x,y,s,a))
 const cluster=(x,y,s=1,a=0)=>group('Buket',sprout(-10,-4,-64,1.35)+sprout(15,0,65,1.5)+sprout(0,-7,13,1.6,mint)+sprout(-9,6,-130,.95,mint)+sprout(17,8,128,1.05)+bloom(-27,4,.61,ivory)+bloom(23,-11,.76)+rose(-3,-4,.7,17)+bloom(16,15,.4,ivory),at(x,y,s,a))
 const bow=(x,y,s=1)=>group('Pita',reflect(path('M78 15 Q56 20 44 68 L58 58 L63 70 Q65 40 83 17Z',pink,red,1.3)+path('M77 10 Q19 -26 26 16 Q31 42 78 17Z',red,ink)+path('M74 15 Q26 6 33 22 Q41 32 74 15Z',pink,ink)+path('M34 1 Q45 -6 66 10','none',pink,2))+path('M72 7 Q78 4 88 8 L87 23 Q79 26 72 21Z',red,ink),at(x-80*s,y-14*s,s))
 const ring=(x,y)=>group('Cincin',dot(x,y,35,'none',ink,8)+dot(x,y,35,'none',gold,6)+dot(x,y,36,'none',ivory,1.3))
 const jewel=(x,y,s=1)=>group('Permata',path('M-20 -7 L-12 -16 H12 L20 -7 L0 14Z',ivory,gold,1.7)+path('M-20 -7 H20 M-12 -16 L0 14 L12 -16 M-7 -7 L0 -16 L7 -7','none',gold),at(x,y,s))
 const flourish=path('M3 24 C41 21 31 7 54 18 Q63 25 55 27 Q47 26 51 22 M25 22 Q44 20 40 31 Q34 39 29 32 M17 23 Q28 22 30 14','none',gold,1.8)+dot(9,24,2.5)+dot(65,23,1.9)
 const kawung=(x,y,s=1)=>group('Kawung',repeat(4,i=>group('Lobus',path('M0 -3 C-26 -18 -6 -34 0 -32 C9 -33 25 -18 0 -3Z',i%2?red:leaf,gold,1.7)+path('M0 -7 V-26','none',gold,1.4)+dot(0,-20,3,ivory),`rotate(${45+i*90})`))+dot(0,0,4),at(x,y,s))
 const bird=(x,y,a)=>group('Merpati',path('M-4 0 Q-9 -27 -32 -31 Q-33 -22 -25 -19 L-35 -23 Q-31 -2 -14 4Z',pink,gold,1.2)+path('M-30 25 L-15 7 Q-14 -8 0 -6 C15 -25 20 -3 12 2 Q2 20 -11 13 L-25 29Z',ivory,gold,1.5)+path('M16 -9 L25 -6 L15 -4Z',gold,gold)+dot(11,-9,1.6,ink)+path('M-22 -15 L-10 0 M-9 3 Q-1 11 8 1','none',gold,1.3),at(x,y,1.25,a))
 const items={}
 const add=(id,title,category,width,h,markup)=>items[id]={title,category,width,h,markup}
 const bot='Botani',love='Pernikahan',frame='Bingkai',detail='Ornamen'
 add('rose','Mawar taman',bot,27,160,sprout(84,87,52,2)+sprout(65,95,-121,1.95,mint)+sprout(86,86,147,1.95)+rose(75,73,1.55))
 add('posy','Buket mawar',bot,42,136,cluster(80,82,1.29,-12))
 add('jasmine','Melati putih',bot,34,154,spray(30,141,1.3,-4)+bloom(51,83,1.04,ivory,5)+bloom(108,38,.85,ivory,5)+bloom(97,103,.63,ivory,5))
 add('olive','Daun zaitun',bot,31,160,spray(30,151,1.53,1))
 add('wreath','Lingkar bunga',bot,65,160,dot(80,79,63,'none',gold,1.6)+dot(80,79,58,'none',gold,.8)+reflect(spray(66,136,.86,-87))+cluster(80,132,.83)+star(80,17,.85))
 add('lotus','Teratai',bot,36,120,reflect(repeat(4,i=>group('Kelopak',path('M0 0 Q-38 -25 0 -77 Q34 -21 0 0Z',[ivory,pink,red,pink][i],gold,1.4)+path('M0 -5 Q-4 -25 0 -60','none',gold,.8),at(80,95,1-i*.045,-75+i*21))))+dot(80,94,5)+path('M28 100 Q80 107 132 100 M50 109 H110','none',gold,1.3))
 add('rings','Cincin pasangan',love,33,133,ring(56,81)+ring(104,81)+path('M78 54 Q86 60 89 71','none',gold,6)+jewel(56,34,1.2)+star(110,21,1.1)+star(131,38,.64))
 add('doves','Sepasang merpati',love,42,119,reflect(bird(49,64,-9))+heart(80,28,1.43)+star(17,20,.72)+star(139,16,.56))
 add('ribbon','Pita satin',love,39,124,bow(80,39,1.36))
 add('letter','Surat cinta',love,31,149,path('M12 59 L80 10 L148 59 V135 H12Z',pink,ink,1.6)+path('M33 98 V43 H127 V98',ivory,gold,1.4)+path('M51 55 H109 M51 65 H90','none',gold,2)+path('M12 59 L80 100 L148 59 V135 H12Z',red,ink,1.6)+path('M12 135 L80 83 L148 135Z',pink,ink,1.6)+dot(80,93,15,gold,ivory,1.5)+heart(80,92,.88))
 add('cake','Kue pengantin',love,27,168,path('M15 151 H145 M64 156 H96','none',gold,4)+repeat(3,i=>group('Tingkat',path('M0 0 H'+(120-32*i)+' V32 H0Z',ivory,gold,1.8)+repeat(5-i,j=>path('M'+(j*(120-32*i)/(5-i))+' 2 q'+((120-32*i)/(10-2*i))+' 20 '+((120-32*i)/(5-i))+' 0','none',gold,1.7)),at(20+i*16,116-i*32)))+cluster(106,119,.55)+cluster(55,53,.5)+heart(80,28,1.4))
 add('gift','Kado berpita',love,25,162,path('M24 68 H136 V145 H24Z',ivory,ink,1.5)+path('M17 49 H143 V75 H17Z',pink,ink,1.5)+path('M69 49 H91 V145 H69Z',red,ink)+bow(80,44,.9))
 add('arch','Gerbang bunga',frame,72,202,path('M16 189 V84 C16 -10 144 -10 144 84 V189Z M22 183 V84 C22 -2 138 -2 138 84 V183Z','none',gold,1.5)+cluster(38,52,.68,-38)+cluster(122,168,.64,-30))
 add('ovalFrame','Bingkai oval',frame,64,190,'<ellipse cx="80" cy="94" rx="63" ry="82" fill="none" stroke="'+gold+'" stroke-width="2"/><ellipse cx="80" cy="94" rx="58" ry="77" fill="none" stroke="'+gold+'"/>'+cluster(80,159,.88)+star(80,13,.9))
 add('corner','Sudut mawar',frame,38,160,path('M12 150 V12 H150 M20 140 V20 H140','none',gold,1.6)+sprout(56,21,91,1.85)+sprout(30,34,169,2,mint)+cluster(42,48,.84,-30))
 add('cascade','Bunga gantung',frame,92,74,reflect(path('M5 11 Q34 65 80 11 M4 9 Q29 51 80 9','none',gold,1.4)+repeat(6,i=>dot(13+i*10,21+13*Math.sin((i+1)*.5),1.55))+cluster(17,21,.37))+cluster(80,25,.55)+star(80,57,.85))
 add('diamondFrame','Bingkai wajik',frame,62,178,path('M80 6 L150 89 L80 172 L10 89Z M80 15 L141 89 L80 163 L19 89Z','none',gold,1.5)+reflect(cluster(26,92,.49,64))+star(80,22,.66)+star(80,156,.66))
 add('lineRose','Pemisah bunga',frame,74,55,reflect(flourish)+rose(80,24,.38))
 add('goldLine','Ukiran emas',detail,65,47,reflect(flourish)+star(80,23,1.24))
 add('kawung','Kawung',detail,30,160,repeat(4,i=>kawung(45+i%2*70,45+Math.floor(i/2)*70,1.26))+star(80,80,1.12))
 add('songket','Pita songket',detail,90,54,path('M4 6 H156 M4 48 H156 M4 2 H156 M4 52 H156','none',gold,1.3)+repeat(5,i=>group('Wajik',path('M0 -18 L14 0 L0 18 L-14 0Z',i%2?leaf:red,gold,1.3)+star(0,0,.8),at(20+30*i,27))))
 add('moon','Bulan sabit',detail,27,160,path('M116 15 C20 15 45 155 142 105 C100 188 -17 127 20 45 Q49 -4 116 15Z',gold,ink,1.3)+star(100,58,1.93)+star(132,38,.78)+star(129,86,1)+dot(75,42,2.7))
 add('lantern','Lentera',detail,20,212,path('M80 3 V43 M80 175 V205','none',gold,2.6)+dot(80,28,5)+path('M41 75 L80 40 L119 75 L108 153 L80 176 L52 153Z',ivory,ink,2)+path('M41 75 L80 40 L119 75Z M52 153 L80 176 L108 153Z',red,gold,2.5)+path('M60 76 L68 151 H92 L100 76Z','none',gold,2)+star(80,114,1.68)+dot(80,187,5))
 add('sparkle','Taburan bintang',detail,33,130,star(77,60,3.5)+star(28,91,1.6)+star(122,27,1.4)+star(120,96,1)+dot(36,27,3)+dot(92,112,2)+dot(138,62,3.5)+dot(51,107,2))
 function palette(el,tone){
  tones[tone].slice(1).forEach((hex,i)=>el.style.setProperty('--art'+i,hex))
 }
 function make(id,tone='rose'){
  const item=items[id]
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox',`0 0 160 ${item.h}`)
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('stroke-linecap','round')
  svg.setAttribute('stroke-linejoin','round')
  svg.innerHTML=item.markup
  palette(svg,tone)
  return svg
 }
 return {items,tones,palette,make}
})()
