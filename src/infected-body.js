import {Form,mix,panel as M,ring,signed,v} from './infected-form.js'

import {heads,portrait} from './infected-head.js'
import {infectedFemale} from './infected-identity.js'

// Width of the chest, torso depth, forward shift, and limb girth.
// The four patterns fit the four armatures in crowd.library order.
export const cuts=[
  [1,1,-16,.97],[.86,.93,-4,.88],[1.13,1.15,-25,1.1],[.954,1,4,.966]
]

export const fittings=cuts.map(([sx,sz,z0],model)=>{
  const waist=[987,909,964,1004][model],rise=[1429,1265,1431,1460][model]-waist
  return {sx,sz,z0,waist,rise,female:infectedFemale(model)}
})

// Advance the next angle on either contour. Keep the last vertex on
// the second ring in both triangles so flat material IDs always agree.
function stitch(b,from,to,offset=0){
  const m=from.length,n=to.length
  let i=0,j=0
  while(i<m||j<n){
    const a=from[(i+offset)%m],c=to[j%n]
    if((i+1)*n<=(j+1)*m)b.triangles.push(from[(++i+offset)%m],a,c)
    else b.triangles.push(a,c,to[++j%n])
  }
}

function hand(b,id,side,wrist){
  const anchor=b.anchor[id+'Hand'],hand=id+'Hand'
  const scale=[.975,.91,1.08,1.03][b.model]
  // Thumb edge faces forward, palm faces the ribs. The finger spread
  // follows the wrist, rather than the orientation of the camera.
  const dy=[.065,.129,.307,.105][b.model]
  const forward=v(.298*side,-1,dy).normalize()
  const inside=v(-side,-.298,0).normalize()
  const edge=v().crossVectors(inside,forward).multiplyScalar(side)
  const at=(u,length,bend)=>anchor.clone().addScaledVector(forward,length*scale)
    .addScaledVector(inside,bend*scale).addScaledVector(edge,u*scale)
  const bone=b.bone(hand)
  const points=b.far?[
    [156,35,12,6,16,.81]
  ]:b.close?[
    [7,29,20,0,0,.87],[24,36,21,1,0,.95],
    [46,43,23,4,1,1],[64,46,19,2,1,.968],[78,44,15,-1,3,1.038],[92,40,10,1,6,.834]
  ]:[[38,43,23,2,1,1],[87,43,15,-1,4,.85]]
  const palm=points.map(([l,w,h,u,d,tint])=>ring(b.count(10,6,4),(s,c)=>{
    const x=signed(s,.77)
    const y=l-(8-4*x)*x*x*Math.min(1,l/80)
    const bend=d+h*signed(c,.8)+x*x*4
    return b.pin(at(u+x*w,y,bend),l<10?b.bone(id+'ForeArm',hand,.743):bone,M.palm,
      tint*(c<0?1.03:.93),x,y*.01,c)
  }))
  b.loft(palm,2)
  // Share the exact cuff vertices, including the coat displacement.
  // The sleeve starts on the thumb edge, the hand on the inside.
  stitch(b,wrist,palm[0],Math.round(wrist.length*.75))
  if(b.far)return

  // Index to little finger. Independent proximal, middle and terminal
  // segments, fleshy pads and a narrow nail bed on the dorsal plane.
  const fingers=[
    [30,89,8,11,9.7],[10,95,2,21,10.3],[-10,86,-5,26,9.7],[-29,68,-12,31,8.7]
  ]
  const curl=1+.14*side+.15*(b.model%2)
  for(const [k,[origin,length,splay,bend,radius]] of fingers.entries()){
    const pivot=78-Math.abs(k-1.3)*2
    const digit=.683+.159*k
    const tiers=b.close?[
      [0,1.32,.861],[.156,1.038,.978],[.36,.846,.961],[.421,.95,1.022],[.49,.83,.877],
      [.705,.711,.944],[.759,.787,1.02],[.813,.719,.909],[.941,.68,.937],[1,.398,.808]
    ]:[[0,1,.93],[.54,.878,.88],[1,.487,.78]]
    const center=t=>[origin+splay*t*1.31,pivot+length*t*(1-.124*t*t),
      1.5*k+3+3*Math.sin(t*4)+bend*curl*t*t]
    const rows=tiers.map(([t,size,shade])=>ring(b.close?6:4,(s,c)=>{
      const [x,y,z]=center(t),r=radius*size
      const part=b.close&&t>.8&&c<-.72?M.nail:M.palm
      return b.pin(at(x+s*r,y-c*r*t*t*.9,z+c*r*.944),bone,part,shade,digit,t+4,c)
    }))
    b.loft(rows,2)
  }
  // The same dorsal surface carries each nail. An inset in the shader
  // follows the final two courses, without a separate hovering plate.
  const thumb=b.close?[
    [19,20,2,20,.78],[34,34,5,17,.945],[43,48,9,15,1.04],[52,56,13,13,.915],
    [57,62,17,12,1.014],[62,69,20,10,.87],[66,81,24,10,.962],[66,90,27,6,.804]
  ]:[[22,21,3,21,.83],[52,52,10,15,.94],[68,90,23,8,.86]]
  b.loft(thumb.map(([x,y,z,r,tint])=>ring(b.close?7:4,(s,c)=>{
    const part=b.close&&y>=69&&c>.72?M.nail:M.palm
    return b.pin(at(x+s*r*.68,y-s*r*.74,z-r*c),bone,part,tint,.524,4+(y-19)/71,-c)
  })),2)
}

