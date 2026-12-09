import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useOrder } from '../../contexts/OrderContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import type { OrderPreviewRow } from '../../types/productGroup';
import { indianCurrency } from '../../utils/indianCurrency';
import { environment } from '../../environments/environment';
import './OrderPreview.css';

function rowTotalPkts(row: OrderPreviewRow): number {
  return row.boxBunchQty * row.boxBunch + row.pattiQty * row.pattiSize + row.packetQty;
}

export function OrderPreview() {
  const { loading, buildPreviewRows, submitOrder, clearOrder } = useOrder();
  const { clearContactNumber } = useAuth();
  const { show: showToast } = useToast();
  const navigate = useNavigate();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);

  // Built only once products have finished loading — prevents a false
  // empty-cart redirect on a page reload of /preview. Quantities can't
  // change on this page, so this never needs recomputing afterwards.
  const isLoading = loading;
  const previewRows = useMemo(
    () => (loading ? [] : buildPreviewRows()),
    [loading, buildPreviewRows],
  );

  // Carries the link's aK7mQ2xP param along, so any URL the user copies
  // still opens the same link (and never exposes the phone number).
  const { search: orderSearch } = useLocation();

  const navigateToOrder = () => {
    navigate({ pathname: '/order', search: orderSearch });
  };

  useEffect(() => {
    if (!loading && previewRows.length === 0) {
      navigate({ pathname: '/order', search: orderSearch });
    }
  }, [loading, previewRows.length, navigate, orderSearch]);

  const totals = useMemo(() => {
    const sum = (fn: (r: OrderPreviewRow) => number) =>
      previewRows.reduce((acc, r) => acc + fn(r), 0);
    return {
      grandAmt: sum((r) => r.amount),
      grandQty: sum((r) => r.boxBunchQty + r.pattiQty + r.packetQty),
      grandGst: sum((r) => r.gstAmount),
      grandGstTotal: sum((r) => r.amount + r.gstAmount),
      grandBox: sum((r) => r.boxBunchQty),
      grandPatti: sum((r) => r.pattiQty),
      grandPkt: sum((r) => r.packetQty),
      grandTotalPkts: sum(rowTotalPkts),
    };
  }, [previewRows]);

  const onSubmit = () => {
    setConsentChecked(false);
    setShowConsentModal(true);
  };

  const cancelSubmit = () => {
    setShowConsentModal(false);
    setConsentChecked(false);
  };

  const confirmSubmit = async () => {
    if (!consentChecked) return;
    setShowConsentModal(false);
    setIsSubmitting(true);
    try {
      await submitOrder();
      clearContactNumber();
      clearOrder();
      navigate('/order');
      window.location.href = `https://wa.me/${environment.whatsappNumber}`;
    } catch (err) {
      console.error('Order submission failed', err);
      setIsSubmitting(false);
      showToast('Failed to submit order. Please try again.');
    }
  };

  const hasRows = previewRows.length > 0;

  return (
    <div className="op-host">
      <div className="preview-page">
        <div className="preview-header">
          <h2>📋 Order Preview</h2>
          <div className="preview-totals">
            <div className="header-stat header-stat-qty">
              <span className="hs-label">Total Qty</span>
              <strong className="hs-value">{totals.grandQty}</strong>
            </div>
            <span className="sep">|</span>
            <div className="header-stat">
              <span className="hs-label">Box</span>
              <strong className="hs-value">{totals.grandBox}</strong>
            </div>
            <span className="sep">|</span>
            <div className="header-stat">
              <span className="hs-label">Patti</span>
              <strong className="hs-value">{totals.grandPatti}</strong>
            </div>
            <span className="sep">|</span>
            <div className="header-stat">
              <span className="hs-label">Pkt</span>
              <strong className="hs-value">{totals.grandPkt}</strong>
            </div>
            <span className="sep">|</span>
            <div className="header-stat">
              <span className="hs-label">Total Pkts</span>
              <strong className="hs-value">{totals.grandTotalPkts}</strong>
            </div>
            <span className="sep">|</span>
            <div className="header-stat">
              <span className="hs-label">Net Payable</span>
              <strong className="hs-value">₹{indianCurrency(totals.grandGstTotal)}</strong>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="preview-loading">
            <div className="preview-spinner"></div>
            <span>Loading your order...</span>
          </div>
        )}

        {!isLoading && !hasRows && (
          <div className="preview-empty">
            No products ordered yet. Go back and add quantities.
          </div>
        )}

        {hasRows && (
          <div className="table-scroll preview-table-wrap">
            <table className="preview-table">
              <colgroup>
                <col style={{ width: 44 }} />
                <col />
                <col style={{ width: 62 }} />
                <col style={{ width: 72 }} />
                <col style={{ width: 56 }} />
                <col style={{ width: 56 }} />
                <col style={{ width: 56 }} />
                <col style={{ width: 84 }} />
                <col style={{ width: 62 }} />
                <col style={{ width: 96 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 108 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Sr.</th>
                  <th style={{ textAlign: 'left' }}>Product</th>
                  <th>MRP</th>
                  <th>Rate</th>
                  <th>Box</th>
                  <th>Patti</th>
                  <th>Pkt</th>
                  <th>Total Pkts</th>
                  <th>GST Rate</th>
                  <th>Tax Amt</th>
                  <th>Taxable Amt</th>
                  <th>Net Payable</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, i) => (
                  <tr key={row.productCode}>
                    <td>{i + 1}</td>
                    <td className="preview-name">{row.productName}</td>
                    <td>₹{indianCurrency(row.mrp)}</td>
                    <td>₹{indianCurrency(row.unitPrice)}</td>
                    <td>{row.boxBunchQty || '-'}</td>
                    <td>{row.pattiQty || '-'}</td>
                    <td>{row.packetQty || '-'}</td>
                    <td>
                      <strong>{rowTotalPkts(row)}</strong>
                    </td>
                    <td className="amt-cell gst-cell">{row.gstPercentage}%</td>
                    <td className="amt-cell gst-cell">₹{indianCurrency(row.gstAmount)}</td>
                    <td className="amt-cell">₹{indianCurrency(row.amount)}</td>
                    <td className="amt-cell">
                      ₹{indianCurrency(row.amount + row.gstAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="footer-label">
                    <strong>TOTAL</strong>
                  </td>
                  <td>
                    <strong>{totals.grandBox}</strong>
                  </td>
                  <td>
                    <strong>{totals.grandPatti}</strong>
                  </td>
                  <td>
                    <strong>{totals.grandPkt}</strong>
                  </td>
                  <td>
                    <strong>{totals.grandTotalPkts}</strong>
                  </td>
                  <td>-</td>
                  <td className="amt-cell footer-total">
                    <strong>₹{indianCurrency(totals.grandGst)}</strong>
                  </td>
                  <td className="amt-cell footer-total">
                    <strong>₹{indianCurrency(totals.grandAmt)}</strong>
                  </td>
                  <td className="amt-cell footer-total">
                    <strong>₹{indianCurrency(totals.grandGstTotal)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Mobile cards (shown on small screens via CSS) */}
        {hasRows && (
          <div className="preview-cards">
            {previewRows.map((row, i) => (
              <div className="preview-card" key={row.productCode}>
                <div className="preview-card-header">
                  <span className="preview-card-sr">{i + 1}</span>
                  <span className="preview-card-name">{row.productName}</span>
                  <span className="preview-card-netpay-badge">
                    <span className="badge-label">Net Payable</span>
                    <span className="badge-value">
                      ₹{indianCurrency(row.amount + row.gstAmount)}
                    </span>
                  </span>
                </div>
                <div className="preview-card-body">
                  <div className="preview-card-row">
                    <div className="preview-card-stat">
                      <span className="pcs-label">MRP</span>
                      <span className="pcs-value">₹{indianCurrency(row.mrp)}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Rate</span>
                      <span className="pcs-value">₹{indianCurrency(row.unitPrice)}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Box</span>
                      <span className="pcs-value">{row.boxBunchQty || 0}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Patti</span>
                      <span className="pcs-value">{row.pattiQty || 0}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Pkt</span>
                      <span className="pcs-value">{row.packetQty || 0}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Total Pkts</span>
                      <span className="pcs-value pcs-highlight">{rowTotalPkts(row)}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">Taxable Amt</span>
                      <span className="pcs-value">₹{indianCurrency(row.amount)}</span>
                    </div>
                    <div className="preview-card-stat">
                      <span className="pcs-label">GST ({row.gstPercentage}%)</span>
                      <span className="pcs-value gst-cell">
                        ₹{indianCurrency(row.gstAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="preview-cards-footer">
              <div className="footer-row">
                <span className="footer-row-label">Total Taxable Value</span>
                <span className="footer-row-value">₹{indianCurrency(totals.grandAmt)}</span>
              </div>
              <div className="footer-row">
                <span className="footer-row-label">Total GST</span>
                <span className="footer-row-value gst-cell">
                  ₹{indianCurrency(totals.grandGst)}
                </span>
              </div>
              <div className="footer-row footer-grand">
                <span className="footer-row-label">Grand Total</span>
                <span className="footer-row-value">
                  ₹{indianCurrency(totals.grandGstTotal)}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="preview-actions">
          <button className="btn continue-btn" onClick={navigateToOrder}>
            ← Back
          </button>
          {hasRows && (
            <button
              className="btn submit-btn"
              onClick={onSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Submitting...' : '✅ Submit Order'}
            </button>
          )}
        </div>
      </div>

      {showConsentModal && (
        <div className="consent-backdrop" onClick={cancelSubmit}>
          <div className="consent-modal" onClick={(e) => e.stopPropagation()}>
            <div className="consent-modal-header">
              <span className="consent-modal-icon">⚠️</span>
              <h3 className="consent-modal-title">
                Confirm Order / <span lang="hi">ऑर्डर की पुष्टि करें</span>
              </h3>
            </div>
            <div className="consent-modal-body">
              <div className="consent-message-group">
                <p className="consent-message">
                  There may be differences between ordered and delivered quantities{' '}
                  <strong>due to stock availability.</strong> Please confirm if
                  acceptable.
                </p>
                <p className="consent-message consent-message-hi" lang="hi">
                  स्टॉक की उपलब्धता के अनुसार, आपके ऑर्डर की मात्रा (Quantity) और
                  डिलीवरी की मात्रा में अंतर हो सकता है। यदि यह आपको स्वीकार हैं, तो
                  कृपया पुष्टि करें।
                </p>
              </div>
              <label className="consent-checkbox-label">
                <input
                  type="checkbox"
                  className="consent-checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                />
                <span className="consent-checkbox-text">
                  Yes, I agree / <span lang="hi">हाँ, मैं सहमत हूँ</span>
                </span>
              </label>
            </div>
            <div className="consent-modal-footer">
              <button className="btn consent-cancel-btn" onClick={cancelSubmit}>
                Cancel
              </button>
              <button
                className="btn consent-ok-btn"
                onClick={confirmSubmit}
                disabled={!consentChecked}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
