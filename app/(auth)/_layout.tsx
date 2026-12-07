import { Stack } from 'expo-router';
import { LanguageProvider } from '@/providers/language-provider';

export default function AuthLayout(){
  return (
    <LanguageProvider>
      <Stack screenOptions={{headerShown:false}} />
    </LanguageProvider>
  );
}
