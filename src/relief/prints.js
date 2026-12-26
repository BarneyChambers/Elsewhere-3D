// Three little two-pass landscapes printed on the same stock as the
// letter. The last run of lighter ink brings the district back to life.
const ink='#204348',sea='#52837b',rust='#ae472d',paper='#fbebc7',gold='#f6be62'
const path=(d,fill=ink)=>'<path fill="'+fill+'" d="'+d+'"/>'
const line=(d,stroke=paper,w=1.4)=>'<path fill="none" stroke="'+stroke+'" stroke-width="'+w+'" d="'+d+'"/>'
const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>'
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const birds=(x,y)=>'<g transform="translate('+x+' '+y+')">'+line('M0 0q5-2 8 2q3-6 9-5m3 11q4-1 7 2q4-5 7-4',ink)+'</g>'
const pine=(x,base,height,fill)=>path('M'+x+' '+(base-height)+'l-'+height*.225+' '+height+'h'+height*.45+'z',fill)
const row=(x,y,n,color)=>repeat(n,i=>path('M'+(x+i*8)+' '+y+'h4v6h-4z',color))

function highStreet(signed){
  const lit=signed?gold:paper
  return path('M0 70L0 55 46 47 82 65 115 57 182 33 233 47 256 42 334 62 382 57 423 51 487 58V94H0Z',sea)+
    path('M0 86V68H32V52L69 38 103 53V70H160V42H177V58H205V74H287V62H316V48L343 36 374 50V73H435V51H480V105H0Z',rust)+
    row(41,57,7,lit)+row(325,55,5,lit)+row(122,74,5,lit)+
    path('M0 102V58H15V75H42V81H82V71L124 58 158 71V82H209V74H244V66H298V51H311V71H330V88H366V76L400 66 445 76V55H462V64H480V102Z')+
    path('M221 76V38H219L238 14 257 38H255V76Z')+
    path('M224 39H252V64H224Z',rust)+circle(238,51,10,paper)+line('M238 44V51L244 55',ink,2)+
    line('M216 38H260M220 65H256M86 73L124 60L160 73')+
    row(100,76,7,lit)+row(376,80,7,lit)+row(265,76,4,lit)+
    line('M56 88H87M187 94H290M328 93H429M68 22L69 96M399 15L399 99M59 29H77M390 22H410',ink,2.4)+
    line('M0 27Q42 39 69 29Q164 65 214 34M252 32Q322 59 399 22Q439 35 480 17',ink,1.4)+
    line('M0 98H150M81 93H174M368 96H416M194 98H316M442 94H480',paper)+birds(118,23)
}

function ferry(signed){
  return path('M0 44L35 38 73 16 105 38 151 23 198 47 226 38 292 60 333 49 381 20 403 31 427 25 480 35V101H0Z',sea)+
    path('M0 65H480V103H0Z',paper)+
    repeat(6,i=>line('M'+((i*47)%106)+' '+(72+i*5)+'h74m30 0h'+(56+i*11)+'m57 0h147',sea,1.6))+
    path('M0 33L38 48 93 51 159 61 174 69H0ZM480 28L444 45 378 54 329 67H480Z')+
    repeat(12,i=>pine(7+i*9,54+(i%4),24-i*.9+(i%4)*5,ink)+pine(385+i*8,56,13+i*2+i%3*3,ink))+
    path('M90 50V29L96 17 103 29V50Z',rust)+line('M92 31H101M91 38H102',paper,3)+
    path('M109 95L139 77H172V89H235V98H0V92Z')+
    '<g transform="translate('+(signed?'45':'0')+' 0)">'+
    path('M175 69L191 81H285L301 68H258V60H209V69Z')+
    path('M203 65V47H273V65Z',rust)+row(209,51,8,paper)+
    path('M214 46V34H222V46H246V38H267V46Z')+row(249,40,2,paper)+
    line('M175 74H297M206 65H269',paper,2)+line('M273 68V21M204 47H280',ink,2)+
    path('M274 23L293 27 274 32Z',rust)+
    line('M180 84H280M159 87H242M184 91H252',sea,1.9)+'</g>'+birds(300,18)
}

function loft(signed){
  const lit=signed?gold:paper
  return path('M0 0H480V100H0Z',ink)+circle(126,24,17,gold)+
    repeat(31,i=>circle(8+(i*59)%462,6+(i*11)%44,i%3===1?1.1:.7,paper))+
    path('M0 81V50L67 65 111 41 176 53 220 36 242 49 275 40 341 66 367 55 409 62 480 41V100H0Z',sea)+
    path('M0 97V78H7V64H38V76H50V66L76 56 102 66V70H129V60H135V68H176V83H209V61H231V66H253V56H286V65H351V76H397V52H440V59H480V100Z',rust)+
    row(60,70,5,lit)+row(405,57,4,lit)+row(274,70,3,lit)+
    line('M300 71L316 16 333 71ZM308 42L328 59H304L322 42H308M316 19V67',paper,1.8)+
    circle(316,16,3.6,rust)+circle(316,16,1.6,gold)+
    repeat(signed?4:2,i=>{
      const r=11+i*8
      return line('M'+(316-r)+' 8q-7 8 0 17M'+(316+r)+' 8q7 8 0 17',i%2?gold:paper,1.6)
    })+path('M0 100V86H25V80H84V91H101V77L132 70 172 77V85H199V78H264V68H286V62H345V69H370V88H419V77H445V64H454V72H480V104Z')+
    row(127,81,4,lit)+row(292,71,7,lit)+row(435,83,4,lit)+
    line('M66 75V42M53 45H79M420 80V31M415 34H424M176 56V31M156 34H188M170 27V41',paper)+
    line('M0 45Q46 60 66 45Q150 78 176 35M349 39Q386 54 420 35Q463 51 480 40',paper,1)
}

export function printCard(index,signed=false){
  const plate=index%3
  return '<svg viewBox="0 0 480 100" class="reliefPrint" aria-hidden="true" focusable="false">'+
    path('M0 0H480V100H0Z',paper)+circle(plate===1?228:374,35,27,gold)+
    [highStreet,ferry,loft][plate](signed)+'</svg>'
}
