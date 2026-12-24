# Playing Elsewhere 3D

[Back to the game](../README.md) · [Controls](#controls) · [Survival](#first-expedition) · [Armoury](#armoury) · [Loot](#pockets-and-looting) · [Companions](#travelling-together) · [Saving](#worlds-and-saves)

## Offline first launch

Keep **Start here.html** and **Elsewhere 3D.html** in the same ordinary folder. **Start here.html** works even if the game cannot draw a world. Its launch link keeps mouse capture off. You can also open **Elsewhere 3D.html** directly for solo play.

1. Open **Settings**. On a slower computer enable **Adaptive resolution** and **Adaptive effects**. The FPS display marks temporary changes in detail with **(auto)**. Choose **Graphics → Performance** for the lowest preset. For drag controls, turn off **Capture mouse**. The arrow keys also turn the camera.
2. Under **Keyboard controls**, search **Move forward**. Choose its key or **+ Add** and press a new key. **Escape** cancels a pending change. Return with **Done**.
3. Select **New game → Exploration**. Enter **Halcyon** as the seed or leave it blank. Choose **Start game**. Use **Escape** to pause on the street.
4. Choose **Export save**. Check your downloads for a JSON file starting with **Elsewhere-3D-backup-**. Keep a copy with the game. Use **Save and quit** and wait for the main menu.
5. To restore on another computer, open **Saved games → Load file** and select the backup. At **Import survivor**, check the town and day and choose **Open as a copy**. **Explore world only** starts a new character.

An empty **Saved games** list can mean you used a different profile, site address, port or file location. Reopen the original in the same browser profile and export from there. If the original location is unavailable, use your last download. A seed or view link alone cannot recover the survivor.

Open **Field guide → Start here, backups and troubleshooting** from the menu or Pause for the full steps and dated limitations for your version. The offline wiki has the same topics under **Player help**. For more detail, see [Worlds and saves](#worlds-and-saves) and [Browser checks and diagnostics](#browser-checks-and-diagnostics).

The starts in this guide open on your computer with [the local server running](../README.md#run-locally). For the offline game, open **Postcards** or choose **New game** and paste a location link. Choose a [Postcard](Postcards.md) for a repeatable start or a [metro visit](Underworld.md#play) for a station or bunker.

## Choosing a starting point

For a quiet walk, try **Postcards → Districts**. Pick a region, then choose a street, square or skyline. **Show midnight** lets you preview the same view after dark. **Walk here** starts an independent Exploration save with clear skies. You can change the time and weather from the Exploration controls.

New Survival runs check for a walk from your starting point to the supplies and then to the relay. When the approach is blocked, the game can move the new objective to a connected site. Existing missions keep their positions. A solo start in water, a substantial move from a requested point or an uncertain route offers **Start here**, **Try another street** or **Main menu** before saving. Trying a different street keeps your world, mode, outfit and rules.

## If you are stuck

Pause with **Esc** and choose **Stuck?**. The game first checks for a normal walking route, a door within reach or a safe dismount. With no way out it can offer a short move to clear, loaded ground on the same floor. Read the distance before confirming. The vehicle, its cargo, your supplies, mission and nearby infected stay in place. You receive no healing or protection. In a dedicated world the host repeats the check while the world continues to run.

## Browser checks and diagnostics

Open the game in a current desktop browser. It checks WebGL 2 limits, world workers, decompression and copying game state before starting. Keep hardware acceleration enabled. If graphics or workers are unavailable, use **Saved games** to export a matching survivor. Local files and HTTPS support the checksums needed for backup and import.

**Settings → Browser & diagnostics** shows browser warnings and a report preview. Choose a symptom and inspect the text. The report includes build IDs, browser family, preset and capability status. The world seed and performance readings are optional while playing. **Save report** writes the displayed JSON to your device. Review it before sharing. It contains no saved progress or raw crash logs.

## Readability

In **Settings**, choose **Menu text size** or **HUD size** to enlarge either part of the interface to **125%** or **150%**. The HUD includes prompts, the action bar, your condition and the current objective. Larger menus can scroll. Use **Tab** and **Shift + Tab** to move between controls. The embedded world atlas, street signs, artwork and scenery have their own scale.

**High contrast** puts text on opaque backgrounds and strengthens focus outlines. In the survival gauges, **!** marks a low supply at 50% or less and **!!** marks a critical level at 20% or less. The active action bar slot has a triangle. A diagonal line marks an assigned item that you no longer carry.

## Sound captions

Under **Settings → Sound**, choose **Warnings** for attacks, nearby gunfire, raider search signals, breaking glass, skids, radio signals and other warnings. **Warnings and actions** also includes your shots, reloading, nearby footsteps, doors and equipment. Captions work with sound muted or unavailable. The setting starts **Off**.

Up to three cues appear below the compass. **!** marks an urgent cue. Repeated attacks on the same side have a count. Quieter activity gives way to warnings. **Camera** directions are relative to where you look, **Compass** uses the eight compass points and **Hidden** removes the direction. A cue points to where the sound occurred. It cannot track a silent enemy. A reader can announce new cues as a group. Music, background ambience, your own footfalls and ordinary menu clicks are omitted.

## Motion and flash settings

Open **Settings** from the title or pause menu. **Camera movement** follows the system’s reduced-motion preference, including changes during play. Choose **Reduced** or **Full** to override it on this device. **Flash effects** follows the camera choice until you set it separately.

**Settings → Reset** asks before restoring all device preferences, including graphics, text size, captions, audio and keyboard shortcuts. Choose **Cancel** or press **Escape** to keep your settings. **Reset settings** restores the defaults and leaves saved games intact.

Reduced motion stops menu animations, camera bob, speed zoom and impact shake. The flight camera keeps a level horizon and reports the bank angle in words. Reduced flashes remove lightning flashes, muzzle flashes, explosive glare and the sudden red damage overlay. Indicators and emergency lights stay steady while active. The weather, smoke, damage text, health and low-resource warnings remain visible. Aiming still follows the survivor’s breathing. The world can still move or change in brightness, especially while turning, travelling or changing time of day.

## Using the local map

Press **M** and **Tab** to the local street map. North is up. On the focused map, the arrow keys move the centre by the **Step** distance, **+** and **−** zoom, **Home** returns the centre to you, **Enter** pins the centre and **Delete** clears your waypoint. **Esc** closes the map.

Use **Tab** to reach the same controls as buttons. Under **Nearby and saved places**, choose a landmark, companion, field note or current objective. Choose **Pin selected place**, then **Walk route** or **Drive route**. If no route is available, your pin stays in place. Choose another destination or try the route again.

Distances and directions are measured from your survivor, even after you pan. A screen reader can read the focused controls, centre, waypoint and result. While you pan or zoom, the map waits for a pause before announcing the new view. The list includes up to 32 nearby labels. Move the centre or zoom to find more. The drawn terrain, live movement and the separate world atlas still need visual inspection.

## Keyboard controls

Open **Settings → Keyboard controls** before starting or from Pause. Search for an action or expand its group. Choose its main key or **+ Add** for a second key. Press a key, or hold Shift and press another key. To bind Tab in play, choose **Use Tab**. Escape cancels the change.

Conflicts name the action and the screen where the two keys overlap. **Swap keys** appears only when both commands remain reachable. A driving key can also be a walking key. You can set different keys to assign and clear each action bar slot. Select a second key to remove it. **Reset** beside an action restores just that row. **Reset all keys** restores the original keys and keeps the current keyboard labels. **Settings → Reset** also restores the US labels and your other preferences.

Choose English US, English UK, French AZERTY or German QWERTZ labels. Key positions stay in the same place. The US movement keys **W A S D** read **Z Q S D** on French AZERTY. These guides show the default US keys. Search **Field guide → Controls** in the game for your current choices. In compact slots **N1** means number pad 1 and **⇧** means Shift.

Escape always goes back or cancels. Native Tab and Shift + Tab move between controls. Enter activates focused buttons. Text entry keeps its normal keys. Your keyboard choices belong to this browser on this device. Changing computers or switching to a copy of the offline game can start with default settings.

## Hold and toggle controls

**Settings → Hold and toggle controls** changes how aiming, guarding and movement work. The options stay on this device. The controls below describe the defaults.

- **Backquote** dodges backward on foot. Hold a movement key for another direction. **Backslash** shoves without a ranged item. Both still cost stamina. You can lengthen the double-tap window or turn it off.
- With a ranged item equipped, **End** toggles first person and **Page Down** toggles shoulder aim. You can also choose a longer tap window for **Y** and right mouse, a toggle for either view or hold-only shoulder aim. Guard has separate hold and toggle options.
- Forward, sprint, slow walk and steady aim can each toggle. Press the same key again to release it. Toggle steady aim ends when your breath runs out. When forward toggles, double-tapping forward no longer triggers a dodge.
- In a vehicle, forward controls the accelerator. The handbrake and rear view can toggle too. **S** or **Space** releases a toggled accelerator. A vehicle can keep rolling. **Backquote** applies accelerator and brake together for a burnout.

Check the active controls beside your condition. Opening a menu, changing transport or leaving the game window clears movement toggles.

## Controls

Open **Field guide** from the main menu or Pause. Search **Actions, items, settings and game modes** for equipment, activities or a setting. The **Controls** section also lets you browse by activity. Each group shows its own shortcuts. A key can do different things on foot, in a vehicle and in a menu. The guide reflects your current hold, toggle and tap settings.

On foot, aim at an object and press **E** to use it. When several objects are close, **[** and **]** cycle through reachable targets. Check the direction, distance and marker, then press **E**. **Esc** cancels the selection. If the target moves away or the action changes, choose again.

In **J → Skills**, open the XP line to see what the next level changes. **J → Condition** shows recovery advice and explains infection, exposure and mood. Shortcuts for risky provisions open the pack first. Check the predicted illness before eating or drinking.

| Default US input | Action |
| --- | --- |
| WASD, mouse or arrow keys | Move and look around. Turn off **Settings → Capture mouse** to drag instead. When you close your backpack with **Escape** or **I**, mouse look resumes if it was active before. Switching windows releases the cursor. |
| Shift, Z, C | Sprint, slow walk, toggle crouch. Hold Z while crouched to creep more quietly. Hold Shift while crouched to sprint low at a cost of stamina and noise. |
| Space | Jump, vault a fence, climb a parked vehicle or a clear solid surface up to 1.25 m high. Dodge while guarding. |
| Backquote, double-tap a direction | Dodge |
| Backslash, middle mouse | Shove without a ranged item |
| Right mouse or Y, V | With a ranged item, tap to toggle first person or hold for shoulder view. Otherwise hold right mouse or press Y to toggle guard. V changes shoulders. |
| End, Page Down with a gun | Toggle first person or shoulder aim directly |
| Hold Shift while aiming | Hold your breath to stop sway. Release to recover. |
| E, F in a container | Interact, take all |
| Left mouse or T | Attack |
| 1–0, −, =, G | Use an assigned action. In Tab, select an item and press its slot key or drag it onto the bar. Right-click or Shift+key clears a slot. New weapon pickups fill empty slots in order. |
| X | Empty hands or last selection |
| R, Shift+R | Reload the equipped item, dress a wound |
| F, Q, Shift+G | Torch, call out, use lure |
| Tab or I, B, J | Vicinity and inventory, crafting and construction, journal |
| Shift+B with field glasses, E, K | Look through the glasses, record a sighting, photograph it |
| Shift+J, / | Open Road tapes, play or pause |
| Semicolon, apostrophe | Previous or next tape |
| M, N, L | Local map and route planning, full Elsewhere atlas, location details |
| E, O in a car | Enter or get out, open the boot when stopped |
| Shift+O in a parked car | Rest for up to two hours without burning fuel |
| W, S, A/D, Z in a car | Accelerate, brake into reverse, steer, creep |
| Space in a car | Hold the handbrake to stop, or tap during a turn for a slide |
| Backquote, W + S or W + Space | Hold at low speed for a burnout. Release Backquote, S or Space to launch. On a gamepad, hold both triggers or RT + A. |
| X in a car | Switch between automatic and manual |
| [ and ] in a car | Shift down or up. In manual you can also scroll |
| C, F, Q in a car | Hold to look back, toggle headlights, sound the horn |
| Shift + V | Open the Motor Book from play. Use the Cars page of the journal on foot or in a car |
| Shift + P in a car | Toggle wheel instruments. In Survival, read a driver’s handbook first |
| V, Shift + F in a car | Switch between the driver's seat and chase view, switch high beams |
| Comma, period, G in a car | Indicate left or right, flash the hazards |
| R or E after a rollover | Right the vehicle or climb out once it stops |
| T between pumps, E on foot | Stop for workshop service or collect a fuel can |
| T at rest, Shift + T at a pump | Hitch or unhitch a caravan |
| K, H, P | Photo mode, toggle HUD, show performance |
| U | Toggle noclip flight or land |
| Esc | Back or pause |

For vehicle controls, see [driving and repairs](Driving.md), [riding a bike](Driving.md#riding-motorbikes-and-bicycles) and [flying a plane](#fly-an-aircraft).

## First expedition

In **Survival settings**, choose **Cross country**, **Open roads**, **Last light** or **After the grid**. You can also set how long mains power and water last, how fast hunger and thirst build, how quickly you learn and how many infected inhabit the world. Those choices stay with your survivor.

Choose **New game** and preview the Hiker, Mechanic or Fisherman. Enter a seed, leave it random or paste an Elsewhere view link to request a particular start. Share a seed for the same geography. Share a link for the same location. Export a save for the same survivor.

- **Survival** follows a supply trail to a damaged radio relay. Pick up the marked supplies, restore the signal, defend the relay and follow the voice on the other end. Search buildings for equipment and materials. Carrying weight, exposure, thirst, hunger, energy, bleeding and infection affect the journey. After travelling over 2 km from the current signal, open **J**. **Locate signal** shows the original destination in the atlas. **Tune local relay** chooses a nearby mast until you activate one. It keeps your items and leaves already searched supplies behind. **J** lists nearby supplies you dropped or stored. If the marked cache runs out, follow the objective to the mast. Press **E** to open its service panel, then **E** again to start the broadcast. The spares stay at that mast.
- **Horde** starts with up to 250 infected in pursuit and equipment ready. Each infected gets its own pursuit speed between 20% and 99% of your healthy sprint (1.14–5.63 m/s). It keeps that pace after dark and across saves. Fatigue and injuries can cost you the lead. Clear the streets and start the next round. Fallen supplies last through the following round. If your starting point has no reachable opponents, the game looks for a dry street in the same world before the round begins. Moving during a round preserves the number of surviving opponents. The counter shows this round’s defeats.
- **Exploration** lets you walk, swim and drive without infected or lethal survival needs. Open the world atlas to travel. Try [the pickup in Wrenwall](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17) or [the vault beside Kirkbridge Close](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721037.3055&y=8773145.3245&z=17) on a running local server.

### Raiders and getaway drivers

In a solo game choose **New game → Raider house** or **Getaway**. These are two Survival starts in Halcyon. You can also follow the local links below with the game server running. A new start creates a separate survivor.

- **[19 Hartwick Way](http://127.0.0.1:4173/?visit=raiders&survivor=choose)**. Look for the red **KEEP OUT** sign. Walk towards the door to test the warning or stay back and press **Q** to draw out a scout. The arrow points to where the warning came from. You have 5½ seconds to back away from the crew. Wait for **Standing down**. Hitting a defender ends the warning immediately.
- **[Marham Road](http://127.0.0.1:4173/?visit=getaway&survivor=choose)**. Keep infected enabled. Face the oncoming car and wait on the pavement. When the hazards flash, move to the driver’s door and press **E** to take the car. You need a clear exit for the driver and a speed below about 14 km/h. Use **W** to pull away before the horde catches you.

**Get past a patrol.** Groups of two to four guard selected homes. Watch the windows and wait for a guard to turn. Crouch with **C**, keep the torch off with **F** and hold **Z** to move slowly. Darkness and rain help. If the amber eye starts to fill, break sight. A guard who only caught a glimpse may come to check that spot.

**Draw them out.** Sprinting, opening a door, firing or calling out can give you away. From cover, aim down an empty street and press **Shift + G** to throw a noise lure. It rings for eight seconds. A scout may follow the sound while someone else covers the house. Infected can follow it too. Listen for the crew’s whistles or enable **Sound captions → Warnings**.

**Break a pursuit.** Raiders can open doors, climb stairs, fire through glass and circle around cover. Use masonry to stop bullets or smoke to break sight. Keep moving quietly while they search your last position. A loud escape can put them back on your trail.

**Fight the crew.** Watch for a flinch or a pause to reload. A close shotgun blast can take off an arm or leg. A guard with one arm can still shoot and a limping guard can still follow. Gunfire draws infected, which can force the scouts to retreat. Search each body with **E**. Look for the chief’s weapon and armour or a rucksack, and for serum on a medic. If you leave gear behind, look for a bag at the same spot after the body disappears.

A getaway is rare. It needs time on the streets, a clear approach and enough infected to give chase. If you shoot the driver through the glass, the car can coast beyond the body. A driver pulled out alive tries to escape on foot. Both can leave a weapon, ammunition and road supplies. [Driving and vehicle recovery](Driving.md#the-streets-after-the-outbreak) work as usual once you take the wheel.

### First broadcast in Wrenwall

Choose **Postcards → Local life → First broadcast → Survival**, then **Start here**. Each attempt gets a separate slot, the same wet morning on Prince Road and the standard Cross country rules. There is no field kit. Stand beside the marked letterbox and open **Tab** to take the fuse and battery. At the mast, stay within 40 metres for one minute. Keep a bottle of water for the survivor who answers.

<details>
<summary>Route and save checks for the expedition</summary>

The [automated expedition](../tests/survival-expedition.test.mjs) follows Prince Road to Hill Lane. It shelters in a parked car, answers the call, exports and reopens the file, and collects the reward. Meet Vik at 19 Hill Lane, offer water and drive together to 17 Ashmouth Way. Leave something in the boot and walk to the door together to recover the pack.

For the rail leg, use the atlas to visit Monkhaven Station at east −3731786.76 and south 8774952.95. Choose the train to Fairhead at the platform. The journey advances the clock by 26 minutes. Save in Fairhead, reload and return to Ashmouth Way in the atlas. Vik, the pack and the parked car with its cargo should all be there.

Run `node --test tests/survival-expedition.test.mjs` to repeat the journey with the shipped start, game inputs and native world files. The test generates the starting neighbourhood and station sectors without a graphics device.

</details>

## Travelling together

After you answer the broadcast in Survival, look for the person at the address they give you. In Exploration you can meet someone immediately in town. Try [Prince Road in Wrenwall](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17) as the Hiker. Walk straight ahead for about four seconds and turn slightly right. Press **E** to talk to Vik, give him water and escort him to his pack. Open **J → Crew** to locate him or plan a route. Try the [shorter walk from Green Lane](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720925.46&y=8773078.94&z=17) for a different destination.

**The last round.** After you find the pack, talk again and choose **Walk the last round together**. In the journal, open **Crew** to mark either stop. Walk up together on the same level with a clear view. You can read the two clues in either order. The journal keeps both notes when older entries scroll away. If a way is blocked, talk to your companion to replace the next unread stop.

Once you have both clues, talk again to choose how to help the night shelter.

- **Call the shelter.** Stay on foot together within six metres of the radio for 30 seconds. The sound can draw infected. A separation, injury that brings your companion down, or departure pauses the call. Return together to continue, or turn the radio off to choose again. A successful call unlocks a battery as a daily option.
- **Deliver spring water and beans.** Hand over one sealed bottle of spring water and one tin of beans from your bag. This finishes the round quietly and unlocks a bandage as a daily option.

You can take **one supply a day** in total. You can still choose the usual item from your companion. The journal keeps the ending and both locations.

A companion can travel with you, wait, carry 12 kg, fight nearby infected and ride in the passenger seat. Give them a bandage if they go down. Recover their pack to unlock supplies once a day. A companion waiting at a location stays there when you travel. A follower needs to be close to join a trip. If they get separated, go back and check for closed doors.

If you lose sight of a follower, open **Crew**. **Find a meeting point** checks loaded ground for a dry path to speaking distance. A closed gate or a stretch of water can stop the path at the last clear approach. Open the gate or find a crossing and check again. On stairs, return to the same landing. **Locate** always marks their actual position.

A ticket warns you when a follower cannot board with you. Choose **Find** to regroup, or **Travel alone…** and **Leave them waiting** to go on without them. Return to their marker and ask them to follow again. They keep their injuries and pack.

![Two survivors in the pickup on Prince Road](screens/passenger.jpg)

Try [meeting Ari on the Rye seed](http://127.0.0.1:4173/#seed=Rye&x=-3959355.630661837&y=-10468819.43841956&z=17). Walk forward, press **E** to talk and **K** after the conversation. In Photo mode, the **Frame** menu can centre a portrait on either survivor or frame both of you. Adjust **Depth blur** to soften the background.

![Ari outside a shop in the Rye world](screens/ari.jpg)

## Lanterns and night runners

In Survival, dusk and dawn follow the sun at your location. **Nightfall in** under the compass counts down in minutes and seconds of play. The watch turns orange and sounds a bell at one minute, then tolls again with ten seconds left. The last five seconds tick down. At sunset, the watch switches to **Dawn in**. The clock pauses with a solo game. Travel, sleep and changing latitude can change the time left.

**Sunset brings ten times the usual street population.** A busy neighbourhood can go from 20 to 200 infected. In smaller settlements each local spawn site draws up to nine extra visitors. Wilderness without spawn sites stays quiet. The infected need a clear, unlit approach beyond your view. Streets you cleared during the day can fill again after dusk. A visitor you kill stays dead for that night, even across midnight and reloads.

At dawn the visitors leave once they lose interest and move out of sight. Anyone already chasing you can keep chasing. The next sunset brings a fresh group. Underground packs, relay reinforcements and challenge waves have their own counts.

At night, infected react to sounds from 2.5 times as far away, keep searching for 2.5 times as long and recover between attacks 2.5 times as fast. The fastest fifth can outrun a healthy sprint. A closed door still breaks sight and a thick wall muffles your footsteps.

### Pack for the night

In a Survival game with infected, open **Tab → Find items → List → Night kit**. The kit checks the entrance and broken ground-floor windows of your current shelter. It can also see a teammate's placed light if it covers your position. A fire that will go cold before dawn needs a backup. A lamp in your pack still needs to be placed.

Choose **Track shortages** to add the missing items or recipes to your shopping list. It keeps your other targets and any coins you set aside. Choose **Supply run** for places to search or **Shop route** for advertised stock within your budget. The list stays personal in co-op. Check the kit again when you move to a different building.

**Through dawn** estimates how much food and water you'll need to stay above the recovery thresholds if you stay awake indoors. It counts only safe portions that keep until dawn and leaves ingredients for your other recipes. A salty snack can increase the water you need. Running or travelling in heat can cost more. Injuries and illness can still prevent healing.

### Keep the entrance lit

New survivors carry a **watch lantern** on a belt hook. On foot, press **Shift+F** or open **Tab → Belt hook → Watch lantern → Place**. Move to line up the preview, then press **E** to set it down. Face it and press **E** to pack it again. With no lantern in your pack, **Shift+F** opens its recipe. Craft another with one battery, one wire and one scrap metal under **B → Camp**. Save a separate battery for the radio mast.

The gold preview circle on the minimap turns green when the lantern is in place. Each lantern prevents new infected spawning within **24 metres on its floor**, even after a power cut. Lit campfires cover **8 metres** until they go cold. Existing infected can cross either boundary. Check the rooms before settling in, seal doors with boards and patch broken windows. In [co-op](Multiplayer.md#build-and-drive-together), your teammate’s lights can protect you too.

For a path, make **three marker lamps** with one battery, one wire and one tape. Each covers 12 metres. At a workbench, two lanterns, electronic parts and scrap metal make a **twin work light** for 34 metres. Combine the twin light, a battery station and two scrap metal for a **balloon light tower** covering 48 metres. Check service stations and boat stores for markers, timber yards and electrical stores for work lights. All four lights can be packed and moved. The preview shows the model and the area it will cover before you spend the item.

During a power cut, open a refrigerator and fit one battery for **12 hours** of cooling. Or connect a **battery station** to power the lights, electric hobs and refrigerators on that floor for **24 hours**. Check electrical stores or build one at a workbench with three batteries, two electronic parts, two wires and scrap metal. Use **Tab → Battery station → Connect to floor** indoors. You can set it up in the last twelve hours before the outage and keep the full day of backup. Light switches still work. Use a watch lantern to keep new infected away.

When infected are near, get indoors to sleep through the night. Close the front door and board any broken ground-floor windows. A nap outdoors can end abruptly at sunset. If an infected is within 15 metres, even a sealed building is too dangerous for sleep.

### Nightfall at 16 Crowood Place

Choose **New game → Nightfall → Start game**, or [open Nightfall on your local server](http://127.0.0.1:4173/?visit=nightfall&survivor=choose). Leave infected presence above zero. You start a separate survivor in Northwick, facing the blue front door of 16 Crowood Place. The bell will ring in **75 seconds**.

1. Walk up to the door and press **E**. Step through and turn to face the open door itself. When you see **Close**, press **E** again.
2. Face the closed door. Open **Tab → Door boards → Place** and press **E**. This start includes one set of boards.
3. Turn back towards the hallway. Press **Shift+F** and aim at clear floor away from the entrance. Press **E** to place the lantern.
4. Press **C** to crouch. Watch the street through the windows. The first sunset bell draws the infected to the street where you started. They can find you by sight and sound.

At sunrise the radio objective returns. You can also leave the neighbourhood or set a waypoint to follow your own route.

## Pursuit and injuries

[Break a pursuit](../README.md#infected-in-the-sandbox) by cutting sight, then moving quietly. Use a lure to move a group out of a room. For a fight on several floors, try [Stonview](http://127.0.0.1:4173/?visit=metro-siege) in Survival.

![A paramedic at seven stages from civilian to long-term infection](screens/wardrobe-infection.jpg)

Clouded eyes, a slack jaw and curled fingers give away even a fresh infection. Watch the shoulders as a group approaches. Some stagger with one foot dragging, others pitch forward and reach. Fast runners veer around the pack, then straighten for the bite. A doorway can still funnel them. Give them room and they can come around both sides.

### Windows and repairs

A hit at arm’s length or a shot can break the glass on any playable floor. A pursuing infected can also batter a pane until it gives way. Clear ground-floor windows admit one infected at a time. It takes a few seconds to climb over the sill, giving you time to move. Furniture can block a landing.

Stand clear of the opening and press **E** to cover it with timber or door boards. You can take the boards down and use them again. To restore the glass, learn **Glasswork**, bring three sand and one timber to a heat source and make a pane. Aim at the unboarded opening with the pane in your pack and press **E**. The repair survives a save and reload. [Workshop lessons](Wiki.md#workshop-lessons)

Choose **New game → Horde → Start inside at a window** or try [the shop on Kirkbridge Close](http://127.0.0.1:4173/?siege#seed=Hollow-18PWFT0&x=-3721058.57574&y=8773134.6031&z=17). Press **Start game**. The first group approaches the storefront while the rest spread across the streets outside. For a different location, remove the pin or [choose a random town](http://127.0.0.1:4173/?siege). If the area has no usable ground-floor opening, the round starts outdoors. Later waves leave the survivor where they are.

The survivor still uses doors. You can fire through a clear opening. Walls, sills and your boards give cover.

## Where to look

Look for loose items on worktables. Press **E** when the prompt says **Take**. Use **[** and **]** to cycle nearby targets if a cabinet or bench is closer. The object goes straight into the pack if there is room. Check a boxing club for finger tape or a snap ice pack, an optician for a lens or a billiard hall for the lucky eight ball. **Find items** lists these sources under **On tables**.

Search according to the job a place did before the outbreak. A bakery's cases carry bread and pastries. Its fridge holds eggs and milk. A pharmacy stocks first aid and inhibitors. Try a workshop for repair tools, a butcher for a cleaver or a fire station for a rescue axe. Desks hold papers and small supplies, and notes can lead to parcels elsewhere in town.

**Looking for a first gun?** Check the wall near the front door inside ordinary homes. About one in twenty has a squat, dark green **Gun safe** with a brass dial and red seal. A crowded entry can push it farther into the room. Press **E** to search it. Take the pistol and the 6–10 rounds, then press **R** to reload. Look for a gold pistol icon once you’re inside. The safe needs no key. If several actions overlap, press **[** or **]** to select it. The Armoury lists the source and leaves the exact house for you to find.

For a larger selection, look for a **Sporting arms rack** in a gun shop or a **Police equipment locker** at the station. Check the marked relay supplies early in Survival. Guarded underground response cases carry service weapons. The deepest **Armoury** cases can hold launchers from 32 m down. The lowest tier is at 40 m. Items you leave in a container stay there.

## First aid

Open **J → Condition** to see which injuries affect your stride, crafting or stamina. Each injured area offers a supply from your pack. If you’re bleeding, the journal favours a dressing. Once bleeding stops, it offers a matching support first. Applying a wrist splint only affects the hands, even if your legs are worse. Using a general dressing straight from the pack treats your most serious injury.

Select an item in your pack for **If used now**. The preview shows the limits of your current injuries and your first aid skill. Open **Compare** beneath an injury to spend a specific supply there. Search **Tab → Find items** for a problem such as *bleeding*, *leg injury* or *stress* to see supplies that can help.

Check a **boxing club** for finger tape, a **dance studio** for ankle wraps and an **ambulance bay** for pressure dressings, rescue rolls and splints. A sports hall can have snap ice packs for pain and strain. Try a mountain refuge for pocket warmers and rescue blankets. Choose **Tab → Crafting → Care** to make supports from supplies.

Quick aid tries an ordinary dressing that can help. It leaves shaped supports, inhibitors and deep reserve capsules for you to choose. The bars and numbers describe your survivor’s in-game condition.

## Armoury

Press **Tab → Armoury** on foot. Search by name, category or source, select a row, drag the model to turn it and scroll to zoom. The first 190 entries comprise 100 firearms, 50 melee weapons, 25 explosives and throwables and 15 heavy or specialist weapons. **Originals** shows the six earlier guns. The Wayfarer sword and Orchard grenade remain available in the pack.

Try searching for **butcher** or **police**. **Where to look** gives the usual source. Tick **Local sources** for equipment you could find at a nearby unsearched business or the marked relay shipment. **Mark** opens the map at the closest matching entrance or pickup. The catalogue cannot see inside the container. Searching it still determines what you get.

Survival starts with food, water, first aid, basic supplies, a radio and a watch lantern. Your first weapon is a find. For a solo practice run, enable **Combat kit & Armoury loans** during setup. Exploration and Horde start with the kit enabled unless you clear the checkbox. Saved survivors retain their original choices.

With **Combat kit & Armoury loans** enabled, borrow one selection at a time. A new loan replaces the last one and draws on the existing ammo pouch. Selecting a throwable assigns **G** and gives a stack of three. Without the kit, search the world and use **Equip** for weapons already in the pack. The search and model viewer are available in either mode.

Select a compatible weapon and choose an **Optic** below its preview. The model changes immediately. Iron sights, a red dot, a 4× scope and an 8× scope are available depending on the weapon. Choices are free and saved separately for each gun. Tap **Y** or the right mouse button to look through the fitted sight. The 4× glass has an open circle and the 8× has a fine graduated crosshair. Reloading lowers the scope until the weapon is ready.

Tap **Y** or the right mouse button for first person. Hold for shoulder aim or to guard with a melee weapon. Moving and sustained fire open the reticle. Crouching, taking aim and letting the weapon settle tighten it. **R** reloads and **X** frees your hands. The current loan, remaining rounds and action bar assignments stay with this survivor. Keyboard choices stay on this device.

Hold **Shift** while aiming through any sight or over your shoulder to stop sway for up to eight seconds. Each second costs half a point of energy. Watch the eight segments above your ammo and the energy percentage alongside them. Release **Shift** early and the breath meter starts refilling right away. If you use the full eight seconds, release **Shift** and wait 3.5 seconds before holding again.

## Pockets and looting

Press **Tab → Find items** to search by name, use, outfit or workplace. Try **chef outfit** for the toque, jacket, trousers and clogs. Select a piece to see the rest of the set and how many you’re carrying. Search a restaurant kitchen for a clean uniform or take the clothes from a fallen chef.

Select **Search chances** on an item to compare eligible sources. Set **At least** to the amount you want. **Once** means one untouched source. **3 times** means the total from three different places of that type. For example, if you need two chocolate bars, the second column counts finding one at each of two places as well as a pair in one place. The comparison starts with the best chance in three searches. It uses your Forage level for ordinary searches. Clean sets have their own odds.

Choose **3D** on an item in the guide, an open search or the pack. Drag to turn it, use the wheel or **+** and **−** to zoom and try **Light** for a pale backdrop. With the model in focus use the arrow keys to turn, **Home** to reset and **Page Up** or **Page Down** to browse. **Escape** takes you back to the original selection.

You can also search for a vehicle by its name or body, such as **Polar Run**, **Ambulance** or **Baker’s bicycle**. One model can have several bodies. Select **Nearby sources** for parked vehicles with the right body or company livery. Mark one on the map, stand beside it and use **Vehicle storage** (**O** by default). A marker shows where to try. You still have to open the boot or basket to see what’s inside.

Look for printed clues at work. A cinema stub, a ferry ticket and a baggage tag have different stories. Taking one adds a copy to **Journal → Finds**. If someone left a parcel, mark the address on your map and search that shelf. The sender may have left it with a supplier, at a mail desk or with a neighbour. If the address has faded, the entry is a story without a delivery. You can trade the original and keep the directions.

The journal keeps all 101 stories. Copies of the same paper reveal unread stories first. An extra copy can restore a faded address or point to a new delivery once the old one has been opened. It never erases a parcel you can still collect.

Choose **J → Finds → Open** for the remaining addresses, nearest first. Search for a place, a line of the story or a supply such as chocolate. Choose a drawing or an item name on a letter to check other sources in **Find items**. Choose **In my parcels** in the supply guide to see what is waiting. **Mark parcel** points to the closest delivery you know about, even outside your current neighbourhood.

In a browser-led two-player room, press **E** at the marked shelf or choose **Your parcel** in **Tab**. The normal shelf is shared. Your parcel stays separate, even if your friend has already emptied the shelf.

In a dedicated room, your journal stays private. Anyone at the marked shelf can open the parcel, even if you have left the room. Your journal shows **Opened by the group** when someone else gets there first. Check the shelf for any supplies they left behind.

Look in **Find items → Keepsakes** for 100 personal objects, one for each of the buildings in the postcard collection. A playhouse has a painted mask on its main shelf. A weightlifting gym has a miniature kettlebell. In an underground bunker look for the expedition reserve. All can be sold at a trade counter. An old save keeps the contents of places you’ve already searched.

Choose **View collection** from your pack or open **J → Keepsakes**. Your journal marks the first time you take each piece. It remembers the place, date and time after a trade. Select a piece and choose **First find** to pin that spot again. For a missing piece, choose **Find item** to check nearby buildings. Each survivor keeps their own collection in multiplayer.

Look at the vehicle itself. Ambulances carry dressings, refrigerated trucks carry chilled food, recovery trucks can carry spares and jacks, and touring bikes can carry a coffee flask. Repainting a van leaves its original cargo intact.

Search for a company name to see what it ships in its vans. For a classic car, try **Mistral GT** to see what its owner might keep in the boot. Matching places can carry those items even when a particular shelf or vehicle turns out to be empty.

Make a shopping list before you go out. In **Tab → Find items**, choose **Track item** or **Track outfit**. Tracking the chef outfit adds the toque, jacket, trousers and clogs. In **B**, choose **Track recipe** to collect ingredients for a batch. Use **+** and **−** to change how many you want.

Select **Plan from scratch** on a list target to include the components you can craft. For example, a balloon light tower takes a work light and a battery station. The list counts any you already own, combines missing parts and rounds up whole batches. Pick up a finished light and you can skip its ingredients. Follow **Make in order** to the individual recipes. **Next craft** shows one batch you can make here and exactly what it will spend. You can make it straight from the list. This shortcut leaves worn pieces and separate item targets in your pack. Choose the toggle again to look for the components directly.

Open **List** from the guide or the star in **Inventory** to see what’s still missing. The list combines matching ingredients across recipes. Select a supply to see possible places to look. A star marks what you need in **Tab** and **Search**, including objects you can dismantle. Making a batch counts it off. An item target stays until you remove it, so the list can remind you to replace a used supply. Each survivor has a separate list of up to 12 targets.

Choose **List** under **Vicinity**, then press **F** to **Take needed**. It takes only the missing quantities within reach, leaving extras and unrelated stacks behind. You can also choose **Take needed** when searching one container. Salvage objects stay where they are unless the object itself is on your list.

From **List**, open **Supply run** to plan up to three stops. A stop combines unsearched fittings behind one door, a parked vehicle or a known parcel. It shows which supplies you could find there, including materials recovered from another object. **Wider search** favours places with more chances to find what you need. In Survival with infected, **Short walk** is the default at night and during the final minute before sunset. You can switch between them. Choose **Mark on map** for one stop. Open the list after each search to plan from your new position.

Use **Shop route** when a counter advertises something on your list. A target for coins sets that money aside. The plan uses what you can spend now and shows the stock, unit counts and cost for each stop. Choose **Mark shop** and check **From your shopping list** at the counter. Check the quantities and weight before you choose **Buy for** the displayed price. Stock and prices can change at midnight. The map marks a door and leaves your money in your pocket.

Choose **Nearby sources** to narrow the results to unsearched places within 480 metres. **Mark on map** points to a likely entrance or a loose find. You’ll have to search to learn what’s still there. For a crafting ingredient you’re missing, choose **Find** beside it. **Escape** restores your previous search.

Press **E** to use the action shown. When several targets are in reach, use **[** and **]** to choose one or **Esc** to cancel your choice. If you leave supplies behind after searching, press **E** again from the same spot to reopen the container.

**Search** shows the number of stacks, your carried weight and your free slots. Scroll when you see **More below**. Select an item to take one or use **Qty** to choose how many. With no free slots you can still add to a stack that has room. A blocked item tells you what to free up.

Look for **Salvage** in **Tab → Find items**. Search for **wire** to see things you can take apart, including rotary phones and desk fans. Select an object to see exactly what it yields. In your pack, **Dismantle** takes one apart. Leave room for each new stack. If the pieces won't fit, you keep the original item.

Open **B → Salvage** while carrying one of these objects. For example, a dented hand lamp has everything you need for a watch lantern. The recipe shows which objects you would break, what they supply and what you keep. Use **Next option** to compare offers. **Dismantle and make** does both steps together, even when there’s no space for the loose materials. **Make** and **Make batches** always leave intact objects alone.

When a container also holds clothing, **Take supplies** leaves the clothes and bags behind. In the backpack, choose **Supplies** or **Clothing** to narrow the list. The numbers count stacks. **Take shown** and **F** collect only the displayed category, even when it becomes empty. Select **All** to see everything again. Bulk collection takes missing relay parts first and ordinary clothing last.

**Tab** and **E** show the price a trader normally pays for one item. A nearby counter includes its current bonus. A dash means the item has no buyer. **Value** sorts by coins each and **Per kg** puts the best return for the weight first within each container. Select a stack in your pockets to see its resale total. A till can run out of money.

Gold marks valuables and local requests. Green marks immediate needs or extra storage compared with what you wear. Orange warns about unsafe food and water. A low resale price can still be a good find when you're hungry, hurt or short of crafting materials.

Start [next to two travel cases](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721048.69&y=8773204.64&z=17), choose Survival or Exploration and press **Tab**. Vicinity in the upper left shows reachable items grouped by source. Click to take a stack, Shift-click for one, or press **F** to collect what fits. A closed door or a different floor can put items out of reach. Look for bags, cupboards, parked cars and supplies left on the ground.

Look for **Clock market** or **Street market** on the local map in town. Zoom in for individual stalls. At a counter press **E** to search it or trade, or **Tab** to see what's within reach. The stalls carry different stock. Fill an empty bottle at the fountain, sit on benches and check the town clock from any side. Market layouts follow the open space behind the shops, leaving the surrounding buildings and streets in place.

New survivors get 12 pocket slots and a 17 kg initial limit. The optional combat kit leaves three slots free in Survival. Characters with the kit start with 360 shared ammo in Survival and Exploration, or 540 in Horde. A pouch holds 600. Existing saves retain their own supplies. Wear the canvas satchel straight from Vicinity to gain six slots, even when every pocket is full. Cargo trousers, a field jacket and an expedition pack together bring the total to 54 slots. Horde starts with a vest. Exploration leaves camping supplies near the starting point.

Scroll below the pockets in Tab to reach the equipment rack. It holds the original five rack items and your current loan separately. With the combat kit off, search the specialist locations listed in the Armoury. Recovered equipment uses regular inventory space. Older test saves gain the rack once. Discarded items stay discarded on reload.

An explosion can also hurt the survivor. The game tracks released objects across saves, including ones still in flight.

Drag between a nearby source, worn gear and pockets. Drag to the bottom of Vicinity to drop an item. Select a stack for details, or right-click to use it. Storage pieces can only come off when the remaining load fits. Older saves retain excess items in an overflow section.

### Finding work clothes

For a clean chef’s set, look in a restaurant or bakery. Walk past the counter and press **Tab** near the kitchen drawers. Look for **Chef’s uniform**. In a small shop the counter itself can hold the set. Check fire stations for turnout gear, boxing gyms for gloves and boots, and postal depots for a courier’s cap. Shoe displays carry footwear. Clothes rails and home wardrobes hold smaller selections in matching fabrics.

Use **Wear set** to put on the matching pieces from a single drawer or body. Hold the pointer over it for the list. The weight and number of replacements are shown before you commit. If the new outfit fits, your previous gear moves into the pack and other supplies stay put. You can take individual pieces instead. In a private game, wait for the host to confirm the set. If you fill your pack in the meantime, look for the whole set at your feet.

### Taking clothes from a fallen infected

Use **E** to search a body and expand **Pocket odds**. A head chef carries a takeaway menu 50% of the time, dried tarragon 35% and ground spices 15%. A pastry chef has a different selection. Select an item to open **Who carries this?** in the guide. These percentages apply once you find someone in that job. Their clothes, equipment and rare rewards are separate.

Try a chef. Open **Tab** beside the body and take the **Chef’s toque**, **Chef’s jacket**, **Work pants** and **Clogs**. You keep the checked print on the trousers. Click a piece to fill an empty position. If you’re already wearing something there, the new piece goes into your pockets. Choose **Equip** to swap when the old piece will fit in the pack.

Wear a shirt under a jumper, a jacket over the jumper and chest armour on top. Removing the armour reveals the jacket. Layers add weight and warmth. The jacket and coat share one outerwear position.

Hats and helmets share one position. Glasses and masks have their own. Take off glasses before fitting a sealed helmet. Watch the item details for warmth, protection and pocket space. A lone boot or glove cannot give you a pair. Two jackets of the same cut can share a stack and keep different colours and prints. Select a fabric in your pack before wearing, dropping, selling or storing one.

Scroll through **Equipped** to see smaller pieces such as a wristwatch, pouches, socks and elbow pads. Belts and shoulder bags can add pockets. If a sealed suit blocks a fitting, the pack tells you which piece to remove. A bomb disposal rig is heavy. Start with the suit, then add its matching backpack and helmet. You may need to put supplies down first.

### Trying on clothes

Choose **3D → Try on**. Compare your current gear with the preview using **Now**. Turn around to see a pack, or zoom towards the selected garment. Check insulation, rain protection, bite damage blocked, weight and pockets. A warning tells you what would need to come off or whether you have room for the swap.

Choose **Full set** on a piece that belongs to a matching outfit. A choice marked **Here** uses what is left in the drawer or on the body. Other sets are examples you can look for. Try **Walking boots** in the guide and switch between a paramedic, an astronaut and a construction worker. Select **Track outfit** to add the pieces to your list. Leave the preview and use **Wear set** on a real find to put the clothes on.

### Making and altering clothes

- **B → Sewing → Hand** shows portable projects. For **Machine**, stand beside a sewing table at home or in a tailor’s shop, or use a workbench. **Ready** checks your supplies and the tools within reach.
- Check **Materials** for the parts you can prepare. Use **Finishes** for dyes and transfers. In **Tab**, choose **Dye or print** on a suitable garment, select one copy and try **Deep indigo dye** with a **Gingham transfer**. Choose **Try on** for a preview. A missing supply can link to its recipe. **Apply to one** spends the materials and replaces the old finish. **Escape** cancels a preview.
- Choose **Unpick** on an eligible spare. Check which print you selected and what you will recover. **Unpick one** takes that garment apart permanently and keeps the worn copy.
- Use **J → Condition** for clothing care. Dirt, moisture and wear weaken clothing bonuses. Wash with soap and clean water, dry indoors or by a fire and mend with twine and cloth or linen. Copies of the same type share their condition.

## Shopping and making a home

A library card, note or travel paper left in a book exchange, tape exchange or steamer trunk adds a journal entry when you take it. Returning the same paper to storage does not create another lead.

Walk past the front gardens. Where there’s space by the gate, residents have left a book exchange, farm stand, potting bench, pair of trunks, tape table or clothes rail. Check the shelves with **Tab** or use **E** at the counter. You can leave things in them and collect them later. A house with a tape table has a different sort of clutter inside than a house with a potting bench. Roof windows, chimney pots, aerials, shallow balconies, trusses and awnings vary with the home and its street. Dormers are exterior details above the mapped storeys.

Unassigned commercial lots can host eight local businesses. Look for the painted rooftop adverts, follow the address to the main counter or go around the back to check for a delivery. For example, Sunray Motors carries spares and Night Owl Radio carries electronics. A loading shutter is a solid wall. Find the entrance on the street. Some cafés have a bench out front, and in a wide enough yard there may be a stack of luggage, a tyre stand or a crate of fruit.

**J → Shops** and **M → Local shops** show nearby locations and remember the last entrance you visited for each business. Select a distance to mark a door. The arrow cycles through other branches. Right-click a Sunray road atlas in your backpack to extend the search to 1.5 km.

| Stop | What to look for |
| --- | --- |
| Sunray Motors | A road atlas and a toolbox with a repair kit, parts and scrap. |
| Petrel Air Tours | A flight bag adds 18 slots and 10 kg. Parachute silk can become a bag or be salvaged. |
| Comet Cycle Works | A reusable bell draws infected to the spot you rang it. Unroll the tool kit to get a wrench, tape and wire. |
| Copper Kettle | Share out a biscuit tin or make a single coffee on the road with a flask, coffee and water. A fire gives you two cups. |
| Starling Photo | Mounted slides point to hidden supplies. Carry a camera and telephoto lens together to zoom down to 12 degrees. |
| Northline Freight | A leather satchel adds 12 slots and 6 kg. Unclaimed parcels contain one of nine assortments. |
| Daybreak Fruit Co. | Take an orange or risk carrying a crate of five. Unpacking preserves the expiry date. |
| Night Owl Radio | Turn a valve, wire and parts into a radio. Wind a hand generator to trade five energy for 35% torch charge. |

Walk up to a laid table. A camera beside a road map, a loaf by a set of scales or a tin by a sewing machine can be taken with **E** or from **Tab**. Taking the item leaves the rest of the scene in place. Grocers carry produce, cafés have coffee, florists have seeds and garages have vehicle supplies. Homes have sixteen different sets of interests. Placement and stock follow the seed and the address.

- **The works**. Follow the roofline to find supplies in town. Look for a street cabinet at the foot of the riser pipe. A water tower offers a tap for an empty bottle. A brick chimney marks a canteen hob for cooking. A radio mast marks a torch charger. Sawtooth factory roofs have a maintenance locker. Each service needs a clear spot on an outside wall, so some cramped sites have none.
- **Freight**. Check the loading bays beside warehouses. Read the company marks to choose a delivery to search. Use **Tab** or **E** at the short end of a sealed container. If the doors are open, walk inside to reach the crate. Look for fuel at oil drums, wire on cable reels and wood on timber skids.
- **Correspondence**. Pick up a diary, postcard, letter, ticket or set of slides and open **J → Finds**. Where there is an unsearched address nearby, the note includes a map button. Go through that door and search the main shelf for a parcel. The copy stays with you even if you sell the paper. The journal keeps 48 entries and gives priority to unresolved addresses when making room.
- **Exchange**. Look for red enamel scales on a shop cabinet. Stand beside it and use **Tab → Trade at the counter**, or press **E** to search and trade. Click a row to buy or sell one item. Each cabinet has a cash limit, one item wanted at a premium and six lines of goods. They change at midnight. Right-click coins away from the cabinet to locate exchanges in the surrounding streets.
- **Kitchen**. Open **B → Cooking**. Cooking at a lit fire or a canteen hob allows hot dishes, while sandwiches and lemonade travel well. Select an ingredient in the backpack to see how to use it. Check the effects, portions and spoilage time before filling a pack.
- **Field kit**. Right-click a compass to remember home, then mark it in **J → Finds**. With field glasses in the pack use **Shift B**, scroll to zoom, **E** to mark what you can see and **X** to lower them. A camera enables **Keep print** in **K** photo mode. Open **J → Album** to revisit up to twelve locations or remove a print. **Save photo** always exports a full-sized picture.
- **Comfort**. Carry a pocket watch and set an alarm to finish a rest early. Wear a wool scarf with a coat, use perfume or flowers for a lift, or play a cassette. A sewing tin can become twine or go into a scarf. A clinic tin unpacks into two bandages and pain relief.
- **Breakdowns**. A workshop wrench and one scrap can recover up to 14 points of condition on a stationary vehicle, up to 65%. The wrench stays in the pack. A repair kit can restore the remaining condition.

### Cooking before food spoils

Select a stack in **Tab** to check the dates. If you have four portions of milk and only one expires tonight, the other three keep their own dates. Eating, cooking, selling and moving part of a stack all use the oldest portions first.

In **B → Cooking**, select **Use first** for recipes using food about to spoil, **One short** to see dishes that need one more ingredient, or **Balance diet** to cover a food group you are missing. Check **Ready** beside a lit campfire or canteen hob.

Select **Preserve** to prepare food that keeps without cooling. Cook two apples with sugar in a **Stoneware jar** for **Apple butter**. Eat the serving to get the jar back. For a lighter pack, cook two plums into **Prunes**. Leave room for water when you travel with dried food.

## Trades and trail packs

Open **J → Trades** on dry ground to gather workshop supplies. Watch a lesson beside a television or spend a field manual to unlock a trade. Search **B → Trades** for a new way to make a satchel, fit glass, store water or reuse electronics.

Try **J → Shelter** in a bedroom or near an outdoor bedroll. Monitor up to four sites as they age. In **J → Herd**, pair two fed adults in a watered pasture. Use **J → Condition** to wash and mend outdoor clothes.

**J → Add-ons** accepts a local JSON trail from **Export → Trail packs** in the atlas. Use **Example from notes** to make an editable pack with your own route and a workshop recipe. [The guide](Wiki.md#trail-packs) covers the file format, activation and removal.

### Fieldwork

Start **New game → Survival** and expand **Survival settings**. Choose **After the grid** to start with household services already off. In **J → Field**, listen to the current programme and check the forecast. In **J → Skills**, preview an optional background and trait. Use **M → Field notes** to mark water, food, camps and routes.

Use **S** in the standalone atlas or **L** in 3D to check what the surrounding land can support. The atlas supplies the land survey. The survivor save owns each harvest, the remaining fish, stored food and household services. The [player guide](Wiki.md#living-off-the-land) covers local controls and the clocks behind them.

Look for coloured fruit on bushes. Cold ground can grow cloudberries, while warmer thickets can give mulberries. Take just the fruit and the branches will look bare. Empty the site, including any bait or herbs, to start its recovery clock. Turn three handfuls of the same berry into preserves at a fire.

Tree searches always yield wood. Under a pine you might also find kernels. Look under date and coconut palms for their fruit. Piles of fallen wood can hide mushrooms and bait. Street pallets give timber once. In freight yards look for cable reels for wire and lumber stacks for building supplies.

## Interiors, weather and shelter

To report a map issue, press **M** and choose **Copy view**, or press **V** in noclip. Review the link and choose **Copy link**. A local file shares just the fragment so the path stays private. The link carries the exact seed, camera position, direction, field of view, game time and weather. Paste it into New game to inspect the same place in Exploration. It omits survivors, altered scenery, inventory and saved progress.

Local temperature and moisture affect rainfall, snow, thirst and cold exposure. Wear a coat, rest by a fire or find shelter to regain warmth. [Walk through snow on an alpine plateau](http://127.0.0.1:4173/#seed=Ember-Field&x=136000&y=1576000&z=17). The temperature in degrees Celsius is a game estimate from the map’s climate, time of day and weather.

Press **E** while standing to approach the latch and open the door. On the run, doors respond immediately. A stationary search brings your survivor to the container. Move to interrupt it.

Walk or sprint up and down stairs with the movement keys. Steer around the landing and turn onto the next flight. Infected can follow you. Point the centre of the screen at the door panel or handle and press **E**. When the door swings open, aim at its new position to close it. Looking through the doorway lets you select supplies beyond it. Stairs leave **E** free even while you're on the steps.

Try [18 Ash Street in Wrenwall](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720890.754694446&y=8773177.246682482&z=17). Open the door, take the right-hand flight and double back at the landing to reach the second floor.

| Stairwell | Second floor |
| --- | --- |
| ![Mechanic on the stairs](screens/stairs.jpg) | ![Hiker searching an upstairs desk](screens/upstairs.jpg) |

Check upstairs bathrooms for a working shower. With mains water and soap you can wash dirty clothing without spending bottled water. Dry it indoors or near a fire. Use cloth or linen and twine to mend worn garments.

Close doors, board them up and build walls, stashes, bedrolls, campfires, rain collectors, garden plots and snares. Food can spoil. Improve eight skills through use. At a bench, chair or sofa, press **E** to sit, **Space** to rest for 30 minutes and **E** to stand. Each vehicle has a fitted interior. Get in from beside the door to see the full animation. Accelerating or moving off on foot takes priority. The survivor's hands follow the steering wheel and the driver's head follows the turn. Press **K** to freeze a pose and orbit the cab. A vehicle's boot keeps cargo when you park. Stop beside the car to access it on foot.

Select a camp item in **Tab** or its action bar slot to preview it. The outline follows the exact footprint. Walk or look around to move it, press **R** or **Shift+R** to turn it 15° and read the prompt for any obstacle. Door boards follow the closed door you aim at. Confirm with **E**, **Enter** or a click. **Esc**, **Tab** or right click cancels and keeps the item. The game checks the spot again before spending anything.

Face a camp object on the same floor. **E** recovers a wall, door boards or a hindrance mat. **Shift+E** packs an empty crate, cold campfire, unclaimed bedroll or emptied barrel. Bottle full litres first. Packing drains the last fraction. A planted plot and a bedroll anchoring a shelter stay in place. If your pack is full, the object stays where it is.

Walls and floors block heat and cooking. To use a fire, stand within five metres with a clear path to the flame. A mat catches feet on its own surface. An infected on the other side of a solid wall or on the next floor cannot strike a barricade through it.

Beds and bedrolls allow up to four hours of sleep. A seated rest lasts up to 30 minutes. Hunger and thirst pause while you sleep. Eat or drink before resting if either meter is at 12% or below. Cold or infection can still wake you early. The journal records why you woke. At rest while awake, food drops by about 0.46 percentage points per game hour and water by 0.61. Exertion and hot weather increase consumption. Fishing and travel also advance the clock. A fatal trip ends at the departure point. Fishing uses bait when you cast and awards a catch only if you survive.

Try [climbing a pickup](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720931.498&y=8773088.138&z=17) or [looking down on the Briar pass](http://127.0.0.1:4173/#seed=Briar-T5MRB6&x=1356352.6&y=3167378.3&z=17&alt=1418.3&yaw=2&pitch=-23&sky=Cloudy&clock=536&level=1). The same movement checks let infected and companions clamber after you.

| [The Mechanic](screens/mechanic.jpg) | [The Fisherman](screens/fisherman.jpg) |
| --- | --- |
| ![Mechanic](screens/mechanic.jpg) | ![Fisherman](screens/fisherman.jpg) |
| ![Sitting at a bus stop](screens/rest.jpg) | ![Drinking water](screens/drink.jpg) |
| ![Opening the latch](screens/latch.jpg) | ![At the ferry](screens/ferry.jpg) |
| ![Steering through Wrenwall](screens/driver.jpg) | ![Closing in](screens/chase.jpg) |
| ![Vault](screens/vault.jpg) | ![Travel cases in the pickup](screens/pickup.jpg) |

[Start at the water’s edge](http://127.0.0.1:4173/#seed=Ember-Field&x=136035&y=1576004&z=17) and hold W to wade and then swim.

| [Wading into deep water](screens/swim.jpg) | [A sprint back through the snow](screens/alpine.jpg) |
| --- | --- |
| ![Hiker swimming](screens/swim.jpg) | ![Boot tracks in the snow](screens/alpine.jpg) |

## Watching wildlife

![Two roe deer in the grass at Briar Pass](screens/deer.jpg)

Look for crows on the roadside, foxes in gardens and roe deer in forest clearings. Reindeer favour cold uplands. Bats come out as the sun sets. Running, a passing car, nearby infected or a loud call can scatter a group. Crouch to get closer. The same seed, day and area determine which animals you can find. Their exact poses and paths are local to a visit.

If you have **Field glasses**, press **Shift+B** and zoom with the wheel. Centre an animal and press **E** to record its behaviour, time and position. **K** opens Photo mode at that magnification. **Keep print** also records a sighting when an animal is in focus. Open **J → Wildlife** to browse ten illustrated plates and map the last sighting. The pin marks the spot where you saw it. Animals can move away.

![Field guide with a sighting in the journal](screens/field-guide.jpg)

Bring greens, carrots, apples or pears to a farm. Stand still near a calm cow, pig or sheep and use **E**. A cow fills an empty bottle with whole milk. A pig uncovers two mushrooms and loose sheep fleece gives two reels of thread. Each animal accepts one snack per game day. Your journal and feeding history travel with the save.

In **Postcards → Outer Isles → Rime ice → The high table**, you start on the snowy plateau near a reindeer herd and a red pickup. All ten species can be hit in the game. Shots follow the animal’s animated shape, including reindeer on distant snowfields. Cars and trailers can catch a crossing animal in either direction. Birds and bats can clear the roof. [Wildlife interactions](Wiki.md#wildlife)

[Visit the flock](http://127.0.0.1:4173/#seed=barney&x=19231.9&y=20497.6&z=17&agl=2.15&yaw=265&pitch=-8&clock=604&sky=Clear&fov=41) in Exploration. Choose **Start game** and press **U** to land near five sheep. A hit scatters the flock. Look in **Tab → Vicinity** beside a fallen sheep for one raw steak and one reel of thread. If you already gathered its wool that day, only the steak remains.

An injured cow can scatter a herd. A fallen cow leaves two raw steaks. Cook them with potatoes and carrots for Sunday dinner. Sheep and cattle remember injuries for the day. Uncollected food can spoil while you're away.

## Road tapes

Look in car boots, on Night Owl Radio shelves and at tape exchanges outside homes. Each painted sleeve holds one of nine instrumentals. Pick a tape in the inventory or open **Shift+J**. You can play it on foot. In a car, the stereo also plays any tapes stored in that particular boot. Carry a favourite in your pack if you want to keep listening when you get out.

The journal remembers sleeves you found, even when the recording is back at camp. Move the position slider to seek. Choose **Repeat off** to stop after the final tape in your current collection, **Repeat all** to wrap or **Repeat track** for a single recording. The deck has its own level and follows the Music setting. The pause menu suspends playback. Saves include the recording, position, volume and repeat mode.

The pieces, credited to fictional in-world bands, were arranged and mixed for the game. Instrument samples are from the [Versilian Community Sample Library](https://versilian-studios.com/vcsl/) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE). The game includes the finished MP3s. No network access, Python or audio tools are needed to play. For the optional score build, install Python with NumPy, SciPy, SoundFile and imageio-ffmpeg. Run `python tools/audio/instruments.py .cache/samples` to download the pinned CC0 takes, then `python tools/audio/tapes.py .cache/samples assets/audio/tapes` to render all nine tracks. Append a zero-based track number to render just that track.

## Fly an aircraft

Open **M** and choose the plane symbol. Look for a **Lark 4** or **Tern Twin** on the apron at smaller airfields. **Find airliners** locates a terminal with larger aircraft such as the **Prism 70** or **Solstice 200**. In Exploration, **Travel to stand** takes you to the plane.

1. Approach the plane on foot. Aim at its body and press **E** to board.
2. Press **T** to push back and taxi to the indicated runway. Press **T** again to pause or resume. Steer with **A** and **D** when driving manually. Use **Z** to reverse.
3. Hold **W** on the runway. Move the mouse up or hold **Space** to lift off at the displayed speed. Once airborne, move left or right to bank and up or down to pitch. The amber dot shows the stick position. **R** centres it and the camera.
4. Press **=** or **−**, use the number pad **+** or **−**, or scroll to set cruise power in flight. Hold **W** for full power or **S** to slow down. **V** changes between chase and nose views. Hold the right mouse button to look around without steering.
5. Line up with the runway, reduce speed with **S** and move the mouse down or hold **C** to descend. Centre the stick and ease the nose up before touchdown. Brake to a stop, then press **E** to exit.

**Settings → Aircraft controls** lets you reverse the pitch direction or keep the mouse for looking around. **A/D** bank in the air, and **Space/C** climb or descend. Pressing a keyboard control clears the mouse command on that axis.

| Runway 30 at Foz do Monte | Taking off in the Prism 70 |
| --- | --- |
| ![White threshold bars and landing lights](screens/runway.jpg) | ![A regional jet climbing away from the runway](screens/airliner.jpg) |

## Fly over your seed

Press **U** in play or choose **Noclip** in the pause menu. The camera can move through walls, roofs and terrain. Survival needs, combat and the clock pause. Your save remembers where you are in the air.

* Steer with the mouse or arrow keys. **WASD** flies in the direction you look. **R** toggles level flight so you can look down and fly forward without losing altitude.
* **Space** or **E** climbs, **C** or **Q** descends. Hold **Shift** to boost from 38 to 192 m/s. Scroll or use **+ / −** to scale your speed up to 768 m/s with boost. Hold **Z** for precise movement at 5 m/s.
* **Home** returns you to takeoff. **K** frames an aerial photo. **U** lands on a clear surface at your chosen height. Fly just above a roof, into a room or down to a specific underground platform. If that level is blocked, move a little and try again. If the landing area is still loading, press **U** again to cancel.
* Vehicles stay parked where you took off. A travelling companion meets you when you land.

![The Hiker on a Northwick rooftop after landing from noclip](screens/metro-roof.jpg)

## Public transport

At **Wickhaven**, press **E** at lift A. Visit the underground shops or take the lift up to **S1 platform**. Press **E** again and pick a stop. In Exploration, **Ride S1** follows the moving train through Northwick. Switch cameras with **V**, cycle through 1×, 3× and 6× with **R**, pause with **Esc** or finish immediately with **Space**. **Fast travel** takes the same route in one jump. [Chapel Way and the four station lifts](Geography.md#city-levels) share the atlas's surveyed street heights.

At a working rail platform or ferry terminal, press **E** and pick a destination to see distance, travel time and arrival time. [Try the ferry crossing](http://127.0.0.1:4173/#seed=Ember-Field&x=212480.5938464&y=-146300.2535077&z=17). Fast travel advances the clock and loads the destination. Your vehicle stays parked. Underground station boards open a route diagram. In Survival you follow the tracks on foot.

## Worlds and saves

**New game** creates another survivor. The same seed repeats the map. Paste a view link to request a particular position. Starts can move to nearby suitable ground. Use **Saved games** to resume an existing run. After a solo death, **New survivor** keeps the map, mode, rules and character model, rolls a new start and resets inventory and progress. **Next horde** continues the current run with another round.

Explore **N → Places → Landforms** on `Halcyon` to visit [Brookfield Pinnacle and the disappearing stream](Geography.md#limestone-karst) or the [six tidal channels and barrier islands of Brierwood Delta](Geography.md#river-deltas-and-barrier-islands).

Try **N → Places → City levels** on `Halcyon`. Choose **138 Kirkden Street** and **Travel here**. Follow the two flights through the split-level house to the raised garden, or inspect the [shared elevation model](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Elevations.md) and the map section.

The [map integration](Geography.md) uses the pinned [Elsewhere submodule](https://github.com/BarneyChambers/Elsewhere) in both the 3D world worker and the bundled 2D viewer. The local map and atlas use the survivor's coordinates. Use **Saved games** to resume a different survivor. **Export save** in the pause menu makes a portable Elsewhere world file with a 3D progress record. **New game → Load file** accepts that file or an Elsewhere save without a survivor. Death ends the current local run.

**Save and quit** waits for a confirmed write. If saving fails, you can resume, retry or export before leaving. **Continue** checks both the local checkpoint and the saved games list for the latest revision. If another tab has the survivor open, storage is only partly readable or the browser cannot lock the save, you can open a separate copy. Close the other tab and reopen the original to continue in the same slot.

**Load file** offers to open the survivor as a separate copy. This also works for a backup exported before death. **Explore world only** starts a fresh character at the file’s map location. If the map opens but the survivor data is incompatible, you can choose to explore or cancel. Your existing survivors stay intact.

The game saves your destination, floor, travel mode and position in a journey. When you resume, it checks the route against the map before restoring directions. If a transfer changed or the route cannot be rebuilt, the pin stays in place. Open the field map to replan. Earlier backups may only contain a pin or street line.

The atlas can open low and high lake surveys. These use different shorelines. Open them in Elsewhere and keep the current lake stage for 3D games.

**Export save** suggests a filename starting with **Elsewhere-3D-backup-** followed by the UTC date, time and a short code for the run or copy. The file includes the map seed, location, inventory, journal and other progress. Keep it private. The export works from **Saved games** even without 3D graphics. **New game → Export latest save** shows the saved world and survivor for review before downloading. The seed field only affects a new start.

A large run shows a reminder on pause from 6 MiB. Files up to 8 MiB use the original format. Larger documents are compressed without dropping progress and need a compatible game or viewer. The final JSON must still fit 8 MiB and the expanded document must fit 32 MiB. The browser may have less storage. If export fails, keep the local survivor and the last working backup. Avoid clearing browser data.

Export a backup before changing builds. This build accepts the older single dates. Once you combine portions with different dates, use this build or a compatible newer one to open the save. Older builds cannot read mixed dates.

Keep a copy of the game and atlas with your exported world. Each file records its world generator version. If the game asks for a matching build, open the saved HTML from that version and use **New game → Load file**. New local saves remember their map version. If you choose **Continue** after a map update, you can play a separate copy on the new map or keep the original for the matching game version. Older local saves without a recorded version still open on the current map.

Before its first save, the copy looks for clear ground if a new wall or building blocks a survivor on foot.

If a bridge has moved, leave **Find a dry bank** checked to start on a bank with a walkable route to a public road. Nearby loose supplies and the starter pack can come ashore with you if they fell from the old deck. Older saves can record the nearest road even when you were swimming. Clear the checkbox to resume in the water. New saves remember when you're swimming.

If a new wall traps your car or attached caravan, or the bridge under it is gone, the game checks for a clear lane within 48 metres. It keeps the passenger and the caravan with you. Parked vehicles and bicycles stay where they were.

If the game cannot place you safely, it stops loading the copy. You can still open the original save in its matching game version.
