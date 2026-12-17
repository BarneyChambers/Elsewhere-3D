import {mix} from '../../Elsewhere/src/math.js'
import {M,black,white,ivory,steel,rubber,iron,chrome,brass,signs,sweep} from './mesh.js'
import {frontFace,head,inset,plate} from './face.js'
import {window} from './glass.js'
import {shell,handle} from './skin.js'
import {mark} from './equipment.js'
import {rearChassis} from './commercial.js'

const hazard=0xefad32
function busDoor(m,p,x,side,w,bottom,top){
  const z=side*(p.w+.026)
  const h=top-bottom,y=(top+bottom)/2
  m.box(x,y,z,w,h,.045,black,M.rubber)
  for(const s of signs){
    const dx=x+s*w*.246
    m.box(dx,y,z+side*.026,w*.465,h-.051,.018,steel,M.steel)
    m.box(dx,y+.064,z+side*.039,w*.376,h-.33,.016,0x262c33,M.glass)
    if(m.near){
      m.box(dx,y-.025,z+.052*side,w*.386,.036,.022,iron,M.steel)
      m.box(dx+s*w*.125,y-.045,z+.058*side,.024,.57,.031,hazard,M.steel)
    }
  }
}
function ventilators(m,p,a,b){
  const {formCut:i,roof,w}=p
  const l=b-a,mid=(a+b)/2
  if(i===0){
    for(let j=0;j<3;j++){
      const x=mid+l*(j-1)*.316
      m.block(x,roof+.063,0,.551,.16,w*1.326,.056,steel,M.steel)
      m.block(x,roof+.144,0,.633,.058,w*1.431,.047,ivory,M.matte)
    }
    return
  }
  if(i===2){
    for(const s of signs){
      m.block(mid,roof+.081,w*.726*s,l*.826,.19,w*.267,.126,white,M.paint,.076)
      if(m.near)for(let j=0;j<5;j++)m.box(mid+l*(j*.145-.29),roof+.181,w*.726*s,l*.128,.018,w*.162,rubber,M.grille)
    }
    m.block(mid,roof+.018,0,l*.711,.076,w*1.066,.15,0x334655,M.glass)
    for(let j=0;j<4;j++)m.box(mid+l*(j*.179-.2685),roof+.061,0,.052,.026,w*1.066,chrome,M.chrome)
    return
  }
  const x=mid+(i===1?-.18:.099)*l,span=l*(i===1?.483:.684)
  m.block(x,roof+.114,0,span,.264,w*1.636,.224,i===1?0xb8bcb4:white,i===1?M.steel:M.paint,.09)
  if(!m.near)return
  for(const s of signs){
    m.box(x,roof+.122,s*w*.821,span*.743,.102,.015,iron,M.grille)
    for(let j=0;j<5;j++)m.box(x+span*(j-2)*.13,roof+.123,s*w*.829,.046,.121,.019,steel,M.steel)
  }
  for(let j=0;j<3;j++){
    const u=x+(j-1)*span*.264
    m.disk([u,roof+.247,0],.363,0x343832,M.grille,16,1)
    m.disk([u,roof+.25,0],.103,steel,M.steel,9,1)
  }
}

