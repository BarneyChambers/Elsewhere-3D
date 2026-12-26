import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {searchCommands} from '../src/military-search.js'
import {inspect} from '../src/inspection.js'
import {mapPlaces} from '../src/map-places.js'
import {departure,markSurvey,rememberTrip,returnTrips} from '../src/map-return.js'
import {applyRoute,routeIntent} from '../src/itinerary.js'
import {setHome,keepPrint} from '../src/finds.js'
import {writeNote} from '../src/field-log.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {world} from './fixture.mjs'

const places=(g,group,labels=[])=>mapPlaces(g,g.p,{},labels,undefined,group)
const names=(g,group,labels)=>places(g,group,labels).map(v=>v.name)
const forbidden=()=>assert.fail('The map attempted a search or a storage update')

test('regional search points at a generated Command with a bunker and cannot duplicate the live station',()=>{
  const p=[8221257.9,-12566063.7],land=new Land(new World('Ember-WHZPMV'))
  const sites=searchCommands(land,p)
  assert.equal(land.regions.size,0)
  assert.deepEqual(sites.map(s=>s.p),[[8285440,-12605824]])
  assert.match(sites[0].name,/Çamköy/)
  const d=land.generate(64730,-98483,0,'survival','full',67)
  assert.equal(d.garrison.kind,'command')
  assert.equal(d.garrison.id,sites[0].id)
  assert(d.garrison.lots.some(l=>l.type==='bunker'))
  const survey=inspect(land.w,d.origin,land).features[0]
  assert.equal(survey.id,sites[0].id)
  assert.equal(survey.post.station,'00 · COMMAND')
  assert.match(survey.post.buildings,/Bunker.*Hangar/)
  const g={p,space:{sectors:new Map([[d.key,d]]),get:()=>d}}
  const list=()=>mapPlaces(g,p,{},[],null,'military',sites)
  assert.equal(list().length,1)
  assert.deepEqual(list()[0].p,d.origin)
  const vetoed={...land,post:()=>undefined}
  assert.deepEqual(searchCommands(vetoed,p),[])
  assert(!inspect(land.w,d.origin,vetoed).features[0].post)
  d.garrison=null
  assert.deepEqual(list(),[])
})

test('only built Glenfield surface posts enter the military list, even among hundreds of labels',()=>{
  const land=new Land(new World('Halcyon'))
  const g={p:[-21760,-11461],space:{sectors:new Map()}}
  const labels=Array.from({length:200},(_,i)=>({p:[g.p[0]+i,g.p[1]+1],text:'Shop '+i}))
  labels.unshift({p:[0,0],text:'00 · COMMAND'})
  const list=()=>places(g,'military',labels)
  const sectors=g.space.sectors
  sectors.set('edge',{origin:[0,0],features:[{militaryRing:[[0,0],[1,0],[0,1]]}]})
  assert.deepEqual(list(),[])
  for(const [x,y] of [[-170,-90],[-171,-90],[-170,-91]]){
    const d=land.generate(x,y,0,'survival','full',67)
    assert.ok(d.garrison)
    sectors.set(d.key,d)
  }
  const rows=list()
  assert.deepEqual(rows.map(r=>r.name),['00 · COMMAND','04 · MOTOR POOL','01 · AIRLIFT'])
  assert.equal(rows[0].location,'59 m north')
  assert.deepEqual(rows[1].p,[-21888,-11520])
  rows[0].p[0]=0
  assert.deepEqual(list()[0].p,[-21760,-11520])
  sectors.clear()
  assert.deepEqual(list(),[])
})

