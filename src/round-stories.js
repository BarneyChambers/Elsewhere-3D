// The sheet in the lost pack is the first half of a local night round.
// The stops are independent. Reading either tells you what to look for
// without assuming you have already found the other.
export const lastRound={
  unlock:'lostPack',seconds:30,radius:6,pulse:10,noise:46,
  cargo:{beans:1,water:1},reserve:{radio:'cell',relief:'bandage'},
  voices:{
    hiker:{
      meet:'I used to count everyone back in at the trail gate. My notebook is still in the pack at {home}. Spare some water?',
      guiding:'Look for {home}. I marked the walk back on the last page.',
      waiting:'I’ll keep this spot in sight. We still have to get to {home}.',
      down:'My leg won’t hold me. Bind it before we try the next stretch.',
      hurt:'We should stop and dress this cut before we walk on.',
      recovered:'You got me back on my feet. This time I’ll take the last place in line.',
      travel:'I’m adding {town} to the walk book. I keep a count at every stop.',
      settled:'There are two sets of boot prints on this sheet. The night guides went out to check the shelter. Nobody signed them back in.',
      search:'The guides left a pair of pencil marks wherever they rested. The last two are missing from the book.',
      choice:'Both guides got through. We can call the route in, or carry a meal to the next walking party.',
      radio:'Two names crossed off my missing list. I heard them both answer on 88.4.',
      relief:'The walkers ate every bean. They sent back fresh dressings from the shelter.'
    },
    fisherman:{
      meet:'I worked the night boats. My tally book went ashore in a pack at {home}. Could I have a drink?',
      guiding:'My pack is at {home}. Look for the blue cord on the handle.',
      waiting:'I’ll stand watch here. Don’t go back to {home} without me.',
      down:'Give me a bandage. I can tie it off if you hold the end.',
      hurt:'This sleeve is soaked through. Have we a clean dressing?',
      recovered:'You hauled me up like a wet net. I owe you a quieter crossing.',
      travel:'First thing I do in {town} is check the clock. The night crew keeps different hours.',
      settled:'I found a landing slip tucked in the book. The last shore crew signed for two crates and never signed them back.',
      search:'Check both delivery marks. One tally tells us what went out, the other tells us who got it.',
      choice:'It went inland to the night shelter. We can hail the shore crew or send a meal back with them.',
      radio:'The night crew answered on 88.4. Three short calls, just like old times.',
      relief:'The empty tin came back with bandages tucked under the lid. I’ll keep them dry.'
    },
    'female-mechanic':{
      meet:'When the depot went dark I took my tools to {home}. I need that pack. Have you got water?',
      guiding:'Head for {home}. I can pick out that tool roll in the dark.',
      waiting:'I’ll wait here. We’ll get the tools from {home} when you’re ready.',
      down:'Hand me a bandage. I can’t even put weight on this foot.',
      hurt:'I can still work the radio if you wrap my hand.',
      recovered:'Good knot on that dressing. I can turn a spanner again.',
      travel:'I used to read the timetable on every break. I remember seeing {town} on it.',
      settled:'There’s a carbon copy in the tool roll. The last bus went out after the power failed. Its driver never clocked off.',
      search:'I know that driver’s mark. Two little squares, like a pair of headlights. Look for them on both slips.',
      choice:'The driver took everyone to the shelter. Shall we put that on the air or send a meal for the return run?',
      radio:'That was our driver on 88.4. I’d know that rattle in the background anywhere.',
      relief:'The driver left a few bandages in the empty lunchbox. That’s a fair swap for a hot meal.'
    }
  },
  notes:{
    home:['A folded list at {place} has two fresh marks beside the last departure.',
      'Under the mat at {place}, a shelter receipt carries the same two marks. Everyone arrived.'],
    business:['The back of a receipt at {place} shows two marks and a departure after closing.',
      'A delivery stub at {place} records a safe arrival at the shelter. Both marks are legible.'],
    works:['Two marks on a shift card at {place} show the night crew leaving with a full load.',
      'An oily dispatch sheet at {place} has been signed twice. The whole load reached the shelter.'],
    civic:['The night register at {place} shows a late departure. Two marks have been pressed into the paper.',
      'A shelter roll at {place} has two marks beside the words “all accounted for”.'],
    street:['Two chalk marks on the kerb at {place} point away from the night stop.',
      'A pencil rubbing from {place} shows two chalk marks and a message. The shelter took everyone in.'],
    trail:['Two cuts on a trail stake at {place} mark the way out after dark.',
      'A waxed note at {place} has two cuts in its edge. The last party made the shelter.']
  }
}
