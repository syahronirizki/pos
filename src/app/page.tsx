import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';

// The root route has no page of its own: signed-in users go to the
// dashboard, everyone else to the custom login page. This prevents
// post-login redirects to "/" from landing on a 404.
export default async function RootPage() {
  const session = await auth();
  redirect(session ? '/dashboard' : '/login');
}
