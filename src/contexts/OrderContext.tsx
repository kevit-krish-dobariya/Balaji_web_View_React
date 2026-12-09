import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { Product } from '../types/product';
import type { OrderPreviewRow, ProductGroup } from '../types/productGroup';
import {
  productApiService,
  type CreateOrderPayload,
  type OrderAcknowledgementPayload,
  type SubmitOrderResponse,
} from '../services/productApiService';
import { useToast } from './ToastContext';

const STORAGE_KEY = 'balaji_order_quantities';
const CART_KEY = 'balaji_cart_mode';

export type SortOrder = 'none' | 'asc' | 'desc';

interface GrandTotals {
  grandQty: number;
  grandAmt: number;
  grandBox: number;
  grandPatti: number;
  grandPkt: number;
}

const EMPTY_TOTALS: GrandTotals = {
  grandQty: 0,
  grandAmt: 0,
  grandBox: 0,
  grandPatti: 0,
  grandPkt: 0,
};

interface OrderContextValue extends GrandTotals {
  productGroups: ProductGroup[];
  segments: string[];
  activeSegment: string;
  searchTerm: string;
  sortOrder: SortOrder;
  isCartMode: boolean;
  loading: boolean;
  error: string | null;
  setSearchTerm: (term: string) => void;
  setSort: (order: SortOrder) => void;
  setSegment: (segment: string) => void;
  toggleCart: () => void;
  onQtyChange: () => void;
  buildPreviewRows: () => OrderPreviewRow[];
  clearOrder: () => void;
  submitOrder: () => Promise<SubmitOrderResponse>;
}

const OrderContext = createContext<OrderContextValue | null>(null);

type SavedQuantities = Record<
  string,
  { orderBoxBunch?: number; orderPatti?: number; orderPacket?: number }
>;

function restoreQuantities(products: Product[]): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    console.warn('localStorage unavailable, order quantities not restored.', e);
  }
  if (!saved) return;
  try {
    const data: SavedQuantities = JSON.parse(saved);
    for (const p of products) {
      if (data[p.productId]) {
        p.orderBoxBunch = data[p.productId].orderBoxBunch;
        p.orderPatti = data[p.productId].orderPatti;
        p.orderPacket = data[p.productId].orderPacket;
      }
    }
  } catch (e) {
    console.warn('Corrupt order data in localStorage, discarding.', e);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (removeErr) {
      console.warn(
        'Failed to remove corrupt order data from localStorage.',
        removeErr,
      );
    }
  }
}

