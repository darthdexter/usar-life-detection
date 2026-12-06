# Contributing

This project is concept-stage and practitioner-gated — read the
[README](./README.md) before anything else, especially the rule that
nothing here may claim field-readiness or produce a "clear" output.

## Highest-value contributions right now

1. **An actual introduction to a rescue organization.** More valuable than
   any code or design right now — see [GOVERNANCE.md](./GOVERNANCE.md).
2. **Drill-testing the S3 logger** — both
   [`tools/bitacora-s3-offline.html`](./tools/bitacora-s3-offline.html)
   (single device) and [`server/`](./server/) (multi-device hub, see
   [setup guide](./docs/termux-hotspot-setup.md)) — against defined
   pass/kill metrics, and tuning their shared weights/thresholds. Both are
   built but unvalidated.
3. **Recovering or rebuilding the S1 build-guide draft** (decision card,
   kit parts list, step-by-step protocol) referenced in
   `docs/acoustic-detection.md`.
4. **Evaluating whether the acoustic and radar S3 quorum protocols should
   merge** into one shared decision-protocol implementation.

## Safety

Anything that could be read as a claim of effectiveness, field-readiness, or
endorsement by a rescue organization needs that organization's named,
written sign-off first — see Communitech's
[safety framework](https://github.com/darthdexter/communitech/blob/main/docs/safety-regulatory-framework.md)
and its practitioner-gating section.