function arm(b,id,side,edge){
  const upper=id+'Arm',lower=id+'ForeArm',wrist=id+'Hand'
  const root=b.anchor[upper],elbow=b.anchor[lower],end=b.anchor[wrist]
  const [,,offset,size]=cuts[b.model]
  const joint=(a,c,t)=>b.bone(id+a,id+c,t)
  const sleeve=(t,radius,shade,part=M.arm,wrinkle=0)=>{
    const joint0=t<.5?root:elbow,joint1=t<.5?elbow:end
    const center=joint0.clone().lerp(joint1,t<.5?t*2:2*t-1)
    center.z+=Math.min(1,Math.max(0,1-t*1.9))*(-43-root.z+offset)
    // Rotate the cap from the chest to the arm axis. Start it inside
    // the yoke so a raised elbow cannot expose the end of the sweep.
    const tuck=Math.min(1,Math.max(0,(.116-t)/.236))
    center.x-=side*66*tuck*tuck
    center.y-=tuck*(t<0?-t*389+12:5)
    center.z+=tuck*19
    const bone=t<-.06?b.bone('Spine02','neck',.742):t<.2?
      b.bone('neck',upper,Math.min(1,Math.max(.021,(t+.061)*3.875))):
      t<.66?joint('Arm','ForeArm',Math.min(1,Math.max(0,(t-.395)*4.8))):
      joint('ForeArm','Hand',Math.min(.48,Math.max(0,(t-.944)*8)))
    const axis=v().subVectors(end,root).normalize().lerp(v(side,-.103,.024),tuck).normalize()
    const outside=v(-side*axis.y,side*axis.x,0).normalize()
    const around=v().crossVectors(axis,outside).multiplyScalar(side)
    return ring(b.count(12,8,6),(s,c)=>{
      const fold=wrinkle*(.63*Math.sin(4*s+side*t*43)+.37*c)
      const radiusMM=(radius+fold)*size
      const p=center.clone().addScaledVector(outside,radiusMM*s)
        .addScaledVector(around,radiusMM*c*1.02).addScaledVector(axis,fold*1.64)
      const turn=t>=.31&&t<.46?36:0
      return b.pin(p,bone,part,shade+fold*.014,s+turn,t,c)
    })
  }
  const pattern=b.close?[
    [-.131,54,.85],[-.083,87,1.019],[-.017,88,1.023],[.062,81,.993],
    [.142,75,1],[.227,68,.97],[.28,66,.92,M.arm,3],
    [.334,64,1.019,M.arm,3],[.381,60,.911,M.arm,3],[.396,59,1.046,M.arm,3],[.418,57,.899,M.arm,2],
    [.473,49,.891,M.arm,3],[.501,52,.96],[.543,56,1.02,M.arm,4],[.571,52,.84,M.arm,3],
    [.633,54,.992,M.arm,1],[.711,49,.96],[.778,42,.98,M.arm,1],[.821,38,1,M.arm,1],
    [.851,36,.965,M.arm,1],[.873,35,.957],[.878,34,.98,M.cuff],[.891,34,1.028,M.cuff],
    [.956,32,.96,M.cuff],[.969,31,1.04,M.cuff],[.979,27,.86,M.cuffTurn]
  ]:b.far?[
    [-.105,49,.76],[.037,80,.99],[.44,57,.98],[.617,56,.95],[.971,37,.85]
  ]:[[-.12,47,.73],[-.039,73,.96],[.065,79,1.04],[.226,69,.99],[.39,56,.95],
    [.501,52,.93],[.629,58,.98],[.77,51,1],[.864,44,.83],[.97,41,.95,M.cuff]]
  const rows=pattern.slice(b.close?3:b.far?0:2).map(row=>sleeve(...row))
  b.loft(rows,edge?0:1)
  if(edge){
    let first=rows[0]
    if(b.close){
      // Spread a reaching shoulder over a second course. Under the arm,
      // enter the nape blend before switching to the upper-arm joint.
      const cap=ring(first.length,(s,c,k)=>{
        const t=k*edge.length/first.length,lo=Math.floor(t)
        const a=edge[lo],h=edge[(lo+1)%edge.length],i=first[k]
        const p=b.points[a].clone().lerp(b.points[h],t-lo).lerp(b.points[i],.507)
        p.x+=side*(4.31+s*7.93);p.y+=s*9.38;p.z+=c*8.75
        const joints=s<-.44?b.bone('Spine02','neck',.891+s*.177):
          b.bone('neck',upper,.189+.095*s)
        const j=b.pin(p,joints,M.arm,.97,s,.021,c)
        b.normals[j].copy(b.normals[a]).lerp(b.normals[i],.648).normalize()
        return j
      })
      b.join(cap,first)
      first=cap
    }
    const seam=edge.map((i,k)=>{
      const turn=k*2*Math.PI/edge.length
      const joint=b.rig.slice(4*i,4*i+4)
      const j=b.pin(b.points[i].clone(),joint,M.arm,.879,Math.sin(turn),0,Math.cos(turn))
      b.normals[j].copy(b.normals[i]).lerp(b.normals[first[Math.round(k*first.length/edge.length)%first.length]],.406).normalize()
      return j
    })
    stitch(b,seam,first)
  }
  hand(b,id,side,rows.at(-1))
}

