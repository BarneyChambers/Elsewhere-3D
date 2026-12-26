import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {inspect,inspectionPoint} from '../src/inspection.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {findsPanel} from '../src/journal-panel.js'
import {trailSurvey} from '../src/letterbox/book.js'
import {contact,height} from '../src/letterbox/play.js'
import {currentSheet} from '../src/letterbox/sites.js'
import {setTrail,traceTrail} from '../src/letterbox/route.js'
import {tripState} from '../src/postcards.js'
import {action,keyAction} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {aimAt,input} from './fixture.mjs'
import {order,wire} from './letterbox-fixture.mjs'

const starts=[
  ['cascade','falls','red blue tin','شلال النور'],
  ['crest','dam','red blue tin','Yorkhead Dam Road'],
  ['bend','canyon','blue red tin','Niederstadt Narrows'],
  ['forest','wood','blue tin','Temperate forest'],
  ['dairy','rise','red tin','Highland']
]

// Real postcard loads exercise the world, not a second hand-drawn trail.
// Feed the journal's recommended path to ordinary walking controls. Neither
// the player nor the pickups are repositioned after spawning.
for(const [id,kind,orderText,name] of starts){
  test('from a real postcard to a stamp on foot · '+id+' · '+orderText,()=>{
    const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
    const s=tripState({[id]:{start}},id,false,118)
    const world=new World(s.seed),land=new Land(world)
    const g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    for(let i=tile(s.p[0]-89);i<=tile(s.p[0]+89);i++)for(let j=tile(s.p[1]-89);j<=tile(s.p[1]+89);j++)
      g.integrate(land.generate(i,j,0,'explore'))
    g.readyAtSpawn(true)
    const {sheet}=currentSheet(g)
    assert.equal(sheet.kind,kind)
    assert.ok(sheet.name.includes(name))
    assert.match(trailSurvey(g,inspect(world,inspectionPoint(g))),/boxOpen/)
    const expected=setTrail(g,sheet)
    assert.ok(action(g,order(g,'start',sheet.key)))
    const {job}=g.trailBoxes
    assert.deepEqual(job,{...sheet,...expected})
    if(id==='crest')assert.ok([job.red,job.blue,job.tin].some(s=>s.kerb))
    let distance=0
    const opened=[]
    g.onPanel=(id,data)=>opened.push({id,...data})
    for(const k of orderText.split(' ')){
      const stop=job[k]
      for(let retry=0;retry<4&&!contact(g,k);retry++){
        const path=traceTrail(g,stop)||traceTrail(g,job.origin)
        assert.ok(path?.points,k+' · next walk')
        assert.ok(Number.isFinite(path.metres+path.up+path.down))
        for(const p of path.points.slice(1)){
          for(let i=0;i<46&&dist(g.p,p)>.21;i++){
            g.camYaw=heading(sub(p,g.p))
            const before=g.p
            g.update(1/30,{...input,w:true})
            distance+=dist(before,g.p)
            assert.ok(!g.swimming&&!g.dead&&g.space.get(g.p))
          }
          if(dist(g.p,p)>1.03)break
        }
      }
      for(let j=0;j<5;j++)g.update(1/30,input)
      aimAt(g,stop.p,height(stop,k))
      assert.ok(contact(g,k),k+' · '+dist(g.p,stop.p))
      assert.equal(g.prompt?.action,'letterbox')
      assert.ok(action(g,keyAction('KeyE',false,choiceIntent(g))))
      assert.deepEqual(opened.at(-1),{id:'journal',group:'Finds',letterbox:k})
      assert.doesNotMatch(findsPanel(g,opened.at(-1)),/NaN|undefined/)
      if(k==='tin')assert.ok(action(g,order(g,'pack',k)))
      validateSurvivor(wire(g.snapshot()),g.seed)
    }
    assert.ok(distance>45&&distance<500)
    const [page]=g.trailBoxes.pages
    assert.equal(page.name,sheet.name)
    assert.equal(page.mask,orderText==='blue tin'?2:orderText==='red tin'?1:3)
    assert.equal(g.trailBoxes.job,undefined)
  })
}
