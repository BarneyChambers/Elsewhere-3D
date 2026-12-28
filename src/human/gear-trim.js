import {Vector3} from 'three'
import {tint} from '../wardrobe/tailor.js'

const doublePocket=new Set(['fieldJacket','workShirt','uniformShirt','flannel','coveralls','flightSuit'])
const singlePocket=new Set(['rolledShirt','dressShirt','blazer','scrubTop','labCoat','polo'])
const cargo=new Set(['cargos','combatPants','workPants','cargoShorts','firePants','flightSuit','coveralls'])
const insulated=new Set(['parka','raincoat','skiJacket','hoodie','fleece'])
const safety=new Set(['fireJacket','rescueJacket'])
const sides=[-1,1]
const tape=0xe5e7d8,brass=0xaf9459

// These are additions to the fitted primary garment, not alternate bodies.
// Keep distant silhouettes and the bright safety vest. Small pockets and
// fasteners only need to exist at conversational distance.
export function garmentTrim({slots,outer,middle,base,bottom,vest},lod=0){
  const top=outer??middle??base
  const torso=!slots.chestArmour&&top&&(
    safety.has(top.id)||lod<2&&(
      doublePocket.has(top.id)||singlePocket.has(top.id)||insulated.has(top.id)))
  const leg=lod<2&&bottom&&cargo.has(bottom.id)
  if(!torso&&!leg&&!vest)return
  return {vest,top:torso&&top,bottom:leg&&bottom}
}

const height=(b,y)=>b.sections.base+(y-990)/440*b.sections.span

// A panel row uses fractions of the actual garment width. Vertical
// coordinates follow the pelvis and neck, or the hip and knee for cargo
// pockets. Each point keeps all four influences from its cloth triangle.
function row(b,sign,y,left,right,n,color,rise,light=1,thigh=false,binding=.8){
  const side=thigh?sign:0
  if(thigh){
    const id=sign>0?'l':'r',at=b.surface.pose.at
    const a=at['thigh_'+id].bind,d=at['calf_'+id].bind
    y=1000*(a.y+y*(d.y-a.y))
  }else y=height(b,y)
  const band=b.surface.extent(y,side)
  if(!band)return []
  const points=[]
  for(let k=0;k<=n;k++){
    const u=left+(right-left)*k/n
    const x=thigh?band.lo+(band.hi-band.lo)*(.5+.5*u):u*(u>0?band.hi:-band.lo)
    const hit=b.surface.hit(x,y,sign,thigh)
    if(!hit){points.push(null);continue}
    const end=k===0||k===n
    const edge=end?rise*.68:rise
    const depth=hit.depth+sign*edge*(1-.45*u*u),across=x+u*edge
    const p=new Vector3(thigh?depth:across,y+b.shift,thigh?across:depth)
    const i=b.pin(p,[0,0,0,0],0)
    b.paint(color,light*(end?binding:1))
    b.surface.stitches.push([i,hit])
    points.push(i)
  }
  return points
}

export function join(b,a,d){
  if(!a||a.length!==d.length)return
  for(let i=1;i<a.length;i++){
    const u=a[i-1],v=a[i],w=d[i-1],x=d[i]
    if(u!=null&&v!=null&&w!=null)b.triangles.push(u,v,w)
    if(v!=null&&w!=null&&x!=null)b.triangles.push(w,v,x)
  }
}

