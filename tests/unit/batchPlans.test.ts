// Batches Velza Admin enters by hand (Admin → Batch code pools) and the operator prints on a new print order.
// Runs on the JSON file store and on PostgreSQL (embedded), like every tests/unit file.

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BatchPlan, Device, Partner } from "@/lib/core/types";
import { closeStores, getStore, storeKind } from "@/lib/store";
import { deleteEntity } from "@/lib/services/admin";
import { addBatchPlan, availableBatchPlans, deleteBatchPlan, listBatchPlans } from "@/lib/services/batchPlans";
import { createPrintOrder } from "@/lib/services/printOrders";
import { buildSampleSeed } from "../fixtures/sampleNetwork";

const isJson = storeKind() === "json";
const store = () => getStore();
const ADMIN = "AD0001";
const OTHER_PLANT = "MF0009";
let dir: string;
let operator: string;
let plant: string;
let device: Device;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const MFG = day(-10);
const EXP = `${String(Number(MFG.slice(0, 4)) + 1)}${MFG.slice(4)}`;
const add = (body: object) => addBatchPlan(ADMIN, { manufacturerId: plant, flavour: "OR", mfgDate: MFG, expiryDate: EXP, ...body });
const order = (batches: object[], idempotencyKey: string = crypto.randomUUID()) => createPrintOrder(operator, { deviceId: device.id, idempotencyKey, batches });
let n = 0;
/** A fresh 6-character batch no for each call. */
const freshCode = () => `ZQ${String(++n).padStart(4, "0")}`;

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "velza-batchplans-"));
  process.env.VELZA_DB_PATH = path.join(dir, "db.json");
  if (!isJson) process.env.PGLITE_DIR = path.join(dir, "pg");
  await store().reset(buildSampleSeed());
  operator = (await store().users.list({ role: "OPERATOR" }))[0].id;
  plant = (await store().users.get(operator))!.partnerId!;
  device = (await store().devices.list({ manufacturerId: plant }))[0];
  const mine = (await store().partners.get(plant))!;
  const other: Partner = { ...mine, id: OTHER_PLANT, name: "Second plant", parentId: null, approval: null };
  await store().partners.create(other);
}, 120_000);

afterAll(async () => {
  await closeStores();
  delete process.env.VELZA_DB_PATH;
  delete process.env.PGLITE_DIR;
  await fs.rm(dir, { recursive: true, force: true });
});

