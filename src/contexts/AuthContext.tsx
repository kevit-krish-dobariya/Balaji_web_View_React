import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { productApiService } from '../services/productApiService';
import { LINK_TOKEN_KEY } from '../services/otpService';

export type AuthState = 'pending' | 'otp' | 'authorized' | 'unauthorized';

// Holds the number that passed OTP, in localStorage so every tab of this
// browser shares it (sessionStorage is per tab, so a new tab would re-prompt).
// It expires after 24h, and a different number (a new link) still has to
// verify.
const OTP_VERIFIED_KEY = 'otpVerified';
const OTP_VERIFIED_TTL_MS = 24 * 60 * 60 * 1000;

function isOtpVerified(contactNumber: string): boolean {
  try {
    const raw = localStorage.getItem(OTP_VERIFIED_KEY);
    if (!raw) {
      return false;
    }
    const { number, expiresAt } = JSON.parse(raw);
    if (Date.now() > expiresAt) {
      localStorage.removeItem(OTP_VERIFIED_KEY);
      return false;
    }
    return number === contactNumber;
  } catch {
    // Storage blocked or bad JSON: ask for the OTP again.
    return false;
  }
}

function markOtpVerified(contactNumber: string): void {
  try {
    localStorage.setItem(
      OTP_VERIFIED_KEY,
      JSON.stringify({ number: contactNumber, expiresAt: Date.now() + OTP_VERIFIED_TTL_MS }),
    );
  } catch {
    // Storage blocked: this tab is still authorized, other tabs will re-prompt.
  }
}

interface AuthContextValue {
  authState: AuthState;
  contactNumber: string | null;
  completeOtpVerification: () => void;
  clearContactNumber: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function decryptUrlParams(): Promise<void> {
  const rawToken = new URLSearchParams(window.location.search).get('aK7mQ2xP');
  const token = rawToken ? rawToken.replace(/ /g, '+') : rawToken;
  if (!token) {
    return;
  }

  try {
    const response = await productApiService.decryptPayload(token);
    sessionStorage.setItem(LINK_TOKEN_KEY, token);
    sessionStorage.setItem('dealerId', response.dealerId);
    sessionStorage.setItem('contactNumber', response.contactNumber);
    sessionStorage.setItem('retailerId', response.retailerId);
    sessionStorage.setItem('retailerName', response.name);
    sessionStorage.setItem('dealerName', response.distributorName);
  } catch (err) {
    console.error('decrypt call failed', err);
  }
}

function verify(): { authState: AuthState; contactNumber: string | null } {
  const userAgent = navigator.userAgent;
  const isWhatsApp = /\bWA(4A|iOS)\//i.test(userAgent);

  const contactNumber = sessionStorage.getItem('contactNumber');
  if (!contactNumber) {
    return { authState: 'unauthorized', contactNumber: null };
  }

  // Opened inside WhatsApp's in-app browser → straight in. Anywhere else
  // (desktop browser, or a mobile browser outside WhatsApp) the number
  // must be confirmed via OTP first.
  const needsOtp = !isWhatsApp;
  if (needsOtp && !isOtpVerified(contactNumber)) {
    return { authState: 'otp', contactNumber };
  }
  return { authState: 'authorized', contactNumber };
}

// Replaces Angular's APP_INITIALIZER (decrypt the URL payload before
// anything else) + AppComponent.ngOnInit (verify access). Anything that
// depends on the decrypted session data — the order/product fetch in
// particular — is only mounted once this resolves to 'authorized', so it
// can never run before dealerId etc. are in sessionStorage.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>('pending');
  const [contactNumber, setContactNumber] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    // StrictMode runs effects twice in development; the decrypt call
    // should only ever be made once per page load.
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    decryptUrlParams().then(() => {
      const result = verify();
      setContactNumber(result.contactNumber);
      setAuthState(result.authState);
    });
  }, []);

  // Another tab verified the same number while this one is on the OTP
  // screen: let this tab in too. (The storage event only fires in the other
  // tabs, never in the one that wrote.)
  useEffect(() => {
    if (authState !== 'otp' || !contactNumber) {
      return undefined;
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === OTP_VERIFIED_KEY && isOtpVerified(contactNumber)) {
        setAuthState('authorized');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [authState, contactNumber]);

  const completeOtpVerification = useCallback(() => {
    if (contactNumber) {
      markOtpVerified(contactNumber);
    }
    setAuthState('authorized');
  }, [contactNumber]);

  // Called after an order is submitted. Leaves the 24h OTP marker in place
  // on purpose, so the next link opened in this browser isn't re-prompted.
  const clearContactNumber = useCallback(() => {
    sessionStorage.removeItem('contactNumber');
    sessionStorage.removeItem(LINK_TOKEN_KEY);
    setContactNumber(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ authState, contactNumber, completeOtpVerification, clearContactNumber }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
