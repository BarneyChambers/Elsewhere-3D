import {mix,TAU} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'
import {wheelPoint,wheelTilt,tillerPoint} from './rig.js'
import {benchSeat,cabinTop,wheelhouseSpan} from './leisure.js'
import {coaming} from './racing.js'

function seating(m,c){
  const {p}=m
  if(p.layout==='bench'){
    const rows=new Set()
    for(const {p:[,y,z]} of p.seats){
      if(rows.has(z))continue
      rows.add(z)
      const breadth=hullSection(p,z).x*1.75,h=y-.104
      const seat=p.details.includes('alloy')?ink.steel:c.wood
      m.box([0,h-.04,z],breadth,.078,.318,seat,c.timber?'wood':'metal',.019)
      for(const s of [-1,1]){
        const x=s*breadth*.393
        m.box([x,(p.floor+h)*.5-.026,z],.068,h-p.floor-.046,.258,tint(seat,.79))
        if(m.fine){
          m.box([x,h+.005,z],.049,.009,.29,ink.iron,'metal')
          for(const d of [-1,1])m.beam([x,h+.008,z+d*.104],[x,h+.016,z+d*.104],.011,ink.steel)
        }
      }
    }
    return
  }
  const race=p.layout==='race'
  const luxury=c.classic||p.details.includes('lounge')
  const fabric=race?ink.black:c.seat
  for(const station of p.seats){
    if(benchSeat(m,c,station))continue
    const [x,y,z]=station.p
    const seat=y-.104
    const base=station.feet[1]
    if(m.near){
      m.beam([x,base-.009,z],[x,seat-.12,z],.054,c.rail,'metal',.044)
      m.box([x,base+.024,z],.204,.048,.209,ink.iron,'metal',.033)
    }
    m.box([x,seat-.048,z-.064],.474,.125,.504,fabric,'cloth',.071)
    const h=race?.684:luxury?.509:.416
    m.loft([[x,seat-.079,z+.165,.471,.134],[x,seat+.12,z+.171,.49,.125],
      [x,seat+h-.052,z+(race?.286:.223),.451,.097],[x,seat+h,z+(race?.292:.226),.387,.064]],fabric,'cloth',.046)
    if(!m.near)continue
    for(const side of [-1,1]){
      const outer=x+side*.203
      const accent=race?c.stripe:tint(fabric,.765)
      m.box([outer,seat+.016,z-.025],.083,race?.158:.087,.464,accent,'cloth',.035)
      m.tube([[outer,seat+.025,z+.146],[outer,seat+h*.58,z+(race?.189:.164)],
        [x+side*.178,seat+h-.047,z+(race?.228:.165)]],race?.057:.029,accent,'cloth')
      if(m.fine)m.tube([[outer,seat+.037,z-.22],[outer,seat+.045,z+.111],
        [outer,seat+.118,z+.139],[outer,seat+h*.91,z+(race?.213:.144)]],.0065,c.base,'cloth',5)
    }
    if(m.fine){
      for(let i=0;i<5;i++){
        const q=x+(i-2)*.059
        m.box([q,seat+.016,z-.069],.053,.017,.352,tint(fabric,1.074),'cloth',.013)
      }
      if(race){
        const h=y+.487
        for(const side of [-1,1])m.box([x+side*.091,h,z+.205],.113,.043,.011,ink.iron)
        m.box([x,y+.486,z+.214],.263,.169,.067,c.hull,'cloth',.046)
      }
    }
  }
}

function dial(m,x,y,z,r,c,rev){
  m.beam([x,y,z-.018],[x,y,z+.005],r*1.08,c.rail,'metal',r*1.08,18)
  m.beam([x,y,z+.004],[x,y,z+.009],r,ink.black,'flat',r,18)
  for(let i=0;i<=10;i++){
    const a=(.8+i*.14)*Math.PI
    const length=i%2?.13:.24,dx=Math.cos(a),dy=-Math.sin(a)
    const at=k=>[x+dx*r*k,y+dy*r*k,z+.012]
    m.beam(at(.94-length),at(.94),.0027,i>8?ink.orange:ink.linen,'flat',.002,4)
  }
  const needle=m.part('needle',[x,y,z],[0,0,1],rev?-3.77:-3.18)
  needle.beam([x+.011,y+.01,z+.015],[x-r*.72,y-r*.47,z+.015],.0034,ink.orange,'lamp',.0015,4)
  m.beam([x,y,z+.013],[x,y,z+.02],.009,c.rail)
}

