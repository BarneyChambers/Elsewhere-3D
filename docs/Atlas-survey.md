# Comparing the atlas with the playable world

Run **pnpm atlas:survey** after **pnpm atlas:check**. The [report](Atlas-sample.json) records the exact atlas commit, generator, source tags, sample sizes, road refits and compact sector digests. The [camera archive](../Elsewhere/docs/feature-inventory.json) remains unchanged. Use **pnpm atlas:survey --refresh** to regenerate the upstream counts even with an identical pin. CI always refreshes the cameras when the pin changes from the parent commit or its history is unavailable. Other runs can reuse counts only at the recorded pin and generator. The full parity suite checks the game geometry on every run.

The inventory keeps consecutive cameras from the same seed in order in one world. Two local workers share the site checks and any camera replay. Only one survey can hold loopback port 43895 at a time. In CI the six game test runners each run one survey process alongside three test workers. Each site keeps both sector traversal orders on the same worker. The survey job downloads the parts from that workflow run, checks their signatures against the game commit, pin, camera plan and sites, and restores the original site order. It recomputes unique seed counts globally and checks every window before publishing the report. A missing or stale part fails the check.

The original round 7 archive saw 114 keys and 194 selected categorical values in 201 windows over 87 seeds. On f582430 the same cameras returned 148 and 226. The former hard court tag disappeared in 2033505 when ordinary pitches began distinguishing grass from asphalt. The [coverage decisions](Atlas-coverage.json) also include the playable sample. They cover 196 distinct keys and 296 key-value pairs including that retired value. These are observed samples. Window counts do not estimate prevalence.

## Replay and review

- Use **pnpm atlas:survey --round=2** or another positive integer through 9999 for four reproducible fresh worlds. The [38 fixed sites](Atlas-corpus.json) give a source ID and an in-game interaction ID where available. Each site uses its recorded seed and unrounded east and south coordinates. To reproduce a fresh sample, use seed **Parity-02-0** through **Parity-02-3** for round 2 at [0, 0].
- The [geometry check](../tools/atlas-geometry.mjs) compares five sectors in a cross, then regenerates the cross in reverse in a new world. It compares 210 sectors and all 168 centre seams in round 1. The recorded run saw 3,599 clipped segments and 369 source hole references. The digest includes walkable floors, doors, vehicles, encounter spawn IDs, rooms, fixtures, containers and the height grid. It is a repeatability check on the same platform. Floating point digests can differ between runtimes.
- The [survey](../tools/atlas-survey.mjs) fails unknown keys, unreviewed categorical values, disappearing physical classes, mismatched IDs and affected geometry. Inspect the seed, site and sector in the failure. For new keys, document their consumer and scope. For a deliberate change to a fixed anchor, check it in the game before editing the corpus. After reviewing adjustments, **pnpm atlas:survey --record** refreshes the round 1 baseline. Review the JSON diff before committing. The ordinary run writes only to dist.
- The fixed cameras follow [the upstream inventory](../Elsewhere/tools/feature-inventory.mjs). That inventory tracks every nonempty key and a selected set of categorical values. Free text, individual names and continuous values are outside the categorical check. The physical, visual, inspection and unsupported decisions describe the role of the tag. A service still needs its own behaviour test. A bicycle permission, for instance, does not give the player a pedal cycle.

## Engineering tolerances

These are working review thresholds. A change to a tolerance must also update the recorded report.

| Comparison | Rule |
| --- | --- |
| Names and source identity | Preserve IDs exactly. Ignore new drawing order between different IDs. Compare each clipped line in traversal order. |
| Points and route centre lines | Match both axes within a 5 mm radial error. Clip longer roads back to the 128 m sector. Ignore sub-2 cm segments consistently with the game mesh builder. A ground path does not assert deck access. |
| Footprints and holes | All unchanged vertices and rings must match. For boundary cuts use independent integer polygon clipping. Allow 0.18 m² plus 1 mm per metre of perimeter for integer rounding. Reject shifted source vertices and out-of-bounds crops. |
| Heights | Preserve surveyed structure profiles exactly. Compare all 65 matching ground samples per edge to 5 cm. The 2 cm elevation budget applies to sampled landing checks. |
| Physical fitting | Preserve the original building, pin and approach IDs. [Street fitting](../src/street-lots.js) can move a lot, its attached business or entry, and the building end of its driveway. Record each affected ID and maximum shift in metres. The current round 1 sample has 43 adjustments and a maximum shift of 1.424 m. |
| Map exceptions | Sector-only drive furniture is not an atlas feature. The dedicated underground builder supplies station interiors. Platform and station identities stay in the transit tests. Short traces and extended road shoulders are compared on the common crop. |

[Negative tests](../tests/atlas-survey.test.mjs) intentionally alter a point, a line and its height, a courtyard hole, a clipped area, a seam height and the taxonomy. The survey detects these without rendering. Use the packaged viewer separately for camera placement, labels and visibility.
