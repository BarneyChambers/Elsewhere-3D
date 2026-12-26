import {cars} from './car-models.js'
import {classics} from './classics.js'
import {clamp,hash,random} from './geo.js'

// The low digit selects a proven set of axles, doors, seats and glass.
// The other digits are stable save IDs within that production line.
// Append new models instead of reordering these rows. Each line starts
// with one legacy car and four new ones, then five per subsequent row.
//
// Body, equipment, power index, extra kerb weight in kg, road adhesion,
// rough-ground grip, fraction driven at the front axle, nameplates.
const lines=[
  [
    ['Saloon','tour',1,0,1,.97,.18,'Barton Vale|Cirrus A6|Eldon Four|Lusso Piazza'],
    ['City saloon','city',.78,-106,.97,1,.84,'Lark 120|Acorn Metro|Niva Sun|Hearth 1.5|Barton Junior'],
    ['Executive','lux',1.13,225,1.02,.92,.12,'Regent Pall Mall|Lucent 8|Eldon Hall|Bluewater VI|Montara Court'],
    ['Sport saloon','sport',1.27,14,1.08,.9,.06,'Vale RS|Cirrus Ion|Kensa S2|Barton Bolt|Lusso Veloce'],
    ['Road patrol','guard',1.1,119,1.03,1.06,.44,'Junction 5|Pacesetter|Garda A1|Eldon Watch|Rigel Unit'],
    ['Endurance','race',1.37,-59,1.12,.84,.28,'Octane Arden|Lark Sirocco|Nara Trophy|Ridge Club|Vetta Pista']
  ],[
    ['Family wagon','tour',1,0,1,1,.79,'Glen Field|Asta 180|Vale Cross|Liberty Hill'],
    ['Small wagon','city',.84,-186,.98,1.01,.88,'Glen Short|Fino Coast|Robin Kite|Acorn Bay|Mori Combi'],
    ['Country estate','trail',1.02,91,.99,1.18,.51,'Nord Heather|Asta X4|Keel Pass|Orsa Vale|Cedar Trek'],
    ['Touring wagon','lux',1.16,148,1.04,.98,.62,'Regent Harrow|Glen Loch|Apice Lago|Wester XC|Baer Linden'],
    ['Shooting brake','sport',1.34,-35,1.09,.89,.27,'Octane Dusk|Vetta Sportiva|Cirrus Tramont|Lusso Estate|Kensa B4'],
    ['Survey wagon','guard',.95,153,.98,1.12,.47,'Range Survey|Pine Relay|Wester Scout|Dovetail Line|Dune Supply']
  ],[
    ['Panel van','trade',1,0,1,1,.69,'Tiller Dispatch|Haulwell A2|Garo Pocket|Freight 200'],
    ['Short panel','city',1.03,-344,1.05,.97,.82,'Bee Dash|Piko Swift|Tiller Nick|Canto BX|Mori Sprite'],
    ['Refrigerated','cold',.86,321,.96,.96,.64,'Polar Run|Freight Ice|Borealis Chill|Tiller Frost|Garo Gelato'],
    ['Expedition van','trail',1.05,155,.98,1.18,.48,'Fjord Aspen|Haulwell Wild|Mesa Ranger|Lyric Camp|Redbay Nomad'],
    ['High roof','haul',.89,404,.93,1.03,.32,'Tiller L3|Garo Cubic|Homeport 3T|Canto Largo|Freight 400'],
    ['Express van','sport',1.34,-180,1.09,.94,.69,'Garo Urgent|Tiller Sprint|Skiff Fly|Courier V6|Asta Night']
  ],[
    ['Short-bed pickup','trade',1,0,1,1,.14,'Hardy Creek|Union Step|Comet Run|Kota Dawn'],
    ['Mini truck','city',.89,-302,1.02,.97,.16,'Piko Box|Hopper Cub|Bento S|Kota S4|Dolly Mini'],
    ['Ranch truck','trail',1.04,99,.97,1.2,.41,'Tumble Rock|Mallee Farm|Twin Oak|Hardy Ox|Alder Range'],
    ['Recovery pickup','guard',1.02,214,.99,1.15,.52,'Boulder Tow|Union P4|Mesa Iron|Hardy Yard|Fjord Salvage'],
    ['Street truck','sport',1.31,-70,1.08,.89,.1,'Comet Slam|Hardy S|Delta Torch|Hopper Rush|Kota Circuit'],
    ['Desert runner','raid',1.24,66,1,1.23,.45,'Juniper Dust|Redbank Baja|Union T6|Kota Terra|Hardy Mesa']
  ],[
    ['Fastback','sport',1,0,1,.95,.04,'Kestrel 64|Torrente 8|Sierra Gale|Sunline GT'],
    ['Grand tourer','lux',1.04,216,.99,.9,.11,'Lusso Tramonto|Mistral LX|Regent Arc|Cavalier 12|Estrella Mare'],
    ['Club racer','race',1.22,-105,1.12,.88,.04,'Kestrel Apex|Oxley 62|Goldcrest R|Pioneer Arc|Sabre Comet'],
    ['V8 coupé','muscle',1.17,121,.99,.95,.01,'Cobalt Ram|Javelin 68|Gator Nine|Mammoth 427|Kiln Wolf'],
    ['Rally coupé','raid',.98,26,1.01,1.2,.33,'Granite 7|Kestrel Ice|Freya Hill|Mistral Dirt|Sunline Safari'],
    ['Road special','flare',1.31,-27,1.08,.85,.15,'Octane Grand|Mistral LM|Torrente Corsa|Vetta Tempest|Magpie 77']
  ],[
    ['Wedge coupé','sport',1,0,1,.91,.09,'Vetta Cielo|Arco F8|Helio 25|Kensa MX'],
    ['Mid-engine GT','lux',1.04,136,.99,.9,.07,'Silvio Prima|Orion E9|Vesper Royale|Lusso Nero|Auric Mirage'],
    ['Lightweight','race',1.08,-134,1.06,.81,.12,'Peregrine SX|Kensa Jet|Marlin V|Thresher Mono|Apex Iris'],
    ['Turbo sports','flare',1.16,28,1.02,.85,.24,'Sakura R|Kensa Twin|Orion Z5|Rhea Tempest|Saturn 86'],
    ['All-weather GT','tour',1.08,181,1.01,1.11,.48,'Keel Vector|Nara Kumo|Orion Quad|Vesper Q|Apex Zenith'],
    ['Track special','circuit',1.29,-17,1.08,.78,.26,'Vetta Cento|Helio Parhelion|Orion Comet|Silvio Monza|Auric Zenith']
  ],[
    ['Long 4×4','trail',1,0,1,1,.45,'Dawson Pine|Ridge 81|Moraine 110|Ladderback'],
    ['Family SUV','tour',1.12,-174,1.08,.91,.53,'Alder Heath|Orsa Glade|Wildland LE|Keel 4|Union Willow'],
    ['Overland','raid',1.02,171,.97,1.13,.4,'Nord Passage|Wildland Atlas|Mesa Crossing|Fjord Range|Bedouin 90'],
    ['Utility wagon','trade',.84,35,.96,1.04,.22,'Union Rural|Longfell Scout|Harbour Field|Nara Plain|Wildland Works'],
    ['Luxury SUV','lux',1.26,140,1.09,.94,.48,'Regent Summit|Moraine High|Dawson XL|Auric Passage|Orsa Lodge'],
    ['Mountain rescue','guard',1.06,235,1,1.1,.5,'Ridge Ice|Fjord Patrol|Wildland Rapid|Keel Ranger|Alder North']
  ],[
    ['Short 4×4','trail',1,0,1,1,.42,'Kota Ridge|Camino 70|Crag Mini|Bush 2'],
    ['Beach runner','city',.96,-219,1.01,.99,.19,'Karoo Beach|Piko Wave|Island Finch|Shell Coast|Kota Surf'],
    ['Rally 4×4','raid',1.34,-42,1.03,1.12,.44,'Crag Dakar|Karoo SX|Kensa Steppe|Redbank 77|Camino Scrub'],
    ['Rock crawler','crawl',.89,88,.91,1.22,.49,'Crag Boulder|Karoo Low|Union Flint|Boulder Goat|Lava Ram'],
    ['Forest service','guard',1.01,112,1,.99,.49,'North Fir|Stag Line|Karoo Patrol|Redbay Watch|Kota Grove'],
    ['Street SUV','sport',1.28,51,1.12,.85,.33,'Crag R|Karoo Storm|Camino RS|Mori Peak|Dawn X']
  ],[
    ['Classic saloon','lux',1,0,1,.98,.08,'Alder Crown|Bayou Belle|Regent 52|Crest Star'],
    ['Boulevard','tour',1.08,104,1.03,.95,.1,'Comet Fins|Goldcrest Palm|Cavalier V|Stella Grand|Crown Riviera'],
    ['Street custom','flare',1.13,-68,1.04,.9,.02,'Kiln Mercury|Bayou Flame|Route 55|Stella Peach|Redbank Sun'],
    ['Hot rod','muscle',1.39,-157,.99,.93,0,'Skylark 56|Barton Eight|Cobalt Jet|Torrente Rebel|Crest Rocket'],
    ['Vintage taxi','city',.93,18,.99,1.03,.06,'Crown Cab|Regent Union|Cavalier City|Bayou Cab|Crest Port'],
    ['Road rally','raid',1.17,35,1.02,1.15,.17,'Meridian 50|Crest Route|Stella Dune|Crown Orient|Bayou Run']
  ],[
    ['Hot hatch','sport',1,0,1,.99,.92,'Nara Fire|Lark 16|Piko Jet|Fino R'],
    ['Economy hatch','city',.72,-90,.93,1.02,.95,'Finch One|Acorn Mini|Piko Pip|Canto City|Lark Basic'],
    ['Forest rally','raid',1.14,81,1.01,1.21,.5,'Kensa R2|Nord Ice|Lark Ridge|Mori Rally|Finch Gravel'],
    ['Cup racer','race',1.19,-66,1.08,.87,.88,'Acorn Cup|Finch GP|Piko Pole|Fino Corse|Canto 12'],
    ['Touring hatch','tour',.96,95,.99,.99,.8,'Lucent Two|Lark Sport|Asta Blue|Mori Pop|Canto Siena'],
    ['Turbo hatch','flare',1.28,43,1.06,.94,.54,'Finch Maxi|Rocket Nine|Fino Boost|Nara Z|Vetta Sport']
  ]
]

