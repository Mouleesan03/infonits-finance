import { redirect } from 'next/navigation';
import { LocalCloudWorkspace } from '@/components/local-cloud-workspace';
import { LocalFinance } from '@/components/local-finance';
import { isSessionExpired } from '@/lib/session-security';
import { configured, serverClient } from '@/lib/supabase/server';
import { secondStepNeeded } from '@/lib/supabase/second-step';

export const dynamic = 'force-dynamic';

export default async function LocalPage({
  searchParams,
}: {
  searchParams: Promise<{ 'mobile-preview'?: string; 'ui-preview'?: string }>;
}) {
  const query = await searchParams;
  const localUiPreview =
    process.env.NODE_ENV === 'development' &&
    (query['mobile-preview'] === '1' || query['ui-preview'] === '1');
  if (localUiPreview) return <LocalFinance />;

  if (!configured()) redirect('/login');
  const db = await serverClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user?.email) redirect('/login');
  if (isSessionExpired(user.last_sign_in_at)) redirect('/login?error=session-expired');
  // Only active workspace members may open the workspace.
  const { data: profile } = await db
    .from('profiles')
    .select('active')
    .eq('id', user.id)
    .maybeSingle();
  if (!profile?.active) redirect('/login?error=membership');
  // Users with an authenticator app enter its code, unless this browser is trusted for the day.
  if (await secondStepNeeded(db, user)) redirect('/login?step=verify');
  return <LocalCloudWorkspace />;
}
