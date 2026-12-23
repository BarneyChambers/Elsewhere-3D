// Draw the seeds before inspecting any terrain. Keep every failed sample.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {GENERATOR_ID,World,restoreWorld,saveWorld} from '../Elsewhere/src/index.js'
import {centerBox} from '../Elsewhere/src/math.js'
import {Land} from '../src/tiles.js'
import {SIZE} from '../src/geo.js'

const series=process.argv[2]||randomUUID()
if(!/^[a-zA-Z0-9-]{1,40}$/.test(series))throw Error('Use a short series name')
const count=Number(process.argv[3]||100)
if(!Number.isInteger(count)||count<1||count>500)throw Error('Expected 1–500 worlds')
const results={series,generator:GENERATOR_ID,count,rows:[],failures:[]}
mkdirSync('dist/review',{recursive:true})
const file='dist/review/roundtrip-'+series+'.json'
for(let n=0;n<count;n++){
  const seed=series+'-'+n
  const i=n%9-4,j=Math.floor(n/9)%9-4,p=[i*SIZE,j*SIZE]
  const row={seed,p}
  results.rows.push(row)
  try{
    const original=new World(seed),box=centerBox(p,SIZE/2)
    const sample=w=>w.query(box,19).map(f=>[f.id,f.p,f.tags])
    const before=sample(original)
    const camera={x:p[0],y:p[1],z:19}
    const text=await saveWorld(original,{camera,progress:{seed,p}})
    const saved=await restoreWorld(text,{cacheScale:.42})
    assert.deepEqual(saved.camera,camera)
    assert.deepEqual(saved.progress,{seed,p})
    assert.deepEqual(sample(saved.world),before)
    const tile=new Land(saved.world).generate(i,j,0,'explore')
    assert.deepEqual(tile.origin,p)
    assert.ok(tile.heights.length&&tile.heights.every(Number.isFinite))
    const ids=new Set(tile.features.map(f=>f.id))
    row.features=before.length
    row.shared=before.filter(([id])=>ids.has(id)).length
    row.heights=tile.heights.length
    assert.ok(row.shared>0,'No shared feature IDs at the saved sector')
  }catch(error){results.failures.push({seed,message:error.message.slice(0,400)})}
  writeFileSync(file,JSON.stringify(results,null,2)+'\n')
}
console.log(file,results.rows.length,'worlds,',results.failures.length,'failures')
if(results.failures.length)process.exitCode=1
