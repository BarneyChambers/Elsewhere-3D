// Compare 32px tiles as they appear on a dark pack cell. Fully transparent
// pixels have no influence. A short narrow tool gets the same treatment
// as a coat because we divide by the average area drawn, including alpha.
const ground=[19,43,52]
export function packTile(id,pixels){
  if(pixels.length!==4096)throw Error('Expected a 32px RGBA tile for '+id)
  const rgb=new Uint8Array(3072)
  let area=0
  for(let i=0;i<1024;i++){
    const a=pixels[4*i+3]/255
    area+=a
    for(let c=0;c<3;c++)rgb[i*3+c]=Math.round(a*pixels[4*i+c]+(1-a)*ground[c])
  }
  if(!area)throw Error('Empty item drawing for '+id)
  return {id,area,rgb}
}

// Mean absolute change per visible RGB channel. Stop as soon as a pair
// cannot be in the shortlist. This is a prompt to review similar drawings,
// independent of the check for exact duplicates at the original colour.
export function closestDrawings(tiles,limit=8){
  const rows=[]
  for(let i=0;i<tiles.length;i++){
    const a=tiles[i]
    for(let j=0;j<i;j++){
      const b=tiles[j],scale=(a.area+b.area)*1.5
      const cutoff=rows.length===limit?rows[limit-1].difference*scale:Infinity
      let sum=0
      for(let k=0;k<a.rgb.length;k++){
        sum+=Math.abs(a.rgb[k]-b.rgb[k])
        if(sum>=cutoff)break
      }
      if(sum>=cutoff)continue
      rows.push({first:b.id,second:a.id,difference:sum/scale})
      rows.sort((x,y)=>x.difference-y.difference)
      if(rows.length>limit)rows.pop()
    }
  }
  return rows.map(row=>({...row,difference:Number(row.difference.toFixed(2))}))
}
