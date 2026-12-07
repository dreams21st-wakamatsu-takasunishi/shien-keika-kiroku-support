import { supabase } from '../lib/supabase';
import { getAccessDeviceToken } from '../utils/accessDevice';

export type CurrentFacilityDevice =
  | { kind: 'unregistered' }
  | { kind: 'personal' | 'facility_shared'; status: 'pending' | 'approved' | 'revoked'; label: string };

export async function loadCurrentFacilityDevice(): Promise<CurrentFacilityDevice> {
  if (!supabase) throw new Error('端末の登録にはオンライン接続が必要です。');
  const { data: id, error: lookupError } = await supabase.rpc('current_organization_device_id', { p_device_token: getAccessDeviceToken() });
  if (lookupError) throw lookupError;
  if (id === null) return { kind: 'unregistered' };
  if (typeof id !== 'string' || !id) throw new Error('端末の登録状況を確認できませんでした。');
  const { data, error } = await supabase.from('organization_devices')
    .select('device_kind,status,label')
    .eq('id', id)
    .single();
  if (error) throw error;
  if ((data?.device_kind !== 'personal' && data?.device_kind !== 'facility_shared')
    || !['pending', 'approved', 'revoked'].includes(data.status) || typeof data.label !== 'string') {
    throw new Error('端末の登録状況を確認できませんでした。');
  }
  return { kind: data.device_kind, status: data.status, label: data.label };
}
