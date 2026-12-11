import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { produktAktualisieren } from "../db/produkte";
import { katalogProdukte } from "../db/produkte-public";

describe.skipIf(!testDbAvailable())("product location metadata (PostgreSQL)", () => {
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(getTestPool()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  async function piece() {
    return (await getTestPool()!.query(`INSERT INTO sebo.produkte
      (name,slug,preis,herkunft,lagerbestand,aktiv,verkauft,b2c_mode,veroeffentlicht_am,meta)
      VALUES ('Часы','location-'||gen_random_uuid(),100,'Франция',2,true,false,'visible',now(),
      '{"versandstandort":"almaty","attribute":{"size":1},"sourcing":{"private":"retained"},"other":"retained"}') RETURNING id`)).rows[0].id;
  }
  it("updates location, attributes and sourcing atomically without changing unrelated metadata, origin or stock", async () => {
    const id = await piece();
    await produktAktualisieren(id, { versandstandort: "austria", meta_attribute: { size: 2 }, meta_sourcing: { private: "updated" } });
    const p = (await getTestPool()!.query('SELECT meta,herkunft,lagerbestand FROM sebo.produkte WHERE id=$1',[id])).rows[0];
    expect(p).toEqual({ meta: { versandstandort: "austria", attribute: { size: 2 }, sourcing: { private: "updated" }, other: "retained" }, herkunft: "Франция", lagerbestand: 2 });
  });
  it("preserves location during unrelated edits and allows an explicit unknown value", async () => {
    const id = await piece();
    await produktAktualisieren(id, { name: "Другое имя" });
    expect((await getTestPool()!.query('SELECT meta FROM sebo.produkte WHERE id=$1',[id])).rows[0].meta.versandstandort).toBe("almaty");
    await produktAktualisieren(id, { versandstandort: "unknown" });
    const meta = (await getTestPool()!.query('SELECT meta FROM sebo.produkte WHERE id=$1',[id])).rows[0].meta;
    expect(meta.other).toBe("retained"); expect(meta.versandstandort).toBe("unknown");
  });
  it("projects only the location into public list items without private product metadata", async () => {
    const id = await piece();
    const p = (await katalogProdukte({ limit: 100 })).items.find(p => p.id === id)!;
    expect(p.versandstandort).toBe("almaty");
    expect(p).not.toHaveProperty("meta");
    expect(JSON.stringify(p)).not.toContain("private");
  });
  it("does not serialize an invalid legacy value from the location key", async () => {
    const id = await piece();
    await getTestPool()!.query(`UPDATE sebo.produkte SET meta=jsonb_set(meta,'{versandstandort}','{"private_value":"do-not-publish"}') WHERE id=$1`,[id]);
    const p = (await katalogProdukte({ limit: 100 })).items.find(p => p.id === id)!;
    expect(p.versandstandort).toBe("unknown");
    expect(JSON.stringify(p)).not.toContain("do-not-publish");
  });
});