export function bodyGeometry(sk,model,lod){
  const b=new Form(sk,model,lod)
  portrait(b)
  const edges=torso(b)
  arm(b,'Left',1,edges[1])
  arm(b,'Right',-1,edges[-1])
  leg(b,'Left',1,edges.legs[1])
  leg(b,'Right',-1,edges.legs[-1])
  return b.finish()
}

// Heel, toe, half width, and ankle centre. Preserve the original support
// polygons used when baking weight transfer, even at the final LOD.
const boots=[
  [-136,172,65,-51],[-104,133,55,-23],[-155,199,79,-58],[-148,150,72,-59]
]

export function boot(b,id,side){
  const foot=id+'Foot',toe=id+'ToeBase'
  const ankle=b.anchor[foot],[heel,tip,wide,z0]=boots[b.model]
  const n=b.count(14,8,4)
  const upper=b.close?[
    [2,.94,.984,.002,M.sole,.49],[8,1,1,0,M.sole,.74],[22,1,1,.003,M.sole,.81],
    [26,1.01,.998,.003,M.welt,1.09],[29,1.01,.998,.004,M.welt,.99],
    [32,.949,.971,.01,M.shoe,.58],[46,.94,.962,.009,M.shoe,.92],
    [61,.917,.946,.01,M.shoe,1.03],[76,.873,.896,.018,M.shoe,1.04],
    [83,.827,.78,.21,M.shoe,.894],[96,.831,.644,.48,M.shoe,1.033],
    [131,.804,.472,.835,M.shoe,1.034],[153,.779,.451,.984,M.shoe,.935],
    [181,.759,.444,1,M.shoe,.72]
  ]:b.far?[[3,1,1,0,M.sole,.78],[70,.896,.929,.009,M.shoe,1],[173,.85,.44,1,M.shoe,.91]]:
    [[3,1,1,0,M.sole,.78],[28,1,1,0,M.sole,1],[71,.923,.925,.004,M.shoe,1],
      [94,.866,.687,.46,M.shoe,1],[173,.819,.431,1,M.shoe,.9]]
  const center=(tip+heel)/2,radius=(tip-heel)/2
  const at=(x,z,t)=>ankle.x+wide*x+side*((z-center)*.129+5)*(1-t)
  const rows=upper.map(([y,w,d,t,part,shade])=>ring(n,(s,c,k)=>{
    let u=signed(s,.603),q=signed(c,.625)
    if(b.far){u=k<2?1:-1;q=k===0||k===3?1:-1}
    const width=w*(1+.067*q-.113*Math.max(0,-q))
    const z=mix(center,z0,t)+d*q*radius
    const toeLift=Math.max(0,q-.78)*37*(1-t)
    const pt=v(at(u*width,z,t),y*(b.model===1?.895:1)+toeLift,z)
    const bend=Math.min(.985,Math.max(0,(z-b.anchor[toe].z-9)/59))
    return b.pin(pt,b.bone(foot,toe,bend),part,shade,u,y*.01,q)
  }))
  b.loft(rows)
  if(!b.close)return
  // Follow the tongue from the instep to the cuff so each crossing is
  // fixed to the same foot even while the toe rolls off the ground.
  const tongue=rows.slice(9,13).map(row=>b.points[row[0]])
  const rib=(i,t)=>tongue[i].clone().lerp(tongue[i+1],t)
  const braid=b.bone(foot)
  for(let k=0;k<4;k++){
    const i=k<2?1:2,t=k%2*.42
    const line=[-.012,.14].map(dt=>[-1,0,1].map(x=>{
      const p=rib(i,t+dt+(k%2?1:-1)*x*.118)
      p.z+=4.2-5.8*x*x;p.x+=x*wide*.462;p.y+=3
      return b.pin(p,braid,M.lace,x===0?1.06:.81)
    }))
    b.join(...line,true)
    for(const k of line.flat())b.normals[k].set(0,.6,.8)
  }
}

