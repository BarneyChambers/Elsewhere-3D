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

In a narrow or short window the chart stays visible while you change sections. **Map** has the direction and zoom controls. **Find** opens the place list, including **Military areas**. **Route** shows directions and travel modes. Look under **More** for your location, coordinates, fuel and airport searches, and the world atlas. Underground, choose **Rooms** for the room list and lift guide or **More → Surface map** for outside routes.

With a touch screen, tap once to set a waypoint, drag to move the map or pinch to zoom. With the keyboard, use the left and right arrows on a section button to switch sections, then Tab to reach its controls.

Press **M** to open the local street map. North is up. On the focused map, the arrow keys move the centre by the **Step** distance, **+** and **−** zoom, **Home** returns the centre to you, **Enter** pins the centre and **Delete** clears your waypoint. **Esc** closes the map.

Use **Tab** to reach the same controls as buttons. Under **Nearby and saved places**, choose a landmark, companion, field note or current objective. Choose **Pin selected place**, then **Walk route** or **Drive route**. If no route is available, your pin stays in place. Choose another destination or try the route again.

Distances and directions are measured from your survivor, even after you pan. A screen reader can read the focused controls, centre, waypoint and result. While you pan or zoom, the map waits for a pause before announcing the new view. The list includes up to 32 nearby labels. Move the centre or zoom to find more. The drawn terrain, live movement and the separate world atlas still need visual inspection.

## Keyboard controls

Open **Settings → Keyboard controls** before starting or from Pause. Search for an action or expand its group. Choose its main key or **+ Add** for a second key. Press a key, or hold Shift and press another key. To bind Tab in play, choose **Use Tab**. Escape cancels the change.

Conflicts name the action and the screen where the two keys overlap. **Swap keys** appears only when both commands remain reachable. A driving key can also be a walking key. You can set different keys to assign and clear each action bar slot. Select a second key to remove it. **Reset** beside an action restores just that row. **Reset all keys** restores the original keys and keeps the current keyboard labels. **Settings → Reset** also restores the US labels and your other preferences.

Choose English US, English UK, French AZERTY or German QWERTZ labels. Key positions stay in the same place. The US movement keys **W A S D** read **Z Q S D** on French AZERTY. These guides show the default US keys. Search **Field guide → Controls** in the game for your current choices. In compact slots **N1** means number pad 1 and **⇧** means Shift.

Escape always goes back or cancels. Tab and Shift + Tab move between controls. If you opened your backpack with Tab while using mouse look, press Tab again to return to play. Start with Shift + Tab or open with I to navigate the backpack by keyboard. Enter activates focused buttons. Text entry keeps its normal keys. Your keyboard choices belong to this browser on this device. Changing computers or switching to a copy of the offline game can start with default settings.

## Hold and toggle controls

**Settings → Hold and toggle controls** changes how aiming, guarding and movement work. The options stay on this device. The controls below describe the defaults.

