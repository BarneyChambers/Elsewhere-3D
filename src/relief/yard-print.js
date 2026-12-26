// Four screens for the local work slips. The print is decorative. The
// recipe, quantities and order are also set as text alongside the print.
const ink='#173f43',pine='#4c817a',tile='#ac472a',paper='#fbe7ba',sun='#f8bb4d'
const cut=(d,t=ink)=>'<path fill="'+t+'" d="'+d+'"/>'
const stroke=(d,t=paper,w=2)=>'<path fill="none" stroke="'+t+'" stroke-width="'+w+'" d="'+d+'"/>'
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const disk=(x,y,r,t)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+t+'"/>'
const at=(x,y,s,shapes)=>'<g transform="translate('+x+' '+y+') scale('+s+')">'+shapes+'</g>'
function pottery(){
  const jar=t=>cut('M-17 -61h34v7H13q-1 7 11 14C34-32 27-8 18 0H-18C-27-8-34-32-24-40q12-7 11-14h-4Z',t)+
    stroke('M-16 -56H16M-25 -37h50M-27 -28H27M-23 -8H22')+
    stroke('M-22 -32l4-4 6 6 6-6 6 6 6-6 6 6 6-6 5 5',sun,1.7)+
    cut('M18 -28q0 13-5 19h7l6-19Z',ink)+stroke('M-13 -17Q-4 -24 8 -20',sun,3)
  return at(49,102,1,jar(ink))+at(284,101,.82,jar(pine))+
    cut('M98 99h135v10H98zM142 110h48v14h-48Z')+at(164,99,1.38,jar(tile))+
    cut('M164 113h65l32 8H96l31-8z',pine)+stroke('M215 81l51-69M221 83l54-54',ink,3)
}
function rope(){
  const coil=s=>many(5,i=>disk(0,0,(34-i*5)*s,i%2?sun:tile))+disk(0,0,s*10,ink)
  return cut('M37 104l9-91h14l8 91ZM264 105l9-91h14l8 91Z')+
    stroke('M39 30h26M269 30h24M39 42h26M269 42h24',sun,4)+
    stroke('M50 44Q161 78 281 44',ink,14)+
    many(29,i=>stroke('M'+(50+i*8)+' '+(39+17*Math.sin(i*Math.PI/28))+'l5 10',sun,4))+
    at(132,91,.78,coil(1))+at(189,80,1.15,coil(1))+
    stroke('M159 73Q141 87 165 107T251 111 301 116',sun,5)
}
function pavers(){
  const brick=(x,y,t)=>at(x,y,1,cut('M0 0h54v17H0z',t)+cut('M54 0l13-6v16l-13 7z')+cut('M0 0l12-6h55L54 0Z',sun))
  return many(4,i=>many(4,j=>brick(13+(i%2)*26+58*j,98-21*i,j===1?pine:tile)))+
    at(220,39,1,cut('M34 30l38-41 8 9-38 40z',ink)+stroke('M37 37l-10 8 4 7-11 10',ink,5)+
      cut('M-18 80l45-39 26 28Z',paper)+cut('M-18 80L27 41l10 11Z',ink))+
    stroke('M18 119H257M0 123H201',paper)
}
function glass(){
  const frame=at(89,13,1,cut('M0 0h151v98H0Z')+cut('M7 6h137v85H7Z',pine)+
    cut('M7 91v-8L84 6h25L25 91Zm39 0 85-85h12L59 91Z',paper)+
    cut('M48 3h6v91h-6zM97 3h6v91h-6zM6 46h140v6H6Z'))
  const jar=t=>cut('M-5 0v-35l3-10v-13h6v13l5 10V0Z',t)+stroke('M-1-3v-30',paper,1.5)
  return frame+at(33,107,1.13,jar(ink))+at(51,108,.8,jar(tile))+at(273,108,1.33,jar(tile))+
    at(299,110,1,jar(ink))+stroke('M70 102H261',ink,6)+stroke('M68 118H269',sun,4)
}
const scenes={clay:pottery,rush:rope,gravel:pavers,sand:glass}
export function yardPrint(yard){
  return '<svg class="reliefPrint" aria-hidden="true" viewBox="0 0 330 125">'+
    cut('M0 0h330v125H0Z',paper)+disk(257,48,39,sun)+
    cut('M0 49l35 5 57 19 53-15 139 23 46-21v65H0z',pine)+
    cut('M0 93Q164 83 330 87v38H0Z')+
    many(4,i=>stroke('M0 '+(101+i*7)+'l330 -7',pine,1.4))+scenes[yard.id]()+'</svg>'
}