function hipBlend(b,p){
  if(Math.abs(p.x)<.01)return b.bone('Hips')
  const leg=p.x>0?'LeftUpLeg':'RightUpLeg'
  return b.bone('Hips',leg,Math.min(.237,.00191*Math.abs(p.x)))
}
function leg(b,id,side,edge){
  const top=id+'UpLeg',shin=id+'Leg',foot=id+'Foot'
  const a=b.anchor[top],knee=b.anchor[shin],ankle=b.anchor[foot]
  const size=cuts[b.model][3]
  const rings=b.close?[
    [-.088,75,96,.7],[-.02,95,116,.78],[.044,98,117,.94],[.112,97,113,.935],
    [.163,94,107,.96],[.245,85,101,.99,4],[.307,81,92,.98,5],[.372,76,82,1.03,3],
    [.406,74,79,.88,4],[.441,71,75,.93,3],[.469,71,76,1.043,4],[.502,67,69,1.04],
    [.543,64,68,.791,3],[.567,67,73,.99,5],[.607,62,72,.91,2],[.669,64,75,.99],
    [.723,62,73,.95,2],[.808,58,68,1,4],[.83,57,70,.83,2],[.864,60,69,.97,4],
    [.899,65,70,1.01,6],[.926,57,66,.79,1],[.951,62,68,.994,4],
    [.976,58,64,.926,2],[.986,59,65,.817,2],[.99,56,63,1.087,1],[1,49,58,.761]
  ]:b.far?[
    [-.069,82,101,.72],[.113,98,114,.98],[.475,72,76,.99],[.701,68,76,.97],[.999,58,67,.89]
  ]:[
    [-.084,77,96,.7],[.012,98,115,.92],[.145,95,106,.96],[.268,85,92,.99],
    [.406,75,79,.97],[.501,69,71,1.03],[.565,68,73,.85],[.673,66,76,.99],
    [.828,58,74,.955,4],[.892,65,73,.914,4],[.957,60,69,1.01],[.999,55,62,.8]
  ]
  const rows=rings.slice(b.close?3:b.far?0:2).map(([t,w,d,tone,wrinkle=0])=>{
    const p=t<=.5?a.clone().lerp(knee,2*t):knee.clone().lerp(ankle,2*t-1)
    p.z=mix(t<=.5?mix(-19,-23,t*2):mix(-23,boots[b.model][3],2*t-1),p.z,.224)
    p.x-=side*16*Math.max(0,1-t*9)
    const joint=t<.18?b.bone('Hips',top,Math.min(1,Math.max(0,t*3.311+.418))):t>.84?
      b.bone(shin,foot,Math.max(0,t-.919)*3.217):b.bone(top,shin,Math.min(1,Math.max(0,(t-.409)*5.15)))
    return ring(b.count(12,8,6),(s,c)=>{
      const fold=wrinkle*(Math.sin(s*3+38*t+side)+.65*c)
      const u=signed(s,.901)
      const pt=p.clone().add(v((w+fold)*size*u,-fold*1.31,(d+fold)*size*c))
      return b.pin(pt,joint,M.leg,tone+fold*.01,u,t,c)
    })
  })
  if(edge){
    const root=ring(edge.length,(s,c,i)=>b.pin(edge[i].clone(),hipBlend(b,edge[i]),M.leg,.874,s*side,.012,c))
    const first=rows[0].slice()
    // Mirror the angular order to wind the trouser consistently down
    // the actor’s right leg, including its inside seam.
    if(side<0)root.splice(1,root.length-1,...root.slice(1).reverse())
    const half=ring(edge.length,(s,c,i)=>{
      const p=b.points[root[i]].clone().lerp(b.points[first[i]],.544)
      p.x+=s*4;p.z+=c*4
      return b.pin(p,b.bone('Hips',top,.449),M.leg,.904,s,.067,c)
    })
    rows.unshift(root,half)
  }
  b.loft(rows,edge?2:3)
  boot(b,id,side)
}

