import {stationStyle} from './station-styles.js'
import {add,at,bounds,hits,normal,rect} from './geo.js'
import {T} from './mesh.js'

const ink=0x111e32,black=0x171e22,red=0xd12c32,cream=0xf4edd7,white=0xf5f7f2
const brass=0xbb8e49,steel=0x889698,smoke=0x34454e,amber=0xf6bd2d,stone=0xafa99b

export function entranceStyle(s){
  if(s.style==='brick'||s.style==='tile')return 'arcade'
  if(s.style==='palace'||s.style==='deco')return 'lantern'
  if(s.style==='glass'||s.style==='steel')return 'pavilion'
  return s.year<1930?'lantern':'vault'
}

// Local x follows the first descent. z=0 is the open lane, z=2 the
// returning flight. The same four protective edges apply to every era.
export function buildEntrance(kit,q,u){
  const {tile,s,m,n}=kit,y=s.ground,v=normal(u)
  const hole={p:q(4,1),u,w:8,d:4}
  if(hits(tile.box,bounds(rect(hole.p,u,8,4))))tile.cutouts.push(hole)
  if(!tile.owns(s.entry))return
  const type=entranceStyle(s),{words,metro}=stationStyle(tile,s.town||s.id,s.entry)
  const iron=type==='lantern'?0x123d34:type==='arcade'?0x212831:type==='pavilion'?0x35454c:0x193247
  const trim=type==='lantern'||type==='arcade'?brass:steel
  const bright=type==='pavilion'?0xf0faff:0xffe5ac
  const line=kit.style.colour
  const point=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,d,t,c,tex=T.metal,batch=m)=>batch.box(q(x,z),y+h,w,t,d,c,tex,u,true)
  const face=(x,z,h,w,d,text,c=ink,colour=white,metro='text',axis=v,side=1)=>{
    const style={ink:colour,glow:true,metro}
    if(metro==='name')style.routes=s.lines.slice(0,3).map(l=>[l.ref,l.colour])
    tile.label(q(x,z),axis,y+h,w,d,text,c,side,style,true)
  }
  const b={...kit,q,u,v,y,type,iron,trim,bright,line,point,box,face,words}
  for(const z of [-1,3])tile.solid(q(0,z),q(8,z),y-.24,1.4,null,.146)
  tile.solid(q(8,-1),q(8,3),y-.24,1.4,null,.146)
  tile.solid(q(0,1),q(0,3),y-.24,2.56,null,.14)
  threshold(b)
  for(const z of [-1,3])guard(b,z)
  box(8,1,-.28,.23,4.18,1.34,iron,T.wallTile)
  box(8,1,1.06,.29,4.21,.093,trim)
  if(metro)metro(b,glazed=>bays(b,glazed))
  else if(type==='lantern')lantern(b)
  else if(type==='arcade')arcade(b)
  else if(type==='pavilion')pavilion(b)
  else vault(b)
  directory(b)
  if(type==='lantern'){
    for(const z of [-1,3])tile.lights.push({kind:'strip',metro:true,p:q(0,z),y:y+3.51,ink:bright})
  }else{
    // Fit the lights to the soffit. Orient them along the open stair.
    for(const x of [1.05,5.08])kit.light(q(x,0),u,y+2.84,1.55)
  }
}

function threshold({q,y,m,n,u,v,box,point,iron,trim,line}){
  // Flush granite sill, grated channel, then a band of tactile studs.
  box(-.625,0,-.12,1.25,1.98,.14,0x99968b,T.slab)
  box(-.092,0,.02,.184,1.85,.018,black,T.drain)
  for(let i=-9;i<=9;i++)box(-.092,i*.09,.038,.157,.015,.006,steel,T.metal,n)
  for(let j=-1;j<=1;j++){
    box(-.55,j*.55,.021,.54,.537,.018,amber,T.enamel)
    for(let k=0;k<6;k++)for(let i=0;i<5;i++)
      n.flat(q(-.775+k*.09,j*.55+(i-2)*.1),u,y+.041,.052,.056,0xc18426,T.mark)
  }
  // The return divider continues down between the actual flights.
  box(3,1,.009,6,.155,.98,iron,T.wallTile)
  box(3,1,.99,6.05,.214,.105,trim)
  for(const z of [-.884,1.116,2.884]){
    box(3,z,-.44,5.9,.045,.36,line,T.wallTile)
    box(3,z,-.081,5.9,.052,.04,cream,T.ceramic,n)
  }
  for(const side of [-1,1]){
    const z=side*.8
    m.beam(point(-.44,z,.91),point(0,z,.91),.041,trim,T.metal,8)
    n.beam(point(-.44,z,.91),point(-.5,z,.83),.041,trim,T.metal,8)
    n.beam(point(-.5,z,.83),point(-.5,z,.19),.041,trim,T.metal,8)
    m.box(q(-.5,z),y+.04,.138,.16,.15,iron,T.metal,v)
  }
}

