/**
 * Client-seitige Bild-Verkleinerung VOR dem Upload.
 *
 * Ziel: auf Mobile (langsames Upload) die zu übertragenden Bytes drastisch
 * senken und damit die Server-`sharp`-Pipeline entlasten → schnelleres Anlegen.
 *
 * Sicherheits-/Robustheits-Regeln (bewusst defensiv — nie den Upload kaputt machen):
 *  - HEIC/HEIF werden NICHT angefasst (Browser kann sie nicht dekodieren) → Original.
 *  - Bei jedem Fehler (kein Canvas, decode-Fehler, kein 2d-Context) → Original.
 *  - Nur verkleinern, wenn das Ergebnis WIRKLICH kleiner ist UND die längste Kante
 *    über `maxKante` liegt; sonst Original (kein Qualitätsverlust ohne Nutzen).
 *
 * Der Server (sharp) macht weiterhin EXIF-Rotate/-Strip, Kompression und die
 * WebP-Varianten — diese Funktion ersetzt das nicht, sie reduziert nur den
 * Upload-Input. EXIF-Orientierung: `createImageBitmap({imageOrientation:'from-image'})`
 * respektiert die EXIF-Drehung, damit hochkant-Fotos nicht gedreht ankommen.
 */
export async function bildVerkleinern(
  file: File,
  maxKante = 2000,
  quality = 0.85,
): Promise<File> {
  const istHeic =
    /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
  if (istHeic) return file;

  // Nur echte Rasterbilder, die der Browser dekodieren kann.
  const dekodierbar =
    /^image\/(jpe?g|png|webp|avif)$/i.test(file.type) ||
    /\.(jpe?g|png|webp|avif)$/i.test(file.name);
  if (!dekodierbar) return file;

  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = bitmap;
    const laengsteKante = Math.max(width, height);

    if (laengsteKante <= maxKante) {
      bitmap.close?.();
      return file; // schon klein genug
    }

    const scale = maxKante / laengsteKante;
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close?.();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob || blob.size >= file.size) return file; // kein Gewinn → Original

    const name = file.name.replace(/\.[^/.]+$/, "") + ".jpg";
    return new File([blob], name, {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
  } catch {
    return file; // jede Panne → unverändert hochladen
  }
}
