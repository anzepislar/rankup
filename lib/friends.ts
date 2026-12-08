import { supabase } from './supabase';

export async function fetchAcceptedFriendIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('friends')
    .select('requester_id, addressee_id')
    .eq('status', 'accepted')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);

  if (error || !data) {
    return [];
  }

  return data.map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id));
}

export async function fetchPendingRequestCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('friends')
    .select('id', { count: 'exact', head: true })
    .eq('addressee_id', userId)
    .eq('status', 'pending');

  return count ?? 0;
}

export function subscribeToFriendChanges(tag: string, userId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`friends-changes-${tag}-${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friends' }, (payload) => {
      const row = (payload.new ?? payload.old) as { requester_id?: string; addressee_id?: string } | null;

      if (row && (row.requester_id === userId || row.addressee_id === userId)) {
        onChange();
      }
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