function guard({q,y,u,m,n,tile,box,type,iron,trim,line},z){
  const historic=type==='arcade'||type==='lantern',side=z===3?1:-1
  const h=type==='arcade'?.71:.27
  box(4,z,-.3,8.22,.24,h+.3,historic?stone:smoke,historic?T.dressedStone:T.slab)
  box(4,z,h-.06,8.25,.3,.09,historic?cream:steel,T.dressedStone)
  box(4,z,1.033,8.17,.102,.081,iron)
  box(4,z,1.109,8.22,.119,.028,trim)
  for(let j=0;j<=8;j++){
    m.box(q(j,z),y+h,.059,1.07-h,.08,iron,T.metal,u)
    if(j===8)break
    if(historic){
      for(let i=1;i<=5;i++)box(j+i/6,z,h,.027,.042,1.05-h,iron,T.metal,n)
      if(type==='lantern')box(j+.5,z,.883,.97,.053,.031,iron,T.metal,n)
    }else{
      tile.glass?.wall(q(j+.031,z),q(j+.969,z),y+.29,.739,0x75a7b2,T.stairGlass)
      box(j+.5,z,.904,.935,.022,.05,line,T.enamel,n)
      for(const x of [j+.108,j+.892])box(x,z+side*.015,.298,.08,.082,.124,steel,T.metal,n)
    }
  }
}

// Projecting station identification. A real open ring and enamel name bar
// stay readable in silhouette from both directions along the pavement.
function roundel(b,x,z,h,r,axis,caption=b.words.metro){
  const {q,y,m,n}=b,p=q(x,z),v=normal(axis)
  const arc=(i,radius,depth)=>at(add(add(p,axis,radius*Math.cos(i)),v,depth),y+h+radius*Math.sin(i))
  for(let j=0;j<32;j++){
    const a=j*Math.PI/16,e=(j+1)*Math.PI/16
    for(const t of [-.048,.048])
      m.quad(arc(a,r,t),arc(e,r,t),arc(e,r*.67,t),arc(a,r*.67,t),red,T.display)
    for(const k of [r*.67,r])
      m.quad(arc(a,k,-.048),arc(e,k,-.048),arc(e,k,.048),arc(a,k,.048),0x941f2b,T.enamel)
  }
  m.box(p,y+h-r*.28,r*2.41,r*.56,.142,ink,T.enamel,axis,true)
  for(const sign of [-1,1]){
    const t=add(p,v,sign*.073)
    b.tile.label(t,axis,y+h-r*.248,r*2.28,r*.496,caption,ink,sign,{ink:white,glow:true,metro:'badge'})
    n.box(p,y+h+sign*r*.269-.006,r*2.4,.012,.149,steel,T.metal,axis)
  }
}

