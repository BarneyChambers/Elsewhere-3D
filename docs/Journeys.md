# Planning a journey

Open the field map, select your destination and choose **Route**. On foot the menu offers **Walk**, **Cycle**, **Step-free** and **Transit**. Changing the mode clears the route and keeps the waypoint, so you can try another option.

When you mount a pedal bicycle, **Cycle route** uses the permitted riding network, including protected paths and signed contraflow. A motorbike follows driving rules. To preview a bicycle journey without riding, choose **Cycle** on foot.

The step-free option avoids stairs, high kerbs and steep paths. The estimates use the same [access rules and measurements](../Elsewhere/docs/Journeys.md) as the atlas. Use the **World atlas** planner for street journeys beyond 6.2 km.

Blue signs carry the shared cycle track number in both directions. Yellow tactile strips mark the lowered edge of a pavement. Follow the zebra stripes across the carriageway.

## Driving

In a car or on a motorbike, choose **Drive route** and open **Road guide**. You can also choose **Drive** in the World atlas and bring the plan back using **Follow route**. The guide lists limits, through lanes, access rules, signs and the steepest sampled grades. A bridge or tunnel without a surveyed deck shows **grade unknown**. Estimates use each remaining speed limit and the length of road still ahead.

While driving, watch for the next signed exit, slower limit or structure up to 180 m ahead. The guidance hides those road signs while you are off the route. Recalculate the journey after loading to restore the guide. See [the M74 slip and N-297 pass](../Elsewhere/docs/Journeys.md#following-the-road-signs) for two examples. Check these journeys with `pnpm test tests/roadbook.test.mjs`.

### Passing under a road

In Halcyon, look up from the lower lanes at **3233, 5678**. The chase camera stays under the U1 road deck. An infected pedestrian on the lower street can see along the street but loses sight of you on the upper level. On the N-297 pass in Survey-76b9edeb, the tunnel roof is lower at the shoulders than at the centre. The camera follows those panels through the portals.

At Northwick Road in Halcyon (**−1164, −853**), a Reed Skiff can pass below the deck. A craft taller than the bridge clearance must turn back. Visibility through the channel, overhead clearance and the road surface use the same surveyed span. Check the three crossings with `pnpm test tests/road-clearance.test.mjs`.

## If a trip is interrupted

**Cancel travel** or **Esc** stops local travel while the destination is being prepared. The original area stays open until all nine arrival sectors are ready. The game then removes Cancel and opens the destination. A failed or cancelled request leaves you at the departure point with no travel time charged. Choose **Resume here** or **Try travel again**.

If you are riding a train or boat, you can **Continue ride** before the last stop. A failed arrival also offers **Return to platform**. That loads the original boarding point. **Export checkpoint** keeps a file of your survivor there.

If your departure could not be saved, free storage and retry. You can also export a backup before choosing **Travel without saving**. The game still attempts to save the arrival. Online moves depend on the host and cannot be cancelled once approved.

## Public lifts

On foot, choose **Walk** or **Step-free** on the field map. The route starts on your actual floor. Choose **To −1 Arcade**, **To G Street** or **To +1 Platform / deck**, pick a point within 4 m of the passage and choose **Route**. You can also follow a [World atlas route](../Elsewhere/docs/Journeys.md) from the indicated starting floor.

The next lift letter and destination appear in your directions. Open the lift control and choose the level marked **Planned route**. A successful transfer brings up directions for the next passage. A blocked landing keeps the old instructions. If you choose another floor, recalculate the route on the field map.

Saving keeps the ordinary map pin. Reopen the field map after loading and choose your destination floor again.

The [indoor walking check](../tests/indoor-route.test.mjs) follows two [atlas plans](../Elsewhere/docs/Journeys.md). At the first S1 stop in `Halcyon`, it enters lift D at the pavement, crosses the underground arcade and takes lift A to the platform. At the observation tower in `Survey-ad0c9d70`, the trip rises 365 m from the plaza and follows the gallery inside the parapet. The check uses the registered lift controls and tests 90 cm of clear width along both public walks.

Run `pnpm test tests/indoor-route.test.mjs` to repeat these walks.

## Leaving a bicycle

Choose **Park and walk** to ride to a public stand and walk the last few streets. At the blue parking sign, stop by the steel loops and dismount normally. The bike stays upright on the apron. Your directions switch to the walk. A dismount at a different place keeps the ride active.

In `Survey-db9ebe01` a folding bicycle stands near [299556.08, −27560.83] on Avenue des Érables. Set a waypoint at [298268.72, −27592.02] for Castille & Fils. Ride 1.59 km to Rue de Châteaille and walk 138 m to the door. The estimate includes 30 seconds to park.

Run `node tools/cycle-commute.mjs` to replay the trip with the actual folding bicycle. The check follows the route headings, applies tyre and rider collision, dismounts, opens the shop and checks the walk. Traffic and AI stay still during the check.

Choose **Cycle then transit** when you want to ride to a station or port. The step-free option checks the paths after parking. Follow the pink route to the stand, dismount, then walk to the departure sign. You can pick up your bicycle at the same stand on the way back.

Run `node tools/cycle-commute.mjs --ferry` to try a different journey in `Port-7`. A hybrid bicycle at [225604.85, −4105.42] takes you to a stand near the port. Walk 348 m to the ferry, take the 62 minute crossing and walk 102 m to the shop at [211185.62, 18702.28]. The replay checks that the same bicycle remains parked on the departure bank.

## Making a connection

Choose **Transit** for surface trains and passenger ferries, or **Transit · step-free paths** to check each approach. Select the service names under the map for platform numbers, directions and times. You can also plan a journey in the world atlas and choose **Follow route**.

Follow the dashed path to the first platform. At the departure sign, choose the stop marked **Planned route**. The game checks the actual ticket, so a different service or destination ends the planned changes. After arrival the next walk appears automatically. Your final destination stays pinned throughout.

The estimate includes average waiting time. Your game clock advances by the minutes quoted on the ticket when you board. Your backpack travels with you. Parked vehicles stay behind. Saving keeps the destination. After loading a game, plan the remaining journey from your current location.

Run `pnpm test tests/itinerary.test.mjs tests/transit-itinerary.test.mjs` to check the planned tickets in three cities. Run `node tools/passenger-journeys.mjs` to replay the walks and platform changes with Survival collision and stationary AI.

In Halcyon the transfer uses the gap beside a parked car on a narrow street. The parking survey checks the corners of the angled vehicle and can straighten it to leave a 90 cm passage. In `Survey-5e84131d` the destination is a rear apartment wing. The path through the shared garden ends at the opening in the middle of the entrance wall. The test opens the door, enters the room and walks back out.

## Checking the crossing

Run `node tools/step-free-walk.mjs` to replay the Cape crossings in seed `Survey-db9ebe01`. At each signed crossing, the test follows both paths for 80 m and crosses between them. It returns along the same lines, checking a 90 cm clear width and the physical grade at intervals of 15 cm or less. It also checks nearby doorsteps, opens pedestrian doors and enters and leaves each room. The simulation uses Survival geometry with stationary AI.

The step-free check ends at the pavement. A neighbouring doorway is a separate check of the ordinary walking transition. It may have a raised sill.