// Trace a strap over the shirt it rests on, with identical bone weights.
// Each coordinate is a course on the pattern and a point around it,
// measured from the centreline (+ to the left of the actor). The sling
// crosses both the chest and back to meet the satchel on the left hip.
function harnesses(b,yoke){
  const arc=yoke[0].length,half=arc/2
  const pack=b.close?[
    [5,8],[5,7.1],[5,6],[5,5],[6,4],[7,3.02],[8,2.29],[9,1.95],[10,1.75],
    [11,1.68],[12,1.716],[13,1.74],[14,1.84],[15,2.53],[15,3.2],[15,4.46],
    [15,5.76],[15,6.88],[15,7.54],[14,8.217],[13,8.328],[12,8.332],[11,8.321]
  ]:[[1,4.77],[1,3.48],[1,2],[2,1.395],[3,1.114],[4,.977],
    [5,1.42],[5,2.17],[5,3],[5,3.855],[5,4.612],[3,5.034]]
  // Close the strip on the back and dip over the waistband where the
  // cross-body bag attaches. Both cuts use the same number of pins.
  const sling=b.close?[
    [7,8.22],[6,7],[5,6],[4,5],[3,4],[2,2.95],[2,1.8],[6,1.132],[9,.248],[12,-.621],
    [13,-1.125],[14,-1.705],[15,-2.466],[15,-3.089],[15,-4.447],[15,-5.727],[15,-6.907],
    [15,-7.46],[14,-8.255],[12,-9.222],[10,9.746],[9,8.924],[8,8.603],[7,8.22]
  ]:[[2,4.831],[2,3.611],[1,2.38],[1,1.006],[4,-.31],[5,-1.49],[5,-2.163],
    [5,-3.821],[5,-4.581],[4,-5.769],[2,4.831]]
  function wrap(route,side,part,width,offset){
    const path=route.map(([r,s])=>{
      const k=(arc+side*s)%arc,j=Math.floor(k),w=k-j
      const edge=yoke[r],a=edge[j],c=edge[(j+1)%arc]
      const p=b.points[a],q=b.points[c]
      const underarm=r===(b.close?15:5)&&Math.abs(s)>=(b.close?3:2)&&Math.abs(s)<=(b.close?7:4)
      const angle=k*Math.PI/half
      const t=underarm?1:r>=(b.close?12:4)?.43:0
      const normal=underarm?v(.36*Math.sign(s)*side,1,.164*Math.cos(angle)).normalize():
        v(Math.sin(angle),t,Math.cos(angle)).normalize()
      const centre=p.clone().lerp(q,w).addScaledVector(normal,part===M.sling?10.6:7.2)
      if(underarm)centre.add(v(-Math.sign(s)*side*23,4.14,0))
      return {centre,normal,a}
    })
    let previous
    for(const [i,{centre,normal,a}] of path.entries()){
      // Cut perpendicular to the run of the belt. A horizontal strip
      // would narrow to a thread as the sling turns under the arm.
      const before=path[i-1]?.centre||centre,after=path[i+1]?.centre||centre
      const tangent=v().subVectors(after,before).cross(normal).normalize()
      const row=[-1,1].map(u=>{
        const point=centre.clone().addScaledVector(tangent,u*width)
        const vtx=b.pin(point,b.rig.slice(a*4,a*4+4),part,.931+u*.053,offset+u,i/(route.length-1),normal.z)
        b.normals[vtx].copy(normal)
        return vtx
      })
      if(previous)b.join(previous,row,true)
      previous=row
    }
  }
  for(const side of [1,-1])wrap(pack,side,M.harness,18,24)
  wrap(sling,1,M.sling,15,28)
}

// The open front lets each thigh lead a separate corner of the coat.
// The back centre stays at the hips so the cloth cannot separate. A
// shorter tunic uses this same hanging mesh with a raised hem.
function coat(b,seam,waist){
  const [w,depth,z0]=cuts[b.model]
  const n=seam.length,width=b.model===1?1:w
  const profile=b.close?[[0,0,0,.988],[.147,209,151,.937],[.529,219,153,.994],[1,243,163,.937]]:
    [[0,0,0,.974],[.168,211,153,.958],[1,249,169,.938]]
  let previous
  for(const [t,wide,deep,shade] of profile){
    const row=Array.from({length:n+1},(_,k)=>{
      const side=k<=n/2?1:-1,front=k===0||k===n
      const angle=2*Math.PI*k/n+(front?side*t*t*.066:0)
      const u=signed(Math.sin(angle),.807),c=Math.cos(angle)
      const flare=t*(Math.sin(7*angle+1.11)+Math.cos(11*angle+3.761))*4.114
      const lift=t*(8.6*Math.sin(3*angle+.533)+4.4*Math.cos(5*angle)+8*u*u)
      const i=seam[k%n]
      const p=t?v(u*(wide+flare)*width,waist-212*t+lift,z0-6+signed(c,.768)*(deep+flare)*depth):
        b.points[i].clone()
      const ease=Math.max(0,-c)
      const weight=t*.635*Math.min(1,Math.abs(u)*1.89+(front?.68:0))*(1-.657*ease*ease)
      // The hem moves with a thigh but stays attached to the torso.
      const joints=t?b.bone('Hips',side>0?'LeftUpLeg':'RightUpLeg',weight,b.mask[b.joints.Hips]):
        b.rig.slice(4*i,4*i+4)
      const j=b.pin(p,joints,M.coat,shade+.007*flare,16+u,t,c)
      b.normals[j].set(u+flare*.012,.167,c).normalize()
      return j
    })
    if(previous)b.join(previous,row,true)
    previous=row
  }
}

