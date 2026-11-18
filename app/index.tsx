import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/hooks/use-auth';
export default function Index(){const {user,loading,hasMembership}=useAuth();if(loading || (user && hasMembership===null)) return <View style={{flex:1,justifyContent:'center'}}><ActivityIndicator/></View>;if(!user)return <Redirect href="/(auth)/sign-in"/>;if(!hasMembership)return <Redirect href="/onboarding"/>;return <Redirect href="/(app)/dashboard"/>;}
