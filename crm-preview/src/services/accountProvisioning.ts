import { apiBaseUrl } from '@/config/runtime';
import { resolveCrmSession } from '@/services/crmSession';
import { supabase } from '@/lib/supabase';

export interface ProvisionAccountInput {
  type: 'ADMIN' | 'STAFF';
  name: string;
  email: string;
  phone: string;
  password: string;
  gender?: string;
  shopId?: number;
  designation?: string;
  photo?: string;
  specialties?: string[];
  workingStart?: string;
  workingEnd?: string;
  aadhaarDocUrl?: string;
  panDocUrl?: string;
  aadhaarNumber?: string;
  panNumber?: string;
}

export async function provisionAccount(input: ProvisionAccountInput): Promise<{ id: string; staffId: string | null; userName: string; phone: string }> {
  const {data,error}=await supabase.rpc('demo_account',{role:input.type,fullName:input.name,email:input.email,phone:input.phone,shopId:input.shopId||1,designation:input.designation,specialties:input.specialties,photo:input.photo,workingStart:input.workingStart,workingEnd:input.workingEnd})
  if(error)throw error
  return data
}

export async function setStaffPassword(staffId:string,password:string): Promise<void>{
  throw new Error('Real account passwords are disabled in the preview.')
}
