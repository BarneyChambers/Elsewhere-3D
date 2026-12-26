import {phrase} from '../message-format.js'

// A single slot in today's order. Work rotates with handovers, so waiting
// a day or changing posts never rerolls it. The town supplies the finished
// order in exchange. One stamp keeps the express route worth travelling.
export const yardOpening=3
const bench=(id,prepared,title,task,reply)=>({
  id,prepared,title,task,reply,loads:[{[id]:2},{[prepared]:1}]
})
export const benches=[
  bench('clay','unfired',phrase('yard.potter','Pottery'),
    phrase('yard.potterTask','Throw a jar for the kitchen and stamp the base while it’s wet. The potter will fire it with tonight’s batch.'),
    phrase('yard.potterDone','A thumbprint on the foot of a jar. The kitchen has your mark.')),
  bench('rush','braid',phrase('yard.weaver','Rope walk'),
    phrase('yard.weaverTask','Soak rushes and plait a handle for the dispatch basket. The keeper wants a loop wide enough for a mitten.'),
    phrase('yard.weaverDone','The new handle lies flat across a shoulder. You carried the first load to the gate.')),
  bench('gravel','brick',phrase('yard.paver','Paving yard'),
    phrase('yard.paverTask','Bed the loose stone at the step or fit a brick in the gap. The last porter spilled half a tray of jars here.'),
    phrase('yard.paverDone','The porter wheeled a full tray over the step without a rattle.')),
  bench('sand','pane',phrase('yard.glass','Glasshouse'),
    phrase('yard.glassTask','Wash sand for the glasshouse or bring a pane. They need a dry place to sort the morning letters.'),
    phrase('yard.glassDone','The first rain ran down the outside. The postmarks stayed sharp.'))
]
export const yardFor=count=>count>=yardOpening?benches[(count-yardOpening)%benches.length]:undefined
export const yardMinutes=index=>index===0?55:15
