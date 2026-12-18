// Sector.obstacle creates four walls with private corners and an optional ID.
// Do not clone four object graphs across the worker boundary for each chair.
// Leave doors, special walls and extended records in the original object graph.
function plainBox(solids,i){
  const {entity,y,h,shape}=solids[i]
  // Only the explicit shared footprint identifies an anonymous obstacle.
  // Four ordinary, connected building walls can also form a rectangle.
  if(typeof entity!=='string'&&(entity!==undefined||!shape))return false
  if(i+3>=solids.length||typeof y!=='number'||typeof h!=='number')return false
  if(h<=1.25?!Array.isArray(shape)||shape.length!==4:shape!==undefined)return false
  const keys=6+(shape?1:0)+(entity===undefined?0:1)
  for(let j=0;j<4;j++){
    const s=solids[i+j]
    if(s.entity!==entity||!Object.is(s.y,y)||!Object.is(s.h,h)||s.door!==null||s.r!==.055||
       s.shape!==shape||(shape&&shape[j]!==s.a)||s.b!==solids[i+((j+1)&3)].a||
       !Array.isArray(s.a)||s.a.length!==2||typeof s.a[0]!=='number'||typeof s.a[1]!=='number'||
       Object.keys(s).length!==keys)return false
  }
  return true
}

export function packObstacles(solids,files){
  if(solids.length<64)return solids
  let count=0
  for(const s of solids)if(typeof s.entity==='string'||s.shape)count++
  if(count<64)return solids
  let rows,boxes,k=0
  for(let i=0;i<solids.length;i++){
    const s=solids[i]
    if(!plainBox(solids,i)){
      if(rows)rows.push(s)
      continue
    }
    if(!rows){
      rows=solids.slice(0,i)
      boxes=new Float64Array((count>>2)*10)
    }
    rows.push(s.entity??null)
    for(let j=0;j<4;j++){
      const p=solids[i+j].a
      boxes[k++]=p[0];boxes[k++]=p[1]
    }
    boxes[k++]=s.y;boxes[k++]=s.h
    i+=3
  }
  if(!rows)return solids
  files.push(boxes.buffer)
  return {rows,boxes:boxes.subarray(0,k)}
}

function plainRow(cuts){
  if(!Array.isArray(cuts)||!cuts.length)return false
  for(const c of cuts){
    if(!c||typeof c.x!=='number'||typeof c.w!=='number'||typeof c.b!=='number'||
       typeof c.h!=='number'||typeof c.slot!=='number'||Object.keys(c).length!==5)return false
  }
  return true
}

// Last step before transfer. Floors and wall collisions reference the same
// window arrays. Keep those references intact, exchanging only their private
// pane records for one buffer. Doors and boarded rows retain the full graph.
export function packSectorObstacles(data,files){
  const solids=data.solids,packet=packObstacles(solids,files)
  data.solids=packet
  if(!packet.boxes)return
  const levels=new Set()
  let count=0
  for(const wall of solids)if(wall.glazing?.levels){
    for(const cuts of wall.glazing.levels){
      if(levels.has(cuts)||!plainRow(cuts))continue
      levels.add(cuts)
      count+=cuts.length
    }
  }
  if(count<64)return
  const panes=new Float64Array(count*5)
  let k=0
  for(const cuts of levels){
    for(const c of cuts){
      panes[k++]=c.x;panes[k++]=c.w;panes[k++]=c.b;panes[k++]=c.h;panes[k++]=c.slot
    }
    cuts.fill(null)
  }
  packet.levels=Array.from(levels)
  packet.panes=panes
  files.push(panes.buffer)
}

export function unpackObstacles({rows,boxes,levels,panes}){
  if(!Array.isArray(rows)||!(boxes instanceof Float64Array)||boxes.length%10||boxes.length>rows.length*10||
     (levels===undefined)!==(panes===undefined))throw Error('Invalid sector obstacles.')
  if(panes!==undefined){
    if(!(panes instanceof Float64Array)||!Array.isArray(levels)||!levels.every(Array.isArray)||
       levels.reduce((n,cuts)=>n+cuts.length,0)*5!==panes.length)throw Error('Invalid sector glazing.')
    let i=0
    for(const cuts of levels)for(let j=0;j<cuts.length;j++){
      cuts[j]={x:panes[i++],w:panes[i++],b:panes[i++],h:panes[i++],slot:panes[i++]}
    }
  }
  const solids=new Array(rows.length+3*(boxes.length/10))
  let n=0,k=0
  for(const entity of rows){
    if(entity!==null&&typeof entity!=='string'){
      if(typeof entity!=='object'||Array.isArray(entity))throw Error('Invalid sector obstacle.')
      solids[n++]=entity
      continue
    }
    if(k+10>boxes.length)throw Error('Incomplete sector obstacles.')
    const shape=[[boxes[k++],boxes[k++]],[boxes[k++],boxes[k++]],
                 [boxes[k++],boxes[k++]],[boxes[k++],boxes[k++]]]
    const y=boxes[k++],h=boxes[k++]
    for(let j=0;j<4;j++){
      const a=shape[j],b=shape[(j+1)&3]
      if(entity===null)solids[n++]={a,b,y,h,door:null,r:.055,shape}
      else solids[n++]=h<=1.25?{a,b,y,h,door:null,r:.055,entity,shape}:{a,b,y,h,door:null,r:.055,entity}
    }
  }
  if(k!==boxes.length)throw Error('Unused sector obstacles.')
  return solids
}
