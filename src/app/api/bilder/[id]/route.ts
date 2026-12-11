import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/auth/config";
import {
  bildLoeschen,
  bilderSortierungAktualisieren,
  hauptbildSetzen,
  bildAltTextUpdate,
} from "@/lib/db/bilder";
import { bildLoeschenVonDisk } from "@/lib/storage/upload";
import { query } from '@/lib/db';
import { revalidatePublicCatalogCache } from '@/lib/cache/public-catalog';
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';

// ---------------------------------------------------------------------------
// DELETE /api/bilder/[id]
// ---------------------------------------------------------------------------
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { id } = await params;
  try {
    const bild = await bildLoeschen(id);
    if (!bild) {
      return NextResponse.json({ error: "Bild nicht gefunden" }, { status: 404 });
    }
    // Datei von Disk löschen (Best-Effort)
    await bildLoeschenVonDisk(bild.url).catch(() => {});
    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(bild.produkt_id, false);
    return new NextResponse(null, { status: 204, headers: { 'X-Channel-Sync': channel.ok ? 'ok' : 'failed' } });
  } catch (err) {
    console.error("[API DELETE /bilder/[id]]", err);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/bilder/[id]  – Sortierung oder Hauptbild ändern
// ---------------------------------------------------------------------------
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "Нет прав" }, { status: 403 });

  const { id }  = await params;
  const body    = await req.json();

  try {
    const image = (await query<{produkt_id:string}>('SELECT produkt_id FROM sebo.produktbilder WHERE id=$1', [id])).rows[0];
    if (!image) return NextResponse.json({ error: 'Фото не найдено' }, { status: 404 });
    // Hauptbild setzen
    if (body.ist_hauptbild === true && body.produkt_id) {
      if (body.produkt_id !== image.produkt_id) return NextResponse.json({ error: 'Фото не принадлежит товару' }, { status: 400 });
      await hauptbildSetzen(id, image.produkt_id);
    }

    // Sortierung aktualisieren (Array mit {id, sortierung})
    if (Array.isArray(body.sortierungen)) {
      const rows = (await query<{id:string;produkt_id:string}>('SELECT id,produkt_id FROM sebo.produktbilder WHERE id=ANY($1::uuid[])', [body.sortierungen.map((item: {id:string}) => item.id)])).rows;
      if (rows.length !== body.sortierungen.length || rows.some(row => row.produkt_id !== image.produkt_id)) return NextResponse.json({error:'Неверный список фотографий'}, {status:400});
      await bilderSortierungAktualisieren(body.sortierungen);
    }

    // Alt-Text Inline-Edit
    if (typeof body.alt_text === "string") {
      await bildAltTextUpdate(id, body.alt_text);
    }

    revalidatePublicCatalogCache();
    const channel = await synchronizeProductChannel(image.produkt_id, false);
    return NextResponse.json({ ok: true, ...(!channel.ok ? { warning: channel.error } : {}) });
  } catch (err) {
    console.error("[API PATCH /bilder/[id]]", err);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}