function pocket(b,c,sign,leg,short){
  const center=leg?.092:sign*.502
  const half=leg?.486:.26,n=b.close?6:3
  const fromTop=v=>leg?(short?.105:.18)+v*(short?.164:.349):1309-106*v
  const dark=tint(c,.65),edge=tint(c,1.22)
  const body=b.close?[[0,.96,4,dark],[.037,1,11,edge],[.23,1,15,c],[.32,1,13,c],[.35,1,8,dark],
    [.386,.93,9,c],[.65,.93,11,c],[.9,.93,10,c],[1,.82,4,dark]]:
    [[0,1,7,c],[.27,1,13,edge],[.33,1,9,dark],[.4,.92,8,c],[1,.88,6,c]]
  let last
  for(const [v,m,h,color] of body){
    const r=row(b,leg?sign:1,fromTop(v),center-half*m,center+half*m,n,color,h,1,leg)
    join(b,last,r)
    last=r
  }
  if(b.close){
    const snap=v=>row(b,leg?sign:1,fromTop(v),center-.026,center+.026,1,brass,26,1,leg)
    join(b,snap(.15),snap(.222))
  }
}

function frontZip(b,g){
  const color=tint(g.color,.53)
  let last
  for(let y=1008;y<=1408;y+=b.close?25:50){
    const r=row(b,1,y,-.038,.038,2,color,7)
    join(b,last,r)
    last=r
  }
  const pull=y=>row(b,1,y,-.062,.062,2,brass,16)
  join(b,pull(1360),pull(1393))
}

function shoulder(b,side,c,front,rim,lift=9){
  let last=front
  const steps=b.close?5:3
  for(let r=1;r<steps;r++){
    const peak=front.map((i,k)=>{
      if(i==null||rim[k]==null)return null
      const p=b.points[i].clone().lerp(b.points[rim[k]],r/steps)
      const hit=b.surface.crest(p.x,p.z)
      if(hit)p.y=Math.max(p.y,hit.depth+b.shift)+lift
      else p.y+=b.scale*(32-12*k/(front.length-1))
      const j=b.pin(p,b.bone('Spine',side>0?'LeftShoulder':'RightShoulder',.32),0)
      if(hit)b.surface.stitches.push([j,hit])
      b.paint(c,1)
      return j
    })
    join(b,last,peak)
    last=peak
  }
  join(b,last,rim)
}

// Near the shoulder the fronts turn into two narrow straps. Leave a
// V-shaped opening down to the visible inset. The lower panels close
// around the flanks without borrowing any upper-arm weights.
function vestPanel(b,g){
  const hi=g.id!=='waistcoat',c=g.color,dark=tint(c,.48)
  const rows=[[1019,.06,.95,dark],[1027,.048,.98,c],[1061,.042,.98,c],
    [1066,.042,.98,hi?tape:c],[1096,.042,.98,hi?tape:c],[1101,.042,.98,c],
    [1141,.05,.98,c],[1146,.05,.98,hi?tape:c],[1175,.05,.98,hi?tape:c],[1180,.05,.98,c],
    [1200,.055,.98,c],[1220,.075,.97,c],[1238,.097,.94,c],[1256,.13,.89,c],[1298,.218,.787,c],[1339,.326,.778,c],
    [1378,.411,.79,c],[1403,.493,.76,c]]
  for(const side of sides){
    let front,back,last
    for(const [y,gap,end,color] of rows){
      const n=b.close?10:b.far?4:6
      const a=row(b,1,y,gap*side,end*side,n,color,y>=1175&&y<=1298?14:9)
      const d=row(b,-1,y,-.01*side,end*side,n,color,9)
      join(b,front,a);join(b,back,d)
      front=a;back=d
      if(y<1240){
        const i=a.at(-1),j=d.at(-1)
        if(i==null||j==null){last=null;continue}
        const p=b.points[i].clone().lerp(b.points[j],.5)
        const hit=b.surface.flank(p.z,p.y-b.shift,side)
        if(hit)p.x=hit.depth+side*10
        const k=b.pin(p,b.skin('Spine02',side*172,y,0),0)
        b.paint(color,.88)
        if(hit)b.surface.stitches.push([k,hit])
        const section=[i,k,j]
        join(b,last,section)
        last=section
      }
    }
    // Attach over the top of each shoulder, keeping the rear neckline free.
    const rim=row(b,-1,1403,.493*side,.76*side,b.close?10:b.far?4:6,c,10)
    shoulder(b,side,c,front,rim)
  }
}

