import {createWorld} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {route} from '../Elsewhere/src/path.js'
import {chooseSpawn} from './spawn.js'
import {Land,mapRecords,transferList} from './tiles.js'
import {dist,centerBox} from './geo.js'
let land,world
self.onmessage=async ({data:q})=>{
  const {id,op}=q
  try{
    let data,files=[]
    if(op==='start'){
      world=createWorld(q.seed,{cacheScale:.42})
      land=new Land(world)
      data={...chooseSpawn(world,q.nonce,q.point),seed:world.seed,generator:world.generatorId}
    }else if(op==='tile'){
      data=land.generate(q.i,q.j,q.detail)
      files=transferList(data)
    }else if(op==='field'){
      data=mapRecords(world.query(q.box,19),q.box)
    }else if(op==='route'){
      if(dist(q.a,q.b)>6200)throw Error('For longer journeys, plan a route in World Atlas.')
      data=route(world,q.a,q.b,{mode:q.mode||'walk',buffer:500,maxSnap:160})
    }else if(op==='save'){
      data=await saveWorld(world,{camera:{x:q.progress.p[0],y:q.progress.p[1],z:17},progress:q.progress})
    }else if(op==='open'){
      data=await readWorldSave(q.text)
    }else if(op==='details'){
      const area=centerBox(q.p,3)
      data={terrain:world.terrainAt(...q.p),country:world.countryAt(...q.p)?.name,language:world.languageAt(...q.p).name,
        parcels:world.parcelsIn(area).slice(0,3),water:world.watercourseAt(...q.p)}
    }else throw Error('Unknown world request')
    self.postMessage({id,data},files)
  }catch(err){self.postMessage({id,error:err.message,trace:err.stack})}
}

