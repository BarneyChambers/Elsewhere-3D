import {Form,mix,ring,signed} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {panelPoint} from './stitch.js'
import {printPanel} from './fabric.js'

// Increments on the soft vest's half width and depth. The lower band
// closes around the abdomen. Above it, turn each edge into the armhole.
const courses=[
  [23,-1,-4,.58],[30,3,1,1.09],[59,4,3,1],
  [99,4,5,.6],[105,5,6,.8],[133,6,7,.75],
  [139,5,4,1.04],[144,4,3,.68],[179,12,9,.93],
  [247,22,16,1],[278,25,18,1],[309,27,19,1],[343,24,17,.97],
  [378,16,10,1],[408,-13,-1,.98],[417,-28,-6,.72],[422,-35,-10,.52]
]

// Spread the waist bend below the carrier and carry the entire bib
// across the sternum. A short change of weight behind each rectangular
// patch skews the fastening, particularly when a rifle is shouldered.
function vertex(b,x,y,z,c,light=1){
  const i=b.add('Spine02',c,x,y,z,light)
  if(y>=1090&&y<1405){
    const joint=y<1166?b.bone('Spine02','Spine01',(y-1090)/76):
      b.bone('Spine01','Spine',(y-1166)/239)
    for(let k=0;k<4;k++)b.rig[4*i+k]=joint[k]
  }
  return i
}

// Padded binding over each shoulder. Front and rear webbing share the
// same support curve, so equipping a pack before the vest also fits.
const support=[
  [106,1319,128],[108,1362,148],[111,1392,145],[115,1421,126],
  [119,1451,83],[123,1466,37],[125,1468,-40],[123,1456,-88],
  [118,1423,-122],[114,1382,-146],[110,1320,-138]
]
function shoulder(b,c,s){
  const rows=support.map(([x,y,z],k)=>{
    const a=support[k-1]||support[k],d=support[k+1]||support[k]
    const angle=Math.atan2(d[1]-a[1],a[2]-d[2])
    return ring(8,(u,h)=>{
      const depth=signed(h,.67)*11
      const i=vertex(b,s*(x+35*signed(u,.48)),y+depth*Math.cos(angle),
        z+depth*Math.sin(angle),c,.89+.17*h-.24*u**6)
      printPanel(b,i,'jersey',.5+.12*u,.05+.034*k)
      return i
    })
  })
  Form.prototype.loft.call(b,rows,0)
}

// Seat the badges and the three horizontal webbing loops on the actual
// carrier. The lighter identification strip has its own folded binding.
function bib(b,grid,c){
  const dark=tint(c,.62),trim=tint(c,1.12),stripe=0xe0ddcf
  let last
  for(const [y,depth,col] of [[1185,1,dark],[1192,6,dark],[1202,6,dark],
    [1206,10,trim],[1217,10,trim],[1221,6,dark],[1228,6,dark],[1232,10,trim],
    [1243,10,trim],[1247,6,dark],[1254,6,dark],[1258,10,trim],[1269,10,trim],
    [1273,6,dark],[1283,6,dark],[1289,8,stripe],[1326,8,stripe],[1331,6,dark],
    [1342,6,dark],[1348,1,dark]]){
    const row=[-1,-.94,-.81,-.4,0,.4,.81,.94,1].map(t=>{
      const edge=Math.abs(t)
      const color=edge>.81?dark:col
      const j=panelPoint(b,grid,0,.5+t*(.139-.021*limit((y-1300)/48)),
        y+4*t*t,color,mix(depth,1.6,edge**14))
      b.paint(color,edge===.94?1.26:edge===1?.73:1)
      if(col!==stripe)printPanel(b,j,'jersey',.5+.27*t,.23+(1348-y)*.0012)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

export function softVest(b,c){
  const [w,y,d]=b.armour
  const rows=courses.map(([dy,dw,dd,light])=>ring(16,(x,z)=>{
    const t=signed(x,.58)
    const j=vertex(b,(w+dw)*t,y+dy,(d+dd)*signed(z,.53),c,light*(1-.15*t**8))
    printPanel(b,j,'jersey',.5+.411*t,.14+(422-dy)*.0011)
    return j
  }))
  Form.prototype.loft.call(b,rows)
  const grid=[rows.map(row=>row.slice(12).concat(row.slice(0,5)))]
  grid.stations=courses.map(([dy])=>y+dy)
  bib(b,grid,c)
  for(const s of [-1,1])shoulder(b,tint(c,.73),s)
}

// Return a point on the vest for every course of the load harness.
// Keep the lower strap close as it turns from flat to edge-on, and
// clear the loop fastenings where the contact patch crosses the bib.
export function overVest(b,s,back,y,t,u,turn,lift,c){
  if(y>=1353){
    let k=2
    if(back)k=8
    else while(k<5&&support[k][1]<y)k++
    const a=support[k-1],d=support[k]
    const along=(y-a[1])/(d[1]-a[1])
    const x=mix(a[0],d[0],along),z=mix(a[2],d[2],along)
    const angle=(back?-1:1)*Math.PI*.5*limit((1469-y)/87)
    const extra=14+lift
    return vertex(b,s*(x+t*21),y+extra*Math.cos(angle),z+extra*Math.sin(angle),c)
  }
  const [w,hem,d]=b.armour
  const h=y+t*turn
  let r=1
  while(r<courses.length-1&&hem+courses[r][0]<h)r++
  const a=courses[r-1],q=courses[r]
  const f=limit((h-hem-a[0])/(q[0]-a[0]))
  const width=w+mix(a[1],q[1],f),depth=d+mix(a[2],q[2],f)
  if(y>=1180){
    const ease=limit((1353-y)/173)
    const x=108+23*ease**2+21*t
    const z=depth+lift-3-12*ease**2-13*limit(t)
    return vertex(b,s*x,h,z,c)
  }
  const p=limit((u-.25)/.25)
  const theta=Math.PI*(back?u:.195+.305*p+.05*t*(1-limit((1182-y)/72)))
  const x=(width+lift)*signed(Math.sin(theta),.58)
  const z=(depth+lift)*signed(Math.cos(theta),.53)
  return vertex(b,s*x,h,back?-z:z,c)
}
