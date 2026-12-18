import {mix,TAU} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

function caseBox(m,x,y,z,w,d,h,colour){
  m.box([x,y+h*.432,z],w*.982,h*.864,d*.966,colour,'flat',.019)
  m.box([x,y+h*.913,z],w,h*.175,d,tint(colour,1.16),'flat',.018)
  if(!m.fine)return
  for(const s of [-1,1]){
    const u=x+w*s*.292
    m.box([u,y+h+.005,z],.028,.011,d+.009,ink.rubber,'flat')
    for(const k of [-1,1])m.box([u,y+h*.5,z+(d*.5-.005)*k],.028,h,.021,ink.rubber,'flat')
    m.box([x+w*.48*s,y+h*.641,z],.032,.038,d*.44,ink.steel,'metal')
  }
  m.box([x,y+h*.691,z+d*.5],.051,.067,.018,ink.iron,'metal')
}

function coil(m,x,y,z,r){
  const loops=m.fine?4:2
  for(let i=0;i<loops;i++){
    const t=r*(.43+.57*i/(loops-1))
    m.ring([x,y+.018,z],[0,1,0],t,r*.099,ink.rope,'cloth',14)
  }
  m.tube([[x,y+.022,z+r],[x+r,y+.019,z+r],[x+r*1.4,y+.011,z-r*.63]],.012,ink.rope,'cloth',5)
}
function pot(m,x,y,z,r,wood){
  const col=wood?0x96603c:0x556662,mat=wood?'wood':'metal'
  m.beam([x,y,z],[x,y+.037,z],r,col,mat,r,12)
  m.beam([x,y+.036,z],[x,y+.062,z],r*.865,0x374335,'flat',r*.88,11)
  for(let i=0;i<3;i++)m.ring([x,y+.099+i*.124,z],[0,1,0],r-i*.017,.013,col,mat,14)
  const n=m.fine?13:7
  for(let i=0;i<n;i++){
    const a=TAU*i/n,b=a+(wood?.012:.64)
    m.beam([x+r*Math.sin(a),y+.012,z+r*Math.cos(a)],
      [x+(r-.034)*Math.sin(b),y+.354,z+(r-.034)*Math.cos(b)],wood?.017:.009,col,mat,wood?.017:.009,4)
    if(m.fine&&!wood)m.beam([x+r*Math.sin(b),y+.012,z+r*Math.cos(b)],
      [x+(r-.034)*Math.sin(a),y+.354,z+(r-.034)*Math.cos(a)],.005,ink.rope,'cloth',.005,4)
  }
  m.ring([x,y+.322,z],[0,1,0],r*.52,.012,ink.rope,'cloth',12)
}

function tanks(m,x,y,z){
  for(const s of [-1,1]){
    const b=x+s*.097
    m.beam([b,y+.015,z],[b,y+.464,z],.078,0xb5c8c7,'metal',.077,11)
    m.beam([b,y+.454,z],[b,y+.518,z],.077,ink.steel,'metal',.029)
    m.box([b,y+.533,z],.104,.046,.042,ink.iron,'metal')
    for(const j of [0,1])m.beam([b,y+.132+j*.194,z],[b,y+.158+j*.194,z],.081,ink.black,'flat',.081)
    if(m.near)m.tube([[b,y+.54,z],[b+.046,y+.58,z+.067],[b+.091,y+.453,z+.108],
      [b+.036,y+.248,z+.099],[b,y+.194,z+.057]],.012,ink.orange,'flat')
  }
  m.box([x,y+.245,z-.069],.352,.461,.043,ink.iron,'flat',.021)
}

function oars(m,c,single){
  const {p}=m
  for(const s of single?[p.equipment.port?-1:1]:[-1,1]){
    const z=(p.bow+p.stern)*.5
    const x=s*p.beam*.395,y=p.freeboard+.029
    const a=z-p.length*.247,b=z+p.length*.247
    m.beam([x,y,a],[x,y,b],.022,c.wood,'wood',.017,6)
    m.beam([x,y,b-.129],[x,y,b],.023,c.rub,'flat')
    m.tube([[x-.032,y-.027,z],[x-.034,y+.044,z],[x+.034,y+.044,z],[x+.032,y-.027,z]],.009,c.rail)
    if(!single){
      m.grid([[a+.071,.022],[a-.041,.061],[a-.312,.072],[a-.353,.051]].map(([q,w])=>
        [[x-w,y,q],[x,y+.018,q],[x+w,y,q]]),c.wood,'wood')
      m.box([x,y+.011,a-.276],.146,.013,.034,c.stripe)
    }
  }
}

