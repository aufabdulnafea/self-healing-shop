import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it } from "vitest";
import Page from "@/app/bugs/click/page";

it("adds the product price to the cart total", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Add to cart" }));
  expect(screen.getByText("Total: 12.50")).toBeTruthy();
});
