import fs from "fs";
import path from "path";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
const { Pool } = pg;

const CHANNEL = "@galeriedutemps";
const BOT_USERNAME = "galeriediutemps_bot";

const POSTS = {
  "test-serebra-i-kamney": {
    image: "public/images/journal/silver-jeweler-test.webp",
    caption:
      `✦ <b>Как отличить настоящее серебро и камни от красивой подделки?</b>\n\n` +
      `На европейских рынках две внешне почти одинаковые вещи могут отличаться по материалу и возрасту в десятки раз. Даже старое клеймо за сто лет стирается — поэтому в Вене мы проверяем предметы специальным составом от австрийского ювелира.\n\n` +
      `За 10 секунд капля реактива даёт честный ответ:\n` +
      `• <b>рубиновый цвет</b> — серебро 925 и выше\n` +
      `• <b>тёмно-бордовый</b> — классическая европейская 800–835 проба\n` +
      `• <b>зеленоватый</b> — альпака, латунь или тонкое покрытие\n\n` +
      `В новом разделе <b>Журнал</b> разобрали разницу между серебром и Old Sheffield / Berndorf, проверку богемских гранатов под 10× лупой и чек-лист покупателя.\n\n` +
      `👇 Откройте полную статью прямо в мини-приложении:`,
  },
  "taynye-rynki-evropy": {
    image: "public/images/journal/europe-flea-markets.webp",
    caption:
      `✦ <b>Тайные блошиные рынки Европы: куда коллекционеры едут в 6 утра</b>\n\n` +
      `Если вы пришли на блошиный рынок Европы в 11 утра — вы пришли на прогулку, а не на охоту. Настоящие находки (семейное серебро, фарфор без сколов, подсвечники до 1910 года) уходят между 6:00 и 8:00 утра.\n\n` +
      `Собрали карту главных точек Европы: Вена (Нашмаркт и торги), Париж (Сент-Уан), Брюссель, Прага, Германия и Англия.\n\n` +
      `👇 Читать путеводитель в мини-приложении:`,
  },
  "sekrety-kleym-evropy": {
    image: "public/images/journal/european-hallmarks.webp",
    caption:
      `✦ <b>Секреты европейских клейм: как за 3 минуты узнать возраст и уровень вещи</b>\n\n` +
      `Переверните старинную ложку или поднос — там зашифрован её паспорт. Знали ли вы, что «90» или «100» на немецких приборах — это НЕ проба серебра, а во Франции квадратное клеймо означает серебрение?\n\n` +
      `Сохраняйте 3-минутную шпаргалку по клеймам Австрии, Германии, Англии и Франции.\n\n` +
      `👇 Открыть шпаргалку в мини-приложении:`,
  },
  "uhod-i-chistka-vintazha": {
    image: "public/images/journal/antique-care-polishing.webp",
    caption:
      `✦ <b>Как в Европе чистят и сохраняют антиквариат: 7 правил</b>\n\n` +
      `Почему посудомойка убивает столетний фарфор за 2 цикла, почему сода царапает серебро и стирает Sheffield, зачем оставлять деликатную патину и как хранить серебро с кусочком обычного мела.\n\n` +
      `👇 Читать все 7 правил в Журнале Galerie du Temps:`,
  },
};

async function main() {
  const slug = process.argv[2] || "test-serebra-i-kamney";
  const post = POSTS[slug];
  if (!post) throw new Error(`Unknown slug: ${slug}`);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let token;
  try {
    const r = await pool.query(
      `SELECT access_token FROM sebo.kanal_konten WHERE kanal = 'telegram' AND aktiv = true AND access_token IS NOT NULL ORDER BY id DESC LIMIT 1`,
    );
    token = r.rows[0]?.access_token;
  } finally {
    await pool.end();
  }
  if (!token) throw new Error("No active Telegram bot token found in sebo.kanal_konten");

  // 1. Update global bot commands to include /journal
  const cmdRes = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      commands: [
        { command: "start", description: "Запустить бота" },
        { command: "menu", description: "Главное меню" },
        { command: "shop", description: "Открыть каталог" },
        { command: "journal", description: "Журнал: гиды и статьи" },
        { command: "instagram", description: "Лента Instagram по темам" },
        { command: "reels", description: "Reels по категориям" },
        { command: "neu", description: "Новые поступления" },
        { command: "kontakt", description: "Спросить куратора" },
        { command: "help", description: "Помощь и команды" },
      ],
    }),
  });
  const cmdJson = await cmdRes.json();
  console.log("setMyCommands:", cmdJson.ok);

  // 2. Publish photo teaser with inline deep-link buttons to @galeriedutemps
  const form = new FormData();
  const imgPath = path.resolve(post.image);
  const imgBytes = fs.readFileSync(imgPath);
  form.append("chat_id", CHANNEL);
  form.append("photo", new Blob([imgBytes], { type: "image/webp" }), path.basename(imgPath));
  form.append("caption", post.caption);
  form.append("parse_mode", "HTML");
  form.append(
    "reply_markup",
    JSON.stringify({
      inline_keyboard: [
        [
          {
            text: "📖 Читать статью в мини-аппе",
            url: `https://t.me/${BOT_USERNAME}?startapp=j_${slug}`,
          },
        ],
        [
          {
            text: "📚 Все 4 статьи Журнала",
            url: `https://t.me/${BOT_USERNAME}?startapp=journal`,
          },
          {
            text: "✨ В наличии",
            url: `https://t.me/${BOT_USERNAME}?startapp`,
          },
        ],
      ],
    }),
  );

  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram sendPhoto failed: ${JSON.stringify(data)}`);
  }
  console.log("Published to channel:", CHANNEL, "message_id:", data.result.message_id);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