// Two curved breast plates join the back over the collarbones. Their
// inner edges part at the neck. Each upper arm carries its own hinged
// shoulder cup rather than stretching a rigid box across the sternum.
export function footballPads(b,g){
  const c=g.color,dark=tint(c,.49),edge=tint(c,.76),cord=0x43444a
  const n=b.count(8,6,4)
  const rows=[[1194,.106,.52,11,dark],[1204,.055,.621,19,edge],
    [1226,.043,.719,26,c],[1274,.044,.765,31,c],[1314,.057,.767,32,c],
    [1356,.074,.781,29,c],[1384,.207,.79,26,c],[1403,.41,.79,19,edge]]
  for(const side of sides){
    let front,back
    for(const [y,gap,end,rise,color] of rows){
      if(b.far&&(y===1204||y===1274||y===1384))continue
      const d=row(b,-1,y,(y>1380?.31:0)*side,end*side,n,color,rise*.74)
      const a=row(b,1,y,gap*side,end*side,n,color,rise,1,false,.46)
      join(b,front,a);join(b,back,d)
      front=a;back=d
    }
    shoulder(b,side,c,front,back,22)
    const arm=side===1?'LeftArm':'RightArm'
    b.loft(arm,c,[[1358,70,81,side*231,2,dark],[1366,76,89,side*229,2,edge],
      [1397,85,99,side*217,1],[1434,88,110,side*203,0],
      [1468,78,98,side*191,0],[1496,57,78,side*180,-2],[1511,29,41,side*175,-4]],14,.82)
    if(!b.far){
      // The short overlapping outer flap follows the upper arm.
      b.loft(arm,c,[[1399,51,87,side*261,0,edge],[1408,55,94,side*257,0],
        [1449,58,97,side*234,0],[1481,47,71,side*219,0]],12,.8)
      if(b.close)for(const s of sides)b.ball(arm,cord,side*270,1426,s*93,6,6,5,6)
    }
  }
  for(const y of b.far?[1249]:[1222,1254,1286,1318,1350]){
    const lace=h=>row(b,1,h,-.108,.108,4,cord,38)
    join(b,lace(y),lace(y+8))
  }
}

// The carrier already has three sewn-on front pockets. Additional
// ammunition rides on the flanks, clear of the thighs on a high step.
export function beltPouches(b,g){
  const c=g.color,edge=tint(c,.67)
  for(const s of sides)for(const angle of [.94,1.34]){
    const dx=Math.sin(angle)*s,dz=Math.cos(angle)
    const x=187*dx,z=151*dz
    const box=(col,y,d,w,h,t)=>b.box('Hips',col,x+d*dx,y,z+d*dz,w,h,t,0,angle*s)
    box(c,992,0,63,96,47)
    if(b.far)continue
    box(edge,1017,18,66,43,27)
    box(c,1007,32,20,34,6)
    if(b.close)box(0x282b31,998,36,10,9,5)
  }
}

function safetyTape(b){
  for(const side of sides)for(const y of [1050,1165]){
    const strip=h=>row(b,side,h,-.96,.96,b.close?22:12,tape,8)
    join(b,strip(y),strip(y+32))
  }
}

export function trimClothes(b,{top,bottom,vest}){
  if(vest){
    b.start(vest)
    vestPanel(b,vest)
  }else if(top){
    b.start(top)
    if(doublePocket.has(top.id))for(const s of sides)pocket(b,top.color,s,false)
    if(singlePocket.has(top.id))pocket(b,top.color,1,false)
    if(insulated.has(top.id))frontZip(b,top)
    if(safety.has(top.id))safetyTape(b)
  }
  if(bottom){
    b.start(bottom)
    for(const s of sides)pocket(b,bottom.color,s,true,bottom.id==='cargoShorts')
  }
}
