import {mix} from '../../Elsewhere/src/math.js'
import {rackPosition} from './plan.js'
import {M,joint,rubber,black,iron,chrome,steel,white,ivory,signs,sweep} from './mesh.js'
import {topAt} from './skin.js'
import {airIntake,flyingButtress,trackAero} from './aero.js'
import {head} from './face.js'
import {roofCargo} from './roof-cargo.js'
import {dropAt} from './passenger.js'
import {bedCargo} from './bed-cargo.js'
import {spareWheel} from './wheels.js'

export const mark={police:0,pursuit:0,sheriff:1,medic:2,rescue:3,ambulance:4,patrol:5,fire:6,post:7,
  taxi:8,plumber:9,food:10,reefer:11,tanker:12,school:13,military:14,wrecker:15,
  citybus:16,tourbus:16,double:16,box:24,minibus:32,refuse:33,linesman:34,mixer:35,field:36,convoy:36,tractor:37,tipper:38,
  ladder:6,carrier:15,plough:63,sweeper:63,airport:39}
const signColours={police:0x171d27,sheriff:0x664522,medic:0x003f45,patrol:ivory,post:ivory,plumber:0x233c4f}
export function lightbar(m,p,x,y,colour){
  const length=Math.min(1.387,p.roofW*1.852)
  m.block(x,y+.068,0,.242,.058,length+.026,.039,rubber,M.steel)
  for(const s of signs){
    m.box(x,y+.024,s*length*.31,.128,.092,.085,iron,M.steel)
    const type=colour??(s<0?M.blue:M.beacon)
    const col=type===M.amber?0xf5991c:type===M.blue?0x315fbb:0xc3392b
    if(p.face.light===1&&m.near){
      m.beam([x,y+.076,s*length*.367],[x,y+.21,s*length*.367],.101,col,type,12,.081)
      m.box(x,y+.112,s*length*.118,.177,.069,length*.229,ivory,M.reflector)
    }else{
      m.block(x,y+.135,s*length*.334,.232,.132,length*.321,.045,col,type,.019)
      m.box(x,y+.134,s*length*.08,.219,.119,length*.157,0xeae3d3,M.reflector)
      if(m.fine)for(let j=0;j<5;j++)m.box(x+.107,y+.132,s*length*(.188+.071*j),.008,.069,.007,0x363735,M.steel)
    }
  }
}
function livery(m,p){
  const {key,w,sill,doorA,doorB}=p
  const logo=mark[key]
  const amber=['wrecker','linesman','refuse','carrier','plough','sweeper','airport'].includes(key)
  const bar=amber||['police','pursuit','sheriff','medic','rescue','patrol','ambulance','fire','ladder'].includes(key)
  if(bar)lightbar(m,p,mix(p.cabEnd,p.crown,.626),key==='ambulance'?p.cargoTop:p.roof,
    amber?M.amber:['fire','ladder'].includes(key)?M.beacon:key==='patrol'?M.blue:null)
  if(key==='taxi'){
    const x=mix(p.cabEnd,p.crown,.581),y=p.roof+.115
    m.block(x,y,0,.219,.181,.546,.039,0xe6c572,M.reflector)
    m.endText(x+.111,y,0,.401,.134,logo,black)
  }
  if(!m.near&&logo==null)return
  const size=Math.min(key==='police'?.972:.84,(doorA-doorB)*.882)
  for(const s of signs){
    if(logo!=null&&!p.bus&&key!=='plumber'&&key!=='taxi'&&key!=='minibus'&&key!=='post'&&key!=='box'&&key!=='food'&&key!=='reefer'){
      const x=(doorA+doorB)*.5
      const y=key==='police'?sill-.391:Math.max(p.doorY+.088,sill-.323)
      m.door(s,()=>m.sideText(x,y,s*(w+.033),size,key==='police'?.23:.184,logo,signColours[key]??(p.truck?0x293542:ivory)))
    }
    if(['rally','prototype','desert'].includes(key)){
      const z=s*(w+.051)
      const y=sill-(p.tub?.244:.331)
      const x=p.tub?mix(doorB,Math.min(doorA,p.axles.at(-1)-p.arch-.021),.71):doorB+.398
      const size=p.tub?.276:.369
      m.door(s,()=>{
        m.box(x,y,z,size,size*.87,.009,ivory,M.matte)
        m.sideText(x,y,z+s*.008,size*.832,size*.754,40+p.motto,black)
      })
    }
    if(p.panel&&(key==='plumber'||key==='post'||key==='minibus')){
      const dx=(doorB-p.R)*.68,mid=(p.R+doorB)*.5
      if(key==='minibus'){
        // The rear wheel arch bulges past the nominal body width. Keep the
        // board on the flat sheet ahead of it and clear of the door handle.
        const a=Math.max(p.R+.183,p.axles[0]+p.arch+.038),b=doorB-.165
        const x=(a+b)*.5,span=Math.min(dx+.144,Math.max(.475,b-a)),z=w+.029
        m.box(x,sill-.237,s*z,span,.203,.036,0x274764,M.matte)
        m.sideText(x,sill-.237,s*(z+.024),span*.904,.167,logo,ivory)
      }else{
        const at=(x,t)=>[x,mix(sill,p.top,t),s*(mix(p.glassW,p.roofW,t)+.009)]
        const a=mid-dx*.5*s,b=mid+dx*.5*s
        m.label(at(a,.193),at(b,.193),at(b,.786),at(a,.786),logo,signColours[key])
      }
    }
  }
}
function roofGear(m,p){
  const {kit,roof,cabEnd,roofW}=p
  const {x,h,length}=rackPosition(p)
  const w=roofW*.79
  if(kit.rack)roofCargo(m,p)
  if(kit.spare)spareWheel(m,p,p.R-.113,p.sill-.164)
  if(m.near&&kit.aerial&&!p.sport&&!p.brass&&!p.high&&!p.open){
    const x=p.wagon?cabEnd+.196:p.R+.421
    const y=p.wagon?roof-.015-dropAt(p,x):topAt(p,x)
    const z=p.wagon?0:w
    m.beam([x,y-.05,z],[x-.089,y+(p.rugged?.657:.289),z],.013,rubber,M.rubber,5,.004)
  }
  if(!m.fine)return
  // A fitted upgrade toggles this assembly without changing the factory
  // rack, spawn key, cache entry or cargo contents.
  m.move(joint.carrier,0,0,0,()=>{
    for(const s of signs){
      m.box(x,h+.075,w*s,length,.062,.062,iron,M.steel)
      for(const t of [-.417,.417])m.box(x+t*length,h-.004,w*s,.062,.207,.061,iron,M.steel)
    }
    for(const t of [-.407,0,.407])m.box(x+t*length,h+.086,0,.062,.062,w*2+.041,steel,M.steel)
    m.block(x,h+.203,0,length*.916,.245,w*1.906,.068,0x916139,M.fabric,.045)
    for(const sign of signs)m.box(x+length*sign*.276,h+.217,0,.083,.251,w*1.917,0x392c26,M.rubber)
  })
}
function aero(m,p){
  const {kit,w,front,F,rear,R,tail,sport,key}=p
  if(sport||key==='tuner'||key==='rally'){
    for(const s of signs)airIntake(m,p,s)
    flyingButtress(m,p)
    if(key==='hypercar'||key==='prototype')trackAero(m,p)
  }
  if(kit.wings){
    const hatch=p.wagon
    const x=hatch?p.cabEnd:R+.224
    const base=hatch?p.roof-.031-dropAt(p,x):tail+.024
    const spoiler=kit.spoiler
    const h=key==='prototype'?.429:spoiler===0?.304:spoiler===1?.222:spoiler===2?.14:.079
    const y=base+h
    const col=spoiler%2&&key!=='supercar'?rubber:white,t=col===rubber?M.rubber:M.paint
    for(const s of signs){
      const z=w*(key==='supercar'?.786:.671)*s
      m.bar([x+.096,base-.064,z],[x-.106,y,z],.116,.071,col,t)
      if(spoiler!==3){
        const z=w*.953*s
        m.bar([x-.231,y+.081,z],[x+.121,y+.019,z],.142,.035,col,t)
      }
    }
    m.bar([x-.046,y,-w*.957],[x-.046,y,w*.957],.056,.267,col,t)
    if(m.near&&spoiler!==3)m.box(x-.076,y+.034,0,.134,.024,w*1.53,iron,M.steel)
    m.box(x-.169,y+.042,0,.041,.048,w*1.924,col,t)
  }
  if(kit.scoop&&key!=='muscle'&&F-front>.568){
    const x=front+(F-front)*.483,l=Math.min(.493,(F-front)*.617)
    const y=topAt(p,x)+p.camber+.035
    const w=.477
    m.block(x,y-.018,0,l,.147,w,.057,white,M.paint,.029)
    m.box(x+l*.501,y+.008,0,.013,.068,w*.763,black,M.grille)
  }
  if(!m.near)return
  if(sport||p.form==='coupe'&&p.era<1984&&key!=='gt'&&key!=='fastback'&&key!=='muscle'){
    const w=p.glassW*.861
    const lower=p.rear-.062,upper=p.cabEnd+.047
    const overRear=key==='supercar'||key==='prototype'||key==='hypercar'
    const start=overRear?lower:R+.106,end=overRear?upper:rear-.054
    const y=x=>overRear?mix(p.sill+.059,p.top+.053,(x-start)/(end-start)):topAt(p,x)+p.camber+.023
    if(end-start>.176&&p.key!=='roadster'&&!p.open&&(overRear||p.trim>=3)){
      const slats=overRear?9:5
      for(let i=0;i<slats;i++){
        const x=mix(start,end,(i+.5)/slats)
        m.box(x,y(x),0,(end-start)/slats*.824,.041,w*2,iron,M.slat)
      }
      if(overRear)for(const s of signs)m.bar([start,y(start)-.024,s*w],[end,y(end)-.024,s*w],.087,.092,white,M.paint)
    }
  }
}
export function loadBed(m,p){
  const {w,R,rear,bedY,kit,sill}=p,lo=R+.116,hi=rear-.024
  const step=p.key==='stepside',span=step?w-.112:w
  const z=span-.149,len=hi-lo
  const liner=p.key==='stepside'?M.wood:M.tread
  const c=liner===M.wood?0x936139:0x393a3b
  m.box((lo+hi)/2,bedY-.032,0,len+.179,.083,2*z+.126,c,liner)
  m.box(R+.058,(bedY+p.tail)/2,0,.121,p.tail-bedY,span*1.733,white,M.paint)
  m.box(rear-.013,(bedY+sill)/2,0,.052,sill-bedY,span*1.876,white,M.paint)
  for(const s of signs){
    const side=z*s
    m.box((lo+hi)/2,(bedY+p.tail)/2,side,.001+len,p.tail-bedY,.038,c,M.steel)
    const q=(x,t,y)=>[x,y+t,s*z]
    m.quad(q(lo,0,p.tail),q(hi,0,sill),[hi,sill,s*(w-.027)],[lo,p.tail,s*(span-.027)],white,M.paint)
    m.bar([lo,p.tail+.002,side],[hi,sill+.002,side],.028,.062,rubber,M.rubber)
    m.block(p.axles[0],bedY+.029,s*(z-.081),p.radius*2.31,.234,.221,.056,c,liner)
    if(m.near)for(let i=0;i<4;i++){
      const x=mix(lo,hi,(i+.5)/4)
      m.box(x,topAt(p,x)-.086,s*(span+.012),.047,.039,.044,steel,M.steel)
    }
  }
  if(m.near)for(let i=-4;i<=4;i++)m.box((lo+hi)/2,bedY+.017,z*i*.202,len,.019,.026,c,liner)
  if(kit.rollbar)for(const s of signs){
    const d=[hi-.136,p.roof+.049,s*z*.817]
    m.beam([hi-.101,sill-.061,s*z],d,.047,steel,M.steel,8)
    m.beam([hi-.947,sill-.092,s*z],d,.041,iron,M.steel,7)
    if(s===1)m.beam(d,[d[0],d[1],-d[2]],.049,steel,M.steel,8)
    if(p.key==='desert')for(const j of [1,2])head(m,hi-.066,p.roof+.155,s*z*j*.276,.078,M.head,ivory,iron,.119)
  }
  bedCargo(m,p,lo,hi,z)
  if(m.fine)m.move(joint.load,0,0,0,()=>{
    if(kit.payload>=4||len<1.142){
      // On an occupied bed, strap the player's bags to the side rails.
      for(const s of signs){
        const x=lo+len*.413,y=mix(p.tail,sill,.413)+.086,d=s*(span-.078)
        m.block(x,y,d,.394,.158,.162,.027,0x796849,M.fabric)
        for(const j of [-1,1])m.box(x+.113*j,y,d,.029,.166,.169,iron,M.rubber)
      }
      return
    }
    for(const s of signs){
      m.block(lo+.319,bedY+.151,z*.329*s,.547,.305,z*.582,.054,s<0?0x8b6034:0x515b44,M.fabric)
      m.box(lo+.319,bedY+.296,z*.329*s,.557,.039,z*.596,iron,M.steel)
    }
  })
}
export function fins(m,p){
  const {w,sill,tail,nose,R,F,finReach:reach,finHeight:h}=p
  const twin=p.face.lamp==='twin'
  for(const s of signs){
    const z=s*(w-.061)
    const row=(x,lower,upper,d,v)=>[[x,lower,z-s*d],[x,upper-.023,z-s*v],[x,upper,z+s*.009],[x,lower,z+s*.072]]
    const a=row(R-.046,tail-.137,tail+h,.166,.051)
    const b=row(R+reach*.396,sill-.132,sill+h*.573,.202,.041)
    const c=row(R+reach*.776,sill-.149,sill+h*.253,.131,.039)
    const d=row(R+reach,sill-.141,sill-.002,.081,.033)
    sweep(m,[a,b,c,d],white,M.paint,true);m.fan(a,white,M.paint)
    for(const [j,k] of [[a,b],[b,c],[c,d]])m.bar(j[2],k[2],.021,.037,chrome,M.chrome)
    const light=tail+h*.441
    m.beam([R-.049,light,z-.053*s],[R-.156,light,z-.053*s],.082,chrome,M.chrome,10,.052)
    head(m,R-.157,light,z-.053*s,.042,M.tail,0xb12613,chrome,.045)
    if(h>.273)head(m,R-.096,tail+.021,z-.054*s,.053,M.tail,0xa3191c,chrome)
    const x=F-.028,y=nose-.049
    const r=twin?.097:.139
    for(let i=0;i<(twin?2:1);i++){
      const u=z-s*(twin?.129+i*.202:.149)
      // Long tapered nacelles blend from the crown of the wing into the
      // lamp bezels. The chrome eyebrow continues down the body side.
      m.beam([x-.728,y-.065,u],[x-.312,y-.023,u],r*.792,white,M.paint,12,r*.976)
      m.beam([x-.313,y-.023,u],[x+.052,y,u],r*.976,white,M.paint,12,r*1.039)
      head(m,x+.066,y,u,r*.827,M.head,ivory)
      if(m.near)m.bar([x-.318,y+r-.013,u],[x+.091,y+r+.005,u],.017,r*1.461,chrome,M.chrome)
    }
    if(m.near){
      m.bar([F-.068,nose+.026,s*(w-.212)],[p.front+.095,sill+.021,s*(w-.18)],.017,.027,chrome,M.chrome)
      m.box(R+.114,tail-.246,s*(w-.087),.293,.038,.093,chrome,M.chrome)
    }
  }
}
export function equipment(m,p){
  livery(m,p)
  roofGear(m,p)
  if(!p.bus&&!p.truck)aero(m,p)
  if(p.bed)loadBed(m,p)
  if(p.fins)fins(m,p)
}
