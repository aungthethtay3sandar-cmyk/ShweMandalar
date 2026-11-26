import React, { useCallback, useEffect, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AdminDashboard } from './components/AdminDashboard';
import { CartEntry, CustomerStorefront } from './components/CustomerStorefront';
import { NeonPlugLogin } from './components/NeonPlugLogin';
import { AdminTab, CustomerTab, Sidebar } from './components/Sidebar';
import { TopRightFab } from './components/TopRightFab';
import {
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_USER_GUIDE_CONFIG,
  INITIAL_INTEGRATIONS,
  INITIAL_MENU_30,
} from './lib/seedData';
import type {
  AnalyticsSummary,
  AppSettings,
  BackgroundPresetId,
  Coupon,
  CustomerLedgerRow,
  IntegrationNode,
  Language,
  MenuItem,
  MenuOrderHighlight,
  Order,
  PaymentConfig,
  PublicUser,
  UserGuideConfig,
} from './types';
import { apiFetch, setStoredSessionToken } from './utils/api';

const MASTER_ADMIN_EMAIL = 'aungthethtay3sandar@gmail.com';

interface BootstrapPayload {
  user: PublicUser | null;
  menu: MenuItem[];
  menuHighlights?: MenuOrderHighlight[];
  settings: AppSettings;
  paymentConfig?: PaymentConfig;
  userGuide?: UserGuideConfig;
  coupons: Coupon[];
  orders: Order[];
  integrations: IntegrationNode[];
  customersLedger: CustomerLedgerRow[];
  analytics: AnalyticsSummary | null;
}

