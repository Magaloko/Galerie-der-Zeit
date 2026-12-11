import { randomUUID } from "node:crypto";
import { withTransaction } from "./index";
import { leadAusKanalErstellen, type InboundLeadInput } from "./leads";
import { MAX_CONTACT_PHOTOS, MAX_STORED_PHOTO_BYTES } from "@/lib/contact/photo-limits";

export async function storeContactLead(input: InboundLeadInput, photos: Buffer[]) {
  if (photos.length > MAX_CONTACT_PHOTOS || photos.some(photo => !photo.length || photo.length > MAX_STORED_PHOTO_BYTES)) throw new Error("Invalid contact photos");
  const images = photos.map(data => ({ id: randomUUID(), data }));
  return withTransaction(async client => {
    const result = await leadAusKanalErstellen({ ...input, attachments: images.map(image => ({
      url: `/api/lead-photos/${image.id}`, mime: "image/webp", dateigroesse: image.data.length,
    })) }, client);
    if (result.created) {
      for (const image of images) await client.query("INSERT INTO sebo.lead_photos(id,lead_id,image_data) VALUES ($1,$2,$3)", [image.id, result.id, image.data]);
    }
    return result;
  });
}
