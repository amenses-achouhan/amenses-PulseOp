import * as argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

/**
 * Hash plain text password using argon2id.
 * Security: Never logs or outputs plain password anywhere.
 */
export async function hash(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

/**
 * Verify plain text password against argon2id hash.
 */
export async function verify(
  hashValue: string,
  plainPassword: string,
): Promise<boolean> {
  try {
    return await argon2.verify(hashValue, plainPassword, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}