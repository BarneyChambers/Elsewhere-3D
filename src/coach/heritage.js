import {mix} from '../../Elsewhere/src/math.js'
import {M,joint,rubber,black,iron,chrome,steel,white,ivory,brass,signs,sweep} from './mesh.js'
import {plate,inset,head} from './face.js'
import {greenhouse,screen} from './glass.js'
import {handle} from './skin.js'
import {spareWheel} from './wheels.js'

export function benchSeats(m,p){
  const {w,rear,hip,sill,brass:tour}=p
  const [x,y]=hip,leather=tour?0x50352b:p.fins?0x743d33:0x57383a
  const span=w-(tour?p.key==='hotrod'?.303:.236:.182)
  const bench=(x,h,depth)=>{
    m.block(x-.005,h-.173,0,depth,.17,span*2,.072,leather,M.fabric,.041)
    m.bar([x-.161,h-.104,0],[x-.264,sill+.042,0],.117,span*1.971,leather,M.fabric)
    m.block(x-.257,sill+.063,0,.181,.115,span*2,.049,leather,M.fabric,.043)
    if(m.fine){
      m.box(x-.259,sill+.093,0,.182,.01,span*2+.002,tour?0x977043:ivory,M.fabric)
      for(let i=-6;i<=6;i++){
        const z=span*i*.139
        const c=tour?0x2f2825:0x9e6d55
        m.bar([x-.096,h-.051,z],[x-.19,sill+.033,z],.011,.016,c,M.fabric)
        m.box(x+.048,h-.083,z,depth*.673,.007,.015,c,M.fabric)
      }
    }
  }
  bench(x,y,.522)
  if(x-rear>1.14)bench(Math.max(x-.964,rear+.336),y+.037,.448)
  // The live instrument fascia replaces these exterior gauges when seated.
  m.move(joint.trim,0,0,0,()=>scuttle(m,p,span))
}
function scuttle(m,p,span){
  const {front,hip,sill,brass:tour}=p
  const lip=tour?0x55331e:0x442d2a
  m.block(front-.11,sill-.172,0,.288,.296,span*2,.041,lip,tour?M.wood:M.fabric)
  if(m.fine){
    m.box(front-.252,sill-.141,0,.023,.132,span*1.926,0x996339,M.wood)
    for(let i=-1;i<=1;i++){
      const z=hip[2]+i*.127,r=i===0?.069:.046
      m.disk([front-.269,sill-.138,z],r,tour?brass:chrome,M.chrome,12)
      m.disk([front-.272,sill-.138,z],r*.811,black,M.matte,12)
      m.beam([front-.274,sill-.139,z],[front-.275,sill-.124,z+r*.658],.005,ivory,M.matte,5)
    }
  }
}

