import type { PropsWithChildren } from "react";
import { AuthContext } from "./authContextValue";
import { useSessionController } from "../hooks/useSessionController";
export function AuthProvider({ children }: PropsWithChildren) {
  const value = useSessionController();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