function tiller(m,c){
  const {p}=m,[x,y,z]=p.helm.p
  const pivot=[x-.32,y+.158,z+.355]
  const arm=m.part('steer',pivot,[0,1,0],-.48)
  const grip=tillerPoint(p,0)
  m.tube([[0,p.freeboard+.086,p.stern+.106],[x-.23,p.freeboard+.092,p.stern+.006],pivot],.031,ink.iron)
  arm.beam(pivot,grip,.022,c.rail)
  arm.beam([grip[0],grip[1],grip[2]+.092],[grip[0],grip[1],grip[2]-.063],.032,c.rub,'flat')
  if(m.fine)arm.beam(grip,[grip[0],grip[1],grip[2]-.009],.034,c.stripe)
}

function helm(m,c){
  const {p}=m
  if(p.tiller){
    if(m.near)tiller(m,c)
    return
  }
  const [x,y,z]=p.wheel
  const top=y+.143,front=z-.532,sill=p.helm.feet[1]
  const offset=p.layout==='race'?.04:.011
  // The lower face leans away from the shins. Only the dash projects
  // over the toes. Each instrument sits above the steering shaft.
  m.loft([[x,sill,front+.056,.506,.157],[x,y-.176,front+.122,.59,.244],
    [x,y-.057,front+.183,.64,.361],[x,top,front+.172,.581,.309]],
  c.base,'paint',.04)
  m.box([x,top+.018,front+.162],.604,.058,.348,c.rub,'flat',.034)
  m.box([x,y+.037,z-.181],.523,.223,.044,ink.iron,'flat',.031)
  if(!m.near)return
  const axis=[0,Math.sin(wheelTilt),Math.cos(wheelTilt)]
  const wheel=m.part('wheel',p.wheel,axis)
  const spokes=c.classic?4:3
  if(m.fine){
    dial(m,x-.085,y+.068,z-.151,.061,c,true)
    dial(m,x+.067,y+.068,z-.151,.055,c,false)
    const dx=x-.176,screen=top+(p.layout==='aft'?.049:.089)
    m.box([dx,screen,front+.195],.154,.137,.052,ink.black,'flat',.014)
    m.box([dx,screen+.002,front+.222],.129,.107,.005,0x205862,'paint')
    for(let i=0;i<5;i++)m.box([dx-.031,screen+.037-i*.016,front+.226],.038+i%3*.012,.004,.003,0x8bded2,'lamp')
    for(let i=0;i<4;i++){
      const a=x+.158+i*.03
      m.box([a,y+.048,z-.149],.018,.028,.016,i===0?ink.red:ink.black,'flat')
      m.box([a,y+.084,z-.147],.012,.008,.01,i%2?ink.green:ink.orange,'lamp')
    }
  }
  m.beam(p.wheel,[x,y-.098,z-.197],.033,ink.iron)
  for(let i=0;i<spokes;i++){
    const a=TAU*i/spokes+.428
    wheel.beam(p.wheel,wheelPoint(p,a),.014,c.rail,'metal',.01,6)
  }
  const count=m.fine?29:13
  const loop=Array.from({length:count},(_,i)=>wheelPoint(p,TAU*i/count))
  wheel.tube(loop,.017,c.classic?c.wood:ink.black,c.classic?'wood':'flat',7,false,true)
  wheel.beam(p.wheel,[x,y+.014,z+.027],.042,c.rail,'metal',.038,12)
  const lever=[x+.233,y-.086,z-.096-offset]
  m.box([lever[0],lever[1],z-.163],.08,.087,.136,ink.black,'flat',.018)
  const stick=m.part('throttle',lever,[1,0,0],-.71)
  const knob=[lever[0],lever[1]+.121,lever[2]]
  stick.beam(lever,knob,.01,ink.steel)
  stick.box(knob,.061,.042,.064,c.stripe,'paint',.017)
}

function glass(m,c,a,b,d,e,post=true){
  m.quad(a,b,d,e,ink.glass,'pane')
  if(!m.near)return
  m.beam(e,d,.021,c.rail)
  if(post)m.beam(a,e,.022,c.rail)
}

function windscreen(m,c){
  const {p}=m,[x,y,z]=p.wheel
  const half=p.layout==='centre'?.365:p.beam*.342
  const centre=p.layout==='centre'?x:0
  // Wrap the glass in one piece round a centre console. On split
  // screens the two inner stanchions follow the sides of the walkway.
  const panels=p.layout==='centre'||p.layout==='bowrider'||x===0?3:2
  const point=(j,upper)=>{
    let t=j*2/panels-1
    const split=p.layout==='bowrider'&&j!==0&&j!==panels
    if(split)t*=.811
    return [centre+t*half*(upper?.923:1),y+.17+(upper?(c.classic?.118:.387):0),
      z-.468+(upper?.136:0)+t*t*.115+(split?.174:0)]
  }
  for(let j=0;j<panels;j++){
    if(p.layout==='bowrider'&&j===1)continue
    glass(m,c,point(j,0),point(j+1,0),point(j+1,1),point(j,1),j>0&&(panels===2||p.layout==='bowrider'))
  }
  if(p.layout==='bowrider')m.beam(point(1,0),point(1,1),.022,c.rail)
  if(!m.near)return
  for(const j of [0,panels]){
    const base=point(j,0),top=point(j,1)
    m.beam(base,top,.023,c.rail)
    const foot=[base[0],Math.min(y+.013,p.freeboard),z+.141]
    m.tri(base,top,foot,ink.glass,'pane')
    m.beam(top,foot,.016,c.rail)
    m.beam(base,[base[0],p.platform+.016,base[2]],.027,c.rail)
  }
  m.tube(Array.from({length:panels+1},(_,i)=>point(i,0)),.022,c.rail)
}

