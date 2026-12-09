// Sends a push notification about a friend request to every device of the target user:
// Expo push for the phone app, Web Push for browsers/PWA.
//
// Called by the app: supabase.functions.invoke('send-push', { body: { type, targetUserId } })
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (see supabase/functions/.env.example).

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

type PushType = 'friend_request' | 'friend_accepted';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // The sender comes from their login token, never from the request body.
  const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const {
    data: { user },
  } = await admin.auth.getUser(jwt);

  if (!user) {
    return json({ error: 'Not signed in' }, 401);
  }

  const { type, targetUserId } = (await req.json().catch(() => ({}))) as {
    type?: PushType;
    targetUserId?: string;
  };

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

  const [{ data: sender }, { data: target }, { data: subscriptions }] = await Promise.all([
    admin.from('profiles').select('username').eq('id', user.id).maybeSingle(),
    admin.from('profiles').select('notifications_enabled').eq('id', targetUserId).maybeSingle(),
    admin.from('push_subscriptions').select('id, kind, token, web_subscription').eq('user_id', targetUserId),
  ]);

  if (target?.notifications_enabled === false || !subscriptions?.length) {
    return json({ sent: 0 });
  }

  const name = sender?.username || 'Someone';
  const message =
    type === 'friend_request'
      ? { title: 'New Friend Request 👋', body: `${name} wants to be your friends on RankUp`, url: '/home' }
      : { title: 'Friend Request Accepted! 🎉', body: `${name} accepted your friend request`, url: '/ranks' };
  const data = { type, from_user_id: user.id, url: message.url };

  const expoTokens = subscriptions.filter((s) => s.kind === 'expo').map((s) => s.token);
  const webSubscriptions = subscriptions.filter((s) => s.kind === 'web');
  const expiredIds: string[] = [];

  // ponytail: Expo "DeviceNotRegistered" tokens aren't cleaned up; read the push receipts if they pile up.
  if (expoTokens.length) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(expoTokens.map((to) => ({ to, title: message.title, body: message.body, data }))),
    });
  }

  await Promise.all(
    webSubscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(
          subscription.web_subscription,
          JSON.stringify({ title: message.title, body: message.body, data })
        );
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

  return json({ sent: expoTokens.length + webSubscriptions.length - expiredIds.length });
});
