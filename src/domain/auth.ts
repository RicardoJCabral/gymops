import { z } from 'zod';

export const emailSchema = z.string().trim().email('Enter a valid email address.');
export const passwordSchema = z.string().min(8, 'Use at least 8 characters.').max(72);
export const signInSchema = z.object({ email: emailSchema, password: passwordSchema });
export const signUpSchema = signInSchema.extend({ fullName: z.string().trim().min(2).max(100) });
export const onboardingSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  gymName: z.string().trim().min(2).max(120),
  timezone: z.string().trim().min(1).default('Europe/Lisbon'),
  defaultLanguage: z.enum(['en', 'pt-PT']).default('pt-PT'),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;
