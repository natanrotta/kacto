import { describe, expect, it } from "vitest";
import { lazy } from "react";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/render";
import { PageTransition } from "./PageTransition";

function renderPages(pageOf?: (pathname: string) => string) {
  return renderWithProviders(
    <main data-app-scroll="">
      <Routes>
        <Route element={<PageTransition pageOf={pageOf} />}>
          <Route path="/a" element={<Link to="/b">to b</Link>} />
          <Route path="/b" element={<p>page b</p>} />
        </Route>
      </Routes>
    </main>,
    { initialEntries: ["/a"] },
  );
}

describe("PageTransition", () => {
  it("swaps the page at once and brings the scroll root back to the top", async () => {
    renderPages();
    const scrollRoot = screen.getByRole("main");
    scrollRoot.scrollTop = 300;

    await userEvent.click(screen.getByRole("link", { name: "to b" }));

    expect(screen.getByText("page b")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "to b" }),
    ).not.toBeInTheDocument();
    expect(scrollRoot.scrollTop).toBe(0);
  });

  it("keeps the page in place between pathnames that are one page", async () => {
    renderPages(() => "same");
    const scrollRoot = screen.getByRole("main");
    scrollRoot.scrollTop = 300;

    await userEvent.click(screen.getByRole("link", { name: "to b" }));

    expect(screen.getByText("page b")).toBeInTheDocument();
    expect(scrollRoot.scrollTop).toBe(300);
  });
});

it("shows the destination in the shell immediately and ignores a superseded import", async () => {
  let finish!: () => void;
  const loading = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const Contacts = lazy(async () => {
    await loading;
    return { default: () => <p>results</p> };
  });
  renderWithProviders(
    <>
      <nav>
        <Link to="/contacts">open contacts</Link>
        <Link to="/next">next</Link>
      </nav>
      <Routes>
        <Route element={<PageTransition inShell />}>
          <Route path="/old" element={<p>previous</p>} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/next" element={<p>last page</p>} />
        </Route>
      </Routes>
    </>,
    { initialEntries: ["/old"] },
  );
  const nav = screen.getByRole("navigation");
  await userEvent.click(screen.getByRole("link", { name: "open contacts" }));
  expect(screen.queryByText("previous")).toBeNull();
  expect(
    screen.getByRole("heading", { level: 1, name: "Contatos" }),
  ).toBeVisible();
  expect(screen.getByRole("navigation")).toBe(nav);
  await userEvent.click(screen.getByRole("link", { name: "next" }));
  await act(async () => finish());
  expect(screen.getByText("last page")).toBeVisible();
  expect(screen.queryByText("results")).toBeNull();
});
