import type { CustomFieldType } from "@kacto/shared-types";
import {
  FiAlignLeft,
  FiCalendar,
  FiClock,
  FiDollarSign,
  FiHash,
  FiList,
  FiListOrdered,
  FiPhone,
  FiType,
  type IconType,
} from "@/design-system/foundations/icons";

export type TypeFilter = CustomFieldType | "ALL";

/** The glyph of each type. */
export const FIELD_TYPE_ICONS: Readonly<Record<CustomFieldType, IconType>> = {
  TEXT: FiType,
  RICH_TEXT: FiAlignLeft,
  NUMBER: FiHash,
  MONETARY: FiDollarSign,
  PHONE: FiPhone,
  OPTION: FiList,
  MULTI_OPTION: FiListOrdered,
  DATE: FiCalendar,
  HOUR: FiClock,
};
