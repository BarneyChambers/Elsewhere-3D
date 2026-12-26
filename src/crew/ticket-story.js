// The three replies from First light grow into one journey. These pages
// travel in the companion's book, so a full pack can still take a message.
export const requests=[
  {
    driver:'Nell',title:'The fourth dipper',
    request:'Nell puts a count beside your breakfast bowl. Three dippers in the water cart, four households on the sheet. Will you pass the last name on?',
    lamp:'“I saw their name in the light at {place}. I nearly drove straight past it.”',
    radio:'“I had a fourth voice on the line at {place}. I couldn’t get a word in edgeways.”',
    late:'“Good job I called. That was when the fourth family answered.”',
    ride:'At {place} you give the name to the morning shift. On the back of the ticket somebody has traced a dipper and drawn a very long handle.',
    local:'The fourth family answers from {place}. They live at the top of the steps. A child has been carrying the water up in a teacup.',
    reply:'“Four dippers in the cart this morning. One marked in cups, all the way up the side.”'
  },
  {
    driver:'Lev',title:'A blue running stitch',
    request:'Lev has been folding a list of blanket marks into smaller and smaller squares. The last quilt has a blue running stitch and no name. Will you ask who stitched it?',
    lamp:'“I shook it out at {place}. You could see the blue thread from the far side of the road.”',
    radio:'“The call from {place} broke up just as somebody started to spell a name.”',
    late:'“While we waited for an answer I had time to look under the hem.”',
    ride:'At {place} a woman sketches the rest of the pattern on your ticket. Her sister sewed the blue line round both their beds so they could find each other in a strange room.',
    local:'A reply comes in at {place}. “Count the stitches.” You run your nail down the list. The last few are a child’s first attempts, wide as a thumb.',
    reply:'“We found the other quilt. I’ve pulled the cots together so the blue lines meet.”'
  },
  {
    driver:'Kit',title:'One place left',
    request:'Kit takes the breakfast rota off the wall. Someone has scrubbed the same name out of every morning shift. Will you find out who’s been setting the table?',
    lamp:'“A cup was waiting by the lamp at {place}. Somebody beat me there.”',
    radio:'“When you called at {place}, I heard a spoon tapping the side of a pan.”',
    late:'“I still had the set open after I called. Somebody asked how I took my tea.”',
    ride:'You pass the rota along at {place}. It comes back signed by the first passenger of the day. He has been laying the table on his way to work.',
    local:'At {place} a sleepy voice cuts in. The night watch has been getting up ten minutes early to give the cook a turn at being served.',
    reply:'“I sat down this morning. They’d saved me the bit of toast with the bubble in it.”'
  }
]

