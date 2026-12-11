# Telegram product quick editor

User delegated design choices: edit name, price and existing location choices in the expanded row, save together. Lazy photo section uploads one image through the existing pipeline and selects a main image. No photo deletion here; full editor remains available. Photos save immediately and retain dirty text fields. Existing channel synchronization uses create=false.

1. Add strict fresh-admin server actions for text save, image read and product-scoped main-image selection, with tests for authorization, validation, ownership and channel warnings.
2. Add focused client component with decimal-comma validation, dirty indicator, immediate photo operations, persistent errors and synchronous duplicate-operation lock. Integrate busy state with row actions and location metadata with list query.
3. Test component behavior, row protections and pagination; run TypeScript and lint, independent review, CI/build. Record release status in PROJECT_STATE before any push.
