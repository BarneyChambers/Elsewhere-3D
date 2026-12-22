import {add,at,basis,normal,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {matLength,matWidth,spans} from './prayer-halls.js'
import {templeVault} from './temple-vaults.js'

const gold=0xe0a54d,bronze=0x956337,blue=0x214e83,aqua=0x348b86,teal=0x164c49
const oak=0x9e5834,walnut=0x502e24,clay=0xb14e39,cream=0xf3deaf,ivory=0xfaf1d8

// The opening, extruded intrados and the two faces share the same arc.
// Spring from the capitals on each side, well clear of the player's head.
function arch({m,pt,bar},x,z,r,peak,style){
  const horseshoe=style==='square-minaret',pointed=style==='friday'
  const n=m.coarse?10:20,angle=horseshoe?1.892:Math.PI*.5
  const edge=(i,side,h)=>{
    const t=i/n*2-1,a=Math.abs(t)
    const dx=pointed?t*(2-a):Math.sin(angle*t)
    const height=pointed?1-a*(.68+.32*a):(Math.cos(angle*t)-Math.cos(angle))/(1-Math.cos(angle))
    return [x+r*dx,z+side,2.966+(peak-2.966)*height+h]
  }
  const block=horseshoe?clay:pointed?aqua:cream
  for(let i=0;i<n;i++){
    const quad=(a,b,c,d,tint)=>m.quad(pt(...a),pt(...b),pt(...c),pt(...d),tint,T.slab)
    const c=i%2?block:ivory
    for(const s of [-1,1]){
      const z=s*.141
      quad(edge(i,z,0),edge(i+1,z,0),edge(i+1,z,.295),edge(i,z,.295),c)
      if(!m.coarse)bar(edge(i,z+s*.016,.009),edge(i+1,z+s*.016,.009),.032,gold,T.brass)
    }
    for(const h of [0,.295])quad(edge(i,-.141,h),edge(i+1,-.141,h),edge(i+1,.141,h),edge(i,.141,h),c)
  }
}

function dome(k,r,d,top,church){
  const {m,bar,pt,box}=k
  const n=m.coarse?12:24,fill=church?blue:teal,trim=church?gold:aqua
  const rx=church?d*.864:r*.918,rz=church?d*.864:d
  const rim=top-(church?2.143:1.772)
  // Painted pendentives take the corners of the rectangular bay into a
  // circular drum. Facets and gilded ribs converge at its crown.
  const circle=(i,scale,y)=>{
    const a=i*TAU/n
    return [Math.sin(a)*scale*rx,Math.cos(a)*scale*rz,y]
  }
  const corner=i=>{
    const a=i*TAU/n,s=Math.sin(a),c=Math.cos(a),f=Math.max(Math.abs(s),Math.abs(c))
    return pt(s*r/f,c*d/f,church?rim-.117:rim-.412)
  }
  const bands=[[1,rim-.05],[church?.996:.967,rim+(church?.743:.287)],[.859,rim+(church?1.172:.802)],[.644,top-.409],[.357,top-.109],[.127,top-.033]]
  for(let i=0;i<n;i++){
    const p=(j,b)=>pt(...circle(j,...bands[b]))
    m.quad(corner(i),corner(i+1),p(i+1,0),p(i,0),i%2?cream:ivory,T.plaster)
    for(let j=1;j<bands.length;j++){
      const c=j===1&&church?i%2?blue:0x385f94:j===1?trim:i%2?fill:church?0x2e5689:0x519e9a
      m.quad(p(i,j-1),p(i+1,j-1),p(i+1,j),p(i,j),c,T.plaster)
      if(!m.coarse&&i%2===0)bar(circle(i,...bands[j-1]),circle(i,...bands[j]),.044,gold,T.brass)
    }
    if(church){
      // A fluted drum and gold-edged clerestory beneath the smaller dome.
      bar(circle(i,1,rim+.678),circle(i+1,1,rim+.678),.053,gold,T.brass)
      if(i%2===1){
        const pane=(a,h)=>pt(...circle(i+a,.944,rim+h))
        m.quad(pane(.196,.112),pane(.804,.112),pane(.804,.451),pane(.196,.451),cream,T.light)
        m.tri(pane(.196,.451),pane(.804,.451),pane(.5,.582),cream,T.light)
      }
    }else if(!m.coarse){
      const a=circle(i+.5,.826,rim+.69)
      const star=(x,y)=>pt(a[0]+.116*x*Math.cos(i*TAU/n),a[1]-.116*x*Math.sin(i*TAU/n),a[2]+.161*y)
      m.quad(star(0,-1),star(1,0),star(0,1),star(-1,0),gold,T.light)
    }
    bar(circle(i,1,rim-.067),circle(i+1,1,rim-.067),.083,gold,T.brass)
    m.tri(p(i,5),p(i+1,5),pt(0,0,top),cream,T.light)
  }
  for(const s of [-1,1]){
    box(s*r,0,rim-.586,.154,d*2,.22,trim,T.enamel)
    box(0,s*d,rim-.586,r*2,.166,.22,trim,T.enamel)
  }
}

function lights(k,r,h,top,church){
  const {m,bar,pt}=k
  const n=church?10:16
  const edge=(i,height)=>[r*Math.sin(i*TAU/n),r*Math.cos(i*TAU/n),height]
  for(let i=0;i<n;i++){
    const rail=(a,b,size)=>bar(edge(i,a),edge(i+1,b),size,gold,T.brass)
    rail(h,h,.047)
    if(!m.coarse)rail(h+.173,h+.173,.03)
    if(i%(church?2:4)===0)bar(edge(i,h),[0,0,top-.536],.018,bronze,T.metal)
    const bulb=(a,b,R,end,c,t)=>m.beam(pt(...edge(i,h+a)),pt(...edge(i,h+b)),R,c,t,6,end,true)
    if(church){
      if(!m.coarse)rail(h+.161,h,.021)
      bulb(.016,.236,.074,.122,gold,T.brass)
      bulb(.236,.46,.054,.054,ivory,T.solid)
      bulb(.46,.603,.053,.009,cream,T.light)
    }else{
      bulb(-.092,.187,.061,.039,bronze,T.brass)
      bulb(-.361,-.092,.073,.148,cream,T.light)
      bulb(-.445,-.363,.016,.081,gold,T.brass)
    }
  }
  bar([0,0,church?h-.162:top-.596],[0,0,top],.039,gold,T.metal)
}

function starPanel({m,pt,bar},z){
  // An eight-point geometric tile above the prayer niche, hung from
  // the rear arch inside the existing balustrade.
  const h=3.647
  const vertex=(i,r,depth=0)=>{
    const a=i*TAU/16
    return [Math.sin(a)*r,z+depth,h+Math.cos(a)*r]
  }
  m.beam(pt(0,z-.042,h),pt(0,z+.042,h),.678,teal,T.enamel,16,.678,true)
  for(let i=0;i<16;i++){
    const a=vertex(i,.636,-.059),b=vertex(i+1,.636,-.059)
    bar(a,b,.024,gold,T.brass)
    if(i%2===0){
      const panel=(a,r)=>pt(...vertex(a,r,-.073))
      m.quad(panel(i,.141),panel(i-.866,.331),panel(i,.561),panel(i+.866,.331),i%4?gold:cream,T.ceramic)
    }
  }
  m.beam(pt(0,z-.097,h),pt(0,z-.053,h),.123,aqua,T.enamel,8,.189,true)
  for(const s of [-1,1])bar([s*.403,z,h+.491],[s*.403,z+.301,h+.511],.041,bronze,T.metal)
}

function domedHall(k,venue,r,d,top){
  const {box,bar}=k,church=venue==='onion'
  const x=church?4.998:r
  dome(k,r,d,top,church)
  for(const s of [-1,1]){
    arch(k,0,s*d,x,top-2.174,venue)
    for(const t of [-1,1]){
      box(s*x,t*d,2.948,.378,.383,top-4.993,cream,T.ashlar)
      if(!church)box(s*x,t*d,3.714,.439,.421,.17,aqua,T.azulejo)
    }
  }
  if(church){
    // A suspended cross and narrow painted fascias over the central doors.
    box(0,d-.242,2.44,.119,.083,1.58,gold,T.brass)
    box(0,d-.252,3.39,.929,.103,.109,gold,T.brass)
    bar([0,d-.242,3.98],[0,d-.19,top-2.123],.024,gold,T.brass)
    lights(k,.836,4.271,top,true)
  }else{
    starPanel(k,d-.295)
    lights(k,Math.min(2.454,d*.792),3.843,top,false)
  }
}

function arcade(k,r,d,top){
  const {box,bar,m,q,y}=k
  // Three bays, transverse striped arches and a coffered cedar ceiling.
  const w=r/3
  for(const s of [-1,1]){
    for(const i of [-2,0,2])arch(k,i*w,d*s,w,top-1.366,'square-minaret')
    for(const i of [-3,-1,1,3]){
      const x=i*w
      box(x,d*s,2.969,.355,.35,top-3.226,cream,T.plaster)
      box(x,d*s,3.133,.389,.39,.197,teal,T.azulejo)
      box(x,0,top-.736,.274,d*2,.409,walnut)
      bar([x,d*s,4.721],[x,d*s*.621,top-.66],.092,oak)
    }
  }
  for(const i of [-2,0,2]){
    const x=i*w
    for(let j=0;j<4;j++){
      const z=d*(j*.5-.75)
      box(x,z,top-.196,w*2,d*.498,.153,oak,T.boards)
      box(x,z,top-.259,w*1.757,d*.377,.068,teal,T.azulejo)
      box(x,z,top-.318,w*1.532,d*.307,.093,walnut,T.woodwork)
      box(x,z-d*.25,top-.524,w*2,.187,.376,walnut)
    }
    const p=q(x,0)
    m.pole(p,y+3.978,top-4.291,.027,bronze,T.metal,6)
    m.pole(p,y+3.772,.218,.276,gold,T.brass,8,.042)
    m.pole(p,y+3.241,.53,.219,cream,T.light,8,.261)
    m.pole(p,y+3.063,.189,.058,gold,T.brass,8,.256)
    if(!m.coarse)for(let j=0;j<8;j++){
      const v=j*TAU/8,a=Math.sin(v),b=Math.cos(v)
      bar([x+a*.225,b*.225,3.216],[x+a*.26,b*.26,3.777],.024,bronze,T.brass)
    }
  }
}

function folded({m,pt,bar,box},r,d,top){
  // Asymmetrical concrete blades with narrow amber light slots at each
  // return. The open span leaves the fan of seats free of central posts.
  const at=(i,s,h=0)=>{
    const x=r*(i/6-1),z=s*d
    return [x,z,top-.09-(i%2?.121:1.273)-Math.abs(x)*.037-.192*s+h]
  }
  for(let i=0;i<12;i++){
    m.quad(pt(...at(i,-1)),pt(...at(i+1,-1)),pt(...at(i+1,1)),pt(...at(i,1)),i%2?0xa19783:ivory,T.precast,1,3)
    bar(at(i,-1,-.059),at(i,1,-.059),.083,i%2?oak:0x807769,T.concrete)
    if(i%2)bar(at(i,-1,-.165),at(i,1,-.165),.041,0xffce91,T.light)
    for(const s of [-1,1])bar(at(i,s,-.053),at(i+1,s,-.053),.087,walnut)
  }
  for(const s of [-1,1]){
    box(s*r,0,top-1.873,.179,d*2,.482,ivory,T.precast)
    box(s*1.972,d-.11,3.162,2.537,.444,.167,walnut)
    for(let i=0;i<6;i++){
      const x=s*(1.063+i*.372),h=4.113-i*.128,b=2.227+i*.124
      box(x,d-.36,b,.192,.193,h-b,i%2?oak:walnut,T.boards)
      box(x,d-.36,h-.04,.206,.203,.054,gold,T.brass)
    }
  }
  const z=d-.461
  box(0,z,2.262,.139,.159,2.518,0x964c29,T.metal)
  box(0,z,3.734,1.645,.162,.122,0x964c29,T.metal)
  box(0,z-.084,2.289,.052,.024,2.45,cream,T.light)
  box(0,z-.087,3.769,1.594,.023,.051,cream,T.light)
  bar([0,z,4.721],[0,z,top-1.193],.021,bronze,T.metal)
}

function floor({m,u,y},room){
  const {venue,runner}=room
  const diagonal=add(u.map(v=>v*Math.SQRT1_2),normal(u),Math.SQRT1_2)
  if(runner){
    const {p,length}=runner,q=basis(p,u),church=venue==='onion'
    const material=church?T.cloth:T.terrazzo
    m.flat(p,u,y+.013,1.907,length,church?gold:teal,material)
    m.flat(p,u,y+.016,1.779,length-.046,church?blue:0x57544f,material)
    for(const s of [-1,1]){
      m.flat(q(s*.708,0),u,y+.02,church?.068:.03,length-.082,church?cream:gold,material)
      if(!m.coarse)for(let z=.45-length*.5;z<length*.5-.192;z+=church?.548:1.467){
        m.flat(q(s*.708,z),diagonal,y+.022,.185,.185,gold,material)
        if(church)m.flat(q(s*.708,z),diagonal,y+.024,.119,.119,blue,material)
      }
    }
    return
  }
  const square=venue==='square-minaret',mosque=venue==='friday'||square
  for(const p of room.mats){
    const q=basis(p,u)
    if(mosque){
      m.flat(p,u,y+.012,matWidth,matLength,square?0x782f29:teal,T.cloth)
      m.flat(q(0,.657),u,y+.015,matWidth,.077,square?cream:gold,T.cloth)
      m.flat(q(0,-.738),u,y+.015,matWidth,.063,square?gold:aqua,T.cloth)
      if(m.coarse)continue
      const peak=(x,z,h)=>at(q(x,z),y+h)
      for(const s of [-1,1]){
        m.quad(peak(0,.525,.021),peak(.49*s,.242,.021),peak(.49*s,.159,.021),peak(0,.424,.021),square?gold:aqua,T.cloth)
        m.flat(q(s*.468,-.245),u,y+.022,.039,.912,square?gold:aqua,T.cloth)
      }
    }else if(venue==='pagoda'){
      m.flat(p,u,y+.012,1.036,.935,walnut,T.cloth)
      m.flat(p,u,y+.017,.962,.866,0xd1a568,T.knit)
      m.box(p,y+.018,.659,.071,.513,0x8e3729,T.cloth,u)
      m.flat(p,u,y+.09,.559,.418,0xb75231,T.cloth)
    }else{
      m.flat(p,u,y+.013,.921,.844,bronze,T.slab)
      m.flat(p,diagonal,y+.016,.583,.583,cream,T.slab)
      m.flat(p,u,y+.018,.356,.356,clay,T.ceramic)
    }
  }
}

export function prayerVault(k,room,top){
  const {venue,gallery:g}=room,{r,d}=spans(g),{box}=k
  const temple=venue==='pagoda'||venue==='carved-temple'
  const wood=venue==='pagoda'||venue==='folded'||venue==='square-minaret'
  const edge=wood?walnut:temple?0xbd7e52:cream
  const frieze=venue==='onion'?blue:venue==='folded'?oak:temple?clay:teal
  for(const s of [-1,1]){
    box(0,s*(d+.244),2.917,g.w,.348,.235,edge,wood?T.wood:T.slab)
    box(s*(r+.224),0,2.917,.346,g.d+.396,.235,edge,wood?T.wood:T.slab)
    box(0,s*(d+.217),3.146,g.w,.228,.238,frieze,wood?T.wood:T.azulejo)
    box(0,s*(d+.167),3.078,g.w,.296,.057,gold,T.brass)
  }
  floor(k,room)
  if(temple)templeVault(k,room,r,d,top)
  else if(venue==='folded')folded(k,r,d,top)
  else if(venue==='square-minaret')arcade(k,r,d,top)
  else domedHall(k,venue,r,d,top)
}
