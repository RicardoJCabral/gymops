import { z } from 'zod';
export const assetStatus=z.enum(['operational','faulty','under_maintenance','out_of_service','retired']);
export const assetInput=z.object({name:z.string().trim().min(2).max(120),gymId:z.string().uuid(),areaId:z.string().uuid().nullable().optional(),category:z.string().trim().min(1).max(80),manufacturer:z.string().trim().max(120).optional(),model:z.string().trim().max(120).optional(),operationalStatus:assetStatus.default('operational'),replacementValue:z.number().nonnegative().nullable().optional()});
export type AssetInput=z.infer<typeof assetInput>;
