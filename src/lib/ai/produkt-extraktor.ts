import { getDeepseekClient, DEEPSEEK_MODEL } from "./deepseek-client";

/* ──────────────────────────────────────────────────────────────────────────
 * Produkt-Extraktor (DeepSeek) — Notizen → strukturierte Produktdaten.
 *
 * Geteilte Logik für /api/ai/produkt-extraktor (Schnell-Formular) UND die
 * Server-Action „KI ausfüllen" der Entwürfe-Review-Queue.
 *
 * Hinweis: arbeitet auf TEXT (Notizen/Caption), nicht auf dem Bild.
 * ────────────────────────────────────────────────────────────────────────── */

export interface ProduktExtraktResult {
  name:                 string;
  kurzbeschreibung:     string;
  beschreibung:         string;
  /** Estimated retail price in USD (or extracted from notes) */
  preis_vorschlag?:     number | null;
  era:                  string | null;
  herkunft:             string | null;
  material:             string | null;
  zustand:              "sehr_gut" | "gut" | "akzeptabel" | "restauriert";
  tags:                 string[];
  seo_titel:            string;
  seo_beschreibung:     string;
  instagram_caption:    string;
  instagram_hashtags:   string[];
}

export const PRODUKT_EXTRAKTOR_SYSTEM_PROMPT = `You are an experienced specialist in European vintage furniture, antiques, and collectibles at "Galerie der Zeit" (based in Vienna/Europe, shipping worldwide).

Task: Extract structured product data from the seller's notes as a single JSON object. Write the output in clear, curated English (or match the seller's language if explicitly requested; default: ENGLISH).

Respond STRICTLY as valid JSON, with no markdown code fences and no commentary. Schema:
{
  "name":              string (concise product title, 3-80 characters),
  "kurzbeschreibung":  string (one evocative sentence, max 200 characters),
  "beschreibung":      string (Markdown: ## Description, then 2-4 paragraphs covering history, craftsmanship, and notable details; ## Condition; ## Dimensions — if known),
  "preis_vorschlag":   number|null (realistic retail price in USD for the international European antiques market, rounded to nearest 10 — or taken directly from the notes if a price is mentioned),
  "era":               string|null (e.g. "1920s", "Art Deco", "Biedermeier", "Mid-Century Modern", "Victorian"),
  "herkunft":          string|null (country/region, e.g. "Austria", "France", "Germany", "Italy"),
  "material":          string|null (e.g. "Sterling Silver", "Porcelain", "Oak, Brass"),
  "zustand":           "sehr_gut"|"gut"|"akzeptabel"|"restauriert" (infer from description),
  "tags":              array of 3-7 keywords without #, short, lowercase,
  "seo_titel":         string (<=70 characters, compelling),
  "seo_beschreibung":  string (<=160 characters, with subtle call to action),
  "instagram_caption": string (IG post caption: poetic, 4-8 lines, minimal emojis, storytelling, ending with "📍 Vienna · Worldwide Shipping · Galerie der Zeit"),
  "instagram_hashtags": array of 10-15 relevant tags (with #, e.g. #vintage #antique #europeanantiques #galeriederzeit etc.)
}

If a field is not explicitly stated in the notes, make a grounded estimate. Never hallucinate exact dimensions. Tone: refined, editorial, curated — never hard-sell.`;

export class ExtraktorError extends Error {
  constructor(message: string, public status = 500) { super(message); }
}

/** Ruft DeepSeek und liefert validierte Produktdaten. Wirft ExtraktorError. */
export async function extrahiereProduktDaten(
  notizen: string,
  hints?: { preisHint?: string; kategorieHint?: string },
): Promise<ProduktExtraktResult> {
  const text = (notizen ?? "").slice(0, 4000).trim();
  if (text.length < 10) throw new ExtraktorError("Please describe the item in more detail (min. 10 characters)", 400);

  const userPrompt = `Seller notes:
"""
${text}
"""

${hints?.preisHint ? `Price hint: ${hints.preisHint} USD\n` : ""}${hints?.kategorieHint ? `Category hint: ${hints.kategorieHint}\n` : ""}
Please extract the JSON according to the schema.`;

  const client = await getDeepseekClient();
  const res = await client.chat.completions.create({
    model:           DEEPSEEK_MODEL,
    response_format: { type: "json_object" },
    temperature:     0.7,
    messages: [
      { role: "system", content: PRODUKT_EXTRAKTOR_SYSTEM_PROMPT },
      { role: "user",   content: userPrompt },
    ],
  });

  const raw = res.choices[0]?.message?.content ?? "";
  let parsed: ProduktExtraktResult;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.error("[produkt-extraktor] invalid JSON:", raw.slice(0, 200));
    throw new ExtraktorError("AI response could not be parsed", 502);
  }
  if (!parsed.name || !parsed.beschreibung) throw new ExtraktorError("AI response incomplete", 502);
  if (!["sehr_gut", "gut", "akzeptabel", "restauriert"].includes(parsed.zustand)) parsed.zustand = "gut";
  parsed.tags               = Array.isArray(parsed.tags) ? parsed.tags.slice(0, 8) : [];
  parsed.instagram_hashtags = Array.isArray(parsed.instagram_hashtags) ? parsed.instagram_hashtags.slice(0, 15) : [];
  const rawPrice = Number(parsed.preis_vorschlag);
  parsed.preis_vorschlag    = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : null;
  return parsed;
}
