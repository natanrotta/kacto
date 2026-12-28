import type { EmailBodyDTO, EmailTemplateDTO } from "@pingo/shared-types";

export type EmailTemplateProps = EmailBodyDTO & {
  id: string;
  accountId: string;
  name: string;
  subject: string;
  /** Campaigns made with it. */
  campaignCount: number;
  createdAt: Date;
  updatedAt: Date;
};

/** Only the body of what has one. */
export const bodyOf = (from: EmailBodyDTO): EmailBodyDTO =>
  from.format === "HTML"
    ? { format: "HTML", html: from.html, text: null }
    : { format: "TEXT", html: null, text: from.text };

/** An e-mail of the account: a name, a subject and the body, in HTML or in
 *  raw text. */
export class EmailTemplate {
  constructor(private readonly props: EmailTemplateProps) {}

  get id(): string {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get subject(): string {
    return this.props.subject;
  }

  /** The body, in the template's own format. */
  get body(): EmailBodyDTO {
    return bodyOf(this.props);
  }

  public toJSON(): EmailTemplateDTO {
    return {
      id: this.props.id,
      name: this.props.name,
      subject: this.props.subject,
      ...bodyOf(this.props),
      campaignCount: this.props.campaignCount,
      createdAt: this.props.createdAt.toISOString(),
      updatedAt: this.props.updatedAt.toISOString(),
    };
  }
}
