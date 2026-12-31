/**
 * WhatsApp and Meta may name a Brazilian mobile without its ninth digit, and a
 * Mexican one with a 1 after the 52. These compare phones, in digits with the
 * country code, whatever the form. Never the destination of a send: that is the
 * form the channel gave. The SQL functions `phone_dialable` and `phone_forms`
 * have the same rules.
 */

/** The form that is dialed, which stands for the phone. Only 6 to 9 after the
 *  ninth digit: without it, the others are landlines of somebody else. */
export const dialablePhone = (digits: string): string =>
  digits
    .replace(/^(55[1-9][1-9])([6-9]\d{7})$/, "$19$2")
    .replace(/^521(\d{10})$/, "52$1");

/** Every form a channel may give for the same phone, the dialed one first.
 *  Anything that is not a phone is only itself. */
export const phoneForms = (digits: string): string[] => {
  const dialed = dialablePhone(digits);
  const other = dialed
    .replace(/^(55[1-9][1-9])9([6-9]\d{7})$/, "$1$2")
    .replace(/^52(\d{10})$/, "521$1");
  return other === dialed ? [dialed] : [dialed, other];
};

export const isSamePhone = (
  a: string | null | undefined,
  b: string | null | undefined,
): boolean => !!a && !!b && dialablePhone(a) === dialablePhone(b);
