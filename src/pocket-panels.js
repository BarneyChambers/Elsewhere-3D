import {at as point,basis,scale} from './geo.js'
import {T,STRIDE} from './mesh.js'
import {openAmount} from './interaction.js'
import {pocketTrim} from './door-view/hardware.js'

const lining=0x424846,seal=0x242a29
const paint=[0x35575a,0x667064,0xb39870,0x6b4344]
const grain=[0xa57143,0x895333,0x825b3d,0x75462e]

// Preserve both exposed surfaces of a detail that sits flush against
// solid timber. Its buried back and the 3 mm edges need no draw faces.
function veneer(m,f,at,x,z,y,width,height,colour,texture,side){
  const half=width*.5*side
  m.wall(at(x-half,z),at(x+half,z),f.y+y,height,colour,texture)
}

export function doorTrack(m,f,coarse){
  const at=basis(f.p,f.u),width=f.w+.055,deep=f.leaves===2
  const metal=f.steel?0x8c9590:0xb28a52
  // Two short leaves require a wider head and casing. Continue the
  // lining over the full return, including any lattice or screen.
  const depth=deep?.18:.105
  const x=-f.w/2-f.pocket/2
  m.box(at(x,0),f.y+.023,f.pocket,2.083,depth+.009,lining,T.wood,f.u,true)
  if(!coarse){
    for(const sign of [-1,1]){
      const z=sign*(depth/2+.006)
      const c=f.finish==='wet'?0xbac4bc:f.finish==='clinical'?0xc3ceca:grain[f.tone]
      const t=f.finish==='wet'?T.wallTile:f.finish==='clinical'?T.limewash:T.wood
      if(m.lightDetail){
        veneer(m,f,at,x,z+sign*.004,.044,f.pocket-.047,2.042,c,t,sign)
        veneer(m,f,at,-.667,z+sign*.014,.023,.063,2.066,lining,T.metal,sign)
      }else{
        m.box(at(x,z),f.y+.044,f.pocket-.047,2.042,.008,c,t,f.u)
        m.box(at(-.667,z),f.y+.023,.063,2.066,.028,lining,T.metal,f.u)
      }
    }
  }
  const start=m.n
  m.box(at(0,0),f.y+2.063,width,.058,depth+.012,metal,T.metal,f.u,true)
  if(!coarse)for(const z of deep?[-.023,.023]:[0]){
    m.box(at(0,z),f.y+2.057,width,.007,.018,seal,T.metal,f.u,true)
    if(m.lightDetail)continue
    for(const hand of [-1,1]){
      m.box(at(0,z+hand*.016),f.y+2.049,width,.017,.011,lining,T.metal,f.u,true)
      m.box(at(hand*.573,z),f.y+2.038,.044,.027,.026,metal,T.metal,f.u,true)
    }
  }
  m.observe?.(start,'doorTrack')
}

function fingerPull(m,f,at,x,z){
  const first=m.n
  const alloy=f.steel?0xc0cac6:0xd7a765,lip=f.steel?0x576260:0x815837
  for(const s of [-1,1]){
    const strip=(dx,dy,d,w,h,col)=>veneer(m,f,at,x+dx,z+s*(d+.002),f.handle+dy,w,h,col,T.metal,s)
    // A recessed grip on each face, with a shadow, bevel, two fixings
    // and an exposed lip that remains outside the pocket when parked.
    strip(0,-.131,.021,.096,.262,lip)
    strip(0,-.124,.023,.084,.248,alloy)
    strip(0,-.087,.026,.058,.174,seal)
    strip(.021,-.086,.029,.014,.172,lip)
    strip(-.024,-.083,.029,.008,.168,alloy)
    for(const y of [-.109,.101])strip(0,y,.028,.009,.009,lining)
  }
  m.observe?.(first,'recessedPull')
}

// Both bezels move with the leaf. The narrow bore sits inside the
// raised face of fielded doors, with a dark barrel and a glass centre.
export function viewer(m,f,at,x,z){
  const start=m.n,y=f.y+1.548
  const alloy=f.steel?0xbbc7c8:0xd6b274
  for(const sign of [-1,1]){
    const p=d=>point(at(x,z+d*sign),y)
    m.beam(p(.018),p(.031),.019,alloy,T.metal,8,.015,true)
    m.beam(p(.031),p(.033),.009,seal,T.glass,6,.007,true)
  }
  m.observe?.(start,'peephole')
}

