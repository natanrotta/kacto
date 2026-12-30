import type {
  TrashItemDTO,
  TrashPageDTO,
  TrashRefDTO,
  TrashRestoreDTO,
  TrashListDTO,
} from "@kacto/shared-types";
export interface TrashActor {
  accountId: string;
  userId: string;
}
export interface ITrashRepository {
  list(actor: TrashActor, input: TrashListDTO): Promise<TrashPageDTO>;
  preview(actor: TrashActor, target: TrashRefDTO): Promise<TrashItemDTO[]>;
  restore(actor: TrashActor, input: TrashRestoreDTO): Promise<void>;
}
