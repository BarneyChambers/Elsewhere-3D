import {clamp,TAU} from '../../Elsewhere/src/math.js'
import {ink,tint} from './finish.js'

function screw(m,hub,radius,sign){
  const [x,y,z]=hub
  const rotor=m.part('screw',hub,[0,0,1],sign)
  const colour=m.p.drive==='surface'?ink.steel:ink.bronze
  rotor.beam([x,y,z-.054],[x,y,z+.053],radius*.277,colour,'metal',radius*.194,12)
  if(!m.near)return
  const n=m.p.speed>21?4:3
  for(let i=0;i<n;i++){
    const angle=TAU*i/n
    const at=(d,t,z0)=>[x+d*radius*Math.cos(angle+t*sign),y+d*radius*Math.sin(angle+t*sign),z+z0*sign*radius]
    // The tip trails the hub and the blade twists along its radius.
    rotor.grid([
      [at(.202,-.31,-.15),at(.216,.08,.01),at(.23,.42,.141)],
      [at(.609,-.139,-.19),at(.647,.243,0),at(.51,.641,.174)],
      [at(.91,.045,-.126),at(.982,.326,-.008),at(.787,.689,.141)],
      [at(.979,.192,-.092),at(1,.391,-.023),at(.933,.593,.036)]
    ],colour,'metal')
  }
}

function outboard(m,c,x,sign){
  const {p}=m
  const top=p.sections.at(-1).y,span=p.overhang
  const size=clamp(p.kw/p.engines/195,.15,1)
  const width=.218+size*.218,h=.269+size*.269
  const z=p.stern+.52*span,hinge=[x,top-.079,p.stern+span*.174]
  const turn=m.part('steer',hinge,[0,1,0],.413)
  const motor=turn.part('trim',hinge,[1,0,0],-.184)
  const cover=c.variant===1?ink.iron:c.variant===2?c.hull:p.drive==='electric'?c.base:ink.black
  const colour=c.variant===2?c.base:c.stripe
  const low=top-.063,high=low+h
  m.box([x,top-.115,p.stern],width*.797,.21,.11,ink.iron,'metal',.024)
  m.beam([x-width*.4,hinge[1],hinge[2]],[x+width*.4,hinge[1],hinge[2]],.031,c.rail)
  motor.loft([
    [x,low-.044,z,width*.7,span*.548],[x,low+.03,z,width*.972,span*.756],
    [x,low+h*.68,z-span*.026,width,span*.772],[x,high-.045,z-span*.041,width*.853,span*.681],
    [x,high,z-span*.026,width*.716,span*.48]
  ],cover,'paint',.088)
  const leg=ink.iron
  const prop=Math.min(p.draft*.349,.094+size*.069)
  const y=-p.draft+prop*1.082
  motor.loft([
    [x,y,z+span*.042,width*.184,span*.196],[x,.023,z-span*.034,width*.315,span*.341],
    [x,low,z-span*.061,width*.64,span*.552]
  ],leg,'metal')
  if(!m.near)return
  motor.box([x,y+prop,z+.023],width*.731,.018,span*.569,ink.iron,'metal',.014)
  motor.box([x,(y-p.draft)*.5,z],.017,y+p.draft,span*.164,leg)
  motor.beam([x,y,z-span*.187],[x,y,z+span*.148],.018,leg,'metal',.052)
  screw(motor,[x,y,z+span*.186],prop,sign)
  const back=z+span*.378
  motor.box([x,low+h*.321,back-.018],width*.747,.028,.016,colour)
  for(const side of [-1,1]){
    const q=x+width*side*.5
    motor.box([q,low+h*.456,z],.007,h*.116,span*.501,colour)
    if(m.fine){
      const count=3+Math.round(size*3)
      for(let i=0;i<count;i++)motor.box([q,low+h*.63,z+(i/count-.46)*span*.42],.007,.046,.011,ink.rubber)
      motor.beam([x+side*width*.31,low+.045,p.stern-.055],
        [x+side*width*.31,low-.1,z],.013,ink.steel)
    }
  }
  if(m.fine){
    motor.box([x,low+h*.661,back-.013],width*.538,.068,.029,ink.iron,'metal',.009)
    for(const s of [-1,1])motor.beam([x+s*width*.172,low+h*.72,back-.009],
      [x,low+h*.601,back-.002],.009,ink.bright)
    m.tube([[x-width*.4,top-.033,p.stern-.17],[x-width*.45,top+.055,p.stern-.11],
      [x-width*.48,top+.057,p.stern+.073],hinge],.015,ink.black,'flat',6)
  }
}

function jet(m,c,x){
  const {p}=m
  const y=.017,z=p.stern
  const r=clamp(p.draft*.392,.089,.193)
  m.beam([x,y,z-.046],[x,y,z+.028],r*1.069,ink.iron,'metal',r*1.069,12)
  const nozzle=m.part('steer',[x,y,z],[0,1,0],.392)
  nozzle.beam([x,y,z+.019],[x,y,z+.142],r*.969,ink.steel,'metal',r*.836,14)
  nozzle.beam([x,y,z+.142],[x,y,z+.149],r*.702,ink.black,'flat',r*.699,14)
  if(!m.near)return
  nozzle.ring([x,y,z+.148],[0,0,1],r*.716,.009,c.rail,'metal',16)
  const gate=nozzle.part('reverse',[x,y,z+.055],[1,0,0],1.219)
  gate.box([x,y+r+.019,z+.077],r*2.05,.048,.136,ink.iron,'metal',.017)
  for(const s of [-1,1])gate.beam([x+s*r,y,z+.055],[x+s*r,y+r,z+.118],.013,ink.steel)
}

function shaft(m,c,x,sign){
  const {p}=m
  const surface=p.drive==='surface',external=p.overhang>0
  const depth=surface?.71:1
  const r=clamp(p.draft*.272,.097,.263),y=depth*(-p.draft+1.063*r)
  const z=external?p.stern+p.overhang*.584:p.stern-.427
  const box=external?m.part('steer',[x,.03,p.stern],[0,1,0],.362):m
  if(external){
    m.box([x,.019,p.stern],.327,.318,.07,ink.iron,'metal',.044)
    box.beam([x,.051,p.stern+.033],[x,y,z-.04],surface?.042:.084,c.rail,'metal',surface?.033:.054)
    box.box([x,y+r,z-.052],.254,.021,.189,ink.steel,'metal')
  }else{
    box.beam([x,y+.249,z-.537],[x,y,z-.031],.032,ink.steel)
    box.beam([x,y,z-.083],[x,y+r*.96,z-.088],.023,c.rail)
    const rudder=m.part('steer',[x,y,z+.224],[0,1,0],.593)
    rudder.beam([x,y,z+.224],[x,y+r+.19,z+.224],.027,ink.steel)
    rudder.loft([[x,-p.draft,z+.281,.031,.174],[x,y+r,z+.253,.042,.203]],ink.iron,'metal',0)
  }
  screw(box,[x,y,z],r,sign)
}

export function propulsion(m,c){
  const {p}=m
  for(let i=0;i<p.engines;i++){
    const sign=i%2?-1:1
    const spacing=p.hull==='cat'||p.hull==='tunnel'?.542:p.engines===2?.372:.223
    const x=(i-(p.engines-1)*.5)*p.beam*spacing
    if(p.drive==='outboard'||p.drive==='electric'&&p.tiller)outboard(m,c,x,sign)
    else if(p.drive==='jet')jet(m,c,x)
    else if(m.near||p.overhang)shaft(m,c,x,sign)
  }
}
