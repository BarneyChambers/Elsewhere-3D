import {M,white,iron,chrome,rubber,black,steel,ivory,signs,delta,lerp3,sweep,joint} from '../coach/mesh.js'
import {tube,strut,band,mould,flank,carbon,bolt} from './parts.js'
import {headlight,signals,racePlate} from './steering.js'

function screen(m,p,x,y,z,w,height,rake){
  const tint=0x6d8188,rows=[],n=m.fine?8:4
  for(const f of [0,.496,.898,1]){
    const row=[]
    for(let j=0;j<=n;j++){
      const i=j*2/n-1,t=i*i
      row.push([x-rake*f-w*.579*t,y+height*(f-t*(.166*f+.127)),z+i*w*(1-.162*f)])
    }
    rows.push(row)
  }
  m.pane(()=>sweep(m,rows,tint,M.glass))
  if(!m.near)return
  tube(m,rows[0],.014,carbon,M.steel,5)
  if(m.fine){
    tube(m,rows.at(-1),.004,iron,M.chrome,4)
    for(const i of [0,n]){
      tube(m,rows.slice(0,3).map(row=>row[i]),.005,chrome,M.chrome,4)
      const q=rows[0][i]
      strut(m,q,delta(q,-.053,-.056),.009,chrome,M.chrome)
    }
  }
}
// Separate nose, belly and tail stations for the early racers. Allow the
// wheel to show through under the dolphin nose or behind a cutaway apron.
function streamliner(m,p){
  const {front:f,rear:r,seat:y,fr,rr,seatX:x,has,kit,style:i,cowl}=p
  const {crown:h,fin,glass,rake}=cowl
  const land=has('stream'),dolphin=i===1,slab=i===2,split=i===3
  const w=[.23,.202,.244,.219][i],tip=f+fr+[.068,-.021,.04,.033][i]
  const b=[.196,fr*1.07,.14,.256][i],a=x+.061,u=f-fr-.075
  const low=slab?.144:.177
  const lamp=[.579,.691,.563,.618][i]*h
  const nose=slab?.16:dolphin?.047:.095
  if(dolphin||split){
    mould(m,[[x-.11,.27,.377,.088],[a+.032,low,.346,.157],[u-.041,low,.436,.169],
      [u+.067,.243,.604,.117]],white,split?M.secondary:M.paint,.51)
  }
  const vent=split||dolphin
  const pan=dolphin?fr+.163:b
  const bottom=split?fr+.031:pan
  const anchor=[f-.044,bottom,h,w]
  const start=split?[[u-.024,.453,h-.196,.088],[u+.069,.326,h-.092,w]]:
    [[x-.136,vent?.466:.269,y-.117,.121],[a,vent?.43:low,y-.029,.194],
      [u,pan,h-(slab?.087:.146),w]]
  const fwd=[f+fr*.679,pan+.026,h-(slab?.011:dolphin?.096:.061),w*(slab?.934:.833)]
  mould(m,[...start,anchor,fwd,[tip,lamp-nose,lamp+nose,slab?.17:.062]],white,M.paint,slab?.378:split?.552:.82)
  if(split){
    // Two distinct blisters encase the lower fork legs.
    for(const s of signs)mould(m,[[u+.086,.343,h-.211,.036,s*.114],[f-.083,.208,h-.139,.063,s*.158],
      [f+.14,.236,h-.146,.064,s*.156],[tip-.025,.432,h-.246,.016,s*.095]],white,M.paint,.665)
  }
  if(land){
    const end=r-rr-.044
    if(dolphin){
      mould(m,[[end,.661,.713,.043],[r-.038,rr+.101,fin,.129],
        [x-.284,.473,fin-.047,.159],[x-.102,y-.193,y-.051,.119]],white,M.paint)
    }else{
      mould(m,[[end,slab?.263:.428,slab?y+.122:.532,.037],
        [r-.117,slab?.136:.231,slab?y+.117:fin-.053,.172],[r+.113,.192,y+.176,.18],
        [x-.263,.277,y+.121,.166],[x-.107,.336,y-.043,.107]],white,M.paint,slab?.406:.786)
    }
    if(slab||split){
      for(const s of signs){
        const z=s*(split?.084:.011),top=fin+(split?.079:0)
        const A=[end+.041,y+.032,z],B=[end+.017,top,z],C=[r-.133,top,z],D=[x-.209,y+.028,z]
        m.quad(A,B,C,D,white,M.paint)
        m.quad(delta(B,0,-.037,.002*s),delta(B,0,0,.002*s),delta(C,0,0,.002*s),delta(C,.047,-.037,.002*s),white,M.secondary)
        if(m.near)strut(m,C,D,.008,chrome,M.chrome)
      }
    }else if(m.near){
      for(const s of signs)tube(m,[[end+.049,dolphin?.703:.49,.066*s],[r-.062,dolphin?fin-.111:.527,(dolphin?.133:.178)*s],
        [x-.263,dolphin?fin-.19:.549,.168*s]],.009,white,M.secondary)
    }
  }else if(slab||dolphin){
    mould(m,[[r-.091,y-.066,y+.062,.041],[r+.049,y-.091,y+(slab?.165:.094),.138],
      [x-.162,y-.116,y+.031,.141]],white,M.paint,slab?.514:.846)
  }
  if(glass)screen(m,p,f+.036,h-.029,0,slab?.189:.158,glass,rake)
  if(!m.near)return
  const mx=split?f-.008:(f+u)*.5,my=(bottom+h)*.5
  const z=w+.014
  for(const s of signs){
    const c=[mx,my,z*s],rad=split?.092:dolphin?.084:.115
    if(kit.number==='Numbered'){
      m.beam(delta(c,0,0,-s*.026),c,rad+.006,carbon,M.matte,16)
      m.disk(delta(c,0,0,s*.001),rad,ivory,M.matte,16,2)
      m.sideText(mx,my,(z+.003)*s,rad*1.242,rad*.945,kit.plate,black)
    }
    if(slab||!split&&!dolphin){
      // Pressed louvres and a bright swage line following the tub.
      for(let j=0;j<4;j++){
        const q=[u-.021-j*.032,my-.063,s*(w-.002-j*.008)]
        strut(m,q,delta(q,.023,.141,-.003*s),.011,carbon)
        if(m.fine)strut(m,q,delta(q,.026,.136,.001*s),.006,chrome,M.chrome)
      }
    }
    tube(m,[[u+.039,my+.032,s*w],[f-.054,my+.06,s*w],[fwd[0],(fwd[1]+fwd[2])*.5,s*fwd[3]],
      [tip,lamp+.015,s*(slab?.171:.063)]],.008,white,M.secondary)
  }
  if(slab){
    m.block(tip+.002,lamp-.091,0,.023,.071,.28,.014,carbon,M.grille)
    if(m.fine)for(let j=-3;j<=3;j++)m.box(tip+.018,lamp-.091,j*.036,.009,.068,.007,chrome,M.chrome)
  }
  headlight(m,p,[tip+.017,lamp+(slab?.032:.006),0],slab?.089:.061)
}
function sportShell(m,p){
  const {kit,has,front,fr,seatX:x,seat:y,style}=p
  const quarter=style===1,square=style===2,flared=style===3
  const base=fr*2+.087,h=Math.max(base+.189,y+.094)+(has('bubble')?.061:0)+[0,-.012,.075,.014][style]
  const tip=front+(has('long')?.208:[.212,.128,.168,.268][style])
  const width=(has('short')?.199:has('long')?.247:.225)*[1,.877,1.089,1.038][style]
  const rear=Math.max(p.rear+.324,x-.093),end=front-fr-.052
  const length=end-rear
  const a=x+.161
  // Cut the side of the fairing away behind the front tyre. The lower
  // scoop and radiator cheeks each have their own returning inside face.
  if(quarter)mould(m,[[rear+.022,.202,.241,.107],[end-.096,.164,.261,.157],
    [end+.021,.226,.412,.117]],carbon,M.steel,.584)
  else mould(m,[[rear,.179,.276,.079],[rear+.097,.147,.319,width*.71],[end-.065,.157,.47,width*.851],
    [end+.019,.211,.434,width*.708]],white,M.paint,.488)
  const z=width*.876
  const back=rear+length*.31,upper=base+.042
  const side=quarter?[[back+.091,upper-.088,-.023],[end+.071,base-.174,.006],[front+.046,base+.097,.018],
    [front-.077,h-.046,.012],[back+.179,upper+.011,-.037]]:square?
    [[rear+.011,.183,-.012],[end-.018,.164,-.018],[end+.036,.473,.017],[end+.062,base,.033],
      [front-.031,base+.079,.033],[front-.193,h-.076,-.002],[back-.057,upper-.039,-.015],[rear+.027,.402,-.01]]:
    [[rear+.034,.224,-.047],[end-.016,.174,-.027],[end+.086,base-.083,.017],
      [front-.037,base+.063,.026],[front-.192,upper+.016,0],[back+.078,upper-.047,-.044],[back,.473,-.024]]
  flank(m,side,z,white,M.paint,.044)
  if(quarter&&m.near){
    flank(m,[[back+.143,upper-.082],[end+.093,base-.107,.024],[front+.017,base+.059,.025],
      [end+.057,base-.046,.018]],z+.003,white,M.secondary)
  }
  if(m.near&&!quarter){
    // Applied graphic and recessed radiator openings, tapered to the nose.
    const vents=flared?3:square?2:1
    for(let i=0;i<vents;i++){
      const h=.151/vents,t=.491+i*h
      const shift=i*.038
      flank(m,[[back+.091+shift,t],[end+.027+shift,t+.036,.033],[end+.062+shift,t+.016+h,.047],
        [back+.211+shift,t+h-.013,.013]],z+.001,0x1e252a,M.grille,.013)
      flank(m,[[back+.079+shift,t-.018],[end+.016+shift,t+.012,.037],[end+.027+shift,t+.036,.039],
        [back+.091+shift,t,.001]],z+.003,white,M.secondary)
    }
    flank(m,[[back-.032,.362,-.004],[end-.043,.294,.004],[end+.036,.37,.017],
      [back+.014,.427,-.001]],z+.004,white,M.secondary)
    if(kit.number==='Numbered')for(const s of signs){
      const u=(back+end)*.5
      m.disk([u,.378,(z+.019)*s],.084,ivory,M.matte,10,2,.733)
      m.sideText(u,.378,(z+.021)*s,.119,.081,kit.plate,black)
    }
    if(flared)for(const s of signs){
      const blade=(i,f,z)=>[front+.083-.164*f-.066*z,base+.056-.042*i+f*.022-.018*z,s*(width-.019+z*.151)]
      for(const j of [0,1]){
        const pt=(f,z)=>blade(j,f,z)
        m.quad(pt(0,0),pt(1,0),pt(1,1),pt(.25,1),carbon,M.steel)
        strut(m,pt(0,0),pt(.25,1),.008,white,M.secondary)
      }
      m.quad(blade(0,.25,1),blade(0,1,1),blade(1,1,1),blade(1,.25,1),white,M.paint)
    }
  }
  mould(m,[[a+.059,base-.103,base+.071,width*.578],[front-.163,base-.041,h-.059,width*.813],
    [front-.043,base-.047,h+.039,width*1.044],[tip-.068,base-.022,h-(square?.007:.053),width*.776],
    [tip,base+.036,h-(square?.054:.114),width*(square?.68:.408)]],white,M.paint,square?.389:.728)
  const lampY=base+(h-base)*(square?.579:.349)
  if(square||quarter||has('endurance')||p.order.spec?.lamp){
    headlight(m,p,[tip+.011,lampY,0],.151,p.order.spec?.lamp?p.face.lamp:square?'Twins':quarter?'Round':p.face.lamp)
  }else{
    const z=width*.466
    for(const s of signs){
      const q=(a,b,c)=>[tip+a,lampY+b,s*(z+c)]
      const pts=[q(.009,-.028,-.063),q(.021,.025,-.051),q(-.096,.079,.096),q(-.059,-.011,.076)]
      m.quad(...pts,carbon,M.steel)
      m.quad(q(.021,-.017,-.041),q(.027,.013,-.033),q(-.061,.058,.076),q(-.031,.002,.062),0xc9cdcf,M.head)
      if(m.fine)strut(m,q(.025,-.026,-.038),q(-.033,-.011,.068),.005,bolt,M.head)
    }
    m.box(tip+.009,lampY+.004,0,.026,.045,.093,black,M.grille)
  }
  if(kit.screen!=='None')screen(m,p,front+.063,h-.036,0,.167,kit.screen==='Touring'?.304:quarter?.128:square?.218:.184,has('bubble')?.272:flared?.309:.236)
  signals(m,p,front-.046,h-.041,width+.039)
  if(has('drag')&&m.near){
    for(const s of signs)strut(m,delta(p.hubRear,0,0,.153*s),[p.rear-.414,.136,.107*s],.013,steel)
    band(m,p.rear-.414,.134,0,.052,.223,carbon)
  }
}

