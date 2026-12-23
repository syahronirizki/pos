'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { cn } from '@/lib/utils';
import { Bell, User, LogOut, Menu, Sun, Moon, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useTheme } from 'next-themes';

export function Header({ onOpenMobileSidebar }: { onOpenMobileSidebar?: () => void }) {
  const { data: session } = useSession();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === 'dark';

  const user = session?.user;
  const employeeName = user?.name ?? 'User';
  const employeeRole = user?.role ?? 'CASHIER';

  const handleSignOut = () => {
    signOut({ callbackUrl: '/login' });
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4">
      {/* Mobile menu button */}
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={onOpenMobileSidebar}>
        <Menu className="h-5 w-5" />
      </Button>

      {/* Page title - would come from context in real app */}
      <div className="flex-1">
        <h1 className="hidden lg:block text-lg font-semibold truncate">Dashboard</h1>
      </div>

      {/* Right side actions */}
      <div className="flex items-center gap-2">
        {/* Theme toggle: use resolvedTheme so it also works when the stored
            theme is "system" (the old theme === 'dark' check failed there). */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          aria-label={mounted ? (isDark ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
          aria-pressed={mounted ? isDark : undefined}
          title={mounted ? (isDark ? 'Switch to light mode' : 'Switch to dark mode') : 'Toggle theme'}
          suppressHydrationWarning
        >
          {!mounted ? (
            <span className="h-5 w-5" aria-hidden="true" />
          ) : isDark ? (
            <Sun className="h-5 w-5 animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Moon className="h-5 w-5 animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none" aria-hidden="true" />
          )}
        </Button>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
              <Bell className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-medium text-white">
                3
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h4 className="font-semibold">Notifications</h4>
              <Button variant="ghost" size="sm">Mark all read</Button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              {[
                { title: 'Low Stock Alert', message: 'Coffee Beans (500g) is below threshold', time: '5 min ago', unread: true },
                { title: 'Shift Ending Soon', message: 'Your shift ends in 30 minutes', time: '1 hour ago', unread: true },
                { title: 'Refund Processed', message: 'Refund of Rp 50.000 completed', time: '2 hours ago', unread: false },
              ].map((notification, index) => (
                <DropdownMenuItem key={index} className={cn('flex flex-col gap-1 p-3', notification.unread && 'bg-accent/50')}>
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn('font-medium text-sm', notification.unread && 'font-semibold')}>{notification.title}</p>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{notification.time}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{notification.message}</p>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="justify-center py-2 text-primary">
              <Link href="/dashboard/notifications">View all notifications</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-10 w-10 rounded-full" aria-label="User menu">
              <Avatar className="h-10 w-10">
                <AvatarImage src={user?.image ?? ''} alt={employeeName} />
                <AvatarFallback>{employeeName.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="flex items-center gap-2 px-2 py-2">
              <div className="flex-1">
                <p className="font-medium text-sm">{employeeName}</p>
                <p className="text-xs text-muted-foreground capitalize">{employeeRole.toLowerCase()}</p>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/dashboard/profile">
                <User className="h-4 w-4" />
                Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/dashboard/settings">
                <HelpCircle className="h-4 w-4" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleSignOut} className="text-destructive focus:text-destructive">
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}