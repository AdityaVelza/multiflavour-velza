// Status lines shown for an item at each stage (design: docs/STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md section 4).
// Placeholders are filled by `fmt` / `translator` from ./index.

import type { Messages } from "./index";

export type StatusKey = "atStage" | "inTransit" | "inTransitUnknown" | "delivered" | "receiving" | "direct" | "dateTime";

export const STATUS_MESSAGES: Messages<StatusKey> = {
  en: {
    atStage: "At {stage} – {name}, since {time}",
    inTransit: "Sent – in transit to {name}",
    inTransitUnknown: "Sent – in transit",
    delivered: "Delivered to {name}, {when}",
    receiving: "Receiving from {name}",
    direct: "{stage} – direct",
    dateTime: "{date}, {time}",
  },
};
