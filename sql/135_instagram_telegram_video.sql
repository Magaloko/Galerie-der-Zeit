-- ---------------------------------------------------------------------------
-- 135 · Telegram-Video für Instagram-Posts (nativer Kanal-Broadcast)
--
-- Ermöglicht es Admins, Reel-Videos direkt über den Telegram-Bot hochzuladen.
-- Gespeichert wird nur die Telegram file_id (0 Speicherbedarf auf dem Server),
-- sodass "В канал" das echte Video mit Autoplay + Shop-/Instagram-Buttons
-- direkt im Telegram-Kanal ausspielt.
--
-- Rein additiv: bestehende Zeilen behalten NULL (Fallback auf Cover/Text).
-- ---------------------------------------------------------------------------

ALTER TABLE sebo.instagram_posts
  ADD COLUMN IF NOT EXISTS telegram_video_file_id TEXT;

COMMENT ON COLUMN sebo.instagram_posts.telegram_video_file_id IS
  'Telegram Bot API video file_id für nativen Autoplay-Broadcast im öffentlichen Kanal';