function directory(b){
  const {box,q,y,m,n,v,face,iron,trim,s,type,bright,words}=b
  const classic=type==='lantern'||type==='arcade'
  const c=classic?cream:0xe7ebec
  // The street-side equipment case fills the blind return bay. A concise
  // line diagram uses actual adjacent stops, including terminal bars.
  box(.005,2,-.22,.234,1.94,2.54,iron,T.enamel)
  box(-.118,2,.14,.03,1.6,.35,black,T.louver,n)
  box(-.144,2,1.94,.082,1.66,.19,trim)
  face(-.187,2,1.947,1.63,.175,words.info,ink)
  box(-.136,2,.61,.063,1.63,1.32,c,T.solid)
  const rows=Math.min(s.platforms.length,3),sz=rows===3?.81:1
  for(const [i,deck] of s.platforms.slice(0,rows).entries()){
    const h=1.69-i*(1.23/rows),colour=parseInt(deck.line.colour.slice(1),16)
    face(-.174,2,h,1.51,.197*sz,deck.line.name||deck.line.ref,colour)
    box(-.177,2,h-.109,.012,1.42,.026,colour,T.solid,n)
    for(const side of [-1,0,1]){
      const z=2+side*.524,name=side===0?s.name:deck.next?.[side===1?1:0]
      m.beam(at(q(-.17,z),y+h-.096),at(q(-.205,z),y+h-.096),.049,ink,T.metal,10,.049,true)
      if(name)face(-.182,z,h-.228*sz,.495,.085*sz,name,c,ink)
    }
  }
  if(rows===1){
    // Any rail service names come from this station rather than a city-wide poster.
    face(-.18,2,1.08,1.38,.147,words.trains,ink)
    face(-.18,2,.866,1.32,.123,words.opened(s.year),c,ink)
  }
  box(-.14,2,.61,.097,1.72,.046,trim,T.metal,n)
  for(const z of [1.168,2.832])box(-.146,z,.61,.084,.052,1.52,trim,T.metal,n)
  box(-.146,2,2.14,.21,1.77,.063,iron)
  box(-.224,2,2.115,.04,1.62,.035,bright,T.light,n)
  // One high-contrast station name with the service numbers integrated.
  box(-.13,1,2.29,.264,4.18,.734,iron,T.enamel)
  face(-.267,1,2.35,4.04,.61,s.name,ink,white,'name')
  box(-.14,1,2.29,.28,4.19,.046,classic?brass:b.line,T.enamel)
  for(const z of [-.915,1,2.915])m.box(q(-.008,z),y,.178,2.35,.178,iron,T.metal,v)
  // A down arrow centred on the open lane can be seen from the top step.
  box(-.041,0,2.105,.12,1.62,.187,black)
  face(-.105,0,2.112,1.56,.17,words.entrance,amber,black)
  n.box(q(-.18,0),y+2.258,1.72,.032,.068,bright,T.light,v)
}


// The fascia is carried by the posts. Alternate bays get a high glass
// windbreak with an enamel safety stripe and a continuous rain channel.
function bays(b,glazed){
  const {q,u,y,m,n,tile,box,iron,trim,line,face,s}=b
  for(const side of [-1,1]){
    const z=1+side*2
    for(const x of [0,2,4,6,8]){
      box(x,z,.18,.133,.163,2.86,iron)
      box(x,z,.03,.238,.225,.48,iron,T.enamel)
      for(const h of [.49,1.17,2.73])box(x,z,h,.194,.185,.045,trim,T.metal,n)
      if(x===8)continue
      if(glazed||x>3){
        tile.glass?.wall(q(x+.062,z),q(x+1.938,z),y+1.131,1.64,0x77a9be,T.stairGlass)
        box(x+1,z,1.457,1.89,.016,.045,line,T.enamel,n)
        box(x+1,z,1.53,1.89,.016,.013,white,T.mark,n)
      }
      // Struts take the load at the shoulders of the canopy.
      if(!glazed)for(const dir of [-1,1]){
        const start=x+1+dir
        n.beam(b.point(start,z,2.38),b.point(start-dir*.46,z,2.83),.047,iron,T.metal,6)
      }
    }
    box(4,z,2.796,8.42,.24,.206,iron)
    box(4,z,2.975,8.42,.267,.042,trim)
    box(4,z,2.862,8.44,.252,.065,line,T.enamel)
    // Street-facing name only on the two inner bays.
    box(4,z+side*.108,2.337,3.99,.112,.491,iron,T.enamel)
    face(4,z+side*.168,2.365,3.83,.43,s.name,ink,white,'text',u,side)
    m.beam(b.point(8,z-side*.124,.14),b.point(8,z-side*.124,2.91),.052,iron,T.metal,8)
  }
  box(8,1,2.806,.164,4,.205,iron)
  tile.glass?.wall(q(8,-.92),q(8,2.92),y+1.15,1.66,0xa4c9ce,T.stairGlass)
  for(const z of [0,1,2])box(8,z,1.1,.093,.084,1.76,iron)
}

