import {upholstery,cycleClips} from './personal.js'
import {racePlate,headlight} from './steering.js'
import {M,white,rubber,black,steel,iron,chrome,signs,delta,lerp3} from '../coach/mesh.js'
import {tube,strut,mould,flank,band,coil,carbon} from './parts.js'

function seat(m,p,neck){
  const {has,kit,seatX:x,seat:y,form}=p
  const long=has('sissy'),back=long?.372:p.road?.119:.145
  const w=p.road?.072:p.bmx?.067:.091
  const tip=[x,y-.041,0]
  strut(m,neck,tip,.014,kit.hardware,M.chrome)
  strut(m,neck,lerp3(neck,tip,.207),.019,iron,M.steel)
  const line=[[x-back,y-.041,y+.019,w*.65],[x-back+.046,y-.051,y+.007,w],
    [x+.017,y-.048,y,w*.682],[x+.087,y-.039,y-.004,.031],[x+.129,y-.031,y-.011,.023]]
  upholstery(m,p,line)
  mould(m,line,kit.leather,kit.saddle==='Contrast'?M.secondary:M.fabric)
  if(!m.near)return
  for(const s of signs){
    tube(m,[[x-back+.059,y-.029,s*w*.65],[x-.021,y-.067,s*.019],[x+.065,y-.033,s*.023]],
      .006,chrome,M.chrome,5)
    if(long)tube(m,[delta(p.hubRear,0,0,s*.068),[x-back+.024,y,s*.084],[x-back-.017,y+.264,s*.076],
      [x-back-.017,y+.296,s*.051],[x-back-.017,y+.3,0]],.009)
  }
  if(long)m.block(x-back-.014,y+.18,0,.043,.149,.145,.019,kit.leather,M.fabric)
}
function loader(m,p){
  const {head:[x],front,fr,stem,has,cargoFork}=p
  const start=cargoFork?x+.065:Math.min(stem[0]+.057,front-.063)
  const end=cargoFork?Math.min(front-fr-.036,stem[0]-.051):front+.259
  const bed=cargoFork&&p.style===1,van=cargoFork&&p.style===2,rain=cargoFork&&p.style===3
  const base=cargoFork?.234:2*fr+.067,h=cargoFork?bed?.116:van?.56:rain?.321:.416:.282,w=cargoFork?.291:.24
  if(cargoFork){
    const path=[[x,.263,0],[start,.178,0],[end-.047,.178,0],delta(stem,.047,-.129)]
    for(const s of signs)tube(m,path.map(a=>delta(a,0,0,s*.068)),.026,white,M.paint)
    if(m.near)tube(m,[[x,.219,.107],[x+.131,.126,.12],[end-.077,.129,.125],[front+.024,.276,.123]],.012,chrome,M.chrome)
  }
  for(const s of signs){
    const z=w*s
    const rail=[start,base,z*.66]
    strut(m,rail,[end,base,z*.66],.019,iron)
    strut(m,rail,cargoFork?[x,base,.05*s]:delta(p.stem,0,-.106),.014,steel)
    strut(m,[end-.068,base,z*.66],cargoFork?[end-.006,base-.044,s*.055]:delta(p.hubFront,0,0,s*.068),.012,iron)
  }
  const c=(start+end)/2,l=end-start
  if(!cargoFork){
    headlight(m,p,[end+.018,base+.067,0],.037)
    racePlate(m,p,[end+.023,base+.202,0])
  }
  m.box(c,base+.022,0,l,.032,w*1.73,0xb68a50,M.wood)
  if(van){
    m.block(c,base+h*.5,0,l+.013,h,w*1.847,.047,white,M.paint)
    m.block(c,base+h-.012,0,l+.032,.073,w*1.91,.028,white,M.secondary)
    for(const s of signs){
      m.box(c,base+h*.331,w*.931*s,l-.054,.061,.013,white,M.secondary)
      if(m.near){
        m.box(c,base+h+.011,w*.963*s,.084,.056,.012,carbon,M.steel)
        m.sideText(c,base+h*.647,w*.931*s,Math.min(.483,l*.719),.094,7,carbon)
        for(const d of signs)m.box(c+l*.395*d,base+.112,w*.931*s,.063,.029,.012,0xc73b21,M.tail)
      }
    }
    return
  }
  if(rain){
    const ribs=[]
    for(let j=0;j<4;j++){
      const x=start+l*[0,.193,.742,1][j],y=base+h+.018
      const top=y+[.21,.391,.376,.177][j]
      const arch=[[x,y,-w],[x,top-.038,-w*.834],[x,top,-w*.427],[x,top,w*.427],
        [x,top-.038,w*.834],[x,y,w]]
      ribs.push(arch)
      if(m.near)tube(m,arch,.01,iron,M.steel)
      if(!j)continue
      const a=ribs[j-1],b=arch
      for(let i=0;i<5;i++){
        const q=(c,k)=>m.quad(a[i],b[i],b[i+1],a[i+1],c,k)
        if(j===2&&(i===0||i===4))m.pane(()=>q(0x91a7ac,M.glass))
        else q(white,i===2?M.secondary:M.paint)
      }
    }
    for(const i of [0,3]){
      const a=ribs[i]
      m.pane(()=>m.quad(a[0],a[1],a[4],a[5],steel,M.glass))
      m.quad(a[1],a[2],a[3],a[4],white,M.paint)
    }
  }
  for(const s of signs){
    const edge=y=>s*w*(.836+.164*y)
    const fit=y=>base+.023+y*h
    const wood=[0xb48251,0xd0a26c,0xc19562,0xb98b57]
    const n=m.near?bed?2:4:1
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+.945)/n
      m.quad([start,fit(a),edge(a)],[end,fit(a),edge(a)],[end,fit(b),edge(b)],[start,fit(b),edge(b)],wood[i],M.wood)
      const x=c+s*l*.5
      m.quad([x,fit(a),edge(a)],[x,fit(a),-edge(a)],[x,fit(b),-edge(b)],[x,fit(b),edge(b)],wood[i],M.wood)
    }
    for(const x of [start,end])strut(m,[x,fit(0),edge(0)],[x,fit(1),edge(1)],.016,iron)
    strut(m,[start,fit(1),edge(1)],[end,fit(1),edge(1)],.012,iron)
    if(m.fine&&!bed)m.sideText(c,base+h*.632,s*(w*.953+.008),.339,.059,50,0x54351e)
  }
}

