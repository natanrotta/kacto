import type {
  ConfirmContactMergeDTO,
  ContactPairDTO,
} from "@kacto/shared-types";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  IContactMergeRepository,
  MergeActor,
} from "../../../domain/repository/contact-merge-repository.interface";
import { ValidationError } from "@shared/error";

@injectable()
export class MergeContactsUseCase {
  constructor(
    @inject(DI_TOKENS.ContactMergeRepository)
    private readonly repo: IContactMergeRepository,
  ) {}
  recover(actor: MergeActor, id: string) {
    return this.repo.recover(actor, id);
  }
  preview(actor: MergeActor, pair: ContactPairDTO) {
    if (pair.primary === pair.secondary)
      throw new ValidationError("Choose two distinct contacts");
    return this.repo.preview(actor, pair);
  }
  confirm(actor: MergeActor, command: ConfirmContactMergeDTO) {
    if (command.primary === command.secondary)
      throw new ValidationError("Choose two distinct contacts");
    return this.repo.confirm(actor, command);
  }
}
