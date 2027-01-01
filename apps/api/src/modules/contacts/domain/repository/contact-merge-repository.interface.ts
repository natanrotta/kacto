import type {
  ConfirmContactMergeDTO,
  ContactMergePreviewDTO,
  ContactPairDTO,
} from "@kacto/shared-types";
export interface MergeActor {
  accountId: string;
  userId: string;
}
export interface IContactMergeRepository {
  recover(actor: MergeActor, id: string): Promise<number>;
  preview(
    actor: MergeActor,
    pair: ContactPairDTO,
  ): Promise<ContactMergePreviewDTO>;
  confirm(actor: MergeActor, command: ConfirmContactMergeDTO): Promise<void>;
}
