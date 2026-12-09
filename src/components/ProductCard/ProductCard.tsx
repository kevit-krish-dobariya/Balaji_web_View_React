import { useEffect, useReducer, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Product } from '../../types/product';
import type { ProductGroup } from '../../types/productGroup';
import { useOrder } from '../../contexts/OrderContext';
import { useToast } from '../../contexts/ToastContext';
import { getGroupImage } from '../../utils/getGroupImage';
import { indianCurrency } from '../../utils/indianCurrency';
import { digitsOnlyKeyDown } from '../../utils/digitsOnly';
import './ProductCard.css';

// ── Shared across every card (module-level, like the Angular statics) ──

// Runs the first queued activation right away and staggers any others
// queued around the same time, so a burst of simultaneously-visible cards
// (e.g. on initial page load) doesn't have them all start fetching their
// video at once and split the same limited mobile-data pipe.
const ACTIVATION_STAGGER_MS = 180;
const pendingActivations: Array<() => void> = [];
let activationTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleActivation(run: () => void): void {
  pendingActivations.push(run);
  if (activationTimer !== null) {
    return; // a drain loop is already running
  }
  const drain = () => {
    const next = pendingActivations.shift();
    next?.();
    activationTimer =
      pendingActivations.length > 0 ? setTimeout(drain, ACTIVATION_STAGGER_MS) : null;
  };
  drain();
}

// On the next real touch/click anywhere on the page, retries play() for
// every video still waiting on one. Registered once for the whole app,
// since the gesture that satisfies the WebView's policy is global.
let autoplayUnlockAttached = false;
const pendingAutoplay = new Map<HTMLVideoElement, () => void>();

function ensureAutoplayUnlockListener(): void {
  if (autoplayUnlockAttached) {
    return;
  }
  autoplayUnlockAttached = true;
  const retryPending = () => {
    for (const retry of Array.from(pendingAutoplay.values())) {
      retry();
    }
  };
  // touchstart fires at the start of an ordinary scroll drag too, not just
  // on taps, so in practice a retry is never far behind a card scrolling
  // into view.
  document.addEventListener('touchstart', retryPending, { passive: true });
  document.addEventListener('click', retryPending);
}

// Chrome's autoplay policy rejects play() with NotAllowedError unless the
// <video> is genuinely muted — the `muted` attribute on a dynamically
// created element doesn't reliably set the underlying `.muted` property
// (React in particular never reflects it as an attribute), so it's forced
// directly here.
//
// The WhatsApp iOS in-app browser (WKWebView) goes further and rejects
// every play() — even a muted one — unless it happens inside a genuine
// touch; a card scrolling into view has no such touch behind it. There's
// no code-side way around that, so a rejected play() is queued and retried
// on the next real touch/click anywhere on the page.
function forcePlayMuted(video: HTMLVideoElement): void {
  video.muted = true;
  video
    .play()
    .then(() => {
      pendingAutoplay.delete(video);
    })
    .catch(() => {
      ensureAutoplayUnlockListener();
      pendingAutoplay.set(video, () => forcePlayMuted(video));
    });
}

// Only one scroll-overshoot watcher is ever active app-wide.
let cancelPendingScrollWatch: (() => void) | undefined;

function isAnyQtyInputFocused(): boolean {
  const el = document.activeElement;
  return el instanceof HTMLInputElement && el.classList.contains('qty-input');
}

