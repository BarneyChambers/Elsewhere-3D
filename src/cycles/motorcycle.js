import {upholstery,tankTrim} from './personal.js'
import {M,black,white,iron,rubber,chrome,ivory,steel,signs,delta,lerp3} from '../coach/mesh.js'
import {band,strut,tube,coil,carbon,flank,mould,bolt} from './parts.js'
import {engine} from './engine.js'
import {cowl} from './fairing.js'
import {scooter,outfit} from './specialties.js'

// Geometry shared by hardtails, pressed scooter bodies, double cradles,
// twin-spar road frames and the long monoshock arm of a dirt bike.
function chassis(m,p){
  const {head,seatX:x,seat:y,hubRear,rr,kit,step,sport,old,cruiser,offroad,has,width}=p
  const rigid=has('rigid'),trellis=(p.form==='road'||sport)&&p.style===1
  const classic=old||cruiser||p.form==='classic'
  const slim=old||has('thin'),flat=has('trials')
  const pivot=[x-.021,Math.max(.324,y-.377),0],crown=delta(head,.041,-.103)
  const tone=old||trellis||p.has('army')?white:kit.hardware
  const metal=tone===white?M.paint:M.steel
  const side=Math.max(width*.5+.044,slim?.082:.106)
  const radius=slim?.016:classic?.021:.026
  band(m,...pivot,radius*1.317,side*2+.039,tone,metal)
  strut(m,head,crown,.041,tone,metal)
  for(const s of signs){
    const axle=delta(hubRear,0,0,s*side),arm=delta(pivot,0,0,s*side)
    const a=[x-.035,y-.079,s*(slim?.061:.093)],b=delta(crown,0,0,.042*s)
    const rear=[p.rear+.099,Math.max(y-.093,rr*2+.087),s*(slim?.074:.123)]
    const rail=[x+.197,.176+(offroad?.087:.012),s*(slim?.067:.11)]
    if(classic&&!step||slim)strut(m,arm,axle,radius,tone,metal)
    else m.bar(arm,axle,.068,.052,0x55585a,M.steel)
    if(!flat){
      strut(m,a,rear,radius,tone,metal)
      strut(m,arm,rear,radius*.87,tone,metal)
    }
    if(has('long')&&offroad||sport&&has('drag'))strut(m,delta(arm,0,.115),axle,radius*1.1,steel)
    if(rigid)strut(m,axle,a,radius,tone,metal)
    else if(classic||step||p.form==='tour'){
      const z=side+.025
      const d=delta(axle,.043,.02,.027*s),e=[rear[0]+.068,rear[1],z*s]
      if(m.near)coil(m,d,e,.029,classic?chrome:kit.spring,9)
      else strut(m,d,e,.033,iron)
    }else if(s===1&&m.near){
      coil(m,lerp3(hubRear,pivot,.62),[x,y-.084,0],.049,kit.spring)
    }
    if(m.near){
      for(const pt of [arm,axle]){
        band(m,...pt,.03,.054,steel,M.chrome,8)
        band(m,...delta(pt,0,0,.033*s),.017,.02,bolt,M.chrome,6)
      }
    }
    strut(m,arm,a,radius,tone,metal)
    if(step){
      const low=[head[0]-.063,.251,.071*s]
      tube(m,[a,delta(arm,.127,-.081),low,b],.029,white,M.paint)
      continue
    }
    if(!sport&&!trellis||old)tube(m,[arm,delta(arm,.047,rail[1]-arm[1],0),rail,delta(rail,.135,.029),
      delta(rail,.244,.19),b],radius,tone,metal)
    if(sport||p.form==='road'||offroad){
      if(trellis){
        const mid=lerp3(arm,b,.646),T=delta(mid,-.124,.124)
        for(const [u,v] of [[a,b],[arm,T],[a,mid],[mid,T],[T,b],[arm,mid],[mid,b]])strut(m,u,v,.019,white,M.paint)
      }else{
        const mid=delta(lerp3(arm,b,.446),-.053,.082,s*.044)
        m.bar(arm,mid,.093,.049,0x686966,M.steel)
        m.bar(mid,b,.109,.051,kit.hardware,M.steel)
      }
    }else strut(m,a,b,radius*1.15,tone,metal)
    const guard=has('guard')||has('adventure')||p.sidecar
    if(guard){
      tube(m,[[x+.124,.246,s*.124],[x+.176,.19,s*.263],[x+.32,.21,s*.341],
        [x+.377,.538,s*.314],[x+.302,.612,s*.19],[x+.263,.64,s*.074]],.019,kit.hardware,M.chrome)
    }
  }
  if(cruiser||old){
    const forward=Math.min(head[0]-.087,x+.513)
    strut(m,[x+.014,y-.021,0],[forward,y+.135,0],.039,tone,metal)
    strut(m,[forward,y+.135,0],crown,.034,tone,metal)
    if(m.near)strut(m,delta(pivot,.016),[x+.054,y+.006,0],.026,steel)
  }
  if(!p.step&&m.near){
    const length=p.old?.116:.189
    m.block(x-.083,y-.205,0,length,.201,.19,.018,carbon,M.steel)
    if(p.cruiser||p.form==='classic')flank(m,[[x-.236,y-.11],[x+.028,y-.116],[x-.072,y-.311],[x-.172,y-.299]],.104,white,M.paint,.014)
  }
}

