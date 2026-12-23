// A print is a pocket item, not an order to produce loot. Its owner left
// two possible notes. At first pickup the game copies one to the journal.
// Each note has a title, text and the two supplies the owner put aside.
const print=(name,value,note,...stories)=>({name,value,note,stories})
export const papers={
  boxStub:print('Cinema ticket stub',2,'Row G, seat 12. A tiny moon is punched through the date.',
    ['Hold my seat','I’m going ahead to check on the projector. I left your drink and the chocolate where you always wait for me.','soda','chocolate'],
    ['The second feature','We kept the last reel running until everyone from the back row had gone. Two unopened bottles were left for the cleaners.','water','juice']),
  playbill:print('Theatre programme',3,'A folded cast list. Someone has crossed out the understudy.',
    ['Another curtain call','The hem of the red dress parted halfway through the waltz. Use the little tin I left with your spare material.','sewing','cloth'],
    ['Standing in','Your name is in the programme tonight. Wear my scarf if the draught is still coming through the wings. The tea is yours too.','scarf','tea']),
  gigPass:print('Jazz club wristband',3,'A numbered strip of blue foil with a trumpet stamped on the clasp.',
    ['One more chorus','We taped the whole set. You can hear the little radio picking up the storm during the piano solo. Keep both.','cassette','radio'],
    ['Six in the morning','The last bus left before we got the piano onto the pavement. Coffee and something sweet for whoever comes to help.','coffee','pastry']),
  prizeStrip:print('Arcade prize tickets',2,'A long concertina of red tickets, still joined at the corners.',
    ['High score','The machine gave me enough for the bear. I left the spare change and the last can of pop for you.','coins','soda'],
    ['Tilting the table','Dad says the loose leg ruined his game. He has left a roll of tape and his best spanner for the morning.','tape','wrench']),
  photoSlip:print('Photo collection slip',2,'The blue carbon copy of an order for twelve glossy prints.',
    ['Double exposure','There are two skies and a little dog floating in the second one. I saved the slides and the camera for you.','slides','camera'],
    ['Rain at the finish','Dry the lens with the soft cloth. Last time we used a sleeve it took a week to get rid of the grease.','lens','cloth']),
  libraryCard:print('Library loan card',2,'Return dates in violet ink stop halfway down the card.',
    ['Renewed twice','Someone left a private diary inside the field manual. I put both aside in case the owner came back.','book','diary'],
    ['Repairs trolley','The children wore a hole in the map of the sea. There is tape in the parcel and thread for the binding.','tape','thread']),
  galleryGuide:print('Exhibition guide',3,'A cream foldout with a hand-coloured plan of the galleries.',
    ['Study in blue','All the blue paintings left in the first van. The slides and a postcard are the only record of that room.','slides','postcard'],
    ['Packing day','Please take down the cracked frame before the next storm. I left gloves and a length of wire to tie the shutters.','gloves','wire']),
  setList:print('Handwritten set list',3,'Chord changes underlined in green pencil. The last song is a request.',
    ['The encore','We never learned the middle eight. Take the tape and the little book home and see if you can work it out.','cassette','book'],
    ['Sound check','Bring the spare lead and a fresh cell. The microphone went quiet before we got to the second verse.','wire','cell']),
  boardingPass:print('Petrel boarding pass',3,'A pale blue flight coupon with a seat above the wing.',
    ['Cloud level','They weighed my bag twice. I had to leave the field glasses and compass behind. Would you collect them on the way home?','binoculars','compass'],
    ['No luggage in the aisle','A piece of parachute silk and a little bag were left behind after the last tour. The owner drew a bird on the label.','silk','satchel']),
  waybill:print('Freight waybill',2,'Three copies stapled to a route sheet. One delivery has no signature.',
    ['Bay six','The address washed off the box. I put it with an unopened roll of tape for the person doing returns.','parcel','tape'],
    ['The spare pair','My hands were too cold to turn the latch. I left dry gloves and a heat pouch for the next shift.','gloves','heatPouch']),
  ferryStub:print('Ferry crossing stub',2,'Two bicycles and a foot passenger, paid in full.',
    ['The first crossing','The wind came round just after dawn. I left the line and the spare compass ashore for the next boat.','line','compass'],
    ['A day late','We slept on the quay. If the fog holds, there is still water and a packet of crackers at the address below.','water','crackers']),
  coachPass:print('Coach ticket',2,'The destination has faded. Someone drew the long way round in pen.',
    ['All stops','Take the atlas and the travel drops. It takes half a day to get through the hills on this route.','roadbook','travelDrops'],
    ['Lost property','A satchel was handed in after the school run. There was a red apple inside. We left them together.','satchel','apple']),
  tillRoll:print('Itemised receipt',1,'The ink is almost gone except for a circle around the change due.',
    ['Short change','You left before I could give you the change. I put the coins and your forgotten bottle in a bag.','coins','water'],
    ['Closing time','Your loaf is wrapped and ready. I added a second bag of sugar because the bottom of the first one split.','bread','sugar']),
  parcelSlip:print('Missed delivery card',2,'A bent red card. The courier tried the door twice.',
    ['Left with a neighbour','Nobody answered the bell. The parcel is safe with me. I left your letter with it in case the post is late again.','parcel','letter'],
    ['Return to sender','Three towns and still no forwarding address. The bag and the roll of tape are yours to take.','postbag','tape']),
  baggageTag:print('Baggage claim tag',2,'A loop of cotton string still clings to the reinforced eyelet.',
    ['Two brass buckles','I recognised the rucksack by the way you mended the straps. I put your compass in the front pocket.','ruck','compass'],
    ['Matching numbers','The coat and the wool scarf belong together. Please ask for the number before you hand them over.','coat','scarf']),
  shiftSheet:print('Nursing rota',2,'Names and hours written in blue. The night column is crowded.',
    ['Quiet rounds','Please take the pocket warmer and the folded blanket before you go. The windows at the far end no longer shut.','heatPouch','foilSheet'],
    ['Change of shift','One tin and a strip of plasters left in reserve. Write down what you take so the next shift knows.','firstbox','plasters']),
  rxSlip:print('Pharmacy collection slip',2,'The pharmacist has stapled a numbered green tab to a paper sleeve.',
    ['Collected by hand','The delivery bicycle is missing a wheel. I left the rolls of gauze and a sealed packet of salts for collection.','gauze','tonic'],
    ['Third drawer down','There is a small tin of salve beside the soap. I wrapped them separately this time.','salve','soap']),
  dentalCard:print('Dental appointment card',2,'A neat gold tooth above a pencilled appointment for next spring.',
    ['After the move','I kept a box of gloves and the last of the gauze when we emptied the surgery. Have you somewhere dry for them?','gloves','gauze'],
    ['Sunday opening','I heard the waiting room was full before seven. Pick up the cold pack and drinking water on your way in.','coldPack','water']),
  petCard:print('Veterinary record',2,'Small paw prints cross the measurements of a very large dog.',
    ['Found by the bridge','He still answers to Pip. I found his old blanket in the shed and left a roll of bandage with the clean cloth.','bandage','cloth'],
    ['Last pen on the left','The latch came off in my hand again. I set aside thick gloves and a coil of wire for the repair.','gloves','wire']),
  eyeChart:print('Pocket eye chart',2,'Five rows of shrinking symbols. A number is circled on the reverse.',
    ['Down to the last line','I made out every bird on the far roof. I have put away the field glasses and the soft cloth for you to try.','binoculars','cloth'],
    ['Broken arm','A loop of wire saved the frame for one more day. The rest is with the tape at the address below.','wire','tape']),
  trailMap:print('Ridge trail map',3,'The exposed stretch of the path is marked in orange.',
    ['Before the summit','Leave the heavy bags below the tree line. There is a compass and a packet of trail cakes waiting for you.','compass','trailcakes'],
    ['Red mist','The fog came down before I could make the top. I left the last dry matches and a foil blanket in the valley.','matches','foilSheet']),
  weatherCard:print('Station weather chart',3,'A paper strip from a barograph. The last trace drops sharply.',
    ['Pressure falling','Somebody will have to sit up all night for the next report. Take the radio and the spare cell.','radio','cell'],
    ['Cold front','We tied down the mast before the sleet arrived. There is a pair of gloves and an extra coil of wire for you.','gloves','wire']),
  starChart:print('Star wheel',4,'Two pinned discs of indigo card. Turn one to line up the horizon.',
    ['Out of the glare','Carry the field glasses past the last streetlight. I marked a double star in the notebook for you.','binoculars','diary'],
    ['Long exposure','The camera was still pointing north in the morning. I packed it with the last set of slides.','camera','slides']),
  fuelSlip:print('Petrol receipt',2,'A pump number in red and the mileage in an unfamiliar hand.',
    ['Running on fumes','You might just make the next stop if you collect the can. I tucked a road atlas under the handle.','fuel','roadbook'],
    ['The long diversion','The little van is making that noise again. I put a repair kit and a pair of gloves aside.','service','gloves']),
  repairOrder:print('Garage job sheet',2,'A carbon copy stained with oil. The mechanic checked every box but one.',
    ['Ready on Friday','You can tighten the mirror yourself. There is a wrench and a small box of spare parts in your name.','wrench','parts'],
    ['Intermittent fault','It only goes dark on a left turn. I saved some wire and a new fuse in case it happens again.','wire','fuse']),
  tyreTag:print('Cycle repair tag',2,'A long yellow label with a diagram of the front wheel.',
    ['First ride','The bell was the last thing we fitted. Your old one and the little roll of tools are waiting for you.','bell','toolroll'],
    ['Through the hedge','Most of the scratches will wash off. Bring the gloves and the roll of tape before you try the way back.','gloves','tape']),
  laundrySlip:print('Laundry docket',1,'The service number matches a tiny fabric loop stapled to one end.',
    ['Two odd socks','I promise I put them both in. I left the rest of your washing and an extra bar of soap.','cloth','soap'],
    ['Cold wash only','I found your scarf under the folding table. I am leaving the spool of blue thread too.','scarf','thread']),
  patternBook:print('Dressmaker’s pattern',3,'Tissue paper with a dotted cutting line and a pin through the corner.',
    ['Half a yard','It was enough for the pocket in the end. Take the last of the linen and the matching thread.','linen','thread'],
    ['With room to grow','I have let down both sleeves. The tin of needles is packed with a clean piece of fabric for the collar.','sewing','cloth']),
  danceCard:print('Dance rehearsal card',2,'Tiny pairs of footprints turn in a circle around the floor plan.',
    ['To the left','We marked the first eight steps on the floor in tape. The rest of the roll is with your shoes.','tape','trainers'],
    ['Last rehearsal','If your ankle is still sore, sit this one out. I left your support and water at the usual place.','ankleWrap','water']),
  boutCard:print('Ringside scorecard',2,'The points are tied. The box for the last round is empty.',
    ['Red corner','I wrapped the spare finger tape inside the towel. Bring the whole bundle round before the bell.','fingerTape','cloth'],
    ['Between rounds','The old coach sent a fresh wrap and a cold pack. He says the best seat in the house is still his stool.','wrap','coldPack']),
  swimPass:print('Pool season pass',2,'A blue waterproof pass with a fraying elastic band.',
    ['Before the early shift','They drained the pool while we were asleep. Someone left your soap and towel with the caretaker.','soap','cloth'],
    ['At the deep end','We kept the lost property until Friday. A pair of trainers and an empty drinking bottle are all that is left.','trainers','empty']),
  seedList:print('Seed merchant’s list',2,'A pressed leaf marks the page of late varieties.',
    ['One more bed','The ground at the back is thawing at last. I set aside a packet of seeds and a small bag of compost.','seed','compost'],
    ['Two short rows','The children have named the radishes already. I left the seeds and gloves for you.','radishSeeds','gloves']),
  powerPermit:print('Electrical work permit',2,'A red isolation stamp and two initials in pencil.',
    ['Someone is still here','We saw a little lamp in the window across the street. Leave the spare cell and fuse for them.','cell','fuse'],
    ['On the late shift','The box of parts went missing when we changed vans. There is a spare box with some insulating tape.','parts','tape']),
  flourOrder:print('Mill delivery note',2,'A floury thumbprint on the weight column. Two sacks are marked short.',
    ['Six small loaves','Keep the oven warm. I have put flour and yeast aside in case the early delivery misses us again.','flour','yeast'],
    ['A new grind','They have changed the stones. Bring the oats and a little bag of sugar so we can try them in the morning.','oats','sugar']),
  tideTable:print('Pocket tide table',3,'Low water has been circled for the next three mornings.',
    ['Under the pier','He caught five before the sun came up. There is still a coil of line and a tin of bait if you get there in time.','line','worms'],
    ['Landing in the dark','We salted the last catch. Take the dried fish and a bottle of water if you have to wait for the tide.','driedfish','water']),
  menuCard:print('Takeaway menu',1,'A soup stain and a pencilled set of opening hours on the back.',
    ['For the runner','The cook noticed you missed lunch again. There is a sandwich and some juice with your name on them.','sandwich','juice'],
    ['First customer','She paid for two breakfasts and asked me to leave one for the next person in. Coffee and a bun are waiting.','coffee','pastry'])
}

