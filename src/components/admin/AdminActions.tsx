"use client";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useAction } from "@/components/orders/useAction";

export function ProviderActions({ id, status }: { id: string; status: string }) {
  const { run, loading, error } = useAction();
  const act = (action: string) => run(`/api/admin/providers/${id}`, { method: "PATCH", json: { action } });
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {status === "PENDING_REVIEW" && (
          <>
            <Button loading={loading} onClick={() => act("approve")}>Tasdiqlash</Button>
            <Button variant="secondary" disabled={loading} onClick={() => act("reject")}>Tuzatishga qaytarish</Button>
          </>
        )}
        {(status === "APPROVED" || status === "PENDING_REVIEW") && (
          <Button variant="danger" disabled={loading} onClick={() => { if (window.confirm("Ijodkor toʻxtatilsinmi? U qidiruvdan yoʻqoladi.")) void act("suspend"); }}>Toʻxtatish</Button>
        )}
        {status === "SUSPENDED" && <Button loading={loading} onClick={() => act("reinstate")}>Qayta faollashtirish</Button>}
      </div>
    </div>
  );
}

export function ClientActions({ id, active }: { id: string; active: boolean }) {
  const { run, loading, error } = useAction();
  const act = (action: "suspend" | "reinstate") => run(`/api/admin/clients/${id}`, { method: "PATCH", json: { action } });
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      {active ? (
        <Button variant="danger" loading={loading} onClick={() => { if (window.confirm("Mijoz bloklansinmi? U tizimga kira olmaydi.")) void act("suspend"); }}>Bloklash</Button>
      ) : (
        <Button loading={loading} onClick={() => act("reinstate")}>Qayta ochish</Button>
      )}
    </div>
  );
}

export function ReviewToggle({ id, hidden }: { id: string; hidden: boolean }) {
  const { run, loading, error } = useAction();
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <Button variant={hidden ? "secondary" : "danger"} loading={loading} onClick={() => run(`/api/admin/reviews/${id}`, { method: "PATCH", json: { hidden: !hidden } })}>
        {hidden ? "Sharhni tiklash" : "Sharhni yashirish"}
      </Button>
    </div>
  );
}

export function ConfirmPayment({ paymentId, amount }: { paymentId: string; amount: string }) {
  const { run, loading, error } = useAction();
  const decide = (action: "confirm" | "reject") => {
    const msg =
      action === "confirm"
        ? `Bank ilovangizda ${amount} tushganini koʻrdingizmi? Tasdiqlansa, ijodkor ishni boshlaydi.`
        : "Pul tushmaganmi? Toʻlov rad etiladi va mijoz qayta urinib koʻradi.";
    if (window.confirm(msg)) void run(`/api/admin/payments/${paymentId}`, { method: "PATCH", json: { action } });
  };
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button loading={loading} onClick={() => decide("confirm")}>Pul tushdi, tasdiqlash</Button>
        <Button variant="secondary" disabled={loading} onClick={() => decide("reject")}>Pul tushmadi</Button>
      </div>
    </div>
  );
}

export function MarkRefunded({ paymentId, amount }: { paymentId: string; amount: string }) {
  const { run, loading, error } = useAction();
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <Button
        loading={loading}
        onClick={() => { if (window.confirm(`${amount} Whop panelida mijozga qaytarildimi?`)) void run(`/api/admin/payments/${paymentId}`, { method: "PATCH", json: { action: "refunded" } }); }}
      >
        Qaytardim
      </Button>
    </div>
  );
}

export function MarkPayoutPaid({ payoutId, amount }: { payoutId: string; amount: string }) {
  const { run, loading, error } = useAction();
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <Button
        loading={loading}
        onClick={() => { if (window.confirm(`${amount} ijodkorning kartasiga yuborildimi?`)) void run(`/api/admin/payouts/${payoutId}`); }}
      >
        Oʻtkazdim
      </Button>
    </div>
  );
}

export function ResolveDispute({ orderId, refundOnly = false }: { orderId: string; refundOnly?: boolean }) {
  const { run, loading, error } = useAction();
  const resolve = (resolution: "release" | "refund") => {
    const msg = resolution === "release" ? "Ushlab turilgan pul ijodkorga oʻtkazilsinmi?" : "Ushlab turilgan pul mijozga qaytarilsinmi?";
    if (window.confirm(msg)) void run(`/api/admin/orders/${orderId}/resolve`, { json: { resolution } });
  };
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {!refundOnly && <Button loading={loading} onClick={() => resolve("release")}>Ijodkorga oʻtkazish</Button>}
        <Button variant={refundOnly ? "primary" : "secondary"} loading={refundOnly && loading} disabled={loading} onClick={() => resolve("refund")}>Mijozga qaytarish</Button>
      </div>
    </div>
  );
}

/**
 * "Parolni tiklash": makes a temporary password for a client or a creator who forgot theirs and shows it ONCE, here, for the
 * admin to pass on. Nothing is kept on this page after a reload, and the server stores only a hash.
 */
export function ResetPassword({ userId, name }: { userId: string; name: string }) {
  const { run, loading, error } = useAction();
  const [given, setGiven] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    if (!window.confirm(`${name} uchun yangi vaqtincha parol yaratilsinmi? Eski parol ishlamay qoladi va u barcha qurilmalardan chiqib ketadi.`)) return;
    setCopied(false);
    void run(`/api/admin/users/${userId}/password`, {}, (data) => setGiven({ email: data.email, password: data.password }));
  };
  const copy = async () => {
    if (!given) return;
    try {
      await navigator.clipboard.writeText(given.password);
      setCopied(true);
    } catch {
      /* the password is on the screen: it can be selected by hand */
    }
  };

  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      {!given && (
        <Button variant="secondary" loading={loading} onClick={reset}>
          Parolni tiklash
        </Button>
      )}
      {given && (
        <Alert variant="success">
          <p className="font-bold">Yangi vaqtincha parol tayyor</p>
          <p className="mt-1 text-sm">{given.email}</p>
          <p className="mt-2 select-all break-all rounded-ctl border border-line bg-surface px-3 py-2 font-mono text-lg font-bold" data-testid="temp-password">
            {given.password}
          </p>
          <p className="mt-2 text-sm">
            Bu parol faqat hozir koʻrsatiladi, sahifani yangilasangiz yoʻqoladi. Uni foydalanuvchiga yuboring va kirgach Sozlamalar sahifasida oʻzgartirishini ayting.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button size="sm" onClick={copy}>
              {copied ? "Nusxalandi" : "Nusxalash"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setGiven(null)}>
              Yopish
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}
