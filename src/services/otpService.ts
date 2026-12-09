import { apiPost } from './productApiService';

// The encrypted link payload, saved by AuthContext after decrypting it. The
// OTP APIs take this instead of a raw number so the backend reads the number
// from the link, not from the client.
export const LINK_TOKEN_KEY = 'linkToken';

function getLinkToken(): string {
  const token = sessionStorage.getItem(LINK_TOKEN_KEY);
  if (!token) {
    throw new Error('Missing link token');
  }
  return token;
}

// Sends a fresh OTP to the number in the link (via WhatsApp). Every call,
// including a resend, invalidates the previous OTP.
export async function sendOtp(): Promise<void> {
  await apiPost<{ success: boolean; expirationTime: number }>('/custom/balaji/otp/send', {
    token: getLinkToken(),
  });
}

// Resolves false for a wrong/expired OTP; rejects only when the check itself
// could not be done.
export async function verifyOtp(otp: string): Promise<boolean> {
  const response = await apiPost<{ success: boolean; verified: boolean }>('/custom/balaji/otp/verify', {
    token: getLinkToken(),
    otp,
  });
  return response.verified === true;
}
