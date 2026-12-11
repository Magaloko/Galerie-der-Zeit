import fs from "fs";
import path from "path";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const { Pool } = pg;
const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = "produktbilder";

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing in .env.local");
}

async function uploadToSupabase(localRelPath, storagePath, contentType) {
  const bytes = fs.readFileSync(path.resolve(localRelPath));
  const url = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${storagePath}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SUPABASE_KEY}`,
      apikey: SUPABASE_KEY,
      "Content-Type": contentType,
      "x-upsert": "true",
    },
    body: bytes,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Upload failed (${res.status}) for ${storagePath}: ${txt}`);
  }
  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${storagePath}`;
  console.log("Uploaded:", publicUrl);
  return publicUrl;
}

// Real Galerie du Temps product photos already live in Supabase Storage
const REAL = {
  silverSet: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/f1533d4a-b08a-4cb7-b6f5-9d40ca05440f/original.jpg",
  garnetRing: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/1b0b7e7b-22ce-4d98-92a1-3a454a8e2675/original.jpg",
  garnetSet: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/0bc2a08d-dc49-4879-bd33-bca6f60dd5d2/original.jpg",
  garnetBracelet: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/edd3c293-9fdf-43ef-8f64-dce3a139b5e6/original.jpg",
  turquoiseEarrings: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/6cce05d3-ec83-4395-9f64-f64210b80447/original.jpg",
  berndorfTongs: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/b1b4abd1-abe8-49e4-a137-30bb1141b6ca/original.jpg",
  berndorfServer: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/e1d38159-511c-4cf8-a581-a76590857a9c/original.jpg",
  englandBasket: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/499c167e-4c02-4108-8508-57ff21fc0286/original.jpg",
  franceScoop: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/d787df47-f30f-4e7f-ba38-57980e4027c5/original.jpg",
  teaSet: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/31810114-3397-4842-8853-0df7558302f1/original.png",
  sugarBowl: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/32ca199c-7ee4-4248-b812-e8073ec2f31d/original.jpg",
  rosebowl: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/53646164-4623-4dd3-b9bb-a207864a930a/original.jpg",
  bouillotte: "https://ovxtmihtoemqiblmccfn.supabase.co/storage/v1/object/public/produktbilder/produkte/c7aa6b1a-194d-4378-8adf-fa24acba3d00/original.png",
};

function photoPairHtml(items) {
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:18px 0;">
    ${items
      .map(
        it => `<figure style="margin:0;background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:16px;overflow:hidden;">
        <img src="${it.url}" alt="${it.caption}" style="width:100%;aspect-ratio:4/3;object-fit:cover;display:block;margin:0;border-radius:0;" />
        <figcaption style="padding:10px 12px;font-size:13px;line-height:1.45;color:#4F4840;background:#FFFFFF;">
          <strong style="color:#1B2566;display:block;margin-bottom:2px;">${it.title}</strong>
          ${it.caption}
        </figcaption>
      </figure>`,
      )
      .join("")}
  </div>`;
}

function pdfCardHtml({ kicker, title, bodyHtml, dark = false }) {
  if (dark) {
    return `<section style="background:linear-gradient(155deg,#1B2566 0%,#111847 100%);color:#F6F1E7;border-radius:20px;padding:22px 20px;margin:16px 0;border:1px solid rgba(200,169,110,0.35);">
      <p style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#C8A96E;font-weight:600;margin:0 0 8px;">${kicker}</p>
      <h2 style="font-family:var(--font-display),Georgia,serif;font-size:24px;line-height:1.18;color:#F6F1E7;margin:0 0 12px;font-weight:500;">${title}</h2>
      <div style="font-size:15px;line-height:1.62;color:rgba(246,241,231,0.9);">${bodyHtml}</div>
    </section>`;
  }
  return `<section style="background:#F6F1E7;color:#1C1917;border-radius:20px;padding:22px 20px;margin:16px 0;border:1px solid rgba(27,37,102,0.14);">
    <p style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#E8703A;font-weight:600;margin:0 0 8px;">${kicker}</p>
    <h2 style="font-family:var(--font-display),Georgia,serif;font-size:24px;line-height:1.18;color:#1B2566;margin:0 0 12px;font-weight:500;">${title}</h2>
    <div style="font-size:15px;line-height:1.65;color:#3F3A34;">${bodyHtml}</div>
  </section>`;
}

function quoteCallout(text) {
  return `<div style="background:#EFE7D8;border-left:4px solid #E8703A;border-radius:12px;padding:14px 16px;margin:14px 0;font-size:15px;line-height:1.55;color:#1B2566;">
    ${text}
  </div>`;
}

