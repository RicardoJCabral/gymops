import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/hooks/use-auth';
export default function Index(){const {user,loading,hasMembership,organizationDeactivated}=useAuth();if(loading || (user && hasMembership===null)) return <View style={{flex:1,justifyContent:'center'}}><ActivityIndicator/></View>;if(!user)return <Redirect href={organizationDeactivated?{pathname:'/(auth)/sign-in',params:{deactivated:'1'}}:'/(auth)/sign-in'}/>;if(!hasMembership)return <Redirect href="/onboarding"/>;return <Redirect href="/(app)/dashboard"/>;}
