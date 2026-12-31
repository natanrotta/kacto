import type { CustomFieldType } from "@kacto/shared-types";
import type {
  CustomFieldTemplate,
  CustomFieldTemplateUsage,
} from "../entity/custom-field-template.entity";
import type { FieldsPlan } from "../value-object/custom-field-plan";

export interface RolloutTurn {
  moved: number;
  /** Records are still waiting for it. */
  isPending: boolean;
}

export interface ErasureTurn {
  /** Rows gone in this turn. */
  erased: number;
  /** Something of the template is still stored. */
  isPending: boolean;
}

export interface CustomFieldTemplateData {
  name: string;
  description: string | null;
  appliesToContacts: boolean;
  appliesToDeals: boolean;
}

export interface TemplateSave {
  features?: readonly string[];
  data: CustomFieldTemplateData;
  plan: FieldsPlan;
  /** Makes a version of it, which every new link has from now on. */
  isNewVersion: boolean;
  /** Its last version goes to the records that have an earlier one too. */
  isRollout: boolean;
  approval?: { userId?: string; fillDefaults?: boolean; revision?: string };
}

/** What another module needs to know of a template to fit in one more. */
export interface CustomFieldTemplateSummary {
  id: string;
  name: string;
  appliesToContacts: boolean;
  appliesToDeals: boolean;
  isArchived: boolean;
}

export interface CustomTemplateFilters {
  fieldType?: CustomFieldType | undefined;
  state?: "active" | "archived" | undefined;
  include?: string[] | undefined;
  search?: string | undefined;
}

export interface CustomTemplateWindow extends CustomTemplateFilters {
  take: number;
  after?: { label: string; id: string } | undefined;
}

/** A name is one live template's per account, whatever its case (409
 *  `CUSTOM_FIELD_TEMPLATE_NAME_TAKEN`). Writes hold the account, so its limits
 *  (templates, and how many apply by themselves to each kind of record) hold
 *  too. */
export interface ICustomFieldTemplatesRepository {
  /** The live ones, by name, the archived ones too. */
  list(
    accountId: string,
    window: CustomTemplateWindow,
  ): Promise<CustomFieldTemplate[]>;
  /** The mapped and automatic templates for a new record. */
  forPreview(
    accountId: string,
    ids: string[],
    kind: "contact" | "deal",
  ): Promise<CustomFieldTemplate[]>;
  /** The same ones without their fields. Joins an ambient transaction;
   *  `forWrite` holds the account in it, so what it says is true to its end. */
  summaries(
    accountId: string,
    options?: { forWrite?: boolean; after?: string | undefined },
  ): Promise<CustomFieldTemplateSummary[]>;
  /** The live ones of the ids given. */
  findByIds(accountId: string, ids: string[]): Promise<CustomFieldTemplate[]>;
  usage(
    accountId: string,
    id: string,
    features?: readonly string[],
  ): Promise<CustomFieldTemplateUsage>;
  create(
    accountId: string,
    data: CustomFieldTemplateData,
    plan: FieldsPlan,
  ): Promise<CustomFieldTemplate>;
  /** Null when the account has no such live template; 409 when it changed
   *  since `readAt` or is archived. A field the plan leaves out is out of the
   *  last version; no record is written. */
  update(
    accountId: string,
    id: string,
    readAt: Date,
    save: TemplateSave,
  ): Promise<CustomFieldTemplate | null>;
  /** Gone from everywhere at once; what it holds stays stored until
   *  `erasureTurn` takes it. False when there is no such one. */
  delete(
    accountId: string,
    id: string,
    features?: readonly string[],
  ): Promise<boolean>;
  /** Erases at most `limit` answers and links of each kind of record of a
   *  deleted template, then the template itself when none is left. */
  erasureTurn(
    accountId: string,
    id: string,
    limit: number,
  ): Promise<ErasureTurn>;
  /** The deleted ones not erased yet, of every account, for the job that
   *  starts them again at boot. */
  erasuresInternal(
    after?: string,
  ): Promise<{ accountId: string; id: string }[]>;
  /** Out of use, or back in it. An archived one no longer applies by itself.
   *  False when there is no such one. */
  setArchived(
    accountId: string,
    id: string,
    isArchived: boolean,
    features?: readonly string[],
  ): Promise<boolean>;
  /** Its last version is to go to every record that has an earlier one. False
   *  when there is no such one. */
  startRollout(
    accountId: string,
    id: string,
    userId?: string,
  ): Promise<boolean>;
  /** Takes the version being rolled out to at most `limit` records of each
   *  kind, and ends the rollout when none is left. The answers are not
   *  touched. */
  rolloutTurn(
    accountId: string,
    id: string,
    limit: number,
  ): Promise<RolloutTurn>;
  failRollout(accountId: string, id: string): Promise<void>;
  /** Of every account, for the job that starts them again at boot. */
  rolloutsInternal(
    after?: string,
  ): Promise<{ accountId: string; id: string }[]>;
}
