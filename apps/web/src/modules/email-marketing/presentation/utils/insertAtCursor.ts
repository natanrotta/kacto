/** `value` with `piece` where the cursor of its field is, in place of what is
 *  selected there; at the end when the field was never focused. */
export function insertAtCursor(
  field: HTMLInputElement | HTMLTextAreaElement | null,
  value: string,
  piece: string,
): string {
  const start = field?.selectionStart ?? value.length;
  const end = field?.selectionEnd ?? start;
  return value.slice(0, start) + piece + value.slice(end);
}