function fair(m,p){
  const {has,kit,head,front,fr,barY,step}=p
  const touring=p.form==='tour',bat=has('bat')||touring&&p.style===3
  const tall=!bat&&(has('tower')||has('adventure')||has('beak')||touring&&p.style===2)
  const x=front+(tall?.018:.062),y=Math.max(fr*2+.194,barY-.064)
  const w=bat?.414:tall?.197:step?.277:touring&&p.style===1?.232:.326
  const bottom=tall?y-.219:Math.min(y-.113,fr*2+.047)
  mould(m,[[head[0]-.014,bottom-.019,y+.018,w*.586],[x-.16,bottom-.016,y+.061,w*1.033],
    [x-.059,bottom+.033,y+.092,w*.811],[x,bottom+.075,y+.034,w*.671]],white,M.paint,bat?.751:.479)
  if(touring&&p.style===2){
    for(const s of signs){
      const point=[x-.036,y-.238,.254*s]
      tube(m,[delta(head,-.173,-.254,.137*s),delta(point,-.097,-.008),point,delta(point,-.017,.186),
        delta(head,.049,.034,.132*s)],.019,kit.hardware,M.chrome)
      if(m.near)headlight(m,p,delta(point,.042,.019),.049,'Round')
    }
  }
  if(!bat&&!tall&&!step&&!(touring&&p.style===1)){
    const a=head[0]-.27
    flank(m,[[a,.333,-.044],[head[0]-.013,.305,-.046],[head[0]+.091,bottom+.079,.057],
      [head[0]-.084,y+.023,.062],[a,y-.046,-.066]],w*.781,white,M.paint,.069)
    if(m.near){
      for(let j=0;j<4;j++)flank(m,[[a+.009,.477+j*.046],[a+.165,.506+j*.046,.091],
        [a+.155,.527+j*.046,.091],[a+.009,.503+j*.046]],w*.667,carbon)
      if(has('patrol'))for(const s of signs)m.sideText(head[0]-.092,.718,s*(w*.941),.251,.073,0,0x18263b)
    }
  }
  if(has('beak')||has('tower'))mould(m,[[head[0],y-.234,y-.141,.156],[x+.08,y-.252,y-.147,.149],
    [x+.302,y-.207,y-.162,.082]],white,M.secondary)
  headlight(m,p,[x+.014,y-.063,0],bat?.114:tall?.089:.169,p.order.spec?.lamp?p.face.lamp:bat?'Round':has('tower')?'Stacked':p.face.lamp)
  signals(m,p,x-.04,y-.054,w*.913)
  if(kit.number==='Numbered'){
    if(kit.screen!=='None')racePlate(m,p,[x+.018,y+.109,0])
    else racePlate(m,p,[x+.031,y-.219,0])
  }
  if(kit.screen!=='None')screen(m,p,x-.039,y+.017,0,w*.743,kit.screen==='Touring'?.351:.169,tall?.124:.207)
  if(m.near&&(has('patrol')||has('medical')))for(const s of signs){
    const c=[x-.101,y+.032,s*(w-.031)]
    m.block(...c,.107,.084,.089,.015,s>0?0xc7422d:0x2259b4,s>0?M.beacon:M.blue)
  }
}
function mask(m,p){
  const {has,kit,stem,fr,offroad,barY,step,form}=p
  const x=stem[0]+(step?.169:.146),y=Math.max(fr*2+.144,step?barY+.001:stem[1]-.046)
  const thickness=p.cruiser||p.form==='classic'?.107:step?.076:.091
  const number=kit.number==='Numbered'
  const plate=number||offroad||has('club')||has('blade')
  if(plate){
    const z=offroad?.127:.147
    m.quad([x+.017,y-.126,-z*.71],[x+.017,y-.126,z*.71],[x-.04,y+.151,z],[x-.04,y+.151,-z],
      number?ivory:white,number?M.matte:M.paint)
    if(number){
      m.label([x+.021,y-.061,.094],[x+.021,y-.061,-.094],[x-.007,y+.078,-.094],[x-.007,y+.078,.094],kit.plate,black)
    }
    if(m.near)for(const s of signs)strut(m,[x+.017,y-.126,s*z*.71],[x-.04,y+.151,s*z],.008,carbon)
  }
  const lampAt=[x+(number?.029:.034),y+(number?-.123:0),0]
  strut(m,stem,lampAt,.024,carbon)
  headlight(m,p,lampAt,number?.032:thickness)
  signals(m,p,x-.056,y-.046,.161)
  if(has('mirrors')&&kit.mirrors!=='None'&&m.near)for(const s of signs)for(let j=0;j<4;j++){
    const q=[stem[0]+.068,p.barY+.046+j*.071,s*(.224+.029*j)]
    strut(m,[stem[0],p.barY-.156,s*.184],q,.007,chrome,M.chrome)
    m.beam(q,delta(q,.023),.058,chrome,M.chrome,10,.043)
  }
  if(kit.screen!=='None')screen(m,p,x-.038,y+.037,0,.201,kit.screen==='Touring'?.389:.206,.105)
}

