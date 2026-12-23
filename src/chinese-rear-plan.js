import {fabricFor} from '../Elsewhere/src/fabric.js'
import {dist,dot,hash,middle,normal,sub,unit} from './geo.js'

// A three-sided yard differs from an enclosed well. The two wings can
// end at different depths. Stop the paving at the shorter of the two.
export function rearYard(f,design){
  const p=f.p,t=f.tags
  if(p?.length!==8||f.holes?.length||!t?.building||!t['elsewhere:fabric'])return
  const id=t['elsewhere:district']
  if(!id?.startsWith('zh/'))return
  const [,district,form]=id.split('/')
  const river=district==='quay',work=district==='workUnits'
  if(!river&&!work&&district!=='lilong'||form!=='row'&&form!=='homestead')return
  if((design||fabricFor(t))?.plan!=='court')return
  const u=unit(sub(p[4],p[5])),v=normal(u),half=dist(p[4],p[5])*.5
  const left=sub(p[6],p[5]),right=sub(p[3],p[4])
  const sign=Math.sign(dot(left,v)),d=Math.min(sign*dot(left,v),sign*dot(right,v))-.082
  if(half<1.33||d<1.344||Math.abs(dot(left,u))>.01||Math.abs(dot(right,u))>.01)return
  const wide=half>3.3,house=form==='homestead'
  const k=hash(f.id),jog=wide&&!house&&k%3?(k&1?1:-1)*half*.283:0
  const edge=wide?.546:.351,walk=Math.min(half*.339,work?.916:wide?.883:.712)
  const deck=Math.min(d*(wide?.554:.421),work?2.113:wide?2.632:1.487)
  return {p:middle(p[4],p[5]),u,sign,half,d,edge,walk,deck,jog,river,work,house,k}
}

// Look up free-growing tuft centres in the same strips used by the
// ground painter. No change to planted trees, collectibles or collisions.
export function yardStone(yard,p){
  const {p:o,u:[a,b],sign,half,d,edge,walk,deck,jog}=yard
  const dx=p[0]-o[0],dz=p[1]-o[1]
  const z=sign*(dz*a-dx*b),x=dx*a+dz*b
  return z>=0&&z<=d&&Math.abs(x)<=half&&(z<=deck||Math.abs(x)>=half-edge||Math.abs(x-jog)<=walk)
}

export function paveYard(ctx,yard,origin,ink,paving){
  const {p,u,sign,half,d,edge,walk,deck,jog,river,work,house,k}=yard
  const stone=ink(paving,work?188:river?203:182)
  const dark=ink(paving,123),pale=ink(paving,233)
  const accent=ink(paving,177,river?107:work?0:-114)
  ctx.save()
  ctx.translate(...sub(p,origin))
  ctx.rotate(Math.atan2(u[1],u[0]))
  const band=(x,z,w,h,c)=>{
    ctx.fillStyle=c
    ctx.fillRect(x-w*.5,sign*z,w,sign*h)
  }
  for(const side of [-1,1]){
    const x=side*(half-edge*.5)
    band(x,deck,edge,d-deck,dark)
    band(x,deck,edge-.173,d-deck,pale)
  }
  // A cross-drain and a run of individually cut flags through the
  // planted strip. The apron stays centred on the windows of the house.
  band(0,0,2*half,deck,dark)
  band(0,.14,2*half-.302,deck-.312,stone)
  band(0,deck-.334,2*half-.302,.162,accent)
  if(deck>1.556){
    for(const sign of [-1,1]){
      const x=sign*(half-.614)
      band(x,.392,.608,.594,dark)
      band(x,.529,.347,.32,pale)
    }
  }
  const length=d-deck,rows=Math.max(1,Math.round(length/(work?.832:.673))),step=length/rows
  band(jog,deck-.269,walk*2,length+.269,dark)
  for(let i=0;i<rows;i++){
    const z=deck-.113+i*step
    const wide=walk*2-.213
    const c=(k+i)%3?stone:pale
    if(work||house)band(jog,z,wide,step-.082,c)
    else{
      const join=wide*(i%2?.358:.641)
      band(jog-(wide-join)*.5,z,join-.043,step-.072,c)
      band(jog+join*.5,z,wide-join-.043,step-.072,i%2?stone:accent)
    }
  }
  ctx.restore()
}

// Only the recessed back wall can carry the deep rack. The supports
// fall on whole bay boundaries and avoid an existing river gallery.
export function serviceGallery(a,w){
  if(w.index!==4||w.front||w.store||w.river||w.dock||w.levels<2||w.gap<1.01||
    !w.open||w.len<3.156||!a.lane&&!a.quay)return
  const stone=a.lane==='shikumen'||a.quay==='brick'
  const step=w.len/w.cols
  const count=w.cols>2&&a.seed%3?w.cols-1:w.cols
  const left=count===w.cols?0:(a.seed>>>5)%2
  const x=step*(left+count*.5),span=step*count-.436
  const d=Math.min(w.gap-.214,stone?.663:.766)
  return {x,span,d,step,count,left,stone}
}