function upperSaloon(m,p){
  const {a,b,back,wind,terrace,base,crown}=p.upstairs
  const {w,roof,formCut:i}=p
  const mid=(back+wind)/2,span=wind-back,full=i===0
  m.block(mid,(roof+crown)*.5-.028,0,span+.105,roof-crown+.078,w*1.964,full?.142:.116,white,M.paint,.064)
  for(const [x,u] of [[a,back],[b,wind]]){
    window(m,[x,base,-w+.041],[x,base,w-.041],[u,crown,w-.045],[u,crown,-w+.045],
      {trim:full?ivory:rubber,rail:full?M.matte:M.steel,frame:full?.074:.059,split:full||i===3})
    for(const s of signs)m.bar([x,base,s*(w-.034)],[u,crown,s*(w-.056)],.11,.098,white,M.paint)
  }
  if(terrace){
    // Open observation platform with a stair rail, two transverse benches
    // and a glazed vestibule. The walkable roof also stops at this screen.
    const x=a-terrace,q=(x+a)/2
    m.box(q,base+.001,0,terrace,.036,w*1.893,0x624d35,M.wood)
    for(const s of signs){
      const z=s*(w-.064)
      m.box(q,base+.148,z,terrace,.275,.112,white,M.paint)
      m.box(q,base+.301,z,terrace,.051,.116,ivory,M.matte)
      for(const h of [.476,.724])m.bar([x,base+h,z],[a,base+h,z],.046,.047,chrome,M.chrome)
      for(let j=0;j<5;j++)m.box(x+terrace*j/4,base+.509,z,.047,.486,.047,chrome,M.chrome)
      m.block(x+.232,base+.293,z*.641,.371,.133,.511,.037,0x613b28,M.fabric)
      m.block(x+.117,base+.446,z*.641,.104,.441,.51,.047,0x613b28,M.fabric)
      m.box(x+.231,base+.128,z*.641,.114,.244,.443,iron,M.steel)
    }
    m.box(x,base+.143,0,.099,.294,w*1.951,white,M.paint)
    for(const h of [.476,.724])m.box(x,base+h,0,.051,.048,w*1.924,chrome,M.chrome)
    m.box(x,base+.51,0,.048,.493,.049,chrome,M.chrome)
    m.box(a-.017,(base+crown)*.5,0,.042,crown-base,.031,chrome,M.steel)
    m.box(a-.041,base+.381,.181,.041,.057,.212,chrome,M.chrome)
    m.box(q,base+.126,0,terrace*.789,.218,.182,iron,M.steel)
    m.box(q,base+.426,0,terrace*.789,.047,.047,chrome,M.chrome)
    for(const d of signs)m.box(q+terrace*.371*d,base+.297,0,.045,.26,.047,chrome,M.chrome)
  }
  for(const s of signs){
    busRow(m,p,a,b,s,base,crown,p.upstairs)
    m.box(mid,crown+.019,s*(w-.029),span,.066,.081,full?ivory:rubber,full?M.matte:M.rubber)
    m.box((a+b)/2,base-.009,s*(w-.006),b-a,.053,.052,i===3?ivory:chrome,i===3?M.matte:M.chrome)
    if(i===3&&m.near){
      const x=(a+b)/2
      m.block(x,base-.194,s*(w+.026),(b-a)*.619,.304,.049,.027,ivory,M.matte)
      m.sideText(x,base-.194,s*(w+.054),Math.min(2.016,(b-a)*.412),.218,56,0x762924)
    }
  }
  ventilators(m,p,back,wind)
}

function sunshade(m,p,a,b,h){
  const {formCut:i,w}=p
  if(i===0)return
  const x=i===3?a+.159:b-(b-a)*(i===1?.286:.445),end=i===3?x+(b-a)*.421:b-.142
  const y=Math.max(h+1.058,p.roof-.046)
  const n=Math.round((end-x)/.311)
  for(const s of signs){
    const z=s*(w-.077)
    for(const t of [x,(x+end)/2,end])m.bar([t,h+.257,z],[t,y,z],.049,.054,chrome,M.chrome)
    m.box((x+end)/2,y-.048,z,end-x,.104,.047,ivory,M.fabric)
  }
  for(let j=0;j<n;j++){
    const u=mix(x,end,j/n),v=mix(x,end,(j+1)/n)
    for(const s of signs)m.quad([u,y,w*s],[u,y+.07,0],[v,y+.07,0],[v,y,w*s],
      j%2?ivory:white,j%2?M.fabric:M.secondary)
  }
}

