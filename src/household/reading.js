import {phrase} from '../message-format.js'
import {esc} from '../icons.js'
import {searchedWardrobe} from './packing.js'

// The three arrangements are quiet domestic use, packed for a journey,
// and work left in haste. These belong to the fixed effects in the niche,
// so taking the last shirt can never invalidate a scrap of handwriting.
const readings={
  textiles:[
    ()=>phrase('household.textiles.edge','Seven attempts at a border in one small hoop. On the last turn the corners finally meet.'),
    ()=>phrase('household.textiles.cuffs','A note wound round the spool reads “Enough for both cuffs if he stops growing.”'),
    ()=>phrase('household.textiles.needle','A length of thread trails from the hoop. Six more stitches would have closed the diamond.')
  ],
  photography:[
    ()=>phrase('household.photography.dusk','The light went before the last exposure. Someone pegged up the black square anyway.'),
    ()=>phrase('household.photography.post','Two copies of the same sunset, each with a different address pencilled on the back.'),
    ()=>phrase('household.photography.dark','A dark frame ends the strip. The lab envelope says “Leave one for the road.”')
  ],
  ceramics:[
    ()=>phrase('household.ceramics.blue','The glaze tests are numbered up to forty. Beside that last blue is a tiny tick.'),
    ()=>phrase('household.ceramics.wrap','Under each little pot is a circle of paper with its weight and the price of posting it.'),
    ()=>phrase('household.ceramics.heat','A thumbprint under the glaze. Someone lifted the last pot before the clay had set.')
  ],
  reading:[
    ()=>phrase('household.reading.loop','The spines are numbered. The return date inside each book is the birthday of the next reader.'),
    ()=>phrase('household.reading.place','One ribbon marks the page where the journey starts. Another knot marks where to come home.'),
    ()=>phrase('household.reading.loan','Three borrowers in the last column all promised to bring the same book back on Monday.')
  ],
  writing:[
    ()=>phrase('household.writing.pen','A stub of a pen, worn smooth on both sides. The last sheet is a lesson in writing left-handed.'),
    ()=>phrase('household.writing.copy','Each letter in the bundle has a second copy. Only the first copy ever mentions the fare.'),
    ()=>phrase('household.writing.ink','“I leave in the morning” is crossed out three times. The last line is an ink blot.')
  ],
  study:[
    ()=>phrase('household.study.steps','The beads climb like steps. The teacher scratched a tiny door at the top of the frame.'),
    ()=>phrase('household.study.miles','The tally on the frame adds up the legs of a journey. Someone has counted the walk to the stop.'),
    ()=>phrase('household.study.bell','Four rows of beads, four different sums. Under the frame, “Finish when the bell rings again.”')
  ],
  travel:[
    ()=>phrase('household.travel.trial','The little case has a label for every stop on the line. All the labels are drawn by hand.'),
    ()=>phrase('household.travel.repair','A new handle on a case of old tickets. One corner has a tiny plaque for a hundred crossings.'),
    ()=>phrase('household.travel.address','The label has been turned inside out. The new address is just “Ask for me at the pier.”')
  ],
  garden:[
    ()=>phrase('household.garden.twin','The pots are labelled “With music” and “Without”. Both plants are leaning the same way.'),
    ()=>phrase('household.garden.gift','Each pot bears the name of a neighbour and, underneath, a reminder to return the saucer.'),
    ()=>phrase('household.garden.water','On a plant label, “Water on Friday.” The same hand has squeezed in “Or when you can.”')
  ],
  music:[
    ()=>phrase('household.music.practice','Two thumbprints have polished the metronome. One is much smaller than the other.'),
    ()=>phrase('household.music.clock','On the metronome case, a list of pupils and the time it takes to walk to each door.'),
    ()=>phrase('household.music.pause','The weight is jammed with a folded lesson slip. Someone wanted a little quiet.')
  ],
  records:[
    ()=>phrase('household.records.floor','A dance step is drawn on the inner sleeve. One set of feet keeps starting on the wrong side.'),
    ()=>phrase('household.records.side','Someone labelled the two sides of this record “Before the move” and “First night there”.'),
    ()=>phrase('household.records.gap','The sleeve is addressed and stamped. The record only made it halfway in.')
  ],
  repair:[
    ()=>phrase('household.repair.clock','The clockmaker filed every tooth by hand. The date of the repair is cut into the smallest one.'),
    ()=>phrase('household.repair.hour','A clock with the hands taken off for travel. The maker scratched the right time into the case.'),
    ()=>phrase('household.repair.promise','The little wheels still mesh. A repair slip tied to the frame promises “Ready by noon.”')
  ],
  graphics:[
    ()=>phrase('household.graphics.press','The printer circled the offset colours on the proof and wrote “Keep this mistake.”'),
    ()=>phrase('household.graphics.batch','A batch number on the print, then a row of shop names. The last copy was for this room.'),
    ()=>phrase('household.graphics.wet','Three colours laid down too quickly. The back of the proof has a second print in reverse.')
  ],
  gaming:[
    ()=>phrase('household.gaming.dinner','Under the little board is a rule in two hands. Whoever loses has to make dinner.'),
    ()=>phrase('household.gaming.replay','Each piece has a square marked on its base so the game can continue at the other end.'),
    ()=>phrase('household.gaming.move','Four pieces left on a travelling board. The next move is tucked under the rim, face down.')
  ],
  entertaining:[
    ()=>phrase('household.entertaining.moon','The little theatre has a working moon. A thumbprint on the back shows who moved it.'),
    ()=>phrase('household.entertaining.tour','A row of house numbers is painted behind the stage. A whole theatre tour on one street.'),
    ()=>phrase('household.entertaining.curtain','A paper actor waits under a painted moon. The cue on the back says “Run when they clap.”')
  ],
  cooking:[
    ()=>phrase('household.cooking.cards','The first recipe card is for a pie. The next three are letters arguing about the crust.'),
    ()=>phrase('household.cooking.small','Every recipe in the tin has been worked out again for one small pan.'),
    ()=>phrase('household.cooking.rise','The last card says “Leave to rise until we get back.” A streak of flour hides the date.')
  ],
  collecting:[
    ()=>phrase('household.collecting.hull','A model boat named after this street. Its little flag is cut from an old school tie.'),
    ()=>phrase('household.collecting.hold','A list of things to take is rolled inside the little hull. First on the list is the boat.'),
    ()=>phrase('household.collecting.sail','The model has a fresh sail. A pencilled line on the stand marks the depth of a kitchen sink.')
  ]
}

export function pressReading(g,f){
  const plan=searchedWardrobe(g,f)
  if(!plan)return ''
  const line=readings[plan.activity]?.[plan.phase]
  if(!line)return ''
  return '<p class="note" dir="auto">'+esc(line())+'</p>'
}
