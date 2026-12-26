// The plan, the reason for a separation, a remembered place and the
// decision at the end each have their own line. A player may arrive by a
// completely different route. Never describe how the player walked it.
export const meetingRules={range:88,pace:2.86,reach:3,history:2}
export const campChoices={
  hiker:['bedroll','fire','stash','collector','light'],
  fisherman:['collector','stash','bedroll','light','fire'],
  'female-mechanic':['light','stash','fire','collector','bedroll']
}
export const meetVoices={
  hiker:{
    half:'I’ve put a small ring round {place}. I’ll come in from my end. Pick your own way round.',
    camp:'{place}. I’d know our camp in the dark by the bit of ground we left clear.',
    before:'I haven’t got the walk book back yet. Good to know we can find each other without it.',
    moving:'I’ve still got {place} down for the end of this walk. Shall we go on from here instead?',
    paused:'I’m staying on this side. We can try another way, or I can follow your lead.',
    watch:'I put my thumb on the page at {origin}. Left it there for so long the print came off.',
    station:'I stayed where we agreed. I could have written a whole new walk in the margin.',
    distance:'There’s a point where a coat becomes a speck. I lost you a little before that.',
    gate:'A gate on a map used to mean a way in. I’ve put a question mark by that one.',
    stairs:'I count landings out loud. Useful when you can hear someone but can’t see which floor they’re on.',
    water:'I took the water seriously. The blue line in this book has never once told me how deep it is.',
    blocked:'A walk looks so tidy on a page. I had to put my pencil down and have another look.',
    post:'{place}. I was still working out how to ask a stranger for water.',
    pack:'{place}. That’s where we got this book back. The pages still curl at the corners.',
    round:'{place}. There’s a little square here from our last round. I’m glad we checked.',
    lamp:'{place}. I marked the crossing with a yellow dot the day we put that lamp out.',
    radio:'{place}. The needle kept twitching as we lined up the radio here.',
    ticket:'{place}. I shut the book on the ticket here. Makes a good bookmark.',
    again:'{place}. The old ring’s still there under the new one.',
    walk:'I’ve rubbed out the ring at {place}. Two sets of prints from here.',
    hold:'{place} gets a double ring. That means I stay put until you ask me to move.'
  },
  fisherman:{
    half:'{place}. I can pick that out from my side. Meet me there and we’ll count heads.',
    camp:'{place}. It’s easier to find each other when there’s something of ours to look for.',
    before:'We can still look for my pack. First I wanted to be sure you’d made it.',
    moving:'I was making for {place}. Shall we tie up here instead?',
    paused:'Holding here. Give me a clear run or take me along with you.',
    watch:'I had one knot left in the cord at {origin}. I was saving that one for you.',
    station:'I’ve counted enough departures for one shift. Good to have someone coming back.',
    distance:'You got so far ahead I caught myself looking for a wake.',
    gate:'A shut gate changes the whole unloading order. First thing is to get the hands back together.',
    stairs:'Different decks, same patch of sky. I kept hearing feet and getting the count wrong.',
    water:'I used to tell the new hands you can be a good swimmer and still take the long way.',
    blocked:'On the quay we stopped the line when we couldn’t see the next pair of hands. Same thing here.',
    post:'{place}. You gave me water here before you knew whether I’d be any use.',
    pack:'{place}. I got the tally back here. Even the blue cord was still in the pocket.',
    round:'{place}. I know that name. We checked it off on the last round.',
    lamp:'{place}. We set out a lamp here, like a little harbour light.',
    radio:'{place}. I remember waiting for the driver to answer our signal.',
    ticket:'{place}. This was the end of the message run. I kept the slip.',
    again:'{place}. I know this berth. We’ve counted ourselves back in here before.',
    walk:'Two hands leaving {place}. I’ll take the end you can’t see.',
    hold:'I’ll keep watch at {place}. One knot for you, one for me.'
  },
  'female-mechanic':{
    half:'Let’s make {place} our changeover. I’ll get myself there. Don’t double back for me.',
    camp:'{place}. I remember where we set the kit down. I’ll meet you beside it.',
    before:'I’d rather have you back than a whole van full of tools. We can still look for the roll.',
    moving:'Next stop was {place}. We can change over here if you like.',
    paused:'I’ve stopped short. Let’s check the route before we try that again.',
    watch:'I sorted the screws by length at {origin}. Then by thread. Then by length again.',
    station:'I knew you might have to go without me. Still caught myself looking for your face on every arrival.',
    distance:'At the depot we had a mirror for the blind spot. Out here we’ll have to stop and look back.',
    gate:'I could hear the latch in my head. Best leave it alone until we’re on the same side.',
    stairs:'For a minute I was looking for the number on the lift. Old habit. I used to service those.',
    water:'You know what river grit does to a good bearing? I kept the tool roll up under my chin.',
    blocked:'I stopped trying to make a bad fit work. Wish I’d learnt that sooner at the depot.',
    post:'{place}. I was standing here with empty hands and a mouth too dry to ask.',
    pack:'{place}. I still count the spanners when we come past. Haven’t lost one since we found the roll.',
    round:'{place}. We checked this one on the last round. I remember the name fitting the box exactly.',
    lamp:'{place}. We put a lamp out here. I remember checking the foot for a wobble.',
    radio:'{place}. This is where we lined up a driver by radio. I can almost hear the carrier.',
    ticket:'{place}. We signed the slip here. Two straight edges and a very crooked signature.',
    again:'{place}. Looks like we’ve got ourselves a regular changeover.',
    walk:'I’ve crossed {place} off the duty sheet. Lead on. I’ll watch the back.',
    hold:'Put me down for the watch at {place}. I’ll keep an eye out for you.'
  }
}

export const crewMeeting={unlock:'lostPack',rules:meetingRules,campChoices,voices:meetVoices}
