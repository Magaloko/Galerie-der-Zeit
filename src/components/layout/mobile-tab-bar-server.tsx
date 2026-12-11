/**
 * Async Server-Wrapper für <MobileTabBar /> (analog zu site-header.tsx).
 *
 * Leitet das Ziel des „Аккаунт"-Tabs aus der Session ab. Hintergrund: der Tab
 * zeigte fix auf /kunde (geschützt). Ausgeloggt löst erst der Proxy einen
 * Redirect zum Login aus — dieser „Client-Navigation + Middleware-Redirect"-
 * Fall versagt in der installierten standalone-PWA (Tab reagiert nicht). Indem
 * wir ausgeloggt DIREKT auf /kunde/anmelden zeigen, entfällt der Redirect.
 */
import { MobileTabBar } from "./mobile-tab-bar";
import { getDictionary } from "@/i18n";
import { auth } from "@/lib/auth/config";

export async function MobileTabBarServer() {
  const [{ t }, session] = await Promise.all([
    getDictionary(),
    auth().catch(() => null),
  ]);

  const role = session?.user?.role;
  const accountHref =
    role === "customer"   ? "/kunde"
    : role === "affiliate" ? "/affiliate"
    : role === "admin" || role === "superadmin" ? "/admin"
    : "/kunde/anmelden";

  return <MobileTabBar t={t} accountHref={accountHref} />;
}
