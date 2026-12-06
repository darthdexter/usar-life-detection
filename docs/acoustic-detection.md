# Acoustic Detection

## Hypothesis

A cheap, coupled acoustic listening kit plus a disciplined, guided search
protocol gets most of the value of expensive professional seismic/acoustic
life-detection equipment, at a fraction of the cost and deployable by
regular first responders rather than only specialist USAR teams.

## What the biomimetic pass changed

Initial design treated this as a classification problem (train a model to
recognize human sounds under noise). A deeper pass studying predatory
burrowing animals (Namib golden mole, blind mole-rat, horned desert viper,
sandpipers, trapdoor spiders) surfaced three points that changed the
center of gravity of the design:

1. **Coupling beats sensitivity.** Every one of these animals presses its
   body against the ground to listen. A cheap sensor firmly coupled to
   rebar or a slab beats a good microphone in open air.
2. **Probe actively, don't just listen.** Thump-and-read-the-echo (viper,
   mole-rat head-drumming) opens a path to finding silent, unconscious
   victims and survivable voids — something passive listening can't do.
3. **Search the habitat before the prey.** Prioritize structurally likely
   void locations before listening everywhere equally.

**Conclusion: the AI classifier is one part of the system, not the center
of it.** Investment should go first into coordination, geometry (which
locations get checked and in what order), and shared search memory across
multiple listening stations — the "chorus-stigmergy" design draws on
chorusing frogs, ant stigmergy, and Bayesian search theory for this layer.

## Proposed solutions, in build order

- **S1 — Coupled listening kit + guided protocol (MVP).** Cheap, ruggedized
  contact microphones, a paper or app-based decision card, and a strict
  protocol (rescuers step back during a scan; any nearby motion including
  the operator's own breathing swamps the signal).
- **S2 — Viper-bar bearing tool.** Two-point bearing from arrival-time
  differences, modeled on horned-viper jaw stereo bearing, for coarse
  directional localization without a full array.
- **S3 — Quorum decision protocol + logging (recommended starting point).**
  Requires no hardware. Formalizes an evidence vocabulary with blind-
  confirmation rules, weighted voting across sectors/modalities that
  accounts for shared failure modes, and a live Priority/Possible/
  No-detection board. Two implementations exist in this repo:
  - [`tools/bitacora-s3-offline.html`](../tools/bitacora-s3-offline.html) —
    single device, fully offline, no network needed at all.
  - [`server/`](../server/) — a multi-device version for when several
    responders need to share one live board. One Android phone runs a
    hotspot (no internet) and a small Node.js server
    (`server/bitacora-central.js`, zero external dependencies); other
    phones connect over that local WiFi and see the same board, with each
    device queuing its own readings locally and retrying on its own if the
    connection drops. See
    [`docs/termux-hotspot-setup.md`](./termux-hotspot-setup.md) for setup —
    it must be installed and drilled in advance, not during an actual
    emergency. iOS can't reliably host the server side; an iPhone-only team
    should use the single-device app instead and consolidate by CSV.

  **The weights and thresholds in both are the same reasoned starting
  point, not a validated standard — they need review and tuning with the
  institutional partner during drill testing, before any real use.**

  The multi-device version (`server/`) also includes, beyond the shared
  board:
  - **Broadcast + chat**, so responders can send a highlighted alert
    ("evacuate sector B") or a normal message to everyone connected,
    without depending on any third-party app or internet access — it's
    the same local hub, same polling pattern.
  - **Geotagged photo capture.** Each device can take or pick a photo;
    the app reads the device's own GPS at that moment (more reliable
    than depending on whatever GPS the phone's camera app may or may not
    have embedded), compresses it client-side, and writes its own
    minimal EXIF (GPS + orientation), XMP (coordinates + sector/
    observer/note) and IPTC (caption/keywords/byline — IPTC has no
    standard GPS field, so coordinates live in EXIF/XMP and IPTC carries
    only text context) before uploading — see
    `server/public/exif-writer.js`.
  - **Device-count limit, reserved master-server slots, and hub-to-hub
    federation** — see [`docs/arquitectura-red.md`](./arquitectura-red.md).
    Linked hubs now pull-sync readings, messages, and photos (with their
    bytes) from each other and merge them without duplication, verified
    with two real hub instances running in parallel.
- **S4 — Thump-mapping for survivable voids (research track, not MVP).**
  Active probing to rank voids by survivability, framed as requiring
  structural engineers and USAR partners from the start — genuinely novel
  but unvalidated in real rubble.

## Field methodology (volunteer-facing)

[`docs/metodologia-grid-busqueda.md`](./metodologia-grid-busqueda.md) adapts
published grid-sectorization and systematic-search concepts (INSARAG
Guidelines, FEMA US&R Field Operations Guide) into a simplified protocol for
volunteers without formal USAR training, and ties the sector-naming
convention directly to the logger's `sector` field — including why that
naming convention has to be agreed in advance once more than one hub is
linked (see `docs/arquitectura-red.md`). A condensed, printable one-page
version is at
[`docs/guia-rapida-voluntarios.pdf`](./guia-rapida-voluntarios.pdf). Same
gating as everything else here: draft for drill use, not validated doctrine.

## Required before any field use

1. Institutional partner secured (Protección Civil, Cruz Roja, or a named
   volunteer brigade such as the Topos) — this gates everything below it.
2. Evidence vocabulary and blind-confirmation rules defined and agreed with
   that partner.
3. Drill tests against defined pass/kill metrics, not real survivors, before
   any claim of effectiveness.
4. Publishing on Communitech only with practitioner co-authorship, per the
   practitioner-gating rule.

## Open questions

- The S1 build-guide draft (decision card, kit parts list, step-by-step
  protocol) still needs to be located/recreated and committed here — only
  the S3 logger has been recovered so far.
- No real-world drill or validation data exists yet. The logger's weights
  and thresholds are unvalidated until drill-tested with a partner.
- An institutional partner has not yet been contacted.
