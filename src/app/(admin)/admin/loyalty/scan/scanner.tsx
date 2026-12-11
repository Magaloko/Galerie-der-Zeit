"use client";

import { useState, useRef, useEffect } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { ScanLine, Minus, Plus, Loader2, AlertCircle, CheckCircle } from "lucide-react";

export function LoyaltyScanner() {
  const [scanning, setScanning] = useState(false);
  const [customer, setCustomer] = useState<{
    id: string;
    name: string;
    email: string;
    level: string;
    points: number;
  } | null>(null);
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const divRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!scanning) return;

    const scanner = new Html5Qrcode("loyalty-qr-reader");
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        async (decodedText) => {
          // Format: loyalty:<customer_id>
          if (!decodedText.startsWith("loyalty:")) return;
          const customerId = decodedText.replace("loyalty:", "");
          await loadCustomer(customerId);
          await stopScanner();
        },
        () => {},
      )
      .catch((err) => console.error("Scanner-Fehler:", err));

    return () => {
      stopScanner();
    };
  }, [scanning]);

  const stopScanner = async () => {
    try {
      await scannerRef.current?.stop();
    } catch {}
    scannerRef.current = null;
    setScanning(false);
  };

  const loadCustomer = async (id: string) => {
    const r = await fetch(`/api/admin/loyalty/customer?id=${encodeURIComponent(id)}`);
    const j = await r.json();
    if (j.ok) setCustomer(j.customer);
    else setMessage(j.error ?? "Kunde nicht gefunden");
  };

  const adjust = async () => {
    if (!customer || delta === 0) return;
    setPending(true);
    setMessage(null);
    try {
      const r = await fetch("/api/admin/loyalty/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customer.id,
          delta,
          reason: reason || "Manuelle Korrektur",
        }),
      });
      const j = await r.json();
      setMessage(r.ok && j.ok ? "Erfolgreich aktualisiert" : (j.error ?? "Fehler"));
      if (j.ok) {
        setCustomer(c => (c ? { ...c, points: c.points + delta } : null));
        setDelta(0);
        setReason("");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Fehler");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="p-6" style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 24, color: "var(--color-ink)" }}>
          QR-Scanner
        </h2>
        <p className="text-sm mt-1" style={{ color: "var(--color-ink-soft)" }}>
          Сканируйте бонусную карту клиента, чтобы начислить или списать баллы в магазине.
        </p>

        {!scanning && (
          <button
            type="button"
            onClick={() => setScanning(true)}
            className="mt-4 flex items-center gap-2 px-5 py-2.5 text-[11px] uppercase font-medium"
            style={{ letterSpacing: "0.22em", background: "var(--color-coral)", color: "#fff" }}
          >
            <ScanLine className="w-4 h-4" /> Камера включить
          </button>
        )}

        <div
          ref={divRef}
          id="loyalty-qr-reader"
          className="mt-4"
          style={{ width: "100%", maxWidth: 500 }}
        />

        {scanning && (
          <button
            type="button"
            onClick={stopScanner}
            className="mt-2 text-sm underline"
            style={{ color: "var(--color-coral)" }}
          >
            Остановить сканер
          </button>
        )}
      </div>

      {customer && (
        <div className="p-6" style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle className="w-6 h-6" style={{ color: "#52663F" }} />
            <div>
              <p style={{ fontFamily: "var(--font-display)", fontSize: 20, color: "var(--color-ink)" }}>{customer.name}</p>
              <p className="text-sm" style={{ color: "var(--color-ink-soft)" }}>{customer.email} · {customer.level}</p>
            </div>
          </div>

          <div className="p-4 mb-4" style={{ background: "var(--color-bone)" }}>
            <p className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>Баланс</p>
            <p style={{ fontFamily: "var(--font-display)", fontSize: 36, color: "var(--color-ink)" }}>{customer.points.toLocaleString("ru-RU")} баллов</p>
          </div>

          <div className="space-y-4">
            <label className="block text-sm" style={{ color: "var(--color-ink-soft)" }}>Корректировка баллов</label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDelta(d => d - 10)}
                className="p-2"
                style={{ background: "var(--color-bone)" }}
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                value={delta}
                onChange={(e) => setDelta(Number(e.target.value))}
                className="p-2 border text-center"
                style={{ borderColor: "var(--color-line)", width: 120 }}
              />
              <button
                type="button"
                onClick={() => setDelta(d => d + 10)}
                className="p-2"
                style={{ background: "var(--color-bone)" }}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              placeholder="Причина корректировки"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full p-2 border"
              style={{ borderColor: "var(--color-line)" }}
            />

            <button
              type="button"
              onClick={adjust}
              disabled={pending || delta === 0}
              className="flex items-center gap-2 px-5 py-2.5 text-[11px] uppercase font-medium"
              style={{
                letterSpacing: "0.22em",
                background: pending ? "var(--color-bone)" : "var(--color-coral)",
                color: pending ? "var(--color-ink-mute)" : "#fff",
              }}
            >
              {pending && <Loader2 className="w-4 h-4 animate-spin" />}
              Применить
            </button>
          </div>

          {message && (
            <div className="mt-4 flex items-center gap-2 text-sm" style={{ color: message.includes("Fehler") ? "var(--color-coral-deep)" : "#52663F" }}>
              <AlertCircle className="w-4 h-4" /> {message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
