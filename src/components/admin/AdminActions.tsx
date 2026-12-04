"use client";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useAction } from "@/components/orders/useAction";

export function ProviderActions({ id, status, links = [] }: { id: string; status: string; links?: string[] }) {
  const { run, loading, error } = useAction();
  const act = (action: string, extra?: { acceptLinks: true }) => run(`/api/admin/providers/${id}`, { method: "PATCH", json: { action, ...extra } });
  const approve = () => {
    if (!links.length) return void act("approve");
    const warning = `Diqqat: portfolioda aloqa havolasi bor:\n${links.join("\n")}\n\nTasdiqlasangiz, mijozlar uni koʻradi va ijodkorga toʻgʻridan-toʻgʻri yozishi mumkin. Baribir tasdiqlansinmi?`;
    if (window.confirm(warning)) void act("approve", { acceptLinks: true });
  };
  return (
    <div className="space-y-3">
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {status === "PENDING_REVIEW" && (
          <>
            <Button loading={loading} onClick={approve}>Tasdiqlash</Button>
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

type Given = { email: string; password: string };

/** A temporary password, shown ONCE for the admin to pass on. Nothing is kept after a reload. */
function TempPassword({ title, hint, given, onClose }: { title: string; hint: string; given: Given; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(given.password);
      setCopied(true);
    } catch {
      /* the password is on the screen: it can be selected by hand */
    }
  };
  return (
    <Alert variant="success">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm">{given.email}</p>
      <p className="mt-2 select-all break-all rounded-ctl border border-line bg-surface px-3 py-2 font-mono text-lg font-bold" data-testid="temp-password">
        {given.password}
      </p>
      <p className="mt-2 text-sm">{hint}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button size="sm" onClick={copy}>
          {copied ? "Nusxalandi" : "Nusxalash"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Yopish
        </Button>
      </div>
    </Alert>
  );
}

/**
 * "Parolni tiklash": makes a temporary password for a client or a creator who forgot theirs and shows it ONCE, here, for the
 * admin to pass on. Nothing is kept on this page after a reload, and the server stores only a hash.
 */
export function ResetPassword({ userId, name }: { userId: string; name: string }) {
  const { run, loading, error } = useAction();
  const [given, setGiven] = useState<Given | null>(null);

  const reset = () => {
    if (!window.confirm(`${name} uchun yangi vaqtincha parol yaratilsinmi? Eski parol ishlamay qoladi va u barcha qurilmalardan chiqib ketadi.`)) return;
    void run(`/api/admin/users/${userId}/password`, {}, (data) => setGiven({ email: data.email, password: data.password }));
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
        <TempPassword
          title="Yangi vaqtincha parol tayyor"
          hint="Bu parol faqat hozir koʻrsatiladi, sahifani yangilasangiz yoʻqoladi. Uni foydalanuvchiga yuboring va kirgach Sozlamalar sahifasida oʻzgartirishini ayting."
          given={given}
          onClose={() => setGiven(null)}
        />
      )}
    </div>
  );
}

/** The owner's form for a new admin account (the server refuses anyone else). */
export function AddAdmin() {
  const { run, loading, error, fe } = useAction();
  const [given, setGiven] = useState<Given | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    void run("/api/admin/admins", { json: Object.fromEntries(new FormData(form)) }, (data) => {
      setGiven({ email: data.email, password: data.password });
      form.reset();
    });
  };

  return (
    <div className="space-y-4">
      {error && <Alert variant="error">{error}</Alert>}
      {given && (
        <TempPassword
          key={given.password}
          title="Admin hisobi yaratildi"
          hint="Parol faqat hozir koʻrsatiladi. Uni yangi adminga yuboring: u /login?role=admin sahifasidan kiradi va Sozlamalarda parolni oʻzgartiradi."
          given={given}
          onClose={() => setGiven(null)}
        />
      )}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Ism-familiya" name="name" autoComplete="off" required minLength={2} maxLength={80} error={fe("name")} />
        <Field label="Yangi adminning emaili" name="email" type="email" autoComplete="off" required maxLength={200} error={fe("email")} />
        <Field label="Sizning parolingiz" name="currentPassword" type="password" autoComplete="current-password" required maxLength={200} error={fe("currentPassword")} />
        <Button type="submit" loading={loading}>
          Admin qoʻshish
        </Button>
      </form>
    </div>
  );
}
