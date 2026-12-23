import {T} from './mesh.js'
import {scale,TAU} from './geo.js'
import {black,metal,steel,ivory,brass} from './fitting-tools.js'
import {lettering} from './interior-art.js'
import {ticketCaption} from './ticket-captions.js'

function register(g,f,s,r,kind){
  const {w,h,d}=f,{box,face,pole,rod}=g
  const z=d/2,wood=f.bar?s.wood:s.cabinets
  box(0,0,.006,w-.113,.112,d-.095,s.trim,T.wood)
  box(0,-.014,.107,w-.058,h-.178,d-.082,wood,T.wood)
  const n=Math.max(2,Math.round(w/.426))
  for(let i=0;i<n;i++){
    const x=(i+.5-n/2)*(w-.11)/n
    box(x,z-.055,.161,(w-.141)/n-.021,h-.312,.043,scale(wood,r(.79,1.13)),T.wood)
  }
  box(0,0,h-.081,w,.081,d,f.bar?s.wood:s.counter,f.bar?T.wood:T.slab)
  if(f.bar){
    rod(-w*.47,z,.176,w*.47,z,.176,.027,brass,T.brass)
    if(f.return)return
    box(.333,.033,h+.001,.631,.024,.264,metal,T.metal)
    for(const j of [-1,0,1]){
      const x=.337+j*.21
      pole(x,.02,h+.019,.391,.046,brass,T.brass)
      rod(x,0,h+.355,x,.091,h+.551,.023,s.ink,T.enamel,7,.041,true)
      rod(x,.022,h+.287,x,.121,h+.189,.016,steel)
      g.disc(x,.087,h+.346,.058,j?s.spot:s.ink,T.enamel)
    }
    for(let j=0;j<3;j++)pole(-.719+j*.139,0,h,.154,.048,ivory,T.frosted,8,.059)
    return
  }
  const x=w*.228
  box(x,0,h,.422,.092,.379,metal,T.metal)
  box(x,-.056,h+.091,.347,.064,.231,ivory,T.enamel)
  for(let i=0;i<6;i++)box(x-.136+i*.053,-.097,h+.156,.041,.013,.128,i===5?0xb14229:black,T.solid)
  box(x,.092,h+.087,.074,.256,.067,metal,T.metal)
  box(x,.099,h+.263,.407,.173,.065,black,T.enamel)
  face(x,.133,h+.287,.366,.119,0x376956,T.display)
  for(let i=0;i<4;i++)face(x+.123-i*.055,.134,h+.312,.031,.067,0xabdaa6,T.display)
  if(f.teller){
    const u=-w*.216
    for(const side of [-1,1])box(side*(w/2-.056),.169,h,.058,1.107,.057,metal,T.metal)
    box(0,.169,h+.981,w,.168,.083,s.ink,T.enamel)
    face(0,.174,h+.226,w-.093,.742,0xc4d8d4,T.partitionGlass)
    if(kind==='transit'&&g.m.captions)ticketCaption(g,g.m.captions.booth,.217,h+1.065,w-.171,.158)
    else lettering(g.m,g.q(0,.213),g.u,g.y+h+1.014,w*.66,.121,kind==='bank'?'CASH':kind==='transit'?'TICKETS':'POST')
    box(u,.084,h,.399,.025,.331,metal,T.metal)
    pole(u,.084,h+.024,.014,.142,steel,T.metal)
  }else{
    for(let i=0;i<4;i++)box(-w*.245,.046,h+.01*i,.212,.01,.247,ivory,T.paper,r(-.19,.19))
    box(-w*.241,-.149,h,.154,.123,.072,s.ink,T.enamel)
    for(const k of [-1,0,1])pole(-w*.241+k*.035,-.149,h+.069,.162,.009,k?black:s.spot,T.solid,5)
  }
}

function timetable(g,f,s,r){
  const {box,face}=g
  face(0,.071,.849,f.w-.079,1.227,black,T.solid)
  if(g.m.captions)ticketCaption(g,g.m.captions.times,.078,1.934,f.w-.155,.241)
  else lettering(g.m,g.q(0,.074),g.u,g.y+1.864,1.659,.161,'DEPARTURES')
  for(let row=0;row<6;row++){
    const y=.904+row*.146
    face(0,.072,y-.014,f.w-.112,.008,steel,T.metal)
    for(let i=0;i<6;i++){
      const x=(i-2.5)*.42
      face(x,.073,y+.037,r(.112,.352),.04,i<2?s.spot:i===5&&row===2?0xc64a34:ivory,T.display)
    }
  }
}

