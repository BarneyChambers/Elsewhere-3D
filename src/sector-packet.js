// Sector.obstacle creates four walls with private corners and one shared ID.
// Do not clone four object graphs across the worker boundary for each chair.
// Leave doors, special walls and extended records in the original object graph.
function plainBox(solids,i){
  const {entity,y,h,shape}=solids[i]
  if(typeof entity!=='string'||i+3>=solids.length||typeof y!=='number'||typeof h!=='number')return false
  if(h<=1.25?!Array.isArray(shape)||shape.length!==4:shape!==undefined)return false
  for(let j=0;j<4;j++){
    const s=solids[i+j]
    if(s.entity!==entity||!Object.is(s.y,y)||!Object.is(s.h,h)||s.door!==null||s.r!==.055||
       s.shape!==shape||(shape&&shape[j]!==s.a)||s.b!==solids[i+((j+1)&3)].a||
       !Array.isArray(s.a)||s.a.length!==2||typeof s.a[0]!=='number'||typeof s.a[1]!=='number'||
       Object.keys(s).length!==(shape?8:7))return false
  }
  return true
}

export function packObstacles(solids,files){
  if(solids.length<64)return solids
  let count=0
  for(const s of solids)if(typeof s.entity==='string')count++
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
    rows.push(s.entity)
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

export function unpackObstacles({rows,boxes}){
  const solids=new Array(rows.length+3*(boxes.length/10))
  let n=0,k=0
  for(const entity of rows){
    if(typeof entity!=='string'){
      solids[n++]=entity
      continue
    }
    const shape=[[boxes[k++],boxes[k++]],[boxes[k++],boxes[k++]],
                 [boxes[k++],boxes[k++]],[boxes[k++],boxes[k++]]]
    const y=boxes[k++],h=boxes[k++]
    for(let j=0;j<4;j++){
      const a=shape[j],b=shape[(j+1)&3]
      solids[n++]=h<=1.25?{a,b,y,h,door:null,r:.055,entity,shape}:{a,b,y,h,door:null,r:.055,entity}
    }
  }
  return solids
}