test('the crew list withholds the pack until recruitment and follows the player’s known addresses',()=>{
  const partner={name:'Jo',p:[0,2],home:{name:'Quay',p:[0,80]},health:80}
  const g={partner,p:[0,0],peer:{name:'Rai',p:[7,0]},shelter:[{name:'Station',p:[60,0]}],
    structures:[{type:'wall',name:'Wall',p:[4,0]},{type:'bedroll',name:'Bed',p:[8,0]}]}
  assert.deepEqual(names(g,'camp'),['Jo','Rai','Bed','Shelter · Station'])
  g.shelter[0].stage=1
  assert.equal(names(g,'camp').at(-1),'Shelter · Station · On fire')
  g.shelter[0].stage=0
  partner.joined=true;partner.health=0
  assert.deepEqual(names(g,'camp').slice(-1),['Lost pack · Quay'])
  assert.equal(names(g,'camp')[0],'Jo · Needs help')
  partner.settled=true;partner.health=80;partner.ride=true;g.peer.dead=true
  partner.round={sites:[{name:'Clinic',p:[0,85]}],call:{p:[100,0]}}
  partner.firstLight={stops:[{name:'Café',p:[0,90]}],job:{name:'Road',p:[0,95]}}
  assert.deepEqual(names(g,'camp'),['Bed','Shelter · Station','Recovered pack · Quay','Last round · Clinic',
    'First light · Café','First light · Road','Radio call'])
})

test('reloaded compass home, a camp, an album print and dropped supplies retain their real coordinates',()=>{
  const g=world({mode:'explore'})
  g.bag.compass=g.bag.camera=1
  g.p=[0,19];g.street='Pier'
  assert.ok(setHome(g))
  g.p=[-7,2];g.street='Moor'
  assert.ok(writeNote(g,'Camp','Dry ridge'))
  g.p=[5,0];g.street='Wharf'
  assert.ok(keepPrint(g,'data:image/jpeg;base64,/9j/'+('A'.repeat(64))))
  g.addDrop([18,3],'dropped',null,{water:2})
  g.p=[0,0]
  const loaded=world({mode:'explore',saved:validateSurvivor(structuredClone(g.snapshot()))})
  const before=structuredClone(loaded.snapshot())
  assert.deepEqual(names(loaded,'camp'),['Dry ridge','Home · Pier'])
  assert.deepEqual(places(loaded,'journal').map(v=>v.p),[[5,0],[-7,2]])
  assert.deepEqual(places(loaded,'supplies')[0].p,[18,3])
  assert.match(names(loaded,'supplies')[0],/Dropped.*× 2/)
  assert.deepEqual(loaded.snapshot(),before)
  loaded.fieldNotes.push({kind:'Camp',text:'South "gate"',p:[5,0]})
  const shared=places(loaded,'journal').filter(v=>v.p[0]===5)
  assert.equal(shared.length,2)
  assert.notEqual(shared[0].key,shared[1].key)
})

test('supply returns avoid hidden stock, vanished parcels and another player’s loose stacks',()=>{
  const letter={item:'boxStub',title:'Hold my seat',target:{id:'s',name:'Cinema',p:[12,0],goods:{soda:1,chocolate:1}}}
  const g={p:[0,0],peekLoot:forbidden,checkStorage:forbidden,
    finds:[letter,{...letter,found:true,target:{...letter.target,name:'Market',p:[2,0]}},
      {...letter,target:{name:'Faded letter',goods:{},p:[0,4]}}],
    drops:[{kind:'dropped',id:'drop/1',p:[4,4]},{kind:'dropped',id:'drop/2',p:[4,8]},
      {kind:'infected',id:'body',p:[8,1]},{kind:'dropped',id:'mail',atShelf:'s',p:[2,3]}],
    cache:{'drop/1':{water:2},get mail(){return forbidden()},get body(){return forbidden()}},
    structures:[{type:'stash',id:'c',name:'Crate',p:[1,0]}]}
  assert.equal(names(g,'supplies').length,3)
  g.serverReplica=true
  assert.deepEqual(names(g,'supplies'),['Crate','Parcel · Cinema'])
  g.serverReplica=false;g.coopWorld={}
  assert.deepEqual(names(g,'supplies'),['Crate','Parcel · Cinema'])
  letter.found=true
  assert.deepEqual(names(g,'supplies'),['Crate'])
})

