import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  fetchMaps: vi.fn(),
  fetchRelationships: vi.fn(),
  requestPasswordReset: vi.fn(),
  watchSession: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock("./sync", () => ({
  ...api,
  acceptFriend: vi.fn(),
  createProfile: vi.fn(),
  removeFriend: vi.fn(),
  requestFriend: vi.fn(),
  requestPasswordReset: api.requestPasswordReset,
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  updatePassword: api.updatePassword,
}));

import { setupAccount } from "./account";

class Element {
  hidden = true;
  textContent = "";
  value = "";
  listeners = new Map<string, (event: { preventDefault(): void }) => void>();
  addEventListener(type: string, listener: (event: { preventDefault(): void }) => void) {
    this.listeners.set(type, listener);
  }
  reportValidity() { return true; }
  trigger(type: string) { this.listeners.get(type)?.({ preventDefault() {} }); }
  replaceChildren() {}
}

let elements: Map<string, Element>;

beforeEach(() => {
  elements = new Map();
  vi.stubGlobal("document", { getElementById: (id: string) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id)!;
  } });
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    setInterval: vi.fn(),
    location: { href: "https://example.com/", search: "", origin: "https://example.com", pathname: "/" },
    history: { replaceState: vi.fn() },
  });
  api.getSession.mockReset();
  api.fetchMaps.mockReset();
  api.fetchRelationships.mockReset();
  api.watchSession.mockReset();
  api.requestPasswordReset.mockReset();
  api.updatePassword.mockReset();
});

it("sends a generic password reset response for a valid email", async () => {
  api.getSession.mockResolvedValue(null);
  elements.set("auth-email", new Element());
  await setupAccount(vi.fn(), vi.fn());
  elements.get("auth-email")!.value = "test@example.com";
  elements.get("forgot-password")!.trigger("click");
  await vi.waitFor(() => expect(api.requestPasswordReset).toHaveBeenCalledWith(
    "test@example.com",
    "https://example.com/?password-reset=",
  ));
  expect(elements.get("account-status")!.textContent).toContain("If an account exists");
});

it("updates the password from a valid reset session and removes the reset marker", async () => {
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    setInterval: vi.fn(),
    location: {
      href: "https://example.com/?password-reset=&code=one-time",
      search: "?password-reset=&code=one-time",
      origin: "https://example.com",
      pathname: "/",
    },
    history: { replaceState: vi.fn() },
  });
  api.getSession.mockResolvedValue({ user: { id: "1", email: "test@example.com" } });
  api.fetchMaps.mockResolvedValue([{ id: "1", username: "test" }]);
  api.fetchRelationships.mockResolvedValue([]);
  elements.set("new-password", new Element());
  await setupAccount(vi.fn(), vi.fn());
  expect(elements.get("password-reset-form")!.hidden).toBe(false);
  elements.get("new-password")!.value = "new-password";
  elements.get("password-reset-form")!.trigger("submit");
  await vi.waitFor(() => expect(api.updatePassword).toHaveBeenCalledWith("new-password"));
  expect(elements.get("password-reset-form")!.hidden).toBe(true);
  expect(elements.get("account-status")!.textContent).toBe("Your password has been updated.");
  expect(window.history.replaceState).toHaveBeenCalledWith(null, "", "/");
});

afterEach(() => vi.unstubAllGlobals());

it("offers account navigation without exposing friends when signed out", async () => {
  api.getSession.mockResolvedValue(null);
  await setupAccount(vi.fn(), vi.fn());
  expect(elements.get("nav-account")!.hidden).toBe(false);
  expect(elements.get("auth-form")!.hidden).toBe(false);
  expect(elements.get("account-status")!.textContent).toContain("Sign in");
  expect(elements.has("nav-friends")).toBe(false);
});

it("offers friends navigation after profile setup without opening the section", async () => {
  api.getSession.mockResolvedValue({ user: { id: "1", email: "test@example.com" } });
  api.fetchMaps.mockResolvedValue([{ id: "1", username: "test" }]);
  api.fetchRelationships.mockResolvedValue([]);
  const ready = vi.fn();
  await setupAccount(ready, vi.fn());
  expect(elements.get("nav-friends")!.hidden).toBe(false);
  expect(elements.has("friends-panel")).toBe(false);
  expect(ready).toHaveBeenCalledWith("1", "test");
});