function formatMrp(mrp: string | number): string {
  const num = typeof mrp === 'string' ? parseFloat(mrp) : mrp;
  if (isNaN(num)) return '';
  return num.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

type QtyField = 'orderBoxBunch' | 'orderPatti' | 'orderPacket';

interface ProductCardProps {
  group: ProductGroup;
}

export function ProductCard({ group }: ProductCardProps) {
  const { onQtyChange } = useOrder();
  const { show: showToast } = useToast();

  const hostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [cardFocused, setCardFocused] = useState(false);
  const [focusedProduct, setFocusedProduct] = useState<Product | null>(null);
  const [videoInView, setVideoInView] = useState(false);

  // Mirrors of the state above for synchronous reads inside timeouts and
  // media-event handlers, where a captured state value would be stale.
  const cardFocusedRef = useRef(false);
  const focusedProductRef = useRef<Product | null>(null);
  const playingFromMidRef = useRef(false);
  // The video's src is driven imperatively (never through a JSX prop):
  // if React re-wrote `src` on a later render, the browser would restart
  // the load and abort whatever play() was already in flight.
  const currentSrcRef = useRef('');

  // Quantities live directly on the product objects (shared with the order
  // context), so a re-render has to be requested explicitly after editing.
  const [, forceRender] = useReducer((n: number) => n + 1, 0);

  // Only create the <video> (and let it load) once the card is actually
  // near the viewport — avoids every product in a long list loading at once.
  useEffect(() => {
    if (!group.isVideo || !hostRef.current) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          scheduleActivation(() => setVideoInView(true));
        }
      },
      // Kept tight so far-off cards don't all start fetching their videos
      // at once and starve the ones actually about to be seen.
      { rootMargin: '120px 0px' },
    );
    observer.observe(hostRef.current);
    return () => observer.disconnect();
  }, [group.isVideo]);

  // Once the <video> element exists: point it at the right clip and play
  // the complete clip once as the initial preview (no poster to fall back
  // on, so this is what shows real decoded motion instead of a blank box).
  useEffect(() => {
    const video = videoRef.current;
    if (!videoInView || !video) {
      return;
    }
    video.setAttribute('muted', '');
    video.muted = true;
    const src = getGroupImage(group, focusedProductRef.current);
    currentSrcRef.current = src;
    video.src = src;

    // Skip the preview if the user already focused an input before this ran.
    if (!cardFocusedRef.current) {
      video.currentTime = 0.01;
      forcePlayMuted(video);
    }

    return () => {
      pendingAutoplay.delete(video);
    };
  }, [videoInView, group]);

  const onImageInteraction = () => {
    // (click) covers mobile webview taps, (mouseenter) covers hovering on a
    // PC browser, where a tap never happens at all.
    const video = videoRef.current;
    if (!video) {
      return;
    }
    playingFromMidRef.current = false;
    video.currentTime = 0.01;
    forcePlayMuted(video);
  };

  const onInputFocus = (product: Product) => {
    const previousSrc = currentSrcRef.current;
    const firstFocus = !cardFocusedRef.current;

    focusedProductRef.current = product;
    cardFocusedRef.current = true;
    setFocusedProduct(product);
    setCardFocused(true);

    const video = videoRef.current;
    if (!video) {
      return;
    }

    const newSrc = getGroupImage(group, product);
    const sourceChanged = !!newSrc && newSrc !== previousSrc;

    if (!firstFocus && !sourceChanged) {
      return;
    }

    playingFromMidRef.current = false;

    if (sourceChanged) {
      currentSrcRef.current = newSrc;
      video.src = newSrc;
      // WebKit (the WhatsApp in-app browser on iOS) doesn't reliably pick
      // up a src swap from just the property assignment — play() can
      // silently keep running the old resource unless load() is called
      // explicitly to force it to pull in the new one.
      video.load();
    }
    video.currentTime = 0;
    forcePlayMuted(video);
  };

  const onInputBlur = () => {
    focusedProductRef.current = null;
    setTimeout(() => {
      // Focus moved to another field in this same card — onInputFocus has
      // already re-set the ref by the time this runs.
      if (focusedProductRef.current) {
        return;
      }
      cardFocusedRef.current = false;
      setCardFocused(false);
      setFocusedProduct(null);

      const video = videoRef.current;
      if (video) {
        playingFromMidRef.current = true;
        // Leaving a big-SKU field reverts to the regular clip.
        const newSrc = getGroupImage(group, null);
        if (newSrc && newSrc !== currentSrcRef.current) {
          currentSrcRef.current = newSrc;
          video.src = newSrc;
          video.load();
        }
        // video.duration can still be NaN here if metadata hasn't loaded
        // yet (e.g. a very quick focus-then-blur, or the src swap above) —
        // assigning a non-finite value to currentTime throws, so fall back
        // to the start rather than crashing this handler.
        video.currentTime = Number.isFinite(video.duration) ? video.duration / 2 : 0;
        forcePlayMuted(video);
      }
      if (!isAnyQtyInputFocused()) {
        correctScrollOnOvershoot();
      }
    }, 0);
  };

  // The WebView scrolls the page ~100px further down of its own accord
  // sometime during/after the keyboard-close transition, re-hiding this
  // card behind the sticky header. React to the actual 'scroll' event and
  // correct once — only one watcher is ever active app-wide, it unhooks
  // itself the instant it corrects (so it never fights normal scrolling
  // afterward), and the rect check is rAF-throttled to avoid forcing a
  // layout read on every raw scroll tick.
  const correctScrollOnOvershoot = () => {
    cancelPendingScrollWatch?.();

    const header = document.querySelector('.header') as HTMLElement | null;
    const headerHeight = header?.getBoundingClientRect().height ?? 170;
    let rafId: number | null = null;

    const cleanup = () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timeoutId);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (cancelPendingScrollWatch === cleanup) {
        cancelPendingScrollWatch = undefined;
      }
    };

    const check = () => {
      rafId = null;
      if (cardFocusedRef.current || !hostRef.current) {
        return;
      }
      const rect = hostRef.current.getBoundingClientRect();
      if (rect.top < headerHeight) {
        window.scrollBy(0, rect.top - headerHeight - 8);
        cleanup(); // corrected — stop watching immediately
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(check);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    // Assigned before the first check() — check() can call cleanup()
    // synchronously, which reads timeoutId.
    const timeoutId = setTimeout(cleanup, 600);
    cancelPendingScrollWatch = cleanup;
    check(); // in case the overshoot already happened before we attached this
  };

  // The clip's first half is the "packet opens" intro, the second half is
  // a settled/zoomed shot shown after a blur. The mid-point pause only
  // applies to the focused state (so typing a quantity holds on the intro
  // frame) — the idle preview plays the complete clip once, straight
  // through to the end, so this intentionally does nothing while idle.
  const onVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || playingFromMidRef.current || !cardFocusedRef.current) {
      return;
    }
    if (video.currentTime >= video.duration / 2) {
      video.pause();
    }
  };

  const onVideoEnded = () => {
    const video = videoRef.current;
    if (video && playingFromMidRef.current) {
      // The "settling" second-half (shown after a blur) just finished —
      // reset and rest there; it plays again on the next focus/blur.
      playingFromMidRef.current = false;
      video.pause();
      video.currentTime = 0;
    }
  };

  const onQtyInput = (product: Product, field: QtyField) => (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    product[field] = raw === '' ? undefined : Number(raw);
    onQtyChange();
    forceRender();
  };

  const groupHasNewItem = group.products.some((p) => p.newItem);

  const qtyInput = (
    product: Product,
    field: QtyField,
    maxDigits: number,
    max: number,
    disabled: boolean,
  ) => {
    const value = product[field];
    return (
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        step={1}
        value={value ?? ''}
        onChange={onQtyInput(product, field)}
        onFocus={() => onInputFocus(product)}
        onBlur={onInputBlur}
        onKeyDown={digitsOnlyKeyDown(maxDigits, showToast)}
        className={`qty-input${(value || 0) > 0 ? ' has-value' : ''}`}
        disabled={disabled}
      />
    );
  };

  return (
    <div className="pc-host" ref={hostRef}>
      <div className={`product-card${cardFocused ? ' card-focused' : ''}`}>
        <div
          className="product-image"
          onClick={onImageInteraction}
          onMouseEnter={onImageInteraction}
        >
          {group.isVideo && videoInView && (
            <video
              ref={videoRef}
              muted
              playsInline
              preload="metadata"
              onTimeUpdate={onVideoTimeUpdate}
              onEnded={onVideoEnded}
            ></video>
          )}
          <span className="segment-badge">{group.flavorEn}</span>
          {groupHasNewItem && <span className="new-sticker">✨ NEW</span>}
        </div>

        <div className="product-details">
          <div className="product-total">
            {group.hasBox && (
              <span>
                BOX: <strong>{group.groupBox || 0}</strong>
              </span>
            )}
            {group.hasPatti && (
              <span>
                PATTI: <strong>{group.groupPatti || 0}</strong>
              </span>
            )}
            {group.hasPkt && (
              <span>
                PKT: <strong>{group.groupPkt || 0}</strong>
              </span>
            )}
            <span className="group-total-amount">
              <strong>₹{indianCurrency(group.groupTotal)}</strong>
            </span>
          </div>
          <div className="flavor-name">
            {group.flavorEn}
            {group.flavorHi && (
              <span className="flavor-hi-inline"> | {group.flavorHi}</span>
            )}
          </div>

          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>MRP</th>
                  <th>Rate</th>
                  <th>WT(g)</th>
                  {group.hasBox && (
                    <th>
                      BOX
                      <br />
                      <span className="th-bunch">
                        ({focusedProduct ? focusedProduct.boxBunch : 'xx'})
                      </span>
                    </th>
                  )}
                  {group.hasPatti && (
                    <th>
                      PATTI
                      <br />
                      <span className="th-bunch">
                        ({focusedProduct ? focusedProduct.patti : 'xx'})
                      </span>
                    </th>
                  )}
                  {group.hasPkt && <th>PKT</th>}
                </tr>
              </thead>
              <tbody>
                {group.products.map((p) => (
                  <tr key={p.productId} className={p.newItem ? 'new-item-row' : undefined}>
                    <td className="mrp-cell">₹{formatMrp(p.MRP)}</td>
                    <td>₹{indianCurrency(p.unitPrice)}</td>
                    <td>
                      {p.weight}g
                      {p.newItem && <span className="new-badge">NEW</span>}
                    </td>
                    {group.hasBox && (
                      <td>{qtyInput(p, 'orderBoxBunch', 2, 99, p.boxBunch === 0)}</td>
                    )}
                    {group.hasPatti && (
                      <td>{qtyInput(p, 'orderPatti', 3, 999, p.patti === 0)}</td>
                    )}
                    {group.hasPkt && (
                      <td>{qtyInput(p, 'orderPacket', 3, 999, p.packet === 0)}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
