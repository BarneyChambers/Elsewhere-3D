import {phrase} from '../message-format.js'

// Notes left by different hands on the back of the house order. Each
// refers to food actually on that city's menu, never to a promised find.
const notes={
  en:()=>phrase('baker.pinwheel','“Keep the end pinwheel for Dad. He likes the burnt bit.” The pencil has gone right through the paper.'),
  fr:()=>phrase('baker.twist','Three floury fingerprints mark the turns of a cheese twist. Someone has added a fourth in mustard.'),
  de:()=>phrase('baker.rye','“Leave the rye crust thick on the left. That’s where you hold it on a bike.”'),
  es:()=>phrase('baker.toast','“Rub the tomato right to the corners.” The corner of the card is orange, too.'),
  sv:()=>phrase('baker.dill','A little arch of dill is drawn over each egg. Seven mornings of the week, seven different arches.'),
  ja:()=>phrase('baker.nori','There’s a paper pattern for cutting the nori. Next to it, a child has drawn a coat for a cracker.'),
  zh:()=>phrase('baker.onion','Beside the spring onion spiral someone has written “fifteen turns” and then “sixteen if it’s raining”.'),
  hi:()=>phrase('baker.ghee','A cook has folded the corner of the order again and again to show the layers of a paratha.'),
  ar:()=>phrase('baker.sesame','“Put the cracked biscuits underneath. The sesame crumbs are the best bit.”'),
  bn:()=>phrase('baker.tea','Two tea stains overlap on the order. In the little space between them someone has pencilled a boat.'),
  pt:()=>phrase('baker.cod','“Dry the cod on the blue cloth.” A square of blue check is pinned under the instruction.'),
  id:()=>phrase('baker.soy','A brown stroke of sweet soy runs up the order. Someone has given it a tail and two enormous eyes.'),
  ur:()=>phrase('baker.cardamom','“Tap the pods with the back of the spoon.” There’s a tiny spoon-shaped dent in the counter.'),
  ru:()=>phrase('baker.buns','“Pinch the mushroom buns twice.” A sketch shows how to tell them apart by touch, inside a paper bag.'),
  tr:()=>phrase('baker.apple','There’s a tulip-shaped stain by the apple tea. Beneath it a pencil line reads “This one goes to Mum.”'),
  it:()=>phrase('baker.lemon','The order has a thin yellow border. A baker has practised drawing one unbroken curl of lemon peel.')
}

export function bakerNote(room){
  return notes[room.marketRegion]?.()??phrase('baker.teaTin','The cook kept a tea stain on the card. Someone has drawn a handle on the ring.')
}
