// Supply, name, mass, symbol, value in coins, description and action label.
// Found papers are transcribed at pickup so the location survives a trade.
export const goods=[
  ['camera','Rangefinder camera',.53,'camera',14,'Keep a print from Photo mode in the journal and revisit the spot later.','Frame photo'],
  ['binoculars','Field glasses',.61,'compass',12,'Shift + B to look. Zoom with the wheel. E marks places and records wildlife in your journal.','Look'],
  ['diary','Pocket diary',.18,'journal',4,'Names and addresses in a stranger’s hand. A copy stays in your journal.','Read'],
  ['postcard','Picture postcard',.01,'map',2,'A message from before the roads closed. Keep the address in your journal.','Read'],
  ['letter','Sealed letter',.02,'book',2,'Folded twice, sealed with red wax. There may be a place to look for supplies.','Read'],
  ['watch','Brass pocket watch',.09,'clock',9,'A reliable timepiece. Carry it to choose when to wake up.','Set alarm'],
  ['ticket','Old railway tickets',.02,'map',3,'Two unpunched corners. Return these at a trade counter or read the address on the back.','Read'],
  ['perfume','Violet perfume',.19,'drop',7,'A few drops remain. A small luxury to trade or use for a lift in spirits.','Use'],
  ['bouquet','Cornflowers',.12,'tree',3,'A bouquet in yesterday’s news. Stop for a minute and take in the scent.','Enjoy'],
  ['sewing','Sewing tin',.29,'craft',5,'Salvage three reels of twine or use it to sew a warm scarf.','Unpack'],
  ['scarf','Wool scarf',.24,'warm',6,'Wrap up against the wind. Stays on over a coat or jacket.','Wear'],
  ['coins','Old coins',.008,'box',1,'Spend at a trading counter. Look for the enamel scales sign at shops.','Find trade'],
  ['firstbox','Clinic tin',.42,'cross',7,'Contains two fresh bandages and a strip of pain relief.','Unpack'],
  ['wrench','Workshop wrench',.61,'craft',6,'Use one piece of scrap to patch up a stopped vehicle. Repairs up to 65% condition.','Patch up'],
  ['compass','Survey compass',.11,'compass',8,'Remember a home position and find a way back to your supplies.','Set home'],
  ['cassette','Handwritten mixtape',.062,'sound',5,'A home recording. Play it for a moment of comfort, or trade it.','Play']
]

export function registerGoods(item,make){
  for(const [id,name,kg,icon,value,note,action] of goods){
    const wearable=id==='scarf'
    item(id,name,wearable?'Equipment':'Finds',kg,icon,{value,note,action,...(wearable?{slot:'neck'}:{})})
  }
  make('scarf',{sewing:1,cloth:2})
}
