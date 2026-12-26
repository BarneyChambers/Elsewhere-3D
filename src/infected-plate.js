import {designs,uniformPatterns} from './infected-designs.js'

const dye=n=>'#'+n.toString(16).padStart(6,'0')
const round=n=>Math.round(n*10)/10
const ink='#282b2c',chalk='#fff1c8'
const shape=(d,paint,line=ink,w=1.6)=>`<path d="${d}" fill="${paint}" stroke="${line}" stroke-width="${w}"/>`
const line=(d,c,w)=>shape(d,'none',c,w)
const brass='#e9b964'
const wings=()=>shape('M50 26l9 1 3 -3 3 3 9 -1 -5 5 -7 2 -7 -2Z',brass,ink,1)

// Enlarge the specialist's emblem or carried object to remain legible
// when the journal uses its narrow two-selector layout.
function insignia(id){
  switch(id){
    case 'MED-10':return wings()+shape('M75 96h14v14H75Z',chalk,ink,1)+line('M82 99v8M78 103h8','#be4932',3)
    case 'GAR-10':return '<g transform="rotate(-9 94 115)">'+shape('M82 101h24v30H82Z','#643723')+
      shape('M85 104h18v24H85Z',chalk,ink,1)+shape('M89 99h10v7H89Z','#aeb5ab',ink,1)+
      line('M88 112h11M88 117h8M88 122h11',ink,1.5)+'</g>'
    case 'TRN-10':return '<circle cx="46" cy="102" r="7" stroke="'+ink+'" fill="'+brass+'"/>'+
      '<circle cx="46" cy="102" r="5" fill="'+chalk+'"/>'+line('M46 98v4l3 1',ink,1.5)
    case 'SEA-10':return line('M86 107q0 -18 12 0',brass,2)+shape('M83 107l9 -5 9 5 -2 18H85Z','#cb9142')+
      shape('M87 110h10l-1 11h-8Z',chalk,ink,1)+line('M92 110v11',brass,2)
    case 'AGR-10':return shape('M74 99q0 -10 13 -9 -2 15 -13 9Z',brass,ink,1)+line('M82 94l-10 8',ink,1)+
      shape('M27 117l7 -11 12 4 -2 17 -17 1Z',chalk,ink,1)+shape('M23 114l19 1 3 16H22Z','#98603c')+
      line('M24 118l17 1M25 122l17 1',brass,1)
    case 'RNG-10':return shape('M77 108l9 -13 8 13Z','#284c57')+line('M79 106l7 -10 6 10',chalk,2)+
      line('M99 128l13 -54',ink,11)+line('M99 128l13 -54','#bc904e',7)+line('M107 78l9 2M97 120l8 2',ink,3)
    case 'STG-10':return line('M51 81l-6 20 -8 -19',brass,1.8)+
      '<circle cx="88" cy="116" r="15" stroke="'+brass+'" stroke-width="2" fill="'+ink+'"/>'+
      line('M88 116v-9M88 116l8 5M88 116l-8 5','#b9b7a4',3)
    case 'PST-10':return wings()+shape('M74 110l29 -2 3 20 -32 2Z','#345776')+
      shape('M74 110l29 -2 -3 9 -22 2Z','#597f93')+shape('M85 116h7v7h-7Z',brass,ink,1)
    default:return ''
  }
}

