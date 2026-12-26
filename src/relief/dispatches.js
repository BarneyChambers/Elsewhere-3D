import {phrase} from '../message-format.js'

// Each manifest stays the same until a handover. No rerolls at midnight,
// when a site streams out, or on loading a save in a different language.
const request=(metres,skill,loads,title,letter,home,road)=>({metres,skill,loads,title,letter,home,road})
const water=request(100,'craft',[{cloth:1},{scrap:1},{water:1}],
  phrase('post.water.name','The standpipe'),
  phrase('post.water.call','The join leaks faster than we can fill a bucket. Send something to bind it, a bottle to tide us over, or carry the valve number to the next stop.'),
  phrase('post.water.here','A queue formed before the last turn of the wrench. Even the dogs came with bowls.'),
  phrase('post.water.away','The fitter recognised the number. She keeps a spare in her bicycle basket.'))
const bread=request(155,'cook',[{bread:1},{flour:1},{beans:1},{rice:1}],
  phrase('post.bread.name','The bread round'),
  phrase('post.bread.call','The delivery van came back with empty racks. We can make a meal here if you have a staple. The ovens further on need the new head count.'),
  phrase('post.bread.here','We drew a line on the kettle for every bowl. Everyone ate.'),
  phrase('post.bread.away','The baker counted the names twice, then put a second tray in.'))
const care=request(210,'care',[{bandage:1},{herbs:2},{cloth:2}],
  phrase('post.care.name','Late clinic'),
  phrase('post.care.call','A nurse has borrowed a room behind the stores. She needs clean supplies or someone to take her rota to the other watch.'),
  phrase('post.care.here','The nurse turned the sign round. It says OPEN on both sides now.'),
  phrase('post.care.away','Someone crossed out the empty shift and signed it in green ink.'))
const seed=request(265,'forage',[{seed:1},{potato:2},{wood:2}],
  phrase('post.seed.name','Under glass'),
  phrase('post.seed.call','A dozen window frames and a patch of black soil. Bring something to plant, help frame the beds or deliver a sketch of our cold frame.'),
  phrase('post.seed.here','A child pressed a label into every pot. One label just says Pie.'),
  phrase('post.seed.away','The drawing came back with an extra hinge pencilled in. Now the roof lifts.'))
const power=request(325,'craft',[{cell:1},{wire:1,scrap:1},{markerLamp:1}],
  phrase('post.power.name','Light for the stairs'),
  phrase('post.power.call','The stair lamps run from a single battery now. Help us keep them lit or carry the winding diagram to the workshop.'),
  phrase('post.power.here','You can see the last step again. We painted a stripe there in case the lights go out.'),
  phrase('post.power.away','The workshop windlass has a foot pedal. It will run the little lamps all night.'))
const cloth=request(410,'craft',[{thread:2},{cloth:2},{rag:2}],
  phrase('post.cloth.name','The blue awning'),
  phrase('post.cloth.call','The passenger stop has lost its roof. We can stitch an awning if you bring the material. Someone at the next post has a tarpaulin to spare.'),
  phrase('post.cloth.here','We stitched the names of the old stops along the hem.'),
  phrase('post.cloth.away','The tarp is a little too big. There is room under it for two benches now.'))
const night=request(520,'cook',[{stew:1},{soup:1,bread:1},{beans:1,water:1},{cookedfish:1}],
  phrase('post.night.name','One long table'),
  phrase('post.night.call','We put two doors on trestles and found eleven chairs. Send supper or carry the last invitations. There is a place for you at the end.'),
  phrase('post.night.here','The ladle came back scraped clean. For once the night shift got the first helping.'),
  phrase('post.night.away','The last guests arrived carrying more chairs. The benches had to go outside.'))