export function cowl(m,p){
  if(p.has('dustbin')||p.has('stream'))streamliner(m,p)
  else if(p.sport)sportShell(m,p)
  else if(p.form==='tour'||p.has('bat')||p.has('fair')||p.has('tower')||p.offroad&&p.style===3)fair(m,p)
  else m.move(joint.fork,...p.hubFront,()=>mask(m,p))
  if(p.has('belly')||p.form==='road'&&p.style===3){
    const x=p.seatX
    mould(m,[[x-.139,.239,.266,.108],[x+.054,.161,.292,.149],[x+.319,.177,.281,.176],
      [x+.413,.227,.355,.122]],white,M.paint,.542)
  }
  if(p.offroad){
    const x=p.seatX,y=p.seat,z=[.149,.127,.179,.166][p.style]
    if(p.style===1)return
    if(p.style===2||p.style===3){
      flank(m,[[x+.021,y-.081],[x+.192,.365],[p.stem[0]+.027,.532],[p.stem[0]-.05,y+.032]],z-.022,white,M.paint,.047)
      for(let j=0;j<3&&m.near;j++)flank(m,[[x+.139+.027*j,y-.227],[x+.176+.027*j,y-.276],
        [x+.237+.026*j,y-.267],[x+.175+.026*j,y-.229]],z-.017,carbon,M.grille)
    }
    flank(m,[[x+.092,y-.063],[p.stem[0]-.061,y+.023,.017],[p.stem[0]-.051,y-.108,.038],
      [x+.216,y-.281,.007]],z,white,M.paint,.028)
    if(m.near)flank(m,[[x+.108,y-.064],[p.stem[0]-.056,y+.014,.018],
      [p.stem[0]-.087,y-.083,.039],[x+.231,y-.153,.016]],z+.008,white,M.secondary)
  }
}
