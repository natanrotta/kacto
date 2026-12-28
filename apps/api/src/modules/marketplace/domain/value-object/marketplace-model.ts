import {
  type AccountSeatDTO,
  canUseMarketplaceKind,
  type EmailBodyDTO,
  MARKETPLACE_PART_KINDS,
  type MarketplaceEmailDTO,
  type MarketplaceFieldTemplateDTO,
  type MarketplaceKind,
  type MarketplaceModelDTO,
  type MarketplacePartDTO,
  type MarketplaceStageDTO,
  type MarketplaceTagDTO,
} from "@pingo/shared-types";

/** A model of the catalog: the same for every account, and kept in code. A
 *  tag has one color in every model that has it. */
export type MarketplaceModel = Omit<
  MarketplaceModelDTO,
  "lastApplied" | "emails"
> & { emails?: MarketplaceEmail[] };

export type MarketplaceEmail = Omit<MarketplaceEmailDTO, "format"> &
  EmailBodyDTO;

/** A model without the bodies of its e-mails: they are hundreds of KB, and
 *  only the preview shows them. */
export const describeModel = ({
  emails,
  ...model
}: MarketplaceModel): Omit<MarketplaceModelDTO, "lastApplied"> => ({
  ...model,
  ...(emails && {
    emails: emails.map(({ html: _html, text: _text, ...email }) => email),
  }),
});

/** The key of each piece of a model: what the preview and the request name it
 *  by. A label is the same piece whatever its case. */
export const PIPELINE_PART = "pipeline";
export const fieldTemplatePart = (name: string): string =>
  `fields:${name.toLowerCase()}`;
export const lostReasonPart = (label: string): string =>
  `reason:${label.toLowerCase()}`;
export const tagPart = (label: string): string => `tag:${label.toLowerCase()}`;
export const emailPart = (name: string): string =>
  `email:${name.toLowerCase()}`;

/** Who asks. */
export type MarketplaceSeat = Pick<AccountSeatDTO, "features">;

/** What is in a model, by kind of piece. What the model itself is (`kind`) is
 *  always made anew, and so is every e-mail; anything else it only has inside
 *  is reused when the account has it. */
export interface ModelContents {
  kind: MarketplaceKind;
  pipeline: { name: string; stages: MarketplaceStageDTO[] } | null;
  fieldTemplates: MarketplaceFieldTemplateDTO[];
  lostReasons: string[];
  tags: MarketplaceTagDTO[];
  emails: MarketplaceEmail[];
}

/** The pieces of a model but the ones left out. */
export function contentsOf(
  {
    kind,
    name,
    stages,
    fieldTemplates = [],
    lostReasons = [],
    tags = [],
    emails = [],
  }: MarketplaceModel,
  skip: readonly string[] = [],
): ModelContents {
  const isLeft = (key: string) => skip.includes(key);
  return {
    kind,
    pipeline: stages && !isLeft(PIPELINE_PART) ? { name, stages } : null,
    fieldTemplates: fieldTemplates.filter(
      (template) => !isLeft(fieldTemplatePart(template.name)),
    ),
    lostReasons: lostReasons.filter((label) => !isLeft(lostReasonPart(label))),
    tags: tags.filter(({ label }) => !isLeft(tagPart(label))),
    emails: emails.filter(({ name }) => !isLeft(emailPart(name))),
  };
}

/** A piece asks for what its own screen asks to create the same thing. */
export const canCreatePart = (
  type: MarketplacePartDTO["type"],
  seat: MarketplaceSeat,
): boolean => canUseMarketplaceKind(MARKETPLACE_PART_KINDS[type], seat);

/** Without the pieces the seat cannot create. */
export function creatableBy(
  seat: MarketplaceSeat,
  contents: ModelContents,
): ModelContents {
  const only = <T>(type: MarketplacePartDTO["type"], pieces: T[]): T[] =>
    canCreatePart(type, seat) ? pieces : [];
  return {
    kind: contents.kind,
    pipeline: canCreatePart("pipeline", seat) ? contents.pipeline : null,
    fieldTemplates: only("fieldTemplate", contents.fieldTemplates),
    lostReasons: only("lostReason", contents.lostReasons),
    tags: only("tag", contents.tags),
    emails: only("email", contents.emails),
  };
}

/** The pieces inside a model the seat cannot create, as the catalog has them:
 *  what the account has of them is not for this seat to know. */
export function blockedFor(
  seat: MarketplaceSeat,
  { fieldTemplates, lostReasons, tags, emails }: ModelContents,
): MarketplacePartDTO[] {
  const state = { isNew: true, isBlocked: true } as const;
  const parts: MarketplacePartDTO[] = [
    ...fieldTemplates.map(({ name, ...inside }) => ({
      key: fieldTemplatePart(name),
      type: "fieldTemplate" as const,
      label: name,
      ...inside,
      ...state,
    })),
    ...lostReasons.map((label) => ({
      key: lostReasonPart(label),
      type: "lostReason" as const,
      label,
      ...state,
    })),
    ...tags.map((tag) => ({
      key: tagPart(tag.label),
      type: "tag" as const,
      ...tag,
      ...state,
    })),
    ...emails.map(({ name, html: _html, text: _text, ...email }) => ({
      key: emailPart(name),
      type: "email" as const,
      label: name,
      ...email,
      ...state,
    })),
  ];
  return parts.filter(({ type }) => !canCreatePart(type, seat));
}

export const isEmpty = (contents: ModelContents): boolean =>
  !contents.pipeline &&
  contents.fieldTemplates.length === 0 &&
  contents.lostReasons.length === 0 &&
  contents.tags.length === 0 &&
  contents.emails.length === 0;
