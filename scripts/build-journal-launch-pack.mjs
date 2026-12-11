import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const REPO_ROOT = process.cwd();
const STYLE_DIR = "C:\\Users\\Mo\\Downloads\\Agent po Progrevu\\Агент по прогревам в stories\\оформление\\стили\\galerie-du-temps";
const FONTS_DIR = "C:\\Users\\Mo\\Downloads\\Agent po Progrevu\\Агент по прогревам в stories\\оформление\\шрифты";
const PACK_DIR = "C:\\Users\\Mo\\Downloads\\Agent po Progrevu\\Агент по прогревам в stories\\клиенты\\galerie-du-temps\\прогревы\\2026-12-10-zhurnal-paket";
const CAROUSEL_DIR = path.join(PACK_DIR, "карусель-серебро-и-камни");
const TMP_DIR = path.join(REPO_ROOT, ".tmp-launch-pack");

fs.mkdirSync(CAROUSEL_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(path.join(REPO_ROOT, "public", "guides"), { recursive: true });

function toDataUri(filePath, mime) {
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

const playfairFont = toDataUri(path.join(STYLE_DIR, "PlayfairDisplay.ttf"), "font/ttf");
const interFont = toDataUri(path.join(FONTS_DIR, "Inter.ttf"), "font/ttf");
const logoBadge = toDataUri(path.join(STYLE_DIR, "logo-badge.png"), "image/png");

const imgSilver = toDataUri(path.join(REPO_ROOT, "public/images/journal/silver-jeweler-test.webp"), "image/webp");
const imgHallmarks = toDataUri(path.join(REPO_ROOT, "public/images/journal/european-hallmarks.webp"), "image/webp");
const imgCare = toDataUri(path.join(REPO_ROOT, "public/images/journal/antique-care-polishing.webp"), "image/webp");
const imgMarkets = toDataUri(path.join(REPO_ROOT, "public/images/journal/europe-flea-markets.webp"), "image/webp");

const COMMON_CSS = `
@font-face { font-family: 'GDTDisplay'; src: url('${playfairFont}') format('truetype'); font-weight: 400 700; }
@font-face { font-family: 'GDTSans'; src: url('${interFont}') format('truetype'); font-weight: 400 700; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --navy: #1B2566;
  --navy-deep: #111847;
  --cream: #F6F1E7;
  --cream-card: #EFE7D8;
  --coral: #E8703A;
  --gold: #C8A96E;
  --ink: #1C1917;
  --ink-soft: #4F4840;
  --line: rgba(27, 37, 102, 0.14);
}
body { font-family: 'GDTSans', sans-serif; color: var(--ink); background: var(--cream); -webkit-font-smoothing: antialiased; }
`;

// ───────────────────────────────────────────────────────────────────────────
// 1. 6-Page Mobile-First Editorial PDF Guide (A5 Portrait)
// ───────────────────────────────────────────────────────────────────────────
const pdfHtml = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<style>
${COMMON_CSS}
@page { size: 148mm 210mm; margin: 0; }
.page {
  width: 148mm;
  height: 210mm;
  position: relative;
  overflow: hidden;
  page-break-after: always;
  background: var(--cream);
  padding: 14mm 13mm 13mm;
  display: flex;
  flex-direction: column;
}
.page:last-child { page-break-after: auto; }
.page-dark { background: var(--navy); color: var(--cream); }
.cover-bg {
  position: absolute; inset: 0;
  background-image: linear-gradient(180deg, rgba(17,24,71,0.52) 0%, rgba(17,24,71,0.72) 55%, rgba(17,24,71,0.95) 100%), url('${imgSilver}');
  background-size: cover; background-position: center;
}
.cover-content { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; justify-content: space-between; }
.top-bar { display: flex; justify-content: space-between; align-items: center; }
.kicker { font-size: 8.5pt; letter-spacing: 0.24em; text-transform: uppercase; color: var(--gold); font-weight: 600; }
.kicker-coral { font-size: 8pt; letter-spacing: 0.22em; text-transform: uppercase; color: var(--coral); font-weight: 600; margin-bottom: 4mm; }
.logo { width: 15mm; height: 15mm; border-radius: 50%; object-fit: cover; }
h1.display { font-family: 'GDTDisplay', serif; font-size: 27pt; line-height: 1.08; color: var(--cream); font-weight: 500; margin-bottom: 5mm; }
h2.display { font-family: 'GDTDisplay', serif; font-size: 19pt; line-height: 1.15; color: var(--navy); font-weight: 500; margin-bottom: 4mm; }
.page-dark h2.display { color: var(--cream); }
.lead { font-size: 10.2pt; line-height: 1.55; color: rgba(246,241,231,0.88); }
.body-text { font-size: 9.2pt; line-height: 1.56; color: var(--ink-soft); margin-bottom: 3.5mm; }
.card { background: #fff; border: 1px solid var(--line); border-radius: 4mm; padding: 4.5mm; margin-bottom: 3.5mm; }
.card-tint { background: var(--cream-card); border-left: 1.2mm solid var(--coral); border-radius: 2.5mm; padding: 4mm 4.5mm; margin-bottom: 3.5mm; }
.card h3 { font-family: 'GDTDisplay', serif; font-size: 12pt; color: var(--navy); margin-bottom: 1.8mm; }
.pill-row { display: flex; gap: 2.5mm; flex-wrap: wrap; margin-bottom: 4mm; }
.pill { font-size: 7.8pt; padding: 1.4mm 3mm; border-radius: 99px; background: rgba(232,112,58,0.14); color: var(--coral); font-weight: 600; }
.photo-box { width: 100%; height: 42mm; border-radius: 3.5mm; overflow: hidden; margin-bottom: 4mm; }
.photo-box img { width: 100%; height: 100%; object-fit: cover; }
.reaction-row { display: flex; align-items: flex-start; gap: 3mm; margin-bottom: 2.8mm; }
.dot { width: 4.2mm; height: 4.2mm; border-radius: 50%; flex-shrink: 0; margin-top: 0.7mm; }
.dot-ruby { background: #A61C3C; }
.dot-bordo { background: #6E232E; }
.dot-green { background: #4E7A5B; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.mini-card { background: #fff; border: 1px solid var(--line); border-radius: 3mm; padding: 3.5mm; }
.mini-card .country { font-size: 7.5pt; letter-spacing: 0.16em; text-transform: uppercase; color: var(--coral); font-weight: 700; margin-bottom: 1mm; }
.mini-card .title { font-family: 'GDTDisplay', serif; font-size: 10.8pt; color: var(--navy); margin-bottom: 1.2mm; }
.mini-card p { font-size: 8.2pt; line-height: 1.45; color: var(--ink-soft); }
.rule-list { list-style: none; }
.rule-list li { font-size: 8.8pt; line-height: 1.48; color: var(--ink-soft); padding: 2mm 0; border-bottom: 1px solid var(--line); }
.rule-list li:last-child { border-bottom: none; }
.rule-list strong { color: var(--navy); }
.cta-btn {
  display: block; text-decoration: none; text-align: center;
  padding: 3.8mm 5mm; border-radius: 3mm; font-size: 9.5pt; font-weight: 600;
  margin-bottom: 2.8mm;
}
.cta-primary { background: var(--coral); color: #fff; }
.cta-secondary { background: rgba(246,241,231,0.12); border: 1px solid rgba(200,169,110,0.45); color: var(--cream); }
.footer-bar {
  margin-top: auto; padding-top: 3mm; border-top: 1px solid var(--line);
  display: flex; justify-content: space-between; font-size: 7.5pt; color: var(--ink-soft);
}
.page-dark .footer-bar { border-top-color: rgba(246,241,231,0.16); color: rgba(246,241,231,0.65); }
</style>
</head>
<body>

<!-- PAGE 1: COVER -->
<section class="page page-dark" style="padding: 15mm 14mm;">
  <div class="cover-bg"></div>
  <div class="cover-content">
    <div class="top-bar">
      <span class="kicker">✦ Galerie du Temps · Гид</span>
      <img class="logo" src="${logoBadge}" alt="Galerie du Temps" />
    </div>
    <div>
      <p class="kicker" style="color: var(--coral); margin-bottom: 3mm;">Вена · Алматы · Экспертный выпуск</p>
      <h1 class="display">Серебро, камни и клейма Европы</h1>
      <p class="lead" style="margin-bottom: 7mm;">
        Как отличить подлинное антикварное серебро и природные камни от красивой имитации, читать клейма за 3 минуты и бережно хранить винтаж дома.
      </p>
      <div style="display:flex; gap:4mm; border-top: 1px solid rgba(200,169,110,0.35); padding-top: 4mm; font-size: 8.2pt; color: rgba(246,241,231,0.8);">
        <span>• Тест ювелира в Вене</span>
        <span>• 4 клейма Европы</span>
        <span>• 7 правил ухода</span>
      </div>
    </div>
  </div>
</section>

<!-- PAGE 2: SILVER VS SILVERPLATE -->
<section class="page">
  <div class="top-bar" style="margin-bottom: 5mm;">
    <span class="kicker-coral" style="margin:0;">01 · Материал и честность</span>
    <img class="logo" style="width:10mm;height:10mm;" src="${logoBadge}" alt="" />
  </div>
  <h2 class="display">Массивное серебро или европейское серебрение?</h2>
  <p class="body-text">
    В Европе XIX–XX веков существовали две благородные традиции. Обе ценны и служат десятилетиями — главное, чтобы продавец всегда называл материал честно.
  </p>

  <div class="card">
    <h3>Массивное серебро (800, 835, 900, 925)</h3>
    <p class="body-text" style="margin:0;">
      Изделие полностью выполнено из серебряного сплава. В Австро-Венгрии и Германии чаще всего встречается <strong>800-я проба</strong>, в Англии — стерлинговое серебро <strong>925</strong>, во Франции — <strong>950</strong> и <strong>800</strong>.
    </p>
  </div>

  <div class="card">
    <h3>Европейское серебрение (Old Sheffield, Berndorf, Grenadier, EPNS)</h3>
    <p class="body-text" style="margin:0;">
      Толстый слой чистого серебра на прочной основе (медь, латунь, альпака). В отличие от современной тонкой гальваники, старинные посеребрённые подносы, лопатки и сервизы создавались на поколения и выглядят не менее статусно, но стоят заметно доступнее.
    </p>
  </div>

  <div class="card-tint">
    <p class="body-text" style="margin:0; color: var(--navy);">
      <strong>Главный принцип Galerie du Temps:</strong> мы никогда не выдаём серебрение за массивное серебро. Каждый предмет проверяется в Вене — вы всегда точно знаете, за что платите.
    </p>
  </div>

  <div class="footer-bar">
    <span>Galerie du Temps · Журнал</span>
    <span>02 / 06</span>
  </div>
</section>

<!-- PAGE 3: JEWELER TEST & STONES -->
<section class="page">
  <div class="top-bar" style="margin-bottom: 5mm;">
    <span class="kicker-coral" style="margin:0;">02 · Проверка в Вене</span>
    <img class="logo" style="width:10mm;height:10mm;" src="${logoBadge}" alt="" />
  </div>
  <h2 class="display">Тест от австрийского ювелира за 10 секунд</h2>
  <p class="body-text">
    Даже старое клеймо может стереться за 100 лет. Поэтому мы проверяем металл специальным ювелирным реактивом на незаметном участке изделия:
  </p>

  <div class="card">
    <div class="reaction-row">
      <span class="dot dot-ruby"></span>
      <p class="body-text" style="margin:0;"><strong>Насыщенный рубиновый цвет</strong> — высокопробное серебро 925 и выше.</p>
    </div>
    <div class="reaction-row">
      <span class="dot dot-bordo"></span>
      <p class="body-text" style="margin:0;"><strong>Тёмно-бордовый оттенок</strong> — классическое европейское серебро 800–835 пробы.</p>
    </div>
    <div class="reaction-row" style="margin-bottom:0;">
      <span class="dot dot-green"></span>
      <p class="body-text" style="margin:0;"><strong>Зеленоватый или без красной реакции</strong> — мельхиор, альпака, латунь или тонкое покрытие.</p>
    </div>
  </div>

  <h3 style="font-family:'GDTDisplay',serif; font-size:14pt; color:var(--navy); margin: 2mm 0 2.5mm;">Как мы проверяем камни под 10× лупой</h3>
  <ul class="rule-list">
    <li><strong>Богемские гранаты (пиропы):</strong> природные камни почти всегда небольшие (2–5 мм), дают глубокий «винный» блеск без фиолетового оттенка и без воздушных пузырьков стекла.</li>
    <li><strong>Ручная закрепка:</strong> в подлинных украшениях XIX–XX века камни держатся в аккуратных крапанах или глухом касте, а не на клее.</li>
    <li><strong>Температура и грани:</strong> природный камень заметно прохладнее стекла на коже и имеет чёткие, не «оплывшие» рёбра граней.</li>
  </ul>

  <div class="footer-bar">
    <span>Galerie du Temps · Журнал</span>
    <span>03 / 06</span>
  </div>
</section>

<!-- PAGE 4: HALLMARKS -->
<section class="page">
  <div class="top-bar" style="margin-bottom: 4mm;">
    <span class="kicker-coral" style="margin:0;">03 · Шпаргалка клейм</span>
    <img class="logo" style="width:10mm;height:10mm;" src="${logoBadge}" alt="" />
  </div>
  <h2 class="display">4 главных клейма Европы</h2>
  <div class="photo-box">
    <img src="${imgHallmarks}" alt="Европейские клейма" />
  </div>

  <div class="grid-2">
    <div class="mini-card">
      <div class="country">Австро-Венгрия</div>
      <div class="title">Голова Дианы</div>
      <p>1867–1922 гг. Цифра «3» = 800 проба, буква «A» = Вена. Медведь в овале — легендарный Berndorf.</p>
    </div>
    <div class="mini-card">
      <div class="country">Германия</div>
      <div class="title">Полумесяц + корона</div>
      <p>С 1888 г. + цифры 800/835/925 = массивное серебро. Цифры «90» или «100» без короны — серебрение.</p>
    </div>
    <div class="mini-card">
      <div class="country">Англия</div>
      <div class="title">Идущий лев</div>
      <p>Гарантия стерлинга 925. Леопард — Лондон, якорь — Бирмингем, корона — Шеффилд. EPNS — серебрение.</p>
    </div>
    <div class="mini-card">
      <div class="country">Франция</div>
      <div class="title">Голова Минервы</div>
      <p>«1» = 950 проба, «2» = 800 проба. Ромб — мастер по серебру, квадрат (как Christofle) — серебрение.</p>
    </div>
  </div>

  <div class="footer-bar">
    <span>Galerie du Temps · Журнал</span>
    <span>04 / 06</span>
  </div>
</section>

<!-- PAGE 5: CARE -->
<section class="page">
  <div class="top-bar" style="margin-bottom: 4mm;">
    <span class="kicker-coral" style="margin:0;">04 · Сохранение на 100 лет</span>
    <img class="logo" style="width:10mm;height:10mm;" src="${logoBadge}" alt="" />
  </div>
  <h2 class="display">7 правил европейского ухода</h2>
  <div class="photo-box" style="height: 36mm;">
    <img src="${imgCare}" alt="Уход за антиквариатом" />
  </div>

  <ul class="rule-list">
    <li><strong>1. Без посудомойки:</strong> высокая температура смывает ручную позолоту и оставляет мутный налёт на хрустале.</li>
    <li><strong>2. Никакой соды:</strong> абразив царапает серебро и стирает слой посеребрения. Только мягкие ювелирные салфетки.</li>
    <li><strong>3. Берегите патину:</strong> лёгкое затемнение в рельефе подчёркивает рисунок XIX века.</li>
    <li><strong>4. Без перепада температур:</strong> тёплая вода для хрусталя и тонкого фарфора.</li>
    <li><strong>5. Сухое хранение:</strong> хлопковая фланель или футляр + кусочек мела от влаги.</li>
    <li><strong>6. Салфетки между тарелками:</strong> защищают позолоту и роспись от трения.</li>
    <li><strong>7. Пользуйтесь вещами:</strong> антиквариат создан для жизни и красивых ритуалов, а не для закрытого серванта.</li>
  </ul>

  <div class="footer-bar">
    <span>Galerie du Temps · Журнал</span>
    <span>05 / 06</span>
  </div>
</section>

<!-- PAGE 6: CTA -->
<section class="page page-dark" style="padding: 15mm 14mm;">
  <div class="top-bar" style="margin-bottom: 8mm;">
    <span class="kicker">✦ Galerie du Temps</span>
    <img class="logo" src="${logoBadge}" alt="Galerie du Temps" />
  </div>
  <div class="photo-box" style="height: 44mm; border: 1px solid rgba(200,169,110,0.35);">
    <img src="${imgMarkets}" alt="Рынки Европы" />
  </div>
  <h2 class="display" style="margin-top: 2mm;">Читайте полный Журнал и выбирайте находки в Telegram</h2>
  <p class="lead" style="font-size: 9.6pt; margin-bottom: 6mm;">
    В нашем мини-приложении собраны все статьи журнала, актуальное наличие в Алматы, удобная лента по категориям и индивидуальный поиск в Вене.
  </p>

  <a class="cta-btn cta-primary" href="https://t.me/galeriediutemps_bot?startapp=journal">📖 Открыть Журнал в Telegram Mini App</a>
  <a class="cta-btn cta-secondary" href="https://t.me/galeriediutemps_bot?startapp=j_test-serebra-i-kamney">✦ Читать полную статью о проверке серебра</a>
  <a class="cta-btn cta-secondary" href="https://t.me/galeriedutemps">📣 Подписаться на канал @galeriedutemps</a>
  <a class="cta-btn cta-secondary" href="https://galerie.apps.dadakaev.tech/katalog">🌐 Каталог на сайте galerie.apps.dadakaev.tech</a>

  <div class="footer-bar">
    <span>Instagram: @galerie.du.temps</span>
    <span>WhatsApp: +43 678 1228875</span>
  </div>
</section>

</body>
</html>`;

const pdfHtmlPath = path.join(TMP_DIR, "silver-and-stones-guide.html");
const pdfOutPublic = path.join(REPO_ROOT, "public", "guides", "silver-and-stones-guide.pdf");
const pdfOutPack = path.join(PACK_DIR, "silver-and-stones-guide.pdf");
fs.writeFileSync(pdfHtmlPath, pdfHtml, "utf8");

execFileSync(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--print-to-pdf-no-header",
  `--print-to-pdf=${pdfOutPublic}`,
  `file:///${pdfHtmlPath.replace(/\\/g, "/")}`,
]);
fs.copyFileSync(pdfOutPublic, pdfOutPack);
console.log("PDF generated:", pdfOutPublic, Math.round(fs.statSync(pdfOutPublic).size / 1024) + "KB");

// ───────────────────────────────────────────────────────────────────────────
// 2. 7-Slide Instagram Carousel (1080x1350 PNG, 4:5 portrait)
// ───────────────────────────────────────────────────────────────────────────
const SLIDES = [
  {
    file: "01.png",
    dark: true,
    bgImage: imgSilver,
    kicker: "✦ GALERIE DU TEMPS · ЭКСПЕРТИЗА",
    title: "Как отличить настоящее серебро и камни от красивой подделки?",
    body: "Рассказываем, как мы проверяем каждый антикварный предмет в Вене — и что нужно знать перед покупкой.",
    footer: "Листайте карусель →",
    num: "01 / 07",
  },
  {
    file: "02.png",
    dark: false,
    kicker: "01 · ГЛАВНАЯ ОШИБКА",
    title: "Блеск и цифры «925» часто обманывают",
    cards: [
      { h: "Массивное серебро (800 / 835 / 925)", p: "Полностью из серебряного сплава. В Австрии и Германии чаще 800-я проба, в Англии — 925." },
      { h: "Европейское серебрение (Old Sheffield, Berndorf, EPNS)", p: "Толстый благородный слой серебра на меди или альпаке. Служит десятилетиями, но стоит заметно доступнее." },
    ],
    quote: "Мы всегда называем материал прямо — чтобы вы точно знали, за что платите.",
    num: "02 / 07",
  },
  {
    file: "03.png",
    dark: true,
    kicker: "02 · ТЕСТ В ВЕНЕ",
    title: "Проверка составом от австрийского ювелира",
    subtitle: "Капля реактива на незаметном участке за 10 секунд показывает истину — даже если клеймо стёрлось:",
    dots: [
      { color: "#D9385A", h: "Рубиново-красный", p: "Высокопробное стерлинговое серебро 925+" },
      { color: "#9C3A48", h: "Тёмно-бордовый", p: "Классическое европейское серебро 800–835" },
      { color: "#68A37A", h: "Зеленоватый / без реакции", p: "Альпака, мельхиор, латунь или тонкое покрытие" },
    ],
    num: "03 / 07",
  },
  {
    file: "04.png",
    dark: false,
    kicker: "03 · БОГЕМСКИЕ ГРАНАТЫ И КАМНИ",
    title: "Как проверяются камни под 10× лупой",
    cards: [
      { h: "1. Размер и оттенок", p: "Настоящие богемские гранаты (пиропы) почти всегда небольшие (2–5 мм), с глубоким «винным» огнём." },
      { h: "2. Нет пузырьков воздуха", p: "Внутри старинного стекла под лупой видны микро-пузырьки и «оплывшие» рёбра граней." },
      { h: "3. Ручная посадка", p: "В подлинных украшениях XIX–XX века камни закреплены в крапанах, а не посажены на клей." },
    ],
    num: "04 / 07",
  },
  {
    file: "05.png",
    dark: true,
    bgImage: imgHallmarks,
    kicker: "04 · ШПАРГАЛКА КЛЕЙМ",
    title: "4 знака Европы, которые стоит знать",
    cardsDark: [
      { h: "Австро-Венгрия", p: "Профиль Дианы (1867–1922) · Berndorf (медведь)" },
      { h: "Германия", p: "Полумесяц + корона + 800/835/925 (а «90/100» — серебрение)" },
      { h: "Англия", p: "Идущий лев = 925 · EPNS / Old Sheffield = серебрение" },
      { h: "Франция", p: "Голова Минервы (950 / 800) · Квадрат = серебрение" },
    ],
    num: "05 / 07",
  },
  {
    file: "06.png",
    dark: false,
    kicker: "05 · ЧЕК-ЛИСТ ПОКУПАТЕЛЯ",
    title: "Что смело просить у любого продавца винтажа",
    cards: [
      { h: "Макро-фото клейма", p: "Крупным планом при дневном свете без фильтров." },
      { h: "Видео в движении", p: "Сразу видны реальный оттенок металла, сохранность покрытия и игра камней." },
      { h: "Честные следы времени", p: "Деликатная патина нормальна для столетней вещи, а скрытые сколы должны быть показаны до оплаты." },
    ],
    num: "06 / 07",
  },
  {
    file: "07.png",
    dark: true,
    kicker: "✦ ЗАБЕРИТЕ ПОЛНЫЙ ГИД БЕСПЛАТНО",
    title: "Напишите в комментариях слово «СЕРЕБРО»",
    body: "И мы пришлём вам в Direct наш 6-страничный PDF-гид: проверка серебра и камней, шпаргалка европейских клейм и 7 правил бережного ухода.",
    ctaPill: "Комментарий: СЕРЕБРО  →  PDF в Direct",
    footer: "Полная статья + вещи в наличии уже в нашем Журнале в Telegram · @galeriedutemps",
    num: "07 / 07",
  },
];

function renderSlideHtml(s) {
  const bgStyle = s.bgImage
    ? `background-image: linear-gradient(180deg, rgba(17,24,71,0.58) 0%, rgba(17,24,71,0.78) 55%, rgba(17,24,71,0.96) 100%), url('${s.bgImage}'); background-size: cover; background-position: center;`
    : s.dark
      ? `background: linear-gradient(160deg, #1B2566 0%, #111847 100%);`
      : `background: var(--cream);`;

  const textColor = s.dark ? "var(--cream)" : "var(--navy)";
  const subColor = s.dark ? "rgba(246,241,231,0.85)" : "var(--ink-soft)";

  let middle = "";
  if (s.body) {
    middle += `<p style="font-size:34px; line-height:1.45; color:${subColor}; margin-top:28px;">${s.body}</p>`;
  }
  if (s.subtitle) {
    middle += `<p style="font-size:30px; line-height:1.42; color:${subColor}; margin-top:20px; margin-bottom:32px;">${s.subtitle}</p>`;
  }
  if (s.cards) {
    middle += `<div style="display:flex; flex-direction:column; gap:24px; margin-top:36px;">` +
      s.cards.map(c => `
        <div style="background:#fff; border:1px solid rgba(27,37,102,0.14); border-radius:24px; padding:30px 34px;">
          <div style="font-family:'GDTDisplay',serif; font-size:34px; color:var(--navy); margin-bottom:10px;">${c.h}</div>
          <div style="font-size:26px; line-height:1.42; color:var(--ink-soft);">${c.p}</div>
        </div>`).join("") + `</div>`;
  }
  if (s.quote) {
    middle += `<div style="margin-top:28px; background:var(--cream-card); border-left:8px solid var(--coral); border-radius:16px; padding:26px 30px; font-size:27px; line-height:1.4; color:var(--navy); font-weight:500;">${s.quote}</div>`;
  }
  if (s.dots) {
    middle += `<div style="display:flex; flex-direction:column; gap:26px;">` +
      s.dots.map(d => `
        <div style="display:flex; align-items:flex-start; gap:24px; background:rgba(246,241,231,0.08); border:1px solid rgba(200,169,110,0.28); border-radius:22px; padding:28px 30px;">
          <div style="width:32px; height:32px; border-radius:50%; background:${d.color}; flex-shrink:0; margin-top:6px;"></div>
          <div>
            <div style="font-family:'GDTDisplay',serif; font-size:34px; color:var(--cream); margin-bottom:6px;">${d.h}</div>
            <div style="font-size:26px; line-height:1.38; color:rgba(246,241,231,0.82);">${d.p}</div>
          </div>
        </div>`).join("") + `</div>`;
  }
  if (s.cardsDark) {
    middle += `<div style="display:grid; grid-template-columns:1fr 1fr; gap:22px; margin-top:34px;">` +
      s.cardsDark.map(c => `
        <div style="background:rgba(17,24,71,0.78); border:1px solid rgba(200,169,110,0.4); border-radius:22px; padding:28px;">
          <div style="font-size:20px; letter-spacing:0.16em; text-transform:uppercase; color:var(--coral); font-weight:700; margin-bottom:10px;">${c.h}</div>
          <div style="font-size:25px; line-height:1.4; color:var(--cream);">${c.p}</div>
        </div>`).join("") + `</div>`;
  }
  if (s.ctaPill) {
    middle += `<div style="margin-top:46px; display:inline-block; background:var(--coral); color:#fff; font-size:32px; font-weight:700; padding:26px 40px; border-radius:999px; letter-spacing:0.02em;">${s.ctaPill}</div>`;
  }

  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><style>
${COMMON_CSS}
html, body { width: 1080px; height: 1350px; overflow: hidden; }
.canvas {
  width: 1080px; height: 1350px; padding: 72px 76px;
  display: flex; flex-direction: column; justify-content: space-between;
  ${bgStyle}
}
</style></head><body>
<div class="canvas">
  <div style="display:flex; justify-content:space-between; align-items:center;">
    <span style="font-size:22px; letter-spacing:0.24em; text-transform:uppercase; color:${s.dark ? "var(--gold)" : "var(--coral)"}; font-weight:600;">${s.kicker}</span>
    <img src="${logoBadge}" style="width:92px; height:92px; border-radius:50%;" />
  </div>
  <div style="margin: auto 0;">
    <h1 style="font-family:'GDTDisplay',serif; font-size:${s.file === "01.png" || s.file === "07.png" ? "76px" : "64px"}; line-height:1.08; color:${textColor}; font-weight:500;">${s.title}</h1>
    ${middle}
  </div>
  <div style="display:flex; justify-content:space-between; align-items:center; padding-top:26px; border-top:1px solid ${s.dark ? "rgba(246,241,231,0.2)" : "rgba(27,37,102,0.15)"}; font-size:23px; color:${s.dark ? "rgba(246,241,231,0.75)" : "var(--ink-soft)"};">
    <span>${s.footer ?? "@galerie.du.temps · Вена → Алматы"}</span>
    <span style="font-weight:600; color:${s.dark ? "var(--gold)" : "var(--coral)"};">${s.num}</span>
  </div>
</div>
</body></html>`;
}

for (const s of SLIDES) {
  const htmlPath = path.join(TMP_DIR, `slide-${s.file}.html`);
  const pngPath = path.join(CAROUSEL_DIR, s.file);
  fs.writeFileSync(htmlPath, renderSlideHtml(s), "utf8");
  execFileSync(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--window-size=1080,1350",
    `--screenshot=${pngPath}`,
    `file:///${htmlPath.replace(/\\/g, "/")}`,
  ]);
  console.log("Carousel slide generated:", pngPath);
}

// ───────────────────────────────────────────────────────────────────────────
// 3. Ready-to-Post Telegram Channel Teasers + Instagram Caption + DM Script
// ───────────────────────────────────────────────────────────────────────────
const readyPostsMd = `# Полный контент-пакет: Журнал Galerie du Temps (Telegram + Instagram + PDF)

Дата сборки: 2026-12-10

## Что лежит в этой папке
- \`silver-and-stones-guide.pdf\` — 6-страничный PDF-гид для выдачи в Direct по кодовому слову **СЕРЕБРО** (он также опубликован на сайте по постоянной ссылке: \`https://galerie.apps.dadakaev.tech/guides/silver-and-stones-guide.pdf\`).
- \`карусель-серебро-и-камни/01.png … 07.png\` — готовая Instagram-карусель (1080×1350, 4:5) в фирменном стиле \`galerie-du-temps\`.

---

## 1. Instagram: текст под карусель (01.png – 07.png)

\`\`\`text
Блеск металла обманчив — а цифры «925» иногда ничего не значат.

На европейских рынках мы почти каждую неделю держим в руках вещи, которые выглядят одинаково на фото, но отличаются по материалу и возрасту в десятки раз.

В новой карусели коротко разобрали:
— в чём честная разница между массивным серебром и старинным европейским серебрением (Old Sheffield, Berndorf, EPNS),
— как работает 10-секундный тест составом от австрийского ювелира в Вене,
— как отличить природные богемские гранаты от старинного стекла под 10× лупой,
— 4 главных клейма Европы, которые стоит знать каждому.

🎁 Хотите забрать полную 6-страничную шпаргалку с клеймами и 7 правилами ухода?
Напишите в комментариях слово СЕРЕБРО — и мы пришлём вам PDF-гид в Direct.

А полная статья и свежие находки в наличии уже ждут в нашем Журнале в Telegram (ссылка в шапке профиля).
\`\`\`

### Ответ в Direct тем, кто написал «СЕРЕБРО»
\`\`\`text
Здравствуйте! 🤍 Как и обещали — отправляем ваш PDF-гид по серебру, камням и европейским клеймам:
https://galerie.apps.dadakaev.tech/guides/silver-and-stones-guide.pdf

А в нашем новом Журнале прямо внутри Telegram-приложения уже вышли 4 большие статьи (про тест ювелира в Вене, тайные рынки Европы, секреты клейм и уход за антиквариатом) — и сразу под статьями можно посмотреть вещи в наличии:
https://t.me/galeriediutemps_bot?startapp=journal
\`\`\`

---

## 2. Готовые посты-тизеры для Telegram-канала (@galeriedutemps) с Deep-Link в Mini App

> **Как публиковать:** прикрепите обложку статьи из \`public/images/journal/\`, вставьте текст ниже и добавьте кнопку-ссылку (или оставьте ссылку прямо внизу поста). При нажатии человек сразу откроет нужную статью **внутри Telegram Mini App**.

### Пост №1 — Проверка серебра и камней
- **Обложка:** \`public/images/journal/silver-jeweler-test.webp\`
- **Deep-Link в Mini App:** \`https://t.me/galeriediutemps_bot?startapp=j_test-serebra-i-kamney\`

\`\`\`text
✦ Как отличить настоящее серебро и камни от красивой подделки?

На европейских рынках две внешне почти одинаковые вещи могут отличаться по материалу и возрасту в десятки раз. Даже старое клеймо за сто лет стирается — поэтому в Вене мы проверяем предметы специальным составом от австрийского ювелира.

За 10 секунд капля реактива даёт честный ответ:
• рубиновый цвет — серебро 925 и выше
• тёмно-бордовый — классическая европейская 800–835 проба
• зеленоватый — альпака, латунь или тонкое покрытие

В новой статье нашего Журнала разобрали:
— в чём разница между массивным серебром и Old Sheffield / Berndorf
— как под 10× лупой проверяются богемские гранаты
— что смело просить у любого продавца винтажа до оплаты

📖 Читать полностью прямо в мини-приложении:
https://t.me/galeriediutemps_bot?startapp=j_test-serebra-i-kamney
\`\`\`

---

### Пост №2 — Тайные блошиные рынки Европы
- **Обложка:** \`public/images/journal/europe-flea-markets.webp\`
- **Deep-Link в Mini App:** \`https://t.me/galeriediutemps_bot?startapp=j_taynye-rynki-evropy\`

\`\`\`text
✦ Если вы пришли на блошиный рынок Европы в 11 утра — вы пришли на прогулку, а не на охоту

Настоящие находки — семейное серебро, фарфоровые пары без сколов и подсвечники до 1910 года — уходят между 6:00 и 8:00 утра, ещё при свете фонариков.

Мы собрали карту главных антикварных точек Европы, где сами ищем вещи для Galerie du Temps:
— Вена: субботний Нашмаркт и закрытые торги
— Париж: Сент-Уан (Paul Bert & Serpette) и провинциальные броканты
— Брюссель: ежедневный рынок на Place du Jeu de Balle
— Прага и Богемия: хрусталь и гранаты
— Германия и Англия: Solingen, Meissen, Wedgwood и Old Sheffield

📖 Читать путеводитель в нашем Журнале (внутри мини-аппа):
https://t.me/galeriediutemps_bot?startapp=j_taynye-rynki-evropy
\`\`\`

---

### Пост №3 — Секреты европейских клейм
- **Обложка:** \`public/images/journal/european-hallmarks.webp\`
- **Deep-Link в Mini App:** \`https://t.me/galeriediutemps_bot?startapp=j_sekrety-kleym-evropy\`

\`\`\`text
✦ Переверните старинную ложку или поднос — там зашифрован её паспорт

Клеймо размером 2 миллиметра рассказывает о вещи больше, чем любой продавец: страну, эпоху, мануфактуру и состав металла.

Например, знали ли вы, что:
• цифра «90» или «100» в квадрате на немецких приборах — это НЕ проба серебра, а серебрение;
• во Франции ромб ставили на массивное серебро, а квадрат — на посеребрение (как Christofle);
• по австрийской «Диане» сразу видно не только пробу, но и город (буква «A» — Вена).

Сохраняйте нашу 3-минутную шпаргалку по клеймам Австрии, Германии, Англии и Франции:

📖 Открыть шпаргалку в мини-приложении:
https://t.me/galeriediutemps_bot?startapp=j_sekrety-kleym-evropy
\`\`\`

---

### Пост №4 — Как в Европе чистят и сохраняют антиквариат
- **Обложка:** \`public/images/journal/antique-care-polishing.webp\`
- **Deep-Link в Mini App:** \`https://t.me/galeriediutemps_bot?startapp=j_uhod-i-chistka-vintazha\`

\`\`\`text
✦ Почему в Европе антиквариатом пользуются каждый день — и он живёт ещё 100 лет?

Самый частый страх перед винтажом: «вдруг испорчу». На деле всё держится на 7 простых правилах, о которых редко говорят в магазинах:

— почему посудомойка убивает столетний фарфор за 2 цикла,
— почему сода и зубной порошок царапают серебро и стирают Sheffield,
— зачем оставлять деликатную патину в рельефе,
— как хранить серебро с кусочком обычного мела, чтобы оно почти не темнело.

📖 Читать все 7 правил в Журнале Galerie du Temps:
https://t.me/galeriediutemps_bot?startapp=j_uhod-i-chistka-vintazha
\`\`\`

---

## 3. Общая ссылка на весь Журнал в Mini App (для закреплённого сообщения в канале и шапки Instagram)
- \`https://t.me/galeriediutemps_bot?startapp=journal\`
`;

fs.writeFileSync(path.join(PACK_DIR, "ГОТОВЫЕ-ПОСТЫ-И-ПЛАН.md"), readyPostsMd, "utf8");
fs.rmSync(TMP_DIR, { recursive: true, force: true });
console.log("Launch pack complete:", PACK_DIR);
