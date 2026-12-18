import { supabase } from '@/lib/supabase';

export interface CrmAccountRequest {
  role: 'MANAGER' | 'STAFF';
  email: string;
  password?: string;
  userName: string;
  fullName: string;
  phone: string;
  shopId: number;
  userId?: string;
  staffId?: string;
}

export async function saveCrmLoginAccount(request: CrmAccountRequest): Promise<{ userId: string }> {
  const {password, ...details}=request
  const {data,error}=await supabase.rpc('demo_account',details)
  if(error)throw error
  return data
}
