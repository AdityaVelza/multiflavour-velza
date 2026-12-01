// Batches Velza Admin enters by hand for a plant (Admin → Batch code pools): batch no, flavour, manufacture and
// expiry date. The plant's operator chooses them on a new print order; each one is printed once under Admin's
// batch no (flavour and dates always come from Admin's entry) and then becomes USED.

import { z } from "zod";
import { MAX_SHELF_LIFE_YEARS } from "@/lib/core/printOrder";
import type { BatchPlan } from "@/lib/core/types";
import { getStore, type StoreTx } from "@/lib/store";
import { badRequest, loadActor, notFound, nowIso, requireAction, requirePartner, ServiceError } from "./common";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const addYears = (iso: string, years: number) => `${String(Number(iso.slice(0, 4)) + years).padStart(4, "0")}${iso.slice(4)}`;
/** Today in India (YYYY-MM-DD). */
const todayIst = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowIso()));

/** Adds of batch plans run one after another, so two plants can't take the same batch no at once. */
const ADD_LOCK = "velza:batch-plans";

export const batchPlanSchema = z.object({
  manufacturerId: z.string().min(1, "Choose the plant"),
  code: z
    .string()
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{6}$/, "Batch no is 6 letters or digits, for example DH3493")),
  flavour: z.string().min(1, "Choose a flavour"),
  mfgDate: z.string().refine(validDate, "Manufacture date is missing or invalid"),
  expiryDate: z.string().refine(validDate, "Expiry date is missing or invalid"),
});

const newestFirst = (a: BatchPlan, b: BatchPlan) => b.createdAt.localeCompare(a.createdAt);

/** Admin: every plant with its batches (newest first) and the active flavours for the form. */
export async function listBatchPlans(userId: string | null) {
  const store = getStore();
  const actor = await loadActor(store, userId);
  requireAction(actor, "admin");
  const [partners, plans, flavours] = await Promise.all([store.partners.list({ type: "MANUFACTURER" }), store.batchPlans.list(), store.flavours.list()]);
  return {
    flavours: flavours.filter((f) => f.active).map((f) => ({ code: f.code, name: f.name })),
    plants: partners.map((p) => {
      const mine = plans.filter((b) => b.manufacturerId === p.id).sort(newestFirst);
      return {
        manufacturer: { id: p.id, name: p.name, active: p.active },
        available: mine.filter((b) => b.status === "AVAILABLE").length,
        used: mine.filter((b) => b.status === "USED").length,
        plans: mine,
      };
    }),
  };
}

export async function addBatchPlan(userId: string | null, body: unknown) {
  const input = batchPlanSchema.parse(body);
  return getStore().transaction(
    async (tx) => {
      const actor = await loadActor(tx, userId);
      requireAction(actor, "admin");
      const plant = await tx.partners.get(input.manufacturerId);
      if (!plant || plant.type !== "MANUFACTURER") throw badRequest("BAD_PARTNER", "Choose a manufacturer (plant)");
      if (!plant.active) throw badRequest("BAD_PARTNER", `${plant.name} is inactive`);
      const flavour = await tx.flavours.findOne({ code: input.flavour });
      if (!flavour?.active) throw badRequest("BAD_FLAVOUR", "Choose an active flavour");
      if (input.mfgDate > todayIst()) throw badRequest("BAD_DATES", "Manufacture date can't be in the future");
      if (input.expiryDate <= input.mfgDate) throw badRequest("BAD_DATES", "Expiry date must be after the manufacture date");
      if (input.expiryDate > addYears(input.mfgDate, MAX_SHELF_LIFE_YEARS)) {
        throw badRequest("BAD_DATES", `Expiry date is more than ${MAX_SHELF_LIFE_YEARS} years after manufacture — check the year`);
      }
      await assertCodeFree(tx, input.code, input.flavour, plant.id);
      const row: BatchPlan = {
        id: crypto.randomUUID(),
        code: input.code,
        flavour: input.flavour,
        mfgDate: input.mfgDate,
        expiryDate: input.expiryDate,
        manufacturerId: plant.id,
        status: "AVAILABLE",
        createdAt: nowIso(),
        createdBy: actor.user.id,
        usedAt: null,
        printOrderId: null,
      };
      try {
        return await tx.batchPlans.create(row);
      } catch (e) {
        if ((e as { code?: string }).code === "23505") throw duplicate(input.code, input.flavour);
        throw e;
      }
    },
    { lockKey: ADD_LOCK },
  );
}

