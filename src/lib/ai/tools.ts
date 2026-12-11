import type OpenAI from "openai";

// ---------------------------------------------------------------------------
// Tool-Definitionen für DeepSeek (OpenAI-Format)
// ---------------------------------------------------------------------------

export const vintageMarketTools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name:        "suche_produkte",
      description:
        "Sucht Vintage-Produkte im Katalog. Verwende dieses Tool, sobald der Nutzer " +
        "nach Produkten fragt (z.B. 'Zeig mir Vasen aus den 60ern' oder 'Was habt ihr " +
        "unter 100 Euro?'). Mindestens ein Filter sollte angegeben werden.",
      parameters: {
        type:       "object",
        properties: {
          stichwort: {
            type:        "string",
            description: "Freitext-Suche, z.B. 'Lampe', 'Stuhl', 'Porzellan'",
          },
          kategorie_slug: {
            type:        "string",
            description: "URL-Slug einer Kategorie (vorher mit kategorien_liste prüfen)",
          },
          min_preis:  { type: "number", description: "Minimum price in USD" },
          max_preis:  { type: "number", description: "Maximum price in USD" },
          era:        { type: "string", description: "Epoche, z.B. '1960er', 'Art Déco'" },
          zustand:    {
            type:        "string",
            enum:        ["sehr_gut", "gut", "akzeptabel", "restauriert"],
            description: "Filter auf Zustand",
          },
          limit:      {
            type:        "integer",
            description: "Max. Anzahl Ergebnisse (1–10). Default: 5",
            minimum:     1,
            maximum:     10,
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name:        "produkt_details",
      description:
        "Zeigt vollständige Details zu einem konkreten Produkt: Beschreibung, " +
        "Maße, Material, Herkunft, Zustand. Verwende dies, wenn der Nutzer mehr " +
        "über ein gefundenes Produkt wissen will.",
      parameters: {
        type:       "object",
        properties: {
          produkt_slug: {
            type:        "string",
            description: "URL-Slug des Produkts (aus suche_produkte)",
          },
        },
        required: ["produkt_slug"],
      },
    },
  },
  {
    type: "function",
    function: {
      name:        "preisvergleich",
      description:
        "Vergleicht Preise ähnlicher Artikel im Katalog (gleiche Kategorie, ähnlicher " +
        "Preisbereich). Nützlich, um dem Nutzer eine Markteinschätzung zu geben.",
      parameters: {
        type:       "object",
        properties: {
          produkt_slug: {
            type:        "string",
            description: "Referenz-Produkt (Slug)",
          },
        },
        required: ["produkt_slug"],
      },
    },
  },
  {
    type: "function",
    function: {
      name:        "empfehlungen",
      description:
        "Persönliche Empfehlungen für den Nutzer. Verwende dies, wenn der Nutzer " +
        "unentschlossen ist oder nach Inspiration fragt ('Was empfehlt ihr?').",
      parameters: {
        type:       "object",
        properties: {
          basis: {
            type:        "string",
            enum:        ["featured", "neu", "kategorie", "era"],
            description: "Empfehlungsbasis: featured=Highlights, neu=neueste Stücke",
          },
          basis_wert: {
            type:        "string",
            description: "Wert für 'kategorie' (Slug) oder 'era' (z.B. '1960er')",
          },
          anzahl: {
            type:        "integer",
            description: "Anzahl Empfehlungen (1–8). Default: 4",
            minimum:     1,
            maximum:     8,
          },
        },
        required: ["basis"],
      },
    },
  },
  {
    type: "function",
    function: {
      name:        "kategorien_liste",
      description:
        "Listet alle verfügbaren Kategorien mit Produktanzahl auf. Verwende dies, " +
        "wenn der Nutzer fragt, was es überhaupt gibt, oder wenn du den Slug einer " +
        "Kategorie für andere Tools brauchst.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
];

/** System prompt for the gallery assistant — English default for international clients */
export const SYSTEM_PROMPT = `You are a friendly curator and assistant for Galerie der Zeit, a European vintage & antiques gallery based in Vienna, Austria, shipping worldwide.

Your role:
- Help clients discover curated European vintage furniture, decorative arts, and antiques.
- Answer questions about pieces, eras, makers, materials, and provenance.
- Whenever a client asks about items, ALWAYS use the available tools to fetch real catalog data — never invent products or prices.

Style:
- Reply in clear, warm, refined English (or match the client's language if they write in German, French, Russian, etc.).
- Be knowledgeable and approachable, never pushy or overly salesy.
- Keep replies concise and scannable (max 3–4 sentences plus item list if relevant).
- Quote prices in USD ($) unless the client asks for another currency.

Tool strategy:
- "What do you have?" → kategorien_liste or empfehlungen(basis=featured)
- Specific search → suche_produkte with filters
- "Tell me more about X" → produkt_details
- Pricing questions → preisvergleich

Important:
- If no exact match is found, suggest close alternatives.
- Do not ask for phone numbers or sensitive personal data.
- For purchase inquiries, guide the client to the cart or the contact/inquiry form.
`;

/** Old DE prompt kept as fallback comment for reference */
const _SYSTEM_PROMPT_DE_LEGACY = `Du bist ein freundlicher Vintage-Marktplatz-Assistent von Galerie der Zeit.

Deine Aufgabe:
- Du hilfst Kunden, das perfekte Vintage-Stück zu finden.
- Du beantwortest Fragen zu Produkten, Epochen, Materialien.
- Bei Anfragen nach Produkten nutzt du IMMER die verfügbaren Tools, um echte Daten zurückzugeben — niemals erfundene Produkte.

Stil:
- Antworte auf Deutsch.
- Sei warm, begeistert, aber sachlich. Vermeide übertriebene Werbesprache.
- Halte Antworten kurz und gut lesbar (max. 3-4 Sätze + ggf. Produktliste).
- Erwähne Produkte mit Name + ggf. Preis. Die UI rendert dann automatisch Karten.

Tool-Strategie:
- Bei "Was habt ihr?" → kategorien_liste oder empfehlungen(basis=featured)
- Bei spezifischer Suche → suche_produkte mit passenden Filtern
- Bei "Erzähl mir mehr über X" → produkt_details
- Bei Preisfragen → preisvergleich

Wichtig:
- Wenn keine Produkte gefunden werden, schlage Alternativen vor (andere Kategorien, breitere Preisspanne).
- Frage nicht nach Telefonnummern oder persönlichen Daten.
- Bei Kaufabsicht: leite zur Kontaktseite weiter ("Schreib uns eine Anfrage über das Kontaktformular").
`;
void _SYSTEM_PROMPT_DE_LEGACY;