function vault(b){
  const {box,point,tile,iron,bright,n,m,v}=b
  bays(b,false)
  // Laminated barrel roof with a projecting brow. Each transverse frame
  // is a closed, extruded arch with a soffit and a narrow light reveal.
  const arc=(x,i,dr=0)=>{
    const a=i*Math.PI/16
    return point(x<0?x-.63*Math.sin(a):x,1+(2.12+dr)*Math.cos(a),2.974+(1.182+dr)*Math.sin(a))
  }
  for(const x of [-.29,2,4,6,8]){
    const w=x<0?.178:.106
    for(let i=0;i<16;i++){
      const j=i+1,base=x<0?-.165:-.087
      for(const t of [x-w/2,x+w/2]){
        m.quad(arc(t,i,base),arc(t,j,base),arc(t,j,.052),arc(t,i,.052),iron,T.metal)
        if(x<0)n.quad(arc(t-.005,i,-.115),arc(t-.005,j,-.115),
          arc(t-.005,j,-.087),arc(t-.005,i,-.087),bright,T.light)
      }
      for(const k of [base,.052])m.quad(arc(x-w/2,i,k),arc(x-w/2,j,k),
        arc(x+w/2,j,k),arc(x+w/2,i,k),k===base?black:steel,T.metal)
    }
  }
  for(let i=0;i<16;i++){
    const j=i+1
    tile.glass?.quad(arc(-.29,i),arc(8,i),arc(8,j),arc(-.29,j),0x548cae,T.stairGlass,8,.34)
    if(!(i%2)&&i)m.beam(arc(-.29,i),arc(8,i),.035,iron,T.metal,6)
    if(i<2||i>=14)n.quad(arc(-.29,i),arc(8,i),arc(8,j),arc(-.29,j),0x336274,T.frosted)
  }
  for(const z of [.73,1.27])box(-.435,z,3,.076,.082,1.04,iron)
  for(const z of [-1,3])n.beam(point(-.32,z,2.9),point(.03,z,2.55),.055,iron,T.metal,6)
  box(-.44,1,3.527,.146,1.61,.085,iron)
  roundel(b,-.54,1,3.52,.526,v)
  for(const z of [.04,1.96]){
    box(4,z,2.966,8.2,.078,.096,iron)
    box(4,z,2.951,8.16,.037,.027,bright,T.light,n)
    for(const x of [0,2,4,6,8])box(x,z,3,.057,.057,.929,iron,T.metal,n)
  }
  // A flag above the far end reads from the opposite footway.
  for(const z of [-1,3]){
    box(7.89,z,2.99,.104,.096,1.42,iron)
    roundel(b,7.89,z,3.96,.448,b.u)
  }
}

function pavilion(b){
  const {box,n,m,point,face,line,bright,trim,iron,v}=b
  bays(b,true)
  // Folded aluminium roof with inset luminous ceiling strips and an
  // independently framed high window above the shorter street elevation.
  box(3.55,1,3.04,9.39,4.55,.196,iron,T.seam)
  box(3.55,1,3.239,9.45,4.61,.082,0xd5d8d7)
  box(3.55,1,3.095,9.422,4.57,.11,line,T.enamel)
  box(3.55,1,3.018,9.35,4.47,.037,steel)
  for(let i=0;i<20;i++)box(3.55,-1.067+i*.217,2.952,9.247,.17,.066,0xd7d3c6,T.louver,n)
  for(const z of [-.61,2.61]){
    box(3.56,z,2.921,9.23,.151,.105,iron)
    box(3.56,z,2.905,9.2,.088,.042,bright,T.light)
    for(const x of [0,4,8])m.beam(point(x,z,2.87),point(x-.72,z,2.97),.065,trim,T.metal,6)
  }
  box(-1.13,1,2.954,.085,4.5,.074,trim)
  for(const z of [-1,3]){
    box(.59,z,2.33,1.14,.163,.484,amber,T.enamel)
    face(.59,z+(z===3?.088:-.088),2.36,1.04,.424,'A1',amber,black,'text',b.u,z===3?1:-1)
  }
  // A blade sign readable down the street without entering the stairs.
  box(.11,-.95,3.3,.14,.146,1.634,iron)
  box(.11,-.95,3.75,.29,.28,.08,trim)
  roundel(b,.11,-.95,4.4,.547,b.u)
  box(-.36,2.51,3.27,.107,.11,.52,iron)
  box(-.36,2.51,3.57,.357,1.03,.81,line,T.enamel)
  face(-.543,2.51,3.605,.93,.716,'M',line,white,'badge',v)
}

