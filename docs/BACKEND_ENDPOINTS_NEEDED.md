# Backend endpoints the new screens need

> Start with [NEW_FLOW_BACKEND_HANDOFF.md](NEW_FLOW_BACKEND_HANDOFF.md): the whole flow, what is built, and the
> backend, database and DevOps work in one place.

**For:** Kailash (backend), from the frontend work on branch `multi-flavor-aditya`, 1 Dec 2026.

The schema v12 screens (Distributor/Retailer scan screen, HQ screens, sign-up supplier lookup) are built
and tested, but only against in-memory mocks. With `NEXT_PUBLIC_SCAN_MOCK=1` every call below goes to
the mock. Without it they call these endpoints, which do **not** exist yet in `src/app/api/`, so the
screens show "not found" errors. Do not deploy these screens with the mock off until the endpoints exist.

The request and response shapes are the TypeScript types in the client files, so build to those.
The mocks show the expected behaviour: `src/lib/api/scanMock.ts` and `src/lib/api/hqMock.ts`.

## Scan screen (Distributor, Retailer): `src/lib/api/scan.ts`

| Method | Path | Body / query | Response type | Screen |
|---|---|---|---|---|
| POST | `/api/scan` | `ScanRequest` (scan.ts:17) | `ScanResponse` (scan.ts:40) | `/scan`: first scan receives, next scan dispatches to the chosen partner |
| POST | `/api/scan/undo` | `{ clientScanId }` | `{ ok, message }` | Undo after a double scan |
| GET | `/api/shipments?open=1` | none | `OpenShipment[]` or `{ shipments: OpenShipment[] }` (scan.ts:63) | "Arriving shipments" panel |
| POST | `/api/shipments/{id}/short` | `ShortRequest` (scan.ts:73) | `{ ok, message? }` | "Mark as short" |

Already exists and is reused: `GET /api/dispatch` (`destinations`) for the "Sending to" picker.

## HQ screens: `src/lib/api/hq.ts`

Lists are wrapped as `{ items: [...] }`.

| Method | Path | Body / query | Response type | Screen |
|---|---|---|---|---|
| GET | `/api/hq/quarantine` | none | `{ items: QuarantineItem[] }` (hq.ts:22) | `/hq/quarantine` |
| POST | `/api/hq/quarantine/{code}/release` | `{}` | any 2xx | Release |
| POST | `/api/hq/quarantine/{code}/write-off` | `{}` | any 2xx | Write off (after confirm) |
| GET | `/api/hq/scan-alerts?reason=` | `reason` optional, `ScanAlertReason` (hq.ts:41) | `{ items: ScanAlert[] }` (hq.ts:43) | `/hq/scan-alerts` |
| GET | `/api/hq/shipments?open=1` | none | `{ items: HqShipment[] }` (hq.ts:52) | `/hq/shipments` |
| GET | `/api/hq/short-reports` | none | `{ items: ShortReport[] }` (hq.ts:61) | `/hq/shipments` |
| GET | `/api/hq/unaccounted` | none | `{ items: UnaccountedRow[] }` (hq.ts:72) | `/hq/unaccounted` |
| GET | `/api/hq/territories` | none | `Territories` (hq.ts:95) | `/hq/territories` |
| PUT | `/api/hq/territories/ss/{id}` | `{ states: string[] }` | any 2xx | Save SS states |
| PUT | `/api/hq/territories/db/{id}` | `{ areas: string[] }` | any 2xx | Save DB areas |

## Sign-up: `src/lib/api/partners.ts`

| Method | Path | Query | Response type | Screen |
|---|---|---|---|---|
| GET | `/api/partners/supplier` | `state`, `pincode`, `type` (`DB` or `RETAILER`) | `SupplierLookup` (partners.ts:20): `{ supplier: Supplier \| null }` | `/signup` "Supplied by" box |

If this call fails, the sign-up form shows an error state in the "Supplied by" box rather than breaking.

## How it was checked

- `npx playwright test`: 37 of 37 passed, with the mock on.
- Every menu page for all 8 sample roles opened in the browser with no console errors and no failed
  requests, with the mock on.
- With the mock off, `POST /api/scan` returns 404, as expected.