test('the vehicle list combines Motor book entries with visible parking and dry boat approaches',()=>{
  const known={p:[900,0],nick:'Nell',id:'saved',parked:true,tripTime:3,generated:true}
  const g={p:[0,0],vehicles:{known,unseen:{p:[30,0],nick:'Unseen',id:'far',generated:true,parked:true},
    active:{...known,id:'occupied',p:[50,0]},rolling:{...known,id:'rolling',p:[10,10],rolling:true}},
    driverOf:id=>id==='occupied',checkStorage:forbidden,get cache(){return forbidden()},
    boats:new Map([['boat',{id:'boat',plan:{name:'Sail'},p:[8,0],boarding:{p:[6,0]}}]])}
  const labels=[{p:[4,0],text:'Moped',vehicle:true},{p:[1,1],text:'Bus stop'}]
  const rows=places(g,'vehicles',labels)
  assert.deepEqual(rows.map(v=>v.p),[[4,0],[6,0],[900,0]])
  assert.equal(rows[1].name,'Sail · Dry landing')
  assert.match(rows[2].name,/^Nell · /)
  known.p[0]=810
  assert.equal(places(g,'vehicles',labels).at(-1).location,'810 m east')
  assert.equal(rows[2].p[0],900)
  const plane={id:'N',type:'lark',v:0,p:[99,18]}
  g.planes=new Map([['N',plane]])
  assert.ok(!names(g,'vehicles').includes('Lark 4'))
  plane.modified=true
  assert.ok(names(g,'vehicles').includes('Lark 4'))
  plane.airborne=true
  assert.ok(!names(g,'vehicles').includes('Lark 4'))
})

test('inspection can keep a route, or record both journeys at the same doorway',()=>{
  const g=world(),marker=g.marker=[100,60]
  applyRoute(g,{p:[[2,0],marker],seconds:61,metres:114,mode:'wheelchair',regional:true})
  const route=g.route
  rememberTrip(g,'Station')
  assert.equal(markSurvey(g,[100,60],'Library'),false)
  assert.equal(g.marker,marker)
  assert.equal(g.route,route)
  g.p=marker.slice()
  g.street='Station Road'
  const next=[1,19]
  assert.equal(markSurvey(g,next,'Library'),true)
  assert.equal(g.route,null)
  assert.equal(g.routePlan,null)
  assert.deepEqual(g.marker,next)
  assert.notEqual(g.marker,next)
  const stops=places(g,'trips')
  assert.deepEqual(stops.slice(0,2).map(v=>v.name),['Start · Station Road','Station'])
  assert.equal(stops[1].trip.mode,'wheelchair')
  g.resumeRoute={marker:g.marker,mode:'wheelchair',floors:{startLevel:0,endLevel:1},origin:g.p.slice(),cursor:0,regional:false}
  rememberTrip(g)
  g.marker=null
  assert.equal(places(g,'trips')[0].trip.floor,1)
  assert.match(places(g,'trips')[0].location,/Level \+1/)
})

test('recent destinations belong only to this run and never replace saved navigation',()=>{
  const g=world(),start=departure(g)
  g.marker=[55,0]
  applyRoute(g,{p:[[2,0],[54,0]],seconds:61,metres:52,mode:'wheelchair',regional:true})
  const before=structuredClone(g.snapshot())
  rememberTrip(g,'Library',start)
  assert.deepEqual(g.snapshot(),before)
  assert.deepEqual([...returnTrips(g)].map(t=>t.p),[[0,0]])
  g.marker=[10,30];applyRoute(g,null)
  rememberTrip(g,'Camp',departure(g))
  const old=places(g,'trips').find(v=>v.name==='Library')
  assert.equal(old.trip.mode,'wheelchair')
  assert.ok(old.trip.regional)
  assert.equal(g.route,null)
  assert.equal(routeIntent(g),undefined)
  assert.deepEqual(places(world(),'trips'),[])
  g.seed='Other'
  assert.deepEqual(places(g,'trips'),[])
  for(let i=0;i<100;i++){g.marker=[20,10+i];rememberTrip(g,'Stop '+i)}
  g.marker=null
  assert.deepEqual(names(g,'trips'),Array.from({length:6},(_,i)=>'Stop '+(99-i)))
})
