import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,dist,sub,unit} from '../src/geo.js'
import {stationPath,stationExitPath,stationTrainPath} from '../src/underworld-station.js'

// A cached tile can finish on the next event loop turn without another
// terrain worker message. Watch the stream itself in fixed-tick replays.
export async function settleTerrain(streams,timeoutMs=120000){
  const end=performance.now()+timeoutMs
  while([...streams.values()].some(stream=>stream.pending)){
    if(performance.now()>=end)throw Error('Timed out loading an underground sector')
    await pause(1)
  }
  for(const stream of streams.values())if(stream.error)throw stream.error
}

// Walk both street staircases, board and alight from both stationary trains
// and use the connected graded tunnel. Use the passenger access routes
// generated for the matching platform and track at each station.
export function plannedJourney(seed){
  const w=new World(seed),net=w.underworld()
  const tunnel=net.tunnels.find(f=>f.id.endsWith('/underworld/8/bore3'))
  const {from,to,line,heights}=tunnel.underworld
  function stop(id,side){
    const marker=net.stations.find(s=>s.id===id)
    const station=w.query(centerBox(marker.centre,8),19).find(f=>f.underworld?.id===id).underworld
    const index=station.platforms.findIndex(p=>p.line.id===line.id)
    const stairs=stationPath(station),exit=stationExitPath(station,index,side),train=stationTrainPath(station,index)
    const bottom=stairs.findIndex(([p,y])=>dist(p,exit[0][0])<1e-5&&Math.abs(y-exit[0][1])<1e-5)
    const street=add(station.entry,unit(sub(station.entry,station.centre)),1.5)
    assert(bottom>0&&train.length>2)
    const nodes=[[street,station.ground,'street'],...stairs.slice(0,bottom),
      [stairs[bottom][0],stairs[bottom][1],'platform'],...train.slice(0,-1),
      [...train.at(-1),'train'],...train.slice(0,-1).reverse(),...exit]
    return {station,nodes}
  }
  const a=stop(from,1),b=stop(to,-1)
  const nodes=a.nodes.concat(tunnel.p.map((p,i)=>[p,heights[i],i===Math.floor(tunnel.p.length/2)?'checkpoint':'track']),b.nodes.reverse())
  return {nodes,stations:[a.station.name,b.station.name],centre:a.station.centre,track:tunnel.id,
    halfway:nodes.findIndex(node=>node[2]==='checkpoint')}
}

// Follow all three levels at Stonview, stepping inside each stationary
// train before returning to the common staircase for the next platform.
export function interchangeJourney(seed){
  const world=new World(seed),point=[-25.3297,2276.0085]
  const station=world.query(centerBox(point,180),19).map(f=>f.underworld)
    .find(s=>s?.kind==='station'&&dist(point,s.centre)<1)
  assert(station?.platforms.length===3,'The three-deck interchange was not generated')
  const stairs=stationPath(station),street=add(station.entry,unit(sub(station.entry,station.centre)),1.5)
  const nodes=[[street,station.ground,'street']]
  let start=0
  for(let i=0;i<station.platforms.length;i++){
    const train=stationTrainPath(station,i)
    assert(train.length>2,'Missing train on deck '+i)
    const [origin,y]=train[0]
    const at=stairs.findIndex(([p,h])=>dist(p,origin)<.001&&Math.abs(y-h)<.001)
    assert(at>start,'Missing stair landing')
    nodes.push(...stairs.slice(start,at),[...stairs[at],'platform'],...train.slice(1,-1),
      [...train.at(-1),'train'],...train.slice(1,-1).reverse())
    if(i===2)nodes.push([...train[0],'checkpoint'])
    else nodes.push(train[0])
    start=at+1
  }
  nodes.push(...stairs.slice(0,-1).reverse(),[street,station.ground,'street'])
  return {nodes,stations:[station.name],centre:station.centre,interchange:true,
    depth:station.ground-stairs.at(-1)[1],halfway:nodes.findIndex(n=>n[2]==='checkpoint')}
}
