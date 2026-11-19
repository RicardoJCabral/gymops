import { z } from 'zod';
export const invitationPasswordSchema=z.object({password:z.string().min(8,'Use at least 8 characters.').max(72),confirmPassword:z.string()}).refine(v=>v.password===v.confirmPassword,{message:'Passwords do not match.',path:['confirmPassword']});
export type InvitationPasswordInput=z.infer<typeof invitationPasswordSchema>;