export function pocketLeaf(m,f,coarse,motion,room){
  const at=basis(f.p,f.u),first=m.n
  const {finish,tone}=f,ward=finish==='clinical',wet=finish==='wet',screen=finish==='lattice'
  const wood=finish==='walnut'?scale(grain[tone],.68):grain[tone]
  const color=ward?0xb6c8c5:wet?0x9eafb2:finish==='paint'?paint[tone]:wood
  const trim=scale(color,.59),skin=ward||wet||finish==='paint'?T.enamel:T.wood
  const paired=f.leaves===2,w=paired?(f.w+.04)/2:f.w
  for(let i=0;i<f.leaves;i++){
    const lead=i===f.leaves-1,sign=lead?1:-1
    const x=sign*(f.w-w)/2,z=paired?sign*.023:0,start=m.n
    m.box(at(x,z),f.y+.029,w,2.019,.038,color,skin,f.u,true)
    if(!coarse){
      for(const s of [-1,1]){
        const face=(dx,y,offset,b,h,c,t=skin)=>
          veneer(m,f,at,x+dx,z+s*(offset+.0015),y,b,h,c,t,s)
        const field=w-.292
        if(screen){
          face(0,.34,.02,field,1.546,0xd9cbaa,T.frosted)
          for(let j=0;j<=5;j++)face(0,.34+j*.306,.023,field+.025,.021,wood,T.wood)
          for(let j=0;j<=3;j++)face(field*(j/3-.5),.34,.024,.022,1.545,wood,T.wood)
        }else if(ward||wet){
          face(0,.06,.021,w-.044,.17,0x76817e,T.metal)
          face(0,.916,.021,w-.036,.078,ward?0x436275:0x436964,T.enamel)
          face(0,1.63,.021,field,.268,lining,T.metal)
          face(0,1.649,.023,field-.042,.229,0x91a5a5,T.frosted)
        }else if(finish==='fielded'||finish==='walnut'){
          for(const [y,h] of [[.199,.692],[1.006,.869]]){
            face(0,y,.021,field,h,trim)
            face(0,y+.02,.023,field-.041,h-.04,scale(wood,1.24),T.woodwork)
            face(0,y+.041,.025,field-.081,h-.08,scale(wood,.92))
          }
        }else{
          for(const y of [.236,.938,1.107,1.846])face(0,y,.021,w-.272,.009,trim)
        }
        for(const k of [-1,1])face(k*(w/2-.018),.041,.021,.022,1.988,trim)
      }
      if(lead)fingerPull(m,f,at,f.w/2-.074,z)
      if(lead&&(f.role==='apartment'||f.role==='studioApartment')){
        viewer(m,f,at,x,z)
        if(room)pocketTrim(m,f,room)
      }
    }
    motion?.push({f,start,end:m.n,travel:lead?f.travel:f.travel/2,open:0})
  }
  m.observe?.(first,'slidingDoor','pocketDoor')
}

// The room stays a single draw including moving leaves. Keep rest positions
// only for operated panels. Update a contiguous vertex range when the eased
// travel changes, preserving normals, indexed triangles and UVs.
export function movePockets(motion,buffer,g){
  for(const part of motion){
    const {f,start,end,travel}=part,open=openAmount(g,f)
    if(open===part.open)continue
    const data=buffer.array,u=f.u
    if(!part.rest){
      const rest=part.rest=new Float32Array((end-start)*2)
      for(let i=start*STRIDE,j=0;i<end*STRIDE;i+=STRIDE){
        rest[j++]=data[i];rest[j++]=data[i+2]
      }
    }
    const delta=travel*open
    for(let i=start*STRIDE,j=0;i<end*STRIDE;i+=STRIDE){
      data[i]=part.rest[j++]-u[0]*delta
      data[i+2]=part.rest[j++]-u[1]*delta
    }
    part.open=open
    buffer.addUpdateRange(start*STRIDE,(end-start)*STRIDE)
    buffer.needsUpdate=true
  }
}
