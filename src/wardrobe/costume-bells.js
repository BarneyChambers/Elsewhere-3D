import {Form,ring,signed,v} from '../infected-form.js'
import {limit} from './tailor.js'
import {printPanel} from './fabric.js'

const gold=0xe6b048

// Press the beads and folded rim into one shell. Each brass bell and
// sound hole share one rigid attachment, even when the arm swings up.
function chime(b,p,joint,r,angle,flex){
  const x=Math.sin(angle),z=Math.cos(angle)
  const point=(u,y,d,c,light=1)=>{
    const offset=v(x*d+z*u,y,z*d-x*u)
    const i=b.pin(offset.multiplyScalar(r).add(p),joint,0,1,flex,b.offset)
    b.paint(c,light)
    b.metal(i,.43)
    return i
  }
  const n=b.close&&r>17?8:b.count(6,5,4)
  const sections=b.close?[[-.8,.61,.68],[-.16,1,.9],[.14,1.05,1.15],[.73,.71,1]]:
    [[-.76,.67,.72],[0,1,1.09],[.74,.68,.93]]
  const bands=sections.map(([y,w,light])=>ring(n,(u,d)=>point(w*u,y,w*d,gold,light)))
  Form.prototype.loft.call(b,bands,0)
  for(const side of [-1,1]){
    const i=point(0,side,0,gold,side<0?.46:.92)
    b.normals[i].set(0,side,0)
    const row=side<0?bands[0]:bands.at(-1)
    b.fan([i,...row,row[0]])
  }
  if(!b.close)return
  b.fan([[-.15,-.39],[0,-.27],[.15,-.39],[.078,-.71],[0,-.86],[-.078,-.71]].map(([u,y])=>
    point(u,y,Math.sqrt(1-y*y)+.024,0x58351c)),v(x,-.47,z).normalize())
}

export function bell(b,j,x,y,z,r){
  chime(b,b.fit(j,x,y,z),b.skin(j,x,y,z),r*(.57+.43*b.scale),0,b.flex)
}

export function sewnBell(b,tip,r,a){
  const p=b.points[tip].clone()
  p.y-=r*.69*b.scale
  chime(b,p,b.rig.slice(4*tip,4*tip+4),r*(.57+.43*b.scale),a,b.uv[2*tip])
}

// A tapered cloth point sweeps over the crown and folds back down to
// the weight of a bell. Turn the third point towards the brow.
function horn(b,c,s){
  const path=s?[[51,1719,54,83],[77,1773,59,79],[105,1820,59,67],[141,1850,47,51],
    [177,1855,39,38],[208,1838,30,30],[228,1809,21,22],[237,1779,12,13],[238,1760,6,7]]:
    [[-53,1740,63,78],[-61,1806,61,67],[-50,1852,54,57],[-25,1883,40,45],
      [10,1897,31,35],[48,1897,23,27],[78,1884,15,18],[95,1863,8,9]]
  const rows=[]
  for(let i=0;i<path.length;i++){
    if(b.far&&i%2===1&&i!==path.length-1)continue
    const [x,y,w,d]=path[i],a=path[i-1]||path[i],z=path[i+1]||path[i]
    const vx=z[0]-a[0],vy=z[1]-a[1],l=Math.hypot(vx,vy)
    const t=i/(path.length-1)
    b.flex=t*t*.38
    rows.push(ring(b.count(10,6,4),(u,h)=>{
      const reach=x+vy*w*u/l,height=y-vx*w*u/l
      const j=b.add('Head',c,s?s*reach:25*t+d*h,height,s?d*h:reach,.89+.11*t-.09*u)
      printPanel(b,j,'jersey',.5+.3*u,.12+.57*t)
      return j
    }))
  }
  Form.prototype.loft.call(b,rows)
  if(s)bell(b,'Head',238*s,1742,0,25)
  else bell(b,'Head',25,1846,95,23)
  b.flex=0
}

