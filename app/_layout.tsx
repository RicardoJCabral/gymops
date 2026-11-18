import { Stack } from 'expo-router';
import { AuthProvider } from '@/providers/auth-provider';
export default function RootLayout(){return <AuthProvider><Stack screenOptions={{headerStyle:{backgroundColor:'#0B1220'},headerTintColor:'#fff'}}><Stack.Screen name="index" options={{headerShown:false}}/><Stack.Screen name="(auth)" options={{headerShown:false}}/><Stack.Screen name="onboarding" options={{title:'Set up GymOps'}}/><Stack.Screen name="(app)" options={{headerShown:false}}/></Stack></AuthProvider>;}
