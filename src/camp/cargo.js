import {dist2} from '../geo.js'
import {items} from '../items.js'
import {Batch,T} from '../mesh.js'

// A fastened lid identifies the leading stack, not a second pickup. Beds,
// dyed clothing and other goods remain in the crate's real inventory.
// A remote guest has no authoritative view of distant contents.
const dye=0x1000000
export function cargoMark(g,s){
  if(s?.type!=='stash'||dist2(g.p,s.p)>(g.serverReplica?7:32)**2)return
  const bag=g.cache[s.id]
  if(!bag)return
  for(const id in bag){
    if(!bag[id])continue
    const item=items[id],color=g.storedFabrics[s.id]?.[id]?.color
    if(color!=null)return dye+color
    if(id==='water'||id==='dirty')return id==='water'?'water':'dirty'
    if(item?.group==='Provisions')return 'food'
    if(item?.group==='Care')return 'aid'
    if(item?.group==='Equipment'&&item.slot!=='gun')return dye+0x798060
    return 'goods'
  }
}

const green=0x42564c,ink=0x2a3936,buckle=0xb4ad7a,web=0xc78937
export function cargoBatch(mark){
  const m=new Batch()
  for(const x of [-.295,.295]){
    m.box([x,0],.528,.061,.024,.564,web,T.cloth)
    for(const side of [-1,1]){
      m.box([x,side*.274],.033,.061,.505,.014,web,T.cloth)
      m.box([x,side*.285],.35,.084,.067,.016,buckle,T.metal)
      m.box([x,side*.296],.37,.057,.032,.009,ink,T.metal)
    }
  }
  // A raised manifest with a coloured sample fits between the two
  // webbing straps, within the authored height of the crate.
  m.box([0,0],.521,.472,.031,.308,ink,T.cloth)
  m.box([0,0],.552,.443,.008,.278,0xe5cf9c,T.paper)
  if(mark==='water'||mark==='dirty'){
    const c=mark==='water'?0x4fa4b6:0x978153
    m.beam([-.175,.604,0],[.086,.604,0],.046,c,T.enamel,9,.046,'both')
    m.beam([.086,.604,0],[.13,.604,0],.046,c,T.enamel,9,.023)
    m.beam([.13,.604,0],[.18,.604,0],.025,ink,T.enamel,9,.027,'both')
    m.beam([-.093,.604,0],[-.018,.604,0],.0475,0xdfe7d9,T.paper,9)
  }else if(mark==='aid'){
    m.box([0,0],.56,.313,.061,.233,0xb94435,T.enamel)
    m.box([0,0],.621,.16,.011,.046,0xf1e4ce,T.enamel)
    m.box([0,0],.624,.046,.011,.158,0xf1e4ce,T.enamel)
  }else if(mark==='food'){
    for(const x of [-.091,.091]){
      m.pole([x,0],.56,.077,.081,x<0?0xba5842:green,T.enamel,12,undefined,'both')
      m.pole([x,0],.631,.01,.083,0xb5b8a6,T.metal,12,undefined,'both')
      m.pole([x+.022,0],.64,.005,.019,ink,T.metal,6,undefined,'both')
    }
  }else if(typeof mark==='number'){
    const c=mark-dye
    m.box([0,0],.56,.315,.037,.221,c,T.cloth)
    m.box([-.013,.016],.597,.34,.037,.16,c,T.cloth)
    for(const x of [-.128,.108])m.box([x,.016],.634,.021,.005,.163,0xefe6cf,T.cloth)
  }else{
    m.box([0,0],.56,.355,.068,.208,green,T.cloth)
    for(const x of [-.11,.11])m.box([x,0],.627,.023,.012,.214,web,T.cloth)
    m.box([0,0],.627,.112,.012,.068,buckle,T.paper)
  }
  return m.bake()
}

// The geometry is private to this lid. No disposal of the prop's maps,
// the shared plume, or the view's shared world material.
export function syncCargo(mesh,mark,make,draw=cargoBatch){
  if(mesh.cargo?.mark===mark)return
  if(mesh.cargo){
    mesh.cargo.removeFromParent()
    mesh.cargo.geometry.dispose()
    delete mesh.cargo
  }
  if(mark){
    const lid=mesh.cargo=make(draw(mark))
    lid.mark=mark
    mesh.add(lid)
  }
}

export function discardPlaced(mesh){
  mesh.removeFromParent()
  mesh.cargo?.geometry.dispose()
  mesh.geometry.dispose()
}
