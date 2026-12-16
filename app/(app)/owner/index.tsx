import { useCallback,useState } from 'react';import { router,useFocusEffect } from 'expo-router';import { StyleSheet,Text,TextInput,View } from 'react-native';import { Badge,Button,Card,EmptyState,Header,LoadingState,Page } from '@/components/ui';import { useLanguage } from '@/hooks/use-language';import { listOrganizationsForOwner,ownerCreateOrganization,ownerEnterOrganization,setOrganizationPlanTier,type OwnerOrganization } from '@/services/owner-service';import { colors,radii,spacing } from '@/theme/tokens';
const TIERS:Array<'free'|'premium'|'gold'>=['free','premium','gold'];
export default function OwnerOrganizations(){
  const{language}=useLanguage(),pt=language==='pt-PT';
  const[items,setItems]=useState<OwnerOrganization[]>([]);
  const[error,setError]=useState('');
  const[loading,setLoading]=useState(true);
  const[busyId,setBusyId]=useState('');
  const[creating,setCreating]=useState(false);
  const[newOrgName,setNewOrgName]=useState('');
  const[newGymName,setNewGymName]=useState('');
  const[createBusy,setCreateBusy]=useState(false);
  const[enteringId,setEnteringId]=useState('');
  const load=useCallback(async()=>{try{setItems(await listOrganizationsForOwner());setError('')}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível carregar as organizações':'Unable to load organizations')}finally{setLoading(false)}},[pt]);
  useFocusEffect(useCallback(()=>{void load()},[load]));
  async function changeTier(org:OwnerOrganization,tier:'free'|'premium'|'gold'){
    if(tier===org.plan_tier)return;
    try{setBusyId(org.id);await setOrganizationPlanTier(org.id,tier);await load()}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível alterar o plano':'Unable to change plan')}finally{setBusyId('')}
  }
  async function createClient(){
    try{setCreateBusy(true);setError('');await ownerCreateOrganization({organizationName:newOrgName,gymName:newGymName});setNewOrgName('');setNewGymName('');setCreating(false);await load()}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível criar o cliente':'Unable to create client')}finally{setCreateBusy(false)}
  }
  async function enterOrganization(org:OwnerOrganization){
    try{setEnteringId(org.id);setError('');await ownerEnterOrganization(org.id);router.replace('/(app)/dashboard')}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível entrar na organização':'Unable to enter organization');setEnteringId('')}
  }
  return <Page>
    <Header eyebrow="GYMOPS OWNER" title={pt?'Organizações e subscrições':'Organizations & subscriptions'} subtitle={pt?'Área reservada ao dono da aplicação para dar suporte, gerir planos e criar novos clientes.':'Owner-only area to give support, manage plans and create new clients.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
    {error?<Text selectable style={s.error}>{error}</Text>:null}
    <Card>
      <View style={s.row}><Text style={s.name}>{pt?'Novo cliente':'New client'}</Text>{creating?null:<Button label={pt?'+ Criar novo cliente':'+ Create new client'} variant="secondary" onPress={()=>setCreating(true)}/>}</View>
      {creating?<View style={s.space}>
        <Text style={s.label}>{pt?'Nome da organização/cadeia':'Organization/chain name'}</Text>
        <TextInput value={newOrgName} onChangeText={setNewOrgName} placeholder={pt?'Ex.: Fitness Clube Lda':'e.g. Fitness Club Ltd'} style={s.input}/>
        <Text style={s.label}>{pt?'Nome do primeiro ginásio':'First gym name'}</Text>
        <TextInput value={newGymName} onChangeText={setNewGymName} placeholder={pt?'Ex.: Ginásio Central':'e.g. Downtown Gym'} style={s.input}/>
        <View style={s.rowButtons}>
          <Button label={createBusy?'…':pt?'Criar':'Create'} disabled={createBusy||newOrgName.trim().length<2||newGymName.trim().length<2} onPress={createClient}/>
          <Button label={pt?'Cancelar':'Cancel'} variant="secondary" disabled={createBusy} onPress={()=>{setCreating(false);setNewOrgName('');setNewGymName('')}}/>
        </View>
        <Text style={s.help}>{pt?'Depois de criar, use "Entrar no ambiente" para aceder à nova organização e convidar o administrador real do cliente (Utilizadores > Convidar, com a função Administrador da organização).':'After creating, use "Enter environment" to access the new organization and invite the client\'s real admin (Users > Invite, with the Organization Admin role).'}</Text>
      </View>:null}
    </Card>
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
        <View style={s.space}><Button label={enteringId===org.id?'…':pt?'Entrar no ambiente':'Enter environment'} variant="secondary" disabled={enteringId===org.id} onPress={()=>enterOrganization(org)}/></View>
        <Text style={s.help}>{pt?'Dá-lhe acesso total a esta organização para corrigir dados de suporte. Saia a partir do seu perfil quando terminar.':'Gives you full access to this organization to fix support data. Exit from your profile when done.'}</Text>
      </Card>)}
  </Page>
}
const s=StyleSheet.create({row:{flexDirection:'row',gap:spacing.md,alignItems:'center'},rowButtons:{flexDirection:'row',gap:spacing.sm,marginTop:spacing.md},name:{fontSize:18,fontWeight:'900',color:colors.ink},meta:{color:colors.muted,marginTop:3},statsRow:{flexDirection:'row',gap:spacing.md,flexWrap:'wrap',marginTop:spacing.md},stat:{color:colors.inkSoft,fontWeight:'700'},label:{fontWeight:'800',color:colors.inkSoft,marginTop:spacing.lg,marginBottom:6},tierRow:{flexDirection:'row',gap:spacing.sm,flexWrap:'wrap'},error:{color:colors.danger},input:{borderWidth:1,borderColor:colors.line,borderRadius:radii.sm,padding:13,backgroundColor:'#fff'},space:{marginTop:spacing.lg},help:{color:colors.muted,marginTop:spacing.sm}});
