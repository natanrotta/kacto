import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSalesMonths } from "../application/queries/useSalesMonths";
import { useSalesClosing } from "../application/mutations/useSalesClosing";
import { downloadJson } from "@/shared/utils/file/download";
export function useSalesMonthsController() {
  const { t } = useTranslation("pipeline");
  const query = useSalesMonths(),
    start = useSalesClosing();
  const [zone, setZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  const [zones] = useState(() =>
    [
      ...new Set([
        zone,
        "UTC",
        ...((
          Intl as typeof Intl & {
            supportedValuesOf?: (key: "timeZone") => string[];
          }
        ).supportedValuesOf?.("timeZone") ?? []),
      ]),
    ].map((value) => ({ label: value, value })),
  );
  const report = query.data;
  const submit = () => {
    if (!report || query.isFetching || start.isPending) return;
    if (report.zone) downloadJson("sales-" + report.current + ".json", report);
    else start.mutate(zone);
  };
  return { t, query, zone, zones, setZone, report, start, submit };
}