function busRow(m,p,lo,hi,side,bottom,top,upper){
  const gap=hi-lo
  if(gap<.074)return
  const {w}=p
  const tram=p.key==='trolley',jeep=p.key==='jeepney'
  const spacing=tram?[.657,.784,.988,.579][p.formCut]:p.key==='school'?.657:jeep?.811:[.861,1.118,1.451,1.037][p.formCut]
  const count=Math.max(1,Math.round(gap/(spacing*p.layout.window)))
  const z=side*(w-.008)
  for(let j=0;j<count;j++){
    const x=lo+gap*j/count,end=lo+gap*(j+1)/count
    const a=[x,bottom,z],b=[end,bottom,z]
    const r=upper?mix(upper.back,upper.wind,(j+1)/count):end,l=upper?mix(upper.back,upper.wind,j/count):x
    const c=[r,top,z-.047*side],d=[l,top,z-.047*side]
    if(tram&&p.formCut===2&&hi<=p.doorB+.011){
      const post=0x783622
      m.bar(a,d,.078,.092,post,M.wood)
      m.bar(b,c,.034,.088,brass,M.chrome)
      for(const h of [.112,.237])m.box((x+end)/2,bottom+h,z,end-x,.036,.038,brass,M.chrome)
      const canvas=(j+p.motto)%3===0?.276:.132
      m.box((x+end)/2,top-canvas/2,z-.044*side,end-x,canvas,.075,ivory,M.fabric)
      if(m.near){
        m.beam([x,top-canvas,z],[end,top-canvas,z],.047,0xac6c37,M.fabric)
        for(const t of [.17,.83])m.box(mix(x,end,t),top-canvas*.52,z+.008*side,.041,canvas+.111,.024,post,M.fabric)
      }
      continue
    }
    if(jeep&&hi<=p.doorB+.011){
      m.bar(a,d,.063,.069,chrome,M.chrome)
      for(const y of [bottom+.103,bottom+.221,top-.081])m.box((x+end)/2,y,z,end-x,.033,.032,chrome,M.chrome)
      continue
    }
    window(m,a,b,c,d,{trim:tram?0x924523:iron,rail:tram?M.wood:M.steel,frame:tram?.072:.049,normal:[0,0,side]})
    if(tram)m.bar(a,d,.037,.044,brass,M.chrome)
    if(m.near&&(p.formCut!==2||tram||p.key==='school')){
      const h=upper?.69:.73,y=mix(bottom,top,h)
      m.bar([mix(x,l,h),y,z-.023*side],[mix(end,r,h),y,z-.023*side],.028,.027,steel,M.steel)
      if(upper)m.bar([x+.044,bottom,z-.087*side],[l+.044,top,z-.109*side],.104,.044,0x564d48,M.fabric)
    }
  }
}
function sightseeing(m,p,a,b){
  const {top,w}=p
  const x=(a+b)*.5,l=b-a,h=top+.36
  sunshade(m,p,a,b,h)
  const fabric=[0xd0402a,0x2b5677,0xb56927,0x376f68][p.design.index]
  m.box(x,h-.095,0,l,.186,w*1.969,iron,M.tread)
  window(m,[b,h,-w+.073],[b,h,w-.073],[b-.191,h+.782,w-.096],[b-.191,h+.782,-w+.096],
    {split:true,trim:chrome,frame:.041})
  m.block(a+.041,h+.237,0,.113,.533,w*1.924,.031,white,M.paint)
  for(const s of signs){
    const z=s*(w-.069)
    m.box(x,h+.143,z,l,.292,.098,white,M.paint)
    m.box(x,h+.327,z,l,.099,.104,ivory,M.secondary)
    m.bar([a+.02,h+.597,z],[b-.133,h+.597,z],.048,.049,chrome,M.steel)
    m.bar([b,h,z],[b-.191,h+.782,z],.055,.065,chrome,M.steel)
    const n=Math.ceil(l/1.136)
    for(let i=0;i<=n;i++){
      const u=mix(a+.043,b-.169,i/n)
      m.box(u,h+.466,z,.041,.267,.047,chrome,M.steel)
    }
    const count=Math.floor(l/.793)
    for(let i=0;i<count;i++){
      const seat=a+.329+i*(l-.311)/count
      if(s>0&&i<2)continue
      const d=s*w*.57
      m.box(seat,h+.432,d,.114,.493,w*.696,fabric,M.fabric)
      if(m.near){
        m.box(seat+.144,h+.235,d,.421,.087,w*.699,fabric,M.fabric)
        m.box(seat+.101,h+.107,d,.127,.214,.393,iron,M.steel)
        m.box(seat,h+.711,d,.128,.073,w*.638,ivory,M.matte)
        if(m.fine)m.box(seat,h+.436,d,.124,.471,.028,rubber,M.rubber)
      }
    }
  }
  if(m.near){
    m.box(a+.749,h+.02,.51,1.197,.028,.782,rubber,M.matte)
    m.box(a+.731,h+.525,.095,1.328,.051,.045,chrome,M.steel)
    for(let i=0;i<3;i++)m.box(a+.117+i*.63,h+.274,.095,.05,.537,.052,chrome,M.steel)
    for(let i=0;i<4;i++)m.box(a+1.232-i*.193,h+.041,.509,.035,.024,.676,steel,M.steel)
    m.endText(a-.019,h+.263,0,w*1.096,.239,58,ivory)
  }
}
// The arched summer roof and the clerestories share a wooden cornice.
// The open car has real openings between its posts and folded blinds.
function clerestory(m,p,x,l){
  const {roof,w,formCut:i}=p,mahogany=0x773f22
  m.block(x,roof+.034,0,l+.26,.105,w*2.131,.156,mahogany,M.wood,.046)
  for(const s of signs){
    m.box(x,roof+.071,w*1.06*s,l-.086,.053,.034,brass,M.chrome)
    m.bar([x-l*.494,roof-.229,w*s],[x+l*.493,roof-.229,w*s],.087,.054,ivory,M.matte)
  }
  if(i===1){
    // Barrel vault with a transverse brass band over each set of benches.
    const row=u=>[-1,-.888,-.604,0,.604,.888,1].map(t=>[u,roof+.073+.259*Math.sqrt(1-t*t),w*t])
    const a=x-l*.503,b=x+l*.503
    const end=u=>m.fan([...row(u),[u,roof+.052,0]],mahogany,M.wood)
    end(a);end(b)
    sweep(m,[row(a),row(b)],ivory,M.matte)
    if(m.near)for(let j=0;j<=6;j++){
      const u=mix(a,b,j/6),edge=row(u)
      for(let t=1;t<edge.length;t++)m.bar(edge[t-1],edge[t],.028,.053,brass,M.chrome)
    }
    return
  }
  if(i===2){
    // A low, lightweight roof over an open-sided excursion car.
    m.block(x,roof+.097,0,l+.096,.093,w*1.863,.122,ivory,M.matte,.048)
    for(const s of signs)m.box(x,roof+.157,w*.769*s,l*.883,.076,.043,mahogany,M.wood)
    for(const t of [-.3,0,.3]){
      const u=x+l*t
      m.beam([u,roof+.139,0],[u,roof+.258,0],.166,brass,M.chrome,8,.104)
      m.beam([u,roof+.251,0],[u,roof+.306,0],.184,mahogany,M.wood,8,.126)
    }
    return
  }
  const span=i===3?l*.293:l*.902
  for(const u of i===3?[x-l*.238,x+l*.238]:[x]){
    const r=i===3?.719:.589,h=i===3?.454:.271
    m.block(u,roof+.081+h*.5,0,span,h,w*r*2,.052,0x2b393c,M.glass)
    m.block(u,roof+.091+h,0,span+.296,.116,w*(2*r+.171),.136,ivory,M.matte,.037)
    const n=Math.round(span/.427)
    for(const s of signs){
      const z=s*w*r
      m.box(u,roof+.071+h,z,span,.047,.042,mahogany,M.wood)
      for(let j=0;j<=n;j++)m.box(u+span*(j/n-.5)*.984,roof+.075+.5*h,z,.046,h,.054,mahogany,M.wood)
    }
    if(m.near)for(const d of [-1,0,1])m.box(u,roof+.159+h,w*.422*d,span,.041,.048,mahogany,M.wood)
  }
}
function roofBasket(m,p,x,l){
  const {roof,w}=p
  const a=x-l*.433,b=x+l*.433,h=roof+.063
  for(const s of signs){
    const z=w*s*.892
    for(const y of [h,h+.202])m.box(x,y,z,l*.869,.039,.042,chrome,M.chrome)
    for(let i=0;i<=6;i++)m.box(mix(a,b,i/6),h+.066,z,.043,.284,.045,chrome,M.chrome)
  }
  for(const u of [a,b])m.box(u,h+.202,0,.044,.041,1.787*w,chrome,M.chrome)
  if(m.near){
    for(let i=0;i<=9;i++)m.box(mix(a,b,i/9),h,0,.056,.044,1.786*w,chrome,M.chrome)
    for(let i=0;i<p.kit.luggage;i++){
      const u=a+.464+i*.623
      m.block(u,h+.182,0,.62,.286,1.363*w,.071,i%2?0x82624b:0x42646f,M.fabric,.049)
      m.box(u,h+.175,0,.043,.314,1.38*w,0x372923,M.fabric)
    }
  }
}
function busFace(m,p,belt){
  const {sill,F,front,w,floor}=p
  const h=floor+.312,v=sill-.227
  const classic=p.key==='trolley',newer=p.design.index===3,edge=classic?brass:chrome
  m.block(F-.082,v,0,.222,.218,w*1.964,.05,belt,M.matte)
  m.box(F+.009,v-.156,0,.052,.041,w*1.912,belt,M.matte)
  m.block(F-.014,floor+.063,0,.223,.201,w*2.007,.076,classic?iron:rubber,M.rubber)
  m.box(F+.071,floor+.154,0,.061,.033,w*1.819,edge,M.steel)
  inset(m,F+.019,h+.04,0,w*.699,.298,M.grille,iron,steel)
  if(m.near){
    for(let j=-2;j<=2;j++)m.box(F+.046,h+.048+j*.051,0,.024,.021,w*.633,steel,M.steel)
    m.endText(F+.034,v,0,w*.882,.128,classic?57:56,ivory)
    m.box(F+.021,sill-.043,0,.048,.052,w*1.842,steel,M.steel)
  }
  plate(m,p,F+.106,floor+.063)
  for(const s of signs){
    const z=w*s
    m.bar([front-.073,v,z*.994],[F+.026,v,z*.926],.222,.086,belt,M.matte)
    if(classic){
      head(m,F+.031,h+.082,z*.677,.141,M.head,ivory,brass,.127)
      m.box(F+.024,h-.092,z*.707,.059,.049,.118,hazard,s<0?M.left:M.right)
    }else{
      m.block(F-.009,h+.039,z*.655,.154,.292,w*.572,.046,steel,M.steel)
      if(newer){
        for(let j=0;j<2;j++)head(m,F+.073,h+.048,z*(.492+.18*j),.086,M.head,ivory,chrome,.071)
      }else{
        inset(m,F+.073,h+.043,z*.599,w*.381,.201,M.head,ivory,chrome)
        m.box(F+.094,h+.042,z*.603,.017,.19,.025,steel,M.steel)
      }
      m.box(F+.072,h+.041,z*.853,.064,.196,w*.097,hazard,s<0?M.left:M.right)
      m.box(F-.028,h+.033,z*.941,.164,.176,.039,hazard,s<0?M.left:M.right)
      if(m.near)m.box(F+.072,h-.074,z*.669,.025,.026,.412,rubber,M.rubber)
    }
    const at=(u,t)=>[mix(front,p.crown-.031,t)+.025,mix(sill,p.top,t),z*u]
    m.bar(at(.589,.022),at(.198,.201),.022,.029,rubber,M.rubber)
    m.bar(at(.377,.161),at(.077,.243),.028,.033,rubber,M.rubber)
  }
}
// High deck coaches have a separate luggage hold below the passenger
// floor, a windscreen that curls back into the roof and a continuous
// ribbon of glazing. All of it fits between the two actual door pillars.
function touring(m,p){
  const {w,roof,front,crown,top,sill,doorB,R}=p
  const start=R+.103,end=front-.041,rear=R+.228
  const length=doorB-start,wind=crown-.031
  const belt=[0xc28b30,0xaf322a,0x226994,0x2e837b][p.design.index]
  const high=sill+(top-sill)*.282
  const roofL=wind-rear+.204,mid=(rear+wind)/2
  const panels=Math.max(3,Math.round(length/([1.21,1.483,2.036,1.746][p.formCut]*p.layout.window)))
  m.block(mid,top+(roof-top)*.38,0,roofL,roof-top+.052,w*1.978,.132,white,M.paint,.087)
  ventilators(m,p,rear,wind)
  m.box(start+length*.5,sill+.138,0,length,.299,w*1.92,iron,M.rubber)
  window(m,[front,sill,-w+.061],[front,sill,w-.061],[wind,top,w-.072],[wind,top,-w+.072],
    {trim:rubber,rail:M.rubber,screen:true,frame:.082})
  window(m,[start,sill,-w+.067],[start,sill,w-.067],[rear,top,w-.076],[rear,top,-w+.076],
    {blind:true})
  const rearWindow=rear-.057
  window(m,[rearWindow-.022,high,-w+.133],[rearWindow-.022,high,w-.133],
    [rear-.018,top,w-.137],[rear-.018,top,-w+.137],{trim:rubber,rail:M.rubber})
  for(const s of signs){
    const z=w*s
    const edge=(i,upper)=>upper?mix(rear+.237,doorB-.023,i/panels):mix(start+.687,doorB-.492,i/panels)
    const at=(x,y)=>[x,y,z-s*.044*(y-sill)/(top-sill)]
    const trim={trim:rubber,rail:M.rubber,normal:[0,0,s],frame:.037}
    const topL=at(edge(0,true),top),bottomL=at(edge(0,false),high)
    m.quad(at(start,sill),at(doorB,sill),at(doorB,high),at(start,high),white,M.paint)
    m.quad(at(start,high),bottomL,topL,at(rear,top),white,M.paint)
    m.tri(at(doorB,high),at(doorB,top),at(edge(panels,false),high),black,M.rubber)
    for(let i=0;i<panels;i++){
      const a=edge(i,false),b=edge(i+1,false),c=edge(i+1,true),d=edge(i,true)
      window(m,at(a,high),at(b,high),at(c,top),at(d,top),trim)
      if(m.near)m.bar([a,high,z-s*.086],[d,top,z-s*.109],.163,.061,0x625652,M.fabric)
    }
    m.bar(at(start,sill),at(rear,top),.154,.132,white,M.paint)
    m.bar(at(front,sill),at(wind,top),.182,.136,black,M.rubber)
    m.bar(at(rear,top),at(wind,top),.095,.116,rubber,M.rubber)
    m.door(s,()=>{
      if(s<0)busDoor(m,p,(doorB+end)/2,s,end-doorB,p.floor,top-.166)
      else{
        m.box((doorB+end)/2,sill-.195,z,end-doorB,.423,.045,white,M.paint)
        handle(m,p,doorB+.167,s)
      }
      window(m,at(doorB,sill),at(end,sill),at(wind,top),at(doorB,top),{...trim,blind:s<0})
    })
    for(let j=0;j<2;j++){
      const q=(t,f)=>[start+length*t,sill-.403+.727*(1-t)**2+.126*f+.183*j,z+s*.024]
      for(let k=0;k<8;k++){
        const a=k/8,b=(k+1)/8,f=j?.38:1
        m.quad(q(a,0),q(b,0),q(b,f),q(a,f),j?chrome:belt,j?M.chrome:M.matte)
      }
    }
    m.box(doorB-.231,sill+.18,z+s*.011,.439,high-sill,.045,iron,M.steel)
    m.box(R-.014,sill+.07,z*.86,.047,.843,.133,0x9a2019,M.tail)
    if(!m.near)continue
    m.sideText(start+length*.652,sill+.181,z+s*.029,Math.min(length*.292,1.922),.228,58,belt)
    m.bar([wind,top-.128,z-s*.04],[front+.132,top-.341,z+s*.153],.076,.091,white,M.paint)
    m.block(front+.123,top-.537,z+s*.153,.179,.442,.174,.04,white,M.paint)
    m.box(front+.032,top-.531,z+s*.153,.017,.376,.143,0x596065,M.chrome)
    for(let j=0;j<4;j++){
      const rearWheel=p.axles.at(-2)
      const x=mix(rearWheel+p.arch+.058,p.axles.at(-1)-p.arch-.058,(j+.5)/4)
      const l=(p.axles.at(-1)-rearWheel-2*p.arch-.116)/4
      m.box(x,.688,z+.005*s,l-.021,.531,.033,white,M.paint)
      m.box(x,.842,z+.028*s,.183,.052,.023,iron,M.steel)
      m.box(x,.401,z+.015*s,l-.012,.051,.042,chrome,M.chrome)
    }
    for(let j=0;j<9;j++)m.box(R+.561,.55+j*.061,z+.026*s,.711,.031,.019,rubber,M.grille)
    for(let x=start+.966;x<doorB-.423;x+=.861){
      m.box(x,high+.061,z*.633,.133,.691,.674,0x414b55,M.fabric)
      m.box(x,high+.376,z*.633,.142,.161,.632,ivory,M.matte)
    }
  }
  busFace(m,p,belt)
  rearChassis(m,p)
  for(let j=0;j<9;j++)m.box(R-.031,p.floor+.346+j*.06,0,.052,.042,w*1.329,iron,M.grille)
}
export function omnibus(m,p){
  const {F,R,roof,w,sill,top,key,doorA,doorB,front,axles}=p
  const school=key==='school',double=key==='double'
  const open=key==='sightseeing',tram=key==='trolley',jeep=key==='jeepney'
  const belt=school?0x252525:tram?0xe4bc70:jeep?0xe9be31:double||open?0xf3e1ad:0x2e6193
  const start=R+.091,end=front-.041
  shell(m,p)
  if(key==='tourbus')return touring(m,p)
  const x1=R+.082,x2=front-.142
  const h=double||open?top+.342:roof
  const mid=(x1+x2)/2,span=x2-x1
  m.block(mid,h-(h-top)*.5,0,span+.079,h-top+.044,w*1.962,.079,white,M.paint,.05)
  if(!open&&!double)m.block(mid,roof-.047,0,span+.107,.146,1.993*w,.136,white,M.paint,.049)
  if(double){
    m.block(mid,top+.185,0,span+.099,.387,w*1.996,.047,white,M.paint)
    m.box(mid,top+.375,0,span,.071,w*1.905,0x4c4640,M.fabric)
  }
  const beam=school?.079:.056
  const windback=p.crown-.031
  window(m,[front,sill-.009,-w+.081],[front,sill-.009,w-.081],[windback,top,w-.073],[windback,top,-w+.073],
    {split:true,screen:true,trim:rubber,rail:M.rubber,frame:.064})
  window(m,[x1,sill,-w+.031],[x1,sill,w-.031],[x1+.036,top,w-.031],[x1+.036,top,-w+.031],{split:true,trim:iron,rail:M.steel})
  const destination=school?mark.school:mark.citybus+p.motto
  const signX=Math.max(windback,x2+.086)+.043,signY=top+.153
  const hue=tram?0x632518:school?0xe7a833:0x121619
  m.block(signX-.085,signY,0,.177,.376,w*1.947,.074,tram?brass:steel,M.steel)
  m.block(signX-.023,signY,0,.091,.339,w*1.876,.042,hue,M.matte)
  m.endText(signX+.027,signY,0,w*(school?1.292:1.719),school?.242:.322,destination,school?black:tram?ivory:0xffa71c)
  if(open)sightseeing(m,p,x1,x2)
  else if(tram)clerestory(m,p,mid,span)
  else if(jeep)roofBasket(m,p,mid,span)
  else if(double)upperSaloon(m,p)
  else if(!school)ventilators(m,p,x1,x2)
  for(const s of signs){
    const z=s*w
    const gate=s<0&&p.cabover
    const divider=doorB
    const stripe=(lo,hi)=>{
      m.box((lo+hi)/2,sill-.209,z,hi-lo,.256,.044,belt,M.matte)
      m.box((lo+hi)/2,sill-.394,z,hi-lo,beam,.038,belt,M.matte)
      m.box((lo+hi)/2,sill+.002,z,hi-lo,.041,.039,iron,M.steel)
    }
    if(gate&&!tram){stripe(x1,mid-.622);stripe(mid+.622,divider)}
    else stripe(x1,divider)
    if(tram||jeep){
      for(const y of [sill-.453,sill-.622]){
        m.box((x1+divider)/2,y,z+.028*s,divider-x1,.041,.042,tram?brass:chrome,M.chrome)
      }
      if(m.near&&tram)for(let x=x1+.124;x<divider-.071;x+=.246){
        m.box(x,sill-.502,z+.015*s,.031,.261,.023,0x804027,M.wood)
      }
    }
    if(!school){
      m.box(signX+.019,top+.173,z*.851,.068,.092,.112,iron,M.steel)
      m.box(signX+.048,top+.173,z*.851,.034,.068,.081,hazard,M.reflector)
    }
    m.box(mid,top-.001,z*.961,span,.062,.085,chrome,M.steel)
    m.bar([x1,sill,z-.018*s],[x1+.037,top,z-.041*s],.105,.104,white,M.paint)
    m.bar([front,sill,z-.077*s],[windback,top,z-.068*s],.118,.112,white,M.paint)
    const midGate=gate&&!tram
    if(midGate){
      busRow(m,p,start,mid-.628,s,sill,top,false)
      busRow(m,p,mid+.628,divider,s,sill,top,false)
      busDoor(m,p,mid,s,1.24,p.floor,top)
    }else busRow(m,p,start,divider,s,sill,top,false)
    if(gate){
      m.door(s,()=>busDoor(m,p,(divider+end)/2,s,end-divider,p.floor,top))
      if(m.near){
        for(let j=0;j<3;j++)m.box((divider+end)/2,p.floor+.059+j*.166,z+s*(-.145-j*.184),end-divider,.123,.203,iron,M.tread)
        m.bar([divider+.096,p.floor+.21,z-.13*s],[divider+.096,top,z-.16*s],.037,.041,hazard,M.steel)
      }
    }
    else m.door(s,()=>{
      stripe(divider,end)
      busRow(m,p,divider,end,s,sill,top,false)
      handle(m,p,doorB+.157,s)
      if(m.near)for(const x of [doorB,doorA])m.box(x,sill-.345,z+s*.034,.021,.672,.019,rubber,M.rubber)
    })
    if(m.near){
      const base=top-.246,ext=w+.167
      m.beam([front-.11,top-.079,z-s*.057],[front+.059,top-.067,s*ext],.022,iron,M.steel)
      m.box(front+.038,base,s*ext,.091,.361,.173,rubber,M.steel)
      m.box(front-.01,base,s*ext,.019,.311,.14,steel,M.chrome)
      m.sideText(mid-span*.356,sill-.209,z+.053*s,Math.min(span*.218,1.326),.158,school?13:open?58:tram||jeep?57:56,tram||double||open||jeep?0x6c2821:ivory)
      for(let j=0;j<4;j++)m.box(mid+span*(j/3-.5)*.917,h-.129,s*(w-.009),.077,.066,.043,hazard,M.reflector)
      const count=Math.ceil(span/1.13)
      for(let i=1;i<count;i++){
        const x=x1+span*i/count
        if(axles.some(a=>Math.abs(a-x)<p.arch+.02)||gate&&(Math.abs(x-mid)<.682||x>divider))continue
        m.box(x,(p.floor+sill-.396)/2,z+.014*s,.013,sill-.417-p.floor,.017,iron,M.steel)
        m.box(x-.117,sill-.549,z+.017*s,.117,.043,.021,iron,M.steel)
      }
      for(let i=0;i<6;i++)m.box(R+.629,.674+i*.044,z+.021*s,.747,.023,.016,iron,M.grille)
      if(jeep){
        m.box((x1+divider)/2,sill-.176,z*.726,divider-x1,.116,.458,0x57412f,M.fabric)
        m.box((x1+divider)/2,sill+.046,z*.894,divider-x1,.439,.078,0x4a3527,M.fabric)
      }else for(let x=x1+.384;x<doorB-.491;x+=.732){
        const seat=(y)=>{
          m.box(x,y+.093,s*w*.673,.121,.48,.561,0x303940,M.fabric)
          m.box(x+.237,y-.112,s*w*.673,.44,.073,.547,0x373f48,M.fabric)
        }
        seat(sill-.139)
        if(double&&x>p.upstairs.a+.231)seat(top+.823)
      }
    }
    m.box(R-.017,sill-.261,z*.872,.067,.358,.134,0xa11d18,M.tail)
  }
  if(!p.cabover){
    frontFace(m,p)
    for(const s of signs){
      if(jeep){
        m.bar([F+.171,p.floor+.148,w*.851*s],[F+.171,p.floor+.612,w*.751*s],.075,.088,chrome,M.chrome)
        m.box(F+.177,p.floor+.206,0,.075,.072,w*1.644,chrome,M.chrome)
        m.box(F+.178,p.floor+.593,0,.072,.068,w*1.506,chrome,M.chrome)
        head(m,F+.122,p.floor+.423,w*.531*s,.106,M.head,ivory,chrome,.151)
      }else for(const j of [0,1])head(m,signX+.023,top+.153,s*w*(.851-j*.137),.068,j?M.amber:M.beacon,j?hazard:0x9d231a,iron,.081)
    }
  }else busFace(m,p,belt)
  rearChassis(m,p)
  for(let j=0;j<8;j++)m.box(R-.026,p.floor+.389+j*.064,0,.048,.027,1.546*w,iron,M.grille)
}
