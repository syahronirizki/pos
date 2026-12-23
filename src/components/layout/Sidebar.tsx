'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Package,
  Package2,
  ShoppingCart,
  Users,
  CreditCard,
  BarChart3,
  Settings,
  ChevronsLeft,
  ChevronDown,
  Store,
  UserPlus,
  ClipboardList,
  Truck,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';

type NavItem = { name: string; href: string; icon: React.ComponentType<{ className?: string }> };

const navigation: NavItem[] = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'POS Terminal', href: '/pos', icon: ShoppingCart },
  { name: 'Products', href: '/dashboard/products', icon: Package },
  { name: 'Inventory', href: '/dashboard/inventory', icon: Package2 },
  { name: 'Transactions', href: '/dashboard/transactions', icon: CreditCard },
  { name: 'Customers', href: '/dashboard/customers', icon: Users },
  { name: 'Employees', href: '/dashboard/employees', icon: UserPlus },
  { name: 'Reports', href: '/dashboard/reports', icon: BarChart3 },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
];

const inventoryNavigation: NavItem[] = [
  { name: 'Stock Levels', href: '/dashboard/inventory', icon: Package2 },
  { name: 'Stock Adjustments', href: '/dashboard/inventory/adjustments', icon: RotateCcw },
  { name: 'Stock Transfers', href: '/dashboard/inventory/transfers', icon: Truck },
  { name: 'Purchase Orders', href: '/dashboard/inventory/purchase-orders', icon: ClipboardList },
  { name: 'Stock Opname', href: '/dashboard/inventory/opname', icon: AlertTriangle },
];

const employeeNavigation: NavItem[] = [
  { name: 'Employees', href: '/dashboard/employees', icon: UserPlus },
  { name: 'Roles & Permissions', href: '/dashboard/employees/roles', icon: Users },
  { name: 'Shifts', href: '/dashboard/employees/shifts', icon: ClipboardList },
];

const submenus: Record<string, NavItem[]> = {
  inventory: inventoryNavigation,
  employees: employeeNavigation,
};

function isActive(pathname: string, href: string) {
  // Exact match takes precedence
  if (pathname === href) return true;
  // /dashboard is the parent of every dashboard route, so only match it exactly.
  if (href === '/dashboard') return false;
  // Group roots should not mark themselves active for every child page.
  const isGroup = href in submenus;
  if (isGroup) return false;
  // Child routes: check only if there's no exact match elsewhere
  // This prevents /dashboard/inventory from matching /dashboard/inventory/adjustments
  if (pathname.startsWith(href + '/')) {
    // Only mark active if no other submenu item matches exactly
    const allItems = Object.values(submenus).flat();
    return !allItems.some((item) => item.href === pathname);
  }
  return false;
}