function benchGear(m,c){
  const {p}=m,fit=p.equipment.fit,x=p.equipment.port?-1:1
  const battery=p.drive==='electric'
  const y=p.floor,z=p.stern-.278,side=x*p.beam*.165
  caseBox(m,side,y,z,.28,.208,.197,battery?ink.iron:0xbb402c)
  m.beam([side+.076,y+.198,z],[side+.076,y+.212,z],.033,ink.black)
  if(m.near)m.tube([[side-.068,y+.18,z],[side-.056,y+.24,z+.092],
    [0,p.freeboard+.021,p.stern-.049],[0,p.freeboard-.042,p.stern+.088]],.009,ink.rubber,'flat',5)
  const first=p.seats.at(-1).p
  const fore=Math.max(p.sections[2].z+.215,Math.min(first[2]-.417,mix(p.bow,p.stern,.268)))
  const x0=first[0]>0?-.207:.207
  if(fit==='Oars & rope'||fit==='Landing pole')oars(m,c,fit==='Landing pole')
  if(fit==='Dive pair')tanks(m,x0,y,fore)
  else if(fit==='Lobster pots'||fit==='Willow baskets'||fit==='Trap boxes')pot(m,x0,y,fore,.191,true)
  else if(fit==='Market crates'){
    caseBox(m,x0,y,fore,.406,.318,.251,c.wood)
    caseBox(m,x0-.126,y+.252,fore+.019,.242,.275,.169,c.wood)
  }else if(fit==='Glass float'){
    m.beam([x0,y+.053,fore],[x0,y+.184,fore],.098,0x338587,'paint',.119,12)
    m.ring([x0,y+.172,fore],[0,1,0],.117,.016,ink.rope,'cloth',12)
  }else if(fit==='Slatted deck'){
    // Recess the slats into the sole, flush beneath the forward boots.
    for(let i=0;i<7;i++)m.box([0,y-.012,fore+i*.113],p.beam*.625,.034,.098,c.wood,'wood')
  }else if(fit!=='Oars & rope')caseBox(m,x0,y,fore,.318,.253,.168,fit==='Camp kit'?0x65754c:c.accent)
  if(m.fine)coil(m,x0,y+.004,first[2]+.289,.099)
}

function rod(m,c,side,i,angle=0){
  const {p}=m
  const z=p.stern-.498-i*.233
  const x=side*(hullSection(p,z).x-.089),y=p.freeboard
  const h=Math.min(p.height-.104,y+1.386)
  const start=[x*.94,y-.179,z-.113],foot=[x,y+.088,z],tip=[x+side*.05,h,z+.344+angle]
  m.beam(start,foot,.031,ink.iron,'metal',.029)
  m.beam(foot,tip,.014,c.accent,'flat',.004,6)
  if(!m.fine)return
  m.beam([x-side*.108,y+.218,z+.046],[x+side*.026,y+.218,z+.046],.044,ink.steel,'metal')
  m.beam([x-side*.103,y+.218,z+.046],[x-side*.103,y+.264,z+.045],.009,ink.iron)
  m.beam([x,y+.224,z+.107],tip,.0017,ink.rope,'flat',.0015,3)
  for(let j=1;j<=3;j++){
    const t=j*.249
    m.ring([mix(x,tip[0],t),mix(foot[1],h,t),mix(z,tip[2],t)+.011],[0,1,0],.012,.003,c.rail,'metal',6)
  }
}

function fishing(m,c){
  const {p}=m
  const side=p.equipment.port?-1:1
  const fit=p.equipment.fit
  const big=p.details.includes('outriggers')||fit==='Outriggers'
  const n=fit==='Twin rods'||fit==='Deep lines'||fit==='Twin outriggers'||p.equipment.trim>0?2:1
  if(m.near)for(const s of [-1,1])for(let i=0;i<n;i++)rod(m,c,s,i)
  if(big){
    for(const s of [-1,1]){
      const x=s*p.beam*.398
      const hinge=[x,p.freeboard+.062,p.helm.p[2]+.307]
      const base=[x*.952,p.freeboard+.516,p.helm.p[2]+.796]
      const tip=[s*p.beam*.478,p.height-.184,p.stern-.336]
      m.beam(hinge,base,.046,ink.steel,'metal',.029)
      m.beam(base,tip,.023,c.rail,'metal',.006)
      if(m.near)m.beam([x,p.freeboard,p.stern-.634],tip,.004,ink.rope,'flat',.004,3)
    }
  }
  if(!m.near)return
  if(fit==='Casting chair'){
    const z=mix(p.bow,p.stern,.241),y=p.floor+.164
    m.beam([0,y,z],[0,y+.334,z],.029,ink.steel)
    m.box([0,y+.366,z],.347,.082,.269,c.seat,'cloth',.042)
    m.box([0,y+.453,z+.107],.32,.149,.088,c.seat,'cloth',.033)
  }
  if(fit==='Live tank'||fit==='Bait tray'||p.layout==='house'||p.layout==='bridge'){
    const z=p.stern-.496,w=p.length>7?.68:.44,h=fit==='Bait tray'?.134:.323
    caseBox(m,side*.229,p.floor,z,w,.419,h,0x668a83)
    m.box([side*.229,p.floor+h+.013,z],w*.813,.023,.296,0x335666)
    if(m.fine)coil(m,-side*.438,p.floor,z-.113,.166)
  }
}

