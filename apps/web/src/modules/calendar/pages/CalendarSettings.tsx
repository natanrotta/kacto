import { dateLabel } from "@/shared/utils/date/calendar";
import { useState } from "react";
import { Box, Flex, IconButton, Stack, Text, Skeleton } from "@chakra-ui/react";
import type {
  CalendarSettingsDTO,
  CalendarSettingsInput,
} from "@kacto/shared-types";
import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { Panel } from "@/design-system/layout/Panel";
import { SaveButton } from "@/design-system/actions/SaveButton";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { HourFieldInput } from "@/design-system/forms/HourFieldInput";
import { FiPlus, FiX } from "@/design-system/foundations/icons";
import { requestLeave } from "@/shared/hooks/useUnsavedChangesGuard";
import { useOpeningHours } from "../hooks/useHoursController";
import { useHoursController } from "../hooks/useHoursController";
import { Duration } from "../components/Duration";
import { calendarFieldStyles } from "../components/calendarFieldStyles";
import { LoadError } from "../components/LoadError";
import { move } from "../utils/calendar";

type Scope = CalendarSettingsInput["scope"];
export function CalendarSettings() {
  const [scope, setScope] = useState<Scope>("personal");
  const settings = useOpeningHours();
  const phase = useLoadingPhase(settings.isPending, "calendar");
  if (phase !== "ready" || !settings.data) {
    return (
      <Box>
        <SettingsHeader section="calendar" />
        <Panel p="4">
          {phase !== "ready" ? (
            <DelayedSkeleton phase={phase}>
              <Stack gap="4">
                <Skeleton h="8" w="48" />
                <Skeleton h="8" />
                <Skeleton h="4" w="75%" />
              </Stack>
            </DelayedSkeleton>
          ) : (
            <LoadError retry={settings.refetch} />
          )}
        </Panel>
      </Box>
    );
  }
  return (
    <Editor key={scope} scope={scope} data={settings.data} onScope={setScope} />
  );
}

function Editor({
  scope,
  data,
  onScope,
}: {
  scope: Scope;
  data: CalendarSettingsDTO;
  onScope: (scope: Scope) => void;
}) {
  const m = useHoursController(data, scope);
  const { t, language, windows, inherit, setField } = m;
  return (
    <Box>
      <SettingsHeader section="calendar">
        <SaveButton
          isDirty={m.isDirty}
          isSaving={m.save.isPending}
          disabled={!m.valid}
          onClick={m.submit}
        />
      </SettingsHeader>
      <Panel p="4">
        <Stack css={calendarFieldStyles} gap="4">
          {m.admin && (
            <Box alignSelf="start">
              <SegmentedControl<Scope>
                ariaLabel={t("calendars")}
                value={scope}
                options={[
                  { value: "personal", label: t("mine") },
                  { value: "account", label: t("account") },
                ]}
                onChange={(v) => requestLeave(() => onScope(v))}
              />
            </Box>
          )}
          {scope === "personal" && (
            <SwitchRow
              isFlush
              checked={inherit}
              onChange={(v) => setField("inherit", v)}
              label={t("inherit")}
            />
          )}
          <Text fontSize="sm" color="text.muted">
            {t("suggest")}
          </Text>
          {!inherit && (
            <>
              <Duration
                value={m.duration}
                onChange={(v) => setField("duration", v)}
              />
              {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
                const label = dateLabel(move("2026-01-04", weekday), language, {
                  weekday: "long",
                });
                const ranges = windows.filter((w) => w.weekday === weekday);
                return (
                  <Flex
                    key={weekday}
                    align="center"
                    gap="3"
                    wrap="wrap"
                    borderTopWidth="1px"
                    borderColor="border.subtle"
                    pt="3"
                  >
                    <Text
                      textTransform="capitalize"
                      fontSize="sm"
                      fontWeight="medium"
                      minW="32"
                    >
                      {label}
                    </Text>
                    <Stack flex="1" minW="min(100%,15rem)" gap="2">
                      {!ranges.length && (
                        <Text color="text.muted" fontSize="sm">
                          {t("closed")}
                        </Text>
                      )}
                      {ranges.map((range, index) => (
                        <Flex
                          key={index}
                          role="group"
                          aria-label={label + " " + (index + 1)}
                          align="end"
                          gap="2"
                        >
                          <Box flex="1" maxW="36">
                            <HourFieldInput
                              label={t("time")}
                              value={range.start}
                              onChange={(v) =>
                                m.change(range, { start: v ?? "" })
                              }
                            />
                          </Box>
                          <Box flex="1" maxW="36">
                            <HourFieldInput
                              label={t("end")}
                              value={range.end}
                              onChange={(v) =>
                                m.change(range, { end: v ?? "" })
                              }
                            />
                          </Box>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            aria-label={
                              t("remove") + " · " + label + " " + (index + 1)
                            }
                            onClick={() => m.remove(range)}
                          >
                            <FiX />
                          </IconButton>
                        </Flex>
                      ))}
                    </Stack>
                    <IconButton
                      variant="outline"
                      size="sm"
                      disabled={windows.length >= 28}
                      aria-label={t("add") + " · " + label}
                      onClick={() => m.add(weekday)}
                    >
                      <FiPlus />
                    </IconButton>
                  </Flex>
                );
              })}
              {!m.valid && (
                <Text role="alert" color="status.error.fg">
                  {t("ranges")}
                </Text>
              )}
            </>
          )}
        </Stack>
      </Panel>
    </Box>
  );
}