function tank(m,p){
  const {seatX:x,seat:y,has,old,cruiser,offroad,sport,kit,style}=p
  const classic=p.form==='classic',small=style===1,wide=style===2,lowCut=style===3
  const oldFlat=old&&(style===0||lowCut)&&!has('dustbin')&&!has('stream')
  const compact=has('mini')||small&&!old
  const a=x+(old?.041:cruiser?small?.197:lowCut?.02:.094:.079)
  const end=Math.max(a+.21,Math.min(p.head[0]+.017,x+(cruiser?small?.574:.674:.598)))
  const X=t=>a+t*(end-a)
  const lift=cruiser?[.157,.191,.139,.141][style]:old?.092:sport?.065:offroad?.003:.04
  const h=y+lift+(kit.tank-1.5)*.012
  const w=(old?.091:offroad?.136:compact?.128:cruiser?.177:sport?.194:.161)*[1,.942,1.123,.971][style]
  const low=old?.089:offroad?.193:cruiser?.182:.166
  const top=has('trials')?.021:old?.041:offroad?.061:sport?.123:.106
  const angular=offroad||has('blade')||has('box')||lowCut&&!old&&!cruiser
  const boxy=classic&&small||p.form==='road'&&wide||old&&wide
  const rear=y+(old?.014:.018),b=h-low,c=h+top
  const body=oldFlat?[[a,b-.069,h-.018,w*.62],[X(.119),b-.042,h+.012,w],[X(.815),b+.014,c,w],
    [end,b+.043,c-.014,w*.727]]:
    boxy?[[a,b+.029,rear+.016,w*.644],[X(.113),b+.004,c-.021,w*.932],
      [X(.718),b,c,w],[X(.926),b+.03,c-.018,w*.934],[end,b+.057,c-.048,w*.661]]:
    cruiser&&lowCut?[[a,y-.034,y+.018,w*.306],[X(.245),y-.016,h+.013,w*.641,0,.679],
      [X(.695),b+.084,c,w,0,.792],[X(.907),b+.097,c+.029,w*.909],[end,b+.126,c-.011,w*.515]]:
    small?[[a,h-.081,h-.042,w*.281],[X(.24),b+.031,c-.027,w*.831],[X(.553),b+.008,c,w],
      [X(.854),b+.041,c-.011,w*.867],[end,b+(old?.052:.091),c-(old?.03:.069),w*.435]]:
    [[a,y-.063,rear,w*.415,0,.772],[X(.203),Math.min(b+.018,h+top*.271-.014),h+top*.271,w*.642,0,.764],
      [X(.425),b-.012,c-.021,w*.921,0,.727],[X(.701),b+.016,c,w,0,.72],
      [X(.91),b+.049,c-.041,w*.841,0,.7],[end,b+(old?.063:.076),c-(old?.034:.082),w*.567]]
  const repair=p.owner.kind==='repair',colour=repair?p.owner.donor:white,finish=repair?M.steel:M.paint
  if(wide&&cruiser){
    // Twin pressed halves on either side of a polished console.
    for(const s of signs)mould(m,body.map(([x,b,h,z])=>[x,b,h,z*.611,s*z*.389]),repair&&s===p.owner.side?colour:white,repair&&s===p.owner.side?finish:M.paint,.728)
    mould(m,body.map(([x,b,h,z])=>[x,h-.071,h+.008,z*.153]),chrome,M.chrome,.462)
  }else mould(m,body,colour,finish,boxy||oldFlat?.436:angular?.572:small?.983:.836)
  tankTrim(m,p,body)
  if(!m.near)return
  const crown=body.find(pt=>pt[2]===c)||body[2]
  const centre=crown[0]
  const lid=wide&&cruiser?.096:0
  m.beam([centre,c-.041,lid],[centre,c+.005,lid],old?.023:.039,chrome,M.chrome,10)
  if(!old)m.beam([centre,c+.003,lid],[centre,c+.01,lid],.026,carbon,M.steel,8)
  if(oldFlat){
    flank(m,[[X(.138),h-.019],[X(.792),c-.017],[X(.769),b+.031],[X(.179),b-.011]],w+.002,white,M.secondary)
    if(m.fine)for(const s of signs)m.sideText(X(.485),h-.024,s*(w+.004),(end-a)*.381,.033,57,carbon)
  }else if(!offroad){
    const mid=(crown[1]+crown[2])*.5
    for(const s of signs){
      const q=[centre,mid,s*(w+.001)]
      const col=has('army')?0xddd8b7:kit.hardware
      m.disk(q,.028,col,M.chrome,8,2,.686)
      if(m.fine){
        const inner=delta(q,0,0,.0013*s)
        m.disk(inner,.019,0x232728,M.steel,8,2,.733)
        m.disk(delta(inner,0,0,.0014*s),.009,col,M.chrome,5,2,.974)
      }
      if(wide&&(classic||cruiser)){
        m.beam([X(.391),mid-.014,s*w*.69],[X(.399),mid-.014,s*w*.963],.059,carbon,M.rubber,10,.061)
        for(let j=-2;j<=2&&m.fine;j++)
          strut(m,[X(.318),mid-.014+j*.016,s*w*.969],[X(.469),mid-.014+j*.016,s*w*.969],.0046,iron)
      }else if((cruiser||classic)&&!small)tube(m,body.slice(1,-1).map(([x,b,h,w])=>[x,(b+h)*.5-.006,s*w]),
        .006,chrome,M.chrome,5)
    }
  }
}
function bench(m,p){
  const {seatX:x,seat:y,kit,old,cruiser,offroad,sport,has,solo,style}=p
  const pan=cruiser||old,bumper=has('club')||p.key==='cafe'||p.form==='classic'&&style===3
  const stub=(sport||p.form==='road'||offroad)&&style===1
  const rear=pan||solo&&!sport&&p.form!=='road'&&!offroad?x-(cruiser&&style===3?.289:.178):
    stub?x-.219:Math.min(x-.235,Math.max(x-(style===2?.561:.494),p.rear-.036))
  const w=offroad?.103:pan?.164:.149,tip=offroad?.311:.142
  const raised=pan?[.052,.036,.081,.057][style]:offroad?.029:sport||p.form==='road'?[.091,.041,.061,.119][style]:.014
  const t=kit.saddle==='Contrast'?M.secondary:M.fabric
  const line=[[rear,y+raised-.043,y+raised,.681*w],[rear+.052,y+raised-.077,y+raised+.016,w],
    [x-.063,y-.072,y+.004,w*.868],[x+.087,y-.058,y+.016,w*.604],[x+tip,y-.04,y+.028,w*.431]]
  mould(m,line,kit.leather,t,.631)
  upholstery(m,p,line)
  if(m.near){
    const max=pan?4:offroad?3:8
    for(let i=0;i<max;i++){
      const u=(i+.4)/max
      const f=lerp3([x-.061,y+.003,0],[rear+.057,y+raised+.016,0],u)
      band(m,...f,.003,w*(1.52+.204*u),carbon,M.fabric,4)
    }
    if(pan)for(const s of signs){
      const a=[x-.09,y-.109,.079*s]
      strut(m,a,delta(a,0,.081),.018,chrome,M.chrome)
    }
  }
  if(has('sissy')||has('luxury')){
    const d=has('sissy')?p.rear+.017:Math.min(x-.253,rear-.026)
    const top=y+(has('sissy')?[.481,.357,.664,.539][style]:.346)
    for(const s of signs)tube(m,[[p.rear+.083,p.rr+.105,s*.136],[d,y+.019,s*.123],
      [d-.044,top-.021,s*.053],[d-.044,top,0]],.013)
    if(style!==1||!has('sissy'))m.block(d-.009,top-.122,0,.073,.194,.235,.034,kit.leather,t)
    if(style===2&&has('sissy'))for(let i=0;i<4;i++)band(m,d-.024,y+.161+i*.082,0,.009,.183,chrome,M.chrome)
    if(pan)m.block(d+.128,y+.091,0,.251,.064,.244,.027,kit.leather,t)
  }
  if(sport||p.form==='road'||offroad||bumper||has('race')&&!old){
    const a=p.tailX
    const h=p.tailH
    const d=bumper?.126:offroad?.031:sport?.088:.066
    if(style===2&&!offroad||bumper){
      mould(m,[[a,h-.114,h-.041,.109],[a+.055,h-d-.068,h+.018,.151],
        [x-.199,y-.151,h+.029,.152],[x-.116,y-.13,y+.027,.134]],white,M.paint,bumper?.861:.499)
      if(m.near)flank(m,[[a+.024,h-.059],[x-.199,h-.037],[x-.12,y-.038],[a+.056,h-.107]],.151,white,M.secondary)
    }else mould(m,[[a,h-.074,h-.047,.066],[lerp3([a,0,0],[x,0,0],.32)[0],h-d-.067,h,.145],
      [x-.139,y-.156,y-(bumper?.014:.056),.133],[x+.021,y-.148,y-.044,.106]],white,M.paint,offroad||sport?.491:.795)
    if(kit.number==='Numbered'){
      const z=offroad?.127:.136
      flank(m,[[x-.431,h-.092],[x-.09,y-.045],[x-.156,y-.19],[x-.323,y-.156]],z,ivory,M.matte,.014)
      for(const s of signs)m.sideText(x-.252,y-.092,(z+.002)*s,.123,.082,kit.plate,carbon)
    }
  }
}
export function motorcycle(m,p){
  chassis(m,p)
  engine(m,p)
  if(p.step)scooter(m,p)
  else{
    tank(m,p)
    bench(m,p)
  }
  cowl(m,p)
  if(p.sidecar)outfit(m,p)
}