function bottle(m,b,neck){
  const a=delta(lerp3(b,neck,.219),.068,.023),end=delta(lerp3(b,neck,.656),.068)
  for(const k of [.116,.62]){
    const ring=lerp3(a,end,k)
    strut(m,delta(ring,-.078),ring,.006,steel)
    for(const s of signs)tube(m,[delta(ring,-.057),delta(ring,0,0,.036*s),delta(ring,.026,0,.026*s)],.003,iron,M.steel,4)
  }
  strut(m,a,end,.033,0xe7dfd3,M.matte,.032)
  strut(m,lerp3(a,end,.73),end,.034,white,M.secondary,.019)
  strut(m,end,delta(end,0,.017),.015,carbon)
}

// All frames share the bottom bracket, saddle, headset and axle points.
// The load path between them changes with the construction, from lugged
// steel and open loops to a single cantilever or moulded aerofoil.
function bicycleFrame(m,p,upper,neck,lower,h,t){
  const {form,style,mtb,crank:b,head,has}=p
  const fold=form==='fold',curve=form==='beach',step=form==='stepbike'
  const aero=form==='aero',beam=aero&&style===1,wing=aero&&style===3
  const mixte=step&&style===3
  const foil=aero||style===3&&!curve&&!step&&!fold
  const frame=(u,v,r=t,c=white,k=M.paint,r2=r)=>strut(m,u,v,r,c,k,r2)
  const line=(path,r=t,mode=M.paint)=>tube(m,path,r,white,mode)
  const lowerWidth=foil?t*1.37:mtb?t*1.434:t*1.139
  frame(lower,head,t+.005)
  if(!beam&&!wing)frame(b,neck,fold?.031:t)
  if(p.cargoFork){
    frame([head[0],.23,0],head,.026)
    frame(b,[head[0],.243,0],.034)
  }else if(fold){
    const hinge=style===3?lerp3(b,upper,.41):upper
    const knuckle=lerp3(hinge,lower,.482)
    if(style===1){
      const high=delta(knuckle,.021,.084),low=delta(knuckle,-.021,-.062)
      line([hinge,high,low,lower],.034)
      frame(low,high,.039,chrome,M.chrome)
    }else if(style===2){
      for(const j of [-.041,.041])frame(delta(hinge,0,j),delta(lower,0,j),.019)
    }else if(style===3)line([hinge,delta(hinge,.124,-.037),knuckle,lower],.032)
    else frame(hinge,lower,.041)
    m.block(...knuckle,.067,.109,.093,.012,carbon,M.steel)
    if(m.near)band(m,...delta(knuckle,.016,0,.043),.028,.021,chrome,M.chrome)
  }else if(step&&!mixte||curve){
    const heel=delta(b,.139,.017),bend=lerp3(b,lower,.641)
    if(!curve&&style===1){
      line([b,heel,delta(bend,.026,-.066),delta(lower,-.021,-.089),h],.034)
      frame(lerp3(b,neck,.297),heel,.018)
    }else if(!curve&&style===2){
      for(let j=0;j<2;j++)line([lerp3(b,upper,.071+.243*j),delta(heel,.018,.109*j),
        delta(bend,.048,.069*j),j?h:lower],.018,j?M.secondary:M.paint)
    }else line([b,heel,bend,lower],step?.032:.022)
    if(curve){
      const crest=lerp3(upper,h,.463),a=delta(crest,-.047,.079),d=delta(crest,.126,.089)
      line([upper,a,d,h])
      if(style===0||style===2)line([lerp3(b,upper,.536),delta(crest,.056,-.027),h],.014,M.secondary)
      if(style===1)for(const s of signs){
        line([delta(p.hubRear,0,0,s*.068),delta(upper,0,-.062,s*.036),
          delta(crest,.043,.022,s*.034),h],.013,M.secondary)
      }
      if(style===2){
        mould(m,[[upper[0],upper[1]-.074,upper[1],.019],[a[0],a[1]-.142,a[1],.067],
          [d[0],d[1]-.086,d[1],.061],[h[0],h[1]-.036,h[1],.024]],white,M.paint)
        if(m.near)for(const s of signs)strut(m,delta(a,0,-.072,.067*s),delta(d,0,-.041,.061*s),.008,chrome,M.chrome)
      }
      if(style===3)line([lerp3(b,upper,.236),delta(crest,.026,-.142),h],.013,M.secondary)
    }else if(!style)line([lerp3(b,upper,.282),delta(b,.141,.113),lerp3(b,lower,.727),h],.015,M.secondary)
  }else{
    const knee=lerp3(b,lower,.536),sloping=style===1&&!aero
    const yFrame=mtb&&style===3
    if(yFrame||wing){
      const mid=delta(lerp3(upper,h,.539),-.051,wing?-.102:-.077)
      frame(b,mid,t*1.311)
      frame(mid,neck,t)
      frame(mid,head,t*1.592)
      flank(m,[[neck[0],neck[1]],[mid[0],mid[1]+.051],[h[0],h[1]+.017],
        [lower[0],lower[1]],[mid[0]+.049,mid[1]-.034],[b[0],b[1]],
        [mid[0]-.049,mid[1]-.014]],.026,white,M.paint,.052)
    }else{
      if(mtb&&style===2)line([b,delta(knee,.057,-.031),delta(lower,-.079,-.014),lower],.039)
      else frame(b,lower,lowerWidth)
      if(beam){
        const mount=lerp3(b,lower,.653)
        line([neck,delta(upper,.134),delta(mount,-.039,.108),head],.032)
        frame(mount,delta(mount,-.039,.11),.044)
        frame(lerp3(b,lower,.352),mount,.053,carbon,M.steel,.047)
      }else if(!mixte){
        const lug=sloping?lerp3(b,upper,mtb||p.bmx?.663:.812):upper
        if(style===2&&!aero&&!mtb){
          for(const dz of [-.025,.025])frame(delta(lug,0,0,dz),delta(h,0,0,dz),.011)
          frame(lerp3(b,upper,.828),lerp3(upper,h,.233),.012,white,M.secondary)
        }else if(style===2&&mtb)line([upper,delta(lerp3(upper,h,.633),.02,.049),h],.029)
        else frame(lug,h,foil?.022:t*.892)
      }
      if(foil&&!beam){
        // Reduced-depth stays and a swept-down trailing edge at the tyre.
        flank(m,[[b[0]-.024,b[1]],[b[0]+.038,b[1]-.016],[upper[0]+.056,upper[1]],[upper[0]-.019,upper[1]]],
          .019,white,M.paint,.038)
        flank(m,[[b[0],b[1]],[lower[0],lower[1]-.029],[h[0],h[1]],[knee[0]-.064,knee[1]+.015]],
          .024,white,M.paint,.048)
        if(style===2)flank(m,[[upper[0],upper[1]+.019],[h[0],h[1]],[knee[0],knee[1]],[upper[0],upper[1]-.094]],
          .025,white,M.secondary,.05)
      }
      if(m.near&&!mixte&&!(mtb&&style===2)){
        const stripe=(j,k,c)=>frame(lerp3(b,lower,j),lerp3(b,lower,k),lowerWidth+.0013,c,M.secondary)
        stripe(.641,.778,white)
        stripe(.812,.849,white)
        if(p.vintage||style===0)for(const j of [.011,.934])
          frame(lerp3(b,lower,j),lerp3(b,lower,j+.063),lowerWidth+.003,chrome,M.chrome)
      }
    }
    if(!p.bmx&&!has('trials')&&!step&&!has('swing')&&!has('fixed')&&!has('vintage')&&
      !has('framebag')&&!beam&&!wing&&!yFrame&&!(aero&&style===2)&&m.fine)bottle(m,b,neck)
  }
  if(mixte)return h
  if(wing)return lerp3(b,delta(lerp3(upper,h,.539),-.051,-.102),.452)
  if(beam)return lerp3(b,lower,.331)
  return lerp3(b,upper,(style===1||foil)&&!curve?.718:.919)
}

