// Exercise real character input, collision and save files in three towns.
// The driver knows the itinerary. Roaming traffic is disabled to make the
// rehearsal reproducible. Generated parked vehicles stay in place.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {canTalk,partnerRig,people,speak} from '../src/company.js'
import {crewTab} from '../src/contact.js'
import {walkingRoute} from '../src/walking-route.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {input} from '../tests/fixture.mjs'

const venue=id=>JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
const controls=[venue('market'),venue('care'),{seed:'Briar-AFCQWT',p:[11945503.376,6504345.685]}]

async function visit({seed,p},i){
  const world=new World(seed),land=new Land(world),nonce=1,tiles=[]
  const start={...chooseSpawn(world,nonce,p),seed}
  const [x,z]=p.map(tile)
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    const d=land.generate(x+a,z+b,0,'explore')
    for(const field of ['base','glass','near','mask','bands','cover'])delete d[field]
    tiles.push(d)
  }
  const choices=Object.keys(people)
  const outfit=choices.find(hero=>partnerRig(seed,hero)===choices[i])||choices[i]
  function launch(saved){
    const g=new Game(start,{outfit,mode:'explore',nonce,saved,testKit:false})
    g.traffic.active=false
    for(const t of tiles)g.integrate(structuredClone(t))
    g.readyAtSpawn(!!saved)
    assert(g.partner&&g.ready,seed+' should offer a local meeting')
    return g
  }
  let g=launch(),metres=0,frames=0,reloads=0
  function step(w=false){
    const p=g.p
    g.update(1/30,{...input,w})
    assert(!g.dead&&!g.swimming&&g.space.get(g.p))
    metres+=dist(g.p,p)
    frames++
  }
  function walk(stop){
    const at=(p,y)=>dist(p,stop.p)<1.75&&Math.abs(stop.y-y)<1.2&&g.space.cast(p,y+1.2,stop.p,stop.y+1.2,.05)>.99
    for(let retry=0;retry<4&&!at(g.p,g.y);retry++){
      const {points}=walkingRoute(g.space,g.p,g.y,stop.p,at,12000)
      assert.ok(points,seed+' has no approach to '+stop.name+' from '+g.p)
      for(const point of points.slice(1)){
        for(let k=0;k<18&&dist(g.p,point)>.38;k++){
          g.camYaw=heading(sub(point,g.p))
          step(true)
        }
        if(dist(g.p,point)>1.18)break
      }
    }
    for(let k=0;k<75;k++)step()
    assert.ok(dist(g.p,stop.p)<3.5,seed+' could not walk to '+stop.name+' from '+g.p)
  }
  async function reload(){
    const progress=validateSurvivor(structuredClone(g.snapshot()))
    const file=await saveWorld(world,{progress})
    const next=launch(validateSurvivor((await readWorldSave(file)).progress))
    assert.equal(next.partner.id,g.partner.id)
    assert.deepEqual(next.partner.round,g.partner.round)
    assert.deepEqual(next.cache[next.partner.id],g.cache[g.partner.id])
    g=next
    reloads++
  }
  walk(g.partner.post)
  assert(canTalk(g,g.partner)&&speak(g,'join'))
  walk(g.partner.home)
  assert(g.partner.settled,seed+' could not recover the pack')
  assert(speak(g,'round'),seed+' could not start the last round')
  for(const index of i%2?[1,0]:[0,1]){
    const s=g.partner.round.sites[index]
    if(!g.partner.round.read.includes(index))walk(s)
    assert(g.partner.round.read.includes(index),seed+' missed '+s.name)
    await reload()
  }
  assert.equal(g.partner.round.read.length,2)
  if(i%2){
    if(!g.bag.beans)assert(g.give('beans',1))
    if(!g.bag.water)assert(g.give('water',1))
    assert(speak(g,'deliver'))
  }else{
    assert(speak(g,'transmit'))
    for(let k=0;k<31*30;k++)step()
  }
  await reload()
  const round=g.partner.round
  assert.equal(round.ending,i%2?'relief':'radio')
  assert.match(crewTab(g),/Last round · 2 \/ 2/)
  const sites=round.sites.map(({name,kind})=>({name,kind}))
  return {seed,town:start.town,role:people[g.partner.outfit].trade,sites,order:round.read,ending:round.ending,
    metres:Math.round(metres*100)/100,frames,reloads}
}

const rows=[]
for(const [i,start] of controls.entries()){
  if(process.argv[2]&&+process.argv[2]!==i)continue
  const row=await visit(start,i)
  console.log(JSON.stringify(row))
  rows.push(row)
}
if(!process.argv[2])assert.equal(new Set(rows.map(s=>s.seed)).size,3)
