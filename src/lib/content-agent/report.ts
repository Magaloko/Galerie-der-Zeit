import { existsSync } from "node:fs";
import PDFDocument from "pdfkit";

type ReportLayout = "mobile" | "landscape";
const heading = "Galerie der Zeit · Контент-план";
const reminder = "Проверьте факты и наличие предметов перед публикацией.";
const fontPaths = [
  "/usr/share/fonts/noto/NotoSerif-Regular.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
  "C:/Windows/Fonts/georgia.ttf",
];
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Content is always escaped: model and research output are untrusted text. */
export function reportHtml(title: string, body: string, layout: ReportLayout): string {
  const safeTitle = escape(title.slice(0, 180));
  const paragraphs = body.slice(0, 60_000).split(/\n\s*\n/).map(p => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`).join("\n");
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><style>
  @page { size: ${layout === "landscape" ? "A4 landscape" : "A5 portrait"}; margin: 15mm }
  *{box-sizing:border-box}body{margin:0;background:#eee7df;color:#30281f;font:16px/1.7 Georgia,serif}
  main{max-width:850px;margin:40px auto;padding:clamp(24px,6vw,64px);background:#fffdf9;box-shadow:0 20px 60px #48341b1a}
  .eyebrow{font:12px/1.5 sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#97754c}h1{font-size:clamp(30px,5vw,52px);line-height:1.12;font-weight:400}p{white-space:normal;overflow-wrap:anywhere;border-top:1px solid #e9dfd2;padding-top:16px;break-inside:avoid} @media print{body{background:white}main{margin:0;padding:0;box-shadow:none;max-width:none}p{font-size:11pt}} @media(prefers-reduced-motion:no-preference){main{animation:arrive .6s ease both}@keyframes arrive{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}}
  </style></head><body><main><div class="eyebrow">${heading}</div><h1>${safeTitle}</h1>${paragraphs}<p>${reminder}</p></main></body></html>`;
}

/** Typesets model output as text without running a browser or loading remote resources. */
export async function reportPdf(title: string, body: string, layout: ReportLayout): Promise<Buffer> {
  const font = fontPaths.find(path => existsSync(path));
  if (!font) throw new Error("No Cyrillic font is installed for content reports");

  const landscape = layout === "landscape";
  const doc = new PDFDocument({
    size: landscape ? "A4" : "A5",
    layout: landscape ? "landscape" : "portrait",
    margin: 42,
    font,
    info: { Title: title.slice(0, 180), Author: "Galerie der Zeit" },
  });
  doc.fillColor("#7d603c").fontSize(10).text(heading).moveDown(0.8);
  doc.fillColor("#30281f").fontSize(26).text(title.slice(0, 180)).moveDown(0.7);
  doc.fontSize(11).text(body.slice(0, 60_000), { lineGap: 4, columns: landscape ? 2 : 1, columnGap: 24 });
  doc.moveDown().fillColor("#7d603c").fontSize(10).text(reminder);
  doc.end();

  const chunks: Buffer[] = [];
  for await (const chunk of doc) chunks.push(chunk);
  return Buffer.concat(chunks);
}
