import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import admin from "./locales/pt-BR/admin.json";
import common from "./locales/pt-BR/common.json";
import settings from "./locales/pt-BR/settings.json";

/**
 * The internal panel reads in pt-BR only. `common` and `settings` hold the
 * keys the duplicated design-system components ask for; `admin` is the
 * panel's own text.
 */
void i18n.use(initReactI18next).init({
  resources: { "pt-BR": { admin, common, settings } },
  lng: "pt-BR",
  fallbackLng: "pt-BR",
  defaultNS: "common",
  interpolation: { escapeValue: false },
});

export default i18n;
