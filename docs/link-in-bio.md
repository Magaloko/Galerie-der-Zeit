# Instagram link page

Route: `/links`, implemented by `src/app/links/page.tsx`. Published URL: **https://galerie.apps.dadakaev.tech/links**. A later custom-domain change follows the existing root `metadataBase` setting.

The site uses Next.js16 App Router, React19, TypeScript, Tailwind4 and CSS tokens from `src/app/globals.css`. `/links` sits outside `(public)` and `(telegram)`: it inherits the root fonts/theme, metadata base and shared providers without adding the shop header, bottom navigation, smooth-scroll/animation provider, chat widget or Telegram SDK. The page itself is a Server Component, adds no client-side code/dependencies, and needs no extra database queries. Shared root settings/providers still apply.

Branding reuses the existing Hourglass and Wordmark SVG/text components. Cobalt `#1B2566`, coral `#E8703A`, parchment `#F5F1EA`, Italiana/Cormorant display faces and Inter/Source Sans body faces come from existing tokens/fonts; admin theme overrides continue to work. The existing `/opengraph-image` provides the share image. The route defines its own title, description, canonical, Open Graph/Twitter fields and appears in the sitemap.

## Edit the buttons

Admins can edit the active contact destinations under **Einstellungen → Контакты страницы ссылок**. Empty values hide the corresponding button. These settings affect `/links` only. For the default labels and order, `linksConfig` in `src/config/links.ts` is an ordered array:

```ts
{
  id: "whatsapp",
  type: "whatsapp",
  label: "Написать в WhatsApp",
  description: "Вопросы о предметах, заказе и доставке.",
  url: "https://wa.me/YOUR_INTERNATIONAL_DIGITS",
  active: true,
  featured: false,
}
```

The default WhatsApp destination is Austria (`https://wa.me/436781228875`). Saved `/links` contact destinations override the defaults; the other public website contact channels remain independently configured in `src/config/contact.ts`.

- Reorder objects to reorder buttons; remove one or set `active:false` to hide it.
- An empty/whitespace URL hides an entry even when active.
- `featured:true` selects the coral treatment.
- Supported icon types: `whatsapp`, `telegram-bot`, `telegram-channel`, `email`, `website`, `mini-app`, `tiktok`, `phone`, `location`.
- HTTPS links open with `_blank`/`noopener noreferrer`. Telegram `https://t.me/...` and WhatsApp `https://wa.me/...` retain web fallbacks. `mailto:`, `tel:` and same-site `/paths` stay with the native/current-tab handler.
- Use `mailto:hello@example.com` for email, `tel:+77001234567` for a phone, and an HTTPS maps URL for location. Unsupported/malformed schemes and URLs with embedded credentials are omitted.

The initial bot URL is `galeriediutemps_bot`. Mini-App, TikTok, Phone and Location remain disabled configuration slots. Contact destinations can be updated in the admin settings; changing labels or adding other button types still requires deployment.

## Release — 2026-11-20

User explicitly authorized publication. PR52 merged00:01:33UTC as2e674355a24c778a26c3bd3be0bb4070bfa35d44, identical source tree to reviewedb28f1385. PR Build44640602702 and Test44640602738 passed:1502/1502 tests twice,218 files,0 failed/skipped; fresh migrations/schema green. No new SQL; read-only dry-run found0 pending migrations. Private business/container baseline: `/root/backups/galeriedutemps/links-release-20261120`; rollback image `rollback/galeriedutemps:before-links-20261120`.

Coolify4223 finished00:08:21UTC. Exact image2e674355/containere366c6d47a42 healthy; Coolify reports running:healthy. Post-release checks preserved all108 product business digests,3 customer rows,4 order IDs and lead/message IDs, migration ledger, critical environment and persistent mounts. Seven live HTTP checks passed (DB health, infra, sitemap with /links, catalogue, mobile-UA page, social-preview page, preview image); both WhatsApp hrefs, canonical and OG URLs confirmed.

Production-browser checks at390px and320px show6 links, no horizontal overflow, tap heights78px+,0 console errors. Native WhatsApp/mail clients were not opened and no messages or emails were sent. Actual Instagram phone WebView was not tested. Live screenshots and release proof: `docs/verification/links-20261120/`. Main Build44642452396 and Test44642452405 passed:1502/1502 tests twice,218 files,0 failed/skipped, coverage completed00:13:30UTC; migration/schema check passed. A docs-only [skip ci] commit records the outcome without changing the running application.
