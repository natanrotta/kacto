import { inject, injectable } from "tsyringe";
import type {
  TrashListDTO,
  TrashRefDTO,
  TrashRestoreDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  ITrashRepository,
  TrashActor,
} from "../../domain/repository/trash-repository.interface";
import { assertBulkSize } from "@shared/util/bulk";
import { ValidationError } from "@shared/error";

@injectable()
export class TrashUseCase {
  constructor(
    @inject(DI_TOKENS.TrashRepository) private readonly repo: ITrashRepository,
  ) {}
  list(actor: TrashActor, input: TrashListDTO) {
    return this.repo.list(actor, input);
  }
  preview(actor: TrashActor, target: TrashRefDTO) {
    return this.repo.preview(actor, target);
  }
  restore(actor: TrashActor, input: TrashRestoreDTO) {
    const all = [input.target, ...input.dependents];
    assertBulkSize(all.length);
    if (
      new Set(all.map((item) => item.entity + ":" + item.id)).size !==
      all.length
    )
      throw new ValidationError("Duplicate restore target");
    return this.repo.restore(actor, input);
  }
}
