import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

// Historical survey controls stay immutable. Only replay the generator and
// the keys that contain it. Keep every camera, seed, decision and byte of
// gameplay state under the original independent digests.
const survey='9164733cd28edb52b03b2e26ed130588cee39e4bc569d763626d146230ade7da'
const checksum=world=>createHash('sha256').update(JSON.stringify(world)).digest('hex')

// Only translate the generator at the head of the URL's world tuple.
// Unchanged encoding and precision still have to match the original link.
export function recordedLink(url){
  const head='&ewWorld=%5B%22'+GENERATOR_ID+'%22%2C'
  assert.equal(url.split(head).length,2)
  return url.replace(head,head.replace(GENERATOR_ID,survey))
}

export function surveyChunk(id){
  assert.ok(id.startsWith('ew1/'+GENERATOR_ID+'/'))
  return id.replace(GENERATOR_ID,survey)
}

function rekey(input,from,to){
  const plan=key=>{
    const tuple=JSON.parse(key)
    assert.deepEqual(tuple,[from,tuple[1],'world',1])
    assert.equal(typeof tuple[1],'string')
    return JSON.stringify([to,tuple[1],'world',1])
  }
  return JSON.parse(JSON.stringify(input,(field,v)=>{
    if(typeof v!=='string')return v
    if(from!==to)assert.ok(!v.includes(to),'mixed generators in '+field)
    if(!v.includes(from))return v
    if(['generator','pin','atlas'].includes(field)&&v===from)return to
    if(['planKey','world'].includes(field))return plan(v)
    if(field==='key'){
      const [first,cell,...rest]=JSON.parse(v)
      if(first===from)return plan(v)
      assert.ok(Array.isArray(cell)&&cell.length===2&&cell.every(Number.isInteger))
      return JSON.stringify([plan(first),cell,...rest])
    }
    if(['id','objective'].includes(field)&&v.startsWith('ew1/'+from+'/'))return v.replace(from,to)
    const [key,kind,...rest]=JSON.parse(v)
    if(field==='id')assert.ok(['entity','direct','routine','calendar','arc'].includes(kind))
    else if(['progressKey','canonicalProgress'].includes(field))assert.equal(kind,'progress')
    else {
      // Calendar subjects also contain an entity tuple in a list.
      assert.ok(field==='entity'||field==='target'||/^\d+$/.test(field),field)
      assert.equal(kind,'entity')
    }
    return JSON.stringify([plan(key),kind,...rest])
  }))
}

function record(doc,from,to){
  assert.equal(doc.world.generator,from)
  assert.equal(doc.checksum,checksum(doc.world))
  const world=rekey(doc.world,from,to)
  return {checksum:checksum(world),world}
}

export const liveExample=value=>rekey(value,survey,GENERATOR_ID)
export const recorded=value=>rekey(value,GENERATOR_ID,survey)
export const recordedSave=text=>JSON.stringify(record(JSON.parse(text),GENERATOR_ID,survey))

export function replaySurvey({worlds,stages,previous}){
  const live=doc=>record(doc,survey,GENERATOR_ID)
  return {worlds:worlds.map(row=>({...row,pin:live(row.pin),backup:live(row.backup)})),stages:stages.map(live),previous}
}
