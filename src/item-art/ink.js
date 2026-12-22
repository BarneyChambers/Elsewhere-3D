// A 64 unit square shared by cards, pocket cells and the belt. At 32 px
// the outside ink still occupies a full pixel. Keep colour fields large,
// place the warm light at top left and draw small details above the dye.
export const pigments={
  paper:['#fff9dd','#c9ad7c'],cream:['#fff4cb','#e1b575'],ivory:['#fffdf0','#c7c6bb'],
  steel:['#d5e5e4','#667882'],enamel:['#e9f2ec','#9bb5b7'],iron:['#849094','#36444a'],
  ink:['#4e4440','#241e22'],bark:['#926341','#49342a'],cocoa:['#ac7053','#51251d'],
  copper:['#eeaf6e','#975031'],wheat:['#f8d078','#c28237'],gold:['#ffe885','#df8c21'],
  lemon:['#fff896','#f7b229'],orange:['#ffbb55','#df501b'],rust:['#fa8552','#a43920'],
  scarlet:['#ff6956','#b2242d'],wine:['#d34256','#6f1c3c'],berry:['#cf5a88','#6a2254'],
  plum:['#a17db6','#453261'],rose:['#ffb197','#ba5553'],leaf:['#a9d356','#3f7b36'],
  pine:['#659d64','#264b37'],sage:['#b4c28c','#596e45'],lime:['#e5ec76','#82ae38'],
  sea:['#65d1c3','#256773'],sky:['#94ddf2','#3989bf'],navy:['#5881a2','#1e405c'],
  glass:['#c1f3ef','#73aeb6'],linen:['#f3d4af','#b48d68'],leather:['#af8158','#6a392b']
}

