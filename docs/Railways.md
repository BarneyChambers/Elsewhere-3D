# Boarding surface trains

In **Halcyon**, follow M1 from Lockport. At the second stop, near `[5473.225, -23918.731]`, the two shelters face a single track. The strip above each platform shows the direction and platform number. Select the platform for Lockport to go back, or the other platform to continue towards Coalview. Arrival follows the service direction. A return journey from a terminus can bring you back to the opposite side of the track.

Northwick’s regional station near `[811.121, -291.672]` connects five services at a shared approach. Inspecting the station supplies a waypoint on the public platform. The rail marker itself has no boarding prompt. At smaller mainline stations an oblique approach can pass beside the shelter. The columns and locker must leave that walk clear.

At Millhead near `[37434.744, -43897.829]`, the hanging board lists three regional departures. Look for **Change here** on either end of an interchange shelter. A terminal station displays **Terminus** and the return destination. The departures panel gives the gradient range of the street approach. This measures the path to this platform only.

At Norheath near `[329922.998, 32813.860]`, the short branch canopy marks a local halt. Choose Glenwell to reach the end of the branch or Claymoor to follow the coast. The board lists the next halt in each direction. To continue around the headland, take the next local train there.

## Physical checks

Use a matching pair of checkouts. The [atlas inventory](../Elsewhere/tools/railway-boarding.mjs) selects the station sample independently of its results. Write it outside the repository.

```sh
node --test tests/rail-platforms.test.mjs tests/transit.test.mjs
node Elsewhere/tools/railway-boarding.mjs --inventory > ../railway-boarding.jsonl
node --expose-gc tools/railway-walk.mjs ../railway-boarding.jsonl
node Elsewhere/tools/railway-boarding.mjs --halts --inventory > ../coastal-halts.jsonl
node --expose-gc tools/railway-walk.mjs ../coastal-halts.jsonl
```

The [walk](../tools/railway-walk.mjs) accepts an optional `--shard=1/6` after the inventory path. Each platform gets a fresh Survival game. The script streams the sectors along its public approach, including both sides of seams, walks in steps of at most 17 cm, reads the boarding prompt, checks the service board and walks back. It reports a failed platform with its seed, station ID and position. It keeps AI stationary. It does not simulate a moving train or advance the clock during this measurement.

In the three-city [sample](../Elsewhere/docs/Railways.md), all 280 urban platform walks passed. The mainline walk exposed columns in the way of diagonal station approaches. The branch survey also found a bus shelter blocking the approach to the last halt in Ember-Field. The game now checks both sides for a clear sign, bench and bag before building a shelter. With the service-specific layouts in place, a fresh replay of all 108 mainline stations and 39 coastal halts passed, covering 56,256 movement checks and 9.54 km.
