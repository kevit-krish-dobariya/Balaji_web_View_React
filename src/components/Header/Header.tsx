import { useEffect, useRef, useState } from 'react';
import { useOrder } from '../../contexts/OrderContext';
import type { SortOrder } from '../../contexts/OrderContext';
import { useTheme } from '../../contexts/ThemeContext';
import { indianCurrency } from '../../utils/indianCurrency';
import './Header.css';

export function Header() {
  const order = useOrder();
  const { isDarkMode, toggle: toggleTheme } = useTheme();
  const [showSortMenu, setShowSortMenu] = useState(false);
  const segmentRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.sort-container')) {
        setShowSortMenu(false);
      }
    };
    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, []);

  const pickSort = (sort: SortOrder) => {
    order.setSort(sort);
    setShowSortMenu(false);
  };

  const onSegmentClick = (seg: string) => {
    order.setSegment(seg);
    // Scroll whichever tag is now active (including "ALL" after a
    // deselect) into view, once React has applied the new active class.
    setTimeout(() => {
      const activeBtn = segmentRowRef.current?.querySelector(
        '.seg-active',
      ) as HTMLElement | null;
      activeBtn?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    });
  };

  return (
    <div className="hdr-host">
      <header className="header">
        <div className="brand-row">
          <div className="brand-identity">
            <img
              src={`${import.meta.env.BASE_URL}assets/images/balaji-new-logo.svg`}
              alt="Balaji Logo"
              className="brand-logo"
            />
          </div>
          <div className="brand-right">
            <div className="search-wrapper">
              <span className="search-icon-prefix">🔍</span>
              <input
                type="text"
                value={order.searchTerm}
                onChange={(e) => order.setSearchTerm(e.target.value)}
                placeholder="Search product or flavour..."
                className="search-input"
              />
              <div className="sort-container">
                <button
                  className={`sort-btn${order.sortOrder !== 'none' ? ' sort-active' : ''}`}
                  onClick={() => setShowSortMenu((v) => !v)}
                >
                  <span className="sort-icon">⇅</span>
                </button>
                {showSortMenu && (
                  <div className="sort-dropdown">
                    <button
                      className={`sort-option${order.sortOrder === 'asc' ? ' selected' : ''}`}
                      onClick={() => pickSort('asc')}
                    >
                      A → Z
                    </button>
                    <button
                      className={`sort-option${order.sortOrder === 'desc' ? ' selected' : ''}`}
                      onClick={() => pickSort('desc')}
                    >
                      Z → A
                    </button>
                    <button
                      className={`sort-option${order.sortOrder === 'none' ? ' selected' : ''}`}
                      onClick={() => pickSort('none')}
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="segment-filter-row" ref={segmentRowRef}>
              {order.segments.map((seg) => (
                <button
                  key={seg}
                  className={`seg-btn${order.activeSegment === seg ? ' seg-active' : ''}`}
                  onClick={() => onSegmentClick(seg)}
                >
                  {seg === 'NEW' && <span>✨ </span>}
                  {seg}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="header-chips-row">
          <div className="stat-chip box-chip">
            <span className="chip-label">BOX</span>
            <span className="chip-value">{order.grandBox}</span>
          </div>
          <div className="stat-chip patti-chip">
            <span className="chip-label">PATTI</span>
            <span className="chip-value">{order.grandPatti}</span>
          </div>
          <div className="stat-chip pkt-chip">
            <span className="chip-label">PKT</span>
            <span className="chip-value">{order.grandPkt}</span>
          </div>
          <div className="stat-chip amt-chip">
            <span className="chip-label">Total</span>
            <span className="chip-value">₹{indianCurrency(order.grandAmt)}</span>
          </div>
          <button
            className={`btn btn-cart${order.isCartMode ? ' active' : ''}`}
            onClick={order.toggleCart}
          >
            <span className="chip-label">Cart</span>
            <span className="chip-value">🛒</span>
          </button>
          <button
            className={`btn btn-theme${isDarkMode ? ' active' : ''}`}
            role="switch"
            aria-checked={isDarkMode}
            aria-label="Toggle dark mode"
            onClick={toggleTheme}
          >
            <span className="chip-label">Mode</span>
            <span className="theme-toggle-track">
              <span className="theme-toggle-icon sun">☀️</span>
              <span className="theme-toggle-icon moon">🌙</span>
              <span className="theme-toggle-thumb"></span>
            </span>
          </button>
        </div>
      </header>
    </div>
  );
}
