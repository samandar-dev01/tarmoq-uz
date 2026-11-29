"use client";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useHydrated } from "@/components/ui/useHydrated";
import { useT } from "@/i18n/client";
import { useAction } from "@/components/orders/useAction";

const API = "/api/account/telegram";

/** The creator's cabinet: connect Telegram for order alerts, or disconnect it. */
export function TelegramAlerts({ connected }: { connected: boolean }) {
  const { run, loading, error, router } = useAction();
  const t = useT();
  const ready = useHydrated();
  const [link, setLink] = useState<string | null>(null);
  const waiting = !connected && link !== null;

  // Back from Telegram: ask the server again, so the card shows "connected" on its own.
  useEffect(() => {
    if (!waiting) return;
    const look = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [waiting, router]);

  return (
    <Card as="section" className="mt-4">
      <h2 className="text-lg">{t("Telegram xabarlari")}</h2>
      <p className="mt-2 text-ink-soft">
        {connected
          ? t("Telegram ulangan. Muhim voqealar haqida xabar keladi.")
          : t("Yangi buyurtma, toʻlov, tuzatish soʻrovi va boshqa muhim voqealar haqida Telegramga xabar oling.")}
      </p>
      {error && <div className="mt-3"><Alert variant="error">{error}</Alert></div>}
      {waiting && (
        <p role="status" className="mt-2 font-semibold">
          {t("Telegramni ochib, «Start» tugmasini bosing, keyin shu sahifaga qayting. Havola 15 daqiqa amal qiladi va bir marta ishlaydi.")}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {connected ? (
          <Button type="button" variant="secondary" size="sm" loading={loading} disabled={!ready} onClick={() => run(API, { method: "DELETE" }, () => setLink(null))}>
            {t("Telegramni uzish")}
          </Button>
        ) : link ? (
          // A link the person presses themselves: a window opened by script after a request is blocked on phones.
          <>
            <a href={link} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm" })}>{t("Telegramni ochish")}</a>
            <Button type="button" variant="secondary" size="sm" onClick={() => router.refresh()}>{t("Ulanganini tekshirish")}</Button>
          </>
        ) : (
          <Button type="button" size="sm" loading={loading} disabled={!ready} onClick={() => run(API, {}, (data) => setLink(data.url))}>
            {t("Telegramni ulash")}
          </Button>
        )}
      </div>
    </Card>
  );
}