function wheelhouse(m,c,a,b,y,roof){
  const {p}=m
  const w=wheelhouseSpan(p,a,b)
  const h=roof-y,length=b-a,sill=y+h*.502,rake=Math.min(.164,length*.102)
  const main=p.details.includes('rescue')?ink.orange:c.base
  const section=(front,side,upper)=>[side*w*(upper?.913:1),upper?roof:sill,(front?a:b)+(front?1:-1)*(upper?rake:0)]
  const sole=p.layout==='aft'?p.platform-y:.056
  const top=p.layout==='aft'?p.platform:y+.003
  m.box([0,top-sole*.5,(a+b)*.5],2*w,sole,length,tint(c.deck,.94),'flat')
  for(const front of [true,false]){
    const left=section(front,-1,false),right=section(front,1,false)
    const sign=front?1:-1,z=front?a:b
    m.box([0,(sill+y)*.5,z+.027*sign],2*w,sill-y,.063,main,'paint')
    const span=p.layout==='aft'?1:p.helm.p[0]===0?3:2
    for(let j=0;j<span;j++){
      const t=j*2/span-1,u=(j+1)*2/span-1
      glass(m,c,section(front,t,0),section(front,u,0),section(front,u,1),section(front,t,1))
    }
    if(m.near){
      m.beam(left,right,.029,ink.iron)
      if(front&&m.fine&&p.layout!=='aft'){
        // Park the blade along the lower sill, clear of the horizon.
        const x=Math.min(p.helm.p[0],w-.286)
        const at=(dx,h)=>[x+dx,sill+h,z-.018+rake*h/(roof-sill)]
        m.beam(at(-.224,0),at(.056,.142),.011,ink.iron)
        m.beam(at(-.248,.166),at(.248,.127),.013,ink.black)
      }
    }
  }
  const count=Math.max(2,Math.floor(length/.882))
  for(const s of [-1,1]){
    const x=s*w
    m.box([x-s*.024,(sill+y)*.5,(a+b)*.5],.051,sill-y,length,main)
    const at=(j,t)=>[x*(1-t*.087),mix(sill,roof,t),mix(a+rake*t,b-rake*t,j/count)]
    for(let j=0;j<count;j++){
      glass(m,c,at(j,0),at(j+1,0),at(j+1,1),at(j,1))
      if(m.fine&&j%2){
        const z=mix(a,b,(j+.5)/count)
        m.box([x+s*.009,sill-.142,z],.019,.021,.152,ink.iron,'metal')
        m.box([x+s*.019,sill-.161,z-.071],.017,.052,.036,c.rail,'metal')
      }
    }
    m.beam(at(count,0),at(count,1),.023,c.rail)
    if(m.near){
      m.beam(at(0,0),at(count,0),.028,ink.iron)
      m.box([x,sill-.071,(a+b)*.5],.012,.038,length,c.hull)
    }
  }
  m.box([0,roof+.014,(a+b)*.5],2*w+.085,.115,length+.09,main,'paint',.066)
  if(m.near){
    m.box([0,roof+.076,(a+b)*.5],2*w-.052,.017,length-.03,c.hull,'paint',.048)
    for(const s of [-1,1]){
      const x=s*w*.8
      m.tube([[x,roof+.062,a+.31],[x,roof+.161,a+.324],[x,roof+.161,b-.331],[x,roof+.064,b-.292]],.017,c.rail)
    }
  }
}

function aftPlatform(m,c){
  const {p}=m
  const abeam=p.beam*.456,deck=p.helm.feet[1],rise=deck-p.floor,z=p.helm.p[2]
  m.box([0,p.floor+(rise-.041)*.5,z-.291],abeam,rise-.041,1.418,c.hull,'paint',.041)
  m.box([0,deck-.024,z-.291],abeam+.066,.048,1.444,c.wood,'wood',.023)
  if(!m.near)return
  for(let i=0;i<3;i++){
    const h=rise*(3-i)*.25,at=z+.514+i*.193
    m.box([0,p.floor+(h-.024)*.5,at],.528,h-.024,.189,c.base)
    m.box([0,p.floor+h-.014,at],.548,.028,.211,c.wood,'wood',.017)
  }
  for(const s of [-1,1]){
    const x=s*abeam*.504
    m.tube([[x,deck-.051,z-.812],[x,deck+.304,z-.75],[x,deck+.304,z+.299],[x,deck-.069,z+.321]],.018,c.rail)
  }
}

