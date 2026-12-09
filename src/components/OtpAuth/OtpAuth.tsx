import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ClipboardEvent, KeyboardEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { sendOtp, verifyOtp } from '../../services/otpService';
import './OtpAuth.css';

const OTP_LENGTH = 6;
const MAX_RESENDS = 2;
const RESEND_COOLDOWN_SECONDS = 30;

const emptyDigits = () => Array<string>(OTP_LENGTH).fill('');

function formatNumber(n: string): string {
  if (n.length === 12 && n.startsWith('91')) {
    return `+91 ${n.slice(2, 7)} ${n.slice(7)}`;
  }
  return n;
}

// WhatsApp glyph, white on the green Send button.
function WhatsAppIcon() {
  return (
    <svg className="otp-btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"
      />
    </svg>
  );
}

export function OtpAuth() {
  const { contactNumber, completeOtpVerification } = useAuth();
  const number = contactNumber ?? '';
  const displayNumber = formatNumber(number);

  const [step, setStep] = useState<'send' | 'verify'>('send');
  const [digits, setDigits] = useState<string[]>(emptyDigits);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendsLeft, setResendsLeft] = useState(MAX_RESENDS);
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const boxRefs = useRef<Array<HTMLInputElement | null>>([]);

  const otpComplete = digits.every((d) => d !== '');

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const focusBox = (index: number) => {
    const box = boxRefs.current[index];
    box?.focus();
    box?.select();
  };

  const requestOtp = async (onSent: () => void) => {
    setSending(true);
    setErrorMsg('');
    try {
      await sendOtp();
      onSent();
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      console.error('Send OTP failed', err);
      setErrorMsg('Could not send OTP. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const onSendOtp = () =>
    requestOtp(() => {
      setStep('verify');
      setInfoMsg(`OTP sent on WhatsApp to ${displayNumber}`);
      setTimeout(() => focusBox(0));
    });

  const onResendOtp = () => {
    if (resendsLeft <= 0 || cooldown > 0 || sending) {
      return;
    }
    requestOtp(() => {
      setResendsLeft((n) => n - 1);
      setDigits(emptyDigits());
      setInfoMsg(`OTP resent on WhatsApp to ${displayNumber}`);
      setTimeout(() => focusBox(0));
    });
  };

  const onVerifyOtp = async () => {
    if (!otpComplete || verifying) {
      return;
    }
    setVerifying(true);
    setErrorMsg('');
    try {
      const ok = await verifyOtp(digits.join(''));
      if (ok) {
        completeOtpVerification();
        return;
      }
      setErrorMsg('Incorrect OTP. Please try again.');
      setDigits(emptyDigits());
      setTimeout(() => focusBox(0));
    } catch (err) {
      console.error('Verify OTP failed', err);
      setErrorMsg('Could not verify OTP. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const fillFrom = (start: number, typed: string) => {
    const next = [...digits];
    let i = start;
    for (const d of typed) {
      if (i >= OTP_LENGTH) break;
      next[i++] = d;
    }
    setDigits(next);
    setErrorMsg('');
    setTimeout(() => focusBox(Math.min(i, OTP_LENGTH - 1)));
  };

  const onDigitChange = (index: number) => (e: ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value.replace(/\D/g, '');
    // More than one digit at once means paste or iOS/Android SMS autofill
    // dropping the whole code into this box — spread it across the boxes.
    if (typed.length > 1) {
      fillFrom(index, typed);
      return;
    }
    const next = [...digits];
    next[index] = typed;
    setDigits(next);
    setErrorMsg('');
    if (typed && index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const onDigitKeyDown = (index: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      focusBox(index - 1);
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      focusBox(index + 1);
    } else if (e.key === 'Enter') {
      onVerifyOtp();
    }
  };

  const onPaste = (index: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) {
      return;
    }
    e.preventDefault();
    fillFrom(index, pasted);
  };

  let resendLabel = sending ? 'Sending...' : '↻ Resend OTP';
  if (resendsLeft === 0) {
    resendLabel = 'No resends left';
  } else if (cooldown > 0) {
    resendLabel = `Resend OTP in ${cooldown}s`;
  }

  return (
    <div className="otp-host">
      <div className="otp-page">
        {/* Same yellow brand row as the product-list header. */}
        <header className="otp-brand">
          <img
            src={`${import.meta.env.BASE_URL}assets/images/balaji-new-logo.svg`}
            alt="Balaji Wafers"
            className="otp-logo"
          />
          <span className="otp-brand-chip">🔒 Secure Login</span>
        </header>

        <main className="otp-body">
          <div className="otp-card">
            <div className="otp-card-header">
              <div className="otp-icon">📱</div>
              <div>
                <h1 className="otp-title">Verify It's You</h1>
                <p className="otp-title-hi" lang="hi">
                  अपनी पहचान सत्यापित करें
                </p>
              </div>
            </div>

            <div className="otp-card-body">
              <p className="otp-subtitle">
                {step === 'send' ? (
                  <>
                    We'll send a one-time password (OTP) on <strong>WhatsApp</strong> to your
                    mobile number below.
                  </>
                ) : (
                  <>
                    Enter the {OTP_LENGTH}-digit OTP sent on <strong>WhatsApp</strong> to your
                    mobile number.
                  </>
                )}
              </p>

              <div className="otp-number-bar">
                <label className="otp-label" htmlFor="otp-phone">
                  Mobile Number
                </label>
                <input
                  id="otp-phone"
                  className="otp-phone"
                  type="tel"
                  value={displayNumber}
                  disabled
                  readOnly
                />
                <span className="otp-lock" aria-hidden="true">
                  🔒
                </span>
              </div>

              {step === 'send' && (
                <button
                  className="otp-btn"
                  onClick={onSendOtp}
                  disabled={sending || !number}
                >
                  {!sending && <WhatsAppIcon />}
                  {sending ? 'Sending OTP...' : 'Send OTP'}
                </button>
              )}

              {step === 'verify' && (
                <>
                  <div className="otp-field">
                    <label className="otp-label" htmlFor="otp-digit-1">
                      Enter OTP
                    </label>
                    <div className="otp-boxes">
                      {digits.map((digit, i) => (
                        <input
                          key={i}
                          ref={(el) => {
                            boxRefs.current[i] = el;
                          }}
                          id={i === 0 ? 'otp-digit-1' : undefined}
                          className={`otp-box${digit ? ' filled' : ''}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete={i === 0 ? 'one-time-code' : 'off'}
                          aria-label={`OTP digit ${i + 1}`}
                          value={digit}
                          onChange={onDigitChange(i)}
                          onKeyDown={onDigitKeyDown(i)}
                          onPaste={onPaste(i)}
                          onFocus={(e) => e.target.select()}
                        />
                      ))}
                    </div>
                  </div>

                  {infoMsg && !errorMsg && <p className="otp-sent-msg">✓ {infoMsg}</p>}

                  <button
                    className="otp-btn"
                    onClick={onVerifyOtp}
                    disabled={!otpComplete || verifying}
                  >
                    {verifying ? 'Verifying...' : '✅ Verify OTP'}
                  </button>
                </>
              )}

              {errorMsg && <p className="otp-error">⚠️ {errorMsg}</p>}
            </div>

            {step === 'verify' && (
              <div className="otp-resend-row">
                <span className="otp-attempts">
                  {resendsLeft} resend attempt{resendsLeft === 1 ? '' : 's'} left
                </span>
                <button
                  className="otp-link-btn"
                  onClick={onResendOtp}
                  disabled={cooldown > 0 || resendsLeft === 0 || sending}
                >
                  {resendLabel}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
