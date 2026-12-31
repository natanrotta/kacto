import { createContext } from "react";
import { DEFAULT_CARD_FIELDS } from "@kacto/shared-types";

export const CardLayoutContext =
  createContext<readonly string[]>(DEFAULT_CARD_FIELDS);
