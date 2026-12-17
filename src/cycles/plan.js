import {fitHistory} from '../coach/history.js'
import {clamp} from '../../Elsewhere/src/math.js'
import {seedPart} from '../coach/design.js'
import {bikeProfiles,bikeParts,cycleIndex,bikeSlot} from './catalogue.js'

const years={
  oldtimer:[1903,1916],boardtrack:[1910,1927],dispatch:[1934,1954],outfit:[1938,1961],springer:[1930,1956],
  boxer:[1948,1975],retrogrid:[1981,1994],moped:[1962,1989],mod:[1960,1977],scooter:[1953,1978],
  cafe:[1958,1973],hardtail:[1950,1975],dustbin:[1950,1963],chopper:[1968,1984],salt:[1948,1969],
  timetrial:[2004,2026],safety:[1887,1901],banana:[1964,1979],klunker:[1965,1982],electric:[2017,2026],
  escooter:[2015,2026],baker:[1923,1961],utility:[1935,1987],mixte:[1959,1988],randonneur:[1960,1992]
}
const singles=['bobber','hardtail','dragbike','trials','boardtrack','oldtimer','dustbin','salt','speedway']
const colours={Black:0x28252a,Tan:0xb17345,Oxide:0x69392d,Ivory:0xd7c7a2,Contrast:0xffffff}
const frames={Satin:0xadaca6,Black:0x393c41,Brass:0xcda260,Copper:0xb9754a}
const rims={Silver:0xc9c8c0,Black:0x414347,Gold:0xd7ac61,Body:0xffffff,Contrast:0xffffff}
export function cyclePlan(order){
  const {key,spec:s={}}=order,type=cycleIndex.get(key)
  const {form,pedal,unit,flags}=type
  const has=name=>flags.includes(name)
  const r=seedPart(order,'geometry'),cut=seedPart(order,'cycleKit'),dye=seedPart(order,'trim')
  const index=s.profile?s.profile-1:seedPart(order,'profile').int(0,3)
  const design={index,name:bikeProfiles(type)[index]}
  const pick=(...list)=>list[index]
  const parts=bikeParts(type)
  const manual=Object.fromEntries(parts.map(([k,,row])=>[k,row[s[k]-1]]))
  const stance=pick(0,-1,1,0)
  const sidecar=has('side'),race=has('race'),sport=form==='sport',cruiser=form==='cruise',offroad=form==='dirt'
  const step=form==='step'||form==='cub',old=form==='vintage',mtb=form==='mtb',bmx=form==='bmx'
  const trail=offroad||mtb||has('gravel')||has('adventure')||has('army')||has('beak')
  const vintage=old||has('vintage')||has('brass')
  const era=seedPart(order,'year').int(...(years[key]??(vintage?[1955,1982]:cruiser||form==='classic'?[1976,2016]:
    pedal?[1986,2026]:[1993,2026])))
  // Independent decisions keep the frame silhouette repeatable across
  // paint, equipment and powertrain changes. Profiles bias the choice.
  const sculpt=seedPart(order,'silhouette'),shapes=parts.find(([k])=>k==='bodywork')[2]
  const signature=has('mixte')?3:has('peanut')||has('trials')||has('trellis')||has('thin')?1:
    has('box')?2:has('fins')||has('club')&&form==='classic'?3:undefined
  const style=s.bodywork?s.bodywork-1:signature!==undefined&&sculpt()<.587?signature:
    sculpt()<.28?index:sculpt.int(0,3)
  const fork=manual.fork??(pedal?has('shock')?(style===3?'Dual crown':'Suspension'):
    vintage?sculpt.pick(['Truss','Curved','Curved']):has('aero')||bmx?'Straight':
    sculpt.pick(['Straight','Curved','Curved',mtb?'Suspension':'Straight']):
    old?'Girder':has('springer')?sculpt.pick(['Girder','Springer','Springer']):
    vintage?sculpt.pick(['Gaiters','Telescopic','Leading link']):sport?'Inverted':
    offroad?sculpt.pick(['Inverted','Inverted','Gaiters','Telescopic']):
    cruiser?sculpt.pick(['Telescopic','Springer','Telescopic','Girder']):
    step?sculpt.pick(['Leading link','Telescopic']):sculpt.pick(['Inverted','Gaiters','Telescopic']))
  const short=has('short'),long=has('long'),wide=has('wide'),electric=unit==='battery'
  const road=pedal&&(unit==='drop'||unit==='aero')
  // A second, continuous frame choice sits under the four selectable
  // bodies. Keep the axle, fork, drivetrain and contact patches in sync.
  const layout=seedPart(order,'layout'),formCut=layout.int(0,3)
  const stream=has('stream')||has('dustbin')
  const cutBy=(...a)=>a[formCut]
  const stretch=pedal?0:cutBy(-.036,-.012,.051,.016)+layout(-.024,.023)
  const span=r(.978,1.028)+pick(0,-.034,.041,cruiser?.096:.02)+(s.length||0)*(pedal?.00068:.0011)
  const scale=r(.982,1.022)*(pedal?1:1+layout(-.021,.018)+cutBy(-.034,.044,-.025,.013)*(step?2.18:1))
  const rr=type.rr*scale
  const fr=type.fr*scale*(pedal?1:1+cutBy(.011,.026,.031,-.046)+layout(-.016,.016))
  const base=Math.max(rr+fr+(pedal?.25:.46),type.base*(span+stretch))
  const rear=-base/2,front=-rear
  const width=type.width*r(.941,1.081)*(1+.0034*(s.tyre||0))
  const frontWidth=Math.min(pedal?width:wide?.208:step?.125:cruiser||offroad?.109:.133,width*(pedal?1:wide?.93:step?.959:.819))
  let rake=clamp(type.rake+r(-1.36,1.63)+(s.rake||0)*.061+pick(0,-1,1,cruiser?3:-1)+(pedal?0:cutBy(-2,1,2.8,-1.35)),13,49)*Math.PI/180
  const load=manual.cargo??(has('trunk')&&has('bags')||has('trunk')&&has('cases')?'Touring set':
    has('trunk')?'Top case':has('bags')||has('cases')||has('satchels')?'Panniers':
      has('basket')?'Front basket':has('touring')||has('rack')&&cut()>.43?'Roll':
        (race||sidecar||short||form==='cargo'||has('crate')||old||sport||has('sissy')?'None':
          index===2?cut.pick(['Roll','Panniers','None']):'None'))
  const panniers=load==='Touring set'||load==='Panniers'
  const trunk=load==='Touring set'||load==='Top case'
  const wheel=manual.rim??(has('disc')?'Disc':pedal&&!has('aero')&&!has('colour')?
    cut.pick(['Wire','Wire','Laced',road?'Deep rim':'Wire']):vintage||old||has('army')?'Wire':offroad&&!has('slick')?sculpt.pick(['Wire','Wire','Laced','Cast']):
      step?cut.pick(['Cast','Wire','Disc','Turbo']):cruiser?cut.pick(['Wire','Cast','Disc','Laced']):
        cut.pick(['Blades','Split','Cast','Deep rim','Turbo']))
  const tyres=manual.rubber??(has('white')?'Whitewall':has('slick')?'Slick':trail?'Off road':
    (pedal&&cut()<.36||vintage&&cut()<.26)?'Tan wall':'Road')
  const lamp=manual.lamp??(has('blade')?'Blade':has('tower')?'Stacked':has('box')?'Rectangle':
    has('twin')?pick('Twins','Blade','Twins','Stacked'):vintage||cruiser||pedal||old?'Round':
      offroad?cut.pick(['Rectangle','Stacked','Rally']):cut.pick(['Twins','Round','Rectangle','Blade']))
  const guard=manual.guard??(has('fenders')||vintage&&!race||has('skirt')||has('shield')?'Full length':
    pedal||has('trials')||has('drag')?'Bare':'Short')
  const number=manual.number??(race?'Numbered':'None')
  const mirrors=manual.mirrors??(pedal||race||old||has('rigid')||has('trials')?'None':index===1?'Bar end':'Stalk')
  const screen=manual.screen??(pedal||has('dustbin')?'None':has('fair')||has('screen')||has('adventure')||has('tall')||has('tower')?
    'Touring':sport||has('bat')||has('club')?'Flyscreen':'None')
  const saddle=manual.saddle??(vintage||cruiser||has('army')||pedal&&!trail?dye.pick(['Tan','Black','Oxide','Black']):
    has('mx')||index===3&&sport?'Contrast':'Black')
  const exhaust=manual.exhaust??(has('exhaust')||offroad?'High':has('pipes')||has('slash')?'Twin':
    race||short?'Short':cruiser?'Low':cut.pick(['Low','Short','Twin']))
  const rimFinish=manual.colourRim??(vintage||has('white')?'Silver':dye.pick(['Silver','Black','Black','Gold','Body']))
  const metal=manual.metal??(has('brass')?'Brass':sport||mtb||has('army')?'Black':dye.pick(['Black','Satin','Satin']))
  const bars=manual.bars??(pedal?({drop:'Drop',flat:'Straight',sweep:'Swept',aero:'Aero',rise:'Riser'})[unit]:
    has('apes')?'Tall':sport||has('low')&&!cruiser?'Clip-on':has('dragbar')?'Straight':
      cruiser||step?'Swept':offroad||has('high')?'Riser':pick('Straight','Clip-on','Riser','Straight'))
  const low=bars==='Clip-on'||bars==='Drop'||bars==='Aero'
  const upright=bars==='Swept'||bars==='Tall'
  const reach=clamp((low?pedal?.569:.585:upright?.431:offroad?.535:.515)+r(-.022,.032)+
    pick(0,-.018,.009,.028),.397,.641)
  const handleW=clamp((bars==='Aero'?.158:bars==='Drop'?.208:offroad||mtb?.379:cruiser?.399:upright?.327:pedal?.311:.346)
    *r(.941,1.063)+.00071*(s.width||0),.15,.459)
  // Both the skin and rider use the same contact points. Leave room for
  // the crank circle at maximum saddle height and the stretched frames.
  const saddleRise=pedal?0:cutBy(-.024,.032,-.022,.028)+layout(-.011,.011)
  const seat=clamp(type.seat+saddleRise+r(-.016,.016)+pick(0,-.021,.01,cruiser?-.029:.014)+.0007*(s.roof||0),
    Math.max(.606,rr*2+(pedal?.048:cruiser?-.132:-.071)),pedal?1.014:.972)
  const seatX=pedal?rear+(form==='longtail'?base-.776:form==='cargo'?.338:
    clamp(base*.32,.27,.396))+r(-.017,.014):
    clamp(rear+(cruiser||has('drag')?Math.min(.715,.342*base):step?.41*base:
      has('long')?.445*base:(old?.354:.394)*base)+r(-.022,.026),rear+rr*.877,front-.54)
  const hip=[seatX,seat+(pedal?.089:.102),0]
  const barY=clamp(seat+(low?pedal?-.011:sport?.116:.075:bars==='Tall'?.589:upright?.306:
    bars==='Riser'?.203:pedal?.082:.194)+.00096*(s.base||0)+stance*.025+(pedal?0:cutBy(.008,.048,-.036,.019)),
    Math.max(fr*2+.086,.785),1.398)
  const barX=seatX+reach
  const stemY=cruiser?Math.max(fr*2+.154,seat+.236+pick(.031,.006,.054,.013)):
    Math.max(fr*2+.075,Math.min(barY-.045,seat+(pedal?-.033:old?.126:.084)))
  if(cruiser)rake=clamp(Math.max(rake,Math.atan((front-barX-.242)/(stemY-fr))),.408,.954)
  const headX=front-Math.tan(rake)*(stemY-fr)
  const stem=[headX,stemY,0],hubFront=[front,fr,0],hubRear=[rear,rr,0]
  const cargoFork=form==='cargo'
  const head=cargoFork?[barX+.062,stemY,0]:stem
  const grip=[barX,barY,handleW]
  const crankLength=pedal?bmx?.151:r(.158,.173):.141
  const bbX=pedal?seatX+(form==='beach'?.182:.109):seatX+(cruiser?.336:step?.315:offroad?.112:sport?.044:.142)
  const bbY=pedal?clamp(seat-.624,bmx?.273:.281,.395):Math.max(.236,seat-(cruiser?.395:step?.478:offroad?.542:.462))
  const crank=[bbX,bbY,0],pegZ=pedal?Math.max(.117,width*.5+.077):step?.165:Math.max(sport?.244:.203,width*.5+.096)
  const sideZ=sidecar?1.014:0
  const left=Math.max(handleW+.061,mirrors==='None'?0:handleW+(mirrors==='Bar end'?.155:.089),
    panniers?(pedal?.348:.487):0,has('bat')?.456:0)
  const w=sidecar?sideZ+.485:left,offset=(w-left)*.5
  const cowl=stream?{
    crown:Math.max(seat+.093,fr*2+.139)+[.059,-.012,.129,.031][style]+cutBy(-.018,.046,-.033,.032),
    rake:[.24,.289,.169,.341][style]+layout(-.036,.037),
    glass:screen==='Touring'?.294:screen==='Flyscreen'?.176:has('stream')?0:[.156,.079,.212,.12][style],
    fin:seat+[.203,.104,.436,.251][style]+layout(-.044,.041)
  }:null
  const top=Math.max(sidecar?(style===2?1.788:formCut===3?1.383:1.129):0,
    stream?Math.max(cowl.crown+cowl.glass,has('stream')?cowl.fin:0):0,seat+(has('sissy')?pedal?.469:.623:has('luxury')?.361:0),
    barY+(mirrors==='None'?.074:.214),seat+(trunk?.481:.166),
    barY+(screen==='Touring'?.342:screen==='Flyscreen'?.148:0))
  const L=base+2*Math.max(fr,rr)+.052+(has('spare')&&!sidecar?.27:stream?.176:0)
  const kit={fork,bodywork:shapes[style],wheel,tyres,guard,number,screen,mirrors,exhaust,saddle,metal,rimFinish,bars,
    carrier:load,cargo:load,panniers,trunk,guardRail:has('guard'),payload:unit,
    spokeCount:cut.pick([5,6,7,9]),tank:cut.int(0,3),stripe:cut.int(0,3),plate:cut.int(40,47),
    can:cut.int(0,2),pipes:cut.pick([0x8a8c89,0x484749,0xb9b4a6]),spring:dye.pick([0xcb4233,0xcf923a,0xdedbd2,0x423e41]),
    hardware:frames[metal],leather:colours[saddle],rim:rims[rimFinish]}
  const frameKg=pedal?(bmx?11:road?9:form==='cargo'?31:mtb?15:17):sidecar?337:cruiser?268:
    step?122:offroad?113:form==='tour'?246:old?137:short?99:184
  const kg=Math.round((frameKg+(trunk?7:0)+(panniers?pedal?2:10:0))*r(.957,1.041))
  const capacity=has('crate')?36:sidecar?44:trunk&&panniers?39:panniers?pedal?13:26:trunk?19:
    load==='Front basket'?8:load==='Roll'?6:pedal?3:step?9:5
  const max=Math.round(type.max*pick(1,1.015,.961,1.056)*r(.977,1.024))
  const tailX=style===1&&(sport||offroad||form==='road')?Math.max(rear-.071,seatX-.376):
    Math.max(rear-(sport?.104:.151),seatX-(long?.779:.648))
  const tailH=seat+(pedal?0:cutBy(-.016,.021,-.022,.045))+(offroad?[.056,.021,.074,.11][style]:has('club')||form==='classic'&&style===3?.13:
    sport?[.142,.085,.091,.212][style]:[.101,.084,.111,.173][style])
  const fixed=has('fixed'),gears=pedal?(fixed||bmx||key==='banana'||key==='safety'?1:mtb||road?10:7):step||electric?1:old?3:cruiser||offroad?5:6
  const p={type,key,form,order,design,style,formCut,cowl,model:bikeSlot,cycle:true,single:!sidecar,pedal,unit,has,era,sidecar,sideZ,
    sport,cruiser,offroad,old,mtb,bmx,road,step,short,long,wide,vintage,trail,race,electric,cargoFork,
    L,w,left,offset,base,rr,fr,width,frontWidth,seat,seatX,tailX,tailH,hip,barX,barY,handleW,grip,head,stem,hubFront,hubRear,
    rear,front,axles:[rear,front],radius:rr,hub:rr,rearRadius:rr,frontRadius:fr,track:0,tyreWidth:width,
    F:L/2,R:-L/2,kit,rake,crank,crankLength,pegZ,low,upright,open:true,top,roof:top,
    face:{lamp,grille:unit},payload:{top,width:w},wear:r(.137,.606),
    sill:seat,crown:headX,floor:.11,arch:rr,doorB:rear,doorA:front,solo:singles.includes(key)||has('solo')||index===1,
    motion:[-Math.sin(rake),Math.cos(rake),0,1],capacity,kg,max,gears,fixed}
  fitHistory(p,seedPart(order,'history'))
  return p
}
