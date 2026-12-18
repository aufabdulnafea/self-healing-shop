import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Page from "@/app/bugs/async/page";

it("fetches the products.json file that exists in public/", async () => {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith("/products.json")
      ? new Response('[{"id":1,"name":"Pen","price":2}]')
      : new Response("<!DOCTYPE html>", { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(<Page />);
  await waitFor(() => expect(screen.getByText("Pen: $2")).toBeTruthy());
  vi.unstubAllGlobals();
});
