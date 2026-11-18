import { supabase } from '@/lib/supabase';
import { onboardingSchema, signInSchema, signUpSchema, type OnboardingInput } from '@/domain/auth';

export async function signIn(input: unknown) {
  const parsed = signInSchema.parse(input);
  const { error } = await supabase.auth.signInWithPassword(parsed);
  if (error) throw error;
}
export async function signUp(input: unknown) {
  const parsed = signUpSchema.parse(input);
  const { data, error } = await supabase.auth.signUp({
    email: parsed.email,
    password: parsed.password,
    options: { data: { full_name: parsed.fullName } },
  });
  if (error) throw error;
  return data;
}
export async function resetPassword(email: string) {
  const parsed = signInSchema.shape.email.parse(email);
  const { error } = await supabase.auth.resetPasswordForEmail(parsed);
  if (error) throw error;
}
export async function completeOnboarding(input: OnboardingInput) {
  const parsed = onboardingSchema.parse(input);
  const { data, error } = await supabase.rpc('complete_organization_onboarding', {
    organization_name: parsed.organizationName,
    gym_name: parsed.gymName,
    organization_timezone: parsed.timezone,
    organization_language: parsed.defaultLanguage,
  });
  if (error) throw error;
  return data;
}
