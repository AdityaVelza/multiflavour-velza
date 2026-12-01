import { handler, jsonBody, userIdOf } from "@/lib/api";
import { addBatchPlan, deleteBatchPlan, listBatchPlans } from "@/lib/services/batchPlans";
import { badRequest } from "@/lib/services/common";

// Admin → Batch code pools: batches Velza Admin enters by hand for each plant.
// (The old random pool's listPools / issuePoolCodes stay in services/admin for scripts and tests.)
export const GET = handler((req) => listBatchPlans(userIdOf(req)));
export const POST = handler(async (req) => addBatchPlan(userIdOf(req), await jsonBody(req)));
export const DELETE = handler(async (req) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) throw badRequest("BAD_REQUEST", "id is required");
  return deleteBatchPlan(userIdOf(req), id);
});
