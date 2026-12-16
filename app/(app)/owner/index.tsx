import { useCallback,useState } from 'react';import { useFocusEffect } from 'expo-router';import { StyleSheet,Text,View } from 'react-native';import { Badge,Button,Card,EmptyState,Header,LoadingState,Page } from '@/components/ui';import { useLanguage } from '@/hooks/use-language';import { listOrganizationsForOwner,setOrganizationPlanTier,type OwnerOrganization } from '@/services/owner-service';import { colors,spacing } from '@/theme/tokens';
const TIERS:Array<'free'|'premium'|'gold'>=['free','premium','gold'];
export default function OwnerOrganizations(){
  const{language}=useLanguage(),pt=language==='pt-PT';
  const[items,setItems]=useState<OwnerOrganization[]>([]);
  const[error,setError]=useState('');
  const[loading,setLoading]=useState(true);
  const[busyId,setBusyId]=useState('');
  const load=useCallback(async()=>{try{setItems(await listOrganizationsForOwner());setError('')}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível carregar as organizações':'Unable to load organizations')}finally{setLoading(false)}},[pt]);
  useFocusEffect(useCallback(()=>{void load()},[load]));
  async function changeTier(org:OwnerOrganization,tier:'free'|'premium'|'gold'){
    if(tier===org.plan_tier)return;
    try{setBusyId(org.id);await setOrganizationPlanTier(org.id,tier);await load()}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível alterar o plano':'Unable to change plan')}finally{setBusyId('')}
  }
  return <Page>
    <Header eyebrow="GYMOPS OWNER" title={pt?'Organizações e subscrições':'Organizations & subscriptions'} subtitle={pt?'Área reservada ao dono da aplicação para dar suporte e gerir planos.':'Owner-only area to give support and manage plans.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
    {error?<Text style={s.error}>{error}</Text>:null}
    {loading?<LoadingState/>:items.length===0?<EmptyState title={pt?'Sem organizações':'No organizations found'} body={pt?'Ainda não existem organizações registadas.':'No organizations have been created yet.'}/>:items.map(org=>
      <Card key={org.id}>
        <View style={s.row}><View style={{flex:1}}><Text style={s.name}>{org.name}</Text><Text style={s.meta}>{org.slug}</Text></View><Badge text={org.status} tone={org.status==='active'?'positive':'danger'}/></View>
        <View style={s.statsRow}>
          <Text style={s.stat}>{pt?`${org.gym_count} ginásios`:`${org.gym_count} gyms`}</Text>
          <Text style={s.stat}>{pt?`${org.member_count} membros`:`${org.member_count} members`}</Text>
          <Text style={s.stat}>{pt?`${org.work_order_count} OTs`:`${org.work_order_count} work orders`}</Text>
        </View>
        <Text style={s.label}>{pt?'Plano':'Plan'}</Text>
        <View style={s.tierRow}>
          {TIERS.map(tier=><Button key={tier} label={tier} variant={tier===org.plan_tier?'primary':'secondary'} disabled={busyId===org.id} onPress={()=>changeTier(org,tier)}/>)}
        </View>
      </Card>)}
  </Page>
}
const s=StyleSheet.create({row:{flexDirection:'row',gap:spacing.md,alignItems:'center'},name:{fontSize:18,fontWeight:'900',color:colors.ink},meta:{color:colors.muted,marginTop:3},statsRow:{flexDirection:'row',gap:spacing.md,flexWrap:'wrap',marginTop:spacing.md},stat:{color:colors.inkSoft,fontWeight:'700'},label:{fontWeight:'800',color:colors.inkSoft,marginTop:spacing.lg,marginBottom:6},tierRow:{flexDirection:'row',gap:spacing.sm,flexWrap:'wrap'},error:{color:colors.danger}});
