import {phrase} from '../message-format.js'

// Either sign may be read first. The envelope in the tin carries the
// conclusion, even if the walker found it by following just one bearing.
// Only opening a tin advances the serial. Returning an unused slip is free.
const page=(title,red,blue,letter)=>({title,red,blue,letter})
export const pages=[
  page(phrase('box.one','No fixed address'),
    phrase('box.one.red','A scrap from a sorting desk. “For Elsie, wherever she is planting trees this week.”'),
    phrase('box.one.blue','Seven forwarding addresses in the same careful hand. Every one has been crossed out.'),
    phrase('box.one.note','Dear Elsie, I’ve started a post for people whose houses move. I’ll leave a tin on every walk. If you find one, put your mark in the book. Love, Kit.')),
  page(phrase('box.two','The pear stamp'),
    phrase('box.two.red','An order for one rubber stamp, cut in the shape of a pear with a bite out of it.'),
    phrase('box.two.blue','A brown thumbprint smells faintly of linseed oil. Someone has tried the stamp on an apple skin.'),
    phrase('box.two.note','Kit, I found your first tin on Tuesday. I’m using the pear from our old kitchen tiles. Look beside the day and you’ll know it was me. E.')),
  page(phrase('box.three','Two colours'),
    phrase('box.three.red','A smear of red paint. “A triangle for the way out. A point to push you along.”'),
    phrase('box.three.blue','A jar lid has left a blue ring on the page. “A circle always comes back round.”'),
    phrase('box.three.note','Elsie, the children have taken over the sign painting. They say we’re to leave room for answers in the old tins. I’ve been back twice already.')),
  page(phrase('box.four','The spare bunk'),
    phrase('box.four.red','A list of names from the shelter. The last line is blank except for a little pear.'),
    phrase('box.four.blue','A ticket for a single bunk, good for one night. A dozen dates have been written over each other.'),
    phrase('box.four.note','Kit, I sleep wherever the last sack of saplings comes off the cart. Give my bed to the next person through the door. Let them write home from it.')),
  page(phrase('box.five','Inside the lining'),
    phrase('box.five.red','An old canvas bag pattern. A pocket is drawn inside a pocket, with a button only a small hand could reach.'),
    phrase('box.five.blue','A handful of loose address labels, all written in pencil. Some of the names are still learning to stand upright.'),
    phrase('box.five.note','Elsie, one of the children unpicked the lining while I slept. There were forty letters inside, each one addressed to somebody’s missing dog.')),
  page(phrase('box.six','A short lead'),
    phrase('box.six.red','A narrow strip of leather, punched twice. A dog’s brass nameplate reads POSTMAN.'),
    phrase('box.six.blue','Half a biscuit was wrapped in a page of directions. A row of muddy tracks ends right at the fold.'),
    phrase('box.six.note','Kit, I’ve met your new assistant. He follows the post and knows which doors to scratch. I put the answers in the first two tins.')),
  page(phrase('box.seven','The orchard plan'),
    phrase('box.seven.red','Nine pencil circles. There is just enough space between them for a walking path.'),
    phrase('box.seven.blue','A sketch of a sapling with a little tin hung from the fork. “Move up one branch every autumn.”'),
    phrase('box.seven.note','Elsie, if we plant a tree for every stop we can find our way back when the paint wears off. I’ve saved a space in the middle for a bench.')),
  page(phrase('box.eight','The long way round'),
    phrase('box.eight.red','A wooden ruler marked in handspans. Two sets of initials share the last notch.'),
    phrase('box.eight.blue','The back of a timetable. Every departure is marked WALK. Someone has drawn a dog asleep under a seat.'),
    phrase('box.eight.note','Kit, I walked the whole line yesterday. At every stop there was someone waiting with a spade. Make the bench longer.')),
  page(phrase('box.nine','Room for one more'),
    phrase('box.nine.red','A fresh pear print, almost hidden under a second, smaller one. The bite is on the opposite side.'),
    phrase('box.nine.blue','Two tea rings and the outline of a chipped saucer. A third ring touches the edge of the page.'),
    phrase('box.nine.note','Dear walker, we met at the bench this morning. We’ve put the kettle on and left the book open for the next hand. Please sign wherever there’s room. Elsie and Kit.'))
]

export const replies=[
  {stock:'trailcakes',skill:'cook',
    note:phrase('box.reply.one','The first reply is a recipe for oatcakes, folded into the shape of a pear. Under the last fold is a small red triangle.')},
  {stock:'kit',skill:'care',
    note:phrase('box.reply.two','Forty little envelopes are tied to a dog collar. Every answer is signed with a paw print. Two children have added their new address.')},
  {stock:'lantern',skill:'craft',
    note:phrase('box.reply.three','Someone has cut a tenth circle in the back of the bench. From here the light of the last post fits exactly inside it.')}
]

export function closing(pages){
  const gifts=pages.filter(p=>p.choice==='leave').length
  if(gifts>=6)return phrase('box.closing.gift','The keepers’ bench · You kept the tins stocked. A new walker has carved your initials on the lid of the supply chest.')
  if(gifts>=3)return phrase('box.closing.mix','The round trip · Halfway along the bench two walkers are swapping supplies. They know you by the things you carried and the things you left.')
  return phrase('box.closing.take','The long crossing · The stock you carried kept the walking post moving. There are nine fresh marks on the route board.')
}

// Never print the same margin twice in one journal, even on a week-long
// crossing in the same forest. Later slips refer back to real addresses
// in this survivor's book, in the order the walker chose.
export function localHistory(list,index,margin){
  const current=list[index],earlier=list.slice(0,index).filter(page=>page.kind===current.kind)
  if(!earlier.length)return margin
  const here=current.name,then=earlier.at(-1).name,first=earlier[0].name
  switch(earlier.length){
    case 1:return phrase('box.echo1','The other half of the page from {then} has turned up at {here}. Both halves have matching pinholes at the corners.',{then,here})
    case 2:return phrase('box.echo2','The post at {here} weighs the letters on a kitchen scale. The parcel from {then} weighed exactly one apple.',{then,here})
    case 3:return phrase('box.echo3','A keeper from {first} left a brass key here. A child has drawn a door around it and added a little window.',{first})
    case 4:return phrase('box.echo4','At {here} the addresses are stitched into the lining of a glove. A thread the colour of rust marks the way back to {then}.',{here,then})
    case 5:return phrase('box.echo5','A rhyme from {then} takes three verses to tell you where to put down the bag. Somebody here has added a fourth verse about picking it up.',{then})
    case 6:return phrase('box.echo6','Someone sketched the tin at {first} from memory. It has grown a chimney and a blue front door.',{first})
    case 7:return phrase('box.echo7','A list of repairs made at {here} ends with one borrowed hinge. There is a pencilled promise to return it to {then} on the next round.',{here,then})
    default:return phrase('box.echo8','The post got all the way from {first} to {here} on foot. Inside the lid someone has traced the soles of nine different boots.',{first,here})
  }
}
