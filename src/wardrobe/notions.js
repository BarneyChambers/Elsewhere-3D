// A small sewing supply is one useful length, panel or matched pair.
// Keep stock names independent of the finished gear and its colours.
export const notions={
  duckCloth:['Canvas panel',.23,4,'Heavy plain weave for a pack or work trousers.',{linen:1,thread:1},1,true],
  woolYarn:['Wool yarn',.09,3,'A soft skein for caps, socks and winter knits.'],
  hidePatch:['Leather patch',.15,4,'A piece of tough vegetable-tanned leather for gloves or shoes.'],
  denim:['Denim panel',.19,4,'Indigo twill with the worn edges trimmed away.'],
  rubberRoll:['Rubber strip',.16,3,'Flexible sheet stock for soles, elastic and rain gear.'],
  oiledCloth:['Oilcloth',.18,4,'Cloth sealed against rain for outdoor clothing and bags.',{cloth:1,oil:1}],
  lining:['Cotton lining',.13,3,'Light cloth hemmed along one edge for caps and lined coats.',{cloth:1,thread:1}],
  batting:['Quilt padding',.21,4,'Soft layers for a warm jacket or padded trousers.',{rag:1,cloth:1},1,true],
  buttons:['Button card',.03,2,'A matched row of buttons for an overshirt or coat.',{scrap:1,wire:1},2,true],
  zipper:['Zip fastener',.06,3,'Two facing strips of teeth and a working slider.',{scrap:1,wire:1,thread:1},1,true],
  laces:['Bootlaces',.05,2,'Two braided laces tipped with metal.',{thread:1}],
  webbing:['Webbing strap',.12,3,'Load-bearing straps for a bag, braces or a belt.',{braid:1,thread:1}],
  buckle:['Brass buckle',.05,2,'A single prong and bar for a strap or fastening.',{scrap:1},1,true],
  safetyTape:['Reflective tape',.08,4,'A silver strip with a bright safety border.',{tape:1,pane:1},1,true],
  elastic:['Elastic cord',.04,2,'Stretch cord for cuffs, caps and waistbands.',{rubberRoll:1,thread:1},2],
  soles:['Shoe soles',.22,4,'A matched pair with deep tread and a reinforced heel.',{rubberRoll:2,tape:1},1,true]
}
export const notionIds=Object.keys(notions)
export function registerNotions(item,make){
  for(const [id,[name,kg,value,note,cost,n=1,bench=false]] of Object.entries(notions)){
    item(id,name,'Supplies',kg,'craft',{value,note})
    if(cost)make(id,cost,n,false,'craft',bench)
  }
}
