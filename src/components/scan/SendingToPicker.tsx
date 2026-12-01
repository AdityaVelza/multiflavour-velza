"use client";

// "Sending to" picker (design doc 7.2): the partners this user may dispatch to. The choice is remembered on this
// device until it is changed.

import type { MyPartner } from "@/lib/api/scan";
import { Select } from "@/components/ui";

interface Props {
  partners: MyPartner[] | null;
  value: string;
  onChange: (id: string) => void;
  label: string;
  placeholder: string;
  hint: string;
  loadingText: string;
  emptyText: string;
  /** Shown (role="alert") when a scan needs a destination and none is chosen. */
  error?: string | null;
}

export const SENDING_TO_ID = "sending-to";

export function SendingToPicker({ partners, value, onChange, label, placeholder, hint, loadingText, emptyText, error }: Props) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="sending-to" className="block text-[0.8125rem] font-semibold text-foreground-2">
        {label}
      </label>
      <Select
        id="sending-to"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={!partners || partners.length === 0}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "sending-to-error" : "sending-to-hint"}
        className="min-h-12 text-base"
      >
        <option value="">{partners ? (partners.length ? placeholder : emptyText) : loadingText}</option>
        {partners?.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.partnerCode})
          </option>
        ))}
      </Select>
      {error ? (
        <p id="sending-to-error" role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : (
        <p id="sending-to-hint" className="text-[0.8125rem] text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