export function jesterHat(b,c){
  const crown=[[1655,105,131,0,-12],[1680,112,136,0,-12],[1723,114,137,0,-12],
    [1763,101,116,0,-11],[1795,67,84,0,-13]]
  const rim=[[1659,102,129,0,-12],[1653,110,137,0,-12],[1659,114,141,0,-12],[1677,114,141,0,-12]]
  b.loft('Head',c,crown,20,1,2)
  b.loft('Head',gold,b.close?rim:rim.slice(2),20,1,0)
  for(const s of [-1,1,0])horn(b,s===-1?c:0x63387e,s)
  if(!b.close)return
  // Raised lozenges follow the same ellipse as the band.
  for(let i=-2;i<=2;i++){
    const point=(x,y)=>{
      const a=i*.39+x*.18
      const u=Math.sin(a),h=Math.cos(a)
      const j=b.add('Head',0xffefd2,117*u,1700+y*20,141*h-12,.96+.1*y)
      b.normals[j].set(u,.16*y,h).normalize()
      return j
    }
    b.fan([point(0,-1),point(-1,0),point(0,1),point(1,0)])
  }
}

// A bias-cut yoke follows the shoulder slope. Carry the lateral pennants
// with the upper arm so a lifted elbow cannot peel the points off the rim.
export function bells(b,c){
  const n=b.far?6:12
  const collar=b.sleeveTop?15:0
  const at=(a,y,w,d,lift,col,value)=>{
    const x=Math.sin(a),z=Math.cos(a)
    const X=signed(x,.88)*w,Y=y+lift*Math.abs(x)**3,Z=signed(z,.88)*d
    const arm=x>0?'LeftArm':'RightArm'
    const side=x**6*limit((w-135)/113)
    const p=b.fit('Spine02',X,Y,Z)
    const joint=side>.025?b.bone('Spine',arm,.87*side):b.skin('Spine02',X,Y,Z)
    if(side>.025)p.lerp(b.fit(arm,X,Y,Z),side)
    const i=b.pin(p,joint,0,1,0,b.offset)
    b.paint(col,value)
    b.metal(i,.13)
    printPanel(b,i,'jersey',.5+.28*x,(1498-y)*.0024+.13)
    return i
  }
  const cross=[
    [1465+collar,73+collar,67+collar,1,.47],[1477+collar,79+collar,76+collar,3,.88],
    [1471+collar,94+collar,88+collar,7,1.05],[1453,143,116+collar,26,.83],
    [1421,206,145+collar,49,.86],[1404,225,154+collar,50,.62]
  ]
  const bands=b.far?[cross[1],cross[3],cross[5]]:b.close?cross:[cross[1],...cross.slice(3)]
  const rows=bands.map(([y,w,d,lift,light])=>ring(b.far?n:n*2,(_,__,k)=>
    at((b.far?2*k-1:k)*Math.PI/n,y,w,d,lift,c,light)))
  Form.prototype.loft.call(b,rows,0)
  const rim=rows.at(-1)
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n,col=i%2?0x673e83:c
    const side=Math.sin(a)**4
    const start=(b.far?[-1,1]:[-1,0,1]).map(k=>{
      const j=rim[(b.far?i+(k+1)/2:2*i+k+rim.length)%rim.length]
      const index=b.pin(b.points[j].clone(),b.rig.slice(4*j,4*j+4),0,1,0,b.offset)
      b.paint(col,k?.77:.88)
      b.metal(index,.13)
      b.normals[index].copy(b.normals[j])
      printPanel(b,index,'jersey',.5+.21*k,.11)
      return index
    })
    let last=start
    if(!b.far){
      last=[-1,0,1].map(k=>{
        const h=a+k*.168
        const j=at(h,1379,222+37*side,167+collar+(k?0:6),39,col,k?.82:1.04)
        b.normals[j].set(Math.sin(h),.39,Math.cos(h)).normalize()
        return j
      })
      b.join(start,last,true)
    }
    const tip=at(a,1345,207+81*side,171+collar,21,col,.79)
    b.normals[tip].set(Math.sin(a),.21,Math.cos(a)).normalize()
    b.fan([tip,...last])
    if(!b.far)sewnBell(b,tip,16,a)
  }
}
