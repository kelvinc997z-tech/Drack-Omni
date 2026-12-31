
// Small botanical paper cutouts. The colors follow the invitation palette.
function garden(){
 const flower=(x,y,r,fill,angle=0)=>`<g data-piece="Bunga" transform="translate(${x} ${y}) rotate(${angle}) scale(${r/30})" fill="${fill}" stroke="var(--line)" stroke-width=".65">
 ${Array.from({length:6},(_,i)=>`<g data-piece="Kelopak" transform="rotate(${60*i})"><path d="M0 2C-11-3-19-26-6-28Q-1-31 0-27Q4-32 10-26Q17-13 0 2Z"/><path d="M0 -1Q-1-16 2-24M0 0Q-4-11-7-16M0-1L7-15" stroke="var(--sheet)" stroke-width="1" fill="none"/></g>`).join('')}
 <circle r="5.6" fill="var(--gold)"/><circle cx="-2" cy="-2" r="1.6" fill="var(--sheet)"/></g>`
 const leaf=(x,y,a,s)=>`<g data-piece="Daun" transform="translate(${x} ${y}) rotate(${a}) scale(${s})" stroke="var(--line)" stroke-width=".7" fill="var(--leaf)"><path d="M0 0Q-18-25 6-46Q20-15 0 0Z"/><path d="M0 0L6-45M2-14L-5-28M3-20L11-29" fill="none" stroke="var(--sheet)"/></g>`
 const petals=['var(--petal)','var(--lilac)','var(--peach)','var(--gold)']
 const branch=`<path data-piece="Ranting" stroke="var(--leaf)" fill="none" stroke-width="2" d="M-4 119Q54-12 148 6M17 78Q32 104 5 185M38 41Q86 44 82 108"/>
 ${[[54,28,15,1],[64,29,55,1.4],[94,11,105,1.1],[34,72,150,1.1],[44,49,103,1.05],[14,115,174,1.15],[16,128,33,.75],[73,77,140,.65]].map(p=>leaf(...p)).join('')}
 ${flower(26,36,30,petals[0],22)}${flower(61,60,20,petals[2])}${flower(4,93,18,petals[1])}${flower(81,107,11,petals[0])}${flower(6,173,11,petals[3])}`
 const gardenSide=`<path data-piece="Batang" d="M30 346Q61 200 11 137M47 252Q53 187 115 170M39 260Q0 201-20 198" stroke="var(--line)" stroke-width="5" fill="none"/>
 ${Array.from({length:46},(_,i)=>{
  const x=40+66*Math.cos(i*2.4)*Math.sqrt(i/45)
  const y=141+72*Math.sin(i*2.4)*Math.sqrt(i/45)
  return leaf(x,y,i*47,.56)+flower(x,y,8+i%9,petals[(i%7)%4],i*29)
 }).join('')}`
 const greenHouse=`<g data-piece="Rumah kaca" stroke="var(--line)" stroke-width="1" fill="var(--glass)">
 <path d="M45 304V216L131 181Q134 120 200 109Q266 120 269 181L355 216V304Z"/>
 <path fill="none" d="M50 217L199 175L350 217M127 185H273M136 172H264M152 174Q148 128 200 110Q252 128 248 174M179 175Q176 119 200 110Q224 119 221 175M200 178V88"/>
 <circle cx="200" cy="95" r="4" fill="var(--gold)"/>
 ${Array.from({length:13},(_,i)=>`<path d="M${45+i*24} 302V233q12-35 24 0V302m-12 0V219" fill="none"/>`).join('')}
 <path d="M163 304V224Q200 148 237 224V304Z"/><path d="M173 304V225Q200 171 227 225V304M200 198V304M174 236H227M45 266H162M238 266H355" fill="none"/></g>`
 const meadow=Array.from({length:35},(_,i)=>{
  const y=324+Math.sin(i*4)*10-Math.abs(17-i)*1.8
  return leaf(i*12,y,((i%5)-2)*24,.87)+flower(i*12,y,i%3*6+13,petals[i%4],i*7)
 }).join('')
 const mirror=piece=>piece+`<g transform="translate(400 0) scale(-1 1)">${piece}</g>`
 return `<svg class="sprig" aria-hidden="true" viewBox="0 0 400 205">${mirror(branch)}</svg>
 <svg class="conservatory" viewBox="0 0 400 450" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
 <g class="bower">${mirror(gardenSide)}</g>${greenHouse}<path fill="var(--sheet)" d="M0 298H400V450H0Z"/>
 <g class="meadow">${meadow}</g>${Array.from({length:23},(_,i)=>`<path d="M${(i*173)%400} ${347+i*4}h${i%4*13+12}" stroke="var(--line)" stroke-opacity=".42"/>`).join('')}
 ${mirror(leaf(16,444,16,1.3)+leaf(37,423,64,1.2)+flower(37,432,32,petals[0])+flower(78,446,25,petals[2]))}
 </svg>`
}

