import {uploadCloud} from '../demo/cloud.js'
import { apiBaseUrl } from '@/config/runtime';
import { resolveCrmSession } from '@/services/crmSession';
import { supabase } from '@/lib/supabase';
import { isSalonCloudinaryUrl } from '@/services/cloudinaryUrl';
import { imageKindForFolder, prepareImage } from '@/services/imageUploadPolicy';

interface CloudinaryUploadPayload {
  secure_url?: unknown;
  public_id?: unknown;
  asset_id?: unknown;
  table_name?: unknown;
  record_id?: unknown;
  asset_role?: unknown;
}

interface CloudinaryUploadResponse {
  success: boolean;
  data: CloudinaryUploadPayload | null;
  error?: string | null;
}

export interface StructuredMediaTarget {
  tableName: string;
  recordId: string;
  assetRole: string;
}

export interface UploadedMedia {
  secureUrl: string;
  publicId: string | null;
  assetId: string | null;
}

export async function uploadStructuredImageToCloudinary(
  file: File,
  target: StructuredMediaTarget,
  prefix: string,
  scope: 'staff' | 'profile' | 'customer' | 'branch-customer' | 'private-document' = 'staff',
): Promise<UploadedMedia> {
  return upload(file, '', prefix, scope, target);
}

export async function uploadImageToCloudinary(
  file: File,
  folder: string,
  prefix: string,
  scope: 'staff' | 'profile' | 'customer' | 'branch-customer' | 'private-document' = 'staff',
): Promise<string> {
  return (await upload(file, folder, prefix, scope)).secureUrl;
}

async function upload(
  file: File,
  folder: string,
  prefix: string,
  scope: 'staff' | 'profile' | 'customer' | 'branch-customer' | 'private-document',
  target?: StructuredMediaTarget,
): Promise<UploadedMedia> {
  if (!file) throw new Error('No file provided for upload.');
  if (!['image/jpeg','image/png','image/webp',...(scope === 'private-document' ? ['application/pdf'] : [])].includes(file.type)) throw new Error('Please select a JPEG, PNG, WebP or PDF document.');
  if (scope === 'private-document' || file.type==='application/pdf') throw new Error('Private documents are disabled in this demo.')
  const prepared = await prepareImage(file, imageKindForFolder(target ? target.tableName+'/'+target.assetRole : folder, prefix))
  if (prepared.size > 3000000) throw new Error('Choose a smaller photo.')
  const secureUrl = await new Promise<string>((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(prepared)
  })
  return uploadCloud(secureUrl)
}
