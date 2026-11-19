import { Stack } from 'expo-router';import { GymOpsBrand } from '@/components/brand';import { colors } from '@/theme/tokens';
export default function AppLayout(){return <Stack screenOptions={{headerTitle:()=> <GymOpsBrand/>,headerTitleAlign:'left',headerStyle:{backgroundColor:'#fff'},headerTintColor:colors.ink,headerShadowVisible:true,contentStyle:{backgroundColor:colors.canvas}}}/>}