function chalkboard(g,f,s,r){
  const {box,face,rod}=g
  for(const side of [-1,1])box(side*f.w*.421,0,0,.053,.957,.066,metal,T.metal)
  box(0,0,.843,f.w,1.287,.087,s.trim,T.wood)
  face(0,.045,.898,f.w-.129,1.173,0x24453e,T.enamel)
  box(0,.067,.851,f.w,.042,.103,s.wood,T.wood)
  box(-.547,.091,.893,.231,.046,.056,black,T.cloth)
  const word=r.pick(['EARTH','ORBIT','SUN','MOON'])
  lettering(g.m,g.q(-.704,.049),g.u,g.y+1.735,.815,.153,word)
  for(let i=0;i<4;i++){
    const width=r(.46,1.018)
    face(-1.12+width*.5,.048,1.554-i*.126,width,.014,ivory,T.paper)
  }
  for(let i=0;i<3;i++){
    const radius=.137+i*.132
    for(let j=0;j<18;j++){
      const a=j*TAU/18,b=(j+1)*TAU/18
      rod(.613+radius*Math.cos(a),.049,1.468+radius*Math.sin(a),
        .613+radius*Math.cos(b),.049,1.468+radius*Math.sin(b),.004,ivory,T.paper,3)
    }
    const a=r(0,TAU)
    g.disc(.613+radius*Math.cos(a),.054,1.468+radius*Math.sin(a),.025+i*.006,ivory,T.paper)
  }
  g.disc(.613,.052,1.468,.062,0xe6b04a,T.paper)
}

function locker(g,f,s,r){
  const {w,d,h}=f,{box,face}=g
  box(0,0,0,w-.014,h,d-.091,metal,T.metal)
  for(let j=0;j<4;j++){
    const x=(j-1.5)*w/4,z=d/2-.013
    box(x,z-.013,.087,w/4-.017,h-.122,.026,scale(s.ink,r(.77,1.19)),T.enamel)
    for(const h0 of [.213,h-.312])for(let k=0;k<4;k++)
      face(x,z+.002,h0+.031*k,w*.167,.012,black,T.metal)
    face(x,z+.004,h-.423,.092,.057,ivory,T.paper)
    box(x+w*.083,z,1.057,.041,.173,.021,steel,T.metal)
    g.disc(x+w*.083,z+.016,1.094,.014,black)
  }
}

function wheels(g,f){
  const {w,d,h}=f,{box,rod,pt,m}=g
  for(const hand of [-1,1])for(const edge of [-1,1])
    box(hand*(w/2-.047),edge*(d/2-.039),0,.063,h,.057,metal,T.metal)
  const radius=f.bike?.328:.319,inner=f.bike?.294:.182,depth=f.bike?.032:.114
  for(const row of [0,1]){
    const b=row*.799+.154
    for(const edge of [-1,1])box(0,edge*.242,b-.056,w,.074,.065,0xc0823f,T.metal)
    const count=f.bike?5:7
    for(let i=0;i<count;i++){
      const x=(i-(count-1)/2)*((w-.156)/count)
      // Open, extruded annuli. A solid cylinder hides the rim when
      // looking along an aisle or through the near end of the rack.
      const ring=(a,r,t)=>pt(x+t*depth,Math.cos(a)*r,b+.254+Math.sin(a)*r)
      for(let j=0;j<12;j++){
        const a=j*TAU/12,b=(j+1)*TAU/12
        const c=j%2?0x313234:0x242729
        m.quad(ring(a,radius,-1),ring(b,radius,-1),ring(b,radius,1),ring(a,radius,1),c,T.cloth)
        for(const hand of [-1,1])
          m.quad(ring(a,radius,hand),ring(a,inner,hand),ring(b,inner,hand),ring(b,radius,hand),black)
        if(f.bike&&j%2===0)
          rod(x,0,row*.799+.408,x,Math.cos(a)*inner,row*.799+.408+Math.sin(a)*inner,.006,steel,T.metal,4)
      }
    }
  }
}

