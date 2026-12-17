import {TAU,mix} from '../../Elsewhere/src/math.js'
import {M,signs,white,steel,ivory,rubber,black,iron,chrome,brass,sweep,clipped} from './mesh.js'
import {head,inset,plate} from './face.js'
import {shell,seams} from './skin.js'
import {greenhouse} from './glass.js'
import {mudguard} from './heritage.js'
import {operatorSeat} from './machines.js'

// A single wheel underneath a pointed prow. End the standard cut-outs
// behind the front wheel and taper the skin into a narrow front mudguard.
export function trike(m,p){
  const {R,F,w,front,sill,axles,hub,floor,arch,design}=p
  const [back,fore]=axles
  const start=Math.min(front,fore-.02)
  const compact={...p,axles:[back],front:start}
  shell(m,compact,R,start)
  seams(m,compact);greenhouse(m,p)
  const row=(x,y,d,h)=>[[x,h,-d*.729],[x,y-.095,-d],[x,y,-d*.814],[x,y+.05,0],
    [x,y,d*.814],[x,y-.095,d],[x,h,d*.729]]
  const high=Math.max(hub+arch+.096,p.nose)
  const rows=[row(start-.014,sill,w-.01,floor+.027),row(fore,high+.02,w*.968,floor+.088),
    row(F-.128,high+.006,.471,floor+.084),row(F,high-.042,.326,floor+.191)]
  sweep(m,rows,white,M.paint)
  m.fan(rows.at(-1),white,M.paint)
  for(const s of signs){
    mudguard(m,p,back,s,.274,white,M.paint,.072)
    const z=s*(w-.143),y=sill-.186
    m.beam([start+.026,y,z],[F-.098,y-.067,z*.732],.158,white,M.paint,10,.123)
    head(m,F-.098,y-.067,z*.732,.095,M.head,ivory,chrome)
    head(m,R-.026,sill-.264,z,.06,M.tail,0xb92627,chrome)
    m.beam([fore,hub,s*.112],[start-.042,sill-.121,s*.162],.032,steel,M.steel)
    m.beam([back,hub,0],[back,hub,s*p.track],.058,iron,M.steel)
    m.bar([R+.127,floor+.041,z],[start,floor+.041,z],.071,.063,iron,M.steel)
    if(m.near){
      m.bar([start-.053,y-.192,z],[F-.019,high-.231,s*.294],.033,.047,chrome,M.chrome)
      m.box(R+.026,sill-.371,z,.067,.042,.119,0xd98d35,s<0?M.left:M.right)
    }
  }
  const proxy={...p,track:0}
  mudguard(m,proxy,fore,1,.263,white,M.paint,.051)
  inset(m,F+.012,high-.177,0,.401,.163,M.grille,black,chrome,.031)
  if(design.index===3)head(m,F+.011,high-.079,0,.096,M.head,ivory,chrome)
  m.block(F+.008,floor+.197,0,.153,.098,w*1.433,.059,chrome,M.chrome)
  m.block(R-.036,floor+.094,0,.139,.099,w*1.937,.061,chrome,M.chrome)
  plate(m,p,R-.124,floor+.093)
}

