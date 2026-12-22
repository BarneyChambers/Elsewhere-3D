import {T} from './surfaces.js'

// One baked draw for the foot, enamel hood, luminous diffuser, wire guard
// and folding bail. Keep the light source inside the glass on every floor.
const bulb=.259

export function buildLantern(m){
  const p=[0,0],iron=0x283636,paint=0x28746c,brass=0xd89b49
  m.pole(p,0,.036,.177,iron,T.metal,16)
  m.pole(p,.036,.079,.169,paint,T.enamel,16,.151)
  m.pole(p,.108,.022,.159,brass,T.brass,16)
  m.pole(p,.13,.258,.111,0xffe6a9,T.light,16,.126)
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,x=Math.cos(angle),z=Math.sin(angle)
    m.beam([x*.138,.117,z*.138],[x*.148,.403,z*.148],.007,iron,T.metal)
  }
  for(const y of [.162,.338,.378])m.pole(p,y,.009,.134,brass,T.brass,16)
  m.pole(p,.388,.023,.174,iron,T.metal,16)
  m.pole(p,.409,.051,.171,paint,T.enamel,16,.085)
  m.pole(p,.46,.022,.08,brass,T.brass,12)
  m.pole(p,.48,.012,.067,iron,T.metal,12)
  for(const s of [-1,1]){
    m.beam([s*.13,.398,0],[s*.193,.398,0],.023,brass,T.brass,8,.021,true)
    m.beam([s*.179,.4,0],[s*.176,.515,0],.009,iron,T.metal)
    m.beam([s*.176,.515,0],[s*.084,.615,0],.009,iron,T.metal)
  }
  m.beam([-.09,.615,0],[.09,.615,0],.02,0x724429,T.wood,9,.02,true)
  m.beam([0,.072,.149],[0,.072,.185],.03,iron,T.metal,12,.028,true)
  m.beam([0,.072,.185],[0,.072,.19],.018,brass,T.brass,12,.018,true)
}

export function lanternSource(g,b){
  const room=g.space.room(b.p,b.y)
  return {kind:'lantern',p:b.p,y:b.y+bulb,bounds:room?.box,floor:b.y}
}
