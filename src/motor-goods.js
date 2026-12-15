// Stored separately from the action handlers to keep the item catalogue
// usable from the world worker, the UI and the simulation.
export const equipment=[
  ['spare','Spare wheel',5.6,'car',8,'Fit beside a stopped car. Replaces the worst flat. A jack can recover one from a wreck.','Fit spare'],
  ['jack','Scissor jack',1.7,'craft',9,'Take a spare wheel from an abandoned wreck. Each wreck has one to salvage.','Recover spare'],
  ['chains','Snow chains',2.7,'car',12,'Better grip in deep snow. Top speed falls to 76 km/h and dry roads feel rough. Remove in the boot menu.','Fit chains'],
  ['wax','Touring wax',.21,'drop',5,'Polish away mud and protect the finish for 8 km.','Polish'],
  ['airhorn','Twin air horns',1.34,'sound',10,'A louder blast on Q draws infected from further away. Remove in the boot menu.','Fit horns'],
  ['handbook','Driver’s handbook',.18,'book',7,'Read to unlock live wheel loads, slip and suspension travel. Shift + P toggles the instruments while driving.','Study'],
  ['dice','Fuzzy dice',.05,'car',4,'Hang two lucky dice from the rear-view mirror. Watch them swing as the car corners.','Hang dice'],
  ['pine','Pine freshener',.024,'tree',2,'The scent has long since faded. Hang from the mirror of a car you like.','Hang pine'],
  ['eightball','Lucky eight ball',.104,'car',6,'A little black charm for the rear-view mirror. The paint is worn off one side.','Hang charm']
]
export const charms=['dice','pine','eightball']
export function registerMotoring(item,make){
  for(const [id,name,kg,icon,value,note,action] of equipment)item(id,name,'Finds',kg,icon,{value,note,action,vehiclePart:true})
  make('jack',{parts:1,scrap:2,wire:1},1,false,'drive')
  make('chains',{wire:3,scrap:2,parts:1},1,false,'drive')
}
