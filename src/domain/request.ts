import { z } from 'zod';
export const requestCategories=['mechanical','electrical','electronic','safety','cleaning','facility','other'] as const;
export const publicRequestSchema=z.object({description:z.string().trim().min(10).max(2000),category:z.enum(requestCategories),requesterName:z.string().trim().max(100).optional(),requesterEmail:z.union([z.literal(''),z.string().trim().email()]).optional()});
export type RequestCategory=typeof requestCategories[number];
