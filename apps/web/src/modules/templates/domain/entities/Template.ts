/**
 * Message templates of WhatsApp Official. The wire contract is declared once in
 * `@kacto/shared-types`.
 */
import type {
  AccountTemplateDTO,
  AccountTemplatesDTO,
  MessageTemplateDTO,
  MessageTemplatesDTO,
  TemplateSyncDTO,
} from "@kacto/shared-types";

export type { TemplateVariable } from "@kacto/shared-types";

export type MessageTemplate = MessageTemplateDTO;
/** The templates and the newest import of them from Meta. */
export type TemplateCatalog = MessageTemplatesDTO;
export type TemplateSync = TemplateSyncDTO;
/** A template of the whole account: its WABA, its devices and its sends. */
export type AccountTemplate = AccountTemplateDTO;
export type AccountTemplateCatalog = AccountTemplatesDTO & {
  nextCursor?: string | null;
  facets?: {
    languages: string[];
    marketing: number;
    utility: number;
    authentication: number;
    wabaId: string | null;
  };
};

export type TemplateFilters = {
  search?: string;
  language?: string;
  status?: string;
  category?: string;
};
