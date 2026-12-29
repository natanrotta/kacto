export interface GoogleIdentity {
  verify(
    credential: string,
  ): Promise<
    | { email?: string; email_verified?: boolean; sub: string; name?: string }
    | undefined
  >;
}
