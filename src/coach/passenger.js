import {clamp,mix} from '../../Elsewhere/src/math.js'

// The relationship of axles, pillars and glass matters more than length
// alone. Choose a body grammar first, then move its hard points together.
export function passenger(p,r){
  const {key,face,kit,hip,R,F,w,doorB,sill}=p
  const i=p.design.index,of=(...a)=>a[i],is=(...keys)=>keys.includes(key)
  const width=(base,roof)=>{p.waist=base;p.glassW=w-base;p.roofW=w*roof}
  const roof=(height,rise=.093)=>{
    p.roof=Math.max(p.roof,height)
    p.top=p.roof-rise
  }
  const aero=(bow,rise)=>{
    p.soft=true;p.flatNose=false
    p.bow=bow;p.rise=rise
    p.kick=.077+rise*.57
    p.crownRise=r(.071,.106)
    p.tail+=rise*.88
    p.hoodAt=r(.197,.337)
    p.over=r(.148,.213)
    p.camber=r(.052,.072)
    kit.sunroof=kit.sunroof||i===2&&r()>.56
  }
  if(is('sedan','taxi','executive','estate','liftback','hatch','mpv')){
    face.lamp=of(r.pick(['twin','quad','round']),r.pick(['stack','sealed','quad']),
      r.pick(['blade','swept','projector']),r.pick(['wrap','split','projector']))
    if(i===0){width(.048,.817);p.over=.063}
    if(i===2||i===3)aero(i===2?.087:.063,i===2?.071:.1)
  }
  if(is('sedan','executive','taxi')){
    if(i===0){
      p.front=hip[0]+.751;p.crown=hip[0]+r(.292,.435)
      p.rear=R+r(.753,.93)
      p.cabEnd=p.rear+r(.234,.431)
      p.peak=sill-.035;p.nose=sill-r(.051,.114)
    }else if(i===2||i===3){
      const fast=i===3&&key==='sedan'
      p.front=Math.min(F-.487,hip[0]+(fast?.952:1.147))
      p.crown=hip[0]+(fast?.152:.312)
      p.rear=R+(fast?.231:r(.626,.767))
      p.cabEnd=doorB-(fast?r(.188,.274):r(.522,.696))
      width(i===2?.108:.099,fast?.651:.733)
      p.fender=fast?.038:.016
      p.nose=Math.max(sill-(fast?.374:.279),p.nose-.025)
      p.peak=Math.max(p.peak,sill-.078)
      if(fast){p.tail+=.025;kit.wings=true;kit.spoiler=3}
      if(key==='executive')face.grille=i===2?'split':'vertical'
    }
  }
  if(is('estate','woodie','hatch','liftback')){
    const long=is('estate','woodie'),lift=key==='liftback'
    p.rear=R+of(.087,.117,.263,.134)
    if(i<2||key==='woodie'){
      p.cabEnd=p.rear+(lift?.597:long?.116:i===0?.193:.393)
      p.roofW=w*(long?.862:.81)
      if(!long&&i===1){
        p.fourDoor=false;p.doorB=hip[0]-.586
        p.crown=hip[0]+.234
        p.fender=.026
      }
      if(key==='woodie'){
        p.raised=i===3
        p.soft=false;kit.whitewall=true;p.crown=hip[0]+.393
        p.roofW=w*.887;p.waist=.052;p.glassW=w-.052
      }
    }else{
      p.cabEnd=p.rear+(i===3&&!lift?.267:long?.624:lift?1.073:.729)
      p.front=Math.min(F-.42,hip[0]+(i===3?1.122:.971))
      p.crown=hip[0]+(i===3?.328:.146)
      width(.092,i===3?.798:.694)
      if(i===2){
        p.fender=long?.027:.039
        if(!long)kit.wings=true
        kit.spoiler=3
      }
      if(i===3&&!lift)roof(sill+.716)
    }
  }
  if(key==='mpv'){
    roof(sill+of(.933,.863,.857,1.034))
    p.raised=i===0||i===3
    p.rear=R+of(.061,.112,.222,.08)
    p.cabEnd=p.rear+of(.083,.174,.375,.094)
    p.front=F-of(.424,.648,.337,.31)
    p.crown=hip[0]+of(.439,.248,.171,.52)
    p.doorA=hip[0]+.759
    p.nose=sill-of(.21,.177,.151,.164)
    p.peak=sill-.022;p.fender=.016
    p.fourDoor=true;p.sliding=true
    width(.061,of(.873,.821,.799,.881))
    if(i<2)aero(.052,.044)
    face.lamp=of('wrap','quad','swept','projector')
  }
  if(key==='suv'){
    p.rear=R+of(.081,.087,.274,.133)
    p.cabEnd=p.rear+of(.073,.161,.971,.384)
    p.crown=hip[0]+of(.487,.385,.212,.298)
    p.nose=sill-of(.063,.067,.147,.122)
    if(i>=2){
      aero(.084,.101);width(.123,i===2?.706:.784)
      p.fender=i===2?.034:.063;p.front=hip[0]+1.013
      kit.spare=false;kit.rack=i===3&&kit.rack
      face.lamp=i===2?'projector':'blade'
      face.grille=i===2?'mesh':'split'
      kit.wings=i===2;kit.spoiler=3
    }else{
      width(.061,.871)
      p.soft=false;p.flatNose=true;p.over=.059
    }
  }
  if(key==='hearse'){
    p.fourDoor=false;p.raised=true;p.vinyl=true;p.soft=false
    p.rear=R+.091;p.cabEnd=R+of(.178,.244,.397,.15)
    p.crown=hip[0]+of(.327,.451,.147,.291)
    p.peak=sill-.014;p.nose=sill-.061;p.over=.092
    roof(sill+of(.911,.963,.815,1.057),.134)
    width(.073,.851)
    kit.rack=kit.sunroof=false;kit.wheel=i===2?'disc':'wire'
    face.lamp=of('twin','stack','wrap','quad');face.grille='vertical'
  }
}

// Both the crown mesh and the glass sample this longitudinal curve.
// Keep the highest station over the passengers. Long-roof vehicles need
// a flatter surface for roof rails, racks and equipment.
export function roofCurve(p,r){
  const {key,design,top,sill,cabEnd,crown,kit}=p
  if(p.open||p.raised||crown-cabEnd<.473)return
  if(!p.bow){
    const canopy=key==='hypercar'||key==='prototype'||key==='supercar'&&design.index===2
    const compact=p.form==='bubble'||key==='kei'&&design.index===2
    if(!canopy&&!compact)return
    p.bow=r(.055,.096)
    p.rise=0
  }
  const field=Math.min(.68,top-sill-(p.rise||0))
  if(field<.257)return
  const scale=kit.rack||p.wagon&&kit.wings?.49:1
  const fast=key==='sedan'&&design.index===3||key==='liftback'||p.sport
  const peak=mix(cabEnd,crown,clamp((p.hip[0]-cabEnd)/(crown-cabEnd)-.081,.379,.681))
  const front=Math.min(field*.153,r(.041,.078))*scale
  const rear=Math.min(field*.261,r(.055,.109)*(fast?1.64:p.wagon?.74:1))*scale
  p.cap={peak,front,rear}
}

export function dropAt(p,x){
  if(!p.cap)return 0
  const {peak,front,rear}=p.cap
  const f=x>peak
  const t=clamp((x-peak)/((f?p.crown:p.cabEnd)-peak))
  return (f?front:rear)*t*t
}
