/**
 * What to do when the sign-in upsert hits a duplicate key.
 *
 * Users are looked up by `firebaseUid` but `email` is unique too, so two
 * different collisions are possible and they need opposite answers. No database
 * imports, so the rules can be unit tested on their own.
 */

/** True when this write failed on a unique index that includes `field`. */
export const duplicateKeyOn = (error, field) =>
  error?.code === 11000 &&
  (Object.keys(error?.keyPattern ?? {}).includes(field) || Object.keys(error?.keyValue ?? {}).includes(field));

/**
 * How to recover from a failed sign-in upsert:
 *
 *   "retry-uid" - another request inserted this same uid a moment ago (two
 *                 first-time logins racing); read it back and carry on.
 *   "adopt"     - the email belongs to an account created under an older
 *                 Firebase uid. A Google account that was deleted and made
 *                 again keeps its address but gets a new uid, and every sign-in
 *                 then failed on this duplicate key, for ever. The existing
 *                 account takes the new uid instead.
 *   "reject"    - same collision, but the provider has not verified the
 *                 address. Adopting on an unverified email would hand the
 *                 account to anyone able to mint a token for it.
 *   "rethrow"   - not a collision this knows how to handle.
 */
export const upsertRecovery = (error, decoded) => {
  if (duplicateKeyOn(error, "firebaseUid")) return "retry-uid";

  if (duplicateKeyOn(error, "email")) {
    return decoded?.email_verified === true ? "adopt" : "reject";
  }

  return "rethrow";
};
