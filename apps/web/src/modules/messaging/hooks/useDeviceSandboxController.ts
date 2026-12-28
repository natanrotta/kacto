import { useCallback, useEffect, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { useLocation, useSearchParams } from "react-router-dom";

import { formatFullPhone } from "@/shared/utils/phone/phone";
import type { Device } from "@/modules/devices";
import {
  SANDBOX_TEMPLATE_PARAM,
  sandboxTemplateVariables,
  type InitialTemplate,
} from "@/modules/templates";

import { useSandbox } from "@/modules/messaging/hooks/useSandbox";
import {
  recipientPhone,
  sandboxTypesOf,
  type SandboxForm,
} from "@/modules/messaging/utils/sandboxForm";

export interface DeviceSandboxProps {
  device: Pick<Device, "id" | "name" | "type" | "status">;
}
export function useDeviceSandboxController({ device }: DeviceSandboxProps) {
  const { t } = useTranslation("sandbox");
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // A link chose a template (Modelos' "Testar no sandbox"), with what was typed
  // there. Read once: the URL then forgets it, so another tab or a reload
  // starts as usual.
  const [initialTemplate, setInitialTemplate] =
    useState<InitialTemplate | null>(() => {
      const templateId = params.get(SANDBOX_TEMPLATE_PARAM);
      return templateId && sandboxTypesOf(device.type).includes("template")
        ? { templateId, variables: sandboxTemplateVariables(location.state) }
        : null;
    });
  useEffect(() => {
    if (!params.has(SANDBOX_TEMPLATE_PARAM)) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(SANDBOX_TEMPLATE_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [params, setParams]);
  const sandbox = useSandbox(device, initialTemplate ? "template" : undefined);
  const { form, setField, types, refusal } = sandbox;
  const { formData, errors } = form;
  // Only the first time: back on the template type, it starts as usual.
  useEffect(() => {
    if (formData.type !== "template") setInitialTemplate(null);
  }, [formData.type]);

  const errorOf = useCallback(
    (field: keyof SandboxForm): string | undefined => {
      const code = errors[field];
      if (!code) return undefined;
      const [key, max] = code.split(":");
      return t(`errors.${key}`, { max });
    },
    [errors, t],
  );

  const typeOptions = useMemo(
    () => types.map((type) => ({ value: type, label: t(`type.${type}`) })),
    [types, t],
  );

  const recipient =
    formData.recipientMode === "phone" && formData.phone.trim()
      ? formatFullPhone(recipientPhone(formData))
      : formData.recipientMode === "group" && formData.groupJid
        ? formData.groupJid
        : "";

  const isBlocked =
    !sandbox.isOnline ||
    sandbox.isRateLimited ||
    sandbox.file.progress !== null;
  return {
    device,
    t,
    initialTemplate,
    sandbox,
    setField,
    refusal,
    formData,
    errorOf,
    typeOptions,
    recipient,
    isBlocked,
  };
}
