import {TAU,clamp} from '../geo.js'
import {joint,M,chrome,steel,white,black,iron,ivory,signs,delta} from '../coach/mesh.js'
import {band,carbon,bolt,ringAt} from './parts.js'

// A rolling section is hollow right through the rim. Leave the centres open
// even in the last LOD so fork, spokes and frame still read from across a road.
function rim(m,p,hub,r,width,front){
  const {kit,pedal}=p,n=m.fine?32:m.near?16:12
  const off=kit.tyres==='Off road',wire=kit.wheel==='Wire'||kit.wheel==='Laced'
  const deep=kit.wheel==='Deep rim'||kit.wheel==='Blades'
  const d=Math.max(.012,width*.5)
  const tyre=Math.min(pedal?r*.31:r*.42,width*(pedal?.96:front?.817:.681))
  const rad=r-tyre,face=d*(pedal?.768:.673)
  const lip=rad-Math.min(rad*.31,deep?pedal?.055:.044:pedal?.017:.025)
  const at=(i,h,z=0)=>ringAt(hub,h,i,n,z)
  const ring=(a,z,b,w,c,t=M.steel)=>{
    for(let i=0;i<n;i++)m.quad(at(i,a,z),at(i+1,a,z),at(i+1,b,w),at(i,b,w),c,t)
  }
  const rimTex=kit.rimFinish==='Body'?M.paint:kit.rimFinish==='Contrast'?M.secondary:kit.rimFinish==='Black'?M.steel:M.chrome
  const colour=kit.rim
  const sidewall=kit.tyres==='Whitewall'?ivory:kit.tyres==='Tan wall'?0xb48049:0x242426
  const tread=kit.tyres==='Slick'?M.rubber:M.tread
  const shoulder=r-tyre*.233
  for(const s of signs){
    const z=d*s
    if(m.fine){
      ring(r,0,r-tyre*.046,.482*z,0x242528,tread)
      ring(r-tyre*.046,z*.482,shoulder,z*.89,0x2a2b2e,tread)
      ring(shoulder,z*.89,r-tyre*.423,z,0x202124,M.rubber)
      ring(r-tyre*.423,z,rad+tyre*.133,z*.944,sidewall,M.rubber)
      ring(rad+tyre*.133,z*.944,rad,z*.766,0x212124,M.rubber)
      if(!pedal&&kit.tyres!=='Whitewall'){
        ring(rad+tyre*.182,z*.966,rad+tyre*.222,z*.978,0x424244,M.rubber)
        // Raised rubber marks on two opposing arcs of the sidewall.
        for(let j=0;j<n;j+=n/2)for(let l=0;l<5;l++){
          const i=j+l*.59,hi=rad+.53*tyre,lo=rad+.396*tyre
          m.quad(at(i,hi,z*1.003),at(i+.41,hi,z*1.003),at(i+.4,lo,z*1.003),at(i,lo,z*1.003),0x555449,M.rubber)
        }
      }
      if(off){
        for(let i=0;i<n;i++){
          const a=i+(s>0?.34:0)
          const A=at(a,r+.003,.06*z),B=at(a+.432,r+.004,.06*z)
          const C=at(a+.524,r-tyre*.109,.857*z),D=at(a+.119,r-tyre*.109,.857*z)
          m.quad(A,B,C,D,0x303132,M.rubber)
          m.quad(D,C,at(a+.524,shoulder,.926*z),at(a+.119,shoulder,.926*z),0x26262a,M.rubber)
          m.quad(A,D,at(a+.119,shoulder,.926*z),at(a,r-tyre*.05,.06*z),black,M.rubber)
        }
      }
    }else if(m.near){
      ring(r,0,r-tyre*.147,z*.912,0x242428,tread)
      ring(r-tyre*.147,z*.912,rad,z*.862,sidewall,M.rubber)
    }else ring(r,z*.75,lip,z*.75,0x232327,M.rubber)
    if(m.near){
      ring(rad,z*.774,rad-.007,z*.786,kit.rimFinish==='Black'?iron:chrome,M.chrome)
      ring(rad-.007,z*.786,lip,s*face,colour,rimTex)
      if(m.fine&&deep)ring(lip+.011,z*.716,lip+.015,z*.728,white,M.secondary)
    }
  }
  if(m.near)ring(lip,-face,lip,face,colour,rimTex)
  else ring(r,-d*.75,r,d*.75,0x252529,M.rubber)
  const hubR=pedal?.025:p.vintage||p.step?.076:.047
  const depth=pedal?.091:Math.max(width+.032,.127)
  band(m,...hub,hubR,depth,wire?steel:carbon,M.steel,12)
  if(kit.wheel==='Disc'&&(!front||!pedal)){
    for(const s of signs){
      ring(lip,0,hubR,s*face*.887,kit.rimFinish==='Silver'?0xb5b8ba:kit.rim,kit.rimFinish==='Silver'?M.steel:rimTex)
      if(m.fine)for(let j=0;j<8;j++){
        const z=s*face*.256
        m.disk(at(j*4,lip*.758,z),r*.028,black,M.matte,6,2)
      }
    }
  }else if(wire||pedal&&kit.wheel==='Deep rim'||!m.near){
    const count=m.fine?kit.wheel==='Laced'?40:32:m.near?16:8
    const spoke=m.fine?pedal?.00191:.00283:m.near?.0039:.0062
    for(let j=0;j<count;j++){
      const s=j%2===0?1:-1,i=n*j/count,bias=j%4>1?-1:1
      const a=at(i+(kit.wheel==='Laced'?3:1.8)*bias,hubR*.797,depth*.356*s),b=at(i,lip+.003,face*.114*s)
      if(m.fine)m.beam(a,b,spoke,wire?0xb5b4af:steel,M.steel,3,spoke,false)
      else m.quad(delta(a,0,-spoke),delta(a,0,spoke),delta(b,0,spoke),delta(b,0,-spoke),steel,M.steel)
    }
  }else{
    const count=kit.wheel==='Blades'?3:kit.wheel==='Turbo'?11:kit.spokeCount
    for(let j=0;j<count;j++){
      const i=j*n/count,thick=kit.wheel==='Blades'?1.71:kit.wheel==='Turbo'?.391:.536
      const slant=(kit.wheel==='Turbo'?1.872:kit.wheel==='Blades'?1.725:.73)*n/32
      const t=thick*n/32
      const pair=kit.wheel==='Split'
      for(const branch of pair?signs:[1]){
        const split=pair?branch*.917*n/32:0
        const out=i+split+slant,dx=pair?t*.54:t
        const shape=z=>[at(i-1.4*t,hubR*.786,z),at(i+1.4*t,hubR*.786,z),
          at(out+dx,lip+.003,z*.67),at(out-dx,lip+.003,z*.67)]
        const a=shape(face*.716),b=shape(-face*.716)
        m.quad(...a,colour,rimTex)
        if(m.near){
          m.quad(...b,colour,rimTex)
          for(const k of [0,2])m.quad(a[k],b[k],b[(k+3)%4],a[(k+3)%4],0x898887,rimTex)
        }
      }
    }
  }
  if(!m.near)return
  const disc=Math.min(lip*.86,pedal?.088:front?.151:.111)
  for(const s of signs){
    if(pedal&&s===1||!front&&s===-1&&!pedal||p.old||p.vintage)continue
    const z=depth*.445*s
    ring(disc,z,disc*.672,z,0x999994,M.steel)
    ring(disc*.69,z,hubR*.76,z,iron,M.steel)
    if(m.fine){
      ring(disc,z-.003,disc,z+.003,0xafaeab,M.steel)
      for(let i=0;i<n;i+=2){
        m.disk(at(i,disc*.833,z+s*.0018),disc*.039,carbon,M.steel,5,2)
        if(i%4===0)m.disk(at(i,disc*.56,z+s*.0019),disc*.063,bolt,M.chrome,6,2)
      }
    }
  }
}
export function wheels(m,p){
  m.move(joint.rear,...p.hubRear,()=>rim(m,p,p.hubRear,p.rr,p.width,false))
  m.move(joint.front,...p.hubFront,()=>rim(m,p,p.hubFront,p.fr,p.frontWidth,true))
  if(p.sidecar){
    const hub=[p.rear+.308,p.rr,p.sideZ+.396]
    m.move(joint.sidecar,...hub,()=>rim(m,p,hub,p.rr,p.width,false))
  }
}
