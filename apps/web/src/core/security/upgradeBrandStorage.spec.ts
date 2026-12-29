import { expect, it } from "vitest";
import { upgradeBrandStorage } from "./upgradeBrandStorage";

it("carries preferences over once, respects newer settings and keeps verification tab-scoped", () => {
  localStorage.setItem("pingo-color-mode", "dark");
  localStorage.setItem("@pingo-web:language", "en");
  localStorage.setItem("@kacto-web:language", "pt-BR");
  sessionStorage.setItem("@pingo-web:email-verify-token", "scoped");
  upgradeBrandStorage();
  upgradeBrandStorage();
  expect(localStorage.getItem("kacto-color-mode")).toBe("dark");
  expect(localStorage.getItem("pingo-color-mode")).toBeNull();
  expect(localStorage.getItem("@kacto-web:language")).toBe("pt-BR");
  expect(sessionStorage.getItem("@kacto-web:email-verify-token")).toBe(
    "scoped",
  );
  expect(sessionStorage.getItem("@pingo-web:email-verify-token")).toBeNull();
  expect(localStorage.getItem("@kacto-web:email-verify-token")).toBeNull();
});