function bench(g,f,s,r){
  const {w,h,d}=f,{box,pole,rod}=g
  const wood=f.tools?s.wood:s.counter
  box(0,0,h-.068,w,.068,d,wood,f.tools?T.wood:T.slab)
  for(const hand of [-1,1]){
    const x=hand*(w/2-.097)
    for(const side of [-1,1])box(x,side*(d/2-.097),0,.079,h-.048,.08,metal,T.metal)
    box(x,0,.138,.071,.073,d-.131,metal,T.metal)
  }
  box(0,-d*.34,.128,w-.159,.083,.069,metal,T.metal)
  if(!f.station)return
  if(f.lab){
    // Paired oculars, angled arm and specimen stage.
    box(.488,0,h,.337,.052,.281,metal,T.metal)
    rod(.39,0,h+.043,.546,0,h+.408,.047,ivory,T.enamel)
    box(.577,0,h+.153,.196,.027,.156,black,T.metal)
    pole(.578,0,h+.288,.115,.047,steel,T.metal)
    for(const k of [-1,1])rod(.56,k*.035,h+.398,.651,k*.035,h+.524,.029,black,T.metal)
    box(-.592,0,h,.521,.12,.223,metal,T.enamel)
    for(let i=0;i<5;i++){
      const x=-.797+i*.102
      pole(x,0,h+.123,.103,.034,r.pick([s.spot,s.ink,ivory]),T.frosted,7)
      pole(x,0,h+.222,.131,.035,steel,T.frosted,7,.031)
    }
  }else{
    // Bench vise with jaws, sliding handle and a lower tray of offcuts.
    box(.619,.231,h,.236,.137,.259,0x3a6369,T.metal)
    for(const j of [0,1])box(.619,.126+j*.18,h+.116,.237,.083,.051,steel,T.metal)
    rod(.619,.293,h+.077,.619,.402,h+.077,.022,metal)
    rod(.619,.402,h-.114,.619,.402,h+.142,.013,steel)
    box(-.493,0,.191,.769,.082,.598,s.wood,T.wood)
    for(let i=0;i<4;i++)box(-.493,-.211+i*.136,.268,.738,.083,.088,steel,T.metal,r(-.077,.077))
  }
}

export function serviceFitting(g,f,s,r,kind){
  const witness=g.m.n
  const {box,face,pole}=g
  if(f.type==='counter'||f.type==='till')register(g,f,s,r,kind)
  else if(f.type==='tyres')wheels(g,f)
  else if(f.type==='bench')bench(g,f,s,r)
  else if(f.lockers)locker(g,f,s,r)
  else if(f.departures){
    for(const side of [-1,1])box(side*f.w*.414,0,0,.07,1.31,.08,metal,T.metal)
    box(0,0,.817,f.w,1.314,.137,metal,T.metal)
    timetable(g,f,s,r)
    if(!f.support)timetable(g.subframe(0,0,0,Math.PI),f,s,r)
  }else if(f.type==='noticeboard')chalkboard(g,f,s,r)
  else if(f.mirror){
    box(0,0,0,f.w,f.h,f.d-.044,s.wood,T.wood)
    face(0,f.d/2,.147,f.w-.122,f.h-.211,0xb4c6ca,T.frosted)
    box(0,f.d/2,.066,f.w-.049,.055,.038,brass,T.brass)
  }else if(f.type==='barstool'){
    pole(0,0,0,.056,.216,black,T.metal,12,.168)
    pole(0,0,.041,f.seat-.102,.037,metal,T.metal)
    pole(0,0,f.seat-.093,.102,.247,s.fabric,T.cloth,12)
    box(0,.121,.223,.289,.024,.025,brass,T.brass)
    box(0,.065,.223,.022,.024,.124,metal,T.metal)
  }else return false
  if(g.m.observe){
    if(f.type==='counter')g.m.observe(witness,'counter')
    else if(f.type==='bench')g.m.observe(witness,'workbench')
    else if(f.lockers)g.m.observe(witness,'locker')
    else if(f.type==='noticeboard'&&!f.departures)g.m.observe(witness,'board')
    else if(f.type==='barstool')g.m.observe(witness,'barstool')
  }
  return true
}