function drum(m,c,x,y,z,net){
  const w=net?.781:.577,r=net?.239:.168
  for(const s of [-1,1]){
    const a=x+s*w*.5
    m.loft([[a,y,z,.089,r*1.36],[a,y+r*1.52,z,.069,.153]],c.hull,'metal',.018)
    m.beam([a,y+r*1.29,z],[a-s*.041,y+r*1.29,z],r,c.rail,'metal',r,12)
  }
  m.beam([x-w*.5,y+r*1.29,z],[x+w*.5,y+r*1.29,z],r*.785,net?0x486f62:ink.iron,'metal',r*.785,12)
  if(m.near){
    const n=m.fine?13:5
    for(let i=0;i<n;i++)m.ring([x+w*((i+1)/(n+1)-.5),y+r*1.29,z],[1,0,0],r*.783,
      net?.018:.012,net&&i%3===0?ink.orange:ink.rope,'cloth',10)
    m.beam([x+w*.5,y+r*1.29,z],[x+w*.5+.103,y+r*1.29,z],.065,ink.iron,'metal')
  }
}

function derrick(m,c,side){
  const {p}=m
  const x=side*p.beam*.252,z=p.stern-p.length*.215,y=p.floor
  const boom=p.details.includes('crane')
  const h=Math.min(p.height-.331,y+(boom?1.687:1.083))
  const pivot=[x,h-.307,z],tip=[side*p.beam*.127,h+.175,p.stern-.342]
  const base=[x,y,z]
  const body=boom?0xd99d3b:c.hull
  m.beam(base,[x,y+.214,z],.196,ink.iron,'metal',.165,12)
  m.beam(base,pivot,.103,body,'metal',.079)
  m.beam(pivot,tip,boom?.093:.052,body,'metal',.049)
  m.beam([x,h-.84,z],[mix(x,tip[0],.54),h-.047,mix(z,tip[2],.54)],.039,ink.iron,'metal')
  m.beam(pivot,[x,h+.034,z],.041,body)
  m.beam([x,h+.028,z],tip,.009,c.rail)
  const hook=[tip[0],h-.415,tip[2]]
  m.beam(tip,hook,.009,ink.iron)
  if(m.near){
    m.ring(tip,[1,0,0],.059,.014,ink.iron)
    m.ring(hook,[1,0,0],.074,.013,ink.iron)
    m.box([hook[0],hook[1]+.116,hook[2]],.078,.093,.083,body,'metal')
    if(p.equipment.fit==='Cargo slings'){
      for(const side of [-1,1])m.beam(hook,[hook[0]+side*.214,y+.393,hook[2]],.011,ink.rope,'cloth')
    }
  }
}

