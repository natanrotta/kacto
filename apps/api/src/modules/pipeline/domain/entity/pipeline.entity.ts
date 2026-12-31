import type { PipelineDTO, TagColor } from "@kacto/shared-types";
import type { NewPipelineStage } from "./pipeline-stage.entity";

export interface PipelineProps {
  id: string;
  accountId: string;
  groupId: string;
  name: string;
  position: number;
  cardFields?: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** An origin: one board, with its own stages and deals. */
export class Pipeline {
  constructor(private readonly props: PipelineProps) {}

  /** What a pipeline is born with: Base and Concluído, the stages the user
   *  cannot change, and between them the ones of a ready-made model. */
  static initialStages(
    middle: { name: string; color: TagColor }[] = [],
  ): NewPipelineStage[] {
    return [
      { name: "Base", color: "gray" as const, kind: "ENTRY" as const },
      ...middle.map(({ name, color }) => ({
        name,
        color,
        kind: "CUSTOM" as const,
      })),
      { name: "Concluído", color: "green" as const, kind: "EXIT" as const },
    ].map((stage, position) => ({ ...stage, position }));
  }

  get id(): string {
    return this.props.id;
  }

  get groupId(): string {
    return this.props.groupId;
  }

  get name(): string {
    return this.props.name;
  }

  get position(): number {
    return this.props.position;
  }

  public toJSON(): PipelineDTO {
    return {
      id: this.id,
      groupId: this.props.groupId,
      name: this.props.name,
      position: this.props.position,
      ...(this.props.cardFields && { cardFields: this.props.cardFields }),
    };
  }
}
