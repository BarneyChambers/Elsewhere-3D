import {bodyLines} from './proportions.js'
import {specialist} from './special-design.js'
import {passenger} from './passenger.js'
import {hash,random,clamp} from '../../Elsewhere/src/math.js'

// Give each body its own range of architectures. A tall kei van, a chopped
// tourer and a long-hood sports car share hard points but no silhouette.
// The first column is also the stable order of the studio's profile control.
const forms={
  saloon:['Notchback','Formal roof','Cab forward','Sportback'],
  hatch:['Upright','Short tail','Fast roof','City high roof'],
  estate:['Squareback','Long roof','Shooting brake','Raised roof'],
  sport:['Long nose','Wedge','Canopy','Long tail'],
  coupe:['Pillarless','Hardtop','Fastback','Club racing'],
  bed:['Regular cab','Extended cab','Crew cab','Desert special'],
  offroad:['Utility','Expedition','Short top','High clearance'],
  military:['Slant back','Command','Open load bed','Patrol'],
  panel:['Short nose','High roof','Forward control','Long wheelbase'],
  rig:['Bonneted','Cab over','Sleeper','Heavy chassis'],
  box:['Conventional','Cab over','High cube','Local delivery'],
  brass:['Touring saloon','Landau','Open tourer','Doctor’s coupé'],
  fins:['Low cruiser','Long deck','High fins','Custom'],
  pontoon:['Town car','Torpedo','Fastback','Formal'],
  bubble:['Short roof','Glasshouse','Tapered','Tall roof'],
  bus:['Crosstown','Express','Long wheelbase','Local'],
  buggy:['Short wheelbase','Sport','Safari','Cross-country'],
  cart:['Club','Hardtop','Utility','Long roof'],
  machine:['Standard','Cab','Heavy duty','Long wheelbase'],
  racer:['Brooklands','Hill racer','Monoposto','Grand Prix'],
  formula:['Club racing','Wide track','High nose','Long wheelbase']
}
const styles={
  kei:['City box','Retro','Sloping nose','Tall wagon'],
  mini:['Town','Club','Sports','Estate'],
  mpv:['High roof','Long roof','Cab forward','Shuttle'],
  hearse:['Carriage','Formal','Fleet','Coachbuilt'],
  suv:['Utility','Expedition','Coupé','Crossover'],
  liftback:['Sport hatch','Short tail','Swoop','Touring'],
  limousine:['Formal','Landau','Panoramic','Presidential'],
  pursuit:['Notchback','Street','Fastback','Pursuit'],
  gt:['Long bonnet','Continental','Berlinetta','Club racer'],
  fastback:['Sports roof','Mach','Lift gate','Ducktail'],
  muscle:['Pillarless','Vinyl hardtop','Aero special','Street machine'],
  hypercar:['Arrow','Twin tunnel','Glass canopy','Low drag'],
  prototype:['Group sports','Sprint','Endurance','Long tail'],
  hotrod:['Highboy','Chopped','Roadster','Drag coupe'],
  runabout:['Turtle deck','Sport','Bare frame','Touring'],
  field:['Field','Canvas top','Cut down','Patrol'],
  ute:['Long deck','Utility','Sports','Desert'],
  surf:['Split screen','High roof','Safari','Touring'],
  keitruck:['Drop side','Work bed','City','Farm'],
  keivan:['Shuttle','High roof','Town','Family'],
  pickup:['Single cab','Club cab','Crew cab','Lifted'],
  stepside:['Low stepside','Farm truck','Crew cab','Trail'],
  dually:['Long bed','Extended cab','Crew cab','High clearance'],
  desert:['Baja','Club cab','Crew cab','Race truck'],
  citybus:['Transit','Rapid transit','Intercity','Short route'],
  brake:['Estate coupé','Country','Fast roof','Grand touring'],
  lowrider:['Hardtop','Formal','Raked','Custom'],
  cab:['City','County','Airport','Hackney'],
  trike:['Bubble','Delivery','Roadster','Canopy'],
  stock:['Short track','Superspeedway','Road race','Dirt oval'],
  hillclimb:['Club','Twin wing','Split nose','Unlimited'],
  dragster:['Rail','Altered','Rear wing','Top fuel'],
  depot:['Village','Station','Open wagon','Mountain'],
  monster:['Stadium','Freestyle','Crew cab','Exhibition'],
  farm:['Orchard','Enclosed cab','Field','Row crop'],
  forklift:['Compact','Covered cab','Yard','Warehouse'],
  plough:['Highway','V-plough','Gritter','Mountain'],
  ladder:['Urban','Tower','Aerial','Turntable'],
  sweeper:['Borough','Municipal','High capacity','Airfield'],
  jeepney:['Provincial','City','Express','Short route']
}
export const profiles=type=>styles[type.key]??forms[type.form]
export const rims=['','steel','moon','bead','disc','star','blade','turbine','split','wood','whitewall','wire']
export const rimNames=['Factory','Pressed steel','Moon caps','Beadlock','Disc','Star','Blade','Turbine','Split spoke','Wood spokes','Whitewall','Wire wheels']
export const lampNames=['Factory','Round','Twin round','Quad','Stacked','Sealed','Wraparound','Projector','Slim blade','Split','Swept','Pop-up']
export const lamps=['','round','twin','quad','stack','sealed','wrap','projector','blade','split','swept','pop']
export const grilles=['','bars','grid','split','slot','vertical','mesh','duct']
export const stanceNames=['Factory','Low','Touring','Raised']
export const wingNames=['Factory','Clean deck','Low lip','Raised wing','Race wing']
export const seedPart=(order,part)=>random(hash(order.stamp.slice(8)+'/'+order.key+'/'+part,parseInt(order.stamp.slice(0,8),16)))
export function generation(order,type){
  const index=order.spec?.profile?order.spec.profile-1:seedPart(order,'profile').int(0,3)
  const is=(...keys)=>keys.includes(type.key)
  const form=(...types)=>types.includes(type.form)
  const of=(...values)=>values[index]
  const choice={index,name:profiles(type)[index],length:1,width:1,seat:0,lower:0,roof:0,rake:0,taper:0,deck:0,base:0,dip:0}
  const set=values=>Object.assign(choice,values)
  if(is('limousine')){
    set({length:of(.908,1.037,1.149,1.21),roof:of(.024,.136,.065,.167),seat:of(.03,.05,-.211,-.02),
      rake:of(.036,.143,-.102,.148),deck:of(.03,-.153,-.314,.104),base:of(.01,.11,.14,.022)})
  }else if(form('saloon','coupe','estate','hatch')){
    const hatch=form('hatch'),estate=form('estate'),coupe=form('coupe')
    set({length:of(1.027,hatch?.907:1.086,1.005,coupe?.956:1.028),width:of(1,1.018,1.032,.998),
      seat:of(-.072,hatch?-.083:.056,.098,coupe?-.151:.045),
      lower:of(-.018,.026,.005,.027),roof:of(.013,.057,.022,hatch||estate?.133:.056),
      rake:of(.084,.179,-.093,-.006),taper:of(.01,-.154,.293,.048),
      deck:of(-.113,.093,.037,-.231),base:of(.053,-.056,.107,.052),dip:of(-.038,-.048,.043,.015)})
    if(is('kei','mini','mpv')){
      set({seat:of(.217,-.052,.115,.246),roof:of(.021,-.093,-.046,.169),rake:of(.23,.103,-.092,.212),
        length:is('mpv')?of(.99,1.12,1.04,1.18):of(.937,.99,.97,1.017),base:of(.068,.038,.101,.119)})
    }
  }else if(form('sport')){
    set({length:of(1.033,1,.958,1.102),width:of(.957,1.019,1.052,1.008),
      seat:of(-.219,.032,.12,.061),lower:of(.007,-.021,.009,.035),roof:of(.055,0,.077,.041),
      rake:of(.132,-.051,-.085,.039),taper:of(-.299,-.061,.12,.213),
      deck:of(.001,.027,-.171,-.212),base:of(.029,.094,.017,-.024),dip:of(-.032,.081,-.041,.013)})
  }else if(form('bed')){
    const short=is('ute','keitruck')
    set({length:short?of(.941,1,.988,1.038):of(.981,1.012,1.128,1.035),width:of(.974,1,1.018,1.042),
      seat:short?0:of(-.053,.069,.167,.055),lower:of(-.054,.004,.014,.064),roof:of(-.013,.039,.098,.105),
      rake:of(.113,.059,-.05,.041),base:of(-.016,.091,.134,.152),dip:of(-.016,-.062,-.058,-.023)})
  }else if(form('offroad','military','buggy')){
    set({length:of(.959,1.121,.904,1.049),base:of(.021,.085,-.037,.091),seat:of(0,.057,-.103,.064),
      width:of(.974,.998,1,1.055),roof:of(.037,.19,-.012,.127),lower:of(-.036,.031,0,.066),
      rake:of(.142,.075,.028,-.031)})
  }else if(form('brass')){
    set({length:of(.966,1.117,1.05,.938),seat:of(.017,.118,-.118,-.23),
      width:of(.98,1.061,1.015,.929),roof:of(.028,.146,-.048,-.178),rake:of(.01,0,-.027,-.067)})
  }else if(form('pontoon','fins')){
    set({length:of(.965,1.127,1.047,.994),width:of(.971,1.025,1,1.057),seat:of(-.113,.029,.152,-.171),
      roof:of(.01,.077,.018,.043),base:of(.016,.073,.027,.102),rake:of(.011,.073,-.078,.109),
      deck:of(.213,.401,-.163,.018),taper:of(-.113,-.091,.272,.117)})
  }else if(form('rig','box','panel')){
    set({length:of(.971,1.011,1.136,form('box')?.875:1.102),width:of(.98,1,1.02,1.024),
      roof:of(0,.192,.067,.126),lower:of(-.019,.017,.044,.021),rake:of(-.014,.104,.135,.027)})
  }else if(form('bus')){
    set({length:of(1,1.066,1.164,.819),roof:of(.038,-.022,.136,.048),rake:of(.054,-.118,.014,.081)})
  }else if(form('machine','racer','cart')){
    set({length:of(.95,1.01,1.045,1.128),width:of(.949,.986,1.058,1.008),seat:of(.052,-.023,.099,.016),
      roof:of(-.033,.054,.027,.101),rake:of(-.021,.111,-.046,.077)})
  }else set({length:of(.92,1,1.01,1.115),width:of(.984,1.063,1,1),roof:of(-.011,.06,.003,.129)})
  if(is('gt'))set({seat:of(-.293,-.144,-.214,-.346),lower:of(-.054,-.031,-.026,-.036),
    base:of(.055,.048,.013,.042),width:of(.943,.984,.969,.989),roof:of(-.077,-.023,-.057,-.101)})
  if(is('muscle'))set({width:of(1.041,1.005,1.028,1.088),lower:of(-.019,.026,.005,.014)})
  const {length=0,width=0}=order.spec||{}
  choice.length*=1+length*(form('racer','machine','cart','bubble','brass')||is('micro','keitruck','kei','mini','buggy')?.00083:.00147)
  choice.width*=1+width*.00095
  return choice
}
// Fit new coordinates to the pillars and the wheel wells. Scaling the final
// mesh would also stretch lettering, mirrors, seats and tyre cross-sections.
function adjust(p,spec){
  if(!spec)return
  const {roof=0,rake=0}=spec
  if(roof&&!['formula','racer'].includes(p.form)){
    const y=roof<0?Math.max(roof*.00187,Math.min(0,p.sill+.288-p.top)):roof*.00241
    p.roof+=y
    if(!p.bus||!['double','sightseeing'].includes(p.key))p.top+=y
    p.cargoTop+=y
  }
  if(rake&&!p.single)p.crown+=rake*.00216
}
export function refine(p,r){
  const {form,key,design,kit,face,doorB,hip,sport,fins,brass,bed,utility,truck}=p
  const i=design.index,of=(...a)=>a[i],has=(...list)=>list.includes(key)
  const setFace=(lamp,grille)=>Object.assign(face,{lamp,grille})
  p.flatNose=p.cabover||brass||p.rugged||form==='military'
  p.soft=!(p.flatNose||p.bus||fins)&&((p.modern||i===2)&&!p.utility||form==='pontoon'||key==='micro')
  p.fender=0
  p.hoodAt=sport?.294:.533
  p.kick=0
  if(!p.high&&!p.panel&&!brass&&!bed){
    p.cabEnd=clamp(p.cabEnd+design.taper,p.rear+.034,doorB-.092)
    if((i===3&&form==='saloon'&&!has('taxi','limousine','executive','police')||i===2&&form==='coupe'||key==='fastback'||form==='pontoon'&&i===2)){
      p.rear=p.R+r(.13,.354)
      p.cabEnd=doorB-r(.149,.303)
      p.fourDoor=form==='saloon'
      p.tail=p.sill+.067
    }
    if(i===1&&form==='saloon'||key==='limousine'&&i===3){
      p.cabEnd=clamp(p.rear+r(.114,.315),p.rear+.041,doorB-.052)
      p.roofW=Math.min(p.w-.052,p.roofW+.058)
      p.vinyl=r()>.25
    }
  }
  if(p.soft){
    p.over=r(.143,.208)
    p.camber=r(.05,.083)
    p.waist=r(.087,.118)
    p.crease=r(.039,.072)
    p.crownRise=r(.055,.085)
    p.hoodAt=r(.247,.467)
    p.glassW=p.w-p.waist
  }
  if(sport&&form!=='formula'){
    p.fender=of(.018,.031,.074,.061)
    p.roofW=p.w*of(.79,.722,.643,.753)
    p.hoodAt=of(.43,.196,.271,.315)
    p.over=of(.156,.081,.217,.14)
    p.waist=of(.083,.075,.128,.102)
    p.glassW=p.w-p.waist
    face.vent=of(0,1,2,3)
    if(has('supercar','targa')){
      face.lamp=of(r.pick(['pop','swept']),'swept',r.pick(['projector','blade']),'split')
      kit.scoop=key==='supercar'&&i===0&&r()>.73
      kit.spoiler=of(3,1,0,2)
      if(key==='supercar'&&i===2){
        kit.wings=false
        p.bow=.083;p.rise=.035;p.soft=true
        p.rear=p.R+.572;p.cabEnd=doorB-.168
      }
      if(i===1)kit.sunroof=false
      if(key==='supercar'&&i===1)p.doorB+=.118
    }else if(has('prototype','hypercar')){
      face.lamp=of('projector','split','blade','swept')
      kit.wings=key==='prototype'||i===1||i===3&&r()<.37
      kit.sunroof=false
      p.fender+=.033
      // A long, depressed centre section leaves two raised wheel pods.
      p.roofW*=key==='prototype'?.641:.844
      p.glassW*=key==='prototype'?.731:.927
      p.doorB+=.054
      p.nose=Math.max(p.floor+.324,p.nose-.112)
      p.peak-=.073
      p.camber=.023
      p.tail=p.sill-.036
      p.doorB=Math.min(p.hip[0]-.287,Math.max(p.doorB,p.axles[0]+p.arch+.407))
      if(key==='prototype'){
        p.waist=.147;p.crease=.076
        p.cabEnd=p.doorB-.127
        p.tub=true
      }else{
        p.over=of(.163,.095,.216,.156);p.soft=true
        p.rear=p.R+of(.579,.787,.633,.532)
        p.cabEnd=p.doorB-of(.226,.124,.163,.384)
        p.crown=p.hip[0]+of(.274,.227,.15,.187)
        p.bow=of(.059,.091,.113,.074);p.rise=of(.07,.053,.042,.028)
        p.waist=.108;p.crease=.041;p.kick=.107
        kit.spoiler=i===1?0:3;kit.whitewall=false
        kit.wheel=of('blade','split','turbine','star')
      }
    }else if(has('roadster','speedster')){
      kit.scoop=false;kit.wings=false
      p.rear=Math.min(doorB-.316,p.rear+.601)
      p.soft=true;p.camber=.055;p.nose+=.012
      if(key==='roadster')face.lamp=of('round','pop','blade','projector')
    }
  }
  if(bed){
    p.fender=p.key==='dually'?.121:has('stepside','desert')?.086:i===3?.052:.029
    const extra=!has('keitruck','ute')&&p.L>4.19
    const extension=extra?of(.157,.641,1.008,.22):r(.139,.319)
    p.rear=Math.max(p.R+.757,Math.min(doorB-.139,doorB-extension))
    p.cabEnd=p.rear+.056
    p.fourDoor=extra&&i===2
    p.crew=extra&&(i===1||i===2)
    kit.rollbar=has('desert')||!has('ute','keitruck')&&i===3
    if(has('pickup','dually','stepside')){
      if(i===0)setFace(key==='stepside'?'round':'stack','grid')
      if(i===0&&key==='pickup'){
        p.peak=p.sill-.027;p.nose=p.sill-.069;p.over=.067
        p.crown-=.057
        kit.wheel=kit.wheel==='star'?'star':'steel'
        kit.rim=0x929596
      }
      if(i===1)setFace(r.pick(['quad','sealed']),'bars')
      if(i===2)setFace('wrap',r.pick(['mesh','grid','vertical']))
      if(i===3)setFace('twin','slot')
    }
    if(i===3&&!has('ute','keitruck'))kit.spot=kit.guard=true
    if(i===0||i===1)p.visor=kit.visor
  }
  if(has('scout','overland','safari','crawler','field','patrol','rescue','sheriff','suv')){
    p.fender=of(.062,.073,.049,.091)
    p.visor=i===1
    kit.rack=(!(p.open||has('field','sheriff','patrol'))&&i===1)||kit.rack&&!p.open
    kit.guard=kit.guard||i===3
    kit.spare=kit.spare||i===1||i===2
    if(i===0||has('field'))setFace('round','slot')
    if(i===3&&!has('field'))setFace('twin','grid')
    if(has('field')){
      p.open=i!==3;kit.rollbar=i!==2;kit.guard=i===3
      p.crown=p.front-of(.167,.085,.245,.091);p.cabEnd=p.rear+.145
      kit.sunroof=false
    }
    if(has('scout','crawler')&&i===2){p.open=true;kit.rollbar=true}
    if(!p.open&&i===1)p.raised=true
  }
  if(form==='military'){
    kit.sunroof=false;kit.aerial=true
    p.over=.052;p.waist=.109;p.glassW=p.w-p.waist;p.roofW=p.glassW-.069
    p.crown=p.front-of(.272,.181,.164,.139)
    p.doorA=Math.min(p.front-.047,p.doorA+.041)
    p.rear=i===2?doorB-.188:Math.max(p.axles[0]+.081,doorB-of(1.021,1.141,.222,.984))
    p.cabEnd=p.rear+.034
    p.fourDoor=i!==2
    p.troopBed=i===2
    if(p.troopBed){p.bedY=p.sill-.377;p.tail=p.sill-.093}
    p.roof=p.top+.104;p.camber=.023;p.soft=false;p.fender=.037
  }
  if(form==='bubble'){
    p.nose=of(.657,.701,.589,.762);p.peak=p.sill-.083;p.tail=.828
    p.rear=p.R+of(.247,.197,.316,.167)
    p.cabEnd=p.R+of(.724,.458,.894,.329)
    p.crown=hip[0]+of(.201,.344,.173,.381)
    p.roofW=p.w*of(.722,.81,.689,.841)
    p.glassW=p.w-.089;p.front=p.F-of(.348,.259,.372,.199)
    p.over=of(.195,.176,.234,.132)
    kit.sunroof=false;p.fourDoor=false
  }
  if(form==='buggy'){
    p.rear=p.axles[0]+.019;p.cabEnd=doorB-.068
    p.glassW=Math.min(.734,p.w-.169);p.roofW=p.glassW-.049
    p.crown=hip[0]+of(.248,.067,.411,.289)
    p.top-=of(0,.052,0,.013)
    kit.spot=i!==0
  }
  if(has('sedan','taxi','executive','estate','liftback','hatch','mpv','woodie','hearse','suv')){
    passenger(p,seedPart(p.order,'glasshouse'))
  }
  if(has('kei','mini')){
    const van=key==='kei'&&(i===0||i===3)
    if(van){
      p.front=Math.min(p.F-.147,hip[0]+1.037)
      p.crown=p.front-.221
      p.roofW=p.w*.898;p.waist=.037;p.glassW=p.w-.037;p.cabEnd=p.R+.147
      p.nose=p.sill-.026;p.peak=p.sill-.017;p.fourDoor=true;p.over=.047;p.soft=false
    }
    if(key==='kei')setFace(of('stack','round','swept','projector'),of('mesh','bars','split','vertical'))
    if(key==='mini')p.over=.087
    if(i===1){p.fourDoor=false;kit.wheel='moon';kit.whitewall=true}
    if(i===2)p.cabEnd=Math.min(doorB-.067,p.rear+.443)
  }
  if(has('gt')){
    // Set the cabin behind the scuttle and narrow it over the sills.
    // The rounded wings carry the lights above the centre of the bonnet.
    p.soft=true;p.over=of(.17,.129,.14,.182)
    p.front=hip[0]+of(.799,.891,.934,.805)
    p.crown=hip[0]+of(.254,.347,.241,.164)
    p.rear=p.R+of(.43,.857,.271,.649)
    p.cabEnd=doorB-of(.188,.321,.134,.133)
    p.bow=of(.065,.039,.074,.061);p.rise=of(.038,.017,.039,.066)
    p.waist=.121;p.glassW=p.w-p.waist;p.roofW=p.w*of(.661,.764,.707,.641)
    p.peak=p.sill-.087;p.nose=p.sill-of(.235,.168,.206,.263)
    p.hoodAt=.273;p.camber=.072;p.crease=.038;p.tail=p.sill-of(.144,.053,.079,.109)
    p.fender=of(.029,.014,.022,.065);p.kick=.111
    face.lamp=of('round','twin','round','round');face.grille=i===1?'bars':'mesh'
    face.tail=0;kit.scoop=i===3;kit.wheel=of('wire','moon','wire','star')
    kit.whitewall=false;kit.rim=i===3?0xb7935d:0xb9b9b4
  }
  if(has('muscle','fastback','pursuit')){
    p.fender=of(.026,.021,.035,.084)
    if(i===0||i===3)face.lamp='twin'
    if(i===1)face.lamp='quad'
    kit.scoop=kit.scoop||i===3
    if(key==='fastback'){
      p.soft=i===2;p.waist=.073;p.glassW=p.w-p.waist
      p.roofW=p.w*of(.762,.703,.676,.741)
      p.rear=p.R+of(.391,.282,.196,.513)
      p.cabEnd=doorB-of(.231,.168,.076,.165);p.crown=hip[0]+of(.197,.28,.18,.214)
      p.tail=p.sill+of(.025,.042,.016,.076);p.kick=.097
      p.nose=p.sill-of(.129,.167,.258,.161)
      if(i===2){p.bow=.062;p.rise=.035;face.lamp='pop'}
      kit.scoop=i===1||i===3;kit.wings=i===3;kit.spoiler=3
      kit.whitewall=false;kit.wheel=of('star','steel','disc','split')
      kit.rim=i===1?0x555154:0xb9bdc1
    }
    if(key==='muscle'){
      p.soft=false;p.flatNose=true;p.over=of(.076,.048,.098,.093)
      p.tail=p.sill+of(.084,.048,.091,.098);p.kick=.157
      p.waist=.057;p.glassW=p.w-.057;p.roofW=p.w*of(.768,.807,.727,.738)
      p.nose=p.sill-of(.042,.036,.097,.073);p.peak=p.sill-.008
      p.front=hip[0]+.841;p.crown=hip[0]+of(.348,.469,.198,.291)
      p.rear=p.R+of(.816,.961,.229,.756)
      p.cabEnd=i===2?doorB-.186:p.rear+of(.536,.312,.259,.47)
      p.fender=of(.041,.03,.054,.081);p.vinyl=i===1
      kit.scoop=i!==1;kit.whitewall=false;kit.wheel=of('star','moon','steel','star')
      kit.wings=i===2;kit.spoiler=1;kit.rim=i>=2?0x797877:0xc7c9ca
      face.lamp=of('twin','quad','stack','twin');face.grille=i===1?'bars':'split'
    }
  }
  if(has('limousine','police','pursuit','tuner','rally')){
    if(has('police','limousine','pursuit'))setFace(i===3?'stack':'wrap',key==='limousine'?'grid':'bars')
    if(has('tuner','rally')){
      kit.scoop=true
      kit.wings=key==='tuner'||i!==0
      p.fender=.055;p.skirt=.081
      face.lamp=of('twin','wrap','projector','split')
      face.grille=of('bars','mesh','split','duct')
      if(key==='tuner'){
        kit.rim=i===0?0x96969d:0xc09a50
        p.rear=Math.max(p.R+.726,p.rear)
        p.cabEnd=Math.min(doorB-.13,p.rear+.569)
        p.fourDoor=false;kit.spoiler=i===3?0:2
      }
    }
  }
  if(brass){
    p.open=i===2||has('runabout')
    kit.sunroof=false
    p.cabEnd=Math.min(doorB-.047,p.rear+r(.013,.138))
    if(has('runabout')||i===3||has('hotrod')&&i===1){
      p.rear=doorB-(has('runabout')?of(.225,.147,.098,.671):.188)
      p.cabEnd=p.rear+.061
    }
    if(has('hotrod')){
      face.vent=i===1?0:1;kit.bumpers=i===1?0:1
      if(i===1||i===3){p.roof=Math.min(p.roof,p.sill+.424);p.top=p.roof-.107}
    }
    if(has('brass')&&i===1){
      p.crown=hip[0]+.434
      p.landau=true
    }
    if(p.open)p.top-=has('runabout')?.123:.036
  }
  if(fins){
    p.finHeight=of(.222,.291,.397,.25)*r(.9,1.17)
    p.finReach=of(1.128,1.359,1.691,1.423)
    p.fender=of(.038,.022,.044,.053);p.peak=p.sill-.007;p.nose=p.sill-r(.028,.086)
    p.tail=p.sill+of(.011,-.004,.031,.071);p.over=.081;p.waist=.067
    if(p.open){
      p.front=hip[0]+.832;p.crown=hip[0]+of(.409,.265,.342,.171)
      p.rear=Math.min(doorB-.862,p.rear)
      p.top=p.sill+of(.442,.482,.507,.409)
    }
    kit.whitewall=i!==3
    face.lamp=i===1||i===3?'twin':'round'
  }
  if(form==='pontoon'){
    p.fender=.083;p.camber=.129;p.over=.274;p.nose=p.sill-.034;p.peak=p.sill-.015
    p.waist=.16;p.glassW=p.w-.16;p.roofW=p.w*of(.717,.696,.674,.746)
    p.crown=hip[0]+of(.398,.319,.228,.443)
    p.cabEnd=Math.min(doorB-.218,p.cabEnd);p.fourDoor=false;p.vinyl=i===3
  }
  if(p.panel||truck){
    p.visor=i===0||i===2
    if(p.cabover){p.nose=p.sill-.037;p.peak=p.sill-.012;p.over=.077}
    if(p.panel&&i===1)p.raised=true
    if(truck){
      kit.wheel=p.rugged?'bead':'steel'
      kit.rim=p.rugged?0x75726a:0x999b99
    }
  }
  if(p.raised&&!p.open){
    // The glass ends at the door rail. Deep roof pressings above it are
    // independently shaped and can carry the same fittings.
    p.top-=Math.min(p.top-p.sill-.371,p.panel?.259:.12)
  }
  if(p.visor&&p.open)p.visor=false
  if(p.rugged)p.crease=.059
  if(p.bus)p.flatNose=true
  if(utility&&p.cabover)p.waist=.057
  specialist(p,r)
  bodyLines(p)
  adjust(p,p.order.spec)
  if(!brass&&!p.high&&key!=='monster'){
    const outset=Math.min(p.street?.037:.105,p.fender*.85)
    p.track+=outset
  }
  if(brass){
    p.doorA=Math.min(p.doorA,p.front-.051)
    p.hingeZ=p.w-(key==='hotrod'?.245:.176)
  }
  if(!brass&&!p.high&&!sport&&p.fourDoor&&doorB-p.rear<.609&&!p.crew)p.fourDoor=false
  p.rear=clamp(p.rear,p.R+.04,p.doorB-.059)
  p.cabEnd=clamp(p.cabEnd,p.rear+.018,p.doorB-.021)
  p.front=clamp(p.front,hip[0]+.32,p.F-.043)
  p.crown=clamp(p.crown,Math.max(p.doorB+.321,hip[0]+.128),p.front-.032)
  p.roofW=Math.min(p.w-.016,p.roofW)
  p.roof=Math.max(p.roof,p.top+.033)
  p.doorA=Math.min(p.doorA,p.front-.024)
  p.peak=Math.max(p.peak,p.hub+p.arch+(p.tub?-.074:.052))
  p.nose=clamp(p.nose,p.floor+.303,p.sill+.052)
  const spec=p.order.spec
  if(spec?.rim){
    kit.wheel=spec.rim===10?'moon':rims[spec.rim]
    kit.whitewall=spec.rim===10
  }
  if(spec?.lamp)face.lamp=lamps[spec.lamp]
  if(spec?.grille)face.grille=grilles[spec.grille]
  if(spec?.wing){kit.wings=spec.wing>1;kit.spoiler=[0,0,3,1,0][spec.wing]}
}
