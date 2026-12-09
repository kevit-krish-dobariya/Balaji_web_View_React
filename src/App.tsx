import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useTheme } from './contexts/ThemeContext';
import { useToast } from './contexts/ToastContext';
import { useAuth } from './contexts/AuthContext';
import { OrderProvider } from './contexts/OrderContext';
import { OtpAuth } from './components/OtpAuth/OtpAuth';
import './App.css';

// Lazy-loaded per route, same as the Angular ProductListModule /
// OrderPreviewModule loadChildren split.
const ProductList = lazy(() =>
  import('./components/ProductList/ProductList').then((m) => ({
    default: m.ProductList,
  })),
);
const OrderPreview = lazy(() =>
  import('./components/OrderPreview/OrderPreview').then((m) => ({
    default: m.OrderPreview,
  })),
);

function RedirectToOrder() {
  // Keep the query string across the redirect, as Angular's redirectTo did.
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/order', search }} replace />;
}

export default function App() {
  const { isDarkMode } = useTheme();
  const { visible: toastVisible, message: toastMessage } = useToast();
  const { authState } = useAuth();

  return (
    <div className={`app-wrapper${isDarkMode ? ' dark' : ''}`}>
      {authState === 'pending' && (
        <div className="auth-screen">
          <div className="auth-spinner"></div>
          <p className="auth-msg">Verifying access, please wait…</p>
        </div>
      )}

      {authState === 'unauthorized' && (
        <div className="auth-screen auth-denied">
          <div className="auth-icon">🚫</div>
          <h2 className="auth-title">Access Denied</h2>
          <p className="auth-msg">
            You are not authorized to view this page.
            <br />
            Please use the link shared with you or contact support.
          </p>
        </div>
      )}

      {/* Phone users confirm their number via OTP first. */}
      {authState === 'otp' && <OtpAuth />}

      {authState === 'authorized' && (
        <>
          <div className={`toast-message${toastVisible ? ' toast-visible' : ''}`}>
            <span className="toast-icon">⚠️</span>
            <div className="toast-body">
              <span className="toast-title">Invalid Input</span>
              <span className="toast-desc">{toastMessage}</span>
            </div>
          </div>
          {/* Only mounted once authorized, so the product fetch can never run
              before the decrypted dealerId etc. are in sessionStorage. */}
          <OrderProvider>
            <Suspense fallback={null}>
              <Routes>
                <Route path="/" element={<RedirectToOrder />} />
                <Route path="/order" element={<ProductList />} />
                <Route path="/preview" element={<OrderPreview />} />
              </Routes>
            </Suspense>
          </OrderProvider>
        </>
      )}
    </div>
  );
}
