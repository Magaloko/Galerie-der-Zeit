"use server";

export async function b2bAntragStellenAction(
  _prev: { ok?: boolean; fehler?: string } | null,
  _formData: FormData
): Promise<{ ok?: boolean; fehler?: string }> {
  return { fehler: "Trade account applications are currently closed." };
}
