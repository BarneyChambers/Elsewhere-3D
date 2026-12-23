import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {dot,normal} from '../src/geo.js'
import {roomBatch} from '../src/interior.js'
import {interiorNotice} from '../src/interior-notices.js'
import {signHeight,signWidth} from '../src/label-atlas.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {TicketSheet} from '../src/ticket-captions.js'
import {Land} from '../src/tiles.js'

const u=[.6,.8],v=normal(u),stock=0xf4e1b6
function sheetMesh(words,flat){
  const m=new Batch()
  m.words=words
  interiorNotice(m,[0,0],u,1,.32,.46,stock,flat)
  return m.bake()
}

test('evacuation sheets read from the doorway and from above without gaps or overlapping ink',()=>{
  const sheet=new TicketSheet(()=>({dispose(){}}))
  for(const [lang,title] of [['ru','ЭВАКУАЦИЯ'],['zh','疏散通知'],['ar','إخلاء']]){
    const {words}=sheet.lettering({marketRegion:lang})
    assert.equal(words('EVACUATION').text,title)
    for(const flat of [false,true]){
      const {data}=sheetMesh(words,flat)
      assert.equal(data.length,16*STRIDE)
      const cells=['EMERGENCY RADIO',null,'FOLLOW THE SIGNAL','EVACUATION']
      let edge=0
      for(const [i,key] of cells.entries()){
        const k=i*4*STRIDE
        const pos=j=>[data[k+j*STRIDE],data[k+j*STRIDE+2]]
        const height=j=>flat?.23-dot(pos(j),v):data[k+j*STRIDE+1]-1
        assert(Math.abs(height(0)-edge)<.000001)
        edge=height(3)
        assert(edge>height(0))
        for(let j=0;j<4;j++){
          assert(Math.abs(dot(pos(j),u)-(j===0||j===3?-.16:.16))<.000001)
          assert(Math.abs(flat?data[k+j*STRIDE+1]-1:dot(pos(j),v))<.000001)
        }
        assert(Math.abs((flat?data[k+4]:dot([data[k+3],data[k+5]],v))-1)<.000001)
        assert.equal(data[k+8],key?T.sign:T.paper)
        if(!key)continue
        const cell=words(key)
        assert.equal(cell.style.rtl,lang==='ar')
        assert(Math.abs(data[k+6]*signWidth-cell.x-.5)<.001)
        assert(Math.abs((1-data[k+7])*signWidth-cell.y-signHeight+.5)<.001)
      }
      assert(Math.abs(edge-.46)<.000001)
    }
  }
  sheet.reset()
})

test('unavailable print leaves the standard horizontal and framed sheets intact',()=>{
  const sheet=new TicketSheet(()=>null),{words}=sheet.lettering({marketRegion:'ru'})
  for(const flat of [false,true]){
    const original=new Batch()
    if(flat)original.flat([0,0],u,1,.32,.46,stock,T.paper)
    else original.panel([0,0],u,1,.32,.46,stock,T.paper)
    assert.deepEqual(sheetMesh(undefined,flat),original.bake())
    assert.deepEqual(sheetMesh(words,flat),original.bake())
  }
})

test('doorway and corkboard notices share the Arabic heading and leave electrical circuits intact',()=>{
  const sector=new Land(new World('Elsewhere',{cacheScale:.045})).generate(154073,-77746,0,'explore')
  const room=sector.rooms.find(r=>r.id==='p0/369/-186/brau4t9~bab/lot8-0')
  const sheet=new TicketSheet(()=>({dispose(){}})),local=sheet.lettering(room,sector)
  const title=local.words('EVACUATION')
  assert.equal(title.text,'إخلاء')
  const mesh=power=>roomBatch(room,false,undefined,0,undefined,power).data
  const bulbs=data=>data.filter((t,i)=>i%STRIDE===8&&(t===T.light||t===T.tube||t===T.display))
  for(const power of [{},{dark:true},{outage:true}]){
    const current=mesh({...power,...local}),normals=[]
    assert.deepEqual(bulbs(current),bulbs(mesh(power)))
    let pieces=0
    for(let i=8;i<current.length;i+=STRIDE){
      if(current[i]===T.paper){
        assert(current[i-1]>=.1799&&current[i-1]<=.6401)
        pieces++
      }
      if(current[i]!==T.sign)continue
      const x=current[i-2]*signWidth,y=(1-current[i-1])*signWidth
      if(Math.abs(x-title.x-.5)<.001&&Math.abs(y-title.y-signHeight+.5)<.001)normals.push(current[i-4])
    }
    assert(pieces>=8)
    assert.deepEqual(normals.sort(),[0,1])
  }
  sheet.reset()
})