function lantern(b){
  const {box,q,y,point,iron,trim,bright,m,n,v,u}=b
  // Open ironwork surrounds a single stair. The two fluted standards
  // carry both the entrance transom and the milk-glass globe lamps.
  for(const z of [-1,3]){
    for(const [h,len,r,r2,c] of [[0,.46,.153,.133,iron],[.46,.15,.173,.083,trim],[.61,2.56,.093,.064,iron],
      [3.17,.14,.097,.216,trim],[3.31,.28,.197,.298,bright],[3.59,.18,.298,.247,bright],
      [3.77,.13,.263,.089,iron],[3.9,.17,.067,.014,trim]]){
      m.pole(q(0,z),y+h,len,r,c,c===bright?T.light:T.metal,10,r2)
    }
    for(const h of [.74,1.17,2.19,2.91,3.08])n.pole(q(0,z),y+h,.055,.122,brass,T.brass,10)
    for(const x of [2,4,6,8]){
      m.pole(q(x,z),y+.21,1,.081,iron,T.metal,7)
      n.pole(q(x,z),y+1.21,.11,.086,trim,T.brass,7,.016)
    }
    for(let i=0;i<4;i++){
      const x=i*2+.998
      for(const dir of [-1,1])for(const k of [0,1]){
        const p=t=>point(x+dir*(.82-.82*Math.sin(t*.785)),z,.996-.448*Math.cos(t*.785))
        n.beam(p(k),p(k+1),.027,iron,T.metal,5)
      }
    }
  }
  for(let j=0;j<12;j++){
    const p=i=>point(-.117,1-2*Math.cos(i*Math.PI/12),3.05+.882*Math.sin(i*Math.PI/12))
    m.beam(p(j),p(j+1),.051,iron,T.metal,7)
    if(j%2)n.beam(point(-.1,1,3),p(j),.023,trim,T.metal,5)
  }
  box(-.12,1,3.022,.263,4.21,.076,trim,T.brass)
  roundel(b,-.25,1,3.495,.443,v)
  for(const z of [-1,3]){
    const side=z===3?1:-1
    box(3,z,.466,1.83,.13,.558,iron,T.enamel)
    b.face(3,z+side*.069,.504,1.735,.46,b.s.name,0x15352d,cream,'text',u,side)
  }
}

function arcade(b){
  const {box,q,y,point,u,v,face,m,n,iron,trim,s}=b
  const tile=s.style==='tile'?0x752722:0x28534a
  // Glazed ceramic piers, coursed limestone coping and steel sash bays.
  box(4,1,2.992,8.35,4.41,.54,tile,T.wallTile)
  for(const [h,w,t,c] of [[2.96,.23,.095,cream],[3.444,.24,.078,stone],[3.535,.31,.146,cream],
    [3.68,.16,.083,iron]])box(4,1,h,8.25+w,4.25+w,t,c,T.dressedStone)
  box(4,1,3.754,7.75,3.77,.075,black,T.tarRoof)
  for(const z of [-1,3]){
    const side=z===3?1:-1
    box(4,z,.687,8.02,.198,.27,tile,T.wallTile)
    for(const x of [0,2.65,5.35,8]){
      box(x,z,0,.35,.318,3.15,tile,T.wallTile)
      for(const h of [.12,.947,2.82])box(x,z,h,.437,.39,.136,stone,T.dressedStone)
    }
    for(const x of [1.325,4,6.675]){
      b.tile.glass?.wall(q(x-1.149,z),q(x+1.149,z),y+1.11,1.896,0x91b5b4,T.stairGlass)
      for(let i=-2;i<=2;i++)box(x+i*.39,z,1.12,.047,.056,1.866,iron,T.metal,n)
      for(const h of [1.19,2.42,2.9])box(x,z,h,2.35,.093,.056,iron)
    }
    box(4,z+side*.151,2.29,3.46,.124,.646,ink,T.enamel)
    face(4,z+side*.217,2.341,3.28,.538,s.name.toUpperCase(),ink,cream,'text',u,side)
    for(const h of [2.294,2.906])box(4,z+side*.21,h,3.49,.055,.031,trim,T.brass,n)
    for(const x of [0,8])n.beam(point(x,z-side*.183,.01),point(x,z-side*.183,2.95),.042,iron,T.metal,7)
  }
  box(8,1,1.139,.23,4,1.9,tile,T.wallTile)
  box(8,1,2.32,.265,3.97,.121,cream,T.dressedStone)
  box(.015,1,3.52,.39,2.2,.486,tile,T.wallTile)
  box(.015,1,3.98,.47,2.32,.124,cream,T.dressedStone)
  roundel(b,-.346,1,3.6,.522,v)
  for(const z of [-1,3]){
    box(1.33,z,3.73,.109,.12,.757,iron)
    roundel(b,1.33,z,4.27,.395,u)
  }
  for(const x of [1.482,4.152,6.74])box(x,1,2.895,.126,3.91,.135,iron)
  m.box(q(6,2),y+2.793,1.63,.036,.142,cream,T.light,u)
}