async function run() {
  const covers = {
    silver: await uploadToSupabase("public/images/journal/silver-jeweler-test.webp", "journal/editorial-silver-jeweler-test.webp", "image/webp"),
    markets: await uploadToSupabase("public/images/journal/europe-flea-markets.webp", "journal/editorial-europe-flea-markets.webp", "image/webp"),
    hallmarks: await uploadToSupabase("public/images/journal/european-hallmarks.webp", "journal/editorial-european-hallmarks.webp", "image/webp"),
    care: await uploadToSupabase("public/images/journal/antique-care-polishing.webp", "journal/editorial-antique-care-polishing.webp", "image/webp"),
  };

  // ── ARTICLE 1: SILVER & STONES (matches our luxury 6-page PDF!) ──
  const blocks1 = [
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "01 · Материал и честность",
        title: "Массивное серебро или европейское серебрение?",
        bodyHtml: `
          <p style="margin:0 0 14px;">Когда вы держите в руках винтажный поднос, ложку или брошь с глубокими тёмно-красными камнями, первый вопрос всегда один: <strong>настоящее ли это серебро и природные ли камни — или просто красивый блеск?</strong></p>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:14px 0;">
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:16px;">
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Массивное серебро (800, 835, 925)</h3>
              <p style="margin:0;font-size:14px;line-height:1.55;color:#4F4840;">Изделие полностью выполнено из серебряного сплава. В Австро-Венгрии и Германии чаще всего встречается <strong>800-я проба</strong>, в Англии — стерлинг <strong>925</strong>, во Франции — <strong>950</strong> и <strong>800</strong>.</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:16px;">
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Европейское серебрение (Old Sheffield, Berndorf, EPNS)</h3>
              <p style="margin:0;font-size:14px;line-height:1.55;color:#4F4840;">Толстый слой чистого серебра на прочной основе (медь, латунь, альпака). В отличие от современной гальваники, старинные вещи служат десятилетиями и стоят заметно доступнее.</p>
            </div>
          </div>
          ${quoteCallout("<strong>Главный принцип Galerie du Temps:</strong> мы никогда не выдаём серебрение за массивное серебро. Каждый предмет проверяется в Вене — вы всегда точно знаете, за что платите.")}
          ${photoPairHtml([
            { url: REAL.silverSet, title: "Массивное серебро с клеймом", caption: "Антикварные серебряные сервировочные приборы из коллекции Galerie du Temps." },
            { url: REAL.berndorfTongs, title: "Европейское серебрение Berndorf", caption: "Щипцы для сахара и конфет Berndorf — толстое австрийское серебрение на латуни." },
          ])}
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "02 · Тест в Вене за 10 секунд",
        title: "Проверка специальным составом от австрийского ювелира",
        dark: true,
        bodyHtml: `
          <p style="margin:0 0 14px;">Даже старое клеймо может стереться за 100 лет. Поэтому в Вене мы проверяем металл <strong>специальным ювелирным реактивом</strong> на незаметном участке изделия:</p>
          <div style="display:flex;flex-direction:column;gap:10px;margin:14px 0;">
            <div style="display:flex;align-items:flex-start;gap:12px;background:rgba(246,241,231,0.09);border:1px solid rgba(200,169,110,0.3);border-radius:14px;padding:14px;">
              <span style="width:16px;height:16px;border-radius:50%;background:#D9385A;flex-shrink:0;margin-top:3px;display:inline-block;"></span>
              <div><strong style="color:#F6F1E7;">Насыщенный рубиновый цвет</strong> — высокопробное стерлинговое серебро 925 и выше.</div>
            </div>
            <div style="display:flex;align-items:flex-start;gap:12px;background:rgba(246,241,231,0.09);border:1px solid rgba(200,169,110,0.3);border-radius:14px;padding:14px;">
              <span style="width:16px;height:16px;border-radius:50%;background:#9C3A48;flex-shrink:0;margin-top:3px;display:inline-block;"></span>
              <div><strong style="color:#F6F1E7;">Тёмно-бордовый оттенок</strong> — классическое европейское серебро 800–835 пробы.</div>
            </div>
            <div style="display:flex;align-items:flex-start;gap:12px;background:rgba(246,241,231,0.09);border:1px solid rgba(200,169,110,0.3);border-radius:14px;padding:14px;">
              <span style="width:16px;height:16px;border-radius:50%;background:#68A37A;flex-shrink:0;margin-top:3px;display:inline-block;"></span>
              <div><strong style="color:#F6F1E7;">Зеленоватый или без красной реакции</strong> — альпака, мельхиор, латунь или тонкое покрытие.</div>
            </div>
          </div>
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "03 · Проверка камней под 10× лупой",
        title: "Богемские гранаты, бирюза и вставки XIX–XX века",
        bodyHtml: `
          <ul style="list-style:none;padding:0;margin:0 0 16px;">
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">1. Размер и «винный» огонь:</strong> природные богемские гранаты (пиропы) почти всегда небольшие (2–5 мм), дают глубокий рубиново-винный блеск без фиолетового оттенка.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">2. Проверка на стекло:</strong> внутри старинного стекла под 10× лупой видны микро-пузырьки воздуха и «оплывшие» рёбра граней. У природного камня грани чёткие.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">3. Ручная посадка:</strong> в подлинных изделиях камни закреплены в аккуратных крапанах или глухом касте, а не посажены на клей.</li>
            <li style="padding:10px 0;"><strong style="color:#1B2566;">4. Температура на коже:</strong> природный камень заметно прохладнее стекла и дольше сохраняет прохладу.</li>
          </ul>
          ${photoPairHtml([
            { url: REAL.garnetSet, title: "Серебро и натуральные гранаты", caption: "Набор с крупными гранатами — живые фото из нашей коллекции." },
            { url: REAL.garnetBracelet, title: "Браслет из натуральных гранатов", caption: "Застёжка из серебра 925 с позолотой, ручная сборка." },
            { url: REAL.garnetRing, title: "Кольцо 1950-х, Италия", caption: "Винтажное серебро и природные гранаты." },
            { url: REAL.turquoiseEarrings, title: "Золото 750 и натуральная бирюза", caption: "Редкие серьги с природной бирюзой — проверены в Вене." },
          ])}
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "04 · Чек-лист покупателя",
        title: "Что смело просить у любого продавца винтажа",
        bodyHtml: `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:0 0 14px;">
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:14px;">
              <strong style="color:#E8703A;font-size:12px;letter-spacing:0.15em;text-transform:uppercase;">Шаг 1</strong>
              <p style="margin:6px 0 0;font-size:14px;color:#1B2566;"><strong>Макро-фото клейма</strong> при дневном свете без фильтров.</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:14px;">
              <strong style="color:#E8703A;font-size:12px;letter-spacing:0.15em;text-transform:uppercase;">Шаг 2</strong>
              <p style="margin:6px 0 0;font-size:14px;color:#1B2566;"><strong>Видео в движении</strong> — видны реальный оттенок металла и игра камней.</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:14px;">
              <strong style="color:#E8703A;font-size:12px;letter-spacing:0.15em;text-transform:uppercase;">Шаг 3</strong>
              <p style="margin:6px 0 0;font-size:14px;color:#1B2566;"><strong>Честные следы времени</strong> — все нюансы показаны до оплаты.</p>
            </div>
          </div>
          <div style="text-align:center;margin-top:16px;">
            <a href="/guides/silver-and-stones-guide.pdf" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#E8703A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:13px 22px;border-radius:999px;">📥 Скачать полный 6-страничный PDF-гид</a>
          </div>
        `,
      }),
    },
  ];

  // ── ARTICLE 2: EUROPEAN FLEA MARKETS ──
  const blocks2 = [
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "01 · Главный секрет антикваров",
        title: "Почему охота начинается в 6 утра",
        bodyHtml: `
          <p style="margin:0 0 12px;">Есть одно негласное правило всех европейских антикваров: <strong>если вы пришли на блошиный рынок в 11 утра с кофе — вы пришли на прогулку, а не на охоту.</strong></p>
          <p style="margin:0 0 14px;">Семейное серебро, фарфоровые пары без единого скола и парные подсвечники до 1910 года меняют владельцев между 6:00 и 8:00 утра — ещё при свете карманных фонариков.</p>
          ${quoteCallout("Из сотни предметов, которые мы держим в руках за одно утро в Вене, в коллекцию <strong>Galerie du Temps</strong> попадают единицы — только подлинные, проверенные и в отличной сохранности.")}
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "02 · Карта коллекционера",
        title: "5 главных антикварных точек Европы",
        dark: true,
        bodyHtml: `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;">
            <div style="background:rgba(246,241,231,0.08);border:1px solid rgba(200,169,110,0.35);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Австрия · Вена</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#F6F1E7;margin:0 0 6px;">Нашмаркт и венские торги</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:rgba(246,241,231,0.85);">Субботние ряды у Kettenbrückengasse и закрытые торги. Здесь находят серебро 800 «Диана», Berndorf, венский фарфор и богемские гранаты.</p>
            </div>
            <div style="background:rgba(246,241,231,0.08);border:1px solid rgba(200,169,110,0.35);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Франция · Париж</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#F6F1E7;margin:0 0 6px;">Сент-Уан и броканты</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:rgba(246,241,231,0.85);">Paul Bert & Serpette — уровень журналов: Christofle, хрусталь Baccarat, лиможский фарфор и редкие вещи XIX века.</p>
            </div>
            <div style="background:rgba(246,241,231,0.08);border:1px solid rgba(200,169,110,0.35);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Бельгия · Брюссель</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#F6F1E7;margin:0 0 6px;">Place du Jeu de Balle</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:rgba(246,241,231,0.85);">Работает каждый день с 6:00. Тяжёлые подносы, стекло Val Saint Lambert и коробки прямо после разбора старых домов.</p>
            </div>
            <div style="background:rgba(246,241,231,0.08);border:1px solid rgba(200,169,110,0.35);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Англия и Германия</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#F6F1E7;margin:0 0 6px;">Sheffield, Wedgwood, Solingen</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:rgba(246,241,231,0.85);">Портобелло-роуд и баварские ярмарки — столица Old Sheffield Plate, костяного фарфора и наборов Solingen.</p>
            </div>
          </div>
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "03 · Реальные находки из Европы",
        title: "Что мы привозим в Казахстан",
        bodyHtml: `
          <p style="margin:0 0 12px;">Вот лишь несколько подлинных предметов, которые мы нашли в Европе для коллекции <strong>Galerie du Temps</strong>:</p>
          ${photoPairHtml([
            { url: REAL.franceScoop, title: "Франция, ~1895 г.", caption: "Антикварный совок для угля — латунь и благородное серебрение." },
            { url: REAL.englandBasket, title: "Англия · Корзинка на ножках", caption: "Изящная сервировочная корзинка из латуни с серебрением." },
            { url: REAL.berndorfServer, title: "Австрия · Лопатка Berndorf", caption: "Ручная работа легендарной фабрики под Веной." },
            { url: REAL.bouillotte, title: "Европейская бульотка", caption: "Атмосферный предмет сервировки с характером эпохи." },
          ])}
        `,
      }),
    },
  ];

  // ── ARTICLE 3: EUROPEAN HALLMARKS ──
  const blocks3 = [
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "01 · Паспорт вещи",
        title: "4 главных клейма Европы — шпаргалка за 3 минуты",
        bodyHtml: `
          <p style="margin:0 0 14px;">Переверните старинную ложку, поднос или тарелку: клеймо размером 2 миллиметра рассказывает страну, десятилетие, мануфактуру и точный состав металла.</p>
          <img src="${covers.hallmarks}" alt="Европейские клейма на серебре" style="width:100%;border-radius:16px;margin:0 0 16px;display:block;" />
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Австро-Венгрия</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Голова Дианы (1867–1922)</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:#4F4840;">Цифра <strong>«3»</strong> = 800-я проба, <strong>«2»</strong> = 900-я. Буква <strong>«A»</strong> — Вена, <strong>«C»</strong> — Прага. Медведь в овале — легендарный <strong>Berndorf</strong>.</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Германия</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Полумесяц + корона</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:#4F4840;">С 1888 г. + <strong>800/835/925</strong> = массивное серебро. Цифра <strong>«90» или «100»</strong> в квадрате без короны — это серебрение, а не проба!</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Англия</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Идущий лев (Lion Passant)</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:#4F4840;">Гарантия стерлинга <strong>925</strong>. Леопард — Лондон, якорь — Бирмингем, корона — Шеффилд. <strong>EPNS / Old Sheffield</strong> — серебрение.</p>
            </div>
            <div style="background:#FFFFFF;border:1px solid rgba(27,37,102,0.14);border-radius:14px;padding:15px;">
              <p style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#E8703A;font-weight:700;margin:0 0 4px;">Франция</p>
              <h3 style="font-family:var(--font-display),Georgia,serif;font-size:18px;color:#1B2566;margin:0 0 6px;">Голова Минервы</h3>
              <p style="margin:0;font-size:13.5px;line-height:1.5;color:#4F4840;"><strong>«1»</strong> = 950 проба, <strong>«2»</strong> = 800 проба. Простое правило Франции: <strong>ромб</strong> = серебро, <strong>квадрат</strong> (как Christofle) = серебрение.</p>
            </div>
          </div>
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "02 · Клейма на практике",
        title: "Примеры из коллекции Galerie du Temps",
        dark: true,
        bodyHtml: `
          <p style="margin:0 0 12px;">На каждом предмете мы внимательно изучаем клеймо под лупой и показываем его крупным планом:</p>
          ${photoPairHtml([
            { url: REAL.silverSet, title: "Серебряные приборы с клеймом", caption: "Чёткое европейское клеймо подтверждает подлинность и эпоху." },
            { url: REAL.berndorfTongs, title: "Клеймо Berndorf (Австрия)", caption: "Поставщик императорского двора — узнаваемый стиль и вес." },
          ])}
          <div style="text-align:center;margin-top:14px;">
            <a href="/guides/silver-and-stones-guide.pdf" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#E8703A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:13px 22px;border-radius:999px;">📥 Сохранить шпаргалку клейм в PDF</a>
          </div>
        `,
      }),
    },
  ];

  // ── ARTICLE 4: CARE & CLEANING ──
  const blocks4 = [
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "01 · 7 правил европейского ухода",
        title: "Как в Европе чистят и сохраняют антиквариат на 100 лет вперёд",
        bodyHtml: `
          <p style="margin:0 0 14px;">В Европе старинным серебром, кофейными сервизами и фарфором пользуются каждый день. Вот 7 правил, которые сохраняют вещи живыми и безупречными:</p>
          <img src="${covers.care}" alt="Бережный уход за антиквариатом" style="width:100%;border-radius:16px;margin:0 0 16px;display:block;" />
          <ul style="list-style:none;padding:0;margin:0;">
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">1. Без посудомойки:</strong> высокая температура смывает ручную позолоту и оставляет мутный налёт на старинном хрустале за 2 цикла.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">2. Никакой соды и зубного порошка:</strong> абразив царапает серебро и стирает слой Sheffield / Berndorf. Только мягкие безабразивные салфетки для серебра.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">3. Берегите благородную патину:</strong> лёгкое затемнение в углублениях орнамента создаёт объём XIX века. Блеск возвращают только выступающим граням.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">4. Без перепада температур:</strong> хрусталь и тонкий фарфор моют только приятно тёплой водой, а для звонкого блеска ополаскивают прохладной водой с каплей уксуса.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">5. Кофейный и чайный налёт:</strong> не трите жёсткой губкой — достаточно мягкой ткани с каплей лимонного сока и быстрого ополаскивания.</li>
            <li style="padding:10px 0;border-bottom:1px solid rgba(27,37,102,0.12);"><strong style="color:#1B2566;">6. Сухое хранение + кусочек мела:</strong> храните серебро в хлопковой фланели или родном футляре и положите рядом кусочек обычного мела — он забирает влагу.</li>
            <li style="padding:10px 0;"><strong style="color:#1B2566;">7. Салфетки между тарелками:</strong> защищают позолоту и роспись от трения неглазурованного донышка.</li>
          </ul>
        `,
      }),
    },
    {
      type: "html",
      html: pdfCardHtml({
        kicker: "02 · Фарфор и хрусталь в жизни",
        title: "Вещи, которыми хочется пользоваться каждый день",
        dark: true,
        bodyHtml: `
          <p style="margin:0 0 12px;">В <strong>Galerie du Temps</strong> каждый предмет перед отправкой из Вены или выдачей в Алматы проходит бережную профессиональную подготовку:</p>
          ${photoPairHtml([
            { url: REAL.teaSet, title: "Винтажный чайный сервиз", caption: "Бережно очищен и готов к красивым завтракам." },
            { url: REAL.sugarBowl, title: "Сахарница конца XIX века", caption: "Ручная роспись по фарфору — сохранилась более 120 лет." },
            { url: REAL.rosebowl, title: "Хрустальный роузбоул", caption: "Звонкий блеск и идеальная сохранность граней." },
          ])}
          ${quoteCallout("Вещи, которые пережили сто лет, переживут и ещё сто — если относиться к ним как к семейной ценности.")}
        `,
      }),
    },
  ];

  const updates = [
    { slug: "test-serebra-i-kamney", cover: covers.silver, blocks: blocks1 },
    { slug: "taynye-rynki-evropy", cover: covers.markets, blocks: blocks2 },
    { slug: "sekrety-kleym-evropy", cover: covers.hallmarks, blocks: blocks3 },
    { slug: "uhod-i-chistka-vintazha", cover: covers.care, blocks: blocks4 },
  ];

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    for (const u of updates) {
      const r = await pool.query(
        `UPDATE sebo.journal_posts
         SET cover_bild_url = $1, blocks = $2::jsonb
         WHERE slug = $3
         RETURNING slug, cover_bild_url, jsonb_array_length(blocks) AS blocks_count`,
        [u.cover, JSON.stringify(u.blocks), u.slug],
      );
      console.log("Updated article:", r.rows[0]);
    }
  } finally {
    await pool.end();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
