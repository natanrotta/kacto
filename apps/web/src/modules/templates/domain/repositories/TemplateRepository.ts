import type {
  AccountTemplateCatalog,
  TemplateFilters,
  TemplateCatalog,
  TemplateSync,
} from "@/modules/templates/domain/entities/Template";

export interface TemplateRepository {
  list(
    deviceId: string,
    signal?: AbortSignal,
    query?: { cursor?: string; search?: string; id?: string },
  ): Promise<TemplateCatalog & { nextCursor?: string | null }>;
  /** Of every official device, or of the WABA of one. */
  listForAccount(
    deviceId: string | null,
    signal?: AbortSignal,
    cursor?: string,
    filters?: TemplateFilters,
  ): Promise<AccountTemplateCatalog>;
  /** Imports the templates of the WABA of one device, or of every one, and
   *  answers how it ended. Null without an official device. */
  syncAccount(deviceId: string | null): Promise<TemplateSync | null>;
}