const duplicate = (code: string, flavour: string) => new ServiceError(409, "DUPLICATE", `Batch ${code} with flavour ${flavour} is already entered`);

/** A batch no once per flavour, for one plant only, and never one still reserved on the old random pool. */
async function assertCodeFree(tx: StoreTx, code: string, flavour: string, manufacturerId: string) {
  // One after another: inside a transaction every query shares one connection.
  const plans = await tx.batchPlans.list({ code });
  const batches = await tx.batches.list({ code });
  const pool = await tx.batchCodePool.list({ code });
  if (plans.some((p) => p.flavour === flavour) || batches.some((b) => b.flavour === flavour)) throw duplicate(code, flavour);
  if ([...plans, ...batches].some((b) => b.manufacturerId !== manufacturerId)) {
    throw new ServiceError(409, "DUPLICATE", `Batch no ${code} is already used by another plant`);
  }
  if (pool.some((p) => p.status === "RESERVED")) throw new ServiceError(409, "DUPLICATE", `Batch no ${code} is reserved on a device's old random code pool`);
}

export async function deleteBatchPlan(userId: string | null, id: string) {
  return getStore().transaction(async (tx) => {
    const actor = await loadActor(tx, userId);
    requireAction(actor, "admin");
    const plan = await tx.batchPlans.get(id);
    if (!plan) throw notFound("Batch not found");
    if (plan.status !== "AVAILABLE") throw badRequest("BATCH_PLAN_USED", `Batch ${plan.code} has been printed and can't be removed`);
    await tx.batchPlans.delete(id);
    return { deleted: id };
  });
}

/** Operator: the own plant's batches still to print, oldest first. */
export async function availableBatchPlans(userId: string | null) {
  const store = getStore();
  const actor = await loadActor(store, userId);
  requireAction(actor, "printOrder");
  const plant = requirePartner(actor);
  const rows = await store.batchPlans.list({ manufacturerId: plant.id, status: "AVAILABLE" });
  return { plans: rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
}

/**
 * The batches of a print order with Admin's flavour and dates, and the plans they print — or null when the request
 * names no plan (the old random-pool path). Either every batch names a plan or none does.
 */
export async function resolveBatchPlans<B extends { batchPlanId?: string; flavour: string; mfgDate: string; expiryDate: string }>(
  tx: StoreTx,
  manufacturerId: string,
  batches: B[],
): Promise<{ batches: B[]; plans: BatchPlan[] } | null> {
  const ids = batches.map((b) => b.batchPlanId).filter((id): id is string => !!id);
  if (ids.length === 0) return null;
  if (ids.length !== batches.length) throw badRequest("BATCH_PLAN_REQUIRED", "Choose a batch from Velza Admin's list for every batch");
  if (new Set(ids).size !== ids.length) throw badRequest("BATCH_PLAN_TWICE", "The same batch is chosen twice");
  const plans: BatchPlan[] = [];
  for (const id of ids) {
    const p = await tx.batchPlans.get(id);
    if (!p || p.manufacturerId !== manufacturerId) throw badRequest("BATCH_PLAN_UNKNOWN", "That batch is not on your plant's list — ask Velza Admin to add it");
    if (p.status !== "AVAILABLE") throw badRequest("BATCH_PLAN_USED", `Batch ${p.code} (${p.flavour}) is already printed — choose another, or continue it`);
    plans.push(p);
  }
  return { batches: batches.map((b, i) => ({ ...b, flavour: plans[i].flavour, mfgDate: plans[i].mfgDate, expiryDate: plans[i].expiryDate })), plans };
}
