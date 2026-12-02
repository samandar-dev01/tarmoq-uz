import { beforeEach, describe, expect, it, vi } from "vitest";

// alertOnFirstFlag: the owner is told about a chat once, when its first message with a contact or payment sign arrives.
// The database and Telegram are stood in for: this checks only WHEN an alert goes out.

const calls = vi.hoisted(() => ({ count: vi.fn(), notify: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: { message: { count: calls.count } } }));
vi.mock("@/lib/notify", () => ({ notifyChatFlagged: calls.notify }));

import { alertOnFirstFlag } from "@/lib/messaging";

describe("alertOnFirstFlag", () => {
  beforeEach(() => {
    calls.count.mockReset();
    calls.notify.mockReset();
    calls.notify.mockResolvedValue(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sends one alert, with the kinds and the chat id, when no earlier message in the chat was marked", async () => {
    calls.count.mockResolvedValue(0);
    await alertOnFirstFlag("conv1", "msg1", ["phone", "link"]);
    expect(calls.notify).toHaveBeenCalledTimes(1);
    expect(calls.notify).toHaveBeenCalledWith({ conversationId: "conv1", flags: ["phone", "link"] });
    // It looks for an earlier alert-worthy message of this chat, not counting the one just sent.
    const where = calls.count.mock.calls[0][0].where;
    expect(where.conversationId).toBe("conv1");
    expect(where.id).toEqual({ not: "msg1" });
    expect(where.flags.hasSome).not.toContain("link");
  });

  it("sends nothing when an earlier message in the chat was already marked", async () => {
    calls.count.mockResolvedValue(1);
    await alertOnFirstFlag("conv1", "msg2", ["card"]);
    expect(calls.notify).not.toHaveBeenCalled();
  });

  it("sends nothing for a link alone, and does not even ask the database", async () => {
    await alertOnFirstFlag("conv1", "msg1", ["link"]);
    expect(calls.count).not.toHaveBeenCalled();
    expect(calls.notify).not.toHaveBeenCalled();
  });

  it("never throws when the database call fails, and sends nothing", async () => {
    calls.count.mockRejectedValue(new Error("connection lost"));
    await expect(alertOnFirstFlag("conv1", "msg1", ["handle"])).resolves.toBeUndefined();
    expect(calls.notify).not.toHaveBeenCalled();
  });

  it("never throws when sending the alert fails", async () => {
    calls.count.mockResolvedValue(0);
    calls.notify.mockRejectedValue(new Error("telegram down"));
    await expect(alertOnFirstFlag("conv1", "msg1", ["messenger"])).resolves.toBeUndefined();
  });
});
