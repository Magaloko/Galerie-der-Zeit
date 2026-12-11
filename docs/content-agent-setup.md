# Content agent: local implementation and deployment prerequisites

Status: development only. Do not enable in production before end-to-end verification.

The private bot conversation uses `/content` and `/content_stop`. A linked active admin can enqueue a report with `/content_plan <topic>` and check it with `/content_status`. For a real one-person test, `/content_test <topic>` limits delivery to the initiating admin. Starting a report runs the preconfigured Apify task and may incur charges. The task's own saved input controls what Apify searches; the topic is passed to the report model, not automatically to the task. Select and configure an appropriate task explicitly.

The server needs `APIFY_TOKEN`, `APIFY_TASK_ID`, `DEEPSEEK_API_KEY` (or the existing admin setting), and `CRON_SECRET`. Keep secrets in the deployment environment, never in source control. PDFKit generates the A5 portrait and A4 landscape reports with the Cyrillic Noto Serif font installed by the Dockerfile. Apply migrations 132 and 133 using the project's approved migration process after backup.

The existing scheduler must call `GET /api/cron/content-agent` with the `x-cron-secret` header repeatedly (for example once per minute). This endpoint does not create a schedule. Each call processes one job stage. The Apify task may run for multiple calls. Only active, Telegram-linked admin/superadmin accounts with notifications enabled receive files. No public report URL is generated. Conversations and reports are stored in the database; sending a report supplies research data and conversation history to the configured AI provider.

`research_starting` and `building` indicate an interrupted operation requiring investigation. Do not blindly restart `research_starting`: Apify may have accepted the paid run. Delivery entries in `sending` or `uncertain` require checking Telegram before a manual resend; the worker intentionally does not retry them automatically. Inspect the matching job and deliveries using authorized admin database access; no recovery interface is implemented yet.

Before release, test a paid task with a controlled budget, review the selected sources and generated facts, verify both PDF layouts in the actual container, and use a dedicated test admin to verify all three documents, failure handling, scheduler operation, and no duplicate sends. Validate backups and migrations before any deployment.
