import {esc} from './icons.js'

// The game, the no-script launch sheet and the wiki share customer wording.
// IDs are local anchors. Keep each limitation attached to a reviewed version.
export const helpTopics=[
  {id:'launch',title:'Start an offline game',
    intro:'Solo play works without an account or a connection. Keep **Elsewhere 3D.html** in a regular folder with **Start here.html**. Extract both files first if they arrived in an archive.',
    steps:[
      'Open **Elsewhere 3D.html** in a current desktop browser with JavaScript and hardware acceleration. Wait for the main menu. Use a regular browser profile to keep local progress.',
      'Choose **New game → Exploration** for a first walk without infected or lethal needs. Keep the suggested **World seed or Elsewhere link** or enter **Halcyon**. A seed repeats the landscape. Your starting point can change.',
      'Choose **Start game**. Wait while streets and scenery load. If asked to choose a starting point, pick **Start here** or **Try another street**.',
      'With the default US keys, use **W A S D** to move, the arrow keys to look and **E** to interact. **M** opens the local map. Use **Escape** to close it, then **Escape** again to pause.'
    ],note:'To carry on later, choose **Save and quit**. Wait for the main menu. Use **Continue** for the last survivor or **Saved games** to choose a run. A new game with the same seed creates a separate survivor.'},
  {id:'buildings',title:'Visit a building',
    intro:'Choose **Postcards → Buildings** on the main menu. Each location is a real address in a generated world.',
    steps:[
      'Pick a **Building type**. Try **Places of worship** for a chapel or a mosque, **Sport and recreation** for a gymnasium or **Town services** for the shopping mall.',
      'Choose a photograph. Use **Look inside** and **View approach** to compare the room with the street.',
      'Select **Visit building** to start a separate Exploration save. Walk to the entrance and press **E** with the default controls.'
    ],note:'The underground bunker visit starts below the railway. Follow the civil defence signs to reach the station.'},
  {id:'places',title:'Read coordinates and share a view',
    intro:'A world seed is a name. Preserve its case, spaces and accents. A link records the exact numbers behind the rounded labels.',
    steps:[
      'Measure from the starting city. **X** increases east and **Y** increases south. At **X −40 m Y 120 m** you are 40 metres west and 120 metres south. **ALT** is metres above sea level.',
      'Copy a location in **Journal → Team** or use **Map → Copy view**. Paste it into **New game → World seed or Elsewhere link**. Keep the whole code, including any minus signs. Your friend needs a matching game version.',
      'Read the world clock in 24-hour time. At **00:00** a new day begins. A checkpoint uses the date and time on your device, in year-month-day order with seconds.'
    ],note:'A view shares its seed, camera, time and weather. Saved games keep your survivor and supplies. Only share a seed you are willing to reveal.'},
  {id:'nightfall',title:'Survive the night',
    intro:'In **Survival**, the timer below the compass counts down in minutes and seconds of play. Listen for bells at one minute and ten seconds. At sunset the timer switches to **Dawn in**.',
    steps:[
      'To try a short start, choose **New game → Nightfall**. You have 75 seconds to get inside **16 Crowood Place** before the bell draws infected to the street. This creates a separate survivor.',
      'Press **E** to open the door. Once inside, turn to face the open door itself and press **E** to shut it. Aim at the closed door and choose **Tab → Door boards → Place**, then press **E**.',
      'Turn towards a clear patch of floor. Press **Shift + F** to preview the watch lantern and **E** to place it. The green circle covers **24 metres** on this floor. A lit campfire covers **8 metres** outdoors.',
      'No lantern left? Press **Shift + F** on foot to see the recipe. You need one battery, one wire and one scrap metal. Choose **Find** beside a missing ingredient to look for supplies nearby.',
      'Keep quiet and step away from the windows. Streets can fill with ten times as many infected at night. They hear farther and the fastest can outrun you. At dawn, break sight to shake off any pursuers.'
    ],note:'Lights stop new spawns. Infected already nearby can still walk in. Use the map to check the lit area and board any broken ground-floor windows.'},
  {id:'loot',title:'Find a chef’s uniform and compare loot chances',
    intro:'Start in **Tab → Find items**. Search for **chef outfit** and select the jacket. Check the matching outfit to see which pieces you already carry.',
    steps:[
      'For a clean set, check staff drawers in a restaurant kitchen or bakery. Open **Search chances** and set **At least** to the quantity you need. Compare one fresh search with three at different places of the same type.',
      'For clothes you saw on an infected chef, press **Tab** beside the body. Try **Wear set** to take the matching clothes together. You can also take just the toque, jacket, work pants or clogs.',
      'Use **E** to search the body. Open **Pocket odds** to see what else a chef can carry. Select a pocket item for **Who carries this?** in the guide. The job affects pocket contents. Clothing comes from the outfit you saw.',
      'Choose **Nearby sources → Mark on map** for a place to try. Search in person to see what remains.'
    ],note:'Looking at the odds does not roll the contents. Searching the same drawer again shows what you left behind. Forage skill can improve ordinary searches. It does not improve the odds of a clean uniform.'},
  {id:'fitting',title:'Try on a find or a full outfit in 3D',
    intro:'Select **3D** on a piece in your backpack, the search window or **Find items**. You can try a look before you collect anything.',
    steps:[
      'Choose **Try on** to see the garment on your survivor. Select a fabric if there is more than one. **Now** shows what you are wearing from the same angle.',
      'Drag to rotate. Use the mouse wheel or the zoom buttons to see the print. A backpack starts facing away so you can see the straps and pockets.',
      'Choose **Full set** when offered. **Here** shows actual pieces left together. Pick another matching outfit to see an example and use **Track outfit** to add it to your shopping list.',
      'Check the change in warmth, rain and bite protection, pocket space and weight. Read any warning before you swap. Press **Escape** to go back.'
    ],note:'Trying on a piece leaves your clothes and supplies alone. Choose **Equip** or **Wear set** after leaving the preview to change your gear.'},
  {id:'sewing',title:'Sew, dye or unpick clothes',
    intro:'Open **B → Sewing**. Search by garment, body part or material. **Ready** shows what you can make where you stand.',
    steps:[
      'Choose **Hand** for portable work or **Machine** for a project that needs a sewing table or workbench. Look in homes, tailor shops and workshops. Select **Find** beside a missing ingredient.',
      'Choose **Finishes** for dyes and transfers. In **Tab**, select a suitable garment and choose **Dye or print**. Pick one copy and preview a colour, a pattern or both on your survivor.',
      'Check whether the chosen copy is worn. **Apply to one** spends the supplies and replaces its old finish. **Undo preview** clears your choices before you commit.',
      'Use **Unpick** on an eligible spare to see which materials you will get back. Check the fabric first. **Unpick one** permanently takes apart that copy.'
    ],note:'Different prints can share a stack. Choose the fabric you want before you wear, drop or store a piece. Unpicking leaves the one you are wearing in place.'},
  {id:'shopping',title:'Plan a supply run before sunset',
    intro:'Use **Tab → Find items → List**. Track an item or outfit from the guide, or a recipe from crafting. The list subtracts what you already carry.',
    steps:[
      'In Survival with infected, open **Night kit** inside the house you want to defend. Check the door, windows, light and supplies **Through dawn**. Choose **Track shortages**.',
      'Choose **Supply run** for up to three stops. **Wider search** weighs quantities and search chances against the walk. **Short walk** favours nearby stops. Mark one on the map.',
      'For advertised stock open **Shop route** when available. Check the total and mark a shop. Bring coins and leave room for the order. Prices and stock can change at midnight.',
      'At a search site, choose **List** in **Vicinity** and press **F** for **Take needed**. Check your route again when you leave.'
    ],note:'A list does not reserve supplies. A marked search site is a lead. Only the counter offers show a price and quantity you can buy.'},
  {id:'preserving',title:'Use older food first and preserve a harvest',
    intro:'Select a stack in **Tab** to check its dates. Portions collected at different times can share one stack and still spoil separately.',
    steps:[
      'Open **B → Cooking → Use first** to see recipes for the ingredients that will spoil soonest. **One short** shows dishes within reach. **Balance diet** helps fill gaps.',
      'Choose **Preserve** to find food that keeps without cooling. Take two apples, sugar and a **Stoneware jar** to a lit fire or canteen hob to make **Apple butter**.',
      'Eat the apple butter to recover the jar. For a lighter load, turn two plums into **Prunes**. Pack water alongside dried food.'
    ],note:'Eating, cooking, selling or moving part of a stack uses the oldest portions first. Back up your survivor before changing versions. Use the current build to open a save that contains mixed dates.'},
  {id:'encounters',title:'Raid a house or steal a getaway car',
    intro:'In **Survival**, armed groups have taken over some homes. The occasional driver comes through with a horde close behind. To try either encounter now, choose **New game → Raider house** or **Getaway**. Pick your survivor and choose **Start game**.',
    steps:[
      'Watch for **KEEP OUT**. When a guard spots you, back away until the crew stands down. You have 5½ seconds. Hit one of them and the warning ends immediately.',
      'Call out with **Q** or throw a **Noise lure** with **Shift + G**. Watch the door from cover. Both scouts and infected can come looking for the sound.',
      'Press **C** to crouch and keep your torch off. Hold **Z** to move slowly. If the amber eye starts to fill, get behind a wall before the guard recognises you.',
      'Watch the windows and the side streets. One raider can circle round while another fires. Break sight with smoke or masonry and move quietly away from the spot where they last saw you.',
      'A close shotgun hit can take off a limb. A wounded guard can limp after you or fire with the other hand.',
      'Use **Search** on a fallen raider. You can take the weapon they carried, ammunition and supplies. Look for a medic if you need serum.',
      'Two blasts of a horn warn of a getaway. Stay clear of the bonnet. When the hazard lights flash, get beside the driver’s door and use **Interact or board** to pull them out and take the wheel. The default key is **E**.',
      'A shot through the windscreen can hit the driver. Let the car roll to a stop before approaching. The horde keeps coming even if the driver dies.'
    ],note:'Keep infected enabled for a chase. Exploration has quiet streets. Parked cars are still available.'},
  {id:'boats',title:'Take a boat to sea',
    intro:'Choose **New game → Exploration → Start a sea trial** to leave Claymoor in a Reed Skiff. This starts a separate trip. You can also find boats during ordinary journeys.',
    steps:[
      'At a marina, fishing spot or pier, open **M** and choose **Find a boat nearby**. Approach the marked landing and face the boat. A swimmer can use the stern ladder. Press **E** to board. In a shared room, a passenger can join a stopped boat with a free seat.',
      'Use **W** for power, **S** to slow and reverse, and **A** or **D** to steer. Hold **Z** in a harbour. Watch the clearance under the keel. The speed display uses knots. Press **V** to switch views or hold **C** to look back.',
      'Hold **Space** to brake. At rest, press **E** to step out. The game looks for dry land before putting you in the water. For fuel or a battery use **R**. Use a repair kit with **Shift + R**. Service requires supplies in Survival.',
      'Press **Shift + V** at the helm or open **Journal → Boats** on foot. In the **Boat Yard**, roll a design or paste an **EW1** code and select **Load**. Choose **New sea trial** to try it in open water.',
      'In solo Exploration, **Launch here** places a boat within reach of a clear bank or a swimmer. **Swap at rest** replaces a stopped trial boat. A boat discovered in the world stays where you left it.'
    ],note:'These are the default keys. The controls guide shows your current bindings. In a shared room the pilot steers and each person controls their own view. If the pilot leaves, everyone disembarks. Board the stopped boat first to take over.'},
  {id:'controls',title:'Change the keys or play without mouse capture',
    intro:'Open **Settings** from the main menu or Pause. **Tab** moves to the next control, **Shift + Tab** goes back, **Enter** activates a button and **Escape** closes the current screen.',
    steps:[
      'Turn off **Capture mouse** for drag controls. The arrow keys can also turn the camera. The launch button in **Start here.html** keeps capture off for that visit.',
      'If the browser blocks audio, choose **Retry sound** in Settings. Choose **Sound captions** to read warnings even when muted.',
      'Choose **Keyboard controls**. Select **Keyboard labels** to match the printed keys. Type **Move forward** into **Find a control**.',
      'Choose the current key to replace it or **+ Add** to keep it and add a second key. Press your new key. **Escape** cancels. If it conflicts, choose a different key or **Swap keys** when offered.',
      'Choose **Done** in the editor and **Done** in Settings. Open **Field guide → Controls** to find your current keys by activity. Use **Reset** on one action or **Reset all keys** in the keyboard editor to restore defaults.'
    ],note:'Settings and key changes stay in this browser when storage is available. Set them again in a new profile. **Menu text size**, **HUD size**, **High contrast**, **Camera movement**, **Flash effects** and **Sound captions** are in Settings.'},
  {id:'backup',title:'Back up a survivor',
    intro:'A local save belongs to this browser profile and the address or file you opened. Export before moving the game, changing browsers, clearing site data or updating.',
    steps:[
      'In a solo run, press **Escape** to pause. Check the save message. **Saved on this device** confirms a local checkpoint.',
      'Choose **Export save**. From the main menu you can also open **Saved games** and use the **Export** button beside a survivor.',
      'Check your downloads for **Elsewhere-3D-backup-** followed by the UTC date, time and a short survivor code. Keep the JSON file with the matching game. Leave the backup unchanged.'
    ],note:'An export contains the seed, position, notes, inventory and progress. Treat it as private. **Copy view** shares a location and camera settings only. A screenshot, a link or a seed cannot restore your survivor.'},
  {id:'restore',title:'Restore a backup',
    intro:'Use the game build you kept with the backup. The file opens as a separate survivor, so existing saves stay in place.',
    steps:[
      'At the main menu, open **Saved games → Load file** and choose the downloaded JSON backup.',
      'At **Import survivor**, check the world, town and day. Choose **Open as a copy** to continue that survivor. **Explore world only** starts a new character without the saved progress.',
      'Check the location and your backpack. Pause and choose **Save and quit**. Reopen **Saved games** and confirm that the copy appears before relying on it.'
    ],note:'If the game offers only a world, reports a damaged file or rejects a different version, cancel. Keep the original file, use the matching build and try an earlier backup.'},
  {id:'missing',title:'Find a missing local save',
    intro:'An empty list can mean the game is looking in a different browser storage area.',
    steps:[
      'Keep the original files and browser data. Reopen the original browser and profile on the original device. Return to the exact local file path or site address, including its port.',
      'Look in **Saved games**. If you find the survivor, export it there. Open the game in the new location and follow **Restore a backup**.',
      'If the old location is gone, search your downloads or backups for **Elsewhere-3D-backup**. Older exports may be called **Elsewhere-3D-backup.json**. Use **Load file** from the new location.'
    ],note:'After the old browser data and every exported copy are gone, the game cannot reconstruct the survivor. Private windows can discard storage on close. A multiplayer host keeps its own records.'},
  {id:'graphics',title:'Reduce graphics load or recover a blank world',
    intro:'If movement stutters or the game is slow to draw, make these changes before starting a run.',
    steps:[
      'Open **Settings**. Turn on **Adaptive resolution** and **Adaptive effects**. If frames stay slow, the game can reduce distant detail and reflections. The **Performance display** marks a temporary graphics level with **(auto)**. For a fixed lower level, choose **Performance** under **Graphics**.',
      'For a steadier view, set **Camera movement** and **Flash effects** to **Reduced**. These choices also work from Pause.',
      'If you see **Restoring graphics**, wait for the game to resume. If the problem continues, check **Settings → Browser & diagnostics**. Save a backup before leaving whenever the menus are available.'
    ],note:'The world needs WebGL 2, enough graphics capacity and local workers. Enable hardware acceleration or try another current desktop browser. When the menu still opens, **Saved games** can export an existing survivor even if a world cannot start.'},
  {id:'problems',title:'Get help and check a save failure',
    intro:'Use **Field guide** on the main menu or in Pause. Search **Actions, items, settings and game modes**. If your character is trapped, use **Pause → Stuck?** to check for a nearby safe move.',
    steps:[
      'If you see **Progress not saved**, choose **Export save** and confirm the download. Make space or allow storage for this site and try **Retry save**. **Leave without saving** discards unconfirmed progress.',
      'Open **Settings → Browser & diagnostics**. Choose the closest issue. Review the report, including any optional seed or frame data, before choosing **Save report**.',
      'Keep the report with the build shown here. If you contact support, describe the last action, what you expected and what happened. Share only the details you choose.'
    ],note:'Saving a report downloads it locally. It does not contact anyone. For a private multiplayer world, ask its host about access, persistence and return links.'}
]

