import React from 'react';
import {
  Bot,
  ChefHat,
  CreditCard,
  Crown,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  User as UserIcon,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AppSettings,
  IntegrationNode,
  Language,
  PublicUser,
} from '../types';
import { RippleButton } from './RippleButton';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'menu'
  | 'coupons'
  | 'ai_agent'
  | 'user_guide'
  | 'settings';

export type CustomerTab = 'menu' | 'orders' | 'coupons' | 'guide' | 'settings';

interface SidebarProps {
  user: PublicUser | null;
  settings: AppSettings;
  language: Language;
  integrations: IntegrationNode[];
  activeTab: string;
  pendingOrdersCount: number;
  cartCount: number;
  userGuideEnabled?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: string) => void;
  onInspectIntegration: (node: IntegrationNode) => void;
  onOpenProfileModal: () => void;
  onOpenLogin?: () => void;
  onSignOut: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  settings,
  language,
  integrations,
  activeTab,
  pendingOrdersCount,
  cartCount,
  userGuideEnabled = true,
  mobileOpen,
  onCloseMobile,
  onSelectTab,
  onInspectIntegration,
  onOpenProfileModal,
  onOpenLogin,
  onSignOut,
}) => {
  const isAdmin = user?.role === 'admin';
  const isVip = user?.accountTier === 'vip_coupon';

  const adminNav: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: t(language, 'navOverview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'orders',
      label: t(language, 'navOrders'),
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { id: 'customers', label: t(language, 'navCustomers'), icon: <Users className="w-4 h-4" /> },
    { id: 'payments', label: t(language, 'navPayments'), icon: <CreditCard className="w-4 h-4" /> },
    { id: 'menu', label: t(language, 'navMenu'), icon: <UtensilsCrossed className="w-4 h-4" /> },
    { id: 'coupons', label: t(language, 'navCoupons'), icon: <Tag className="w-4 h-4" /> },
    { id: 'ai_agent', label: t(language, 'navAiAgent'), icon: <Bot className="w-4 h-4" /> },
    { id: 'user_guide', label: t(language, 'navUserGuide'), icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'settings', label: t(language, 'navSettings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const customerNav: Array<{ id: CustomerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'menu',
      label: t(language, 'customerNavMenu'),
      icon: <ChefHat className="w-4 h-4" />,
      badge: cartCount > 0 ? cartCount : undefined,
    },
    { id: 'orders', label: t(language, 'customerNavOrders'), icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'coupons', label: t(language, 'customerNavCoupons'), icon: <Tag className="w-4 h-4" /> },
    ...(userGuideEnabled
      ? [{ id: 'guide' as CustomerTab, label: t(language, 'customerNavGuide'), icon: <HelpCircle className="w-4 h-4" /> }]
      : []),
    { id: 'settings', label: t(language, 'customerNavSettings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const navItems = isAdmin ? adminNav : customerNav;

  const serviceIcon = (type: IntegrationNode['type']) => {
    if (type === 'api') return <Link2 className="w-3.5 h-3.5 text-violet-400" />;
    if (type === 'telegram') return <Send className="w-3.5 h-3.5 text-sky-400" />;
    if (type === 'google_sheet') return <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />;
    return <Sparkles className="w-3.5 h-3.5 text-cyan-400" />;
  };

  const content = (
    <aside className="w-[272px] h-full flex flex-col justify-between bg-white/90 dark:bg-[#0b0f1f]/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-800/90 text-slate-900 dark:text-slate-100">
      {/* Top Zone: Restaurant Main Logo + Connected Service Logos Below */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/restaurant_logo_emblem_1794755921418.jpg"
              alt="Shwe Mandalay Grill"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-amber-400/40 shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-base leading-tight truncate">
                {language === 'my' ? settings.restaurantNameMy : settings.restaurantNameEn}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {t(language, 'brandSubtitle')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Connected Service Logos directly underneath main restaurant logo (Admin only) */}
        {isAdmin && (
          <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
              {t(language, 'connectedServices')}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {integrations.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onInspectIntegration(node)}
                  title={`${node.name} (${node.connected ? 'Connected' : 'Setup required'})`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-transform active:scale-95 cursor-pointer ${
                    node.connected
                      ? 'bg-slate-100 dark:bg-slate-900/90 border-cyan-500/40 text-slate-800 dark:text-slate-200'
                      : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {serviceIcon(node.type)}
                  <span className="max-w-[90px] truncate">
                    {node.type === 'api'
                      ? node.name || 'API'
                      : node.type === 'telegram'
                        ? 'Telegram'
                        : node.type === 'google_sheet'
                          ? 'Sheets'
                          : 'AI Agent'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Middle Zone: Navigation Menu */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <RippleButton
              key={item.id}
              variant={active ? 'primary' : 'ghost'}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full !justify-between px-3.5 py-2.5 text-sm font-medium ${
                active
                  ? '!bg-cyan-500/15 !text-cyan-700 dark:!text-cyan-300 border border-cyan-500/40 !shadow-none'
                  : 'text-slate-700 dark:text-slate-300 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={active ? 'text-cyan-500' : 'text-slate-400'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="font-mono-tabular text-xs font-semibold px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950">
                  {item.badge}
                </span>
              )}
            </RippleButton>
          );
        })}
      </nav>

      {/* Bottom-Left Corner: Profile Dock (or Guest Sign-In Dock on Public Website) */}
      <div
        className={`p-3.5 m-3 rounded-xl border transition-colors ${
          isAdmin
            ? 'bg-cyan-500/8 dark:bg-cyan-950/35 border-cyan-500/40'
            : isVip
              ? 'bg-amber-500/10 dark:bg-amber-950/30 border-amber-400/55 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
              : 'bg-slate-100/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
        }`}
      >
        {user ? (
          <>
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 ${
                  isAdmin
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-400'
                    : isVip
                      ? 'bg-amber-400/20 border-amber-400 text-amber-400'
                      : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-300'
                }`}
              >
                {isVip && !isAdmin ? (
                  <Crown className="w-5 h-5" />
                ) : (
                  <UserIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate">{user.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    isAdmin
                      ? 'text-cyan-600 dark:text-cyan-300'
                      : isVip
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isAdmin
                    ? t(language, 'masterAdmin')
                    : isVip
                      ? t(language, 'vipAccount')
                      : t(language, 'standardAccount')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-3">
              <RippleButton
                variant="secondary"
                onClick={onOpenProfileModal}
                className="px-2.5 py-1.5 text-xs"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="truncate">{language === 'my' ? 'ပရိုဖိုင်' : 'Account'}</span>
              </RippleButton>
              <RippleButton
                variant="ghost"
                onClick={onSignOut}
                className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="truncate">{t(language, 'signOut')}</span>
              </RippleButton>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 bg-cyan-500/10 border-cyan-500/35 text-cyan-500">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate">
                  {language === 'my' ? 'ဧည့်သည်တော်' : 'Website Visitor'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {language === 'my'
                    ? 'အော်ဒါတင်ရန် အကောင့်ဝင်ပါ'
                    : 'Sign in to order or manage'}
                </div>
              </div>
            </div>

            <RippleButton
              variant="primary"
              onClick={() => {
                onOpenLogin?.();
                onCloseMobile();
              }}
              className="w-full mt-3 px-3 py-2 text-xs font-semibold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{language === 'my' ? 'အကောင့်ဝင်မည် / ဖွင့်မည်' : 'Sign In / Register'}</span>
            </RippleButton>
          </>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent left rail */}
      <div className="hidden lg:block h-screen sticky top-0 shrink-0 z-30">{content}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
