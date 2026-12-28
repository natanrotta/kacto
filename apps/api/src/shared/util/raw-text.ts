/** A text as it was typed: one kind of line break (a paste from Word brings
 *  others), and no control character but it and the tab. */
export const toRawText = (value: string): string =>
  value
    .replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n")
    // eslint-disable-next-line no-control-regex -- taking them out is the point
    .replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/g, "");
