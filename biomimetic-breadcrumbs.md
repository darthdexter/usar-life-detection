# Biomimetic Breadcrumb/Probe Navigation

## Origin

Explored how burrowing animals (moles, ants, razor clams, cockroaches)
navigate underground without light, radio, or maps, and what principles
could inform tools for locating survivors in collapsed buildings — a more
exploratory, earlier-stage track than the acoustic or radar approaches in
this repo.

Key domain grounding: dead reckoning, path integration, stigmergy, INSARAG
marking conventions, the 24–72 hour survival window, and the DARPA
Subterranean Challenge as prior art for autonomous subsurface navigation.

**Important negative finding:** an initial idea based on mole-rat magnetic
compass navigation broke on contact with reinforced concrete (rebar
disrupts the magnetic cues these animals rely on) — a useful disanalogy
check, not a dead end for the whole approach. Field evidence from the 2017
Mexico City earthquake also showed rescuers prioritized dogs and
microphones over cameras, reinforcing that acoustic/tactile sensing matters
more than vision in this environment.

## Two candidate concepts

1. **Fingerprint-anchored breadcrumb swarms.** Small probes that dead-reckon
   their position, leave coarse place-type markers that double as relay
   nodes, and follow ant-style jam-avoidance rules when multiple probes
   compete for the same path.
2. **Listening-first foveated probes.** Compressible crawlers that bring
   acoustic sensors closer to voids than a human rescuer can physically
   place them — complementary to, not a replacement for, the acoustic
   detection approach in this repo.

## Status

Earliest-stage of the three approaches in this repo. Neither concept has
moved past the design/mechanism stage — no prototype, no partner contact,
no drill testing. Whoever picks this up should treat it as a longer-horizon
research track relative to the acoustic approach's S3, which is ready to
build now.

## Practitioner gating

Same rule as the rest of this repo: no prototype or field test proceeds
without an active rescue organization involved from the design stage, per
the [Communitech safety framework](https://github.com/darthdexter/communitech/blob/main/docs/safety-regulatory-framework.md).
