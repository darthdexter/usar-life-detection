# Radar Vital-Signs Detection

## Origin

Started from evaluating radar hardware paths for detecting heartbeat/breathing
through walls (mmWave, UWB, DIY FMCW/SDR), then repurposed toward USAR once
the collapsed-building use case was identified as a better fit than active
fires (lower frequencies, 1–3 GHz, are needed because rubble attenuates
higher frequencies — this rules out simple 60 GHz mmWave modules for this
specific use case, unlike the original through-wall framing).

Existing commercial precedent: NASA JPL/DHS's FINDER system, which detected
breathing and heartbeat through rubble and was credited with aiding survivor
discovery after the 2015 Nepal earthquake.

## Biomimetic mechanism genomes

Abstracted from dogs, mosquitoes, bats, bacteria, moths, and honeybees into
three mechanism genomes (each with an explicit disanalogy check against the
rubble environment, per Communitech's biomimetic-reasoning method):

- **MG-01 — Sniff Gate.** A cheap gas/CO₂ cue gates an expensive radar scan,
  so the radar only runs where there's already a chemical signal worth
  investigating.
- **MG-02 — Stereo Adaptive Dwell.** Two nodes do coarse-to-fine scanning,
  dwelling longer where an initial pass suggests signal.
- **MG-03 — Pack Quorum.** Commit to a detection only when independent
  modalities agree — mirrors the quorum logic in the acoustic approach's S3.

## Proposed solutions

- **S1 — Gas-gated radar.** MG-01 applied directly: cheap sensor gates
  expensive hardware.
- **S2 — Two-node radar.** MG-02 applied: coarse-to-fine dwelling across two
  sensor positions.
- **S3 — Quorum protocol + logging (recommended starting point, same logic
  as the acoustic approach's S3).** Needs no radar hardware; produces the
  ground-truth data S1 and S2 would need to validate against.

## Relationship to the acoustic approach

S3 here and S3 in `acoustic-detection.md` use the same underlying quorum
logic (weighted voting, shared-failure-mode discounting, blind confirmation)
applied to different sensor modalities. These likely converge into one
shared decision-protocol implementation rather than two separate codebases —
whoever picks this repo up should evaluate merging them before building
hardware for either modality.

## Status

Mechanism design and solution outline complete. No hardware built. No
institutional partner contacted for this specific radar track (see
`acoustic-detection.md` for the shared partnership requirement).
