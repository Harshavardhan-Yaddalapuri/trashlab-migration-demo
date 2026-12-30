import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ServiceCodeForm } from "@/components/workspace/service-code-form";
import { AGREEMENT_CONFIG, CUSTOMER_CONFIG, describeException } from "@/components/workspace/entity-config";
import type { EntityRecord } from "@/lib/api";

const record = (fields: Record<string, string>, mappedFields: Record<string, unknown> | null = null): EntityRecord => ({
  id: "r1",
  entityType: "x",
  confidence: 1,
  merged: false,
  fields,
  mappedFields,
  exceptions: [],
});

afterEach(() => vi.unstubAllGlobals());

describe("ServiceCodeForm", () => {
  const answer = () => {
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: "frontload" } });
    fireEvent.change(screen.getByLabelText("Size (yards)"), { target: { value: "4" } });
    fireEvent.submit(screen.getByRole("button").closest("form")!);
  };

  it("sends one answer for every agreement with the code", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ updated: 207 }) });
    vi.stubGlobal("fetch", fetchMock);
    const onSaved = vi.fn();
    render(<ServiceCodeForm jobId="j1" code="SW-COMM-XX" open={207} onSaved={onSaved} />);
    answer();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/jobs/j1/service-codes");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      code: "SW-COMM-XX",
      lineOfBusiness: "frontload",
      sizeYards: 4,
      frequency: "weekly",
    });
  });

  it("says so when the answer did not save", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const onSaved = vi.fn();
    render(<ServiceCodeForm jobId="j1" code="NOPE-1" open={2} onSaved={onSaved} />);
    answer();
    expect(await screen.findByRole("alert")).toHaveTextContent("didn't save");
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("entity config", () => {
  const cell = (config: typeof CUSTOMER_CONFIG, key: string, r: EntityRecord) =>
    config.columns.find((c) => c.key === key)?.render?.(r);

  it("shows phones, services and rates the way people write them", () => {
    expect(cell(CUSTOMER_CONFIG, "phone", record({ phone: "+13135550110" }))).toBe("(313) 555-0110");
    const agreement = record({ rateCents: "12770" }, { lineOfBusiness: "rolloff", sizeYards: 20 });
    expect(cell(AGREEMENT_CONFIG, "service", agreement)).toBe("Roll-off, 20 yd");
    expect(cell(AGREEMENT_CONFIG, "rateCents", agreement)).toBe("$127.70");
  });

  it("never shows a raw exception type", () => {
    expect(describeException("some_new_type").label).toBe("Some new type");
  });
});