// The shoulder, waist and neck sections are tied to the actual pivot
// heights. Front and back share a signed coordinate for seams and straps.
function torso(b){
  const {model}=b,[width,depth,z0]=cuts[model]
  const waist=b.anchor.Hips.y+[6,7,32,12][model],nape=b.anchor.neck.y
  const rise=nape-waist,hips=b.bone('Hips'),female=infectedFemale(model)
  const lift=t=>waist+rise*t+Math.max(0,t-.58)*166
  // The source shoulder joint can pitch through almost eighty degrees.
  // Blend ribcage and nape instead of folding the placket back through
  // the stomach when a pursuer hunches.
  const body=t=>t<.156?b.bone('Hips','Spine02',Math.max(0,t/.156)):
    b.bone('Spine02','neck',Math.min(1,(t-.156)*1.016))
  const arc=b.count(20,12,8),scale=female?width*1.034:width
  const spine=b.bone('neck','Head',.342)
  const trouser=(t,w,d,shade)=>ring(b.count(16,10,6),(s,c)=>{
    const u=signed(s,.818)
    const hem=Math.abs(u)**2
    const pt=v(w*u*(female?1.004:width),waist-180+t*194+(1-t)*(hem*46+(1-Math.abs(c))*12),
      z0+signed(c,.87)*d*depth-9)
    return b.pin(pt,t<.5&&!b.far?hipBlend(b,pt):hips,M.seat,shade,u,t,c)
  })
  const trousers=b.loft((b.close?[
    [.446,186,126,.904],[.71,189,135,.936],[.777,188,134,.78],
    [.803,191,149,.99],[.946,188,143,.91],[1,176,121,.69]
  ]:b.far?[[0,98,55,.75],[.72,185,124,.93],[1.04,178,121,.87]]:
    [[.449,186,124,.91],[.756,189,132,.95],[1,182,129,.84]])
    .map(row=>trouser(...row)),b.far?3:2)

  const legs={}
  if(!b.far){
    // Two D-shaped openings share a crotch seam and the same pelvis
    // weights. The front and back have no independent trouser shell.
    const bottom=trousers[0],n=bottom.length
    const split=b.close?[[-78,-133],[-24,-151],[48,-132]]:[[-58,-139],[33,-137]]
    for(const side of [1,-1]){
      const line=[]
      for(let k=0;k<=n/2;k++)line.push(b.points[bottom[(n+side*k)%n]])
      for(const [z,h] of split)line.push(v(0,waist+h,z0+z*depth))
      line.push(line.shift())
      legs[side]=line
    }
  }

  // A loaded bib follows the same spine weights and local section as
  // the garment under it. It has its own lower edge and turns at the hip.
  const apron=[]
  const shirt=(t,w,d,shift,shade,fold=0)=>{
    const bone=body(t)
    const waistCut=female?1+.124*Math.max(0,1-t*4)-.064*Math.max(0,1-6*Math.abs(t-.32)):1
    const section=(s,c)=>{
      const u=signed(s,.857)
      const ripple=fold*Math.sin(u*11+t*77)
      const side=Math.max(0,(t-.79)*4)
      const pt=v((w+ripple)*u*width*waistCut,lift(t)-side*19*Math.abs(u)+ripple*.88,
        z0+shift+signed(c,.895)*(d+ripple+(female&&c>0?14*Math.max(0,1-Math.abs(t-.667)*6):0))*depth)
      return {pt,u,c}
    }
    if(!b.far&&t<=.673){
      const n=b.close?6:4
      const spread=mix(1.242,.708,Math.min(1,t*1.683))
      const row=Array.from({length:n+1},(_,j)=>{
        const a=j*2/n-1,angle=a*spread
        const {pt}=section(Math.sin(angle),Math.cos(angle))
        pt.x+=9*Math.sin(angle)
        pt.z+=10*Math.cos(angle)+3
        return b.pin(pt,bone,M.apron,shade,a+4,t*.79/(b.close?.673:.574),1)
      })
      apron.push(row)
    }
    return ring(arc,(s,c)=>{
      if(t>.993){
        const p=v(63*s*scale,nape+51-9*Math.max(c,0),z0-28+63*c*scale)
        return b.pin(p,spine,M.tunic,.847,s*.394,t,c)
      }
      const {pt,u}=section(s,c)
      const turn=Math.max(0,(t-.69)*3.646)
      pt.y-=turn*36*Math.max(0,c)
      pt.z-=turn*10*Math.max(0,c)
      return b.pin(pt,bone,M.tunic,shade,u*mix(1,w/180,turn),t,c)
    })
  }
  const sections=b.close?[
    [-.044,171,124,0,.76],[0,180,137,0,1.04],[.029,179,137,1,.92],
    [.076,175,131,0,.867,4],[.129,179,133,0,1.013,3],[.178,176,129,-1,.921,3],
    [.241,168,126,-1,.972,3],[.318,164,124,0,.95,2],[.45,166,129,-1,.993,2],
    [.577,176,135,-2,.983,2],[.673,187,141,-2,1.036],[.741,198,137,-6,1.016],
    [.79,208,141,-7,1],[.856,219,136,-7,.976],[.906,207,124,-11,.951],
    [.959,156,103,-13,.966],[.995,70,71,-22,.741]
  ]:b.far?[
    [-.033,180,137,0,.95],[.373,167,128,2,.97],[.79,216,136,-8,.96],[.999,74,70,-23,.88]
  ]:[
    [-.04,180,137,0,.84],[.072,178,132,0,.98],[.316,164,127,1,.934],[.574,178,136,-2,.99],
    [.79,212,139,-8,1.02],[.905,208,121,-11,.95],[.997,75,71,-23,.73]
  ]
  const yoke=sections.map(row=>shirt(...row))
  const edges={legs}
  if(!b.far){
    // Leave a real armhole instead of letting a cylinder intersect the
    // upper chest. Each side starts at the front, travels over the
    // shoulder and returns underneath the arm to meet the first pin.
    const [lo,hi,front,back]=b.close?[9,15,3,7]:[3,5,2,4]
    const mid=(lo+hi)/2
    for(const side of [1,-1]){
      const line=edges[side]=[]
      const add=(r,k)=>{
        const i=yoke[r][side===1?k:arc-k],p=b.points[i]
        const t=(r-lo)/(hi-lo),outside=1-Math.abs((k-front)*2/(back-front)-1)
        p.x=side*width*(128+23*t+outside*(13*t-11))
        p.y+=13*outside*(1-t)
        line.push(i)
      }
      for(let r=mid;r<hi;r++)add(r,front)
      for(let k=front;k<back;k++)add(hi,k)
      for(let r=hi;r>lo;r--)add(r,back)
      for(let k=back;k>front;k--)add(lo,k)
      for(let r=lo;r<mid;r++)add(r,front)
    }
    b.loft(yoke,1,(row,k)=>row>lo&&row<=hi&&((k>=front&&k<back)||(k>=arc-back&&k<arc-front)))
  }else b.loft(yoke,1)
  if(apron.length){
    harnesses(b,yoke)
    coat(b,yoke[1],waist)
    const hem=apron[0],tail=hem.map((i,j)=>{
      const a=j*2/(hem.length-1)-1,pt=b.points[i].clone()
      pt.x*=1.057;pt.y=waist-112+17*a*a+4.1*Math.sin(7*a);pt.z+=7+8*Math.sin(8*a)+a*a*13
      return b.pin(pt,hips,M.apron,.91,a+4,-.271,1)
    })
    apron.unshift(tail)
    for(let i=0;i<apron.length;i++){
      const r=apron[i]
      for(let j=0;j<r.length;j++){
        const nx=j*2/(r.length-1)-1
        b.normals[r[j]].set(nx*.869,0,1).normalize()
      }
      if(i)b.join(apron[i-1],r,true)
    }
    // Attach each loop to the shirt vertices under it. Never guess
    // chest depth from an average body. Each end shares its section's
    // joint blend, and a narrow turn on the shoulder joins both sides.
    function tab(a,c,f,across,along,dir){
      const p=b.points[a].clone().lerp(b.points[c],f)
      const j=b.pin(p.addScaledVector(dir,3.5),b.rig.slice(4*a,4*a+4),M.webbing,
        .994+across*.029,across+4,along,dir.z)
      b.normals[j].copy(dir)
      return j
    }
    for(const side of [1,-1]){
      const rows=[]
      for(const [drop,along] of [[18,0],[0,.078]]){
        const line=apron.at(-1),i=side<0?1:line.length-2
        const row=[-1,1].map(k=>{
          const a=line[i],c=line[i+k],fraction=12/b.points[a].distanceTo(b.points[c])
          const j=tab(a,c,fraction,k,along,v(side*.516,.013,1).normalize())
          b.points[j].y-=drop
          return j
        })
        rows.push(row)
      }
      const n=arc/2,step=b.close?3:2
      const course=b.close?[[11,1.318,.153],[12,1.391,.216],[13,1.489,.275],[14,1.71,.332],[15,2.59,.381],
        [15,3.12,.409],[15,4,.469],[15,5,.52],[15,6,.574],[15,7,.641],[15,7.68,.702],
        [14,8.422,.774],[13,8.734,.882],[12,8.956,1]]:
        [[4,.782,.177],[5,1.285,.265],[5,2,.366],[5,3,.516],[5,4,.661],[5,4.779,.79],[4,5.344,1]]
      for(const [r,k,along] of course){
        const contour=yoke[r],index=i=>contour[(arc+side*i)%arc]
        const t=k<step?1:k>n-step?-1:0
        const dx=side*10.4
        const floor=Math.floor(k),a=index(floor),c=index(floor+1)
        const dir=v(side*.366,t?.362:1,t*.935).normalize()
        const row=[-1,1].map(across=>{
          if(t){
            const f=(across*dx)/(b.points[c].x-b.points[a].x)
            return tab(a,c,k-floor+f*side,across,along,dir)
          }
          const j=tab(a,c,k-floor,across,along,dir)
          b.points[j].x+=across*10.4-16*side
          b.points[j].y+=(16-side*across*10.4)*.183
          return j
        })
        rows.push(row)
      }
      for(let i=1;i<rows.length;i++)b.join(rows[i-1],rows[i],true)
    }
  }

  // Duplicate only the attributes at the neckline. Every position and
  // bone weight matches the last shirt section, so no rim can protrude
  // through the throat when the head turns.
  const neck=b.bone('neck','Head',.678)
  const jaw=b.bone('neck','Head',.943)
  const rows=b.far?[[1.14,42,39,.89,jaw]]:[[.804,48,48,.934,neck],[1.27,42,39,.79,jaw]]
  const [headX,headY,headZ]=heads[model]
  const base=ring(arc,(s,c,k)=>b.pin(b.points[yoke.at(-1)[k]].clone(),spine,M.neck,.847,s*.394,.995,c))
  b.loft([base,...rows.map(([t,w,d,shade,binding])=>ring(arc,(s,c)=>{
    // Meet the actual skull, including the offset of the compact rig.
    // Taper the opening into the jaw without changing the shirt seam.
    const up=binding===jaw?1:.56,ridge=1+.066*Math.sin(4*Math.asin(s))**2
    const pt=v(headX*up+w*scale*s,mix(nape,headY-56,up),
      mix(z0-24,headZ-14,up)+d*scale*c*ridge)
    return b.pin(pt,binding,M.neck,shade,s*.394,.995+.42*(t-.456),c)
  }))],2)
  for(const [k,j] of base.entries()){
    const i=yoke.at(-1)[k]
    b.normals[i].lerp(b.normals[j],.534).normalize()
    b.normals[j].copy(b.normals[i])
  }
  if(b.far)return edges

  const segments=b.close?13:8
  const collar=(t,r,d,shade,part)=>Array.from({length:segments+1},(_,k)=>{
    const a=.819+(Math.PI*2-1.638)*k/segments
    const s=Math.sin(a),c=Math.cos(a),u=signed(s,.89)
    const pt=v(u*r*scale,nape+55+t-19*Math.max(c,0)-9*Math.abs(u),z0-26+d*c*scale)
    const j=b.pin(pt,spine,part,shade,u,t/50,c)
    b.normals[j].set(u,.263,c).normalize()
    return j
  })
  const band=(b.close?[
    [-39,104,102,.842,M.collar],[-28,98,96,1.017,M.collar],[14,81,82,.958,M.collar],
    [21,82,83,1.054,M.collar],[21,77,77,.811,M.lining],[-24,64,64,.636,M.lining]
  ]:[[-28,101,97,.924,M.collar],[23,87,88,1.071,M.collar],[14,72,74,.656,M.lining]])
    .map(row=>collar(...row))
  for(let i=1;i<band.length;i++)b.join(band[i-1],band[i],true)
  if(!b.close)return edges
  for(const s of [-1,1]){
    // Sew a narrow return along the opening. Sample the exact V in
    // pattern space so each side follows the shoulder's deformations.
    let previous
    for(let r=9;r<16;r++){
      const t=sections[r][0],line=yoke[r]
      const dark=Math.max(.004,(t-.607)*1.196-.013)
      const row=[0,1].map(k=>{
        const u=dark+k*.069
        const idx=j=>line[(arc+s*j)%arc]
        let n=0
        while(n<3&&s*b.uv[2*idx(n+1)]<u)n++
        const a=idx(n),c=idx(n+1)
        const f=(u*s-b.uv[2*a])/(b.uv[2*c]-b.uv[2*a])
        const p=b.points[a].clone().lerp(b.points[c],f)
        p.z+=k?2.8:5.1
        const j=b.pin(p,b.rig.slice(4*a,4*a+4),M.placket,k?1.054:.864,32+k,t,1)
        b.normals[j].copy(b.normals[a]).lerp(b.normals[c],f).normalize()
        return j
      })
      if(previous)b.join(previous,row,true)
      previous=row
    }
    // Turn the actual collar ends down onto the breast. The upper
    // hinge is shared and the lower edge conforms to the shirt.
    const side=s===1?0:segments
    const fold=(r,k,offset,dy,shade,light)=>{
      const row=yoke[r],u=Math.floor(k)
      const a=row[(arc+s*u)%arc],c=row[(arc+s*(u+1))%arc]
      const p=b.points[a].clone().lerp(b.points[c],k-u)
      p.z+=offset;p.y+=dy
      const j=b.pin(p,b.rig.slice(a*4,a*4+4),M.lapel,shade,20+p.x*.008,sections[r][0],1)
      b.normals[j].set(s*light,.357-light*.32,1).normalize()
      return j
    }
    const hinge=r=>{
      const i=band[r][side]
      const j=b.pin(b.points[i].clone(),spine,M.lapel,.982,20+s*.503,.984,1)
      b.normals[j].copy(b.normals[i])
      return j
    }
    const flap=[hinge(3),hinge(1),hinge(0),fold(15,2.23,7,3,1.041,.571),
      fold(14,2.31,8,1,1.033,.681),fold(12,2.475,8,-13+7*s,1.067,.472),
      fold(13,1.42,16,-2,1.113,.293),fold(12,.687,12,-17-5*s,.932,.129),
      fold(15,1.174,9,2,1.05,.091)]
    for(const tri of [[0,1,3],[0,3,8],[1,2,3],[2,3,4],[3,4,6],[3,6,8],[6,8,7],[4,5,6]])
      b.triangles.push(...tri.map(i=>flap[i]))
  }
  return edges

}
