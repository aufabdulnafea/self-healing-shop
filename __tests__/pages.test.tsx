import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Home from "@/app/page";

// The AI fixer adds one regression test per fixed bug page next to this file.
it("home links to every bug page", () => {
  render(<Home />);
  expect(screen.getAllByRole("link")).toHaveLength(4);
});
