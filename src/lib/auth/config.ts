import { cookies } from 'next/headers';
import { verifiedSocialIdentity } from './social-identity';
import { issueSocialProof, finishSocialLogin } from './social-login';
import NextAuth, { type NextAuthConfig, type User, type Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "@/lib/db";
import { admin2faVerify } from "@/lib/db/admin-2fa";
import type { JWT } from "next-auth/jwt";

// ---------------------------------------------------------------------------
// Validierungs-Schema für Login-Eingaben
// ---------------------------------------------------------------------------
const LoginSchema = z.object({
  email:    z.string().email("Ungültige E-Mail-Adresse"),
  password: z.string().min(8, "Passwort muss mindestens 8 Zeichen haben"),
  totpCode: z.union([
    z.literal(""),
    z.string().trim().regex(/^(?:\d{6}|[A-Za-z0-9_-]{8})$/),
  ]).optional()
    .transform((v) => (v === "" ? undefined : v)),
});

export type AuthRole = "admin" | "superadmin" | "affiliate" | "customer";

interface AuthUser {
  id:    string;
  email: string;
  name:  string;
  role:  AuthRole;
}

// ---------------------------------------------------------------------------
// Lookup-Helper: prüft beide Tabellen (Admin zuerst, dann Affiliate)
// ---------------------------------------------------------------------------
async function findeUser(email: string, password: string, totpCode?: string): Promise<AuthUser | null> {
  const lcEmail = email.toLowerCase();

  // 1. Admin/Superadmin in sebo.benutzer
  try {
    const adminRes = await query<{
      id: string; email: string; name: string | null;
      passwort_hash: string; rolle: string; aktiv: boolean;
      totp_aktiviert: boolean;
    }>(
      `SELECT id, email, name, passwort_hash, rolle, aktiv, totp_aktiviert
       FROM sebo.benutzer WHERE email = $1 LIMIT 1`,
      [lcEmail]
    );
    const admin = adminRes.rows[0];
    if (admin && admin.aktiv) {
      const ok = await bcrypt.compare(password, admin.passwort_hash);
      if (ok) {
        // Wenn 2FA aktiviert ist, muss TOTP-Code stimmen.
        if (admin.totp_aktiviert) {
          if (!totpCode || !(await admin2faVerify(admin.id, totpCode))) {
            return null;
          }
        }
        return {
          id:    admin.id,
          email: admin.email,
          name:  admin.name ?? admin.email,
          role:  (admin.rolle === "superadmin" ? "superadmin" : "admin") as AuthRole,
        };
      }
    }
  } catch (err) {
    console.error("[Auth] Admin-Lookup Fehler:", err);
  }

  // 2. Affiliate in sebo.affiliates (nur aktive)
  try {
    const affRes = await query<{
      id: string; email: string; vorname: string; nachname: string;
      passwort_hash: string; status: string;
    }>(
      `SELECT id, email, vorname, nachname, passwort_hash, status
       FROM sebo.affiliates WHERE email = $1 LIMIT 1`,
      [lcEmail]
    );
    const aff = affRes.rows[0];
    if (aff && aff.status === "aktiv") {
      const ok = await bcrypt.compare(password, aff.passwort_hash);
      if (ok) {
        query(
          `UPDATE sebo.affiliates SET letzter_login_am = now() WHERE id = $1`,
          [aff.id]
        ).catch(() => {});
        return {
          id:    aff.id,
          email: aff.email,
          name:  `${aff.vorname} ${aff.nachname}`,
          role:  "affiliate",
        };
      }
    }
  } catch (err) {
    console.error("[Auth] Affiliate-Lookup Fehler:", err);
  }

  // 3. Customer in sebo.customers — Login sobald ein Passwort gesetzt ist.
  try {
    const custRes = await query<{
      id: string; email: string; vorname: string | null; nachname: string | null;
      passwort_hash: string | null; email_bestaetigt_am: string | null;
    }>(
      `SELECT id, email, vorname, nachname, passwort_hash, email_bestaetigt_am
       FROM sebo.customers WHERE email = $1 LIMIT 1`,
      [lcEmail]
    );
    const cust = custRes.rows[0];
    if (cust && cust.passwort_hash) {
      const ok = await bcrypt.compare(password, cust.passwort_hash);
      if (ok) {
        query(
          `UPDATE sebo.customers SET letzter_login_am = now() WHERE id = $1`,
          [cust.id]
        ).catch(() => {});
        return {
          id:    cust.id,
          email: cust.email,
          name:  [cust.vorname, cust.nachname].filter(Boolean).join(" ") || cust.email,
          role:  "customer",
        };
      }
    }
  } catch (err) {
    console.error("[Auth] Customer-Lookup Fehler:", err);
  }

  return null;
}

// ---------------------------------------------------------------------------
// NextAuth v5 Konfiguration
// ---------------------------------------------------------------------------
const authConfig: NextAuthConfig = {
  trustHost: true,
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,

  providers: [
    ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? [{
      id: 'google', name: 'Google', type: 'oidc' as const,
      issuer: 'https://accounts.google.com',
      clientId: process.env.AUTH_GOOGLE_ID, clientSecret: process.env.AUTH_GOOGLE_SECRET,
      checks: ['pkce','state','nonce'] as ('pkce'|'state'|'nonce')[],
      authorization: {params:{scope:'openid email profile'}},
    }] : []),
    Credentials({
      id:'social-complete',name:'Подтверждение аккаунта',credentials:{accountType:{},password:{},totpCode:{}},
      async authorize(credentials) {
        const input=z.object({accountType:z.enum(['admin','customer']),password:z.string().max(256).optional(),totpCode:z.string().max(8).optional()}).safeParse(credentials);
        if (!input.success) return null;
        const ticket=(await cookies()).get('gdt-browser-proof')?.value;
        if (!ticket) return null;
        return finishSocialLogin(ticket,input.data);
      },
    }),
    Credentials({
      name: "Anmeldedaten",
      credentials: {
        email:    { label: "E-Mail",   type: "email" },
        password: { label: "Passwort", type: "password" },
        totpCode: { label: "Код 2FA",  type: "text" },
      },
      async authorize(credentials) {
        const parsed = LoginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await findeUser(parsed.data.email, parsed.data.password, parsed.data.totpCode);
        if (!user) return null;

        return {
          id:    user.id,
          email: user.email,
          name:  user.name,
          role:  user.role,
          rolle: user.role === "affiliate" ? "admin" : user.role,
        };
      },
    }),
  ],

  session: {
    strategy:  "jwt",
    // 30 Tage persistent + tägliches Sliding-Refresh, damit die mobile App
    // beim Schließen/Wiederöffnen eingeloggt bleibt (jwt-Callback prüft weiter
    // live gegen sebo.benutzer.aktiv / rolle).
    maxAge:    30 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },

  callbacks: {
    async signIn({account,profile}) {
      if (account?.type === 'credentials') return true;
      const identity=profile && account ? verifiedSocialIdentity(account.provider,profile) : null;
      if (!identity) return false;
      const ticket=await issueSocialProof(identity);
      (await cookies()).set('gdt-browser-proof',ticket,{
        httpOnly:true,secure:process.env.NODE_ENV === 'production',sameSite:'lax',path:'/',maxAge:300,
      });
      // Returning a redirect aborts Auth.js OAuth session creation. Existing account
      // ownership and admin TOTP are verified by the separate Credentials provider.
      return '/login/social';
    },
    async jwt({ token, user }: { token: JWT; user?: User }) {
      if (user) {
        token.id   = user.id;
        token.role = (user as { role?: string }).role ?? "customer";
        token.rolle = (user as { rolle?: string }).rolle ?? "customer";
      } else if (token.role === "admin" || token.role === "superadmin") {
        // A signed JWT is not a durable authorization grant: disabling or
        // demoting an operator must apply to their next authenticated request.
        const current = await query<{ aktiv: boolean; rolle: string }>(
          "SELECT aktiv, rolle FROM sebo.benutzer WHERE id = $1",
          [token.id],
        );
        const admin = current.rows[0];
        if (!admin?.aktiv || !["admin", "superadmin"].includes(admin.rolle)) return null;
        token.role = admin.rolle;
        token.rolle = admin.rolle;
      }
      if (token.role === "customer") {
        try {
          const current = await query<{ auth_version: number }>(
            "SELECT auth_version FROM sebo.customers WHERE id = $1", [token.id],
          );
          if (!current.rows[0]) return null;
          const version = current.rows[0].auth_version;
          if (user) token.authVersion = version;
          else if ((token.authVersion ?? 0) !== version) return null;
        } catch { return null; }
      }
      return token;
    },

    async session({ session, token }: { session: Session; token: JWT }) {
      if (session.user) {
        session.user.id    = token.id   as string;
        session.user.role  = (token.role  ?? "customer") as AuthRole;
        session.user.rolle = (token.rolle ?? "customer") as "admin" | "superadmin";
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error:  "/login",
  },

  debug: process.env.NODE_ENV === "development",
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);

// ---------------------------------------------------------------------------
// Helper für Admin-Routen / Server-Actions: gibt Session zurück wenn Admin,
// sonst null. Caller entscheidet selbst über redirect/throw/Response.
// ---------------------------------------------------------------------------
const ADMIN_ROLLEN: AuthRole[] = ["admin", "superadmin"];

export async function requireAdminSession() {
  const session = await auth();
  if (!session?.user?.role) return null;
  return ADMIN_ROLLEN.includes(session.user.role as AuthRole) ? session : null;
}
