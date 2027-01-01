// Special orders found in shop deliveries. Each partner carries one of its
// two lines at a counter. Unpacking a crate must leave room for every part.
export const specials=[
  ['roadbook','Sunray road atlas',.19,'map',6,'List local suppliers here or find cars in the classifieds under Journal → Cars.','Find shops'],
  ['toolbox','Enamel toolbox',2.12,'craft',14,'The heavy red case contains a repair kit, two sets of parts and scrap metal.','Open case'],
  ['silk','Parachute silk',.29,'craft',6,'Petrel training stock. Sew a flight bag or cut it up for cloth and twine.','Salvage'],
  ['bell','Comet cycle bell',.11,'sound',4,'Ring twice at your position. The infected will come to investigate.','Ring bell'],
  ['toolroll','Cycle tool roll',1.04,'craft',9,'Spanners in a leather roll with wire and a little duct tape.','Unroll'],
  ['flask','Tartan vacuum flask',.38,'warm',9,'Use coffee and spring water to make one cup on the road. A campfire makes two.','Make coffee'],
  ['shortbread','Shortbread tin',.4,'food',7,'A gift tin with three packets of biscuits and a bar of chocolate.','Share out'],
  ['slides','Mounted slides',.028,'camera',4,'Hold the little pictures up to the light. Addresses and dates are written on the mounts.','View slides'],
  ['lens','Telephoto lens',.67,'camera',13,'Extends the zoom on your rangefinder camera. Scroll in Photo mode to get closer.','Frame photo'],
  ['parcel','Unclaimed parcel',.73,'box',8,'A return address has been crossed out in blue. Cut the string to see what was sent.','Open parcel'],
  ['citrus','Citrus crate',1.29,'food',8,'Five oranges in a slatted crate. The peel will spoil with time.','Unpack'],
  ['valve','Radio valve',.07,'radio',5,'Restore an old receiver with one set of electronic parts and some wire.','Restore radio'],
  ['dynamo','Hand generator',.58,'bolt',12,'Crank to charge your torch by 35%. Takes energy and makes a little noise.','Wind handle']
]
export function registerProducts(item,provision,make){
  for(const [id,name,kg,icon,value,note,action] of specials){
    item(id,name,'Finds',kg,icon,{value,note,action,...(id==='citrus'?{perish:5760}:{})})
  }
  item('postbag','Postal satchel','Equipment',.72,'pack',{slot:'back',slots:120,carry:60,value:9,
    note:'Chestnut leather, brass buckles and room for two rounds of post.'})
  item('flightbag','Petrel flight bag','Equipment',1.02,'pack',{slot:'back',slots:180,carry:100,value:14,
    note:'Light canvas reinforced with silk. A silver wing badge above the front pocket.'})
  make('flightbag',{silk:1,cloth:2,thread:2})
  provision('orange','Daybreak orange',.19,11,14,'Sweet and easy to peel. A little winter sunshine.',{value:2,perish:5760,mood:7,energy:5})
}

