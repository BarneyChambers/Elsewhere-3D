import {Form,mix,ring,v} from '../infected-form.js'
import {printPanel} from './fabric.js'

// Draw the inside and outside edges of the padded shoulder together.
// Each section runs from the leading edge down into the fan. The last
// two columns give its distance behind the wearer and half thickness.
const arch=[
  [0,1309,88,1059,184,17],
  [39,1366,168,1063,204,43],
  [106,1455,252,1165,224,61],
  [182,1569,329,1307,239,69],
  [262,1687,399,1452,251,63],
  [347,1782,457,1586,264,54],
  [409,1811,492,1708,272,33],
  [451,1797,480,1755,277,10]
]

// The clasp rests against the actual coat. Apply the wearer's shoulder
// spacing and stature once to the frame. Following individual rib, belt
// and hip girths at every vertex would kink the long flight feathers.
function mounting(b){
  const origin=b.fit('Spine02',0,1324,-(b.armour?.[2]||132)-9)
  const back=(b.outer||b.base)?.grid?.[1]
  if(back&&!b.armour){
    let best=Infinity
    for(const row of back){
      const p=b.points[row[Math.floor(row.length/2)]]
      if(Math.abs(p.y-origin.y)<best){
        best=Math.abs(p.y-origin.y)
        origin.z=p.z
      }
    }
  }
  const joint=b.bone('Spine01','Spine',.69)
  const scale=(b.anchor.neck.y-b.anchor.Hips.y)/440
  return (x,y,depth,c,light,flex=0)=>{
    const p=v(x*b.breadth,origin.y+(y-1324)*scale,origin.z-(depth-141)*(.57+.43*b.width))
    const i=b.pin(p,joint,0,1,flex,b.offset)
    b.paint(c,light)
    return i
  }
}

function shoulder(b,at,c,s){
  const outline=b.close?arch:b.far?[arch[0],arch[2],arch[4],arch[6],arch[7]]:arch.filter((_,i)=>i!==3)
  const rows=outline.map(([x,y,end,low,d,w],k)=>{
    const along=k/(outline.length-1)
    return ring(6,(z,h)=>{
      const t=(1-h)*.5
      const i=at(s*mix(x,end,t),mix(y,low,t),d+w*z,c,(1.04-.36*t)*(.85+.15*along),along*.052)
      printPanel(b,i,'jersey',.28+.42*t,.12+along*.49)
      return i
    })
  })
  Form.prototype.loft.call(b,rows)
}

// One creased, two-sided fabric vane. Curve the shaft first, then lay
// both edges perpendicular to its local tangent. The crease carries the
// light on the same vertices as the cloth, including at the free tip.
function vane(b,at,c,s,f,layer,index){
  const root=(.061+.914*f)*(arch.length-1),k=Math.floor(root)
  const [x,y,outer,low,d,depth]=arch[k].map((n,i)=>mix(n,arch[k+1][i],root-k))
  const tuck=layer?.092:.44
  const ax=mix(x,outer,tuck),ay=mix(y,low,tuck)
  const tipX=227+397*f+27*Math.sin(f*Math.PI),tipY=848+661*f-21*Math.sin(f*Math.PI)
  const reach=layer?.69-.086*f:1
  const dx=(tipX-ax)*reach,dy=(tipY-ay)*reach
  const arc=layer?20+17*f:22+44*f
  const length=Math.hypot(dx,dy)
  const bowX=-dy*arc/length,bowY=dx*arc/length
  const hand=layer||1,offset=layer?layer*depth*.28:0
  const drop=layer?layer>0?46+15*f:14+12*f:58+18*f
  const bulge=layer?layer*(depth*.72+9):8
  const width=(layer?layer>0?56:63:48)*(b.far?1.75:b.close?1:1.3)
  const bend=.14+.24*f
  const point=(t,r,span)=>{
    const u=4*t*(1-t),h=4-8*t
    const vx=dx+h*bowX,vy=dy+h*bowY
    const len=Math.hypot(vx,vy),nx=-vy/len,ny=vx/len
    const w=r*span*width
    const z=d+offset+t*drop+u*bulge+hand*span*(r?-r*9:14)
    const light=(r?r<0?.94:.68:1.13)*(.78+.22*t)*(1-.041*(index%3))
    const j=at(s*(ax+dx*t+bowX*u+nx*w),ay+dy*t+bowY*u+ny*w,z,c,light,bend*t*t)
    const pitch=(drop+h*bulge)*hand/len
    const turn=r*.74+.17
    b.normals[j].set(s*(nx*turn-ny*pitch),ny*turn+nx*pitch,-hand).normalize()
    printPanel(b,j,'jersey',.49+.21*r,.12+.24*t+.023*(index%3))
    return j
  }
  const base=point(0,0,0)
  const pattern=layer||b.far?[[.35,1],[.73,.8]]:
    b.close&&f>.34?[[.17,.72],[.42,1],[.65,.93],[.84,.55-.11*f]]:[[.22,.84],[.53,1],[.81,.64]]
  let last
  for(const [t,w] of pattern){
    const row=[-1,0,1].map(r=>point(t,r,w))
    if(last)b.join(last,row,true)
    else b.fan([base,...row])
    last=row
  }
  b.fan([point(1,0,0),...last.reverse()])
}

export function featherWings(b,c){
  const at=mounting(b)
  const clasp=[[122,1],[196,.87],[202,.75],[213,.57]].map(([d,size])=>
    ring(8,(u,h)=>{
      const i=at(79*size*u,1312+67*size*h,d,0xe6b048,d===196?1.13:d===202?.54:.87+.17*h)
      b.metal(i,.44)
      return i
    }))
  Form.prototype.loft.call(b,clasp)
  for(const s of [-1,1]){
    shoulder(b,at,c,s)
    // Stagger the short coverts on the two faces of the padded arch.
    // At distance the fan alone supplies the notched outline.
    for(const layer of b.far?[0]:[0,1,-1]){
      const n=layer?b.count(layer>0?8:7,6,0):b.count(11,8,5)
      for(let i=0;i<n;i++)vane(b,at,c,s,i/(n-1),layer,i)
    }
  }
}
