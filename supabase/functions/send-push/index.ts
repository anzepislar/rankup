// Sends push notifications to every device of a user: Expo push for the phone app, Web Push for browsers/PWA.
//
// Friend notifications, called by the app (user's login token required):
//   supabase.functions.invoke('send-push', { body: { type: 'friend_request' | 'friend_accepted', targetUserId } })
// Grade reminders, called daily by pg_cron (migration *_engagement_reminders.sql) with header x-cron-secret:
//   { type: 'reminders' }
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET (see supabase/functions/.env.example).
// Deployed with verify_jwt off (supabase/config.jsonc): the cron call has no user token, and the friend
// path checks the token itself below.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

type PushType = 'friend_request' | 'friend_accepted' | 'reminders';
type Message = { title: string; body: string; data: Record<string, unknown> };

const REMINDER: Message = {
  title: '📚 Time to update your grades!',
  body: 'Your friends are competing. Don’t fall behind.',
  data: { type: 'engagement_reminder', url: '/home' },
};

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT')!,
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!
);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Sends to every device of userId unless they turned notifications off. Returns devices reached. */
async function sendToUser(userId: string, message: Message): Promise<number> {
  const [{ data: target }, { data: subscriptions }] = await Promise.all([
    admin.from('profiles').select('notifications_enabled').eq('id', userId).maybeSingle(),
    admin.from('push_subscriptions').select('id, kind, token, web_subscription').eq('user_id', userId),
  ]);

  if (target?.notifications_enabled === false || !subscriptions?.length) {
    return 0;
  }

  const { title, body, data } = message;
  const expoTokens = subscriptions.filter((s) => s.kind === 'expo').map((s) => s.token);
  const webSubscriptions = subscriptions.filter((s) => s.kind === 'web');
  const expiredIds: string[] = [];

  // ponytail: Expo "DeviceNotRegistered" tokens aren't cleaned up; read the push receipts if they pile up.
  if (expoTokens.length) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(expoTokens.map((to) => ({ to, title, body, data }))),
    });
  }

  await Promise.all(
    webSubscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription.web_subscription, JSON.stringify({ title, body, data }));
      } catch (error) {
        // 404/410: the browser unsubscribed or the subscription expired.
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(subscription.id);
        }
      }
    })
  );

  if (expiredIds.length) {
    await admin.from('push_subscriptions').delete().in('id', expiredIds);
  }

  return expoTokens.length + webSubscriptions.length - expiredIds.length;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const { type, targetUserId } = (await req.json().catch(() => ({}))) as {
    type?: PushType;
    targetUserId?: string;
  };

  if (type === 'reminders') {
    const secret = Deno.env.get('CRON_SECRET');

    if (!secret || req.headers.get('x-cron-secret') !== secret) {
      return json({ error: 'Forbidden' }, 403);
    }

    const { data: userIds, error } = await admin.rpc('claim_reminder_recipients');

    if (error) {
      return json({ error: error.message }, 500);
    }

    const sent = await Promise.all((userIds as string[]).map((id) => sendToUser(id, REMINDER)));
    return json({ users: sent.length, sent: sent.reduce((a, b) => a + b, 0) });
  }

  // The sender comes from their login token, never from the request body.
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const {
    data: { user },
  } = await admin.auth.getUser(jwt);

  if (!user) {
    return json({ error: 'Not signed in' }, 401);
  }

  // Only notify when the matching friends row really exists, so nobody can use this to spam other users.
  const friendRow =
    type === 'friend_request'
      ? { requester_id: user.id, addressee_id: targetUserId, status: 'pending' }
      : type === 'friend_accepted'
        ? { requester_id: targetUserId, addressee_id: user.id, status: 'accepted' }
        : null;

  if (!friendRow || typeof targetUserId !== 'string') {
    return json({ error: 'Bad request' }, 400);
  }

  const { data: friendship } = await admin.from('friends').select('id').match(friendRow).maybeSingle();

  if (!friendship) {
    return json({ error: 'No matching friend request' }, 403);
  }

  const { data: sender } = await admin.from('profiles').select('username').eq('id', user.id).maybeSingle();
  const name = sender?.username || 'Someone';
  const data = { type, from_user_id: user.id, url: type === 'friend_request' ? '/home' : '/ranks' };
  const message: Message =
    type === 'friend_request'
      ? { title: 'New Friend Request 👋', body: `${name} wants to be your friends on RankUp`, data }
      : { title: 'Friend Request Accepted! 🎉', body: `${name} accepted your friend request`, data };

  return json({ sent: await sendToUser(targetUserId, message) });
});
