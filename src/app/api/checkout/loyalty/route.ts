import { NextRequest, NextResponse } from "next/server";
import { loyaltyImCheckoutAnwenden } from "@/app/(public)/checkout/loyalty-actions";
import { orderById } from "@/lib/db/orders";
import { darfCheckoutBearbeiten } from "@/lib/checkout/access";
import { z } from "zod";

const BodySchema = z.object({
  order_id: z.string().uuid(),
  points:   z.coerce.number().int().min(0),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = BodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Ungültige Eingabe" }, { status: 400 });
    }

    const { order_id, points } = parsed.data;

    const order = await orderById(order_id);
    if (!order || order.status !== "pending") {
      return NextResponse.json({ ok: false, error: "Bestellung nicht verfügbar" }, { status: 400 });
    }

    if (!(await darfCheckoutBearbeiten(order))) {
      return NextResponse.json({ ok: false, error: "Zugriff verweigert" }, { status: 403 });
    }

    // Server Action aufrufen (verwendet auth() + formData)
    const fd = new FormData();
    fd.append("order_id", order_id);
    fd.append("points", String(points));
    const result = await loyaltyImCheckoutAnwenden(null, fd);

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("[/api/checkout/loyalty]", err);
    return NextResponse.json({ ok: false, error: "Interner Fehler" }, { status: 500 });
  }
}
