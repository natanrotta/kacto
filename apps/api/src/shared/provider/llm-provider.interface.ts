export interface ILlmProvider {
  readonly model: string;
  readonly configured: boolean;
  embed(texts: string[]): Promise<{ vectors: number[][]; tokens: number }>;
}
