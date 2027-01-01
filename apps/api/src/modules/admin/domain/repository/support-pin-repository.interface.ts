export interface SupportPin {
  challengeId: string;
  userId: string;
  /** Ties the challenge to the identity that passed the Google step. */
  binding: string;
  pinHash: string;
}

export interface SupportPinOwner {
  userId: string;
  binding: string;
}

export interface ISupportPinRepository {
  /**
   * Stores the user's one live PIN. Without `previous` it is a first send,
   * refused inside the cooldown. With `previous` it is a resend: it rotates
   * that challenge, and only during the minutes after the Google step.
   * `false` when nothing was written, which includes a locked sign-in.
   */
  replace(pin: SupportPin, previous?: string): Promise<boolean>;
  /** The holder of a challenge that is neither expired nor used. */
  find(challengeId: string): Promise<SupportPinOwner | null>;
  /**
   * One guess: counts the attempt and, on a match, uses the PIN up. Wrong
   * guesses add up across the user's PINs and lock the sign-in at the cap.
   */
  consume(challengeId: string, pinHash: string): Promise<boolean>;
  /** Voids a PIN that never reached the person, keeping the user's count. */
  discard(challengeId: string): Promise<void>;
}
