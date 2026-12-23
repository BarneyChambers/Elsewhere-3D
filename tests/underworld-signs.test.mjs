import test from 'node:test'
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {World} from '../Elsewhere/src/world.js'
import {buildStation} from '../src/underworld-station.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {centerBox,dir} from '../src/geo.js'
import {stationStyle} from '../src/station-styles.js'
import {roomNames,storySigns} from '../src/underworld-hall.js'
import {undergroundSigns} from '../src/underworld-signs.js'

function crossing(history='checkpoint',entry=true){
  const lines=[{id:'west',name:'Lilac',ref:'Q1',colour:'#ac1947',year:1912},
    {id:'coast',name:'Orchard',ref:'Z4',colour:'#3e89c1',year:2016}]
  return {version:1,kind:'station',id:'south',name:'Spring Lake',centre:[0,0],
    entry:entry?[-80,0]:null,ground:0,y:-24,u:dir(.18),style:'glass',year:1912,history,capacity:6200,lines,
    platforms:lines.map((line,i)=>({line,y:-24-i*12,u:dir(.32+i*1.46),
      open:i?[false,true]:[true,true],next:i?[null,'Market']:['Oak','Quay']}))}
}

function concourse(s,lang){
  const tile={
    district:lang&&{lang},seed:941,box:centerBox([0,0],64),base:new Batch(),near:new Batch(),glass:new Batch(),
    underground:[],cutouts:[],metroSites:[],lights:[],labels:[],solids:[],
    owns:p=>Math.abs(p[0])<64&&Math.abs(p[1])<64,
    solid(...args){this.solids.push(args)},
    obstacle(...args){this.solids.push(args)},
    label(p,u,y,w,h,text,c,side,style,route){this.labels.push({p,u,y,w,h,text,c,side,style,route})}
  }
  buildStation(tile,s)
  return tile
}
const signs=tile=>tile.labels.map(l=>l.text)
const addresses=tile=>tile.labels.map(l=>[l.p,l.u,l.y,l.w,l.h,l.c,l.side,l.style,l.route])
const local=['ar','ru','zh']

test('the station owns its language even on a foreign sector of the interchange',()=>{
  const world=new World('Elsewhere',{cacheScale:.058})
  for(const [town,p,lang] of [
    ['p0/351/-209',[18759100,-11156055],'ar'],
    ['p0/191/335',[10204949,17872660],'ru']
  ])assert.equal(stationStyle({world,district:{lang:'zh'}},town,p).words.below.lang,lang)
  assert.equal(stationStyle({},undefined,[0,0]).words.below.lang,'en')
  assert.deepEqual(signs(concourse(crossing(),'fr')),signs(concourse(crossing())))
})

test('all three station alphabets cover every public room and service interruption',()=>{
  for(const lang of local){
    const guide=undergroundSigns[lang]
    for(const [group,original] of [[guide.rooms,roomNames],[guide.history,storySigns]]){
      assert.deepEqual(Object.keys(group).sort(),Object.keys(original).sort())
      for(const key of Object.keys(original)){
        assert(group[key]&&group[key]!==original[key])
        assert.equal(group[key].includes('→'),original[key].includes('→'))
      }
    }
  }
})

test('two-line tickets, transfers, doors and closed platforms keep their codes and exact sign positions',()=>{
  const s=crossing(),source=structuredClone(s),standard=concourse(s)
  const original=standard.base.bake()
  for(const lang of local){
    const tile=concourse(s,lang),labels=signs(tile)
    const {words}=stationStyle(tile),guide=words.below
    for(const key of ['underground','solids','lights','metroSites','metroDoors','cutouts']){
      assert(isDeepStrictEqual(tile[key],standard[key]),lang+' '+key)
    }
    assert(isDeepStrictEqual(addresses(tile),addresses(standard)),lang+' sign frames')
    assert(isDeepStrictEqual(tile.base.bake(),original),lang+' walls, stairs and enamel boards')
    assert.deepEqual(s,source)
    for(const text of [words.trains,guide.works,guide.rooms.archive,guide.tickets,guide.history.checkpoint,
      '↓  Z4     '+guide.street+'  ↑','Q1  /  '+guide.exit+'  ↑','←   '+guide.exit+'   →',
      guide.noEntry+'   D-40',guide.refuge+'   /   40   →',guide.defence+'   /   40',
      'Z4   '+words.terminus.toUpperCase()+'   ■','Q1   Oak   ↑','Z4   Market   ↑',
      'Spring Lake  /  1912','Q1  ·  01','Z4  ·  02'])assert(labels.includes(text),text)
    const both=tile.labels.filter(l=>l.text==='↑   '+guide.exit&&!l.style.glow)
    assert.deepEqual(new Set(both.map(l=>l.side)),new Set([-1,1]))
    assert(both.every(l=>l.route))
    assert(!labels.some(t=>/STREET|EXIT|WORKS|TRAINS|OFFICE|STAFF|TERMINUS/.test(t)))
    const {data,indices}=tile.near.bake()
    assert.equal(tile.near.n,standard.near.n)
    assert(isDeepStrictEqual(indices,standard.near.bake().indices))
    let slips=0
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.paper){
      assert(data[i+7]>.175&&data[i+7]<.65)
      slips++
    }
    assert.equal(slips,4*(17+2*24))
  }
})

test('a transfer without a street stair sends passengers to the hall',()=>{
  for(const lang of local){
    const guide=undergroundSigns[lang]
    const labels=signs(concourse(crossing('evacuation',false),lang))
    assert(labels.includes(guide.closed))
    assert(labels.includes('←   '+guide.hall+'   →'))
    assert(labels.includes('↑   '+guide.hall))
    assert(labels.includes(guide.history.evacuation))
    assert(!labels.includes('↑   '+guide.toStreet))
  }
})