// Give each profession its own way of remembering a journey. The last
// completed service stays distinct from a regroup or an atlas move.
export const ticketVoices={
  hiker:{
    watch:'I made a ring round {place} in the walk book. That’s where you’ll find me when you come back.',
    back:'There you are. I can rub the ring off {place} now. We’re two on the path again.',
    rescued:'You stopped for me again. I keep having to change my mind about who’s bringing up the rear.',
    gift:'I put the {item} right at the top. Leave it there till we stop. You’ll remember which pocket.',
    ride:'First trip in the book. The {service} got us to {stop}, and we both stepped off. I like counting in twos.',
    change:'I draw a little step between one service and the next. That’s the {service} to {stop} on a fresh line.',
    familiar:'I left a gap beside {stop} for the walk back. Thought we might be here again.',
    late:'I heard {driver} call. I kept my thumb on the last turn till I knew they were through.',
    favour:'Give me a minute with the walk book. I can mark a closer crossing if the ground is clear.',
    help:'A shorter walk for us. The cart still gets its marker.',
    issue:'I told {driver} we’d take one name at a time. Here’s a clean page for the answer.',
    waiting:'We still owe {driver} an answer. I’ll keep the page open here.',
    arrive:'I’ve got the stamp from {stop}. Let’s get clear of the platform and find a place to pass the word.',
    listening:'Bring the set to {place}. I’ll count the gaps between calls on my fingers.',
    ready:'I’ve kept a line free for you on {driver}’s page. Write big. I want them to see both our names.',
    rideEnd:'There’s a little hole in the corner of the ticket. I can tie it to the walk book. Proof we got to {place} together.',
    localEnd:'For once I didn’t have to count heads. I knew every voice that came back to us at {place}.',
    tomorrow:'I usually start a page with the ones we’re missing. This morning I started with two names and a tick.'
  },
  fisherman:{
    watch:'I’ll keep a watch at {place}. I can wait for a tide. I can wait for you.',
    back:'There’s a spare knot in the cord for every watch I stood at {place}. You can help me undo them.',
    rescued:'That’s another time you’ve hauled me out. I’m running out of cord to keep the tally.',
    gift:'I wrapped the {item} twice. You can put a wet coat on top of it now.',
    ride:'The {service} to {stop}. First line in the tally for a long time with nothing in the cargo column but us.',
    change:'One of us boards first and the other counts the bags. We did all right on the {service} to {stop}.',
    familiar:'I know {stop}. There’s an old line for it in the tally. I’ve drawn the return run beside it.',
    late:'{driver} broke the quiet. I’d sooner hear the call than sit counting the minutes.',
    favour:'Let me take the second call. Three taps on the casing. The driver will hear them and the street won’t.',
    help:'I’ve got the second signal. You keep the set steady.',
    issue:'I’ve copied the message from {driver} onto the dry side of the tally.',
    waiting:'I’ll stand this watch. The slip for {driver} is safe in my sleeve.',
    arrive:'One stamp from {stop}. I’m going to want both hands free to pass this on. Find us a patch of dry ground.',
    listening:'I’ve got a loop of cord round the set. At {place}, let me take the weight while you listen.',
    ready:'I used to put a cross beside each load. This one’s for {driver}. I’m going to write out my whole name.',
    rideEnd:'That’s the last entry for {place}. I used to leave the book on the quay. I’ll keep this one.',
    localEnd:'I knew the answer was coming. You could hear somebody taking a breath on the line at {place}.',
    tomorrow:'I woke up before the bell and lay there listening to the first cups being put out.'
  },
  'female-mechanic':{
    watch:'I can wait at {place}. I’ve got a pocket full of screws that need sorting.',
    back:'I sorted the screws at {place} three times. Kept an ear out for your step the whole time.',
    rescued:'Another dressing. You know just where to leave a gap so I can bend my thumb.',
    gift:'The {item} is in the pack. I’ve turned the sharp ends of the tools away from it.',
    ride:'I’ve written the {service} to {stop} on the back of my old depot pass. First entry in my own hand.',
    change:'I put the {service} to {stop} in the next box on the pass. Still room for one more.',
    familiar:'Back at {stop}. I know where that one goes on the timetable without looking.',
    late:'I heard {driver} key the set. Kept listening for the sound of a wheel coming off.',
    favour:'I can brace the aerial against your knee. Crouch and hold still. It’ll give you a wider sweep.',
    help:'The brace is on. Put one knee down and keep still for the wider arc.',
    issue:'I’ve clipped the message from {driver} to my old pass. Don’t let me put it through the wash.',
    waiting:'I’ll take a look at the set while I wait. The message from {driver} is under the clip.',
    arrive:'Still got the ticket from {stop}. Let’s find a quiet spot away from the moving parts.',
    listening:'Rest the set on my tool roll at {place}. I’ll stop it rattling while you listen.',
    ready:'I kept a stub of pencil in the clip for this. You spell {driver}, I’ll do the date.',
    rideEnd:'They punched the ticket at {place}. I’ve lined it up with the hole in my old pass. Fits perfectly.',
    localEnd:'I took my thumb off the contact at {place} and the set stayed on. You fixed it just by holding it steady.',
    tomorrow:'Kit says I can take the morning off. I’m going to eat my breakfast while it’s hot for a change.'
  }
}

export const ticketRules={seconds:8,radius:5,noise:36,angle:40,saving:10}
export const ticketEndings={
  ride:{title:'Two tickets home',skill:'drive',points:6},
  local:{title:'The street answers',skill:'care',points:6}
}
export const returnTicket={unlock:'firstLight',rules:ticketRules,requests,voices:ticketVoices,endings:ticketEndings}
