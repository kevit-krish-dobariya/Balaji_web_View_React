import type { KeyboardEvent } from 'react';

const ALLOWED_KEYS = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'Tab',
];

// Returns an onKeyDown handler for a quantity <input> — the equivalent of
// the Angular [appDigitsOnly]="n" directive: blocks anything that isn't a
// digit/navigation key, and caps the value at `maxDigits` digits, showing
// a toast when the cap is hit.
export function digitsOnlyKeyDown(
  maxDigits: number,
  showToast: (message: string) => void,
) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (!ALLOWED_KEYS.includes(event.key)) {
      event.preventDefault();
      return;
    }
    const input = event.currentTarget;
    const isDigit = event.key >= '0' && event.key <= '9';
    if (isDigit && input.value.length >= maxDigits) {
      event.preventDefault();
      showToast(
        `Max ${maxDigits} digit${maxDigits > 1 ? 's' : ''} allowed (0–${'9'.repeat(maxDigits)})`,
      );
    }
  };
}
