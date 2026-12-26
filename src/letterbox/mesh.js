import {dist2,normal,sub,unit} from '../geo.js'
import {T} from '../surfaces.js'
import {hasReply} from './records.js'
import {available,clearStop} from './sites.js'

// Personal objects use the existing placed-object cache. Only one hunt
// can be open and the nine archive tins are distance culled before upload.
// Flying to inspect a search area never exposes the hidden case.
export function boxObjects(g,out){
  if(!g?.trailBoxes||!available(g)||g.flight||g.pilot||g.trainTrip)return
  const {pages,job}=g.trailBoxes
  function show(card,stop,k,state,range){
    if(dist2(g.p,stop.p)>range**2||!clearStop(g.space,stop))return
    const u=normal(unit(sub(stop.p,card.origin.p)))
    const id='letterbox/'+card.key+'/'+k+'/'+state
    out.push({id,type:'trailBox',p:stop.p,y:stop.y+(stop.kerb?.115:0),u,k,state})
  }
  if(job){
    show(job,job.red,'red',job.mask&1?'punched':'new',102)
    show(job,job.blue,'blue',job.mask&2?'punched':'new',102)
    if(job.mask)show(job,job.tin,'tin','sealed',job.mask===3?96:12)
  }
  for(let i=0;i<pages.length;i++){
    const page=pages[i]
    show(page,page.tin,'tin',hasReply(g.trailBoxes,i)?'reply':'read',62)
  }
}

const cream=0xfff3cb,brass=0xeab447,rim=0x173c39,shade=0x18282b
const wood=0x925337,red=0xcb3823,blue=0x0875ab,tin=0x347169
function sign(m,triangle,punched){
  const p=[0,0],ink=triangle?red:blue
  const metal=(q,y,w,h,d,c)=>m.box(q,y,w,h,d,c,T.metal)
  // A bent wire over a small weighted stand keeps the flags clear of
  // short grass. On a dam this same base fits inside the walking strip.
  m.pole(p,-.09,.155,.148,rim,T.metal,8,.105)
  m.pole(p,.04,1.04,.037,wood,T.wood,7,.03)
  for(const y of [.14,.48,.69,1.08])m.pole(p,y,.047,.041,cream,T.metal,8)
  m.pole(p,1.127,.063,.039,brass,T.metal,7,.022)
  for(const d of [-1,1]){
    const face=(x,y,z)=>[d*x,y,d*z]
    if(triangle){
      for(const [scale,depth,c] of [[1,.040,rim],[.91,.043,cream],[.71,.046,ink]]){
        const vertex=(x,y)=>face(x*scale,.872+y*scale,depth)
        m.tri(vertex(-.251,-.161),vertex(.251,-.161),vertex(0,.245),c,T.metal)
      }
    }else{
      for(const [r,z,c] of [[.221,.04,rim],[.201,.044,cream],[.156,.048,ink]])
        m.beam(face(0,.897,z-.005),face(0,.897,z),r,c,T.solid,20,r,true)
    }
    // A punched ticket has a brass centre visible from both directions.
    m.beam(face(0,.87,.049),face(0,.87,.063),.048,punched?brass:cream,T.metal,9,.048,true)
    if(punched)m.beam(face(0,.87,.065),face(0,.87,.068),.023,shade,T.metal,8,.023,true)
    metal([0,.053*d],.584,.131,.082,.027,brass)
    metal([0,.069*d],.625,.086,.015,.005,shade)
  }
  for(const s of [-1,1]){
    m.beam([s*.189,.04,0],[s*.078,.022,.078],.04,shade,T.metal,6)
    m.beam([s*.188,.04,0],[s*.053,.066,-.064],.038,rim,T.metal,6)
  }
}

function caseModel(m,state){
  const paint=state==='read'?wood:red
  const bar=(x,z,y,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t)
  // A small enamel dispatch case strapped to a pair of treated runners.
  // Cream stripes carry round both ends for an approach from behind.
  for(const x of [-.172,.172])bar(x,0,-.074,.068,.153,.386,wood,T.wood)
  bar(0,0,.064,.478,.206,.319,tin)
  for(const z of [-.163,.163]){
    bar(0,z,.136,.372,.086,.015,rim)
    bar(0,z,.152,.306,.054,.019,cream)
    for(let i=-1;i<=1;i++)bar(i*.038,z*1.07,.161,.019,.033,.008,rim)
  }
  for(const side of [-1,1]){
    bar(side*.238,0,.101,.017,.067,.118,brass)
    bar(side*.257,0,.13,.025,.024,.128,shade)
    for(const d of [-1,1])bar(side*.236,d*.158,.067,.019,.21,.019,brass)
  }
  bar(0,0,.263,.503,.018,.35,rim)
  bar(0,0,.281,.498,.048,.344,paint)
  bar(0,0,.329,.44,.012,.29,paint)
  for(const x of [-.173,.173]){
    bar(x,0,.301,.036,.046,.35,cream,T.cloth)
    for(const side of [-1,1]){
      bar(x,side*.177,.209,.036,.128,.012,cream,T.cloth)
      bar(x,side*.186,.225,.06,.036,.012,brass)
    }
  }
  m.pole([0,0],.342,.012,.083,brass,T.metal,14)
  m.pole([0,0],.354,.006,.058,rim,T.metal,14)
  for(const d of [-1,1]){
    m.tri([0,.365,.051*d],[.021,.365,0],[-.021,.365,0],d===1?cream:red)
    m.tri([0,.365,.051*d],[-.021,.365,0],[.021,.365,0],d===1?cream:red)
  }
  // A raised postal flag clears the grass. It folds along the runner
  // after the letter has been collected and rises again for a reply.
  const up=state!=='read'
  const flag=(x,y,z)=>up?[.249+x,.21+y,z-.105]:[.249+x,.21-z,-.105+y*.45]
  m.beam([.222,.21,-.105],[.279,.21,-.105],.035,brass,T.metal,9,.035,true)
  m.beam(flag(0,0,0),flag(0,.466,0),.011,cream,T.metal,7)
  const plate=(a,b,c,d,colour)=>{
    for(const delta of [-.008,.008]){
      const p=flag(delta,a,c),q=flag(delta,b,c),r=flag(delta,b,d),v=flag(delta,a,d)
      m.tri(p,delta>0?q:v,r,colour,T.metal)
      m.tri(p,r,delta>0?v:q,colour,T.metal)
    }
  }
  plate(.368,.456,.006,.119,red)
  plate(.389,.435,.119,.144,brass)
  if(state==='reply'){
    // A standing envelope identifies either eligible return tin.
    bar(0,-.132,.336,.268,.171,.023,cream,T.paper)
    for(const x of [-.132,.132])m.beam([x,.499,-.113],[0,.413,-.113],.006,wood,T.solid,5)
    m.beam([0,.413,-.117],[0,.413,-.092],.028,red,T.solid,9,.028,true)
    bar(0,-.149,.392,.103,.061,.013,red,T.paper)
  }
}

export function drawBox(m,{k,state}){
  if(k==='tin')caseModel(m,state)
  else sign(m,k==='red',state==='punched')
}
