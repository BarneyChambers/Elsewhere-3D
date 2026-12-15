import {Batch,T} from './mesh.js'
import {vehicleFit} from './vehicle-surface.js'

// Heights measured on the ten converted body meshes. The end plates climb
// towards the valances, leaving the wheel wells clear for suspension travel.
const floors=[.19,.26,.224,.351,.22,.14,.396,.515,.22,.176]
const iron=0x454444,steel=0x737271,pale=0xaaa596,soot=0x242629,rust=0x7c5441
const axle=[1,0]
export function underbody(model){
  const b=new Batch(),fit=vehicleFit[model]
  const [back,nose]=fit.axle,w=fit.z-.224
  const tall=[2,3,6,7].includes(model),wedge=model===5
  const twin=[4,5,8].includes(model)
  const y=floors[model],floor=y-.016,truck=tall&&model!==2
  const rail=y-(truck?.172:wedge?.043:.073)
  const box=(x,h,z,l,r,d,paint)=>b.box([x,z],h,l,r,d,paint,T.metal,axle,true)
  const rod=(p,q,r,c=iron,n=7,r2=r)=>b.beam(p,q,r,c,T.metal,n,r2,true)
  const beam=(x,X,Y,z,r,c)=>rod([x,Y,z],[X,Y,z],r,c,10)
  const pan=(x,l,depth,z,c)=>{
    box(x,rail-.012,z,l,.109,depth,c)
    for(let i=-2;i<=2;i++)box(x,rail-.021,z+i*depth*.17,l*.81,.011,.023,steel)
    for(const s of [-1,1])box(x+s*l*.366,rail-.025,z,.034,.027,depth*1.01,iron)
  }
  const wheelY=Math.min(fit.hub,rail+.088)
  box(0,floor,0,4.012,.096,1.07,soot)
  // Pressings, inner rockers, chassis rails and captive bolts.
  for(const s of [-1,1]){
    box(0,floor-.02,s*(w-.21),nose-back-.16,.069,.451,iron)
    box(0,rail,s*(w-.097),3.75,y-rail+.151,.103,steel)
    box(0,rail-.002,s*(w-.097),3.72,.012,.056,iron)
    for(let j=-4;j<=4;j++)
      b.pole([.432*j,s*(w-.094)],rail-.014,.015,.019,j%3?pale:rust,T.metal,6)
    for(let j=-3;j<=3;j++)box(j*.241,floor-.036,s*(w-.25),.051,.019,.294,steel)
    for(const x of [back,nose]){
      const end=x<0?1:-1
      const a=[x,wheelY,s*(fit.z-.116)]
      rod([x+end*.32,rail+.042,s*.37],a,.039,steel)
      rod([x-end*.21,rail+.042,s*.356],a,.032,iron)
      rod([x-end*.36,floor+.052,s*.53],a,.028,rust)
      if(tall)box(x,rail-.018,s*.422,.987,.052,.071,iron)
    }
  }
  for(const x of [back,nose]){
    rod([x,wheelY,-fit.z+.115],[x,wheelY,fit.z-.115],.057,iron,9)
    rod([x,wheelY,-.143],[x,wheelY,.141],.081,steel,10,.123)
    rod([x,wheelY,.141],[x,wheelY,.201],.123,iron,10,.062)
  }
  // Rear and four-wheel drivelines have a visible prop shaft and collars.
  if(![1,2,5,9].includes(model)){
    const Y=rail+.019
    beam(back,nose,Y,0,.043,steel)
    for(const x of [back+.16,-.137,.426,nose-.271])beam(x-.069,x+.021,Y,0,.064,iron)
    rod([nose-.26,Y,0],[nose-.507,Y,0],.113,steel,9,.052)
  }
  if(truck){
    const Y=rail-.031,h=back-.369
    b.pole([h,0],Y,.183,.296,soot,T.metal,18)
    b.pole([h,0],Y-.005,.033,.193,steel,T.metal,14)
    b.pole([h,0],Y-.016,.038,.121,iron,T.metal,12)
    box(h,Y-.033,0,.63,.018,.063,rust)
  }else pan((back-2.11)*.5,.521,.836,0,0x514f4d)
  pan(wedge?back+.34:nose-.182,.534,.559,0,truck?0x807963:0x676762)
  // Single or twin pipes, a muffler with bands and a sooted tip.
  for(const s of twin?[-1,1]:[-1]){
    const h=rail+.002,z=s*.307,q=s*.438,start=wedge?back+.711:nose+.069
    const metal=tall?0x9b8770:0xb2b2a7
    beam(start,back+.538,h,z,.032,metal)
    rod([back+.538,h,z],[back+.23,h,q],.032,metal)
    beam(back+.23,-2.141,h,q,.031,metal)
    for(const x of [back+.444,.252,nose-.48])if(x<start)beam(x-.039,x+.026,h,z,.045,rust)
    beam(back+.519,back+.935,h,z,.068,steel)
    beam(-2.172,-1.922,h,q,.047,pale)
    beam(-2.18,-2.169,h,q,.037,soot)
    if(!wedge){
      beam(-.876,-.257,h,z,.075,metal)
      for(const x of [-.812,-.318])beam(x,x+.041,h,z,.079,iron)
    }
  }
  return b.bake()
}
