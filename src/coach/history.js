// The position of a finish in this list is part of an EM1/EB1 order.
// Keep it separate from preview dirt, damage, cargo and paint choices.
export const histories=['From seed','Factory original','Restored','Running repairs','Club racer',
  'Custom build','Road trips','Fleet service','Well travelled']
const kinds=['','original','restored','repair','club','custom','tour','fleet','worn']
export const finishTags='xnrpcbtfw'
const service=new Set(('taxi police pursuit sheriff medic ambulance fire rescue military patrol field convoy '+
  'ladder post cash interceptor response postie dispatch delivery').split(' '))
const restored=['original','restored','restored','club','tour','worn','custom']
const track=['club','custom','original','club','custom','restored','worn','club','original']
const trade=['fleet','fleet','repair','original','worn','worn','repair','fleet','original']
const privateCar=['original','original','restored','custom','tour','tour','repair','worn','original','custom','club']

export function fitHistory(p,r){
  const {type,key,kit,order,cycle,pedal}=p
  const spec=order.spec||{}
  const working=service.has(key)||p.bus||p.truck||p.has?.('patrol')||p.has?.('medical')||p.has?.('army')
  const racing=p.race||p.sport||['racer','stock','hillclimb','dragster','tuner','rally'].includes(key)
  const old=p.brass||p.vintage||p.fins||p.era<1962
  const civilian=p.bed||p.panel||p.rugged||p.step||type.form==='cargo'||p.trail
  const generated=r.pick(working?['original','fleet','fleet','worn','restored','fleet','worn']:
    racing?track:old?restored:civilian?trade.concat(['tour','tour','custom','original']):privateCar)
  const kind=kinds[spec.history]||generated
  const choice=kinds.indexOf(kind),side=r()<.5?-1:1
  const oxides=[0x804331,0x756f63,0xb1aa94,0x426471,0x363d46,0x687055,0x873e39,0x828587]
  const inks=[0xf0d7a1,0xd99433,0xb2dbd2,0xe25a37,0xe8e4dd,0xf8c341]
  const owner=p.owner={kind,choice,name:histories[choice],side,donor:r.pick(oxides),ink:r.pick(inks),
    badge:r.int(48,55),number:r.int(40,47),variation:r.int(0,3)}
  if(cycle)owner.number=kit.plate
  else if(p.form==='racer')owner.number=40+p.motto
  p.wear=[0,.06,.155,.836,.391,.239,.588,.52,1.049][choice]*r(.849,1.128)
  if(kind==='original'||kind==='worn')return
  if(kit.saddle==='Contrast')owner.ink=0xece0c1
  // Accessories affect the body envelope, so fit them before budgeting
  // storage or measuring roof clearance. Never override a chosen fitting.
  if(cycle){
    if(!spec.colourRim&&kind==='custom'){kit.rimFinish='Contrast';kit.rim=0xffffff}
    if(!spec.metal&&(kind==='restored'||kind==='custom')){
      const brass=old&&kind==='restored'
      kit.hardware=brass?0xcda260:0xafaead;kit.metal=brass?'Brass':'Satin'
    }
    if(!spec.saddle&&kind==='restored'){kit.saddle='Tan';kit.leather=0xab6640}
    if(!spec.number&&kind==='club')kit.number='Numbered'
    if(!spec.number&&kind==='fleet'&&pedal&&!p.has('basket'))kit.number='Numbered'
    return
  }
  if(kind==='restored'||kind==='custom'){
    if(!spec.metal)kit.rim=kind==='custom'?r.pick([0x332f31,0xc88649,0xe9d397]):0xe1dcd1
    if(!spec.rim&&old&&!p.brass)kit.whitewall=true
  }
  if(kind==='tour'&&!p.street&&!spec.carrier&&!spec.aerial&&!spec.sunroof&&!p.open&&!p.sport&&!p.brass&&!p.single&&!p.fins)kit.rack=true
  if(kind==='club'&&!spec.wing&&!p.wagon&&!working&&!p.brass&&!p.single&&!p.utility&&!old){
    kit.wings=true;kit.spoiler=owner.variation
  }
  if(kind==='custom'&&!spec.scoop&&!p.panel&&!p.high&&!p.brass&&!p.single&&p.F-p.front>.677)kit.scoop=true
}
