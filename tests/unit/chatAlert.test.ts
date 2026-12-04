import { beforeEach, describe, expect, it, vi } from "vitest";

// alertOnFlag and postOrderMessage: the owner is told about EVERY message with a contact or payment sign.
// The database and Telegram are stood in for: this checks only WHEN an alert goes out and what is marked.

const calls = vi.hoisted(() => ({ create: vi.fn(), notify: vi.fn(), notifyOrder: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: { conversation: { findUnique: async () => ({ id: "conv1" }) }, message: { create: calls.create } } }));
vi.mock("@/lib/notify", () => ({ notifyChatFlagged: calls.notify }));
vi.mock("@/lib/notifications", () => ({ notifyOrder: calls.notifyOrder }));

import { alertOnFlag, postOrderMessage } from "@/lib/messaging";

beforeEach(() => {
  calls.create.mockReset();
  calls.notify.mockReset();
  calls.notify.mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("alertOnFlag", () => {
  it("sends an alert for every marked message, also the second and third of one chat", async () => {
    await alertOnFlag("conv1", ["phone", "link"]);
    await alertOnFlag("conv1", ["phone"]);
    await alertOnFlag("conv1", ["card"]);
    expect(calls.notify).toHaveBeenCalledTimes(3);
    expect(calls.notify).toHaveBeenNthCalledWith(1, { conversationId: "conv1", flags: ["phone", "link"] });
  });

  it("sends nothing for an ordinary message or a link alone", async () => {
    await alertOnFlag("conv1", []);
    await alertOnFlag("conv1", ["link"]);
    expect(calls.notify).not.toHaveBeenCalled();
  });

  it("never throws when sending the alert fails", async () => {
    calls.notify.mockRejectedValue(new Error("telegram down"));
    await expect(alertOnFlag("conv1", ["messenger"])).resolves.toBeUndefined();
  });
});

describe("postOrderMessage", () => {
  it("marks and alerts on the words a person typed into an order", async () => {
    await postOrderMessage("o1", "u1", "Nizo ochildi: tel 90 123 45 67", undefined, "dispute", "tel 90 123 45 67");
    expect(calls.create.mock.calls[0][0].data.flags).toEqual(["phone"]);
    expect(calls.notify).toHaveBeenCalledWith({ conversationId: "conv1", flags: ["phone"] });
  });

  it("never marks the site's own sentences", async () => {
    // "Oʻtkazma" is one of the payment words, and the site itself writes it.
    await postOrderMessage("o1", "admin", "Administrator toʻlovni topa olmadi. Oʻtkazmani tekshirib, qayta urinib koʻring.");
    expect(calls.create.mock.calls[0][0].data.flags).toEqual([]);
    expect(calls.notify).not.toHaveBeenCalled();
  });
});
