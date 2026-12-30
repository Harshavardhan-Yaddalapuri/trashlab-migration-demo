/**
 * Config-driven entity screens. Each entity type declares its columns and
 * detail fields once; EntityListView/EntityDetailPanel render any config
 * without knowing which entity type they're showing. Adding a new entity
 * type (Sites, Containers, Routes, Tickets) is "write a config," not
 * "write a new screen."
 */

import type { EntityRecord } from "@/lib/api";

export interface EntityColumn {
  key: string;
  label: string;
  /** Falls back to `fields[key]` when omitted. */
  render?: (record: EntityRecord) => string;
  /** Dropped from the list on phones. */
  extra?: boolean;
  /** Shown in place of a missing value. */
  empty?: string;
}

export interface EntityConfig {
  entityType: string;
  label: string;
  singularLabel: string;
  columns: EntityColumn[];
  detailFields: EntityColumn[];
}

function field(key: string): (record: EntityRecord) => string {
  return (record) => record.fields[key] ?? "";
}

function formatCents(value: string | undefined): string {
  if (!value) return "";
  const cents = Number(value);
  if (Number.isNaN(cents)) return value;
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function mappedField(key: string): (record: EntityRecord) => string {
  return (record) => {
    const value = record.mappedFields?.[key];
    return value === undefined || value === null ? "" : String(value);
  };
}

const SERVICES: Record<string, string> = { rolloff: "Roll-off", frontload: "Front load", residential: "Residential" };
const FREQUENCIES: Record<string, string> = {
  weekly: "Weekly",
  biweekly: "Every two weeks",
  monthly: "Monthly",
  oncall: "On call",
};

export const SERVICE_OPTIONS = Object.entries(SERVICES);
export const FREQUENCY_OPTIONS = Object.entries(FREQUENCIES);

function service(record: EntityRecord): string {
  const name = SERVICES[mappedField("lineOfBusiness")(record)];
  const size = mappedField("sizeYards")(record);
  return name ? `${name}${size ? `, ${size} yd` : ""}` : "";
}

/** "+13135550110" to "(313) 555-0110". Anything else is shown as it came. */
function phone(record: EntityRecord): string {
  const raw = record.fields.phone ?? "";
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(raw);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : raw;
}

const rate = (r: EntityRecord) => formatCents(r.fields.rateCents);

/** `extra` columns drop out on phones; the detail panel still has them. */
export const CUSTOMER_CONFIG: EntityConfig = {
  entityType: "customer",
  label: "Customers",
  singularLabel: "Customer",
  columns: [
    { key: "name", label: "Name", render: field("name") },
    { key: "phone", label: "Phone", render: phone },
    { key: "address", label: "Address", render: field("address"), extra: true },
    { key: "city", label: "City", render: field("city"), extra: true },
  ],
  detailFields: [
    { key: "phone", label: "Phone", render: phone },
    { key: "address", label: "Address", render: field("address") },
    { key: "city", label: "City", render: field("city") },
    { key: "state", label: "State", render: field("state") },
    { key: "zip", label: "Zip", render: field("zip") },
  ],
};

export const AGREEMENT_CONFIG: EntityConfig = {
  entityType: "agreement",
  label: "Agreements",
  singularLabel: "Agreement",
  columns: [
    { key: "name", label: "Agreement for", render: field("name") },
    { key: "serviceCode", label: "Old code", render: field("serviceCode"), extra: true },
    { key: "service", label: "Service", render: service, empty: "Not known yet" },
    { key: "rateCents", label: "Rate", render: rate, extra: true },
  ],
  detailFields: [
    { key: "serviceCode", label: "Old code", render: field("serviceCode") },
    { key: "service", label: "Service", render: service },
    { key: "frequency", label: "Pickup", render: (r) => FREQUENCIES[mappedField("frequency")(r)] ?? "" },
    { key: "rateCents", label: "Rate", render: rate },
    { key: "startDate", label: "Started", render: field("startDate") },
  ],
};

export const ENTITY_CONFIGS: EntityConfig[] = [CUSTOMER_CONFIG, AGREEMENT_CONFIG];

interface ExceptionCopy {
  label: string;
  /** What is wrong, in a sentence. Never show the stored summary: it carries internal ids. */
  detail: string;
}

/** Plain-language copy for exception types. Never show raw type codes to users. */
const EXCEPTION_COPY: Record<string, ExceptionCopy> = {
  entity_resolution: { label: "Possible duplicate", detail: "This looks like another customer, but not closely enough to merge." },
  missing_service_code: { label: "No service code", detail: "The export has no service code for this agreement." },
  low_mapping_confidence: { label: "Unknown service code", detail: "We could not tell what this code stands for." },
  pricing_conflict: { label: "Two different prices", detail: "Two agreements for the same container have different rates." },
  orphan_container: { label: "No site", detail: "This container came in without a site." },
  missing_customer_reference: { label: "No customer linked", detail: "The export does not say which customer record this agreement belongs to." },
  missing_site_reference: { label: "No site linked", detail: "The export does not say which site this agreement serves." },
  closed_but_unbilled: { label: "Closed, not fully billed", detail: "This agreement is closed but still has unbilled work." },
  unmatched_scale_ticket: { label: "Ticket without a job", detail: "This scale ticket does not match any job." },
  ungeocodable_site: { label: "Address not found", detail: "We could not place this address on a map." },
};

export function describeException(type: string): ExceptionCopy {
  const plain = type.replace(/_/g, " ");
  return EXCEPTION_COPY[type] ?? { label: plain.charAt(0).toUpperCase() + plain.slice(1), detail: "This needs a person to check it." };
}
