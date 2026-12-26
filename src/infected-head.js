import {panel as M,ring,v} from './infected-form.js'
import {infectedFemale} from './infected-identity.js'

// Centre, eye line, depth and the scale of the three facial axes. Features
// are tied to the same reference as eyewear, headwear and the head joint.
export const heads=[
  [0,1640,-12,.98,.99,1],[4,1443,-45,.931,.918,.958],
  [0,1643,1,1.044,1.034,1.048],[-2,1680,4,1.012,1.02,.996]
]

// Cross sections from chin to crown. The seven front depths on each
// line model the planes of the nose, orbit, cheek and temple. The
// back of the skull closes against the nape at the bottom.
const planes=[
  //  y, w, back, centreline to ear, light
  [-105,21, 38, 75,74,72,69,65,61, 54,.67],
  [ -98,39,-11, 90,89,87,80,73,57, 38,.931],
  [ -89,53,-41, 94,93,90,85,75,53, 24,1.06],
  [ -81,61,-56, 91,91,89,82,70,46, 15,.86],
  [ -75,64,-68, 97,96,93,85,69,47,  8,.714],
  [ -68,66,-73, 88,88,88,83,67,44,  5,.52],
  [ -61,68,-76, 98,97,94,85,67,45,  2,.749],
  [ -55,68,-84, 98,97,92,84,66,46, -1,1.02],
  [ -49,69,-91, 96,99,98,83,68,48, -2,.932],
  [ -44,71,-98,114,112,99,84,71,51,-2,.794],
  [ -38,73,-102,124,118,101,85,74,54,-1,1.027],
  [ -32,75,-104,123,113,96,87,78,59, 0,1.103],
  [ -22,77,-108,115,100,91,89,81,63, 0,1.065],
  [ -13,78,-109,110, 95,85,83,77,64, 0,.853],
  [  -7,78,-110,106, 92,81,78,74,62, 0,.732],
  [   1,78,-111,101, 91,80,75,71,61, 0,.719],
  [   9,77,-112, 99, 93,87,83,78,63, 0,.885],
  [  17,77,-112,101,101,99,98,88,66, 0,1.091],
  [  24,78,-112,100, 98,96,92,83,67, 0,1.06],
  [  43,80,-109, 98, 97,94,88,79,64, 0,1.025],
  [  66,78,-102, 89, 88,85,80,73,57,-2,1.021],
  [  87,68, -89, 73, 72,70,64,58,43,-4,1.006],
  [ 104,53, -71, 48, 47,46,41,37,29,-7,.941],
  [ 115,26, -41, 16, 16,15,13,11, 3,-9,.906]
]
const xAt=[0,.121,.247,.427,.635,.837,1,.914,.712,.391,0]
const zAt=[0,.426,.752,.945,1]
const outline=[0,1,2,3,4,5,6,7,8,9,10]
const half=[0,2,4,6,8,10]
const profile=[0,4,6,10]
const near=planes.map((_,i)=>i)
const medium=[0,2,5,7,10,13,15,17,19,21,23]
const distant=[1,7,11,17,20,23]

// Project the large facial marks onto the actual loft once at mesh creation.
// The distant skull omits the whole eye ring, so using the close mesh's
// eyelid coordinates would bury the eyes in the plane below the brow.
function contour(b,start,end,x,y){
  let z=-Infinity
  for(let i=start;i<end;i+=3){
    const a=b.points[b.triangles[i]],c=b.points[b.triangles[i+1]],d=b.points[b.triangles[i+2]]
    if(y<Math.min(a.y,c.y,d.y)||y>Math.max(a.y,c.y,d.y))continue
    const bx=c.x-a.x,by=c.y-a.y,dx=d.x-a.x,dy=d.y-a.y
    const det=bx*dy-by*dx
    if(Math.abs(det)<1e-6)continue
    const s=((x-a.x)*dy-(y-a.y)*dx)/det,t=((y-a.y)*bx-(x-a.x)*by)/det
    if(s>=0&&t>=0&&s+t<=1)z=Math.max(z,a.z+s*(c.z-a.z)+t*(d.z-a.z))
  }
  return z
}

