'use client';

import * as React from 'react';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ArrowLeft, Delete, KeyRound, Loader2, Store, User } from 'lucide-react';
import { cn } from '@/lib/utils';

function sanitizeCallbackUrl(raw: string | null) {
  return raw &&
    raw.startsWith('/') &&
    !raw.startsWith('//') &&
    raw !== '/' &&
    !raw.startsWith('/login')
    ? raw
    : '/dashboard';
}

function PinLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = sanitizeCallbackUrl(searchParams.get('callbackUrl'));

  const [employeeCode, setEmployeeCode] = React.useState('');
  const [pin, setPin] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const pinInputRef = React.useRef<HTMLInputElement>(null);

  const canSubmit = employeeCode.trim().length > 0 && pin.length >= 4 && !loading;

  const appendDigit = (digit: string) => {
    setError(null);
    setPin((current) => (current.length < 12 ? current + digit : current));
    pinInputRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError(null);

    try {
      const result = await signIn('pin', {
        employeeCode: employeeCode.trim().toUpperCase(),
        pin,
        redirect: false,
        callbackUrl,
      });

      if (result?.error) {
        setError(
          result.error.includes('ACCOUNT_DISABLED')
            ? 'This account is disabled. Contact administrator.'
            : 'Invalid employee code or PIN. Try again.'
        );
        setPin('');
        pinInputRef.current?.focus();
      } else if (result?.ok) {
        router.push(callbackUrl);
        router.refresh();
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mb-4 flex justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Store className="h-6 w-6" aria-hidden="true" />
          </span>
        </div>
        <CardTitle className="text-2xl">Quick login with PIN</CardTitle>
        <CardDescription>Enter your employee code and PIN to open POS Pro</CardDescription>
      </CardHeader>

      <CardContent>
        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="employeeCode" className="pos-label">
              Employee code
            </label>
            <div className="relative mt-1">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="employeeCode"
                value={employeeCode}
                onChange={(e) => {
                  setError(null);
                  setEmployeeCode(e.target.value.toUpperCase().replace(/\s/g, ''));
                }}
                placeholder="EMP-001"
                className="pl-10 uppercase"
                autoComplete="off"
                autoCapitalize="characters"
                autoFocus
                required
                disabled={loading}
              />
            </div>
          </div>

          <div>
            <label htmlFor="pin" className="pos-label">
              PIN
            </label>
            <div className="relative mt-1">
              <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="pin"
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => {
                  setError(null);
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 12));
                }}
                placeholder="••••••"
                className="pl-10 pr-16 tracking-[0.3em]"
                autoComplete="off"
                required
                disabled={loading}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground" aria-hidden="true">
                {pin.length}/12
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2" aria-label="PIN keypad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <Button
                key={digit}
                type="button"
                variant="outline"
                size="lg"
                disabled={loading}
                onClick={() => appendDigit(digit)}
                aria-label={`Enter ${digit}`}
                className="text-lg font-semibold tabular-nums transition-transform duration-150 hover:bg-accent active:scale-95 motion-reduce:transition-none"
              >
                {digit}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={loading || pin.length === 0}
              onClick={() => {
                setPin('');
                pinInputRef.current?.focus();
              }}
              className="text-sm font-medium text-muted-foreground"
            >
              Clear
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={loading}
              onClick={() => appendDigit('0')}
              aria-label="Enter 0"
              className="text-lg font-semibold tabular-nums transition-transform duration-150 hover:bg-accent active:scale-95 motion-reduce:transition-none"
            >
              0
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={loading || pin.length === 0}
              onClick={() => {
                setPin((current) => current.slice(0, -1));
                pinInputRef.current?.focus();
              }}
              aria-label="Delete last digit"
              className="text-muted-foreground"
            >
              <Delete className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>

          <Button type="submit" className={cn('w-full transition-transform duration-150 active:scale-[0.99] motion-reduce:transition-none')} size="lg" disabled={!canSubmit}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Signing in...
              </>
            ) : (
              'Sign in with PIN'
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex flex-col gap-4">
        <Separator />
        <p className="text-center text-sm text-muted-foreground">
          Demo: <span className="font-medium text-foreground">EMP-001</span> · PIN <span className="font-medium text-foreground">123456</span>
        </p>
        <Button variant="ghost" size="sm" asChild className="w-full">
          <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            Back to email login
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export default function PinLoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/50 px-4 py-8">
      <React.Suspense
        fallback={
          <Card className="w-full max-w-md">
            <CardContent className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading PIN login" />
            </CardContent>
          </Card>
        }
      >
        <PinLoginForm />
      </React.Suspense>
    </div>
  );
}
