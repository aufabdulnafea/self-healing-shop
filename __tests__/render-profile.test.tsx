import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it } from "vitest";
import Page from "@/app/bugs/render/page";

it("shows a greeting for a user without a profile", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Show profile" }));
  expect(screen.getByText("Welcome back, ADA")).toBeTruthy();
});