const firstWeek=[water,bread,care,seed,power,cloth,night]
const crossing=[
  request(190,'craft',[{wood:2,thread:1},{scrap:2},{markerLamp:1}],
    phrase('post.sound.name','Soundings'),
    phrase('post.sound.call','Mina has found the ferry slip under the reeds. We need a way to mark the channel. Or take her depth readings to the boatyard.'),
    phrase('post.sound.here','You can read the high water mark from the top of the bank.'),
    phrase('post.sound.away','The boatbuilder turned the sheet sideways. There is a second channel.')),
  request(255,'care',[{soap:1},{bandage:1,cloth:1},{salve:1}],
    phrase('post.oldhand.name','The old hand'),
    phrase('post.oldhand.call','Our one engineer caught his thumb in a hatch. Help the nurse dress it or ask his old apprentice to come home.'),
    phrase('post.oldhand.here','He let the nurse finish the dressing, then taught her to tie a bowline.'),
    phrase('post.oldhand.away','The apprentice was already halfway here. She brought the missing socket.')),
  request(330,'forage',[{worms:2},{driedfish:1},{line:1},{greens:2}],
    phrase('post.basket.name','Four baskets'),
    phrase('post.basket.call','The morning crew need a meal. There are fish under the pontoons and greens in the shallows. The far bank offered to send a basket if we need it.'),
    phrase('post.basket.here','Three baskets for the galley. The fourth went up to the clinic.'),
    phrase('post.basket.away','The basket was too big for the rack. It rode in the front seat.')),
  request(390,'craft',[{wire:2},{scrap:1,tape:1},{parts:1}],
    phrase('post.bell.name','Three knocks'),
    phrase('post.bell.call','The wheelhouse bell has lost its tongue. Send what you can to rig a signal or take our knock code upriver.'),
    phrase('post.bell.here','One long ring. A pause. Three short rings from the far bank.'),
    phrase('post.bell.away','The lock keeper drummed the answer on his tea tin.')),
  request(445,'cook',[{trailcakes:1},{orchard:1},{crackers:1,water:1},{relish:1}],
    phrase('post.lunch.name','Dry lunch'),
    phrase('post.lunch.call','The test crossing is at dawn. We need a lunch that keeps without power, or word to the kitchen on the far side.'),
    phrase('post.lunch.here','Mina wrapped the lunch in a copy of the old timetable.'),
    phrase('post.lunch.away','The kettle will be on when they land.')),
  request(535,'craft',[{markerLamp:1},{cell:1,wire:1},{tape:1,cloth:2}],
    phrase('post.port.name','A light to port'),
    phrase('post.port.call','The new slip is hard to see in mist. Help mark its edge or send a tracing of the landing to the watch.'),
    phrase('post.port.here','A strip of light floats just above its reflection. You could steer by it.'),
    phrase('post.port.away','The watch has copied the tracing on the inside of the window.')),
  request(650,'craft',[{fuel:1},{wood:3},{thread:2,cloth:1}],
    phrase('post.hawser.name','Cast off'),
    phrase('post.hawser.call','The engine turns. We can still use a reserve can, a pair of oars or a patch for the sail. Otherwise take the first passenger list across.'),
    phrase('post.hawser.here','They cast off on the hour. The bicycle was first on and last off.'),
    phrase('post.hawser.away','Eleven names out. Twelve back. Someone’s sister had been waiting for months.'))
]
const air=[
  request(285,'craft',[{wire:1,scrap:2},{parts:1},{workLight:1}],
    phrase('post.booth.name','Above the bakery'),
    phrase('post.booth.call','The flour loft is becoming a tiny radio studio. Send fittings, a light, or its measurements to the workshop.'),
    phrase('post.booth.here','The red bulb came on while the baker was singing. Everyone applauded downstairs.'),
    phrase('post.booth.away','The bench just fit up the stairs with both legs off.')),
  request(345,'forage',[{seed:2},{potato:2,compost:1},{herbs:2},{carrot:2}],
    phrase('post.ledger.name','Garden hour'),
    phrase('post.ledger.call','We want the first programme to be about gardens. Bring a sample from the beds or take our list of questions to the growers.'),
    phrase('post.ledger.here','The gardener described each leaf so well that a listener drew one.'),
    phrase('post.ledger.away','The growers sent a bag of letters, one for each week of spring.')),
  request(415,'care',[{bandage:2},{kit:1},{soap:1,cloth:1}],
    phrase('post.visit.name','House calls'),
    phrase('post.visit.call','A retired nurse has offered to read the weekly clinic dates. Stock her bag for the round or deliver the visits sheet.'),
    phrase('post.visit.here','She found room in the bag for a second pair of spectacles.'),
    phrase('post.visit.away','Every address has a name beside it, down to the last cottage.')),
  request(490,'craft',[{thread:1,rag:2},{cloth:3},{tape:2}],
    phrase('post.echo.name','The echo'),
    phrase('post.echo.call','Every word comes back twice off the loft walls. Send soft material for the ceiling or get advice from the old projectionist.'),
    phrase('post.echo.here','The echo is gone. You can still hear the oven door.'),
    phrase('post.echo.away','He drew a plan for hanging the old flour sacks like curtains.')),
  request(560,'cook',[{stew:1},{porridge:1},{bread:1,cheese:1},{roast:1}],
    phrase('post.recipe.name','Recipes from home'),
    phrase('post.recipe.call','The cook is collecting old family recipes. Bring a dish to the kitchen or take a handwritten copy for a listener who missed the show.'),
    phrase('post.recipe.here','They asked the cook for exact quantities. “About that much,” she told the microphone.'),
    phrase('post.recipe.away','The copy came back with a fingerprint in butter where the salt should go.')),
  request(630,'craft',[{cell:1,wire:2},{powerStation:1},{parts:1,scrap:1}],
    phrase('post.noise.name','A quiet line'),
    phrase('post.noise.call','The transmitter hums every time the ovens start. We can wire a separate supply or send our log to the relay crew.'),
    phrase('post.noise.here','For the first time we could hear the clock in the empty room.'),
    phrase('post.noise.away','The crew sent back a diagram with one small circle around the fault.')),
  request(760,'craft',[{markerLamp:1,cell:1},{wood:3,wire:1},{cloth:2,thread:2}],
    phrase('post.roll.name','The roll call'),
    phrase('post.roll.call','Tonight every stop reads a name on air. Help us light the booths, raise the signs, stitch a banner or take the last name down the line.'),
    phrase('post.roll.here','Everyone squeezed into the loft. The baker kept the last place for you.'),
    phrase('post.roll.away','A child read the last name. A voice on the other bank answered.'))
]
const circuits=[firstWeek,crossing,air]
const headings=[
  phrase('post.card.supply','The high street'),
  phrase('post.card.ferry','The ferry'),
  phrase('post.card.loft','Voices on air')
]
export const stages=firstWeek.length
export const signedRun=stages*circuits.length
export const cashLimit=12
export const stock=[
  ['cloth',1,0],['matches',1,0],['water',2,0],['beans',2,0],['bandage',2,0],
  ['seed',2,3],['wood',1,3],['cell',3,3],['fuel',4,7],['kit',6,7],
  ['line',3,7],['service',7,14],['book',8,14],['pack',10,21],['powerStation',12,21]
]

