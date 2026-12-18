import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {centerBox,dist,tile,tileAt,lerp,sub,unit,add,mix} from '../src/geo.js'
import {stationPath,stationExitPath,stationTrainPath} from '../src/underworld-station.js'

function access(s,deck,side){
  const stairs=stationPath(s)
  const aisle=stationExitPath(s,deck,side)
  const train=stationTrainPath(s,deck)
  assert.ok(train.length>2,'expected an accessible train at '+s.name)
  const i=stairs.findIndex(([p,h])=>dist(p,aisle[0][0])<1e-5&&Math.abs(h-aisle[0][1])<1e-6)
  assert.ok(i>=0)
  const street=add(s.entry,unit(sub(s.entry,s.centre)),1.5)
  return [[street,s.ground],...stairs.slice(0,i+1),...train,...train.reverse(),...aisle]
}

test('a continuous walk from the street via a carriage and a graded tunnel to another street',t=>{
  const w=new World('Halcyon'),land=new Land(w)
  const net=w.underworld()
  const track=net.tunnels.find(f=>f.id.endsWith('/underworld/8/bore3'))
  const {from,to,line,heights}=track.underworld
  function stop(id,side){
    const marker=net.stations.find(s=>s.id===id)
    const s=w.query(centerBox(marker.centre,8),19).find(f=>f.underworld?.id===id).underworld
    const deck=s.platforms.findIndex(l=>l.line.id===line.id)
    t.diagnostic(s.name+' · '+s.entry.join(', ')+' · deck '+(deck+1)+' · '+s.history)
    return access(s,deck,side)
  }
  const first=stop(from,1),last=stop(to,-1).reverse()
  const path=first.concat(track.p.map((p,i)=>[p,heights[i]]),last)
  const start=chooseSpawn(w,29,path[0][0]),g=new Game(start,{mode:'explore',nonce:29})
  const tiles=new Map()
  function load(p){
    const key=tileAt(p)
    if(tiles.has(key))return
    const d=land.generate(...p.map(tile),0,'explore')
    assert.ok(d.base.data.every(Number.isFinite))
    tiles.set(key,d)
    g.integrate(d)
  }
  let walked=0,samples=0
  for(let i=1;i<path.length;i++){
    const [a]=path[i-1],[b]=path[i]
    const n=Math.ceil(dist(a,b)/.18)
    walked+=dist(a,b)
    for(let j=0;j<=n;j++)load(lerp(a,b,j/(n||1)))
  }
  g.p=path[0][0]
  g.y=g.space.ground(g.p)
  for(let i=1;i<path.length;i++){
    const [a,y]=path[i-1],[b,h]=path[i]
    const n=Math.ceil(dist(a,b)/.18)
    for(let j=1;j<=n;j++){
      const q=lerp(a,b,j/n)
      g.p=g.space.move(g.p,sub(q,g.p),g.y,.33,1.74)
      g.y=g.footing(.033)
      const label='leg '+i+' at '+q+' vs '+g.p+', floor '+g.y+' vs '+mix(y,h,j/n)
      assert.ok(dist(g.p,q)<.024,label)
      assert.ok(Math.abs(g.y-mix(y,h,j/n))<.65,label)
      assert.ok(!g.swimming,label)
      samples++
    }
    if(i===first.length+2){
      const save=JSON.parse(JSON.stringify(g.snapshot()))
      assert.equal(save.floor.id,track.id)
      const copy=new Game(start,{mode:'explore',saved:save})
      copy.integrate(land.generate(...g.p.map(tile),0,'explore'))
      copy.readyAtSpawn(true)
      assert.ok(dist(g.p,copy.p)<.01)
      assert.ok(Math.abs(copy.y-g.y)<.01)
    }
  }
  assert.ok(tiles.size>=4&&samples>2000)
  t.diagnostic(Math.round(walked)+' m · '+tiles.size+' sectors · '+samples+' movement checks')
})