export function Sidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({});

  // Auto-expand the group containing the current page.
  React.useEffect(() => {
    for (const [group, items] of Object.entries(submenus)) {
      if (items.some((item) => isActive(pathname, item.href))) {
        setExpandedGroups((prev) => (prev[group] ? prev : { ...prev, [group]: true }));
      }
    }
  }, [pathname]);

  const toggleGroup = (group: string) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  // Labels animate their actual layout width (grid 0fr <-> 1fr), not just opacity.
  // An opacity-only label still occupies flex space when collapsed, which pushes
  // the icon off-center. Collapsing the width + gap removes that space entirely.
  const renderLabel = (text: string, className?: string) => (
    <span
      className={cn(
        'grid min-w-0 transition-[grid-template-columns,opacity,transform] duration-300 ease-out-custom motion-reduce:transition-none',
        collapsed
          ? 'w-0 flex-none grid-cols-[0fr] -translate-x-1 opacity-0'
          : 'flex-1 grid-cols-[1fr] translate-x-0 opacity-100',
        className
      )}
    >
      <span className="min-w-0 overflow-hidden whitespace-nowrap">{text}</span>
    </span>
  );

  const renderSubItems = (items: NavItem[]) =>
    items.map((subItem) => {
      const subActive = isActive(pathname, subItem.href);
      return (
        <Link
          key={subItem.href}
          href={subItem.href}
          onClick={onCloseMobile}
          aria-current={subActive ? 'page' : undefined}
          className={cn(
            'group relative flex h-9 items-center gap-3 rounded-md pl-9 pr-2 text-sm transition-[transform,color,background-color] duration-200 motion-reduce:transition-none motion-safe:hover:translate-x-0.5',
            subActive
              ? 'font-medium text-primary'
              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
          )}
        >
          <span
            className={cn(
              'absolute left-[1.15rem] top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full transition-all duration-300 motion-reduce:transition-none',
              subActive ? 'scale-100 bg-primary' : 'scale-75 bg-border group-hover:scale-100'
            )}
            aria-hidden="true"
          />
          <span className="truncate">{subItem.name}</span>
        </Link>
      );
    });

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-card transition-[width,transform] duration-350 ease-out-custom motion-reduce:transition-none',
          collapsed ? 'w-[4.5rem]' : 'w-64',
          mobileOpen ? 'translate-x-0 shadow-pos-modal' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo: text width collapses too, keeping the icon exactly centered */}
        <Link
          href="/dashboard"
          onClick={onCloseMobile}
          className={cn(
            'group flex h-16 shrink-0 items-center border-b border-border px-3 transition-[gap] duration-300 ease-out-custom motion-reduce:transition-none',
            collapsed ? 'justify-center gap-0' : 'gap-3'
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-pos-card transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100">
            <Store className="h-5 w-5" />
          </span>
          <span
            className={cn(
              'grid transition-[grid-template-columns,opacity,transform] duration-300 ease-out-custom motion-reduce:transition-none',
              collapsed
                ? 'w-0 grid-cols-[0fr] -translate-x-2 opacity-0'
                : 'grid-cols-[1fr] translate-x-0 opacity-100 delay-75'
            )}
          >
            <span className="min-w-0 overflow-hidden whitespace-nowrap">
              <span className="block text-lg font-bold leading-tight text-foreground">POS Pro</span>
              <span className="block text-[11px] font-medium text-muted-foreground">Point of Sale</span>
            </span>
          </span>
        </Link>

        {/* Collapse toggle: floats on the sidebar's right edge at the top.
            It rides the border as the sidebar animates, instead of jumping
            between the logo row (expanded) and a centered spot (collapsed). */}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'group absolute right-0 top-8 z-50 flex h-8 w-8 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-pos-card transition-[opacity,transform,background-color,color] duration-200 hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 motion-reduce:transition-none',
            mobileOpen ? 'visible opacity-100' : 'invisible pointer-events-none opacity-0 lg:visible lg:pointer-events-auto lg:opacity-100'
          )}
        >
          <ChevronsLeft
            className={cn(
              'h-4 w-4 transition-transform duration-500 ease-out-custom group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100',
              collapsed && 'rotate-180'
            )}
            aria-hidden="true"
          />
          <span className="sr-only">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden p-3" aria-label="Main navigation">
          {navigation.map((item) => {
            const active = isActive(pathname, item.href);
            const groupKey = item.name.toLowerCase();
            const hasSubmenu = groupKey in submenus;
            const expanded = !!expandedGroups[groupKey];

            return (
              <div key={item.name}>
                {hasSubmenu && !collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(groupKey)}
                    aria-expanded={expanded}
                    className={cn(
                      'group flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition-[gap,background-color,color] duration-300 ease-out-custom motion-reduce:transition-none',
                      'text-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <item.icon
                      className={cn(
                        'h-5 w-5 shrink-0 transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100',
                        active && 'text-primary'
                      )}
                      aria-hidden="true"
                    />
                    {renderLabel(item.name, 'text-left')}
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out-custom',
                        expanded && 'rotate-180'
                      )}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    onClick={(e) => {
                      onCloseMobile();
                      // When collapsed, clicking a group icon expands the sidebar
                      // instead of navigating. Regular links must still navigate.
                      if (collapsed && hasSubmenu) {
                        e.preventDefault();
                        onToggleCollapsed();
                        setExpandedGroups((prev) => ({ ...prev, [groupKey]: true }));
                      }
                    }}
                    title={collapsed ? item.name : undefined}
                    aria-current={active ? 'page' : undefined}
                    aria-expanded={hasSubmenu ? expanded : undefined}
                    className={cn(
                      'group relative flex h-10 items-center rounded-md text-sm font-medium transition-[gap,padding,background-color,color,box-shadow] duration-300 ease-out-custom motion-reduce:transition-none',
                      collapsed ? 'justify-center gap-0 px-0' : 'gap-3 px-3',
                      active
                        ? 'bg-primary text-primary-foreground shadow-pos-card'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <item.icon className="h-5 w-5 shrink-0 transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100" aria-hidden="true" />
                    {renderLabel(item.name)}
                  </Link>
                )}

                {/* Submenu: height animates via grid-rows trick */}
                {hasSubmenu && (
                  <div
                    className={cn(
                      'grid transition-[grid-template-rows] duration-300 ease-out-custom motion-reduce:transition-none',
                      expanded && !collapsed ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div
                        className={cn(
                          'space-y-0.5 py-0.5 transition-[opacity,transform] duration-300 ease-out-custom motion-reduce:transition-none',
                          expanded && !collapsed ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
                        )}
                      >
                        {renderSubItems(submenus[groupKey])}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

      </aside>
    </>
  );
}