const outline='#2c241f'
const high='#fff2c4'
const path=(d,style)=>d?`<path d="${d}" ${style}/>`:''
const stroke=(d,colour,width,opacity=1)=>path(d,`fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}"`)
const etch=d=>stroke(d,outline,1.7,.78)
const shine=d=>stroke(d,high,2.1,.91)
const gradient=(id,[top,bottom])=>`<linearGradient id="${id}" x1="30%" y1="3%" x2="58%" y2="94%">`+
  `<stop stop-color="${top}"/><stop offset=".23" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
const patternInk={
  stripe:[8,8,stroke('M4 0V8',outline,2.25,.45)],
  check:[8,8,stroke('M0 4H8M4 0V8',outline,2.15,.44)],
  tartan:[13,13,stroke('M0 7H13M7 0V13',outline,4,.38)+stroke('M0 2H13M2 0V13',high,1.2,.66)],
  floral:[13,13,path('M6 2Q10 0 9 5Q15 5 9 9Q8 14 5 9Q0 9 4 5Q1 1 6 2',`fill="${high}" opacity=".62"`)],
  woodland:[19,16,path('M1 3Q5 1 7 4T15 4L13 8Q8 10 6 7T1 3M15 11L19 10V15H13Z','fill="#1c2118" opacity=".58"')+
    path('M1 12Q4 9 10 11L8 14H1Z','fill="#fff3c1" opacity=".46"')],
  desert:[18,14,path('M1 2Q4 0 6 3T13 4Q13 7 4 6Z M9 10Q13 6 17 10L14 13H10Z','fill="#8c4b24" opacity=".5"')+
    stroke('M3 10H4M13 3H14M11 9H12',high,2,.8)],
  arctic:[22,16,path('M2 4L8 1L12 3L10 7L6 5L1 8ZM12 10L18 6L21 8L19 14L15 12Z','fill="#e7f6ff" opacity=".75"')+
    stroke('M1 11L7 8L9 10M13 15L18 11','#3f5568',2.4,.65)],
  jungle:[14,20,path('M0 14L2 7L9 2L5 10ZM5 19L9 10L14 7L11 14Z','fill="#142d22" opacity=".58"')+
    stroke('M3 19L6 12L11 6','#e0d56c',2,.56)],
  urban:[16,14,path('M3 1L12 3L6 7H0ZM10 7L14 5L16 11H12ZM2 10H10L5 13Z','fill="#1c2332" opacity=".62"')+
    stroke('M11 13L14 12M9 6L13 4','#e2ddd4',2,.8)],
  digital:[15,14,path('M2 3H9V6H6V9H2ZM11 8H15V12H12Z',`fill="${outline}" opacity=".54"`)+
    path('M7 10H11V13H7ZM12 2H15V5H12Z',`fill="${high}" opacity=".45"`)],
  reflective:[48,23,stroke('M0 12H48',high,5,.84)+stroke('M0 8H48M0 16H48','#ffa629',1.7,.9)],
  graphic:[25,25,path('M12 2L5 15H12L10 23L20 9H13Z',`fill="${high}" opacity=".53"`)],
  insignia:[22,22,path('M6 6L11 4L16 6V12L11 17L6 12Z',`fill="${outline}" opacity=".46"`)+
    stroke('M8 9L11 11L14 9',high,1.8,.8)]
}
function print(pattern){
  if(!pattern||pattern==='plain')return ''
  if(!Object.hasOwn(patternInk,pattern))return ''
  const [width,height,art]=patternInk[pattern]
  return `<pattern id="p" patternUnits="userSpaceOnUse" width="${width}" height="${height}">${art}</pattern>`
}

// Each extra field is [pigment, silhouette, seams, highlight, ink width].
// All paths and colours are local artwork. Only checked dyes from a real
// garment enter the colour fields. No text, remote assets or SVG filters.
export function illustrationSvg(tone,shape,detail='',accent='',fields=[],options={}){
  const ids=new Map(),fills=[]
  function paint(colour){
    if(!ids.has(colour)){
      const palette=Array.isArray(colour)?colour:pigments[colour]
      if(!palette)throw Error('No pigment for '+colour)
      const id='g'+ids.size
      ids.set(colour,id)
      fills.push(gradient(id,palette))
    }
    return 'url(#'+ids.get(colour)+')'
  }
  const base=paint(tone),weave=print(options.pattern)
  const colours=fields.map(([colour,part,seams,lit,width=1.6,scale])=>{
    const field=path(part,`fill="${paint(colour)}" stroke="${outline}" stroke-width="${width}"`)+etch(seams)+shine(lit)
    // Repeat an item's silhouette as the small emblem on its packet.
    return Number.isFinite(scale)?`<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${field}</g>`:field
  }).join('')
  const pose=[]
  if(options.turn)pose.push(`rotate(${options.turn} 32 32)`)
  if(options.aspect)pose.push(`translate(32 0) scale(${options.aspect} 1) translate(-32 0)`)
  const turn=pose.length?` transform="${pose.join(' ')}"`:''
  const box=options.overscan?'-20 -20 104 104':'-2 -2 68 68'
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+box+'">'+
    `<defs>${fills.join('')}<path id="a" d="${shape}"/>${weave}</defs>`+
    `<g stroke-linejoin="round" stroke-linecap="round"${turn}>`+
    '<use href="#a" stroke="#101319" stroke-width="5" opacity=".50" transform="translate(.6 1.2)"/>'+
    '<use href="#a" stroke="#ffeac1" opacity=".7" stroke-width="4.7" fill="none"/>'+
    `<use href="#a" stroke="${outline}" stroke-width="2.25" fill="${base}"/>`+
    (weave?'<use href="#a" fill="url(#p)"/>':'')+
    path(options.shadow,'fill="#28282b" opacity=".83"')+
    etch(detail)+colours+shine(accent)+'</g></svg>'
}

export function illustration(...art){
  const svg=illustrationSvg(...art)
  // CSS url() is unquoted so escape gradient and transform parentheses too.
  const data=encodeURIComponent(svg).replaceAll('(','%28').replaceAll(')','%29').replaceAll("'",'%27')
  return '<i aria-hidden="true" class="painted" style="background-image:url(data:image/svg+xml,'+data+');background-size:contain"></i>'
}

export function garmentStamp(light,dark,shape,detail,accent,pattern,shadow,fields){
  return illustration([light,dark],shape,detail,accent,fields,{pattern,shadow})
}