// Sweep a rolled mudguard from valance to running board. The brass cars,
// early streamliners and step-side beds use very different section widths.
export function mudguard(m,p,axis,s,width,col,t,bulge=.042,offset=0){
  const {hub,track,arch}=p
  const r=arch+offset,n=m.near?14:8
  const loop=[]
  for(let j=0;j<=n;j++){
    const angle=Math.PI*(.016+.968*j/n),a=Math.cos(angle),b=Math.sin(angle)
    const at=(dr,d)=>[axis+(r+dr)*a,hub+(r+dr)*b,s*(track+d*width)]
    loop.push([at(0,-.55),at(bulge*.715,-.49),at(bulge,0),
      at(bulge*.764,.423),at(.018,.533),at(-.012,.493),at(-.016,-.53)])
  }
  sweep(m,loop,col,t,true)
  m.fan(loop[0],col,t);m.fan(loop.at(-1),col,t)
  if(m.near)for(let j=1;j<loop.length;j++){
    m.quad(loop[j-1][4],loop[j][4],loop[j][5],loop[j-1][5],p.brass?0x464243:0xa9a59d,M.steel)
  }
}
export function lantern(m,x,y,z,r,col=brass){
  m.beam([x-.15,y,z],[x-.019,y,z],r*.425,col,M.chrome,12,r*1.134,true)
  head(m,x,y,z,r,M.head,0xead9b0,col,.044)
  m.beam([x-.091,y-r*.66,z],[x-.091,y-.221,z],.021,col,M.chrome,6)
}
export function veteran(m,p){
  const {F,R,axles,w,front,rear,doorB,doorA,sill,roof,track,hub}=p
  const [a,b]=axles,rod=p.key==='hotrod',tour=p.key==='brass',racer=p.key==='runabout'
  const cabinW=w-(rod?.245:.176)
  const c=rod?chrome:brass,dark=0x232427
  const tail=rear
  const body={...p,w:cabinW,rear:tail,cabEnd:Math.max(tail+.052,p.cabEnd),glassW:cabinW-.037,roofW:cabinW-.071,
    front:front+.013,doorA:Math.min(doorA,front-.051)}
  const lower=rod?.427:.52
  const nose=F-(rod?.109:.218)
  const h=p.nose+(rod?.046:racer?.159:.231),wide=rod?.28:racer?.3:.338
  const frameY=rod?.283:.367
  m.block((front+tail)/2,lower-.048,0,front-tail+.095,.121,cabinW*2+.067,.062,dark,M.steel)
  m.block(tail+.047,(sill+lower)*.5,0,.103,sill-lower,cabinW*1.942,.038,white,M.paint)
  const gap=tail-R
  if(gap>.345){
    const len=gap-.061,x=(R+tail)*.5+.031
    if(racer&&p.design.index===2){
      for(const s of signs)m.box(x,.413,s*.323,len,.126,.106,dark,M.steel)
      m.beam([x,.584,-.484],[x,.584,.484],.168,0x856949,M.steel,12)
      for(const s of signs)m.beam([x,.584,s*.309],[x,.584,s*.337],.178,chrome,M.chrome,12)
    }else{
      const trunk=tour||racer&&p.design.index!==1
      m.block(x,.629,0,len+.023,.352,1.024,.087,white,M.paint,.087)
      if(trunk){
        m.block(x,.858,0,len*.853,.229,.947,.042,0x61422c,M.wood)
        m.block(x,.986,0,len*.89,.044,.973,.042,0x49352a,M.fabric)
        for(const s of signs){
          m.box(x,.998,s*.31,len*.901,.049,.053,0x30261e,M.rubber)
          m.box(x-len*.433,.878,s*.31,.023,.244,.053,0x30261e,M.rubber)
          m.box(x-len*.449,.871,s*.31,.016,.066,.077,c,M.chrome)
        }
      }
    }
  }
  if(!p.open){
    greenhouse(m,body)
    const w=body.roofW+.101
    m.block((body.cabEnd+body.crown)*.5,roof-.017,0,body.crown-body.cabEnd+.266,.143,w*2,.096,0x2a2524,M.fabric,.058)
    m.box(body.crown+.117,roof-.082,0,.169,.055,2*w,rubber,M.fabric)
    for(const s of signs){
      m.box(body.cabEnd+.047,(sill+p.top)/2,s*body.roofW,.17,p.top-sill,.071,dark,M.steel)
      if(tour&&m.near)m.bar([doorB,sill,cabinW*s],[doorB-.025,p.top,body.roofW*s],.041,.04,0x564336,M.wood)
    }
  }else{
    screen(m,body)
    m.block(tail+.091,sill+.012,0,.289,.175,1.267,.069,0x4d3526,M.fabric,.061)
  }
  for(const s of signs){
    const z=s*cabinW
    const side=(a,b)=>{
      const y=(lower+sill)/2
      m.box((a+b)/2,y,z,b-a,sill-lower,.063,white,M.paint)
      m.box((a+b)/2,sill-.016,z,b-a,.047,.086,0x41342b,M.wood)
      if(m.near){
        m.box((a+b)/2,y,z+.034*s,b-a-.025,sill-lower-.146,.023,0xeeeeee,M.paint)
        m.box((a+b)/2,lower+.044,z+.036*s,b-a,.021,.016,c,M.chrome)
        m.box(a+.012,y,z+.043*s,.016,sill-lower,.013,black,M.rubber)
      }
    }
    side(tail,doorB)
    m.door(s,()=>{
      side(doorB,body.doorA)
      handle(m,{...body,w:cabinW+.032},doorB+.129,s)
      if(m.near)for(const t of [.118,.371])m.box(body.doorA-.035,lower+t,z+.049*s,.041,.046,.025,c,M.chrome)
    })
    side(body.doorA,front+.062)
    m.box((a+b)/2,frameY,s*.348,b-a+.32,.128,.099,dark,M.steel)
    if(!rod||p.kit.bumpers===0){
      for(const axle of axles)mudguard(m,p,axle,s,rod?.321:.249,dark,M.steel,.052)
      const start=a+p.arch-.081,end=b-p.arch+.089
      const z=s*track
      m.block((start+end)*.5,hub-.017,z,end-start,.074,.324,.043,dark,M.rubber)
      m.box((start+end)*.5,hub+.021,z,end-start-.05,.016,.246,0x42382a,M.wood)
      m.box((start+end)*.5,hub,z+.156*s,end-start,.013,.015,c,M.chrome)
      for(const edge of [start,end])m.bar([edge,hub+.009,z],[edge+Math.sign(edge)*.117,hub+.233,z],.064,.266,dark,M.steel)
    }
    if(m.near){
      for(const x of axles){
        m.beam([x,hub-.088,s*.19],[x-.117,hub+.139,s*(track-.107)],.027,iron,M.steel)
        m.beam([x+.136,hub+.041,s*.246],[x,hub-.011,z],.019,c,M.steel)
      }
      m.beam([front+.063,sill+.027,s*cabinW*.81],[front+.108,sill+.283,s*(cabinW+.09)],.013,c,M.chrome)
      m.beam([front+.117,sill+.286,s*(cabinW+.09)],[front+.073,sill+.286,s*(cabinW+.09)],.074,c,M.chrome,12)
      m.disk([front+.067,sill+.286,s*(cabinW+.09)],.061,steel,M.chrome,12)
    }
    m.box(front+.015,(lower+sill)*.5,s*(cabinW-.157),.159,sill-lower,.321,white,M.paint)
    if(!rod){
      m.beam([front+.046,sill-.094,s*(wide+.168)],[front+.046,h+.002,s*(wide+.168)],.071,c,M.chrome,7,.056)
      m.beam([front+.046,h-.092,s*(wide+.168)],[front+.046,h-.021,s*(wide+.168)],.075,0xe6ce91,M.head,7,.058)
    }
    const zLamp=(wide+.158)*s
    m.bar([nose-.079,h-.393,.18*s],[nose-.082,h-.37,zLamp],.036,.041,c,M.chrome)
    lantern(m,nose+.011,h-(rod?.187:.209),zLamp,rod?.094:.129,c)
    head(m,tail-.044,sill-.168,z*.871,.045,M.tail,0xb42712,c)
  }
  // Cast radiator surround with a separate core, neck, cap and hand crank.
  const height=h-frameY,mid=(h+frameY)/2
  m.block(nose-.034,mid,0,.111,height,wide*2,.038,c,M.chrome,.027)
  inset(m,nose+.028,mid,0,wide*1.823,height-.092,M.grille,black,c,.047,.023,.018)
  if(m.near)for(let i=-7;i<=7;i++)m.box(nose+.036,mid,wide*i*.107,.009,height-.15,.008,0x464243,M.steel)
  m.beam([nose-.038,h-.051,0],[nose-.038,h+.068,0],.039,c,M.chrome,9)
  m.beam([nose-.038,h+.062,0],[nose-.038,h+.09,0],.052,c,M.chrome,10)
  m.disk([nose+.046,h-.097,0],.037,brass,M.chrome,10)
  if(!rod||p.face.vent===0){
    const row=(x,w,h)=>[[x,frameY,-w],[x,h-.097,-w],[x,h-.036,-w*.761],[x,h-.017,0],
      [x,h-.036,w*.761],[x,h-.097,w],[x,frameY,w]]
    sweep(m,[row(front-.011,wide+.103,h+.015),row(nose-.024,wide,h)],white,M.paint,true)
    if(m.near)for(const s of signs){
      for(let i=0;i<11;i++){
        const t=.084+i*.043,x=mix(nose,front,t),z=(wide+.103*t+.008)*s
        m.bar([x,h-.429,z],[x-.024,h-.176,z],.019,.019,iron,M.steel)
      }
      if(tour)m.beam([front,sill+.041,.61*s],[nose-.132,h-.123,s*wide],.009,c,M.chrome,5)
    }
  }else{
    const mid=(front+nose)/2
    m.block(mid,frameY+.235,0,nose-front,.366,.478,.044,iron,M.steel)
    m.block(mid,h+.017,0,.462,.236,.372,.053,chrome,M.chrome)
    m.box(mid+.232,h+.042,0,.012,.118,.264,black,M.grille)
    for(const s of signs){
      m.block(mid,h-.204,.271*s,nose-front-.135,.152,.208,.047,chrome,M.chrome)
      for(let j=0;j<4;j++){
        const x=front+.171+j*.176
        m.beam([x,h-.247,s*.273],[x,h-.332,s*.45],.039,chrome,M.chrome)
        m.beam([x,h-.332,s*.45],[x-.191,.316,s*.593],.039,chrome,M.chrome)
      }
      m.beam([front+.714,.319,s*.595],[doorB-.155,.319,s*.595],.054,chrome,M.chrome)
    }
  }
  m.beam([nose,frameY+.093,0],[nose+.173,frameY+.093,0],.024,iron,M.steel)
  m.beam([nose+.173,frameY+.093,0],[nose+.174,frameY-.024,0],.021,c,M.steel)
  m.beam([nose+.163,frameY-.024,0],[nose+.232,frameY-.024,0],.022,black,M.rubber)
  if(!rod){
    const mount=gap>.345?R+.034:tail
    m.bar([mount+.097,.447,0],[mount-.073,.782,0],.065,.091,dark,M.steel)
    m.beam([mount+.072,.788,0],[mount-.103,.788,0],.055,c,M.steel,8)
    spareWheel(m,p,mount-.071,.782)
    plate(m,p,mount-.092,.36)
  }else plate(m,p,R+.029,.344)
}
export function stepside(m,p){
  const {axles,arch,track,w,floor,rear,hub}=p
  const [a,b]=axles
  for(const s of signs){
    const z=s*track
    mudguard(m,p,a,s,.484,white,M.paint,.097,.012)
    const start=a+arch-.035,end=b-arch+.053
    m.block((start+end)*.5,floor+.021,z,end-start,.079,.319,.041,0xbcbcbc,M.paint)
    if(m.near){
      m.box((start+end)*.5,floor+.07,z,end-start-.053,.029,.298,rubber,M.tread)
      m.box((start+end)*.5,floor+.031,z+s*.159,end-start-.04,.023,.024,chrome,M.chrome)
      m.bar([start,floor+.036,z],[start+.057,hub+.073,z],.106,.297,white,M.paint)
      if(rear-start>.374)m.box((rear+start)/2,floor+.168,s*(w-.126),rear-start,.113,.177,white,M.paint)
    }
  }
}
export function pontoon(m,p){
  const {F,w,front,nose,axles,sill}=p
  for(const s of signs){
    for(const x of axles)mudguard(m,p,x,s,.416,white,M.paint,.123,.027)
    const z=(w-.123)*s
    m.block(F-.463,nose-.22,z,.893,.301,.362,.113,white,M.paint,.101)
    head(m,F+.02,nose-.143,z,.106,M.head,ivory,chrome)
    m.bar([front-.239,p.floor+.019,s*w],[axles[0]+p.arch,p.floor+.018,s*w],.069,.231,rubber,M.rubber)
    m.bar([F-.135,nose-.028,z],[p.rear,sill-.083,z],.023,.036,chrome,M.chrome)
  }
  const y=(p.floor+nose)*.5+.083
  inset(m,F+.059,y,0,.658,nose-p.floor-.164,M.grille,black,chrome,.123,.059,.046)
  for(let i=-5;i<=5;i++)m.box(F+.119,y,i*.049,.032,nose-p.floor-.297,.017,chrome,M.chrome)
  m.bar([F-.213,nose+.056,0],[front,sill+.053,0],.022,.029,chrome,M.chrome)
  m.block(F+.044,p.floor+.144,0,.163,.148,w*2,.058,chrome,M.chrome)
  plate(m,p,F+.133,p.floor+.14)
}
