import React from "react";
import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useDemoStore } from "@/components/demo/demo-store";
import { LandingPage } from "@/components/demo/landing-page";

describe("LandingPage", () => {
  beforeEach(() => {
    useDemoStore.getState().reset();
  });

  it("shows three source rows and the one customer they become", () => {
    render(<LandingPage />);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("One customer in TrashLab")).toBeInTheDocument();
  });

  it("does NOT show internal agent names to customers", () => {
    render(<LandingPage />);
    for (const name of ["Orchestrator", "Normalizer", "Validator", "Eval"]) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
    }
  });

  it("clicking the button marks the demo as running", () => {
    render(<LandingPage />);
    fireEvent.click(screen.getByRole("button", { name: "Add your files" }));
    expect(useDemoStore.getState().isRunning).toBe(true);
  });
});
