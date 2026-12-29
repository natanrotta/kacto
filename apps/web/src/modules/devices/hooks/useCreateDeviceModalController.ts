import { useCallback, useEffect, useRef } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useNotify } from "@/shared/hooks/useNotify";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { useCreateDeviceFlow } from "@/modules/devices/hooks/useCreateDeviceFlow";
import { useInstagramSetupQuery } from "@/modules/devices/application/queries/useInstagramDevices";
import { useMetaSignup } from "@/modules/devices/hooks/useMetaSignup";
import { useOfficialSetupQuery } from "@/modules/devices/application/queries/useOfficialDevices";
import { useQrPairing } from "@/modules/devices/application/cache/useQrPairing";

export interface CreateDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
}
export function useCreateDeviceModalController({
  isOpen,
  onClose,
}: CreateDeviceModalProps) {
  const { t } = useTranslation("devices");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const { showSuccess } = useNotify();
  const setupQuery = useOfficialSetupQuery(isOpen);
  const instagramSetupQuery = useInstagramSetupQuery(isOpen);
  const flow = useCreateDeviceFlow();
  const { type, created, close, goBack, nameForm } = flow;

  const metaKind = type && type !== "WHATSAPP" ? type : null;
  const metaSetup = metaKind === "INSTAGRAM" ? instagramSetupQuery : setupQuery;
  const signup = useMetaSignup({
    kind: metaKind,
    login: (metaKind && metaSetup.data?.login) || null,
    onCreated: flow.succeed,
    onOutcomeUnknown: flow.markMayExist,
  });
  const { reset: resetSignup } = signup;

  const isPairing = isOpen && created !== null && type === "WHATSAPP";
  const pairing = useQrPairing(created?.id ?? "", isPairing);

  // The toast once per new number, however long the modal stays open after.
  const toastedRef = useRef(false);
  useEffect(() => {
    if (!isPairing) {
      toastedRef.current = false;
      return;
    }
    if (pairing.state !== "connected" || toastedRef.current) return;
    toastedRef.current = true;
    showSuccess(t("qr.connected"));
  }, [isPairing, pairing.state, showSuccess, t]);

  const handleClose = useCallback(() => {
    resetSignup();
    close();
    onClose();
  }, [resetSignup, close, onClose]);

  /** Back to the channels. */
  const handleBack = useCallback(() => {
    resetSignup();
    goBack();
  }, [resetSignup, goBack]);

  const handleGoToDevice = useCallback(() => {
    if (!created) return;
    const path = ROUTE_PATHS.deviceDetail.replace(":id", created.id);
    handleClose();
    navigate(path);
  }, [created, handleClose, navigate]);
  return {
    isOpen,
    t,
    tc,
    setupQuery,
    instagramSetupQuery,
    flow,
    type,
    created,
    nameForm,
    metaSetup,
    signup,
    resetSignup,
    pairing,
    handleClose,
    handleBack,
    handleGoToDevice,
  };
}
