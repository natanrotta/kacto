/** What the TypeScript and the SQL functions must both answer. */
export const PHONE_FORMS: {
  digits: string;
  dialed: string;
  forms: string[];
}[] = [
  // A Brazilian mobile, with and without the ninth digit.
  ...["5548991023381", "554891023381"].map((digits) => ({
    digits,
    dialed: "5548991023381",
    forms: ["5548991023381", "554891023381"],
  })),
  // Without its 9, this would be a landline.
  {
    digits: "5511943215678",
    dialed: "5511943215678",
    forms: ["5511943215678"],
  },
  { digits: "551143215678", dialed: "551143215678", forms: ["551143215678"] },
  // A Mexican mobile, with and without the 1.
  ...["525512345678", "5215512345678"].map((digits) => ({
    digits,
    dialed: "525512345678",
    forms: ["525512345678", "5215512345678"],
  })),
  { digits: "16502530000", dialed: "16502530000", forms: ["16502530000"] },
  { digits: "111@lid", dialed: "111@lid", forms: ["111@lid"] },
];
