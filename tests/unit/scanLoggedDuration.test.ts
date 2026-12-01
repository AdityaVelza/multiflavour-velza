import { describe, expect, it } from "vitest";
import { loggedDuration } from "@/components/ScanLoggedFlash";

// How long the "Logged" popup stays up follows the pace of scanning.
describe("loggedDuration", () => {
  it("a single (first) scan shows for 1.2 s", () => {
    expect(loggedDuration(null)).toBe(1200);
  });

  it("slow scanning keeps the full 1.2 s", () => {
    expect(loggedDuration(5000)).toBe(1200);
    expect(loggedDuration(1600)).toBe(1200);
  });

  it("back-to-back scans shorten it to 3/4 of the gap", () => {
    expect(loggedDuration(1000)).toBe(750);
    expect(loggedDuration(800)).toBe(600);
  });

  it("never shorter than 0.45 s, even for a scanner gun", () => {
    expect(loggedDuration(300)).toBe(450);
    expect(loggedDuration(50)).toBe(450);
  });
});
