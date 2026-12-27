import { createContext, useContext } from "react";
import { DEFAULT_BRANDING } from "@pingo/shared-types";

export const BrandContext = createContext(DEFAULT_BRANDING);
export const useAccountBrand = () => useContext(BrandContext);