function getBackgroundStyle(
  preset: BackgroundPresetId,
  theme: 'dark' | 'light',
  customUrl: string
): React.CSSProperties {
  if (customUrl.trim()) {
    return {
      backgroundImage: `linear-gradient(rgba(7,9,19,0.78), rgba(7,9,19,0.82)), url(${customUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    };
  }
  if (theme === 'light' || preset === 'alabaster_day') {
    return {
      backgroundColor: '#f8fafc',
      backgroundImage:
        'radial-gradient(circle at 15% 15%, rgba(6, 182, 212, 0.08), transparent 45%), radial-gradient(circle at 85% 85%, rgba(245, 158, 11, 0.08), transparent 45%)',
    };
  }
  switch (preset) {
    case 'charcoal_ember':
      return {
        backgroundColor: '#0e0a09',
        backgroundImage:
          'radial-gradient(circle at 20% 20%, rgba(245, 158, 11, 0.12), transparent 50%), radial-gradient(circle at 80% 80%, rgba(220, 38, 38, 0.08), transparent 50%)',
      };
    case 'jade_obsidian':
      return {
        backgroundColor: '#050f0e',
        backgroundImage:
          'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.12), transparent 50%), radial-gradient(circle at 80% 80%, rgba(6, 182, 212, 0.09), transparent 50%)',
      };
    case 'warm_teak':
      return {
        backgroundColor: '#120d09',
        backgroundImage:
          'radial-gradient(circle at 25% 25%, rgba(217, 119, 6, 0.12), transparent 50%), radial-gradient(circle at 85% 75%, rgba(120, 53, 15, 0.15), transparent 55%)',
      };
    case 'midnight_neon':
    default:
      return {
        backgroundColor: '#070913',
        backgroundImage:
          'radial-gradient(circle at 20% 25%, rgba(0, 102, 255, 0.1), transparent 50%), radial-gradient(circle at 80% 75%, rgba(0, 243, 255, 0.08), transparent 50%)',
      };
  }
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>(INITIAL_MENU_30);
  const [menuHighlights, setMenuHighlights] = useState<MenuOrderHighlight[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [userGuide, setUserGuide] = useState<UserGuideConfig>(DEFAULT_USER_GUIDE_CONFIG);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customersLedger, setCustomersLedger] = useState<CustomerLedgerRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationNode[]>(INITIAL_INTEGRATIONS);

  const [loginLang, setLoginLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('smg_guest_lang');
      return saved === 'my' ? 'my' : 'en';
    } catch {
      return 'en';
    }
  });
  const [guestTheme, setGuestTheme] = useState<'dark' | 'light' | null>(() => {
    try {
      const saved = window.localStorage.getItem('smg_guest_theme');
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch {
      return null;
    }
  });
  const [loginOpen, setLoginOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [customerTab, setCustomerTab] = useState<CustomerTab>('menu');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inspectedNode, setInspectedNode] = useState<IntegrationNode | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3800);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapPayload>('/api/bootstrap');
      setUser(data.user);
      setMenu(data.menu);
      setMenuHighlights(data.menuHighlights || []);
      setSettings(data.settings);
      if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
      if (data.userGuide) {
        setUserGuide(data.userGuide);
        if (!data.userGuide.enabled) {
          setCustomerTab((prev) => (prev === 'guide' ? 'menu' : prev));
        }
      }
      setCoupons(data.coupons);
      setOrders(data.orders);
      setIntegrations(data.integrations);
      setCustomersLedger(data.customersLedger || []);
      setAnalytics(data.analytics || null);
    } catch (err: any) {
      console.error('Bootstrap refresh error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const isAdmin = Boolean(
    user &&
      user.role === 'admin' &&
      user.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()
  );

  // Live refresh on focus and periodically (5s signed in, 15s guest)
  useEffect(() => {
    const onFocus = () => {
      void refreshData();
    };
    window.addEventListener('focus', onFocus);
    const intervalMs = user ? 5000 : 15000;
    const intervalId = window.setInterval(() => {
      void refreshData();
    }, intervalMs);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [user, refreshData]);

  const effectiveSettings: AppSettings = user
    ? settings
    : {
        ...settings,
        theme: guestTheme || settings.theme,
        language: loginLang || settings.language,
      };

  // Keep Tailwind dark class synced with theme setting
  useEffect(() => {
    const root = document.documentElement;
    if (loginOpen && !user) {
      root.classList.add('dark');
    } else if (effectiveSettings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [effectiveSettings.theme, loginOpen, user]);

  const handleGuestSettingsChange = (patch: Partial<AppSettings>) => {
    if (patch.theme) {
      setGuestTheme(patch.theme);
      try {
        window.localStorage.setItem('smg_guest_theme', patch.theme);
      } catch {
        // ignore
      }
    }
    if (patch.language) {
      setLoginLang(patch.language);
      try {
        window.localStorage.setItem('smg_guest_lang', patch.language);
      } catch {
        // ignore
      }
    }
  };

  const handleAuthenticated = async (authedUser: PublicUser) => {
    setUser(authedUser);
    setLoginOpen(false);
    setAdminTab('overview');
    setCustomerTab('menu');
    await refreshData();
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore signout error
    }
    setStoredSessionToken(null);
    setUser(null);
    setOrders([]);
    setCoupons([]);
    setCustomersLedger([]);
    setAnalytics(null);
    setCart([]);
    setCustomerTab('menu');
    setLoginOpen(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070913] flex items-center justify-center text-cyan-400">
        <div className="w-10 h-10 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin" />
      </div>
    );
  }

  if (loginOpen && !user) {
    return (
      <NeonPlugLogin
        language={loginLang}
        onToggleLanguage={() =>
          handleGuestSettingsChange({ language: loginLang === 'en' ? 'my' : 'en' })
        }
        onAuthenticated={handleAuthenticated}
        onClose={() => setLoginOpen(false)}
      />
    );
  }

  const activeLanguage = effectiveSettings.language || 'en';
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);

  return (
    <div
      className="min-h-screen w-full flex text-slate-900 dark:text-slate-100 transition-colors duration-300"
      style={getBackgroundStyle(
        effectiveSettings.backgroundPreset,
        effectiveSettings.theme,
        effectiveSettings.customBackgroundUrl
      )}
    >
      {/* Leftmost Navigation Sidebar */}
      <Sidebar
        user={user}
        settings={effectiveSettings}
        language={activeLanguage}
        integrations={integrations}
        activeTab={isAdmin ? adminTab : customerTab}
        pendingOrdersCount={pendingOrdersCount}
        cartCount={cartCount}
        userGuideEnabled={userGuide.enabled}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onSelectTab={(tab) => {
          if (isAdmin) setAdminTab(tab as AdminTab);
          else setCustomerTab(tab as CustomerTab);
        }}
        onInspectIntegration={(node) => {
          if (isAdmin) setInspectedNode(node);
        }}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onOpenLogin={() => setLoginOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Right Main Area */}
      {isAdmin && user ? (
        <AdminDashboard
          activeTab={adminTab}
          user={user}
          language={activeLanguage}
          settings={effectiveSettings}
          paymentConfig={paymentConfig}
          userGuide={userGuide}
          menu={menu}
          orders={orders}
          coupons={coupons}
          customersLedger={customersLedger}
          analytics={analytics}
          integrations={integrations}
          onOpenIntegration={(node) => setInspectedNode(node)}
          onRefresh={refreshData}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNotify={notify}
        />
      ) : (
        <CustomerStorefront
          activeTab={customerTab}
          user={user}
          language={activeLanguage}
          settings={effectiveSettings}
          paymentConfig={paymentConfig}
          userGuide={userGuide}
          menu={menu}
          menuHighlights={menuHighlights}
          orders={orders}
          coupons={coupons}
          cart={cart}
          onUpdateCart={setCart}
          onRefresh={refreshData}
          onSelectTab={setCustomerTab}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenLogin={() => setLoginOpen(true)}
          onGuestSettingsChange={handleGuestSettingsChange}
          onNotify={notify}
        />
      )}

      {/* Top-Right Circular Cascading FAB + (+) Node Connector (Admin only) */}
      {isAdmin && (
        <TopRightFab
          isAdmin={isAdmin}
          language={activeLanguage}
          restaurantName={effectiveSettings.restaurantNameEn}
          adminName={user?.name || 'Admin'}
          integrations={integrations}
          orders={orders}
          inspectedNode={inspectedNode}
          onClearInspected={() => setInspectedNode(null)}
          onIntegrationsUpdated={refreshData}
          onNotify={notify}
        />
      )}

      {/* Bottom-Left Profile Modal */}
      {profileModalOpen && user && (
        <AccountModal
          user={user}
          language={activeLanguage}
          onClose={() => setProfileModalOpen(false)}
          onUpdated={(u) => setUser(u)}
          onNotify={notify}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold backdrop-blur-md transition-all ${
            toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/60 text-rose-100'
              : 'bg-slate-900/95 border-cyan-400/50 text-cyan-100'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
