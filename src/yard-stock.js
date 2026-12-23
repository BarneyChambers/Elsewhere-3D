import {hash,random} from './geo.js'
import {edition} from './recordings.js'
import {homeStory} from './places.js'

export const stalls={
  pantry:{stories:['meal','bottling','pieDay'],name:'Honesty box',size:[2.14,1.04,1.112],capacity:12,
    stock:['pear marmalade','apple tart','jam crackers','lemon sugar','pie','carrot cheese','strawberry apple','courgette tomato','runner chilli']},
  cuttings:{stories:['garden','seedlings','birdwatch'],name:'Potting bench',size:[1.51,.72,1.38],capacity:14,
    stock:['seed seed compost','herbs seed','bouquet tomato','seed carrot','compost mushroom','seed tomato onion','pumpkinSeeds compost','strawberrySeeds spinachSeeds','chilliSeeds pepperSeeds','runnerSeeds compost']},
  books:{stories:['letters','clocks','cards'],name:'Book exchange',size:[.93,.515,1.72],capacity:6,
    stock:['letter book','diary','postcard coins','book','libraryCard letter','book watch']},
  luggage:{stories:['traveller','departure'],name:'Steamer trunks',size:[1.42,.781,.89],capacity:29,
    stock:['ticket coins','postcard scarf','satchel','crackers soap','sewing coins','letter chocolate']},
  records:{stories:['radio','lateShow','painter'],name:'Tape exchange',size:[1.824,.793,1.195],capacity:9,
    stock:['cassette cell','cassette','cassette letter','cassette wire','cassette coins','cassette tape']},
  clothes:{stories:['medic','sewingRoom'],name:'Clothes rail',size:[1.632,.74,1.808],capacity:19,
    stock:['scarf cloth','rag bandage','gloves','soap thread sewing','jacket','wrap cloth']}
}

const byStory=new Map()
for(const [kind,entry] of Object.entries(stalls))for(const story of entry.stories)byStory.set(story,kind)
export function stallKind(id,seed){
  return byStory.get(homeStory({id,salt:hash(id+'/layout',seed)}))
}
export function standStock(f,seed){
  const r=random(hash(f.id+'/stock',seed))
  const bag={}
  const choice=r.pick(stalls[f.stall].stock)
  for(const id of choice.split(' '))bag[id]=(bag[id]||0)+(id==='coins'?r.int(1,4):1)
  if(f.stall==='records'){
    delete bag.cassette
    bag[edition(f,seed)]=1
  }
  return bag
}
