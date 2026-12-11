# Admin-Recovery: bestehende Arbeit sicher fertigstellen

Nutzerauftrag: Mailzugang und Recovery fertigstellen gemäß bereits besprochenem Abgleich. Brevo-Zugang aktuell401; Nutzer möchte die Anmeldung beim Mailanbieter später erledigen. Keine weitere Passwortzurücksetzung seines bestehenden Kontos. Kein Live-Deployment ohne gesonderte Freigabe.

Auf aktuellem Google-main bestehende Admin-Requestseite/Link und SHA256-Ausstellung samt Legacy-kompatibler Einlösung gemeinsam integrieren. Nur vorhandene aktive Admins, generische Bestätigung, vorhandene IP-/Kontolimits, strikter abgewarteter Mailversand. Bei fehlgeschlagenem Versand den exakt von dieser Anfrage ausgestellten Token invalidieren; ein neuerer paralleler Token bleibt erhalten. Keine Tokens/Providerantworten loggen. Die historischen Einladungen48hex bleiben bis Ablauf gültig, gespeicherte64hex-Digests sind nicht einlösbar.

Google und normaler Adminlogin bleiben unverändert; keine Telegram-Änderungen und keine Migration120/121. Bestehende Sitzungen werden nicht zusätzlich widerrufen, entsprechend dem bisherigen Verhalten. Mailzugang/Versandabnahme bleiben ausdrücklich offen, solange das Konto nicht zugänglich ist. Kein automatischer Anbieterwechsel und kein echter Reset-/Mailtest ohne konkrete Freigabe.
