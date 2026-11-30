import { handler, userIdOf } from "@/lib/api";
import { availableBatchPlans } from "@/lib/services/batchPlans";

/** The operator's plant's batches entered by Velza Admin and not printed yet, oldest first. */
export const GET = handler((req) => availableBatchPlans(userIdOf(req)));
