export const trades={
  pottery:['Pottery','Shape the banks','Fire a clay jar for storing two measures of water.'],
  weaving:['Weaving','Basket country','Turn river rushes into cloth and woven satchels.'],
  masonry:['Masonry','Dry stone days','Build a brick-lined storage crate or rain barrel.'],
  glass:['Glasswork','The glazier','Fit clear panes into broken windows and make bottles.'],
  salvage:['Electrical salvage','Second shift','Recover batteries from recycled casings at a bench.']
}
export const deposits=['clay','gravel','sand','rush']
export function registerTrades(item,provision,recipes){
  for(const [id,name,w,note] of [
    ['clay','Damp clay',.29,'Shape jars by hand or mix with gravel to make bricks.'],
    ['gravel','River gravel',.34,'Combine with clay to make brickwork.'],
    ['sand','Fine sand',.25,'Material for a glazier.'],
    ['rush','River rushes',.08,'Braid these stems into strong cord.'],
    ['unfired','Unfired jar',.5,'Fire this at a source of heat.'],
    ['crock','Stoneware jar',.45,'Use for preserves at a stove or fire. Fill with two bottles of spring water in Journal → Trades.'],
    ['brick','Fired brick',.6,'For sturdy storage crates and rain barrels.'],
    ['pane','Window glass',.43,'Use at an unboarded broken window to restore the glass.'],
    ['braid','Rush braid',.11,'Weave two braids into linen or unwind one into twine.'],
    ['linen','Woven linen',.2,'A panel for a satchel, sewing or spare cloth.'],
    ['batterycase','Cell casing',.13,'Take to a workbench with electronic parts to assemble a battery.']
  ])item(id,name,'Supplies',w,'craft',{note})
  provision('waterjar','Full stoneware jar',1.33,0,76,'Drink for two measures or decant into two empty bottles in Journal → Trades.',{returns:'crock'})
  const add=(trade,id,cost,station='hand',lesson=false,n=1,title)=>{
    const row={id,trade,cost,fire:station==='heat',bench:station==='bench',skill:'craft',n}
    if(lesson)row.lesson=trade
    if(title){row.key=id+'-'+trade;row.edition=title}
    return row
  }
  recipes.push(
    add('pottery','unfired',{clay:2}),
    add('pottery','crock',{unfired:1,wood:1},'heat',true),
    add('weaving','braid',{rush:2}),
    add('weaving','linen',{braid:2},'hand',true),
    add('masonry','brick',{clay:1,gravel:2},'heat',false,2),
    add('glass','pane',{sand:3,wood:1},'heat',true),
    add('salvage','batterycase',{scrap:1,wire:1},'bench',false,2)
  )
  return [
    add('weaving','thread',{braid:1},'hand',false,2,'Rush twine'),
    add('weaving','cloth',{linen:1},'hand',false,2,'Cut linen'),
    add('weaving','satchel',{linen:1,braid:1},'hand',true,1,'Woven satchel'),
    add('masonry','stash',{brick:3,wood:1},'hand',true,1,'Brick lining'),
    add('masonry','collector',{brick:3,crock:1},'hand',true,1,'Stoneware liner'),
    add('glass','empty',{sand:2},'heat',true,2,'Glass bottles'),
    add('salvage','cell',{batterycase:1,parts:1},'bench',true,1,'Recycled casing')
  ]
}