// Metres at nose and tail, bonnet lift, crown lift, windscreen rake,
// rear pillar sweep and shoulder flare. Leave running gear fixed.
const profiles={
  tour:   [ .01, .02, .02, .04, .01,-.07, .013],
  city:   [-.14,-.15,-.01, .04, .11, .15,-.029],
  lux:    [ .07, .08, .04, .05,-.03,-.15, .024],
  sport:  [ .02,-.06,-.04,-.01,-.11, .14, .034],
  guard:  [-.05, .01, .04, .09, .02,-.04, .02],
  race:   [-.03,-.1,-.065,-.025,-.19,.24, .052],
  trail:  [-.08,-.04, .06, .08, .07,-.05, .035],
  trade:  [-.02, .06, .01, .03, .08,-.05, .01],
  cold:   [-.08, .07, .01, .15, .05,-.09, .019],
  haul:   [ .02, .09, .08, .26, .09,-.08, .022],
  raid:   [-.12,-.15, .07, .04,-.07, .12, .056],
  muscle: [ .09,-.02, .07, .01, .04, .16, .042],
  flare:  [ .03,-.04,-.02, .01,-.08, .09, .061],
  circuit:[ .09, .06,-.08,-.03,-.19, .18, .057],
  crawl:  [-.14,-.19, .09, .11, .09, .11, .068]
}
const families=['Saloons','Wagons','Vans','Pickups','Fastbacks','Sports','Large 4×4s','Short 4×4s','Classics','Hatchbacks']
export const carFamilies=families
function catalogue(){
  const result=[]
  for(const [model,rows] of lines.entries()){
    const base=cars[model]
    let row=0
    for(const [label,style,power,mass,grip,dirt,drive,names] of rows){
      const badges=names.split('|')
      if(!row)badges.unshift(base.name)
      for(const [cut,name] of badges.entries()){
        const number=row++*10+model
        const classic=classics[model-4]
        let tune=base,shape=null
        const trail=!!classic?.trail
        if(number>=10){
          const r=random(hash('coach/'+number,12641))
          // Trim packages progress from shorter, lighter cars to more
          // powerful long-range versions. Independent trims also vary
          // body dimensions within the safe envelope of a platform.
          const [nose,tail,lift,crown,rake,sweep,width]=profiles[style]
          const alt=(cut-2)*.5
          const scale=power*(1+alt*.057+r(-.021,.022))
          // Rated power determines final drive. At road speed the power
          // needed to push through the air rises with the cube of speed.
          // An economy package gives up more acceleration than top speed.
          const output=scale<1?scale:scale**1.62
          const length=nose+alt*.041+r(-.047,.047)
          const boot=tail+alt*.036+r(-.052,.051)
          const flare=width+r(-.018,.018)
          const head=Math.max(-.043,crown+r(-.029,.066))
          const top=base.roof
          const side=sweep+r(-.13,.14)
          // High square tails can't safely be pushed through rear lights.
          const rear=[1,2,3,6,7,9].includes(model)?Math.max(-.022,side):side
          shape=[length,boot,lift+r(-.032,.024),head,top,rake+r(-.075,.07),rear,flare]
          tune={...base,name,
            kg:Math.round(base.kg+mass+alt*41+r(-53,54)),
            max:base.max*Math.cbrt(output),launch:base.launch*(.45+.55*scale)*r(.94,1.065),
            power:base.power*output,grip:base.grip*grip*r(.975,1.03),
            drive:clamp(drive+r(-.057,.057)),inertia:base.inertia*(1+.23*(length+boot)),
            front:clamp(base.front+r(-.038,.035),.408,.664),
            spring:base.spring*(1+(grip-1)*1.08+r(-.061,.066)),
            rack:r(.88,1.08)+(power-1)*.2,
            cg:base.cg+head*.32+.067*(dirt-1),roughGrip:dirt*r(.975,1.025),
            roof:top+head,halfWidth:base.halfWidth+flare*.65,
            halfLength:2.164+Math.max(length+.064,boot+.022)}
        }
        const road=Math.round(100*clamp(.46*tune.grip+.28*tune.max/74+.2*tune.power/13-(trail?.032:0)))
        const terrain=Math.round(100*clamp(.48*(tune.roughGrip??1)**2+.16*tune.grip+.11*(1-2*Math.abs(tune.drive-.5))+(trail?.115:0)-.135))
        result.push({number,model,name,style,cut,shape,tune,trail,road,terrain,label:number>=10?label:classic?.character||label})
      }
    }
  }
  return result.sort((a,b)=>a.number-b.number)
}
export const range=catalogue()
export function series(v){
  const k=v?.model||0,n=v?.variant
  return Number.isInteger(n)&&range[n]?.model===k?range[n]:range[k]||range[0]
}
// Military vehicle profiles share the civilian order and save formats.
// Never infer armour from a similar body, dealer paint or a custom build.
// kg is kerb mass, damageScale affects condition and hold is usable cargo.
export const militarySpecs={
  troop:{name:'MX-6 Troop truck',model:3,max:29.5,kg:6150,drive:.41,launch:6.72,power:3.79,
    inertia:5.81,cg:1.07,front:.461,grip:.961,roof:3.01,halfWidth:1.15,halfLength:3.55,
    spring:9.77,rack:.968,roughGrip:1.26,damageScale:.73,hold:228},
  power:{name:'MX-6 Generator truck',model:3,max:26,kg:7860,drive:.4,launch:5.48,power:3.49,
    inertia:6.18,cg:1.19,front:.412,grip:.944,roof:2.68,halfWidth:1.1,halfLength:3.57,
    spring:9.24,rack:.935,roughGrip:1.22,damageScale:.69,hold:124},
  carrier:{name:'MX-4 Armoured carrier',model:6,max:36.5,kg:4320,drive:.49,launch:8.37,power:4.71,
    inertia:3.07,cg:.846,front:.539,grip:1.028,roof:3.08,halfWidth:1.14,halfLength:2.45,
    spring:11.55,rack:1.067,roughGrip:1.32,damageScale:.43,hold:164},
  forklift:{name:'MX-2 Yard forklift',model:7,max:7.51,reverse:6.82,kg:3180,drive:.96,launch:4.51,power:2.55,
    inertia:1.54,cg:.64,front:.388,grip:.955,roof:2.23,halfWidth:.725,halfLength:1.9,
    spring:15.47,rack:1.24,roughGrip:.76,damageScale:.94,hold:96}
}
export function militarySpec(v){
  const type=v?.military
  if(type&&Object.hasOwn(militarySpecs,type)&&v.model===militarySpecs[type].model&&
    typeof v.id==='string'&&v.id.startsWith('mx/'+type+'/'))return militarySpecs[type]
}
export function carSpec(v){
  return militarySpec(v)??series(v).tune
}

// The lane solver and the physical deck need the same bumpers and mirrors.
export function carBounds(v){
  const spec=carSpec(v)
  return {w:spec.halfLength?spec.halfLength*2+.132:4.46,
    d:spec.halfLength?spec.halfWidth*2+.128:1.93,h:spec.roof}
}

// A separate stream leaves company ownership, physics and parked locations
// untouched. Classification and streaming call this with the same plate ID.
export function assignSeries(v,seed){
  const h=hash(v.id+'/series',seed)
  const row=h%1000<83?0:1+((h>>>10)%29)
  v.variant=10*row+v.model
}