function persistQuantities(products: Product[]): void {
  const data: SavedQuantities = {};
  for (const p of products) {
    if (
      (p.orderBoxBunch || 0) > 0 ||
      (p.orderPatti || 0) > 0 ||
      (p.orderPacket || 0) > 0
    ) {
      data[p.productId] = {
        orderBoxBunch: p.orderBoxBunch,
        orderPatti: p.orderPatti,
        orderPacket: p.orderPacket,
      };
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save order quantities to localStorage.', e);
  }
}

function buildGroups(products: Product[]): ProductGroup[] {
  const groupMap = new Map<string, ProductGroup>();
  for (const p of products) {
    if (!groupMap.has(p.falvourEn)) {
      groupMap.set(p.falvourEn, {
        flavorEn: p.falvourEn,
        flavorHi: p.falvourHi,
        flavorGu: p.falvourGu ?? '',
        segment: p.Segment,
        segments: [p.Segment],
        // Some products only carry the zipper-pack variants (no plain
        // regularImageURL/gifImageURL at all) — fall back to those rather
        // than ending up with a broken image / no gif.
        imageURL: p.regularImageURL ?? p.zipperImageURL ?? '',
        gifImageURL: undefined,
        zipperImageURL: p.zipperImageURL,
        zipperGifImageURL: undefined,
        isVideo: false,
        flavourSequence: p.flavour_Sequence ?? 0,
        products: [],
        groupTotal: 0,
        groupQty: 0,
        groupBox: 0,
        groupPatti: 0,
        groupPkt: 0,
        hasBox: false,
        hasPatti: false,
        hasPkt: false,
        boxBunchLabel: 0,
        pattiLabel: 0,
      });
    }
    const grp = groupMap.get(p.falvourEn)!;
    grp.products.push(p);
    if (!grp.segments.includes(p.Segment)) {
      grp.segments.push(p.Segment);
    }
  }
  // A flavor's products can span multiple pack sizes (e.g. Small Pack,
  // Big Pack, Family Pack). Picking gifImageURL/zipperGifImageURL only
  // from whichever product happened to be first in the API response
  // silently dropped a pack size's own gif whenever it wasn't that first
  // product — so search every product in the group for these two fields.
  for (const grp of groupMap.values()) {
    grp.gifImageURL = grp.products.find((p) => p.gifImageURL)?.gifImageURL;
    grp.zipperGifImageURL = grp.products.find(
      (p) => p.zipperGifImageURL,
    )?.zipperGifImageURL;
    grp.isVideo = !!(grp.gifImageURL || grp.zipperGifImageURL);
  }
  const groups = Array.from(groupMap.values()).sort(
    (a, b) => a.flavourSequence - b.flavourSequence,
  );
  for (const group of groups) {
    group.hasBox = group.products.some((p) => p.boxBunch > 0);
    group.hasPatti = group.products.some((p) => p.patti > 0);
    group.hasPkt = group.products.some((p) => p.packet > 0);
    group.boxBunchLabel =
      group.products.find((p) => p.boxBunch > 0)?.boxBunch ?? 0;
    group.pattiLabel = group.products.find((p) => p.patti > 0)?.patti ?? 0;
  }
  return groups;
}

// Recomputes every group's own running totals in place (each ProductCard
// reads these straight off its group object) and returns the grand totals
// across all groups for the header.
function recalcTotals(groups: ProductGroup[]): GrandTotals {
  let qty = 0,
    amt = 0,
    box = 0,
    patti = 0,
    pkt = 0;

  for (const group of groups) {
    group.groupTotal = 0;
    group.groupQty = 0;
    group.groupBox = 0;
    group.groupPatti = 0;
    group.groupPkt = 0;
    for (const p of group.products) {
      const bb = p.orderBoxBunch || 0;
      const pt = p.orderPatti || 0;
      const pktVal = p.orderPacket || 0;
      const totalUnits = bb * p.boxBunch + pt * (p.patti || 0) + pktVal;
      const a = totalUnits > 0 ? totalUnits * p.unitPrice : 0;
      group.groupTotal += a;
      group.groupQty += bb + pt + pktVal;
      group.groupBox += bb;
      group.groupPatti += pt;
      group.groupPkt += pktVal;
      qty += bb + pt + pktVal;
      amt += a;
      box += bb;
      patti += pt;
      pkt += pktVal;
    }
  }

  return {
    grandQty: qty,
    grandAmt: amt,
    grandBox: box,
    grandPatti: patti,
    grandPkt: pkt,
  };
}

function buildPreviewRowsFrom(groups: ProductGroup[]): OrderPreviewRow[] {
  const rows: OrderPreviewRow[] = [];
  for (const group of groups) {
    for (const p of group.products) {
      const bb = p.orderBoxBunch || 0;
      const pt = p.orderPatti || 0;
      const pkt = p.orderPacket || 0;
      if (bb > 0 || pt > 0 || pkt > 0) {
        const totalUnits = bb * p.boxBunch + pt * (p.patti || 0) + pkt;
        const baseAmt = totalUnits * p.unitPrice;
        rows.push({
          flavorEn: p.falvourEn,
          productCode: p.productCode,
          productName: p.productName,
          mrp: p.MRP,
          unitPrice: p.unitPrice,
          weight: p.weight,
          boxBunchQty: bb,
          pattiQty: pt,
          packetQty: pkt,
          boxBunch: p.boxBunch || 0,
          pattiSize: p.patti || 0,
          amount: baseAmt,
          gstPercentage: p.gstPercentage,
          gstAmount: (baseAmt * p.gstPercentage) / 100,
        });
      }
    }
  }
  return rows;
}

function hasAnyQuantity(p: Product): boolean {
  return (
    (p.orderBoxBunch || 0) > 0 ||
    (p.orderPatti || 0) > 0 ||
    (p.orderPacket || 0) > 0
  );
}

function isPageReload(): boolean {
  const navEntry = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  return navEntry?.type === 'reload';
}

export function OrderProvider({ children }: { children: ReactNode }) {
  const { show: showToast } = useToast();

  const [allGroups, setAllGroups] = useState<ProductGroup[]>([]);
  const allGroupsRef = useRef<ProductGroup[]>([]);
  const allProductsRef = useRef<Product[]>([]);

  const [segments, setSegments] = useState<string[]>([]);
  const [totals, setTotals] = useState<GrandTotals>(EMPTY_TOTALS);
  const [searchTerm, setSearchTermState] = useState('');
  const [activeSegment, setActiveSegment] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<SortOrder>('none');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isCartMode, setIsCartMode] = useState<boolean>(() => {
    // A fresh visit (not a reload) starts with a clean slate — same as the
    // Angular AppComponent clearing the order on every non-reload load.
    if (!isPageReload()) {
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(CART_KEY);
      } catch (e) {
        console.warn('Failed to clear order data from localStorage.', e);
      }
      return false;
    }
    try {
      return localStorage.getItem(CART_KEY) === 'true';
    } catch (e) {
      console.warn('localStorage unavailable, cart mode defaulting to false.', e);
      return false;
    }
  });

  const sessionRef = useRef({
    dealerId: sessionStorage.getItem('dealerId') ?? '',
    retailerId: sessionStorage.getItem('retailerId') ?? '',
    retailerName: sessionStorage.getItem('retailerName') ?? '',
    dealerName: sessionStorage.getItem('dealerName') ?? '',
  });

  const fetchStartedRef = useRef(false);

  useEffect(() => {
    // StrictMode double-invokes effects in development — fetch only once.
    if (fetchStartedRef.current) {
      return;
    }
    fetchStartedRef.current = true;

    setLoading(true);
    setError(null);
    productApiService
      .fetchProducts(sessionRef.current.dealerId)
      .then((response) => {
        const products = (response.products ?? []).map((p) => ({
          ...p,
          orderBoxBunch: undefined,
          orderPatti: undefined,
          orderPacket: undefined,
        }));
        restoreQuantities(products);
        const groups = buildGroups(products);
        allProductsRef.current = products;
        allGroupsRef.current = groups;
        setAllGroups(groups);
        setSegments([
          'ALL',
          'NEW',
          ...Array.from(new Set(products.map((p) => p.Segment))),
        ]);
        setTotals(recalcTotals(groups));
      })
      .catch((err) => {
        console.error('Failed to load products from API', err);
        setError('Failed to load products. Please try again.');
      })
      .finally(() => setLoading(false));
  }, []);

  const productGroups = useMemo(() => {
    const term = searchTerm.toLowerCase();
    let filtered = allGroups.filter((group) => {
      const matchesTerm =
        group.flavorEn.toLowerCase().includes(term) ||
        group.products.some((p) => p.productName.toLowerCase().includes(term));
      const matchesSegment =
        activeSegment === 'ALL' ||
        (activeSegment === 'NEW'
          ? group.products.some((p) => p.newItem)
          : group.segments.includes(activeSegment));
      const matchesCart =
        !isCartMode || group.products.some(hasAnyQuantity);
      return matchesTerm && matchesSegment && matchesCart;
    });
    if (sortOrder === 'asc') {
      filtered = [...filtered].sort((a, b) => a.flavorEn.localeCompare(b.flavorEn));
    } else if (sortOrder === 'desc') {
      filtered = [...filtered].sort((a, b) => b.flavorEn.localeCompare(a.flavorEn));
    }
    return filtered;
    // Quantities aren't a dependency on purpose: like the Angular version,
    // the list is only re-filtered on search/segment/sort/cart-mode
    // changes, not on every quantity keystroke (so zeroing a quantity in
    // cart mode doesn't yank the card away mid-edit).
  }, [allGroups, searchTerm, activeSegment, sortOrder, isCartMode]);

  const setSearchTerm = useCallback((term: string) => {
    setSearchTermState(term);
  }, []);

  const setSort = useCallback((order: SortOrder) => {
    setSortOrder(order);
  }, []);

  const setSegment = useCallback((segment: string) => {
    // Clicking the already-active tag again deselects it back to "ALL"
    // instead of staying stuck on it.
    setActiveSegment((current) =>
      current === segment && segment !== 'ALL' ? 'ALL' : segment,
    );
  }, []);

  const toggleCart = useCallback(() => {
    setIsCartMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(CART_KEY, String(next));
      } catch (e) {
        console.warn('Failed to persist cart mode to localStorage.', e);
      }
      return next;
    });
  }, []);

  const onQtyChange = useCallback(() => {
    setTotals(recalcTotals(allGroupsRef.current));
    persistQuantities(allProductsRef.current);
  }, []);

  const buildPreviewRows = useCallback(
    () => buildPreviewRowsFrom(allGroupsRef.current),
    [],
  );

  const clearOrder = useCallback(() => {
    for (const p of allProductsRef.current) {
      p.orderBoxBunch = undefined;
      p.orderPatti = undefined;
      p.orderPacket = undefined;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(CART_KEY);
    } catch (e) {
      console.warn('Failed to clear order data from localStorage.', e);
    }
    setIsCartMode(false);
    setTotals(recalcTotals(allGroupsRef.current));
  }, []);

  const submitOrder = useCallback(async (): Promise<SubmitOrderResponse> => {
    const previewRows = buildPreviewRowsFrom(allGroupsRef.current);
    const products = previewRows
      .map((row) => {
        const units: CreateOrderPayload['products'][0]['units'] = [];
        if (row.packetQty > 0)
          units.push({ unitType: 'Packet', quantity: row.packetQty });
        if (row.pattiQty > 0)
          units.push({ unitType: 'Patti', quantity: row.pattiQty });
        if (row.boxBunchQty > 0)
          units.push({ unitType: 'Box Bunch', quantity: row.boxBunchQty });
        return {
          productCode: row.productCode,
          productName: row.productName,
          units,
        };
      })
      .filter((p) => p.units.length > 0);

    const session = sessionRef.current;
    const payload: CreateOrderPayload = {
      retailerId: session.retailerId,
      dealerId: session.dealerId,
      products,
      source: 'WhatsApp',
    };

    const response = await productApiService.submitOrder(payload);

    const today = new Date();
    const orderDate = [
      String(today.getDate()).padStart(2, '0'),
      String(today.getMonth() + 1).padStart(2, '0'),
      today.getFullYear(),
    ].join('/');

    const acknowledgement: OrderAcknowledgementPayload = {
      name: session.retailerName,
      distributorName: session.dealerName,
      orderNumber: response.order_ID,
      orderDate,
      contactNumber: sessionStorage.getItem('contactNumber') ?? '',
      total_amount_inr: Math.round(
        previewRows.reduce((sum, row) => sum + row.amount, 0),
      ),
      items: previewRows.map((row) => ({
        item_name: row.productName,
        box_qty: row.boxBunchQty,
        patti_qty: row.pattiQty,
        pkt_qty: row.packetQty,
        amount_inr: Math.round(row.amount),
      })),
    };

    try {
      await productApiService.generateOrderAcknowledgement(acknowledgement);
    } catch (err) {
      // The order itself already succeeded — don't fail the whole
      // submission just because the acknowledgement PDF couldn't be
      // generated.
      console.error('Failed to generate order acknowledgement', err);
      showToast(
        'Order placed, but the confirmation PDF could not be generated. Contact support if it does not arrive.',
      );
    }

    return response;
  }, [showToast]);

  const value: OrderContextValue = {
    ...totals,
    productGroups,
    segments,
    activeSegment,
    searchTerm,
    sortOrder,
    isCartMode,
    loading,
    error,
    setSearchTerm,
    setSort,
    setSegment,
    toggleCart,
    onQtyChange,
    buildPreviewRows,
    clearOrder,
    submitOrder,
  };

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export function useOrder(): OrderContextValue {
  const ctx = useContext(OrderContext);
  if (!ctx) {
    throw new Error('useOrder must be used within an OrderProvider');
  }
  return ctx;
}
