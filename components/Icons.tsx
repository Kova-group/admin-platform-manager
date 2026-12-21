'use client';

/**
 * Icon set: Hugeicons (stroke-rounded, free) via @hugeicons/react +
 * @hugeicons/core-free-icons. Export names here are the app's semantic names;
 * each maps to the verified Hugeicons export of the same intent.
 */
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Alert02Icon as HugeAlert,
  Analytics01Icon as HugeAnalytics,
  ArrowLeft01Icon as HugeArrowLeft,
  ArrowRight01Icon as HugeArrowRight,
  Building01Icon as HugeBuilding,
  Calendar01Icon as HugeCalendar,
  Cancel01Icon as HugeCancel,
  BadgeCheckIcon as HugeBadgeCheck,
  ChartBarBigIcon as HugeChartBar,
  Chat01Icon as HugeChat,
  Clock01Icon as HugeClock,
  Download01Icon as HugeDownload,
  CrownIcon as HugeCrown,
  FilterIcon as HugeFilter,
  LayoutGridIcon as HugeLayoutGrid,
  LinkSquare01Icon as HugeLinkSquare,
  Logout01Icon as HugeLogout,
  Menu01Icon as HugeMenu,
  Image01Icon as HugeImage,
  Money01Icon as HugeMoney,
  Moon01Icon as HugeMoon,
  PackageIcon as HugePackage,
  PercentIcon as HugePercent,
  KeyboardIcon as HugeKeyboard,
  Refresh01Icon as HugeRefresh,
  ScrollIcon as HugeScroll,
  Search01Icon as HugeSearch,
  Settings01Icon as HugeSettings,
  Shield01Icon as HugeShield,
  ShoppingBag01Icon as HugeShoppingBag,
  StarIcon as HugeStar,
  Store01Icon as HugeStore,
  Sun01Icon as HugeSun,
  Tag01Icon as HugeTag,
  Tick01Icon as HugeTick,
  UserMultipleIcon as HugeUsers,
  ViewIcon as HugeView,
  ViewOffIcon as HugeViewOff,
  Wallet01Icon as HugeWallet,
} from '@hugeicons/core-free-icons';
import type { ComponentProps } from 'react';

type IconSvgElement = ComponentProps<typeof HugeiconsIcon>['icon'];

interface IconWrapperProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

function wrap(icon: IconSvgElement) {
  return function Icon({ size = 18, className, strokeWidth = 1.8 }: IconWrapperProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={strokeWidth}
        className={className}
        aria-hidden="true"
        focusable="false"
      />
    );
  };
}

export const GridIcon = wrap(HugeLayoutGrid);
export const UsersIcon = wrap(HugeUsers);
export const AlertIcon = wrap(HugeAlert);
export const SearchIcon = wrap(HugeSearch);
export const SettingsIcon = wrap(HugeSettings);
export const LogoutIcon = wrap(HugeLogout);
export const MenuIcon = wrap(HugeMenu);
export const XIcon = wrap(HugeCancel);
export const RefreshIcon = wrap(HugeRefresh);
export const ChevronLeftIcon = wrap(HugeArrowLeft);
export const ChevronRightIcon = wrap(HugeArrowRight);
export const EyeIcon = wrap(HugeView);
export const EyeOffIcon = wrap(HugeViewOff);
export const ShieldIcon = wrap(HugeShield);
export const ExternalIcon = wrap(HugeLinkSquare);
export const CheckIcon = wrap(HugeTick);
export const StarIcon = wrap(HugeStar);
export const ClockIcon = wrap(HugeClock);
export const CrownIcon = wrap(HugeCrown);
export const StoreIcon = wrap(HugeStore);
export const BuildingIcon = wrap(HugeBuilding);
export const PackageIcon = wrap(HugePackage);
export const WalletIcon = wrap(HugeWallet);
export const MoneyIcon = wrap(HugeMoney);
export const PercentIcon = wrap(HugePercent);
export const CalendarIcon = wrap(HugeCalendar);
export const FilterIcon = wrap(HugeFilter);
export const AnalyticsIcon = wrap(HugeAnalytics);
export const ChartBarIcon = wrap(HugeChartBar);
export const ChatIcon = wrap(HugeChat);
export const ImageIcon = wrap(HugeImage);
export const KeyboardIcon = wrap(HugeKeyboard);
export const ShoppingBagIcon = wrap(HugeShoppingBag);
export const MoonIcon = wrap(HugeMoon);
export const SunIcon = wrap(HugeSun);
export const DownloadIcon = wrap(HugeDownload);
export const BadgeCheckIcon = wrap(HugeBadgeCheck);
export const TagIcon = wrap(HugeTag);
export const ScrollIcon = wrap(HugeScroll);