function workboat(m,c){
  const {p}=m
  const {fit,port}=p.equipment
  const side=port?-1:1,gear=x=>p.details.includes(x)
  const aft=p.stern-.629,y=p.floor
  const open=p.hull==='barge'||p.hull==='tug'
  if(gear('pots')||gear('nets')){
    const heavy=fit==='Crab creels'||fit==='Seine drum'||gear('nets')
    const x=-side*(p.beam*.219)
    if(heavy)drum(m,c,0,y,aft-.346,true)
    if(m.near)for(let i=0;i<(heavy?1:3);i++){
      const z=i===2?aft-.595:aft
      if(fit==='Trap boxes')caseBox(m,x,y+(i===1?.326:0),z,.469,.478,.319,c.wood)
      else pot(m,x,y+(i===1?.356:0),z,.234,gear('pots')&&!heavy)
    }
  }
  if(gear('crane')||gear('winch'))derrick(m,c,side)
  if(gear('stack')){
    const z=p.helm.p[2]+.396,h=Math.min(p.height-.103,p.roof+.646)
    const low=p.roof+.041
    m.beam([0,low,z],[0,h,z],.224,ink.iron,'metal',.201,14)
    m.beam([0,h-.137,z],[0,h-.079,z],.212,c.stripe,'metal',.212,14)
    m.beam([0,h-.057,z],[0,h+.076,z],.211,ink.black,'metal',.241,14)
  }
  if(open){
    drum(m,c,-side*.396,y,aft-.472,false)
    for(const s of [-1,1]){
      const x=p.beam*.274*s,z=mix(p.bow,p.stern,.215)
      const q=hullSection(p,z).y
      for(const d of [-1,1]){
        m.beam([x+d*.134,q-.041,z],[x+d*.134,q+.18,z],.057,ink.iron)
        m.beam([x+d*.134,q+.16,z],[x+d*.134,q+.19,z],.073,ink.rubber)
      }
      if(m.near)m.beam([x-.214,q+.117,z],[x+.214,q+.117,z],.031,ink.steel)
    }
    if(m.near)caseBox(m,-side*.57,y,aft+.12,.581,.442,.311,c.wood)
  }
  if(m.fine)coil(m,side*.36,y,aft,.174)
}

function rescue(m,c){
  const {p}=m,side=p.equipment.port?-1:1
  const z=p.stern-.85,y=p.floor
  if(p.equipment.fit==='Recovery cradle'||p.details.includes('selfright')){
    for(const s of [-1,1]){
      const x=p.beam*.25*s
      m.beam([x,y,z-.53],[x,y+.53,z-.33],.043,ink.iron)
      m.beam([x,y+.53,z-.33],[x,y+.53,z+.41],.109,ink.orange,'flat',.109,11)
    }
    m.box([0,y+.489,z],p.beam*.516,.071,.793,c.base,'cloth',.021)
  }
  const r=p.helm.p[2]-.413,h=p.roof+.094
  if(m.near){
    const x=-side*.488
    m.box([x,h,r],.198,.123,.19,ink.iron,'metal')
    m.beam([x,h+.138,r+.108],[x,h+.175,r-.132],.118,c.base,'paint',.14,14)
    m.beam([x,h+.173,r-.126],[x,h+.177,r-.142],.116,ink.linen,'lamp',.127,14)
    if(p.equipment.fit==='Dive pair')tanks(m,side*.497,y,z-.426)
    else caseBox(m,side*.578,y,z-.239,.403,.382,.336,ink.orange)
    if(p.details.includes('selfright')){
      m.beam([0,h,r+1.022],[0,h+.341,r+1.029],.276,ink.orange,'flat',.219,14)
    }
  }
}

export function workingDeck(m,c){
  const {p}=m,fit=p.equipment.fit
  const has=name=>p.details.includes(name)
  if(p.tiller){
    if(m.near)benchGear(m,c)
    return
  }
  if(has('rods')||has('outriggers')||fit==='Rod racks'||fit==='Line fishing')fishing(m,c)
  if(has('pots')||has('nets')||has('crane')||has('stack'))workboat(m,c)
  if(has('rescue')||fit==='Searchlight'||fit==='Recovery cradle')rescue(m,c)
  else if(m.near&&fit==='Dive pair')tanks(m,p.equipment.port?-.344:.344,p.floor,p.stern-.376)
  if(!m.near)return
  if(has('tender')){
    const x=p.beam*.151,y=p.floor+.217,z=p.stern-1.13
    m.box([x,y-.086,z],.917,.196,1.739,c.base,'paint',.162)
    const path=[]
    for(let i=0;i<18;i++){
      const a=TAU*i/18
      path.push([x+.427*Math.sin(a),y,z+.861*Math.cos(a)])
    }
    m.tube(path,.125,c.rub,'flat',10,false,true)
    m.box([x,y+.028,z],.82,.068,.189,c.wood,'wood')
    m.tube([[x-.67,p.floor,z],[x-.49,y+.135,z],[x+.48,y+.135,z],[x+.67,p.floor,z]],.014,ink.rope)
  }
  if(fit==='Tackle locker'||fit==='Stern locker'||fit==='Cool box'||fit==='River cooler'||fit==='Deck locker')
    caseBox(m,p.equipment.port?-.294:.294,p.floor,p.stern-.362,.513,.391,.274,c.accent)
  if(fit==='Mooring line'||fit==='Tow line'||fit==='Pylon & rope')coil(m,0,p.floor,p.stern-.424,.162)
}
