import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Page from "@/app/bugs/loop/page";

it("sets the document title from all tags without crashing", () => {
  render(<Page />);
  expect(screen.getByText("Tags")).toBeTruthy();
  expect(document.title).toBe("Tags: NEW, SALE, POPULAR");
});
