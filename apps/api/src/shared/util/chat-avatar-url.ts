/** A new storage key changes the URL without exposing the storage path.
 * The media endpoint rechecks chat and account access on every request. */
export function chatAvatarUrl(chatId: string, key: string): string {
  const version = key.split("/").at(-1) ?? "";
  return `/media/avatars/${chatId}?v=${encodeURIComponent(version)}`;
}
