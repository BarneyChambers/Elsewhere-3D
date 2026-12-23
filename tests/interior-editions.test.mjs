import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {mural,poster} from '../src/frontage.js'
import {roomBatch} from '../src/interior.js'
import {maxRows,signWidth,signHeight} from '../src/label-atlas.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {printEditions} from '../src/print-editions.js'
import {TicketSheet} from '../src/ticket-captions.js'
import {Land} from '../src/tiles.js'

test('each indoor print edition is bounded and shared across poster sizes in any travel order',()=>{
  for(const route of ['ru zh ar','ru ar zh','zh ru ar','zh ar ru','ar ru zh','ar zh ru']){
    let paints=0
    const sheet=new TicketSheet(()=>{paints++;return {dispose(){}}})
    for(const [i,marketRegion] of route.split(' ').entries()){
      const {press}=sheet.lettering({marketRegion})
      assert.equal(paints,i)
      const base=new Batch()
      base.edition=press()
      const count=sheet.atlas.entries.length,seen=new Set()
      for(const w of [.37,.739,1.838,4.7]){
        for(let index=0;index<4;index++)poster(base,[0,0],[1,0],0,w,index)
        for(let index=0;index<8;index++)mural(base,[0,0],[1,0],0,w,index)
      }
      printEditions({base,labelAtlas:base.edition.atlas,signPanel(cell,p,u,y,w,h){
        assert.equal(cell.style.edition,marketRegion)
        assert(Math.abs(cell.aspect-w/h)<.00001)
        seen.add(cell)
      }})
      assert.equal(seen.size,12)
      assert.equal(sheet.atlas.entries.length,count)
      assert.equal(sheet.atlas.omitted,0)
      assert.equal(paints,i+1)
    }
    assert(sheet.atlas.used.length<=30&&sheet.atlas.used.length<maxRows)
    sheet.reset()
  }
})

function prints({data},sheet){
  let area=0
  const titles=[],illustrations=[]
  for(let i=0;i<data.length;i+=STRIDE){
    const t=data[i+8]
    if(t===T.sign){
      const x=data[i+6]*signWidth,y=(1-data[i+7])*signWidth
      const cell=sheet.atlas.entries.find(c=>c.style.edition&&Math.abs(x-c.x-.5)<.001&&Math.abs(y-c.y-signHeight+.5)<.001)
      if(!cell)continue
      titles.push(cell.text)
    }else if(t===T.bill||t===T.illustration)illustrations.push(data.slice(i,i+4*STRIDE))
    else continue
    const w=Math.hypot(data[i+STRIDE]-data[i],data[i+STRIDE+2]-data[i+2])
    const h=data[i+2*STRIDE+1]-data[i+1]
    assert(w>0&&h>0)
    area+=w*h
    i+=3*STRIDE
  }
  return {area,titles,illustrations}
}

test('the original film, company and shelf prints stay complete until their local titles are painted',()=>{
  const sector=new Land(new World('Elsewhere',{cacheScale:.045})).generate(154073,-77746,0,'explore')
  let offline=true
  const sheet=new TicketSheet(()=>offline?null:{dispose(){}})
  for(const [lot,n,title] of [['lot2-4',2,'أعماق القرمز'],['lot4-6',11,'قطار الليل']]){
    const room=sector.rooms.find(r=>r.id==='p0/369/-186/b9fe9a/'+lot)
    const before=JSON.stringify(room)
    const mesh=power=>prints(roomBatch(room,false,undefined,0,undefined,power),sheet)
    const old=mesh(),local=sheet.lettering(room,sector)
    assert.equal(old.illustrations.length,n)
    assert.deepEqual(mesh(local),old)
    offline=false
    sheet.restore()
    const live=mesh(local)
    assert.equal(live.titles.length,n)
    assert(live.titles.includes(title)&&live.titles.includes('فواكه الفجر'))
    assert(live.illustrations.length>=n)
    assert(Math.abs(live.area-old.area)<.00001)
    const away=mesh({coarse:true}),street=mesh({...sheet.lettering(room,sector,true),coarse:true})
    assert.equal(street.titles.length,away.illustrations.length)
    assert(street.titles.includes(title)&&street.titles.every(t=>live.titles.includes(t)))
    assert(Math.abs(street.area-away.area)<.00001)
    assert.equal(JSON.stringify(room),before)
    sheet.reset()
    offline=true
  }
})