export const limitations={
  '0.2.0':{
    reviewed:'2026-12-18',
    issues:[
      {topic:'missing',name:'Local saves can disappear from view',
        text:'Changing the profile, address or file location can hide a checkpoint. Return to the original location and export there.'},
      {topic:'restore',name:'Changed map or survivor already open',
        text:'A different map can move buildings and roads. A separate local copy can omit an old trail pack. Close the other tab or return to the original build to keep the original run intact.'},
      {topic:'backup',name:'Backup size and browser limits',
        text:'An exported file must fit 8 MiB. Large saves need browser compression and the expanded limit is 32 MiB. Export early, keep previous backups and check that the latest download opens.'},
      {topic:'graphics',name:'Graphics and local workers',
        text:'Reduced detail still needs WebGL 2. A browser that blocks world workers cannot start the 3D world. Check the browser report before moving the game.'},
      {topic:'problems',name:'Multiplayer requires its host',
        text:'The offline file supports solo play. A private shared session needs a reachable host. A solo export cannot replace the host’s world records or restore room access.'}
    ]
  }
}

export const helpHeading='Start here, backups and troubleshooting'
export const helpVersion=Object.keys(limitations).at(-1)
export const helpCopy=text=>esc(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')

export function topicBody(topic){
  return '<p>'+helpCopy(topic.intro)+'</p><ol>'+topic.steps.map(step=>'<li>'+helpCopy(step)+'</li>').join('')+'</ol>'+
    '<p class="note">'+helpCopy(topic.note)+'</p>'
}

export function issueBody(version,links=false){
  const notes=Object.hasOwn(limitations,version)&&limitations[version]
  if(!notes)return '<p>Use the notes supplied with this game version.</p>'
  return '<p>Reviewed <time datetime="'+notes.reviewed+'">'+notes.reviewed+'</time> for Elsewhere 3D '+esc(version)+'.</p><dl>'+
    notes.issues.map(issue=>{
      const topic=playerHelpTopic(issue.topic)
      const next=links?' <a href="#'+topic.id+'">'+esc(topic.title)+'</a>':''
      return '<dt>'+esc(issue.name)+'</dt><dd>'+esc(issue.text)+next+'</dd>'
    }).join('')+'</dl>'
}

export const playerHelpTopic=id=>helpTopics.find(t=>t.id===id)
export function helpPanel(release=globalThis.GAME_FILES?.release){
  const version=release?.version||helpVersion
  return '<details class="dataGuide" id="playerHelp"><summary>'+esc(helpHeading)+'</summary>'+
    helpTopics.map(t=>'<details id="help-'+t.id+'"><summary>'+esc(t.title)+'</summary>'+topicBody(t)+'</details>').join('')+
    '<details id="help-issues"><summary>Known limitations · '+esc(version)+'</summary>'+issueBody(version)+
    (release?.label?'<p class="note">'+esc(release.label)+'</p>':'')+'</details></details>'
}
