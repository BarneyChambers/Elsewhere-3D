# Boarding surface trains

In **Halcyon**, follow M1 from Lockport. At the second stop, near `[5473.225, -23918.731]`, the two shelters face a single track. The strip above each platform shows the direction and platform number. Select the platform for Lockport to go back, or the other platform to continue towards Coalview. Arrival follows the service direction. A return journey from a terminus can bring you back to the opposite side of the track.

Northwick’s regional station near `[811.121, -291.672]` connects five services at a shared approach. Inspecting the station supplies a waypoint on the public platform. The rail marker itself has no boarding prompt. At smaller mainline stations an oblique approach can pass beside the shelter. The columns and locker must leave that walk clear.

## Physical checks

Use a matching pair of checkouts. The [atlas inventory](../Elsewhere/tools/railway-boarding.mjs) selects the station sample independently of its results. Write it outside the repository.

```sh
node --test tests/rail-platforms.test.mjs tests/transit.test.mjs
node Elsewhere/tools/railway-boarding.mjs --inventory > ../railway-boarding.jsonl
node --expose-gc tools/railway-walk.mjs ../railway-boarding.jsonl
```

The [walk](../tools/railway-walk.mjs) accepts an optional `--shard=1/6` after the inventory path. Each platform gets a fresh Survival game. The script streams the sectors along its public approach, including both sides of seams, walks in steps of at most 17 cm, reads the boarding prompt, checks the service board and walks back. It reports a failed platform with its seed, station ID and position. It keeps AI stationary. It does not simulate a moving train or advance the clock during this measurement.

In the three-city [sample](../Elsewhere/docs/Railways.md), all 280 urban platform walks passed. The initial mainline walk found shelter columns in the way of diagonal station approaches. After moving the columns and lockers clear, all 108 mainline walks passed. Combined, these checks cover 114,954 steps and 19.44 km of movement.