describe("Admin enters batches", () => {
  it("normalises the batch no and lists it under its plant", async () => {
    const p = await add({ code: " dh 349a " });
    expect(p).toMatchObject({ code: "DH349A", flavour: "OR", mfgDate: MFG, expiryDate: EXP, manufacturerId: plant, status: "AVAILABLE", usedAt: null, printOrderId: null });
    const list = await listBatchPlans(ADMIN);
    const card = list.plants.find((x) => x.manufacturer.id === plant)!;
    expect(card.plans.map((x) => x.id)).toContain(p.id);
    expect(card.available).toBeGreaterThanOrEqual(1);
    expect(list.flavours.map((f) => f.code)).toContain("OR");
  });

  it("one batch no may have several flavours, each once", async () => {
    await expect(add({ code: "DH349A", flavour: "GA" })).resolves.toMatchObject({ code: "DH349A", flavour: "GA" });
    await expect(add({ code: "DH349A", flavour: "OR" })).rejects.toMatchObject({ status: 409, code: "DUPLICATE" });
  });

  it("a batch no belongs to one plant", async () => {
    await expect(addBatchPlan(ADMIN, { manufacturerId: OTHER_PLANT, code: "DH349A", flavour: "MN", mfgDate: MFG, expiryDate: EXP })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("another plant"),
    });
  });

  it("validates the batch no, plant, flavour and dates", async () => {
    await expect(add({ code: "DH34" })).rejects.toMatchObject({ name: "ZodError" });
    await expect(add({ code: "DH34-9" })).rejects.toMatchObject({ name: "ZodError" });
    await expect(add({ code: freshCode(), manufacturerId: "DB0001" })).rejects.toMatchObject({ code: "BAD_PARTNER" });
    await expect(add({ code: freshCode(), manufacturerId: "MF9999" })).rejects.toMatchObject({ code: "BAD_PARTNER" });
    await expect(add({ code: freshCode(), flavour: "XX" })).rejects.toMatchObject({ code: "BAD_FLAVOUR" });
    await expect(add({ code: freshCode(), mfgDate: "2026-02-30" })).rejects.toMatchObject({ name: "ZodError" });
    await expect(add({ code: freshCode(), expiryDate: MFG })).rejects.toMatchObject({ code: "BAD_DATES" });
    await expect(add({ code: freshCode(), expiryDate: `${String(Number(MFG.slice(0, 4)) + 6)}${MFG.slice(4)}` })).rejects.toMatchObject({ code: "BAD_DATES" });
    await expect(add({ code: freshCode(), mfgDate: day(3), expiryDate: day(400) })).rejects.toMatchObject({ code: "BAD_DATES", message: expect.stringContaining("future") });
  });

  it("only Admin lists, adds and removes", async () => {
    await expect(listBatchPlans(operator)).rejects.toMatchObject({ status: 403 });
    await expect(addBatchPlan(operator, { manufacturerId: plant, code: freshCode(), flavour: "OR", mfgDate: MFG, expiryDate: EXP })).rejects.toMatchObject({ status: 403 });
    const p = await add({ code: freshCode() });
    await expect(deleteBatchPlan(operator, p.id)).rejects.toMatchObject({ status: 403 });
    await expect(deleteBatchPlan(ADMIN, p.id)).resolves.toEqual({ deleted: p.id });
    await expect(deleteBatchPlan(ADMIN, p.id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a batch no still reserved on the old random pool", async () => {
    const reserved = (await store().batchCodePool.list({ deviceId: device.id, status: "RESERVED" }))[0];
    if (!reserved) return; // the sample network has no old pool codes
    await expect(add({ code: reserved.code })).rejects.toMatchObject({ status: 409, message: expect.stringContaining("random code pool") });
  });
});

describe("the operator prints Admin's batches", () => {
  let mineA: BatchPlan;
  let mineB: BatchPlan;
  let theirs: BatchPlan;

  beforeAll(async () => {
    const code = freshCode();
    mineA = await add({ code, flavour: "OR", mfgDate: day(-20), expiryDate: day(300) });
    mineB = await add({ code, flavour: "GA", mfgDate: day(-5), expiryDate: day(200) });
    theirs = await addBatchPlan(ADMIN, { manufacturerId: OTHER_PLANT, code: freshCode(), flavour: "OR", mfgDate: MFG, expiryDate: EXP });
  });

  it("sees only its own plant's available batches, oldest first", async () => {
    const { plans } = await availableBatchPlans(operator);
    const ids = plans.map((p) => p.id);
    expect(ids).toContain(mineA.id);
    expect(ids).not.toContain(theirs.id);
    expect(plans.every((p) => p.manufacturerId === plant && p.status === "AVAILABLE")).toBe(true);
    expect(ids.indexOf(mineA.id)).toBeLessThan(ids.indexOf(mineB.id));
    await expect(availableBatchPlans(ADMIN)).rejects.toMatchObject({ status: 403 });
  });

  it("refuses another plant's batch, the same batch twice and a mixed request", async () => {
    await expect(order([{ batchPlanId: theirs.id, cases: 1, trays: 0 }])).rejects.toMatchObject({ code: "BATCH_PLAN_UNKNOWN" });
    await expect(order([{ batchPlanId: "nope", cases: 1, trays: 0 }])).rejects.toMatchObject({ code: "BATCH_PLAN_UNKNOWN" });
    await expect(order([{ batchPlanId: mineA.id, cases: 1, trays: 0 }, { batchPlanId: mineA.id, cases: 1, trays: 0 }])).rejects.toMatchObject({ code: "BATCH_PLAN_TWICE" });
    await expect(order([{ batchPlanId: mineA.id, cases: 1, trays: 0 }, { flavour: "OR", mfgDate: MFG, expiryDate: EXP, cases: 1, trays: 0 }])).rejects.toMatchObject({ code: "BATCH_PLAN_REQUIRED" });
  });

  it("previews with Admin's batch no", async () => {
    const r = await createPrintOrder(operator, { deviceId: device.id, preview: true, batches: [{ batchPlanId: mineA.id, cases: 1, trays: 0 }] });
    if (!r.preview) throw new Error("expected a preview");
    expect(r.plan.ok).toBe(true);
    expect(r.plan.batches[0].batchCode).toBe(mineA.code);
  });

  it("prints two flavours under one batch no with Admin's dates, then each batch is USED; a retry replays", async () => {
    const poolBefore = await store().batchCodePool.list({ deviceId: device.id });
    const key = crypto.randomUUID();
    // The client's flavour and dates are ignored: Admin's entry wins.
    const batches = [
      { batchPlanId: mineA.id, flavour: "MN", mfgDate: "2020-01-01", expiryDate: "2021-01-01", cases: 1, trays: 1 },
      { batchPlanId: mineB.id, cases: 0, trays: 2 },
    ];
    const r = await order(batches, key);
    if (r.preview) throw new Error("expected an order");
    expect(r.replayed).toBe(false);
    expect(r.printOrder.batchCodes).toEqual([mineA.code, mineB.code]);
    const rows = await store().batches.list({ code: mineA.code });
    expect(rows.find((b) => b.flavour === "OR")).toMatchObject({ mfgDate: mineA.mfgDate, expiryDate: mineA.expiryDate, printOrderId: key });
    expect(rows.find((b) => b.flavour === "GA")).toMatchObject({ mfgDate: mineB.mfgDate, expiryDate: mineB.expiryDate, printOrderId: key });
    expect(rows.some((b) => b.flavour === "MN")).toBe(false);
    for (const id of [mineA.id, mineB.id]) expect(await store().batchPlans.get(id)).toMatchObject({ status: "USED", printOrderId: key, usedAt: expect.any(String) });
    // The old random pool is neither used nor topped up.
    expect(await store().batchCodePool.list({ deviceId: device.id })).toEqual(poolBefore);

    // Same key and body after the plans became USED: the saved order is replayed.
    const again = await order(batches, key);
    if (again.preview) throw new Error("expected an order");
    expect(again).toMatchObject({ replayed: true, printOrder: { id: key } });
    // Same key, other body: 409.
    await expect(order([{ batchPlanId: mineA.id, cases: 2, trays: 1 }, { batchPlanId: mineB.id, cases: 0, trays: 2 }], key)).rejects.toMatchObject({ status: 409 });
  });

  it("a printed batch can't be printed again, removed or entered again", async () => {
    await expect(order([{ batchPlanId: mineA.id, cases: 1, trays: 0 }])).rejects.toMatchObject({ code: "BATCH_PLAN_USED" });
    await expect(deleteBatchPlan(ADMIN, mineA.id)).rejects.toMatchObject({ code: "BATCH_PLAN_USED" });
    await expect(add({ code: mineA.code, flavour: "OR" })).rejects.toMatchObject({ status: 409, code: "DUPLICATE" });
    const card = (await listBatchPlans(ADMIN)).plants.find((x) => x.manufacturer.id === plant)!;
    expect(card.used).toBeGreaterThanOrEqual(2);
  });

  it("the old random-pool path still works without batchPlanId", async () => {
    const reserved = await store().batchCodePool.list({ deviceId: device.id, status: "RESERVED" });
    if (!reserved.length) return; // nothing reserved on this device in the sample network
    const r = await order([{ flavour: "OR", mfgDate: MFG, expiryDate: EXP, cases: 1, trays: 0 }]);
    if (r.preview) throw new Error("expected an order");
    expect(reserved.map((p) => p.code)).toContain(r.printOrder.batchCodes[0]);
  });
});

describe("Admin can't delete what batches still use", () => {
  it("a plant with batches entered for it", async () => {
    await expect(deleteEntity(ADMIN, "partners", OTHER_PLANT)).rejects.toMatchObject({ code: "IN_USE", message: expect.stringContaining("Batch code pools") });
  });

  it("a flavour with unprinted batches", async () => {
    await store().flavours.create({ id: crypto.randomUUID(), code: "ZZ", name: "Test flavour", active: true });
    const p = await add({ code: freshCode(), flavour: "ZZ" });
    const zz = (await store().flavours.findOne({ code: "ZZ" }))!;
    await expect(deleteEntity(ADMIN, "flavours", zz.id)).rejects.toMatchObject({ code: "IN_USE", message: expect.stringContaining("unprinted") });
    await deleteBatchPlan(ADMIN, p.id);
    await expect(deleteEntity(ADMIN, "flavours", zz.id)).resolves.toMatchObject({ ok: true });
  });
});
