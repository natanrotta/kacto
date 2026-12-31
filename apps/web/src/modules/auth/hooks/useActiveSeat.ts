import { useContext } from "react";
import { AuthContext } from "@/modules/auth/context/authContextValue";

export function useActiveSeat() {
  return useContext(AuthContext)?.user?.active;
}
