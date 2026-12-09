import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useOrder } from '../../contexts/OrderContext';
import { Header } from '../Header/Header';
import { ProductCard } from '../ProductCard/ProductCard';
import './ProductList.css';

// How many product cards (and their videos/images) are instantiated up
// front. Rendering the whole catalog at once means every near-viewport
// card's video starts fetching simultaneously — showing a first batch
// immediately and growing it as the user scrolls lets already-loaded
// products be used right away while the rest keeps loading.
const BATCH_SIZE = 12;

export function ProductList() {
  const { productGroups, grandQty, loading, error } = useOrder();
  const navigate = useNavigate();
  const { search } = useLocation();

  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [lastGroups, setLastGroups] = useState(productGroups);

  // Reset the reveal count whenever the filtered list itself changes (new
  // search/segment/cart-mode selection) so switching filters doesn't leave
  // a stale position from the previous list. Adjusting state during render
  // (rather than in an effect) avoids a flash of the old count.
  if (productGroups !== lastGroups) {
    setLastGroups(productGroups);
    setVisibleCount(BATCH_SIZE);
  }

  const hasMoreGroups = visibleCount < productGroups.length;

  useEffect(() => {
    if (!hasMoreGroups) {
      return;
    }
    const onWindowScroll = () => {
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 800;
      if (nearBottom) {
        setVisibleCount((count) => count + BATCH_SIZE);
      }
    };
    window.addEventListener('scroll', onWindowScroll);
    return () => window.removeEventListener('scroll', onWindowScroll);
  }, [hasMoreGroups]);

  // Carries the link's aK7mQ2xP param along, so any URL the user copies
  // still opens the same link (and never exposes the phone number).
  const showPreview = () => {
    navigate({ pathname: '/preview', search });
  };

  return (
    <>
      <Header />
      <div className="pl-host">
        {loading && (
          <div className="loader-overlay">
            <div className="loader-spinner"></div>
            <p>Loading products…</p>
          </div>
        )}

        {error && !loading && (
          <div className="error-banner">
            <p>⚠️ {error}</p>
          </div>
        )}

        {!loading && !error && (
          <>
            {grandQty > 0 && (
              <div className="bottom-bar">
                <button className="btn btn-continue" onClick={showPreview}>
                  🧾 &nbsp;View Order Summary &nbsp;→
                </button>
              </div>
            )}

            <main className="container">
              {productGroups.slice(0, visibleCount).map((group) => (
                <ProductCard key={group.flavorEn} group={group} />
              ))}
            </main>
          </>
        )}
      </div>
    </>
  );
}
