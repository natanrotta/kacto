import { NotificationsMuted } from "@/shared/hooks/useNotificationSound";
import type { PropsWithChildren } from "react";
import { AuthContext } from "./authContextValue";
import { useSessionController } from "../hooks/useSessionController";
export function AuthProvider({ children }: PropsWithChildren) {
  const value = useSessionController();
  return (
    <AuthContext.Provider value={value}>
      <NotificationsMuted.Provider value={!!value.user?.notificationsMuted}>
        {children}
      </NotificationsMuted.Provider>
    </AuthContext.Provider>
  );
}
