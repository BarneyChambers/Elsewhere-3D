// HM08 source indices, independent of face order or UV corner numbering.
// Narrow folds can be clear at rest and cross when a modifier moves them.
// Keep the same number of triangles and the original skin and shading.
// These local edits were checked against the generated bodies in Human-core.md.
// The first level retains every vertex. At lower levels select nearby source
// points on the same chart before changing the diagonals of folded quads.
const samples=[[],[],[
    [195,194],[7053,11685],[11940,7240],[5082,5084],
    [151,170],[6929,6946],[6023,6497]
  ],[
    [12335,12336],[517,523],[11468,6794],[5414,5731],
    [522,521],[7119,7055],[142,5306],[299,298],
    [5747,876],[7107,7143],[421,516],[7261,7262],
    [6917,6967],[7527,8195],[4354,4350],[1502,1399],
    [374,372],[5416,5438],[10978,10974]
  ]]
const diagonals=[[],[
    [378,3739,3738,711],[10407,7138,10406,7434],[11217,11178,11179,13000],
    [6950,6929,6980,6930],[153,152,172,89],[28,20,146,25],
    [6804,6812,6923,6809]
  ],[
    [7282,7276,7283,571],[6852,6848,6849,6851],[4541,4618,4523,6403],
    [4893,74,116,68],[6887,6858,11511,6900],[7277,7270,7278,7284],
    [318,358,286,5136],[7119,7080,7055,11750],[1141,1119,1145,5105],
    [7263,11961,7278,11962],[6858,11511,6900,6852],[5747,5753,5733,5559],
    [28,20,5083,25],[6804,6812,11501,6809],[536,564,530,553],
    [7305,7281,7275,7296]
  ],[
    [1528,8158,8195,8208],[8190,8158,8192,8216],[1471,1506,1508,1536]
  ]]

function turnDiagonals(index,vertex,flips){
  for(const [a,b,c,d] of flips){
    let left=-1,right=-1
    const corner=new Map()
    for(let i=0;i<index.length;i+=3){
      for(let j=0;j<3;j++){
        const x=vertex[index[i+j]],y=vertex[index[i+(j+1)%3]],z=vertex[index[i+(j+2)%3]]
        if(x===a&&y===b&&z===c)left=i
        else if(x===b&&y===a&&z===d)right=i
        else continue
        for(let h=i;h<i+3;h++){
          const v=vertex[index[h]]
          if(corner.has(v)&&corner.get(v)!==index[h])throw Error('Cannot turn a UV seam')
          corner.set(v,index[h])
        }
      }
    }
    if(left<0||right<0||corner.size!==4)throw Error('Changed proxy diagonal '+[a,b,c,d].join('/'))
    index.set([corner.get(c),corner.get(a),corner.get(d)],left)
    index.set([corner.get(c),corner.get(d),corner.get(b)],right)
  }
}

export function repairFolds(mesh){
  const {vertex,lods}=mesh
  function unique(id){
    const i=vertex.indexOf(id)
    if(i<0||i!==vertex.lastIndexOf(id))throw Error('Expected one UV corner at '+id)
    return i
  }
  return lods.map((index,lod)=>{
    const changes=samples[lod],turns=diagonals[lod]
    for(const [from,to] of changes){
      const a=unique(from),b=unique(to)
      if(!index.includes(a)||index.includes(b))throw Error('Changed proxy sample '+from)
      for(let i=0;i<index.length;i++)if(index[i]===a)index[i]=b
    }
    turnDiagonals(index,vertex,turns)
    return {samples:changes.length,diagonals:turns.length}
  })
}