function railEngine(m,p,x,y){
  const top=y+.493,z=.294
  m.block(x,y+.151,0,.89,.447,.516,.079,iron,M.steel)
  m.block(x,top-.026,0,.796,.184,.443,.055,chrome,M.chrome)
  m.block(x+.018,top+.133,0,.413,.224,.338,.054,steel,M.chrome)
  for(const d of [-1,0,1]){
    const a=[x+.248,top+.146,d*.102]
    m.beam([x+.164,a[1],a[2]],a,.051,chrome,M.chrome,8)
    m.disk([a[0]+.005,a[1],a[2]],.043,black,M.grille,8)
  }
  for(const s of signs){
    m.block(x,y+.317,z*s,.837,.139,.181,.046,chrome,M.chrome)
    for(let j=0;j<4;j++){
      const a=x-.283+j*.181,d=[a-.023,y+.041,s*.493],end=[a-.122,y+.361,s*.612]
      m.beam([a,y+.226,z*s],d,.046,steel,M.steel,7)
      m.beam(d,end,.044,chrome,M.chrome,8,.057,false)
      m.beam([a-.115,y+.343,s*.604],end,.048,black,M.grille,8)
    }
    if(m.near)m.beam([x+.437,y+.042,.109*s],[x+.437,top,.089*s],.027,rubber,M.rubber,6)
  }
}
function drag(m,p){
  const {R,F,w,axles,hip,design}=p
  const [rear,front]=axles,[x,y]=hip,i=design.index
  const cockpit=x-.404,h=y+.343
  const low=.224
  const rad=(x,a,b,d)=>clipped(0,(a+b)/2,2*d,b-a,.058).map(([z,h])=>[x,h,z])
  const sections=[rad(x+.441,low,h,.352),rad(x+1.422,low,h-.204,.319),
    rad(front-.447,low,.346,.126),rad(F-.052,.149,.267,.162)]
  sweep(m,sections,white,M.paint,true)
  m.fan(sections.at(-1),white,M.paint)
  m.block((cockpit+R)*.5,h-.144,0,cockpit-R+.024,.482,.651,.081,white,M.paint)
  m.block(x,low-.011,0,1.093,.089,.798,.064,rubber,M.rubber)
  m.block(R+.037,.529,0,.334,.29,.468,.076,black,M.fabric)
  railEngine(m,p,x+1.017,h-.424)
  for(const s of signs){
    const z=s*.339
    m.bar([rear,.458,z],[front,.24,s*.127],.047,.047,iron,M.steel)
    m.bar([rear,.399,z],[x+.537,.399,z],.333,.109,white,M.paint)
    m.bar([cockpit,h,z],[x+.478,h-.043,z],.062,.055,white,M.secondary)
    m.box(x,.591,s*.367,.816,.146,.045,white,M.paint)
    const roll=[x-.236,h+.593,s*.184]
    m.beam([rear-.15,.471,z],roll,.034,iron,M.steel,7)
    m.beam(roll,[x+.128,h-.031,z],.034,iron,M.steel,7)
    if(s>0)m.beam(roll,[roll[0],roll[1],-roll[2]],.033,iron,M.steel,7)
    m.sideText(x+.014,.472,s*.396,.402,.283,40+p.motto,ivory)
    for(const a of axles){
      const r=a===front?p.frontRadius:p.rearRadius
      for(const d of signs)m.beam([a+.313*d,.286,s*.112],[a,r+.012,s*p.track],.033,steel,M.steel,7)
    }
    if(i>=1){
      const up=1.214+i*.097
      const post=[R+.109,up,s*.313]
      m.bar([rear-.114,.441,s*.26],post,.071,.067,iron,M.steel)
      m.bar([cockpit,.408,s*.278],post,.052,.055,iron,M.steel)
      m.box(R+.078,up+.036,w*s*.904,.567,.391,.028,white,M.paint)
      if(s<0)continue
      m.bar([R+.079,up,-w*.898],[R+.079,up,w*.898],.049,.529,white,M.secondary)
      m.box(R-.112,up+.058,0,.129,.068,w*1.811,rubber,M.rubber)
    }
  }
  if(i!==0)m.block(F-.167,.161,0,.271,.056,w*1.671,.044,white,M.secondary)
  m.box(R-.133,.543,0,.037,.048,.116,0xc3271e,M.tail)
}

