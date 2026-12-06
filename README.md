# USAR Life Detection

Open, low-cost sensing tools to help find survivors trapped in collapsed
buildings during the critical 24–72 hour urban search-and-rescue (USAR)
window — built to extend what dogs and professional listening devices
already do, not replace them, and usable by regular first responders, not
only specialist teams.

**Status: concept stage. Not field-tested. Practitioner-gated — see below.**

## Why this is practitioner-gated

This is frontline-responder equipment. Under the
[Communitech safety framework](https://github.com/darthdexter/communitech/blob/main/docs/safety-regulatory-framework.md),
no design work proceeds past the concept stage without an active rescue
organization (Protección Civil, Cruz Roja, or an INSARAG-classified USAR
team, e.g. the Topos brigades) involved from the start — not brought in to
review a finished prototype. **Nothing in this repo should be read as
field-ready, validated, or endorsed by any rescue organization.** No output
from any of the tools or protocols described here may be labeled "clear" —
only "no detection" or "insufficient data."

## What's here

Three sensing approaches have been explored, all aimed at the same problem
but using different modalities. They're kept in one repo because they share
the same gating rules and because the strongest real system likely combines
more than one of them.

| Doc | Approach | Status |
|---|---|---|
| [`docs/acoustic-detection.md`](./docs/acoustic-detection.md) | Coupled listening protocol + guided search, informed by predatory burrowing-animal biomimicry | Furthest along — S3's quorum logger exists both as a single-device app ([`tools/bitacora-s3-offline.html`](./tools/bitacora-s3-offline.html)) and as a multi-device hub ([`server/`](./server/), see [setup guide](./docs/termux-hotspot-setup.md)) with broadcast/chat, geotagged photo capture, and hub-to-hub federation (see [`docs/arquitectura-red.md`](./docs/arquitectura-red.md)); S1's build-guide draft still needs recovering |
| [`docs/radar-vital-signs.md`](./docs/radar-vital-signs.md) | mmWave/UWB radar for breathing and heartbeat, gated by cheap acoustic/gas cues to avoid wasting an expensive scan | Mechanism design complete (MG-01/02/03), no hardware built yet |
| [`docs/biomimetic-breadcrumbs.md`](./docs/biomimetic-breadcrumbs.md) | Dead-reckoning probe swarms that leave stigmergic markers, inspired by ant/mole-rat/star-nosed-mole navigation | Earliest stage — two candidate concepts, neither built |

The acoustic approach's S3 (quorum decision protocol) is the recommended
starting point for anyone picking this up, because it needs no hardware and
produces the ground-truth data the radar and breadcrumb approaches would
both need later.

## Continuity

This repo exists so the work survives even if its original author stops
participating — see
[Communitech's governance doc](https://github.com/darthdexter/communitech/blob/main/GOVERNANCE.md)
for how maintainership and forking work. In short: everything here is openly
licensed (see [LICENSE](./LICENSE)), so anyone can fork and continue
regardless of who maintains this specific repo.

## License

Software (firmware, logging apps, decision-protocol code) is licensed
GPL-3.0-or-later. Hardware designs, once any exist, should be licensed
CERN-OHL-S-2.0. See [LICENSE](./LICENSE).