export function portrait(b,relaxed=false,covered=false){
  const [x0,y0,z0,xs,ys,zs]=heads[b.model],bone=b.bone('Head')
  const point=(x,y,z)=>v(x0+x*xs,y0+y*ys,z0+z*zs)
  const pin=(x,y,z,part,shade=1,tag)=>{
    const mobile=tag==='jaw'||(!tag&&y<-63&&z>22)
    const open=mobile?Math.min(1,Math.max(0,z-14)/53)*Math.min(1,Math.max(.33,(-y-61)/9)):0
    const jawArc=tag==='jaw'?Math.max(.034,1-(Math.abs(x)/29)**2.64):open
    const fall=relaxed?0:jawArc*[10,9,9,11][b.model]
    const p=point(x-fall*.107,y-fall,z-fall*.398)
    const uvY=(y-fall)*.01-(tag==='eye'?8:mobile?4:0)
    // Separate the skull from its crown in the same UV range. A bare
    // cropped head can shed its loose locks without shrinking the skull.
    const lane=tag==='lock'?8:part===M.hair?13.35:y>24&&part===M.skin?11.4:0
    return b.pin(p,bone,part,shade,x*.01+lane,uvY,z*.01)
  }
  const draw=(part,shade,xyz,n=v(0,0,1),tag)=>{
    const ids=xyz.map(([x,y,z,q=1])=>pin(x,y,z,part,shade*q,tag))
    b.fan(ids,n.normalize())
  }
  const levels=b.close?near:b.far?distant:medium
  const section=b.close?outline:b.far?profile:half
  const path=[...section,...section.slice(1,-1).reverse().map(i=>-i)]
  const female=infectedFemale(b.model)
  const jaw=[.976,.911,1.031,.893][b.model]
  const torn=b.model%2?1:-1
  const rows=levels.map(i=>{
    const [y,w,back,...depth]=planes[i]
    const waste=relaxed?0:Math.max(0,1-Math.abs(y+53)/33)
    const width=w*(y<0?1+(jaw-1)*Math.min(1,-y/64):1)-5.5*waste
    return path.map(j=>{
      const k=Math.abs(j),x=Math.sign(j)*xAt[k]*width
      const z=k<=6?depth[k]:depth[6]+(back-depth[6])*zAt[k-6]
      const hollow=y<0&&y>-66&&k>=4&&k<=5?.856:1
      const value=k>5?.935:k===5?.5*(.918+depth[7]*hollow):depth[7]*hollow*(k===0?1.02:1)
      const dy=(k===3||k===4)&&Math.abs(y)<31?Math.sign(j)*(b.model%2?-2.1:1.7):0
      const skew=(1-Math.min(1,Math.abs(y+34)/41))*Math.max(0,1-k/5)
      const shift=[-.88,.84,1.4,-.7][b.model]
      const cheek=k===4||k===5?waste*(Math.sign(j)===torn?1:.62):0
      // Only two six-sided rings remain on the distant hair cap. Keep
      // the skull inside their sloping temples without moving the brows.
      if(b.far&&y>=17&&z< -25)return pin(x,y,z*.727,M.skin,value)
      if(b.far&&y>=66)return pin(x*.803,y,z*.839,M.skin,value)
      return pin(x+skew*shift,y+dy,z+skew*1.1-6*cheek,M.skin,Math.max(.46,value*(1-.38*cheek)))
    })
  })
  const start=b.triangles.length
  b.loft(rows)
  const end=b.triangles.length
  const surface=(x,y,lift)=>[x,y,(contour(b,start,end,x0+x*xs,y0+y*ys)-z0)/zs+lift]
  // A skull cap enters the temple under the crown. All four recessions
  // and sideburns stay inside work caps, but read on bare heads.
  const hair=b.close?[
    [0,1,.804],[.081,1.023,1.033],[.334,1.038,1],[.56,1.042,1.048],
    [.787,.947,1],[.934,.724,.95],[1,.359,1.034]
  ]:b.far?[[0,1.037,.9],[1,.642,1.06]]:[[0,1,.841],[.598,1.097,1.031],[1,.555,1.084]]
  // The hairline steps back at the temples, with individual interruptions
  // at the crown and an uneven nape. Keep the top above the cranium.
  const fringe=[
    [1,-4,2,-11,6,-4,-8,7,-12,1],
    [-7,1,-11,2,-12,-7,3,-4,-12,1],
    [8,4,-12,8,-7,-3,-12,2,-7,-4],
    [-4,-12,5,-6,-4,-3,-8,5,-4,3]
  ][b.model]
  b.loft(hair.map(([t,span,shade])=>ring(b.count(20,10,6),(s,c,k)=>{
    const front=Math.max(c,0),back=Math.max(-c,0)
    const breakUp=fringe[Math.round(k*(b.close?1:b.far?3.333:2))%10]
    const line=front**.55*[63,57,66,58][b.model]-back**.47*(female?85:61)+
      Math.sin(k*2.766+7*s+b.model*1.726)*4+front*s*7+.57*breakUp
    const lift=Math.max(0,t-.607)*2.4
    const y=line*(1-t)+(127+2.7*Math.sin(k*1.427))*t
    const cover=span*(1-.216*front*front*Math.max(0,t-.321))
    // The broader ten-sided cap needs the extra width at the temples,
    // but its centre at the nape should follow the close silhouette.
    const nape=b.close||b.far?117:117-5*back**4
    const z=-6+cover*c*(c>0?108:nape)
    const side=s*cover*(85+Math.sin(1.781*k)*2.147+(female?10*(1-t)*(1-front):0))
    return pin(side+(b.model===1?-10:4)*lift,y,z,M.hair,shade*(k%2?.909:1))
  })),2)
  // Only ten triangles remain in the distant body budget. Keep the
  // asymmetrical sockets, pale corneas and a dark open jaw at that range.
  if(b.far){
    if(relaxed)return
    for(const s of [-1,1]){
      const sag=s===torn?-3:2
      const layer=(part,shade,lift,points)=>draw(part,shade,
        points.map(([x,y])=>surface(s*x,y+sag,lift)),v(s*.34,0,1),part===M.eye?'eye':'upper')
      layer(M.line,.46,6,[[15,8],[47,15],[48,-12],[19,-16]])
      layer(M.eye,1.15,12,[[20,0],[45,6],[37,-8]])
    }
    const lip=lower=>[-27,0,27].map(x=>{
      const y=(lower?-92+Math.abs(x)*.65:-55-Math.abs(x)*.29)+torn*x*.14
      const k=pin(...surface(x,y,4),M.line,.68,'upper')
      b.normals[k].set(x*.021,0,1).normalize()
      return k
    })
    b.join(lip(false),lip(true),true)
    return
  }
  if(b.close&&!covered){
    // Separate folded locks grow out of the crown and drape over one
    // temple. A work cap tucks them in as one group in both passes.
    const locks=[
      [[27,104,58],[9,125,51],[-44,103,83],[-59,36,91],23],
      [[4,107,49],[-34,121,70],[-55,91,78],[-68,42,78],18],
      [[16,105,52],[-8,108,73],[-29,88,91],[-44,53,95],15],
      [[-30,93,53],[-71,95,59],[-88,53,71],[-118,-8,37],28],
      [[-55,72,38],[-92,63,35],[-94,29,47],[-102,-49,17],17],
      [[-56,78,33],[-81,53,5],[-82,32,12],[-110,-7,-10],12],
      [[29,90,61],[31,108,52],[65,78,69],[83,8,52],21],
      [[40,85,49],[71,96,63],[86,57,69],[112,5,38],27],
      [[50,82,34],[76,67,29],[95,42,33],[105,-48,21],21],
      [[-45,86,0],[-69,85,-36],[-84,48,-48],[-105,-26,-65],14],
      [[41,77,-11],[62,77,-28],[91,42,-33],[111,-21,-51],16],
      [[51,67,-29],[73,63,-68],[83,26,-64],[71,-72,-71],16],
      [[-37,68,-56],[-57,71,-93],[-65,11,-87],[-69,-75,-64],13],
      [[22,116,49],[-20,131,54],[-43,88,92],[-47,41,94],13],
      [[-5,121,41],[-51,123,42],[-54,78,94],[-52,61,96],8],
      [[-27,112,32],[-61,107,43],[-86,66,72],[-118,16,47],20],
      [[28,112,36],[51,117,44],[74,78,59],[95,39,48],13],
      [[34,111,-1],[62,115,37],[76,87,58],[102,48,43],19],
      [[50,92,55],[63,106,75],[76,71,72],[77,17,62],8],
      [[11,108,74],[10,112,77],[-12,94,101],[-28,57,95],9],
      [[-28,66,-65],[-49,73,-96],[-71,22,-86],[-97,-26,-41],17],
      [[16,108,-54],[39,101,-80],[42,61,-108],[79,-18,-104],17],
      [[-39,119,24],[-36,135,-9],[-58,112,-69],[-62,51,-97],19],
      [[18,99,69],[26,103,81],[39,81,91],[57,42,84],10],
      [[16,114,71],[19,112,85],[23,91,96],[11,54,97],4],
      [[-6,125,41],[-29,119,81],[-56,74,88],[-73,16,63],7]
    ]
    for(const [i,[a,k,c,d,w]] of locks.entries()){
      if(b.model===2&&i%2||b.model===1&&i>=10&&i<16)continue
      const ridged=i<10||i===15||i===17
      const angle=Math.atan2(c[0],c[2])*(ridged?.634:1)
      const sx=Math.cos(angle),sz=-Math.sin(angle)
      const lift=b.model===2?.48:b.model===3?.749:1
      let previous
      for(const [index,p] of [a,k,c,d].entries()){
        const section=index===3?[0]:ridged?[-1,0,1]:[-1,1]
        const line=section.map(offset=>{
          const size=w*(index===0?.511:index===2?.698:1)*offset
          const ridge=ridged&&!offset&&index!==3?6.7:0
          // Bury the root in the crown. Keep the ridge attached to
          // its dome, so a temple lock cannot float free in profile.
          const tuck=index===0?.65:index===1?.84:.94
          const x=p[0]*tuck+size*sx-ridge*sz
          const y=index===3?c[1]+lift*(p[1]-c[1]):index===0?Math.min(p[1],108):Math.min(p[1],124)
          const z=p[2]*tuck+size*sz+ridge*sx
          const j=pin(x,y+size*.169,z,M.hair,.903+.1*offset+.072*Math.sin(i),'lock')
          b.normals[j].set(x+offset*31*sx,y+11,z+offset*31*sz).normalize()
          return j
        })
        if(index===3){
          for(let k=1;k<previous.length;k++)b.triangles.push(previous[k-1],previous[k],line[0])
        }else if(previous)b.join(previous,line,true)
        previous=line
      }
    }
  }

  for(const side of [-1,1]){
    const face=(zone,q,xyz,n=v(.346*side,0,1))=>draw(zone,q,xyz.map(([x,y,z,a])=>[x*side,y,z,a]),n)
    const sag=side*[1.48,-1.17,-2.2,1.96][b.model]
    const eye=(zone,q,xyz)=>draw(zone,q,xyz.map(([x,y,z])=>[x*side,y+sag,z]),v(.346*side,0,1),
      [M.line,M.eye,M.iris].includes(zone)?'eye':'upper')
    if(!relaxed&&!b.close){
      const hollow=[[14,3],[29,9],[46,11],[50,-4],[41,-13],[25,-15]]
      draw(M.line,.62,hollow.map(([x,y])=>surface(side*x,y+sag,3.2)),v(side*.34,0,1),'upper')
      if(side===torn){
        // A ragged, tapering crease continues down one wasted cheek.
        const seam=(d,part,q)=>[[32,-11,1],[36,-27,3],[34,-32,6],[34,-42,4],[28,-58,.7]].map(([x,y,w])=>{
          const k=pin(...surface(side*(x+d*w),y,2.5),part,q,'upper')
          b.normals[k].set(side*.42,0,1).normalize()
          return k
        })
        b.join(seam(0,M.line,.73),seam(1,M.line,.9),true)
        b.join(seam(1,M.skin,.46),seam(2,M.skin,.93),true)
      }
    }
    if(!b.close)eye(M.line,relaxed?1:.59,[[17,1,87],[26,6,89],[39,5,86],[52,-3,78],[41,-6,81],[28,-6,85]])
    eye(M.eye,relaxed?1:1.15,[[20,.3,89],[28,4.3,90],[38,3.5,88],[48,-2.1,81],[40,-4.5,84],[29,-4.7,88]])
    if(!b.close)continue
    // The cloudy cornea, iris and pupil are lit geometry under an actual
    // upper lid. Never add light, regardless of time of day or weather.
    const eyeX=[32,32,31,32][b.model]+.53*side
    const iris=(r,q,shade)=>eye(M.iris,shade,ring(7,(s,c)=>[eyeX+r*s,c*r*.773-.216,91.4-r*s*.222+q]))
    iris(5.17,0,relaxed?1:1.12)
    iris(2.28,.693,.49)
    const ridge=(panel,shade,slope)=>slope.map(([x,y,z])=>{
      const j=pin(x*side,y+sag,z,panel,shade,'upper')
      b.normals[j].set(x*side*.012,.197,1).normalize()
      return j
    })
    // The close brow and cheek follow the same printed skin surface
    // as the fitted face. Only the lids need a separate moving edge.
    b.join(ridge(M.skin,.822,[[18,1,89],[26,5.1,91],[38,4.4,89],[50,-2,81]]),
      ridge(M.skin,.712,[[14,11,96],[26,8.7,94],[38,8,89],[55,8,79]]),true)
    b.join(ridge(M.skin,.781,[[18,0,89],[29,-5,88],[41,-4.7,85],[50,-3,81]]),
      ridge(M.skin,.829,[[21,-8,89],[31,-11,86],[41,-9,84],[48,-7,81]]),true)
    face(M.line,.973,[[4,-44,118],[9,-41,120],[14,-42,115],[16,-44,109],[11,-46,114]])
    face(M.skin,.878,[[13,-41,112],[17,-37,108],[20,-37,104],[19,-44,103],[15,-46,106]])
    // A swept helix encloses the lower concha. Carry the root through
    // the side of the skull and roll the lobe forwards at the bottom.
    const rim=[[13,5],[10,-11],[-3,-18],[-19,-15],[-33,-10],[-45,-3],
      [-46,7],[-32,11],[-17,9],[-4,14]]
    let earlier
    for(const [radius,x,shade] of [[.876,71,.719],[1,89,.964],[.786,94,1.086],[.489,85,.709]]){
      const row=rim.map(([y,z],i)=>{
        const d=-2+(z+2)*radius,h=-17+(y+17)*radius
        const pt=point(side*(x-.137*d+.114*h),h+sag,d)
        const j=b.pin(pt,bone,M.ear,shade,i*.1,radius,side)
        b.normals[j].set(side,(y+17)*.017,z*.019).normalize()
        return j
      })
      if(earlier)b.join(earlier,row)
      earlier=row
    }
    b.fan(earlier)
    const lock=b.model===1?37:b.model===3?19:0
    face(M.hair,.929,[[74,6,41],[76,32,49],[83,52,23],[84,-7,13],[79,-24-lock,23]])
    face(M.hair,1.13,[[80,16,27],[82,38,32],[86,39,11],[85,0,20],[82,-13-lock,24]])
    if(female){
      b.loft([[-89,56,4,7],[-68,67,12,21],[-27,79,8,20],[13,82,11,21],[58,76,9,19]]
        .map(([y,x,w,d])=>ring(5,(s,c)=>pin(side*(x+s*w),y+6*c,-44+d*c,M.hair,.99-.146*s))))
    }
  }
  if(relaxed){
    draw(M.lip,1,[[-26,-62,93],[0,-60,100],[26,-62,93],[0,-67,99]])
    return
  }
  // A recessed, gently curved gum line keeps the upper and lower rows
  // together even when viewed from below. Only the lower arc follows
  // the moving jaw. Teeth share the curve and root into the shadow.
  const curve=x=>101.5-x*x*.0149
  const edge=(x,lower)=>-66.35+(lower?-9.05:8.85)*Math.sqrt(Math.max(0,1-(x/29)**2))+torn*x*.072
  const row=(lower,pigment,shade,dy,dz)=>Array.from({length:b.close?9:5},(_,i)=>{
    const x=(i/(b.close?8:4)-.5)*58
    const k=pin(x,edge(x,lower)+dy,curve(x)+dz,pigment,shade,lower?'jaw':'upper')
    b.normals[k].set(x*.024,lower?.17:-.12,1).normalize()
    return k
  })
  b.join(row(false,M.line,.86,0,-.7),row(true,M.line,.78,0,-.7),true)
  for(const lower of [false,true]){
    if(lower&&!b.close)break
    const color=lower?.779:.594
    if(b.close)b.join(row(lower,M.lip,color,lower?-3.7:3.5,0),row(lower,M.lip,color,0,.53),true)
    for(let i=-3;i<4;i++){
      if(i===torn*(b.model<2?1:2))continue
      const x=i*6.823+(lower?-.5:.45)
      const height=(lower?4.63:5.94)+.819*Math.sin(i*3.072+b.model+2)-(i===-2?.91:0)
      const length=height*(1-.23*(i/3)**2)
      const tooth=[[-3.43,0],[3.43,0],[3.12,1],[-2.94,1]].map(([u,t])=>{
        const a=x+u,y=edge(a,lower)+(lower?1:-1)*(.65+length*t)
        const j=pin(a,y,curve(a)+.611+t*.845,M.tooth,(lower?.748:.767)-.069*Math.abs(i)+.104*t,lower?'jaw':'upper')
        b.normals[j].set(a*.024,.081,1).normalize()
        return j
      })
      b.fan(tooth)
    }
  }

}
