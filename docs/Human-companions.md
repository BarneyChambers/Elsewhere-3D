# Companions and resident identity

The Three.js renderer uses the [public companion fitter](../src/human/companions.js) for the local contact and a direct Team visitor. Both use the same public library, worker lane and single pending fit as [remote players](Human-network.md). A contact costs one of the existing non-player detail slots when visible. The player's high-detail slot stays available.

## Story contacts

The crew ID and world seed choose the contact's DNA. The trade determines the original work clothes and helps select age and hairstyle. The ordinary clothing rig and the detailed H1 face derive from that same DNA. A mechanic keeps the tool belt, a harbour hand keeps the beanie and raincoat, and a trail guide keeps the field jacket. These clothes remain visual equipment. The rendering code cannot add them to a bag or award protection.

The existing [companion pose](../src/partner.js) drives conversations, work orders, travel, boarding and aid scenes. Current health, swimming, dampness, sheltered rain and exertion affect the visible skin and clothing. A downed companion can recover. The display adds no permanent wound, portrait or item record to a checkpoint.

Visibility follows the occupied seat when the last walking point trails the vehicle. A hidden traveller releases their fit. Photo mode freezes the current pose and keeps its textures available. Returning to the menu releases the active body and cancels any detached result.

A [direct Team visitor](../src/expedition.js) keeps the public H1 code received from its owner. A legacy visit keeps the original clothing rig. A private or malformed recipe cannot start a fitting job.

## Residents and infection

A [resident's outfit](../src/wardrobe/population.js) uses its saved attire and world identity to choose a cut, dye and print before applying the infection stage. The ordinary crowd palette also drives distant clothing and recovered items. Civilian surplus keeps the existing restriction on military camouflage. Standalone healthy fashion generation retains the wider catalogue.

For a matching resident ID, rig and attire, the [nearby renderer](../src/human/crowd.js) retains the base face and proportions across the six infection stages. Weight loss, pigment, disease and garment wear can advance. Later stages can cost a boot or glove. The game still decides which actors become infected. This implementation adds no new conversion rule for companions or raiders.

An intact corpse keeps the same face and follows its ragdoll while a change of worn gear is fitted. Taking a vest reuses the person's immutable body coordinates. A correction that restores it cancels the obsolete job. Missing limbs and cuts requiring wall or vehicle clipping remain on the dedicated rig. Changing blood visibility takes precedence over displaying the previous fit.

## Checks

```sh
pnpm test tests/human-companions.test.mjs tests/human-peers.test.mjs tests/conversation-pose.test.mjs
pnpm test tests/human-crowd.test.mjs tests/wardrobe-population.test.mjs tests/infected-costumes.test.mjs tests/recovered-fabric.test.mjs
```

Fixtures cover 72 distinct crew identities, an actual saved contact, a mechanic and Team visitor animated together, and 52 resident records across four rigs. The tests exercise passenger placement, recovery, weather, private-code rejection, photo mode, day changes, looting, cancellation and cleanup.
