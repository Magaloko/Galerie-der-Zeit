import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { customerPasswortKontoById } from "@/lib/db/customer-auth";
import { PasswordForm } from "./password-form";

export default async function PasswortAendernPage() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "customer") redirect("/kunde/anmelden");
  const customer = await customerPasswortKontoById(session.user.id);
  if (!customer) redirect("/kunde/anmelden");
  return <PasswordForm hasPassword={Boolean(customer.passwort_hash)} />;
}
