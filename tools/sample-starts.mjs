import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {tile,dist,hash} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {withinReach} from '../src/vicinity.js'
import {walkingRoute} from '../src/walking-route.js'
import {aimAt} from '../tests/fixture.mjs'

const total=Number(process.argv[2]||100),start=Number(process.argv[3]||0),stride=Number(process.argv[4]||1)

if(!Number.isInteger(total)||total<1||!Number.isInteger(start)||start<0||start>=total||
  !Number.isInteger(stride)||stride<1)throw Error('Use sample-starts.mjs [count] [first index] [stride]')

// One JSON result per seed so an interrupted run can resume at an index.
// Repeat both interaction checks after generation with a larger search.
// Exercise the real centre ray and E prompt at the mast.
for(let n=start;n<total;n+=stride){
  const nonce=hash('starts/'+n)>>>1
  const seed='Trail-'+nonce.toString(36).toUpperCase()
  try{
    const w=new World(seed),land=new Land(w)
    const spawn=chooseSpawn(w,nonce)
    const g=new Game({...spawn,seed},{mode:'survival',testKit:false,nonce})
    const [x,z]=g.p.map(tile)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)g.integrate(land.generate(x+i,z+j,0,'survival'))
    g.readyAtSpawn()
    const s=g.space,m=g.mission,origin=g.p.slice(),y=g.y
    const delta=dist(origin,spawn.p)
    const dry=!s.water(g.p,g.y)&&!g.swimming
    const clear=!s.solid(g.p,g.y,.33,1.74)
    const stats={n,seed,nonce,origin,delta,dry,clear,mission:!!m}
    const begin=performance.now()
    if(m?.cachePos){
      const cache=g.drops.find(f=>f.id===m.cache)||s.nearby(m.cachePos,'containers',.36).find(f=>f.id===m.cache)
      const first=cache?walkingRoute(s,g.p,g.y,m.cachePos,(p,y)=>withinReach({space:s,p,y},cache)):null
      stats.cache=m.cache;stats.supplies=m.cachePos;stats.mast=m.tower
      stats.loot=first?.points?.length||0
      if(first?.p){g.p=first.p;g.y=first.y}
      const second=walkingRoute(s,g.p,g.y,m.tower,(p,y)=>{
        if(Math.abs(y-m.y)>1.25||s.cast(p,y+1.23,m.tower,m.y+1,.02,'relay')<.999)return false
        g.p=p;g.y=y;aimAt(g,m.tower,m.y+1)
        return g.prompt?.action==='relay'
      },18000)
      stats.relay=second.points?.length||0
      stats.visits=[first?.visits,second.visits]
    }
    stats.ms=Math.round(performance.now()-begin)
    stats.ok=!!(dry&&clear&&g.relayConnected&&stats.loot&&stats.relay)
    if(!stats.ok)process.exitCode=1
    console.log(JSON.stringify(stats))
  }catch(e){
    process.exitCode=1
    console.log(JSON.stringify({n,nonce,seed,ok:false,error:e.stack}))
  }
}