- **Backquote** dodges backward on foot. Hold a movement key for another direction. **Backslash** shoves without a ranged item. Both still cost stamina. You can lengthen the double-tap window or turn it off.
- With a ranged item equipped, **End** toggles first person and **Page Down** toggles shoulder aim. You can also choose a longer tap window for **Y** and right mouse, a toggle for either view or hold-only shoulder aim. Guard has separate hold and toggle options.
- Forward, sprint, slow walk and steady aim can each toggle. Press the same key again to release it. Toggle steady aim ends when your breath runs out. When forward toggles, double-tapping forward no longer triggers a dodge.
- In a vehicle, forward controls the accelerator. The handbrake and rear view can toggle too. **S** or **Space** releases a toggled accelerator. A vehicle can keep rolling. **Backquote** applies accelerator and brake together for a burnout.
- At the helm, **Boat controls → Match movement toggles** applies your forward, slow walk, handbrake and rear view preferences to **W** ahead, **Z** harbour speed, **Space** brake and **C** rear view. **Toggle all four** switches just those four boat controls to single presses. Hold **S** for astern and **A** or **D** to steer. See [At the helm](Helm.md#drive) for stopping and practice.

Check the active controls beside your condition. Opening a menu, changing transport or leaving the game window clears movement toggles.

### One key at a time

Press **Insert**, release it, then press a key shown in **Shift shortcuts**. There’s no time limit. In a car, **Insert** then **F** switches the high beams. In your backpack, **Insert** then **1** clears the first action bar slot and leaves the item in the bag. Existing Shift combinations still work.

The list follows your activity and assigned keys. Use **↑** and **↓** to browse, **Enter** to choose, or tap a row. On longer lists, **Tab** reaches search. **Esc** clears a search, then closes the list. Opening the list releases movement controls and pauses solo play. **Online, the world stays live.**

If your keyboard lacks Insert, reassign **Shift shortcut list** in **Keyboard controls** or choose **Also right Shift** or **Also left Shift** in **Hold and toggle controls**. Press and release that Shift key on its own to open the list. Use the other Shift for sprint or steady aim. Choose **Off** to disable the list.

**Dodge direction** has two other options. With **Last movement**, tap and release a direction, then press **Backquote** to dodge that way. With **Choose after pressing**, press **Backquote** first. Use a listed movement key or select a direction with the arrow keys and confirm with **Enter**. **Esc** cancels. Holding a direction still works immediately in either mode.

Open **Try controls safely** under **Hold and toggle controls** to practice with your own keys before starting. Choose an activity, focus the practice button or boat controls and follow the instructions. You can also tap buttons. The result appears below them. The sample character uses a separate backpack.

To change a key, choose **Edit list key**, **Edit dodge key** or **Edit boat keys** below your result. The keyboard editor opens at the matching action. Changes here apply in play. Choose **Done** to return to the same activity and try the new keys.

## Controls

Open **Field guide** from the main menu or Pause. Search **Actions, items, settings and game modes** for equipment, activities or a setting. The **Controls** section also lets you browse by activity. Each group shows its own shortcuts. A key can do different things on foot, in a vehicle and in a menu. The guide reflects your current hold, toggle and tap settings.

On foot, aim at an object and press **E** to use it. When several objects are close, **[** and **]** cycle through reachable targets. Check the direction, distance and marker, then press **E**. **Esc** cancels the selection. If the target moves away or the action changes, choose again.

In **J → Skills**, open the XP line to see what the next level changes. **J → Condition** shows recovery advice and explains infection, exposure and mood. Shortcuts for risky provisions open the pack first. Check the predicted illness before eating or drinking.

| Default US input | Action |
| --- | --- |
| WASD, mouse or arrow keys | Move and look around. Turn off **Settings → Capture mouse** to drag instead. With mouse look active, **Tab** opens your backpack and a second **Tab** returns to the camera. **Escape** or **I** also close the pack. Switching windows releases the cursor. |
| Shift, Z, C | Sprint, slow walk, toggle crouch. Hold Z while crouched to creep more quietly. Hold Shift while crouched to sprint low at a cost of stamina and noise. |
| Space | Jump, vault a fence, climb a parked vehicle or a clear solid surface up to 1.25 m high. Dodge while guarding. In water, release movement and tap Space to face a checked bank. |
| Backquote, double-tap a direction | Dodge |
| Backslash, middle mouse | Shove without a ranged item |
| Right mouse or Y, V | With a ranged item, tap to toggle first person or hold for shoulder view. Otherwise hold right mouse or press Y to toggle guard. V changes shoulders. |
| End, Page Down with a gun | Toggle first person or shoulder aim directly |
| Hold Shift while aiming | Hold your breath to stop sway. Release to recover. |
| E, F in a container | Interact, take all |
| Left mouse or T | Attack with a weapon or empty hands. With a supply in hands, hold to drink, eat or apply it once. |
| 1–0, −, =, G | Use an assigned action. In Tab, select an item and press its slot key or drag it onto the bar. Right-click or Shift+key clears a slot. New weapon pickups fill empty slots in order. |
| X | Empty hands or last selection |
| R, Shift+R | Reload an equipped gun. For first aid, press Shift+R to draw a useful dressing and press again to apply it. With no gun drawn, R works too. |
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

For vehicle controls, see [driving and repairs](Driving.md), [riding a bike](Driving.md#riding-motorbikes-and-bicycles), [mounted weapons](#mounted-weapons), [flying a helicopter](#fly-the-kestrel) and [flying a plane](#fly-an-aircraft).

## First expedition

In **Survival settings**, choose **Cross country**, **Open roads**, **Last light** or **After the grid**. You can also set how long mains power and water last, how fast hunger and thirst build, how quickly you learn and how many infected inhabit the world. Those choices stay with your survivor.

Choose **New game** and preview the Hiker, Mechanic or Fisherman. Enter a seed, leave it random or paste an Elsewhere view link to request a particular start. Share a seed for the same geography. Share a link for the same location. Export a save for the same survivor.

**Before nightfall** appears at the top left of a new Survival game. Follow the gold arrow and distance to a home or other melee source. Face the door and press **E** to open it. Use **Tab → Vicinity** near the trunk or bag. If the first trunk is empty, check the next lead. Once you take a melee weapon, follow the tracker to a police locker, sporting arms rack or the marked relay shipment. The marker moves from the door to the container when you enter. Take the gun **and ammo** and press **R** to reload. Finding a gun early counts too.

Open **M** and choose **Route** for walking directions to the objective. Clear an existing waypoint first if you want to follow the quest instead. Your supplies and relay mission remain available throughout.

- **Survival** follows a supply trail to a damaged radio relay. Pick up the marked supplies, restore the signal, defend the relay and follow the voice on the other end. Search buildings for equipment and materials. Carrying weight, exposure, thirst, hunger, energy, bleeding and infection affect the journey. After travelling over 2 km from the current signal, open **J**. **Locate signal** shows the original destination in the atlas. **Tune local relay** chooses a nearby mast until you activate one. It keeps your items and leaves already searched supplies behind. **J** lists nearby supplies you dropped or stored. If the marked cache runs out, follow the objective to the mast. Press **E** to open its service panel, then **E** again to start the broadcast. The spares stay at that mast.
- **Horde** starts with up to 250 infected in pursuit and equipment ready. Each infected gets its own pursuit speed between 20% and 99% of your healthy sprint (1.14–5.63 m/s). It keeps that pace after dark and across saves. Fatigue and injuries can cost you the lead. Clear the streets and start the next round. Fallen supplies last through the following round. If your starting point has no reachable opponents, the game looks for a dry street in the same world before the round begins. Moving during a round preserves the number of surviving opponents. The counter shows this round’s defeats.
- **Exploration** lets you walk, swim and drive without infected or lethal survival needs. Open the world atlas to travel. Try [the pickup in Wrenwall](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17) or [the vault beside Kirkbridge Close](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721037.3055&y=8773145.3245&z=17) on a running local server.

### Playing a Horde set

For a civilian start, choose **New game → Horde → Horde pace**. **Practice** caps each round at 40 infected and runs at three quarters speed. **Build up** starts at 25, adds 25 each round and resets after the tenth round. **Standard** starts at up to 250. Both Glenfield starts use Standard. Tight spaces can admit fewer.

Clear ten rounds to finish a set. Each cleared round banks one point per infected. Choose **Next horde** for a standard round or choose a challenge to start it straight away. Each challenge doubles the round’s points if you meet the bonus target. Missing the bonus still lets you clear the round.

- **Hold the line** · Stay inside the dashed circle.
- **Beat the clock** · Watch your back for a column and finish before time runs out.
- **Streak** · Chain takedowns within three seconds of each other.
- **Courier** · Choose **Stay here**, get onto a clear street on foot, then open **Esc → Round results & next horde**. Reach the marked dispatch and return. Stay within 2.25 m of each stop for one game second. Finish the trip before the last kill. Clear the wave for bonus ammunition and double points. Moving to a new town or enabling noclip abandons an unfinished delivery.

If the last few infected scatter, follow the compass bearing and check the floor cue. Open the round history to compare when you first came under attack, the health left at the clear and how long the last group took.

Targets get harder through the set. **Stay here** gives you time to prepare. Return through **Esc → Round results & next horde**. After ten clears, you can keep playing or open **Replay the opening** and choose **Save and replay** to keep the winner and compete against its score in a fresh slot. Replay needs a known starting point and a safe seat.

### Glenfield in Horde mode

In a solo game choose **New game → Horde**. Under **Glenfield · 250 infected**, choose **[MX-4 Sentinel](http://127.0.0.1:4173/?visit=sentinel-horde&survivor=choose)** to start at the wheel on the motor pool lane or **[Kestrel gunship](http://127.0.0.1:4173/?visit=gunship-horde&survivor=choose)** to hover above the helipad. The links open the same choices on [a local server](../README.md#run-locally).

The first round brings **250 infected**, including **62 heavy guards**. Press **Y** to track a target, then hold the left mouse button to fire. If the crowd moves below the gun, hold **S** briefly to reverse or fly backwards. The [weapon display](#mounted-weapons) shows how many infected remain.

Clear them all to see your time. Choose **Stay here** to explore or **Next horde** to call in another wave. If you’re still driving the MX-4 or piloting the Kestrel, **Next horde** refills that vehicle’s gun and explosives and clears its heat and cooldowns. Parked vehicles keep their remaining supplies. You can save mid-round and return to the same attackers and ammunition.

### Military bases

Press **M**, choose **Military areas** in the place list, then **Find Command within 80 km**. On a small screen, open **Find** first. The map previews the closest confirmed Command post to your survivor. Choose **Inspect** for the site name and facilities, or **Pin place** to replace your waypoint. You can still select other loaded posts such as Airlift or the Motor Pool directly from the list.

To search from a different location, press **N → Places → Nearby → Military areas**. Move the World atlas to the area you want to search, set the radius to **80 km**, select a result and choose **Set waypoint**. In Exploration you can also use **Travel to centre**. Atlas results mark the outer military area. The local map checks where buildings could actually be placed.

Choose **New game → Military base**, pick an entry point and press **Start game**. Each starts a new Survival run at Halcyon’s Glenfield Military Area. With [the local server](../README.md#run-locally) running you can open any of them directly.

- **[Command](http://127.0.0.1:4173/?visit=military&survivor=choose)** starts at the south gate. Follow the objective to the black case in bunker 00, then look for the B-40 lift on the right.
- **[Airlift](http://127.0.0.1:4173/?visit=airlift&survivor=choose)** puts you beside a [Kestrel UH-7](#fly-the-kestrel). Press **E** and hold **Space** to climb.
- **[Motor pool](http://127.0.0.1:4173/?visit=motorpool&survivor=choose)** starts by the cab of an [MX-6 troop truck](Driving.md#military-vehicles). Press **E** to board and **W** to pull away.
- **[Sentinel horde](http://127.0.0.1:4173/?visit=sentinel&survivor=choose)** puts you at the wheel of an MX-4 as 32 infected charge down the motor pool lane.
- **[Gunship horde](http://127.0.0.1:4173/?visit=gunship&survivor=choose)** starts you hovering over the helipad with 36 infected approaching the crossing.

These two Survival encounters scale with **Infected presence**. The counts above assume 100%. Keep infected enabled to play. After the fight you can keep exploring Glenfield. For a timed round, choose [Horde mode](#glenfield-in-horde-mode).

Press **M** for the field map. Follow the striped service roads or look for gaps in the outer wire. The stock belongs to the physical case. Taking it empties it for everyone in a shared world. In browser-hosted co-op, stay within 96 m of the host to claim the command case or the B-40 reserves.

| Code | Where to search |
| --- | --- |
| **00 Command** | Pass between the open blast doors. The black case with gold chevrons sits in front of six monitors. The side door behind the bunks provides a second way out. |
| **01 Airlift** | Check the arched hangar and freight yard. The helipad has a Kestrel and a medical cache. |
| **02 Field Hospital** | Look for red cases under the canvas crosses and a weapon case by the helicopter. |
| **03 Barracks** | Check the tent aisles, signals building and freight containers. |
| **04 Motor Pool** | Check the hangar and cargo stacks for ammunition and equipment. The four marked service bays offer fuel and repairs. |
| **05 Signals** and **06 Supply** | On the outer approaches, use the radio dishes and stacked cargo as landmarks. Each post has weapons, field kit, medical supplies and rations. |

**Watch the armour.** Heavy weapons specialists wear broad plates and goggles. Bomb disposal guards have deep visors and padded limbs. Armoured combat engineers carry twin air cylinders behind a blast suit. These three outfits withstand five times the damage of an equivalent unarmoured infected. Headshots still help. Ordinary soldiers and spare vests carry no extra resistance.

**Make room for the prize.** Open **Tab → Vicinity** and use **Wear set** before **Take all**. The supplied rucksack expands your carrying capacity. The command case contains heavy plate, a heavy helmet, a rucksack, two thermal field rations, medical supplies, 240 rounds and one of four weapons. The draw can give you an M134 Minigun, FGM-148 Javelin, Mk 19 or M2 Browning. Other cases carry service, precision and support weapons, armour, clean water, stew, porridge and medical kits. Open hangars, tent interiors, offices and the bunker shelter you from rain and snow. The yards remain exposed.

#### Mounted weapons

Drive an MX-4 or pilot either Kestrel. Fire in chase view or press **Y** to follow a visible infected through the gunner sight. After a kill, the sight looks for the next target. The MX-4 turret turns a full circle. In the Kestrel, turn with **A/D** to bring a group behind you into view.

| Default control | Action |
| --- | --- |
| **Y** | Enter or leave the gunner sight |
| Mouse or arrow keys in the sight | Aim manually. In the Kestrel, keep flying with the keyboard. |
| **Home** | Resume tracking or select the next visible infected |
| **Page Up** | Switch between 1.5× and 3× magnification |
| Left mouse button or **Enter** | Hold to fire the MX-4 cannon or the Kestrel rotary gun. Release between bursts to cool it. |
| Middle mouse button or **Backslash** | Launch a grenade or rocket. Right-click also works in the sight. |
| **End** | Rearm from your pack while stopped on the ground |

The bar under the gun shows heat. When **Cooling** appears, wait for the gun to cool or switch to explosives. The bar under the grenade or rocket count fills when the next shot is ready. Aim at an infected or the ground beyond the vehicle. Explosives stay in the rack if the impact would be too close. Walls and roofs can shield a group from the blast.

Each MX-4 starts with **480 rounds and 10 grenades**. Each Kestrel carries **900 rounds and 14 rockets**. Reloading draws from spare rounds in your ammo pouch and leaves loaded magazines alone. The MX-4 takes rifle grenades or Orchard grenades. The Kestrel takes anti-tank rockets. Switching vehicles or reloading a save preserves the ammunition left in each one.

For a refill, search the **hangar armouries** at Command, Airlift and the Motor Pool or the **helipad armoury** at the Field Hospital. Each carries 192 rounds and three Orchard grenades. All three hangars also have three rifle grenades. Airlift and the Field Hospital each have three anti-tank rockets. Take the supplies into your pack, get back in and press **End** before moving off.

#### The B-40 command reserve

Inside **00 Command**, face the blue lift doors on the right wall and press **E**. The lift descends 40 m. Check the directory at the landing. Each new run changes the outer walls as well as the rooms. You might find an L or T, twin or offset wings, a horseshoe, three wings off one spine, a loop around solid rock or a columned concourse. Wing lengths, room sizes and door positions vary. The lift stays directly below Command. Returning to your run keeps the layout and the supplies you left behind.

**A · Personnel** serves the clinic, mess and barracks. Cross to **B · Logistics** for the workshop, generator and guarded stores. Every room opens onto a hall. You can reach the vault without passing through another room.

Press **M** for the floor plan. Select any room on the plan to zoom in. The numbered list tracks the marked cases. The **Clinic** has medicine and water. The **Generator** room holds field supplies. Look for a sealed armoury in the **Quartermaster** room and another inside the **Vault**. Search both vault cases for rare weapons, three trauma capsules and five thermal field rations. Look for a loose ventilation panel in a service room to find the sixth case.

Keep enough medicine for the return trip. Follow the blue arrows or choose **Show lift route** on the floor plan to trace a path back on your minimap. Face the call panel and press **E** to return to Command.

### Raiders and getaway drivers

In a solo game choose **New game → Raider house** or **Getaway**. These are two Survival starts in Halcyon. You can also follow the local links below with the game server running. A new start creates a separate survivor.

- **[19 Hartwick Way](http://127.0.0.1:4173/?visit=raiders&survivor=choose)**. Look for the red **KEEP OUT** sign. Walk towards the door to test the warning or stay back and press **Q** to draw out a scout. The arrow points to where the warning came from. You have 5½ seconds to back away from the crew. Wait for **Standing down**. Hitting a defender ends the warning immediately.
- **[Marham Road](http://127.0.0.1:4173/?visit=getaway&survivor=choose)**. Keep infected enabled. Face the oncoming car and wait on the pavement. When the hazards flash, move to the driver’s door and press **E** to take the car. You need a clear exit for the driver and a speed below about 14 km/h. Use **W** to pull away before the horde catches you.

**Get past a patrol.** Groups of two to four guard selected homes. Watch the windows and wait for a guard to turn. Crouch with **C**, keep the torch off with **F** and hold **Z** to move slowly. Darkness and rain help. If the amber eye starts to fill, break sight. A guard who only caught a glimpse may come to check that spot.

**Draw them out.** Sprinting, opening a door, firing or calling out can give you away. From cover, aim down an empty street and press **Shift + G** to throw a noise lure. It rings for eight seconds. A scout may follow the sound while someone else covers the house. Infected can follow it too. Listen for the crew’s whistles or enable **Sound captions → Warnings**.

**Break a pursuit.** Raiders can open doors, climb stairs, fire through glass and circle around cover. Use masonry to stop bullets or smoke to break sight. Keep moving quietly while they search your last position. A loud escape can put them back on your trail.

**Fight the crew.** Watch for a flinch or a pause to reload. A close shotgun blast can take off an arm or leg. A guard with one arm can still shoot and a limping guard can still follow. Gunfire draws infected, which can force the scouts to retreat. Search each body with **E**. Look for the chief’s weapon and armour or a rucksack, and for serum on a medic. If you leave gear behind, look for a bag at the same spot after the body disappears.

A getaway is rare. It needs time on the streets, a populated district, a clear approach and enough infected to give chase. If you shoot the driver through the glass, the car can coast beyond the body. A driver pulled out alive tries to escape on foot. Both can leave a weapon, ammunition and road supplies. [Driving and vehicle recovery](Driving.md#the-streets-after-the-outbreak) work as usual once you take the wheel.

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

If you get separated, open **J → Crew**. Choose **Find a meeting point · Halfway** or **Meet at camp**. Check your path (solid) and your companion’s path (dashed) before you **Agree to meet**. The sketch faces north outdoors. On stairs, it shows the floors from the side. The ring marks the shared landing. **Trace my walk** replaces your waypoint with directions. **Locate** marks your companion’s actual position.

If a door closes or danger gets too close, check on your companion and choose **Check the path again**. If you can’t reach the same spot, use **Find a dry approach**, open the gate or find a crossing. At the meeting, press **E** to talk and decide whether to **Walk on together** or **Keep watch here**. Setting a new watch replaces the previous one.

A ticket warns you when a follower cannot board with you. Choose **Find** to regroup, or **Travel alone…** and **Leave them waiting** to go on without them. Return to their marker and ask them to follow again. They keep their injuries and pack.

![Two survivors in the pickup on Prince Road](screens/passenger.jpg)

Try [meeting Ari on the Rye seed](http://127.0.0.1:4173/#seed=Rye&x=-3959355.630661837&y=-10468819.43841956&z=17). Walk forward, press **E** to talk and **K** after the conversation. In Photo mode, the **Frame** menu can centre a portrait on either survivor or frame both of you. Adjust **Depth blur** to soften the background.

![Ari outside a shop in the Rye world](screens/ari.jpg)

### Compare two photographs

Press **K** beside a vehicle or your companion. Under **Compose → Frame**, try **Fit again** or change sides. **Profile** shows a vehicle from the side. Walls and nearby objects can limit the view. Hold angle **A**, change the light or move the camera, then hold **B**. Choose **Split A/B** and drag the dividing line or use the slider. **H** hides the controls. **Save photo** exports the current picture without the guides or the comparison.

With a camera in your pack, add a title and **Keep print**. Find it under **J → Album**. Return to the same spot and use **K → Compose → Local prints** to **Load angle** or **Try light**. After a reload, the comparison uses the smaller album picture. A print remembers its composition. A moving subject can leave the frame.

### First light

Finish **The last round** by calling the shelter or delivering a meal. Talk to your companion again. Nell has water, Lev has blankets and Kit has a field kitchen. Each needs help finding the way in. Open **J → Crew** to see who is still waiting and pin the next stop. Choose a method for each driver.

- **Place a route lamp** · Reach the crossing together. Stand within 3.5 m on the same side, face clear ground and crouch with **C**. The shelter provides the lamp. Taking too long prompts a call that can draw infected.
- **Guide by radio here** · Stay together on foot within 6 m of the post. Keep the bearing inside the green compass brackets while the bar fills. Looking away pauses the signal. Listen for the two pulses.

Talk to your companion to change plans if a crossing is blocked. The earlier shelter call saves two seconds on each radio fix. A meal buys ten extra seconds before a late call. Mixing the two methods gives a different ending. The extra supply joins your companion’s daily choices. You can still take just one item each day.

You can ask for **one favour** across all three drivers. A guide can find a shorter walk when one is available. A harbour hand can cover the second radio pulse if asked before halfway. A mechanic can brace an aerial, widening its angle while you stay crouched and still.

### The return ticket

After the third cart, open **J → Crew**. Each driver has a message. Talk to your companion and choose one. You can sign for it in either of two ways.

- **Two tickets home** · Take a scheduled passenger service together. The first completed leg is printed on the ticket. You can transfer again before asking for a handover. Walk to the meeting point together, then talk to sign.
- **The street answers** · Ask for a nearby crossing. Stand still together within 5 m for eight seconds, then talk to sign. The first signal can attract infected. Move a blocked post without losing your progress.

Your companion remembers a watch location, past journeys, supplies and reunions. Read the completed reply in Crew.

### Relief posts

In Survival, stand outdoors, face a clear patch of dry ground and choose **J → Posts**. Confirm to raise the home pennant just ahead on the right. Face the pouch and press **E** to open it again. **M → Home and crew** lists your home and the three most recent road posts.

Each handover offers a choice. Supply one listed bundle at a post, or carry the dispatch across the dashed gold ring on the map. Walk, drive or ride in any direction. Get out on dry ground and select **J → Posts** to sign at an existing post or raise another one. The distance is measured between pennants. Turn away from the centre to put the new post outside the ring.

For a difficult verge, use **Find clear ground**. **Face this spot** turns you towards a suitable site within reach. **Guide me there** marks a longer walk. Follow the trail, then open **Posts** again to check the site and raise the pennant. The map keeps your previous pin in **Return trips**.

| Choice | Pay | Time |
| --- | --- | --- |
| Supply a bundle | 2 stamps | 10 minutes |
| Work in the yard from the fourth handover | 1 stamp | 55 minutes with raw materials, 15 with a finished piece |
| Deliver within three game hours | 2 stamps | 5 minutes to collect, 5 minutes to sign |
| Deliver later | 1 stamp | The dispatch stays in your book |
| Cover a shift after missing a day | No stamps | 60 minutes |

The next handover opens at midnight or six hours after the previous one, whichever comes later. The request waits for you. If you get stranded, **Withdraw dispatch** leaves the request open. On clear ground away from other posts, use **Move home post here**. The move takes 20 minutes. Your stamps, letters and road posts stay with you.

After three signatures, **Posts → Yard** rotates between a pottery, rope walk, paving yard and glasshouse. Bring two measures of clay, rushes, gravel or sand, or the prepared piece on the slip. **Gather** spends ten minutes and the daily pick on this square. You keep the goods until you confirm the shift. The shift signs today's request. The crew sends the regular order for you. You can buy timber for a stamp at Stores.

Spend stamps at **Stores** before you reach 12. New supplies unlock at 3, 7, 14 and 21 signatures. After each group of seven, check **Letters**. Help the high street, the ferry and the radio loft to earn all three illustrated cards. You can start another round after the 21st handover. The book keeps your last three completed cards, current progress, total signatures and distance.

If a full pack leaves you hungry or thirsty, use **Posts → Stores** at a pennant. A mug of water or a bowl of beans costs one stamp. Eat or drink it there. You keep every item in your pack.

### Planning the next twelve hours

In Survival, choose **J → Condition → Plan the next 12 hours**. Compare staying where you are, going indoors and walking outdoors. The lines show health, warmth, water, food and energy. Check the first warning, see which food will spoil soon and use the shortcuts to open your pack or plan a fire.

Each estimate uses the local weather and your current clothing. It assumes you stay awake without meals or treatment. A fight, a new shelter event or a change of location can alter the outcome. When you confirm a timed post job, check for a health warning first.

## Lanterns and night runners

In Survival, dusk and dawn follow the sun at your location. **Nightfall in** under the compass counts down in minutes and seconds of play. The watch turns orange and sounds a bell at one minute, then tolls again with ten seconds left. The last five seconds tick down. At sunset, the watch switches to **Dawn in**. The clock pauses with a solo game. Travel, sleep and changing latitude can change the time left.

**City streets stay crowded day and night.** At full Infected presence, Survival aims for 200 living infected on the surrounding streets, plus residents inside buildings. They gather along pavements, crossings and footpaths. Their numbers scale with your presence setting. As you move, the game fills streets ahead out of sight. It needs clear, dry ground beyond the reach of camp lights. A blocked street or a fight with bodies still on the ground can leave fewer places available. Kills and wounds survive a return trip.

Outside the city, smaller settlements can draw up to ten times their daytime numbers at sunset. An isolated farmhouse draws far fewer visitors. Expect a few scattered wanderers in deep woods and open country. A visitor you kill stays dead for that night, even across midnight and reloads.

At speed, watch both verges. A loud engine can draw infected out of side streets and across your lane. Busy roads have more people along the shoulders than remote tracks. Slow down early if you need a clear stopping distance.

At dawn the visitors leave once they lose interest and move out of sight. Anyone already chasing you can keep chasing. The next sunset brings a fresh group. Underground packs, relay reinforcements and challenge waves have their own counts.

At night, infected react to sounds from 2.5 times as far away, keep searching for 2.5 times as long and recover between attacks 2.5 times as fast. The fastest fifth can outrun a healthy sprint for a short chase. They start to tire after 80 metres of hard running and settle back to their usual pace by 140 metres. They recover while walking or standing. A closed door still breaks sight and a thick wall muffles your footsteps.

### Pack for the night

In a Survival game with infected, open **Tab → Find items → List → Night kit**. The kit checks the entrance and broken ground-floor windows of your current shelter. It can also see a teammate's placed light if it covers your position. A fire that will go cold before dawn needs a backup. A lamp in your pack still needs to be placed.

Choose **Track shortages** to add the missing items or recipes to your shopping list. It keeps your other targets and any coins you set aside. Choose **Supply run** for places to search or **Shop route** for advertised stock within your budget. The list stays personal in co-op. Check the kit again when you move to a different building.

**Through dawn** estimates how much food and water you'll need to stay above the recovery thresholds if you stay awake indoors. It counts only safe portions that keep until dawn and leaves ingredients for your other recipes. A salty snack can increase the water you need. Running or travelling in heat can cost more. Injuries and illness can still prevent healing.

### Look through a closed door

Stand still on the inside of a front door or flat entrance. If you can see the viewer and reach it, **Shift+L** or the **Peephole** button lets you look outside. Press **]** to select the door if a light switch is closer. Use the look keys, drag, or move the captured mouse to scan the edges. **Esc**, **Shift+L** or **Lower** brings you back.

Time keeps running. A warning appears as the latch weakens. On the last hit, the door opens and the camera returns to your survivor. If boards block the viewer, stay in cover.

### Keep the entrance lit

New survivors carry a **watch lantern** on a belt hook. On foot, press **Shift+F** or open **Tab → Belt hook → Watch lantern → Place**. Move to line up the preview, then press **E** to set it down. Face it and press **E** to pack it again. With no lantern in your pack, **Shift+F** opens its recipe. Craft another with one battery, one wire and one scrap metal under **B → Camp**. Save a separate battery for the radio mast.

The gold preview circle on the minimap turns green when the lantern is in place. Each lantern prevents new infected spawning within **24 metres on its floor**, even after a power cut. Lit campfires cover **8 metres** until they go cold. Existing infected can cross either boundary. Check the rooms before settling in, seal doors with boards and patch broken windows. In [co-op](Multiplayer.md#build-and-drive-together), your teammate’s lights can protect you too.

For a path, make **three marker lamps** with one battery, one wire and one tape. Each covers 12 metres. At a workbench, two lanterns, electronic parts and scrap metal make a **twin work light** for 34 metres. Combine the twin light, a battery station and two scrap metal for a **balloon light tower** covering 48 metres. Check service stations and boat stores for markers, timber yards and electrical stores for work lights. All four lights can be packed and moved. The preview shows the model and the area it will cover before you spend the item.

During a power cut, open a refrigerator and fit one battery for **12 hours** of cooling. Or connect a **battery station** to power the lights, electric hobs and refrigerators on that floor for **24 hours**. Check electrical stores or build one at a workbench with three batteries, two electronic parts, two wires and scrap metal. Use **Tab → Battery station → Connect to floor** indoors. You can set it up in the last twelve hours before the outage and keep the full day of backup. Light switches still work. Use a watch lantern to keep new infected away.

You can stay up all night. To sleep when infected are nearby, get indoors. Close the front door and board any broken ground-floor windows. A nap outdoors can end abruptly at sunset. If an infected is within 15 metres, even a sealed building is too dangerous for sleep.

### Nightfall at 16 Crowood Place

Choose **New game → Nightfall → Start game**, or [open Nightfall on your local server](http://127.0.0.1:4173/?visit=nightfall&survivor=choose). Leave infected presence above zero. You start a separate survivor in Northwick, facing the blue front door of 16 Crowood Place. The bell will ring in **75 seconds**.

1. Walk up to the door and press **E**. Step through and turn to face the open door itself. When you see **Close**, press **E** again.
2. Face the closed door. Open **Tab → Door boards → Place** and press **E**. This start includes one set of boards.
3. Turn back towards the hallway. Press **Shift+F** and aim at clear floor away from the entrance. Press **E** to place the lantern.
4. Press **C** to crouch. Watch the street through the windows. The first sunset bell draws the infected to the street where you started. They can find you by sight and sound.

At sunrise the radio objective returns. You can also leave the neighbourhood or set a waypoint to follow your own route.

## Pursuit and injuries

**Watch the head before you run.** In Survival a distant figure or a shoulder in a doorway can draw a look. Back out of sight while it is still looking. Sprinting, carrying a light or standing in a lit room makes you easier to recognise. You can crouch behind low cover or approach quietly from behind. Brushing past at arm’s length can give you away.

**Listen for the call.** Neighbours turn towards the caller. They still have to find you. A footstep through a doorway can draw one to the opening. Several clear steps in the same direction can lead it a little farther. Breaking sight and standing just around the first corner is risky. Keep moving quietly past a second corner or throw a noise lure with **Shift + G**.

**Watch the hands.** A pursuer has to turn, set its feet and reach. Move sideways as the shoulders commit. A good sidestep can escape the swipe, but the next infected may already be winding up. Watch for heavy plate, a bomb suit or the combat engineer’s blast kit. These three full military outfits absorb four fifths of incoming damage. An ordinary uniform gives no such protection.

[Break a pursuit](../README.md#infected-in-the-sandbox) by cutting sight, then moving quietly. Use a lure to move a group out of a room. For a fight on several floors, try [Stonview](http://127.0.0.1:4173/?visit=metro-siege) in Survival.

![A paramedic at seven stages from civilian to long-term infection](screens/wardrobe-infection.jpg)

Clouded eyes, a slack jaw and curled fingers give away even a fresh infection. Watch the shoulders as a group approaches. Some stagger with one foot dragging, others pitch forward and reach. Fast runners veer around the pack, then straighten for the bite. A doorway can still funnel them. Give them room and they can come around both sides.

### Windows and repairs

A hit at arm’s length or a shot can break the glass on any playable floor. A pursuing infected can also batter a pane until it gives way. Clear ground-floor windows admit one infected at a time. It takes a few seconds to climb over the sill, giving you time to move. Furniture can block a landing.

Stand clear of the opening and press **E** to cover it with timber or door boards. You can take the boards down and use them again. To restore the glass, learn **Glasswork**, bring three sand and one timber to a heat source and make a pane. Aim at the unboarded opening with the pane in your pack and press **E**. The repair survives a save and reload. [Workshop lessons](Wiki.md#workshop-lessons)

Choose **New game → Horde → Start inside at a window** or try [the shop on Kirkbridge Close](http://127.0.0.1:4173/?siege#seed=Hollow-18PWFT0&x=-3721058.57574&y=8773134.6031&z=17). Press **Start game**. The first group approaches the storefront while the rest spread across the streets outside. For a different location, remove the pin or [choose a random town](http://127.0.0.1:4173/?siege). If the area has no usable ground-floor opening, the round starts outdoors. Later waves leave the survivor where they are.

The survivor still uses doors. You can fire through a clear opening. Walls, sills and your boards give cover.

## Looting and using supplies

Open **Tab** or **I** when you are near a shelf, bag, body or parked vehicle. **Vicinity** lists what you can reach on this floor, even behind you. You can leave containers closed. Walls and closed doors block access. Click to take a stack, **Shift-click** for one or drag an item straight to **Hands** to pick up one and hold it. **F** takes what fits.

To drink, press the shortcut assigned to your water or select it and choose **Take in hands**. Your bottle is now ready. Hold **left mouse** or **T** in play, or choose **Drink** in Hands. Releasing early cancels. Release and hold again for another serving. A warning about unsafe food or drink requires a choice in the inventory. **X** stows what you are holding.

**Equipment** shows worn items and storage. Expand **Show all slots** to arrange items anywhere in your pockets. The compact view hides unused rows. Drag a stack into Vicinity to put it down, or drag it onto the numbered bar to set a shortcut.

## Where to look

Look for loose items on worktables. Press **E** when the prompt says **Take**. Use **[** and **]** to cycle nearby targets if a cabinet or bench is closer. The object goes straight into the pack if there is room. Check a boxing club for finger tape or a snap ice pack, an optician for a lens or a billiard hall for the lucky eight ball. **Find items** lists these sources under **On tables**.

Search according to the job a place did before the outbreak. A bakery's cases carry bread and pastries. Its fridge holds eggs and milk. A pharmacy stocks first aid and inhibitors. Try a workshop for repair tools, a butcher for a cleaver or a fire station for a rescue axe. Desks hold papers and small supplies, and notes can lead to parcels elsewhere in town.

**Looking for a first gun?** Check the wall near the front door inside ordinary homes. About one in twenty has a squat, dark green **Gun safe** with a brass dial and red seal. A crowded entry can push it farther into the room. Press **E** to search it. Take the pistol and the 6–10 rounds, then press **R** to reload. Look for a gold pistol icon once you’re inside. The safe needs no key. If several actions overlap, press **[** or **]** to select it. The Armoury lists the source and leaves the exact house for you to find.

For a larger selection, look for a **Sporting arms rack** in a gun shop or a **Police equipment locker** at the station. Check the marked relay supplies early in Survival. Guarded underground response cases carry service weapons. The deepest **Armoury** cases can hold launchers from 32 m down. The lowest underground tier is at 40 m. One [military command reserve](#military-bases) per surface installation also carries a deep or bottom-tier weapon. Items you leave in a container stay there.

## First aid

An inward arrow marks the direction of a recent blow. A shield marks a block or parry. The side follows your view as you turn. It stays at the point of contact if the attacker moves. The card shows what you lost and suggests a response. Open **J → Condition → Last hit** within 45 seconds of game time to check again. You can review a dressing or a cloth wrap recipe before deciding whether to use it. **Esc** returns to the entry.

Under **Settings → Incoming hits**, choose **Text only** to remove the arrows or **Off** to hide the cue. **Sound direction → Hidden** also hides directions on the card.

Open **J → Condition** to see which injuries affect your stride, crafting or stamina. Each injured area offers a supply from your pack. Choose **Take in hands**, then **Apply** on the injury you want to treat. If you’re bleeding, the journal favours a dressing. Once bleeding stops, it offers a matching support first. Applying a wrist splint only affects the hands, even if your legs are worse. Using a general dressing straight from the pack treats your most serious injury.

Select an item in your pack for **If used now**. The preview shows the limits of your current injuries and your first aid skill. Open **Compare** beneath an injury to spend a specific supply there. Search **Tab → Find items** for a problem such as *bleeding*, *leg injury* or *stress* to see supplies that can help.

Check a **boxing club** for finger tape, a **dance studio** for ankle wraps and an **ambulance bay** for pressure dressings, rescue rolls and splints. A sports hall can have snap ice packs for pain and strain. Try a mountain refuge for pocket warmers and rescue blankets. Choose **Tab → Crafting → Care** to make supports from supplies.

Quick aid tries an ordinary dressing that can help. It leaves shaped supports, inhibitors and deep reserve capsules for you to choose. The bars and numbers describe your survivor’s in-game condition.

## Armoury

Press **Tab → Armoury** on foot. Search by name, category or source, select a row, drag the model to turn it and scroll to zoom. The first 190 entries comprise 100 firearms, 50 melee weapons, 25 explosives and throwables and 15 heavy or specialist weapons. **Originals** shows the six earlier guns. The Wayfarer sword and Orchard grenade remain available in the pack.

Check the trunk or bag near the entrance of a home. Each has a **55% chance** of holding a melee weapon such as a kitchen knife, hammer or bat. **One in ten fallen infected** also carries a melee weapon, in addition to their usual belongings.

Try searching for **butcher** or **police**. **Where to look** gives the usual source. Tick **Local sources** for equipment you could find at a nearby unsearched business or the marked relay shipment. **Mark** opens the map at the closest matching entrance or pickup. The catalogue cannot see inside the container. Searching it still determines what you get.

Survival starts with food, water, first aid, basic supplies, a radio and a watch lantern. Your first weapon is a find. For a solo practice run, enable **Combat kit & Armoury loans** during setup. Exploration and Horde start with the kit enabled unless you clear the checkbox. Saved survivors retain their original choices.

With **Combat kit & Armoury loans** enabled, borrow one selection at a time. A new loan replaces the last one and draws on the existing ammo pouch. Selecting a throwable assigns **G** and gives a stack of three. Without the kit, search the world and use **Equip** for weapons already in the pack. The search and model viewer are available in either mode.

Select a compatible weapon and choose an **Optic** below its preview. The model changes immediately. Iron sights, a red dot, a 4× scope and an 8× scope are available depending on the weapon. Choices are free and saved separately for each gun. Tap **Y** or the right mouse button to look through the fitted sight. The 4× glass has an open circle and the 8× has a fine graduated crosshair. Reloading lowers the scope until the weapon is ready.

Tap **Y** or the right mouse button for first person. Hold for shoulder aim or to guard with a melee weapon. Moving and sustained fire open the reticle. Crouching, taking aim and letting the weapon settle tighten it. **R** reloads and **X** frees your hands. The current loan, remaining rounds and action bar assignments stay with this survivor. Keyboard choices stay on this device.

Hold **Shift** while aiming through any sight or over your shoulder to stop sway for up to eight seconds. Each second costs half a point of energy. Watch the eight segments above your ammo and the energy percentage alongside them. Release **Shift** early and the breath meter starts refilling right away. If you use the full eight seconds, release **Shift** and wait 3.5 seconds before holding again.

## Pockets and looting

Search a bedroom wardrobe to see what the residents left behind. Compare an item with the one you have on. **Wear** takes one piece, puts it on and keeps your previous garment in your pack if everything fits. The shelves and hangers show what remains.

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

On foot, the backpack icon beside your health display shows your current weight and limit in kilograms. You can also see both figures at the top of **Inventory** and **Search**. New survivors get **120 slots** and a **170 kg** weight limit. Each Fitness level adds 6 kg. A full pocket grid can still block a pickup even when there’s weight to spare.

In **Tab**, the inventory shows occupied rows and the first row with space in each section. Choose **Show all slots** to arrange your gear anywhere. Hold a dragged item near the top or bottom of the grid to scroll. **Compact view** hides spare rows and keeps your items in place.

The optional combat kit leaves 111 slots free in Survival. Characters with the kit start with 360 shared ammo in Survival and Exploration, or 540 in Horde. A pouch holds 600. Existing saves retain their own supplies. Wear the canvas satchel straight from Vicinity to gain 60 slots, even when every pocket is full. Cargo trousers, a field jacket and an expedition pack together bring the total to 540 slots. Horde starts with a vest. Exploration leaves camping supplies near the starting point.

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

### Gold corners

Look for a gold fold on a ground-floor picture. A painting, medical cross or chalk menu can carry one. Face it up close and press **E**, or open **J → Finds → Gold corners**. Read the slip, choose **Map door** and use the directions from the doorway to find its match. Some pictures have a second slip under the same fold.

Compare the two slips back at the first picture. Choose an answer in the journal, or cycle with **[** and **]** and press **E**. A wrong guess adds a hint. Solving helps mood and stress. If the slips came from different buildings, return to the second picture for a rubbing, the last line and skill practice. The story index gives a hint for each of the twenty stories.

## Shopping and making a home

A library card, note or travel paper left in a book exchange, tape exchange or steamer trunk adds a journal entry when you take it. Returning the same paper to storage does not create another lead.

Walk past the front gardens. Where there’s space by the gate, residents have left a book exchange, farm stand, potting bench, pair of trunks, tape table or clothes rail. Check the shelves with **Tab** or use **E** at the counter. You can leave things in them and collect them later. A house with a tape table has a different sort of clutter inside than a house with a potting bench. Roof windows, chimney pots, aerials, shallow balconies, trusses and awnings vary with the home and its street. Dormers are exterior details above the mapped storeys.

Unassigned commercial lots can host eight local businesses. Look for the painted rooftop adverts, follow the address to the main counter or go around the back to check for a delivery. For example, Sunray Motors carries spares and Night Owl Radio carries electronics. A loading shutter is a solid wall. Find the entrance on the street. Some cafés have a bench out front, and in a wide enough yard there may be a stack of luggage, a tyre stand or a crate of fruit.

**J → Shops** and **M → Local shops** show nearby locations and remember the last entrance you visited for each business. Select a distance to mark a door. The arrow cycles through other branches. Right-click a Sunray road atlas in your backpack to extend the search to 1.5 km.

| Stop | What to look for |
| --- | --- |
| Sunray Motors | A road atlas and a toolbox with a repair kit, parts and scrap. |
| Petrel Air Tours | A flight bag adds 180 slots and 100 kg. Parachute silk can become a bag or be salvaged. |
| Comet Cycle Works | A reusable bell draws infected to the spot you rang it. Unroll the tool kit to get a wrench, tape and wire. |
| Copper Kettle | Share out a biscuit tin or make a single coffee on the road with a flask, coffee and water. A fire gives you two cups. |
| Starling Photo | Mounted slides point to hidden supplies. Carry a camera and telephoto lens together to zoom down to 12 degrees. |
| Northline Freight | A leather satchel adds 120 slots and 60 kg. Unclaimed parcels contain one of nine assortments. |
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

### Planning a work order

Press **B** and search for **Twine**. Use **+** to plan two batches and compare the total required materials with the contents of your bag. **Other methods** compares ingredients, lessons and equipment. Open a missing ingredient for the recipe that covers the shortfall.

Check **Work order** before pinning a quantity. The list includes parts you can make and shares supplies across jobs. Check the next step for its impact on weight and pocket space. Pinning spends nothing. Making a batch updates the amount left to do.

### A bakery breakfast

Look for the glass pastry case. Press **E** to read **House recipes** and pick a dish. The menu can point you to the deck oven and ingredients you have already seen on this floor. Look behind the counter for a kneading bench. Where there is a deck oven, use it to cook if the power is on.

Open the brass **Bread box** beside a fitted display to put out a loaf, a bite and a drink. Check how long each one will keep. Take them out again before leaving. A full tray is an easy way to see what you have prepared for the road.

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

### Finding a bank

In water, release the direction keys and tap **Space**. Hold **W** to follow the suggested heading under your own power. Release it to stop stroking. Looking away, stepping sideways or pressing Jump again gives you back the heading. The current can still carry you.

For a choice of landings, open **J → Condition**. The arrow can point upstream of the destination to allow for drift. The guide checks nearby loaded ground, the slope, clearance and footing. A wet leg leads to shallower water or back towards where you entered. Check again at the end of that leg. Keep an eye on warmth while you swim.

In the canal quarter, yellow ladders lead up the brick quays. The guide stops at the rungs. Release **W**, then tap **Space** again to climb. On a touch screen, lift your finger from **Hold to swim** and tap **Climb ladder**. You need 18 stamina. If the landing becomes blocked you will climb back down. Stop and look for another exit.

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

### The camp workbench

**Harvest to crate** sends the entire crop and any seed packet to a numbered storage crate. Stand within reach of both the bed and the crate with a clear path to each. The bench shows what went in and when the oldest food expires. **Harvest to pack** and **E** at the bed use your backpack. If the harvest needs extra pockets or weight allowance, it stays on the plant.

In Survival, open **J → Shelter → Camp workbench**. In Exploration and Horde, use **J → Camp** near your kit. Select an object to see its condition, contents and distance. Stand close on the same floor to work on it.

Outdoors in solo Survival, select a packed kit under **Find a campsite**. The sketch shows where to stand and which way to face. On a hillside, a bedroll may fit across the slope. Follow **Guide me there** if you need to move, open the workbench again and choose **Preview on the ground**. Press **E** to place the kit. You can press **J** from a blocked preview to look for a better site.

- **Move intact** lets you shift a full crate or rain collector up to three metres along a clear path. Check the stamina cost and irrigation preview. Press **R** to rotate, **E** to place or **Esc** to cancel. Food keeps its age. A planted plot or bedroll anchoring a shelter stays put.
- **Repairs** use timber for slats or wire for a damaged mat. Rivet a repaired defence with scrap metal to reinforce it. Dismantling a badly damaged defence returns parts.
- **Fire and water** let you fill bottles from a barrel, feed the fire or put it out before a move. A packed cold ring needs one timber to burn for seven hours. In **Shelter watch**, a reachable barrel can supply one litre to fight a shelter fire.
- **Drying rack** appears when you select the campfire. Stand where you can reach both the fire and a ripe plot or a crate. Choose one or two trays from that source, or use your pack. A harvest puts the spare produce and seeds in your pack. Start with two apples for one serving of rings, two greens for crisp leaves, or one river fish and herbs for river flakes. The oldest usable ingredients go first.

The rack uses the fire you already have. Each batch takes 90–150 game minutes. You can leave, sleep or save. Putting out the fire pauses the rack. Relight it to finish. Look for curled leaves and amber fruit, or check the remaining time in the workbench. Collect the batch once, even after the fire goes cold. Put it in your pack or a nearby crate before moving the fire. Dried food keeps on the road and makes you thirsty.

On a steep hillside, a campsite or post sketch may lead you across the slope. Follow the bends and check the ground again at the dot. Saving halfway preserves the target. When you return, the guide checks the walk again from your new position.

To recover an intact wall, door boards or mat, face it and press **E**. **Shift+E** packs an empty crate, cold campfire, unclaimed bedroll or emptied barrel. Bottle full litres first. Packing drains the last fraction.

Walls and floors block heat and cooking. To use a fire, stand within five metres with a clear path to the flame. A mat catches feet on its own surface. An infected on the other side of a solid wall or on the next floor cannot strike a barricade through it.

**Sleep is optional.** Staying awake never drains energy. Walking or standing with your weapon lowered restores six energy points per game hour up to 90%. Travel also restores energy. Sitting, sleep and certain foods or drinks can raise it to 100%. Aiming, sprinting and hard pedalling pause this recovery. Holding your breath, winding a generator, training and smoke still cost energy.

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

### Reading the ground

Crouch with **C** near an animal trail. A fresh print can tell you the species, the direction it took and whether it fled. Rain, thaw and tides can erase the trail. Compare prints under **J → Wildlife**.

Look for a cluster of golden caps or reeds on a riverbank. Walk to within 2.6 m on dry ground and check **J → Trades** for the harvest. Gathering takes ten minutes and uses the same daily choice as collecting materials in that 128 m square. Try another square or return the next day. Patches change with habitat, season and weather.

## Roadside recovery

For a disabled or empty car, stop, get out and open storage beside it. **Save return** remembers this vehicle while you look for parts, a stocked pump or a fuel donor. Inspect the route on the map before setting out. The distance to a lead is a straight line.

Open **O → Roadside → Plan recovery walk** to check the walking distance, your pack load and the noise each job will make. Previewing a walk leaves your map pin alone. In solo play you can guide all the stops, or walk to just the first one. A linked guide moves the pin when you finish each job. It never spends your supplies. On a dedicated host, save your return first and plan each leg separately.

The sketch shows the white starting point, the first walk in gold and later walks as dashed lines. It checks loaded ground and looks for a place to stand within reach. Each search covers up to 180 m. A wall, water or moving traffic can block an approach. If the way changes, open **J → Cars → Plan recovery walk** at your new position.

1. At an untouched wreck, **Strip for 3 scrap + 1 wire** uses up its spare wheel.
2. At a parked petrol vehicle, **Fill 1 L reserve tin** costs one scrap and draws exactly one litre. Leave at least half a litre in the donor. An electric bike needs a cell.
3. Choose **Return to vehicle** and walk back. **Restore to 12%** uses two scrap and one wire to get a disabled vehicle moving. Choose **Add 1 L** if the tank is empty. Look for a proper repair kit.

The work takes a few seconds and can attract infected. Choose **Quiet** to work more slowly and make less noise. Moving away or taking a hit interrupts the job. Roadside work is available in solo play and on a dedicated host.

### Petrol station parts counters

Choose **Check nearby counters** on a recovery walk to see whether you can get everything at a local service station. You can also search for repairs on the map. Walk up to a public pump and press **E**. Check what the exchange costs before collecting each order. The two sides of a station share their repair cases. Every order uses one case. A fuel can uses 44% of a tank from the separate fuel supply.

| Bring in your pack | Collect |
| --- | --- |
| 1 spare cloth | 2 scrap metal and 1 wire for a field repair |
| 1 scrap metal and 1 duct tape | Vehicle repair kit |
| 1 wire | Spare wheel |
| 1 scrap metal and 1 wire | Scissor jack |
| Electronic parts × 1 and wire × 1 | Battery for an electric bike |

When the order covers your breakdown, choose **Walk back** on the receipt. Open storage beside the vehicle to use the supplies. For an electric bike, use **Fit battery** in its luggage.

### Parked bikes

Hitting an unattended bike can tip it onto its side and send it sliding away. An off-centre hit turns the frame. A loaded motorbike takes more speed out of a car than a bicycle. A sidecar stays upright and can pin a bumper against a wall.

Wait for the slide to finish. Use **E** to lift and ride a working bike. To move it on foot instead, press **Shift+E** and wait for **Park bike**. Use **W** or **S** to wheel it, **A** or **D** to steer and **E** to park. This also works with an empty tank or a disabled engine. A heavy bike takes more effort uphill. Leave room for the handlebars to turn. Step clear of passing traffic.

## Road tapes

Look in car boots, on Night Owl Radio shelves and at tape exchanges outside homes. Each painted sleeve holds one of nine instrumentals. Pick a tape in the inventory or open **Shift+J**. You can play it on foot. In a car, the stereo also plays any tapes stored in that particular boot. Carry a favourite in your pack if you want to keep listening when you get out.

The journal remembers sleeves you found, even when the recording is back at camp. Move the position slider to seek. Choose **Repeat off** to stop after the final tape in your current collection, **Repeat all** to wrap or **Repeat track** for a single recording. The deck has its own level and follows the Music setting. The pause menu suspends playback. Saves include the recording, position, volume and repeat mode.

The pieces, credited to fictional in-world bands, were arranged and mixed for the game. Instrument samples are from the [Versilian Community Sample Library](https://versilian-studios.com/vcsl/) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE). The game includes the finished MP3s. No network access, Python or audio tools are needed to play. For the optional score build, install Python with NumPy, SciPy, SoundFile and imageio-ffmpeg. Run `python tools/audio/instruments.py .cache/samples` to download the pinned CC0 takes, then `python tools/audio/tapes.py .cache/samples assets/audio/tapes` to render all nine tracks. Append a zero-based track number to render just that track.

## Fly the Kestrel

Look for a **Kestrel UH-7** on a pad at **01 Airlift** or **02 Field Hospital**. For a first flight choose [the Airlift start](#military-bases). Both helicopters carry a [rotary gun and rocket pods](#mounted-weapons).

1. Face the cabin and press **E** to board. Hold **Space** while the rotor spins up. Climb straight above the tower and its aerials before turning.
2. Hold **W** to fly forwards or **S** to back up. Turn with **A/D**. Use **Space/C** to climb or descend. **R** centres the mouse controls and camera. **V** switches between nose and chase views.
3. Above a clear patch of level, dry ground, hold **Z** to brake to a hover. Leave room for the tail and the full rotor disc. Use **C** for a manual descent, or release the controls and tap **T** for landing assist. Steering or pressing **T** again cancels the assist.
4. Below 45 m the **Below** indicator checks the ground under the rotor and estimates braking distance. Stop over clear ground. If the display warns of water, a slope or an obstruction, climb and try another spot. After touchdown press **E** to get out.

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

### Recovery and replay

Open **Saved games** and check the local checkpoint date. If the current copy is unreadable, an earlier verified checkpoint may be available. A stopped session can also offer **Review earlier checkpoint**. Open it as a separate copy and check the date before continuing. Keep a portable backup with **Esc → Export save**.

Death ends that local survivor and its recovery checkpoint. **Replay start** repeats a known opening in a fresh slot, with the original settings, outfit and starting supplies. **New survivor** rolls a new settlement. Older saves without a known opening offer the new settlement only. A separately exported file stays separate.
