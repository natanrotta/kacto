import type { MarketplaceApplicationDTO } from "@pingo/shared-types";

export type AppliedPart = MarketplaceApplicationDTO["parts"][number];

export interface MarketplaceApplicationProps {
  id: string;
  modelKey: string;
  createdAt: Date;
  uninstalledAt?: Date | null;
  parts: AppliedPart[];
}

/** A model applied to an account, with what it created and what it reused. */
export class MarketplaceApplication {
  constructor(private readonly props: MarketplaceApplicationProps) {}

  get modelKey(): string {
    return this.props.modelKey;
  }

  get active(): boolean {
    return !this.props.uninstalledAt;
  }

  public toJSON(): MarketplaceApplicationDTO {
    const { id, modelKey, createdAt, parts } = this.props;
    return { id, modelKey, appliedAt: createdAt.toISOString(), parts };
  }
}