function period(m,p){
  const {R,F,hip,axles,hub,track,design}=p
  const [x,y]=hip,[back,front]=axles,top=y+.504
  const {coachwork:c,racingTail:h,racingScreen:screen}=p
  const nose=F-.124,end=x-.341,start=x+.474
  const coloured=design.index===2?brass:chrome
  const oval=(x,mid,h,rad,low=false)=>{
    const points=[]
    for(let i=0;i<14;i++){
      const a=i*TAU/14
      points.push([x,mid+h*Math.cos(a),rad*Math.sin(a)])
    }
    if(low)points[0][1]-=.049
    return points
  }
  const bonnet=[oval(start,.626,.334,.457),oval(front-.218,.621,.358,.366),oval(nose,.57,.327,.307)]
  const tank=[oval(R+.058,c===2?.712:.619,c===3?.211:.103,c===3?.284:.092),
    oval(back,.643,c===3?.314:c===0?.163:.251,c===3?.409:.317),
    oval(end-.121,.621,.377,.438),oval(end,.611,.341,.443)]
  if(c===1||c===2){
    const rise=(x,z,y,t)=>[[x,.724,-z],[x,.731+y*.66,-z*.747],[x,.724+y,-t],[x,.724+y,t],
      [x,.731+y*.66,z*.747],[x,.724,z]]
    const crest=[rise(R+.116,.102,.041,.031),rise(back,.267,(h-.724)*(c===2?.836:.36),.043),
      rise(end-.114,.296,h-.724,c===2?.052:.159),rise(end,.282,h-.763,.134)]
    sweep(m,crest,white,M.paint,true)
    m.fan(crest.at(-1),0x64422b,M.fabric)
    if(c===2)for(const s of signs){
      const a=[R+.116,.68,.014*s],b=[R+.073,h-.066,.014*s],d=[back,h,s*.014]
      m.quad(a,b,d,[end-.096,h-.054,.014*s],white,M.paint)
      m.quad(b,d,[back,h-.036,s*.016],[R+.075,h-.104,s*.016],white,M.secondary)
    }
  }else if(c===3){
    // Leather-bound spare laid flat on the tail for distance events.
    const point=[back+.008,h-.189,0]
    m.beam(point,[point[0],h-.04,0],.374,rubber,M.tread,20)
    m.disk([back+.008,h-.036,0],.257,coloured,M.chrome,20,1)
    m.disk([back+.008,h-.034,0],.208,iron,M.grille,16,1)
    for(const s of signs)m.bar([back-.258,h-.027,s*.144],[back+.231,h-.027,s*.144],.047,.021,0x633823,M.fabric)
    m.block(back,(h+.617)/2,0,.265,h-.973,.428,.042,0x4b3323,M.fabric)
  }
  for(const shape of [bonnet,tank]){
    sweep(m,shape,white,M.paint,true)
    m.fan(shape[0],0x444444,M.paint)
    m.fan(shape.at(-1),0xc6c6c6,M.paint)
  }
  m.block(x+.068,.294,0,.936,.087,.811,.081,rubber,M.steel)
  m.block(end-.098,top+.029,0,.266,.22,.349,.059,0x6b3424,M.fabric,.051)
  m.block(nose+.023,.582,0,.116,.646,.558,.135,coloured,M.chrome,.046)
  inset(m,nose+.089,.584,0,.506,.581,M.grille,black,coloured,.133,.031,.023)
  if(m.near){
    for(let j=-5;j<=5;j++)m.box(nose+.107,.598,j*.031,.013,.444,.009,steel,M.steel)
    m.beam([nose-.019,.839,0],[nose-.019,.976,0],.041,coloured,M.chrome,9)
    m.bar([start,.97,0],[front-.218,.991,0],.024,.022,coloured,M.chrome)
    m.bar([front-.218,.991,0],[nose,.916,0],.022,.025,coloured,M.chrome)
  }
  for(const s of signs){
    const z=s*.414
    m.block(x+.075,.539,z,.896,.469,.094,.046,white,M.paint)
    m.bar([end,.83,z],[start,.77,z],.043,.053,0x613824,M.fabric)
    m.disk([x+.055,.559,z+.057*s],.189,ivory,M.matte,16,2)
    m.sideText(x+.055,.559,z+.062*s,.247,.224,40+p.motto,black)
    for(const a of axles){
      const wheel=[a,hub,s*track]
      m.beam([a,hub+.024,0],wheel,.039,iron,M.steel,8)
      m.beam([a+.381,.363,s*.217],wheel,.021,coloured,M.steel,7)
      m.beam([a-.384,.354,s*.216],wheel,.018,iron,M.steel,7)
      m.beam([a-.057,.691,s*.37],wheel,.019,steel,M.steel,7)
      if(design.index===1||c===3){
        mudguard(m,p,a,s,c===3?.247:.204,white,M.paint,.039)
        for(const d of signs)m.beam(wheel,[a+.29*d,hub+p.arch*.692,s*track],.014,coloured,M.chrome)
      }
    }
    if(design.index!==2){
      head(m,nose-.033,.691,s*.514,.106,M.head,ivory,coloured,.139)
      m.beam([nose-.087,.511,s*.223],[nose-.079,.678,s*.521],.023,steel,M.steel)
    }
    if(m.near){
      for(let j=0;j<9;j++){
        const a=mix(start+.052,front-.257,j/9)
        m.bar([a,.511,s*(.456-.09*j/9)],[a-.029,.779,s*(.437-.069*j/9)],.026,.027,iron,M.steel)
      }
      m.beam([front-.073,.615,s*.266],[front-.253,.332,s*.531],.041,coloured,M.chrome,8)
      m.beam([front-.253,.332,s*.531],[back,.327,s*.487],.056,coloured,M.chrome,8)
      m.beam([back,.327,s*.487],[R+.235,.387,s*.507],.047,iron,M.steel,8)
    }
    head(m,back-.116,.508,s*.308,.045,M.tail,0xc32928,coloured)
  }
  if(design.index!==2){
    const base=start-.037,apex=base-(c===1?.159:c===3?.061:.089)
    const z=c===0?.156:c===2?.22:.311
    m.pane(()=>m.quad([base,.903,-.328],[base,.903,.328],[apex,screen,z],[apex,screen,-z],0x475560,M.screen))
    for(const s of signs)m.beam([base,.881,s*.329],[apex,screen,s*z],.016,coloured,M.chrome)
    m.beam([apex,screen,-z],[apex,screen,z],.012,coloured,M.chrome)
    if(c===3)m.bar([base,.933,0],[apex,screen,0],.031,.031,coloured,M.chrome)
  }
}
export function racer(m,p){
  if(p.key==='dragster')drag(m,p)
  else period(m,p)
  operatorSeat(m,p)
}