export function bicycle(m,p){
  const {key,has,kit,head,hubRear,seatX,seat:y,crank:b,form,mtb,bmx,stem,front,rr,rear}=p
  const mixte=form==='stepbike'&&p.style===3
  const fold=form==='fold',aero=form==='aero',swing=has('swing')
  const topSeat=has('trials')?.405:fold?.476:mtb||bmx?.61:y-.148
  const upper=lerp3(b,[seatX,y,0],(topSeat-b[1])/(y-b[1]))
  const neck=delta(upper,0,.027)
  const h=delta(head,0,-.022),lower=delta(head,Math.tan(p.rake)*.121,-.121)
  const t=aero?.029:mtb?.026:p.vintage?.015:.019
  const frame=(a,b,r=t,col=white,tex=M.paint)=>strut(m,a,b,r,col,tex)
  const lug=bicycleFrame(m,p,upper,neck,lower,h,t)
  seat(m,p,neck)
  cycleClips(m,p,b,neck,t)
  band(m,...b,.035,.092,steel)
  const pivot=swing?delta(b,.029,.089):b
  for(const s of signs){
    const axle=delta(hubRear,0,0,s*Math.max(.069,p.width*.5+.027))
    const joint=delta(pivot,0,0,s*.035)
    frame(axle,joint,mtb?.017:.012)
    const tab=delta(lug,0,0,s*.021)
    if(swing){
      const rocker=delta(tab,.122,-.066)
      frame(axle,rocker,.016)
      frame(rocker,tab,.024,carbon,M.steel)
      if(s===1&&m.near)coil(m,delta(rocker,0,0,-.021),lerp3(b,lower,.453),.027,kit.spring)
      band(m,...tab,.026,.033,chrome)
    }else{
      const mid=delta(lerp3(axle,tab,.513),0,mixte?.023:0,s*.021)
      tube(m,[axle,mid,tab],mixte?.011:.012,white,M.paint)
    }
    if(has('pegs'))band(m,...delta(axle,0,0,s*.049),.02,.12,iron)
    if(m.near)band(m,...axle,.018,.031,chrome,M.chrome,6)
  }
  if(has('framebag')&&m.near){
    const pts=[lerp3(upper,h,.014),lerp3(upper,h,.971),lerp3(b,lower,.561),lerp3(b,upper,.394)]
    flank(m,pts.map(([x,y])=>[x,y-.016]),.049,0x605740,M.fabric,.098)
    for(const s of signs)strut(m,delta(pts[0],.026,-.059,.052*s),delta(pts[1],-.071,-.063,.052*s),.005,0xd6b264)
  }
  if(m.fine&&p.gears>1){
    tube(m,[delta(p.head,.008,-.05,-.018),delta(b,.003,-.028,-.023),delta(hubRear,0,0,-.084)],.003,black,M.rubber,4)
    band(m,...delta(hubRear,.037,.051,-.068),.027,.03,0xc84725)
  }
  if(has('crate'))loader(m,p)
  if(form==='longtail'){
    const y=rr*2+.134
    if(p.style===1){
      for(let j=0;j<9;j++)m.box(rear-.198+.088*j,y,0,.078,.032,.282,0xbb9366,M.wood)
    }else m.block(rear+.134,y,0,.794,.077,.242,.037,kit.leather,M.fabric)
    if(p.style===3){
      m.block(rear+.16,y+.145,0,.489,.274,.336,.027,white,M.paint)
      m.block(rear+.16,y+.289,0,.496,.041,.349,.017,carbon)
    }
    for(const s of signs){
      frame(delta(hubRear,-.046,0,s*.067),[rear-.182,y,s*.089],.012)
      frame([rear-.182,y,s*.089],[seatX,y,s*.089],.015)
      frame([seatX-.142,y,s*.089],delta(b,0,0,s*.041),.014)
      m.box(rear+.136,.207,.136*s,.613,.031,.096,0xaa8851,M.wood)
      if(p.style===2)tube(m,[[rear-.172,y,s*.091],[rear-.172,y+.181,s*.174],
        [seatX-.141,y+.181,s*.174],[seatX-.141,y,s*.09]],.013,kit.hardware,M.chrome)
    }
  }
}
