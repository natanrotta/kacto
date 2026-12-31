/**
 * Vocabulary of the official sends (Meta's Cloud API). The wire contract is
 * declared once in `@kacto/shared-types`.
 */
import type {
  MessageErrorDTO,
  OfficialMediaUploadDTO,
  SendOfficialMessageRequestDTO,
  SendOfficialMessageResponseDTO,
} from "@kacto/shared-types";

export type {
  OfficialMediaType,
  OfficialMessageContent,
} from "@kacto/shared-types";

export type SendOfficialInput = SendOfficialMessageRequestDTO;
/** `202`: accepted, and already in the chat with this id. */
export type SendOfficialResult = SendOfficialMessageResponseDTO;
/** A file that Meta already has. */
export type OfficialMedia = OfficialMediaUploadDTO;
export type MessageError = MessageErrorDTO;

export interface UploadOptions {
  /** From 0 to 1. */
  onProgress: (progress: number) => void;
  signal: AbortSignal;
}
