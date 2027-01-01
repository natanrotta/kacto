export type MergeBlockReason = "pending" | "openChats" | "differentIdentities";
export type ContactPairDTO = { primary: string; secondary: string };
export type MergePersonDTO = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
};
export interface ContactMergePreviewDTO extends ContactPairDTO {
  people: MergePersonDTO[];
  revision: string;
  chats: number;
  joinedChats?: number;
  heldMessages?: number;
  /** Eligible messages beyond this merge batch. */
  remainingMessages?: number;
  deals: number;
  conflicts: {
    id: string;
    label: string;
    primary: string;
    secondary: string;
  }[];
}
export interface ConfirmContactMergeDTO extends ContactPairDTO {
  revision: string;
  useSecondary: string[];
}
