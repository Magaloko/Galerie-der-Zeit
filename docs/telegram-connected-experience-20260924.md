# Telegram: Bot, Kanal und Gruppe

## Umgesetzt

- Privater Bot: einheitliches russisches Menü mit Katalog, Favoriten, Bestellungen, Kontakt, Einstellungen und aktiver VIP-Freigabe. Admin-Einstieg priorisiert Tagesgeschäft, Inbox, Produkte und Kanal. Befehlslisten werden für den jeweiligen privaten Chat anhand der aktuellen Rolle gesetzt.
- Gruppen: normale Unterhaltung und Kanalbeiträge werden vor Kunden-, Lead- und Medienverarbeitung ignoriert. Explizit an diesen Bot adressierte Befehle führen in den privaten Dialog; `help` und `rules` erklären die Gruppenregeln. Callback-Aktionen mit persönlichem Inhalt verlangen einen privaten Chat des auslösenden Nutzers.
- Kanal: neue Produktbeiträge verlinken per Produkt-UUID zum privaten Bot und zum produktbezogenen Anfrageformular. Ohne konfigurierten Bot-Namen bleibt der direkte Website-Link nutzbar. Der Bot zeigt nur aktuell öffentliche, verfügbare Produkte.
- Verkaufte Stücke: Admin kann einen nachverfolgten Beitrag ausdrücklich als verkauft markieren. Gespeicherter Originaltext bzw. Bildunterschrift bleibt erhalten, die Buttons verschwinden. Wiederholung nach unklarer Netzwerkantwort erzeugt keinen neuen Beitrag. Alte Beiträge ohne gespeicherten Originalinhalt werden zur manuellen Bearbeitung angezeigt.
- Aufgaben: vorhandene CRM-Aufgaben mit Kunde, VIP/Produkt, Zuständigkeit, Status und nächstem Schritt in der Mini App. Bedingte Selbstübernahme verhindert versehentliches Überschreiben einer fremden Zuständigkeit; zurückgezogene VIP-Interessen können nicht weiterbearbeitet werden.
- Inbox: Selbstübernahme, Status und interne Notiz direkt bei der Anfrage. Die Notiz wird nicht an Kunden gesendet. Kundenantworten verwenden weiterhin den vorhandenen ausdrücklichen Antwortvorgang.
- Benachrichtigungen: Bestellmeldungen sind getrennt von freiwilliger Kanalmitgliedschaft. Admin-Arbeitsmeldungen und Morgenübersicht haben unabhängige Schalter. Bestehende Opt-outs werden bei der Migration erhalten. Kontowechsel setzt die Formularwerte zurück und ein Formular des alten Kontos darf keine neuen Kontoeinstellungen überschreiben.

## Rollout

1. Migrationen 115, 116 und 117 vor bzw. mit dem neuen App-Stand anwenden. 115 speichert Kanalinhalt/Verkaufsmarkierung, 116 trennt Morgenübersicht-Einstellungen, 117 erweitert das vorhandene Feld für interne Nachrichtenarten auf VARCHAR(20).
2. Im Bot jeweils `/start` als Kunde, VIP und Admin aufrufen: Rollenmenü prüfen; VIP nach Widerruf erneut prüfen. Artikel aus einem neuen Kanalbeitrag sowie eine Anfrage mit Artikelkontext öffnen.
3. Im Testkanal Bild- und Textbeitrag veröffentlichen, echten Testverkauf durchführen, Markierung auslösen, Wiederholung und veralteten Bestand kontrollieren. Gespeicherte Originaltexte werden verwendet: nach manuellen Telegram-Textänderungen kann die automatische Markierung diese überschreiben; solche Beiträge manuell pflegen.
4. Gruppenhilfe durch `/help@<konfigurierter Botname>` anfordern und bei Bedarf als Gruppenadministrator anheften. Botantworten senden selbst keine Einladungen und heften nichts ungefragt an. Vorhandenen Kanal in Telegram mit der gewünschten Diskussionsgruppe verbinden, sofern noch nicht eingerichtet.
5. In der Inbox eine Anfrage übernehmen, einen nächsten Schritt notieren und separat antworten. Speicherfehler müssen den eingegebenen Entwurf erhalten. Eine zweite Person darf die Zuständigkeit nicht per Selbstübernahme stehlen.
6. Benachrichtigungen mit zwei Konten prüfen. Der bestehende `/api/cron/morning-digest` nutzt jetzt den eigenen Digest-Schalter. Ob der Scheduler eingerichtet ist, wurde hier nicht live geprüft; es wurde kein neuer Zeitplan aktiviert.

## Grenzen

Keine Live-Nachrichten, Kanalbearbeitungen, Einladungen, Migrationen oder Veröffentlichung in dieser lokalen Umsetzung. Der lokale Remote zeigt auf die Serverkopie; SSH- und GitHub-Authentifizierung waren nicht verfügbar. Native Telegram-Geräteabnahme sowie Produktions-Rollout bleiben auszuführen.

Neuheiten werden bewusst über die bestehende freiwillige Kanalmitgliedschaft verwaltet. Es gibt keine zusätzliche private Werbeverteilung und keine vermeintliche automatische Synchronisierung einer App-Checkbox mit Telegrams Kanalmitgliedschaft.

Die bestehende Morgenübersicht und bestehende Kauf-/Bestandslogik bleiben erhalten. Keine neue Reservierung durch VIP-Interesse. Es wurde kein Nachweis für bessere Conversion behauptet; dafür reale Einstiege, qualifizierte Anfragen und Antwortzeiten im Pilotbetrieb vergleichen.
