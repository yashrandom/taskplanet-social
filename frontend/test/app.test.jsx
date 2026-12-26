// @vitest-environment jsdom
import { test, expect, vi } from "vitest";
import { render, screen, within, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";

test("guest feed → signup → login → publish → like and comment → follow → logout", async () => {
  // jsdom does not emulate modal focus, scrolling or streaming. The API tests
  // independently verify the public SSE events against real MongoDB.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
  vi.stubGlobal(
    "EventSource",
    class {
      close() {}
    },
  );
  const ui = userEvent.setup();
  const button = (name, scope = screen) => scope.getByRole("button", { name });
  const dialog = () => within(screen.getByRole("dialog"));
  const card = () => within(screen.getByText(/Happy holidays, everyone/).closest("article"));
  render(<App />);
  await screen.findByText(/Happy holidays, everyone/);
  expect(screen.getAllByRole("article")).toHaveLength(8);
  await ui.click(button("Load more posts"));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(12));
  await ui.click(button("Most Liked"));
  await screen.findByText(/LEADERBOARD ACHIEVEMENT/);
  expect(screen.getAllByRole("article")[0].textContent).toContain("LEADERBOARD ACHIEVEMENT");
  await ui.click(button("All Posts", within(screen.getByLabelText("Public posts"))));
  await ui.type(screen.getByLabelText("Post text"), "My first post");
  await ui.click(button("Post"));
  await ui.click(button("Sign up", dialog()));
  await ui.type(dialog().getByLabelText("Display name"), "Test Person");
  await ui.type(dialog().getByLabelText("Username"), "ui_user");
  await ui.type(dialog().getByLabelText("Email"), "local@example.com");
  await ui.type(dialog().getByPlaceholderText("At least 8 characters"), "A-demo-pass-10");
  await ui.click(button("Sign up", dialog()));
  await screen.findByText(/Account created/);
  await ui.type(dialog().getByPlaceholderText("At least 8 characters"), "A-demo-pass-10");
  await ui.click(button("Log in", dialog()));
  await screen.findByRole("button", { name: "My profile" });
  expect(screen.getByLabelText("Post text").value).toBe("My first post");
  await ui.click(button("Post"));
  await screen.findByText("My first post", { selector: "p" });
  await screen.findByText(/Happy holidays, everyone/);
  await ui.click(button("Like post", card()));
  await waitFor(() => expect(button("View 5 likes", card())).toBeTruthy());
  await ui.click(button("Comments (2)", card()));
  await ui.type(dialog().getByLabelText("Comment text"), "Great holidays!");
  await ui.click(button("Send comment", dialog()));
  await screen.findByText("Great holidays!");
  await ui.click(button("Close", dialog()));
  expect(button("Comments (3)", card())).toBeTruthy();
  expect(screen.getByTitle("Reward points").textContent.trim()).toBe("105");
  await ui.click(button("Follow", card()));
  await waitFor(() => expect(button("Following", card())).toBeTruthy());
  await ui.click(button("For You"));
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
  await ui.click(button("My profile"));
  await ui.click(button("Log out", dialog()));
  await screen.findByRole("button", { name: "Log in" });
  await screen.findByText("My first post", { selector: "p" });
  cleanup();
  vi.unstubAllGlobals();
}, 45000);
