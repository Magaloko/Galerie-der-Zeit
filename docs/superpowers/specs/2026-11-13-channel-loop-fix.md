# Channel product access and continuous discovery

The owner requested automatic return to the first product after the last, working channel product access, and all product photos in the channel. Implement on the existing Next.js/Telegram stack.

Discovery loops only once all filtered pages are loaded; before that it fetches the next page. Keep action receipts and undo across the boundary, never resave favourites automatically, and retain empty/error states.

The configured bot was verified read-only as having a Main Mini App. Channel view/question buttons will use Telegram startapp links with the product UUID. The Mini App root resolves the start parameter to a public product slug or prefilled contact route and redirects. Unavailable/invalid entries fall back to the catalogue; no account linking or rights change. Existing private /start links remain supported.

Integrate the already reviewed/tested PR41 album implementation and its additive migration128. Existing single-photo posts retain their original message and receive missing photos during explicit synchronization; avoid duplicate new publications and never reset uncertain sends. Telegram cannot insert media into an old album, so additions appear at the current channel timeline position.