function raceDeck(m,c){
  const {p}=m
  const {x:w,y,a,b}=coaming(p),rise=p.roof-y
  const covered=p.details.includes('canopy')
  for(const s of [-1,1]){
    const h=p.platform+.009
    m.loft([[s*w,h,(a+b)*.5,.13,b-a],[s*w,y,(a+b)*.5,.158,b-a-.061]],c.hull)
    if(m.near)m.beam([s*w,y,a+.037],[s*w,y,b-.037],.034,c.stripe)
  }
  if(!covered){windscreen(m,c);return}
  const rows=[]
  // The windscreen is a single swept pane. Keep the brow forward
  // of the pilot even on a tandem boat and run both braces outboard.
  for(const [z,v] of [[a,.035],[a+.267,.737],[a+.542,1],[b-.316,1],[b-.124,.814],[b,.046]]){
    const ring=[]
    for(let j=0;j<=16;j++){
      const angle=Math.PI*j/16
      const arch=j===0||j===16?0:Math.sin(angle)**.246
      ring.push([w*Math.cos(angle),y+rise*v*arch,z])
    }
    rows.push(ring)
  }
  m.grid(rows,ink.glass,'pane')
  if(m.near){
    for(const i of [0,4,5])m.tube(rows[i],.02,c.hull,'paint')
    for(const k of [1,15])m.tube(rows.map(r=>r[k]),.017,c.hull,'paint')
  }
}

function coachRoof(m,c,a,b,high){
  const {p}=m
  const y=p.freeboard+(high?.328:.212)
  const shell=[0,.12,.35,.65,.89,1].map((t,i)=>{
    const z=mix(a,b,t),r=hullSection(p,z),w=Math.min(p.beam*.325,r.x*.7)
    const top=y-(i===0?.089:i===1?.039:0)
    return {z,w,top,base:p.floor+.041}
  })
  const crown=wk=>[[-wk.w*.902,wk.top,wk.z],[0,wk.top+.038,wk.z],[wk.w*.902,wk.top,wk.z]]
  m.grid(shell.map(crown),c.base)
  for(const sign of [-1,1]){
    m.grid(shell.map(({z,w,top,base})=>[[w*sign,base,z],[w*sign*.902,top,z]]),c.base)
    if(m.near)m.tube(shell.map(({z,w,top})=>[w*sign*.907,top,z]),.015,c.rail)
  }
  for(const f of [shell[0],shell.at(-1)]){
    const [u,v,w]=crown(f),z=f.z
    m.quad([-f.w,f.base,z],[f.w,f.base,z],w,u,c.base)
    m.tri(u,v,w,c.base)
  }
  if(m.near){
    const centre=(a+b)*.5
    m.box([0,y+.041,centre],.493,.037,.414,ink.iron,'metal',.044)
    m.box([0,y+.063,centre],.453,.018,.372,ink.glass,'paint',.028)
    if(high)for(const s of [-1,1])for(let i=0;i<3;i++){
      const z=centre+(i-1)*.533,x=s*Math.min(p.beam*.307,hullSection(p,z).x*.644)
      m.beam([x-s*.094,y-.156,z],[x+s*.041,y-.156,z],.103,c.rail,'metal',.103,14)
      m.beam([x,y-.156,z],[x+s*.046,y-.156,z],.081,ink.glass,'paint',.081,14)
    }
  }
}

export function cockpit(m,c){
  const {p}=m,bridge=p.layout==='bridge',enclosed=p.layout==='house'||p.layout==='forward'&&p.key!=='day'
  const z=p.helm.p[2],aft=Math.max(...p.seats.map(v=>v.p[2]))
  if(bridge||enclosed){
    const a=z-(bridge?1.57:1.15),b=Math.min(p.stern-.217,aft+(bridge?.642:.519))
    wheelhouse(m,c,a,b,p.floor,bridge?p.platform-.074:p.roof)
    if(bridge)windscreen(m,c)
  }else if(p.layout==='race')raceDeck(m,c)
  else if(p.layout==='aft'){
    if(p.hull==='barge'){
      wheelhouse(m,c,p.bow+.728,z-1.11,p.floor,cabinTop(p))
      aftPlatform(m,c)
    }else coachRoof(m,c,p.bow+p.length*.192,p.seats.at(-1).p[2]-.876,true)
  }else if(!p.tiller)windscreen(m,c)
  if(p.layout==='cuddy'&&!c.classic)coachRoof(m,c,p.bow+p.length*.179,z-1.049,false)
  seating(m,c)
  helm(m,c)
}
