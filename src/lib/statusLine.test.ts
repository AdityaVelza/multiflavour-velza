import { describe, expect, it } from "vitest";
import { buildStatusLine, formatIstDateTime, formatIstTime, statusLineFromChain } from "./statusLine";

// Worked example from the design doc (section 4.2), in UTC: day 1 = 1 Dec 2026.
const SS_IN = "2026-12-01T07:00:00Z"; // 12:30 PM IST
const SS_OUT = "2026-12-01T09:40:00Z"; // 3:10 PM IST
const DB_IN = "2026-12-02T05:30:00Z"; // 11:00 AM IST, day 2
const DAY1 = new Date("2026-12-01T10:00:00Z");
const DAY2 = new Date("2026-12-02T06:00:00Z");

describe("IST formatting", () => {
  it("uses IST and a 12-hour clock", () => {
    expect(formatIstTime(SS_IN)).toBe("12:30 PM");
    expect(formatIstTime(SS_OUT)).toBe("3:10 PM");
    expect(formatIstTime("2026-12-01T20:00:00Z")).toBe("1:30 AM"); // next day in IST
    expect(formatIstDateTime(DB_IN)).toBe("2 Dec 2026, 11:00 AM");
  });
  it("returns empty text for a bad date", () => {
    expect(formatIstTime("nope")).toBe("");
  });
});

describe("buildStatusLine", () => {
  it("prefers the server line", () => {
    expect(buildStatusLine({ statusLine: "  From server  ", current: { stage: "SS", inAt: SS_IN } })).toBe("From server");
  });

  it("At <stage> – <name>, since <time> (same day: time only)", () => {
    expect(buildStatusLine({ current: { stage: "SS", name: "Mumbai", inAt: SS_IN } }, { now: DAY1 })).toBe("At SS – Mumbai, since 12:30 PM");
  });

  it("At … since <date time> on a later day", () => {
    expect(buildStatusLine({ current: { stage: "SS", name: "Mumbai", inAt: SS_IN } }, { now: DAY2 })).toBe("At SS – Mumbai, since 1 Dec 2026, 12:30 PM");
  });

  it("Sent – in transit to <next>", () => {
    expect(buildStatusLine({ current: { stage: "SS", inAt: SS_IN, outAt: SS_OUT }, next: { stage: "DB", name: "DB-A" } })).toBe("Sent – in transit to DB-A");
    expect(buildStatusLine({ current: { stage: "Customs", sent: true }, next: { stage: "SS" } })).toBe("Sent – in transit to SS");
    expect(buildStatusLine({ current: { stage: "SS", outAt: SS_OUT } })).toBe("Sent – in transit");
  });

  it("Delivered to <next>, <date time>", () => {
    expect(buildStatusLine({ current: { stage: "SS", inAt: SS_IN, outAt: SS_OUT }, next: { stage: "DB", name: "DB-A", inAt: DB_IN } })).toBe(
      "Delivered to DB-A, 2 Dec 2026, 11:00 AM",
    );
  });

  it("Receiving from <prev>", () => {
    expect(buildStatusLine({ current: { stage: "DB", name: "DB-A", partnerAssigned: true }, prev: { stage: "SS" } })).toBe("Receiving from SS");
  });

  it("<stage> – direct", () => {
    expect(buildStatusLine({ current: { stage: "DB" }, direct: true })).toBe("DB – direct");
  });

  it("nothing to say before the item reaches the stage", () => {
    expect(buildStatusLine({ current: { stage: "DB" } })).toBeNull();
  });
});

describe("statusLineFromChain", () => {
  const ss = { name: "Mumbai SS", tierLabel: "Super Stockist", receivedAt: SS_IN, onTheWay: false };
  it("held: At <tier> – <name>", () => {
    expect(statusLineFromChain([ss], null, { now: DAY1 })).toBe("At Super Stockist – Mumbai SS, since 12:30 PM");
  });
  it("on the way: Sent – in transit to <name>", () => {
    expect(statusLineFromChain([ss, { name: "DB-A", tierLabel: "Distributor", receivedAt: null, onTheWay: true }])).toBe("Sent – in transit to DB-A");
  });
  it("server line wins; empty chain → null", () => {
    expect(statusLineFromChain([ss], "Server says")).toBe("Server says");
    expect(statusLineFromChain([])).toBeNull();
  });
});
