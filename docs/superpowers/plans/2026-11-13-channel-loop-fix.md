# Channel access and discovery loop implementation

Goal: correct the owner's reported live flow using the existing app and prepared album work.
Spec: docs/superpowers/specs/2026-11-13-channel-loop-fix.md

- [x] Integrate PR41 preserving current discovery/location code and release history.
- [x] Reproduce final-card loop and channel startapp failures with focused regression tests. Implement looping with pagination/undo preserved, shared public product-start destination, root redirect and updated channel links.
- [x] Run focused suites, real DB album/entry checks, TypeScript/lint, actual component browser cases and independent review. Document limits and create PR; verify complete CI.
- [x] Publish the fixes within the ongoing live feature scope, verify healthy exact commit/schema/API/UI, and synchronize already tracked channel products using durable album receipts without creating posts for unrelated products.