export const cardTitle=n=>headings[Math.floor(n/stages)%headings.length]
export function dispatch(n){
  return circuits[Math.floor(n/stages)%circuits.length][n%stages]
}

export function signedLetter(road,relief,index=0){
  if(index%circuits.length===2){
    if(relief>=4)return phrase('post.air.late','We read the names on the watch sheets first. You stayed with us on the quiet nights. This is what those nights made possible.')
    if(road>=5)return phrase('post.air.far','The first list went out folded in your pocket. Tonight those same names crossed the district in a breath. They saved yours for the last line.')
    if(road>=3)return phrase('post.air.both','One voice from the road. One from the loft. We know them both as yours. For tonight at least, every house in the district can hear its neighbours.')
    return phrase('post.air.home','The light in the loft is visible from the ferry. The voice over the water thanked the hands that built this place. We all turned to look at you.')
  }
  if(index%circuits.length===1){
    if(relief>=4)return phrase('post.ferry.late','Someone had to sit up and mind the tide marks. Now the ferry runs twice a day. Take the first seat tomorrow.')
    if(road>=5)return phrase('post.ferry.far','Whoever named the first boat has a sense of humour. They painted POSTAGE PAID across her stern.')
    if(road>=3)return phrase('post.ferry.both','Mina keeps two sets of keys on one brass ring. One opens the workshop. The other starts the boat. There is a spare ring for you.')
    return phrase('post.ferry.home','On the far bank a girl asked who built the ferry. The crew unfolded seven slips of paper and pointed to the signature on each one.')
  }
  if(relief>=4)return phrase('post.end.late','We saved every slip, even when the post was quiet. Those are the dates in red, when a pair of hands made the difference.')
  if(road>=5)return phrase('post.end.road','The road book has a list of places. Below each name someone has written how to get there in the dark. Your handwriting runs right down the margin.')
  if(road>=3)return phrase('post.end.both','Two hooks beside the door. One for the keys, one for the satchel. Nobody bothers asking which you’ll need tomorrow.')
  return phrase('post.end.home','The sign outside used to say Supplies. Someone has painted the word Home on the other side, where you can see it from your chair.')
}