// Front elevation of a typical uniform, independent of what an individual
// actually wore. Reuse the crowd's millimetre-scale cap and chest fittings.
// This is a paper diagram, with no captured face or live renderer resources.
export function uniformPlate(id){
  const design=designs.find(row=>row.id===id)
  const [cloth,legs,accent,bits]=design.palette
  const top=dye(cloth),bottom=dye(legs),trim=dye(accent)
  const has=key=>!!(bits&1<<uniformPatterns.indexOf(key))
  let back='',hat='',kit=''
  const box=(x,y,w,h,color,angle=0,r=1)=>{
    const transform='translate('+round(62+x*.217)+' '+round(y)+') rotate('+round(-angle*180/Math.PI)+')'
    return `<rect transform="${transform}" x="${round(-w*.1085)}" y="${round(-h*.1085)}" width="${round(w*.217)}" height="${round(h*.217)}" rx="${r}" fill="${dye(color)}" stroke="${ink}" stroke-width=".65"/>`
  }
  const crown=(x,y,z,w,h,d,c)=>{
    const x1=round(62+.217*(x-w*.5)),x2=round(62+.217*(x+w*.5))
    const base=round(47-.217*(y-h*.5)),t=round(base-h*.217)
    const peak=design.head==='master'||design.head==='peaked'||design.head==='captain'
    const outline=peak?['M',x1,base,'l',-5,-15,'Q',62,t-9,x2+5,base-15,'l',-5,15,'Z']:
      ['M',x1,base,'Q',x1,t,62,t,'T',x2,base,'Z']
    const gleam=['M',x1+5,base-7,'Q',x1+7,t+5,57,t+4]
    hat+=shape(outline.join(' '),dye(c))+line(gleam.join(' '),'#fff3ce88',2)
  }
  const brim=(x,y,z,w,h,d,c)=>{
    if(design.head==='phones'||design.head==='muffs'){
      hat+=line('M42 49V40C42 13 82 13 82 40V49',ink,4)
    }else if(z< -40)back+=box(x,47-y*.217,w,h,c,0,8)
    else hat+=box(x,47-y*.217,w,Math.max(11,h),c,0,2)
  }
  const detail=(x,y,z,w,h,d,c,a)=>{
    const mark=box(x,47-y*.217,w,h,c,a)
    if(z< -40)back+=mark
    else hat+=mark
  }
  design.draw(crown,brim,detail,(x,y,z,w,h,d,c,a)=>{kit+=box(x,137-y*64,w,h,c,a)})
  if(design.head==='specs')hat+=line('M48 45h10v6H48zM66 45h10v6H66z',ink,1)

  let clothMarks=''
  if(has('quilt')||has('check'))clothMarks+=line(has('quilt')?
    'M30 117l27 -27M39 128l38 -38M62 128l29 -29M86 128l8 -8M30 100l28 28M43 90l38 38M67 90l27 27':
    'M30 99h64M30 111h64M30 123h64M39 90v38M51 90v38M73 90v38M85 90v38','#171e2680',1.35)
  if(has('reflect')||has('stripe'))clothMarks+=line('M29 114h66M11 111l17 3M96 114l17 -3',trim,has('reflect')?8:3)
  if(has('piping'))clothMarks+=line('M30 90l15 -6M94 90l-15 -6M28 97l2 31M96 97l-2 31',trim,2)
  if(has('bib'))clothMarks+=shape('M39 96h46l5 36H34Z',bottom)
  if(has('coat')||has('vest'))clothMarks+=shape('M45 76l-9 10 6 3 -5 4 25 28 -13 -40ZM79 76l9 10 -6 3 5 4 -25 28 13 -40Z',top,ink,1.3)
  if(has('buttons'))for(const x of [53,71])for(const y of [108,118,128])clothMarks+=`<circle cx="${x}" cy="${y}" r="1.6" fill="${trim}"/>`
  if(has('belt'))clothMarks+=shape('M28 123h68v8H28Z',ink)+shape('M56 123h12v8H56Z',trim)
  if(has('braces')||has('harness'))clothMarks+=line('M36 82L43 129M88 82L81 129',trim,6)
  if(design.motif===1)clothMarks+=shape('M59 87h6l2 29 -5 7 -5 -7Z',trim)
  if(design.motif===2||design.carry==='mail')clothMarks+=line('M31 85l59 42',bottom,8)+line('M31 85l59 42',trim,1)
  if(design.chest==='racing')clothMarks+=line('M15 95l26 -8M109 95l-26 -8',chalk,7)+
    line('M17 95l4 -1M25 92l4 -1M33 90l4 -1M107 95l-4 -1M99 92l-4 -1M91 90l-4 -1',ink,3)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 124 144" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
    <path d="M1 2H123V142H1Z" fill="#fbe6b6" stroke="#a17d50"/>
    ${line('M9 14V9h7M108 9h7v5M9 130v5h7M108 135h7v-5M8 47H116M8 73H116M62 12V134','#ab825e80',1)}
    ${shape('M6 132l6 -38q1 -8 12 -12l26 -9h24l26 9q11 4 12 12l6 38Z',top)}
    ${shape('M25 91l8 41h-9ZM99 91l-8 41h9ZM62 89l4 43h-4Z','#14233066','none')}
    ${line('M13 107l3 -14q1 -4 9 -7l12 -4M109 117l3 11','#fff2cf7a',2)}
    ${clothMarks}
    ${shape('M51 58h22v16l-11 15 -11 -15Z','#a68b67')}
    ${shape('M48 72l14 17 -12 3 -9 -13ZM76 72l-14 17 12 3 9 -13Z',top)}
    ${back}
    ${shape('M44 43Q44 26 62 26T80 43l-2 14 -6 10 -10 5 -10 -5 -6 -10Z','#d3b487')}
    ${shape('M62 28q16 1 16 16l-2 13 -6 9 -8 4v-9l5 -6 -5 -10Z','#ad8c67','none')}
    ${line('M48 45h8M68 45h8M59 56l5 1M58 62h8','#664936',1.5)}
    ${hat}${kit}${insignia(id)}</svg>`
}