export function registerPapers(item){
  for(const [id,{name,value,note}] of Object.entries(papers)){
    item(id,name,'Finds',.02,'book',{value,note,action:'Read',printed:true})
  }
}

// Keep these texts independent of fixed addresses. Each reference points to
// a real, as-yet unsearched shelf in this world, or stays a personal note.
export const paperStories={
  ...Object.fromEntries(Object.entries(papers).map(([id,p])=>[id,p.stories])),
  letter:[
    ['A parcel for Kit','The morning shift ends at six. I have left your Sunday coat and something to eat where the conductor used to leave his keys. Don’t wait for me.','coat','bread'],
    ['To the night nurse','The boy is sleeping again. His mother sent back the tin with fresh supplies. I put it up high, out of the reach of small hands.','firstbox','soap'],
    ['Before the first frost','You were right about the draught under the back door. I took the blanket and left the last of the red wool, just as we agreed.','scarf','sewing'],
    ['With the last collection','It runs, if you wind it. The little hand still sticks at noon. It was his, and now I think it should be yours.','watch','coins'],
    ['I left a light on','I cannot get the upstairs light to stay on. The spares are just where you put them last summer. Come round before dark.','cell','fuse'],
    ['Return address','I know you have no wish to travel. Take the small bag anyway. This town has shrunk since the bridges closed.','satchel','compass']
  ],
  slides:[
    ['The mechanic’s day off','A small boy in an enormous cap sits at the wheel of a red estate. His father has left a box of spares under the stairs.','toolbox','gloves'],
    ['Airmail','A silver biplane crosses an empty sky. On the mount, a circle in blue ink marks the address of the girl who made the wings.','silk','sewing'],
    ['Ten seconds late','A bicycle race has just left the frame. Someone has scratched a little arrow into the glass, pointing to a torn finish ribbon.','bell','toolroll'],
    ['Showers at midday','Four faces in the glass of a café window, all looking out at the rain. A thermos sits untouched between them.','flask','coffee'],
    ['Contact sheet','Twelve portraits of the same cat, a scratched self-portrait and one long shadow of the tripod. The envelope names the camera shop.','lens','camera'],
    ['Last delivery','A postman on the step, holding a parcel to his ear. His bag turned up six weeks later. He never did.','parcel','postbag']
  ],
  diary:[
    ['Night inventory','Two bottles, a square of soap and the tin with the blue lid. I left the repair kit there too. We can walk the last mile.','service','water'],
    ['Sunday bake','The oven door fell off again. I carried the flour next door to keep it dry. For now we eat what we can pick.','flour','sugar'],
    ['Seven rolls left','Took a photograph of the empty market today. Hid the camera near the window. I will come back when the stalls open again.','camera','postcard'],
    ['Allotment book','The rain came through the roof last night. Moved the last of the packets up onto a high shelf. They may still take.','seed','compost'],
    ['Test signal','Someone whistled three notes over the static this morning. I packed a receiver and the last good cell for the afternoon watch.','radio','cell'],
    ['Table for two','There is a ring on the wood where your cup used to go. I hid the good coffee. This time it is our turn to keep something nice.','coffee','milk']
  ],
  postcard:[
    ['Two swifts','We counted twenty nests before the bell rang. We put the glasses back before the wardens noticed. Meet me at the same place tomorrow.','binoculars','apple'],
    ['A painted sunset','The sea is the wrong colour on this card. I am sending your perfume separately. I hope it gets there first.','perfume','chocolate'],
    ['The late programme','Recorded your favourite song off the wireless, with the weather forecast at the end. The tape is back on the shelf.','cassette','coins'],
    ['Wish you were here','The kettle is still warm and there is a piece of pie for you in the pantry. Mind the broken step.','pie','lemonade'],
    ['Handwritten directions','If you follow the needle home you will pass the old orchard. Pick up your things on the way. The front door sticks.','compass','pear'],
    ['In the margins','I sketched all the windows from memory. If I got one wrong, will you send another photograph? I left a book in return.','book','bouquet']
  ],
  ticket:[
    ['Last train north','A luggage claim is stapled to the back. One rucksack, canvas, buckles sound. Forwarded to the address below.','ruck','ticket'],
    ['Return fare','Two seats, one passenger. The fare for the empty seat has been left for collection in a brown envelope.','coins','watch'],
    ['Onward by road','A mechanic has written an address under the timetable. Pick up my tools here before you bring the car round.','wrench','scrap'],
    ['Third stop','The conductor has written in blunt pencil. Two parcels of food for the long ride. Nobody came to claim them.','sandwich','juice'],
    ['Transfers','A tiny hand-drawn lantern on the back. Supplies for the crossing have been moved to a new address.','matches','wood']
  ]
}

// Clients already have the printed text. Transfer the actual address,
// dates and status, keeping any older wording that differs from this build.
const stories=new Map()
for(const [item,rows] of Object.entries(paperStories))for(const [title,text] of rows)stories.set(title,{item,text})
export const storyCount=stories.size
export function originalText(n){
  const story=stories.get(n.title)
  if(story?.item===n.item)return story?.text
}
export const sendLetter=n=>n.text===originalText(n)?{...n,text:undefined}:n
export const readLetter=n=>n.text===undefined?{...n,text:originalText(n)}:n
