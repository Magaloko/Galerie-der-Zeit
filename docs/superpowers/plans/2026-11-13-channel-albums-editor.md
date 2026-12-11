# Channel albums and product editor details

User authorized multi-photo channel publication and redesign of additional product information. Work on feat/telegram-product-albums-20261113 stacked on the verified but unmerged PR40. No main push, live messages or deployment.

Design: canonical image order, main first, deduplicated URLs. New multi-photo publications send groups of 2–10 (single remainder as photo), then one product-text message with existing buttons. Persist every returned photo ID and a durable send claim; ambiguous sends require reconciliation, never automatic resend. Existing photo posts retain their original message and receive remaining photos. Saves edit known image slots, append new batches, and delete removed trailing slots; Telegram deletion restrictions must surface as errors. Sold/hidden posts retain old photos but lose availability and purchase buttons. No private metadata/images published while hidden.

Editor: keep the existing disclosure, divide its contents into description, item history/material and sales/display sections with icon headings, readable helper text, responsive pairs and theme tokens. Preserve field labels, state, save payload and optionality.

- [x] Add failing behavioral tests for album publication/checkpointing, 11-photo batching, legacy posts, added/removed images, uncertain-send guards and sold album text.
- [x] Add additive migration for media ledger/send claim and album content kind; implement URL media API wrappers, canonical photo loading and durable publication/gallery synchronization. Update channel operational visibility and sold action.
- [x] Restyle editor additional information with existing tokens and verify existing save behavior.
- [x] Run targeted unit/DB tests, TypeScript, scoped lint, actual component browser preview and independent review. Record evidence/limitations. No deployment.
- [x] Prepare the stacked PR handoff; full CI runs after push.
