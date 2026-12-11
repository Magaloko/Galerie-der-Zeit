# Admin-Bot: Aufgaben erfassen und verwalten

Stand: 2026-12-01

## Ausgangslage

Die Admin-Mini-App konnte Aufgaben bereits anlegen (`/tg/admin/tasks/neu`) und
pflegen (`offen`/`in_arbeit`/`erledigt`, Notiz, Übernahme). Im **Bot** fehlten
beide Richtungen: weder Aufgabe anlegen noch Aufgaben aus dem Chat erledigen.

## Was neu ist (nur Bot-Seite)

**Aufgabe anlegen**

```
/task Проверить витрину !высокий @завтра
/task Позвонить поставщику | уточнить наличие вазы @2026-12-24
```

* Text hinter `/task` → Titel (max. 200 Zeichen)
* `|` → Beschreibung / nächster Schritt (max. 2000 Zeichen)
* `!низкий` `!нормальный` `!высокий` `!срочно` → Priorität
* `@сегодня` `@завтра` `@послезавтра` `@пн…@вс` `@24.12` `@2026-12-24` → Fälligkeit
* ohne Text → Formathilfe statt Fehlermeldung

**Aufgaben verwalten**

* `/tasks` (Alias `/задачи`, `/aufgaben`) → offene Aufgaben als **eine**
  Nachricht, sortiert nach Fälligkeit, dann Priorität
* je Zeile `✓` (закрыть) und `▶` (в работу; übernimmt nur freie oder eigene
  Aufgaben)
* `🔥 Приоритет` schaltet нормальный → высокий → срочно → нормальный weiter
* nach jedem Klick wird dieselbe Nachricht in die aktualisierte Liste
  umgeschrieben — kein Nachrichten-Spam
* neuer Admin-Menüpunkt `🗂 Задачи` (`callback_data: tasks`), zusätzlich in
  `/help` und in der Admin-Command-Liste

## Datenmodell

`sql/134_telegram_task_capture.sql` — rein additiv auf `sebo.tasks`:

| Spalte | Zweck |
|---|---|
| `quelle` (`crm` \| `telegram` \| `mini-app`) | Herkunft; Bestandszeilen bleiben `crm` |
| `telegram_chat_id` | Chat, aus dem die Aufgabe kam |
| `idx_tasks_open_due` | partieller Index für offene Aufgaben |

`taskErstellen` in `src/lib/db/crm.ts` nimmt beide Felder optional entgegen;
bestehende Aufrufer (Kundenkarte, Mini-App) bleiben kompatibel. Die Mini-App
schreibt jetzt `quelle = 'mini-app'`, der Bot `quelle = 'telegram'`.

## Schutzregeln (unverändert)

* VIP-Aufgaben mit zurückgezogenem Interesse sind gesperrt — weder ändern noch
  wieder öffnen (Sperr-Reihenfolge Interesse → Aufgabe wie beim Rückzug).
* „В работу" übernimmt nur freie oder eigene Aufgaben; fremde bleiben
  unangetastet und melden das im Chat.
* Aufgaben im Bot erfordern einen verknüpften Admin.

## Zeitzone

Fristen rechnen in Almaty-Zeit (UTC+5, keine Sommerzeit) und enden um 18:00
Ortszeit. Die Umrechnung liegt in `src/lib/telegram/task-syntax.ts` und ist
unabhängig von der Server-Zeitzone.

## Tests

| Datei | Deckt ab |
|---|---|
| `telegram-task-syntax.test.ts` | Parser: Prioritäten, Fristen, Fehlerfälle, Zeitzone, Längen |
| `telegram-task-messages.test.ts` | Nachrichtenbau, HTML-Escaping, 64-Byte-Callback-Limit, Callback-Parser |
| `db-bot-task-capture.test.ts` | Anlegen über `taskErstellen`, Sortierung, Abschließen, Übernahme-Schutz, Prioritäts-Zyklus, VIP-Sperre |

## Nicht Teil dieses Pakets

* Freitext eines Admins landet weiterhin als Lead in der Inbox
  (Bestandsverhalten). Aufgaben entstehen über `/task`, die Mini-App oder die
  Kundenkarte.