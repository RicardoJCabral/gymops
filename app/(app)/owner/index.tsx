import { useCallback,useState } from 'react';import { router,useFocusEffect } from 'expo-router';import { StyleSheet,Text,TextInput,View } from 'react-native';import { Badge,Button,Card,EmptyState,Header,LoadingState,Page } from '@/components/ui';import { useLanguage } from '@/hooks/use-language';import { listOrganizationsForOwner,ownerCreateOrganization,ownerDeleteOrganization,ownerEnterOrganization,ownerListDeletedOrganizations,ownerListOrganizationGyms,ownerListOrganizationMembers,ownerMoveUserToOrganization,ownerRestoreOrganization,setOrganizationPlanTier,type OwnerDeletedOrganization,type OwnerOrganization,type OwnerOrgGym,type OwnerOrgMember } from '@/services/owner-service';import { colors,radii,spacing } from '@/theme/tokens';
const TIERS:Array<'free'|'premium'|'gold'>=['free','premium','gold'];
const ROLES=['organization_admin','maintenance_manager','gym_manager','technician','staff','viewer'];
function roleNeedsGyms(role:string){return role!=='organization_admin'&&role!=='maintenance_manager'}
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
  const[expandedOrgId,setExpandedOrgId]=useState('');
  const[membersByOrg,setMembersByOrg]=useState<Record<string,OwnerOrgMember[]>>({});
  const[membersLoadingId,setMembersLoadingId]=useState('');
  const[movingMembershipId,setMovingMembershipId]=useState('');
  const[moveDestOrgId,setMoveDestOrgId]=useState('');
  const[moveRole,setMoveRole]=useState('technician');
  const[moveGymIds,setMoveGymIds]=useState<string[]>([]);
  const[destGyms,setDestGyms]=useState<OwnerOrgGym[]>([]);
  const[moveBusy,setMoveBusy]=useState(false);
  const[deleteBusyId,setDeleteBusyId]=useState('');
  const[deletingOrgId,setDeletingOrgId]=useState('');
  const[deleteConfirmText,setDeleteConfirmText]=useState('');
  const[showDeleted,setShowDeleted]=useState(false);
  const[deletedItems,setDeletedItems]=useState<OwnerDeletedOrganization[]>([]);
  const[deletedLoading,setDeletedLoading]=useState(false);
  const[restoreBusyId,setRestoreBusyId]=useState('');
  const load=useCallback(async()=>{try{setItems(await listOrganizationsForOwner());setError('')}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível carregar as organizações':'Unable to load organizations')}finally{setLoading(false)}},[pt]);
  useFocusEffect(useCallback(()=>{void load()},[load]));
  async function toggleMembers(org:OwnerOrganization){
    if(expandedOrgId===org.id){setExpandedOrgId('');setMovingMembershipId('');return}
    setExpandedOrgId(org.id);setMovingMembershipId('');
    if(membersByOrg[org.id])return;
    try{setMembersLoadingId(org.id);const members=await ownerListOrganizationMembers(org.id);setMembersByOrg(prev=>({...prev,[org.id]:members}))}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível carregar os membros':'Unable to load members')}finally{setMembersLoadingId('')}
  }
  function startMove(member:OwnerOrgMember){setMovingMembershipId(member.membership_id);setMoveDestOrgId('');setMoveRole('technician');setMoveGymIds([]);setDestGyms([])}
  async function selectMoveDestOrg(orgId:string){
    setMoveDestOrgId(orgId);setMoveGymIds([]);
    try{setDestGyms(await ownerListOrganizationGyms(orgId))}catch{setDestGyms([])}
  }
  function toggleGymId(gymId:string){setMoveGymIds(prev=>prev.includes(gymId)?prev.filter(g=>g!==gymId):[...prev,gymId])}
  async function confirmMove(sourceOrgId:string){
    try{
      setMoveBusy(true);setError('');
      await ownerMoveUserToOrganization({membershipId:movingMembershipId,destinationOrgId:moveDestOrgId,newRole:moveRole,destinationGymIds:roleNeedsGyms(moveRole)?moveGymIds:undefined});
      setMovingMembershipId('');
      setMembersByOrg(prev=>{const next={...prev};delete next[sourceOrgId];delete next[moveDestOrgId];return next});
      await load();
    }catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível mover o utilizador':'Unable to move user')}finally{setMoveBusy(false)}
  }
  function startDelete(org:OwnerOrganization){setDeletingOrgId(org.id);setDeleteConfirmText('');setError('')}
  function cancelDelete(){setDeletingOrgId('');setDeleteConfirmText('')}
  async function confirmDelete(org:OwnerOrganization){
    if(deleteConfirmText.trim()!==org.name)return;
    try{
      setDeleteBusyId(org.id);setError('');
      await ownerDeleteOrganization(org.id,deleteConfirmText.trim());
      setDeletingOrgId('');setDeleteConfirmText('');
      if(expandedOrgId===org.id)setExpandedOrgId('');
      await load();
      if(showDeleted)await loadDeleted();
    }catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível eliminar a organização':'Unable to delete organization')}finally{setDeleteBusyId('')}
  }
  async function loadDeleted(){
    try{setDeletedLoading(true);setDeletedItems(await ownerListDeletedOrganizations())}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível carregar as organizações eliminadas':'Unable to load deleted organizations')}finally{setDeletedLoading(false)}
  }
  async function toggleDeletedSection(){
    if(showDeleted){setShowDeleted(false);return}
    setShowDeleted(true);await loadDeleted();
  }
  async function restoreOrganization(deleted:OwnerDeletedOrganization){
    try{setRestoreBusyId(deleted.id);setError('');await ownerRestoreOrganization(deleted.id);await loadDeleted();await load()}catch(e){setError(e instanceof Error?e.message:pt?'Não foi possível recuperar a organização':'Unable to restore organization')}finally{setRestoreBusyId('')}
  }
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
        <View style={s.rowButtons}>
          <Button label={enteringId===org.id?'…':pt?'Entrar no ambiente':'Enter environment'} variant="secondary" disabled={enteringId===org.id} onPress={()=>enterOrganization(org)}/>
          <Button label={expandedOrgId===org.id?(pt?'Ocultar membros':'Hide members'):(pt?'Ver membros':'View members')} variant="secondary" onPress={()=>toggleMembers(org)}/>
          <Button label={deleteBusyId===org.id?'…':pt?'Eliminar organização':'Delete organization'} variant="danger" disabled={deleteBusyId===org.id} onPress={()=>startDelete(org)}/>
        </View>
        <Text style={s.help}>{pt?'Dá-lhe acesso total a esta organização para corrigir dados de suporte. Saia a partir do seu perfil quando terminar.':'Gives you full access to this organization to fix support data. Exit from your profile when done.'}</Text>
        {deletingOrgId===org.id?<Card>
          <Text style={s.dangerTitle}>{pt?'Eliminar esta organização?':'Delete this organization?'}</Text>
          <Text style={s.help}>{pt?`Esta organização tem atualmente ${org.gym_count} ginásio(s), ${org.member_count} membro(s) e ${org.work_order_count} OT(s). Ao eliminar, o acesso de todos os membros é desativado de imediato (deixam de conseguir iniciar sessão e recebem uma mensagem a pedir para contactar o suporte).`:`This organization currently has ${org.gym_count} gym(s), ${org.member_count} member(s) and ${org.work_order_count} work order(s). Deleting it immediately deactivates access for every member (they can no longer sign in and are told to contact support).`}</Text>
          <Text style={s.help}>{pt?'Nada é removido de verdade: a organização e os seus dados ficam escondidos e tudo pode ser recuperado na totalidade em "Organizações eliminadas", no fundo desta página.':'Nothing is actually removed: the organization and its data are just hidden and everything can be fully recovered from "Deleted organizations" at the bottom of this page.'}</Text>
          <Text style={s.label}>{pt?`Escreva "${org.name}" para confirmar`:`Type "${org.name}" to confirm`}</Text>
          <TextInput value={deleteConfirmText} onChangeText={setDeleteConfirmText} placeholder={org.name} style={s.input} autoCapitalize="none" autoCorrect={false}/>
          <View style={s.rowButtons}>
            <Button label={deleteBusyId===org.id?'…':pt?'Eliminar definitivamente':'Delete permanently'} variant="danger" disabled={deleteBusyId===org.id||deleteConfirmText.trim()!==org.name} onPress={()=>confirmDelete(org)}/>
            <Button label={pt?'Cancelar':'Cancel'} variant="secondary" disabled={deleteBusyId===org.id} onPress={cancelDelete}/>
          </View>
        </Card>:null}
        {expandedOrgId===org.id?<View style={s.space}>
          {membersLoadingId===org.id?<LoadingState/>:(membersByOrg[org.id]??[]).length===0?<Text style={s.help}>{pt?'Sem membros.':'No members.'}</Text>:(membersByOrg[org.id]??[]).map(member=>
            <View key={member.membership_id} style={s.memberRow}>
              <View style={{flex:1}}><Text style={s.memberName}>{member.full_name||member.email}</Text><Text style={s.memberMeta}>{member.email} · {member.role}</Text></View>
              <Button label={pt?'Mover':'Move'} variant="secondary" onPress={()=>startMove(member)}/>
            </View>)}
          {movingMembershipId?<Card>
            <Text style={s.label}>{pt?'Mover para a organização':'Move to organization'}</Text>
            <View style={s.tierRow}>{items.filter(o=>o.id!==org.id).map(dest=><Button key={dest.id} label={dest.name} variant={moveDestOrgId===dest.id?'primary':'secondary'} onPress={()=>selectMoveDestOrg(dest.id)}/>)}</View>
            <Text style={s.label}>{pt?'Função':'Role'}</Text>
            <View style={s.tierRow}>{ROLES.map(role=><Button key={role} label={role} variant={moveRole===role?'primary':'secondary'} onPress={()=>setMoveRole(role)}/>)}</View>
            {roleNeedsGyms(moveRole)&&moveDestOrgId?<View><Text style={s.label}>{pt?'Ginásios (opcional, senão sem acesso a nenhum)':'Gyms (optional, otherwise no gym access)'}</Text><View style={s.tierRow}>{destGyms.map(gym=><Button key={gym.id} label={gym.name} variant={moveGymIds.includes(gym.id)?'primary':'secondary'} onPress={()=>toggleGymId(gym.id)}/>)}</View></View>:null}
            <View style={s.rowButtons}>
              <Button label={moveBusy?'…':pt?'Confirmar':'Confirm'} disabled={moveBusy||!moveDestOrgId} onPress={()=>confirmMove(org.id)}/>
              <Button label={pt?'Cancelar':'Cancel'} variant="secondary" disabled={moveBusy} onPress={()=>setMovingMembershipId('')}/>
            </View>
          </Card>:null}
        </View>:null}
      </Card>)}
    <Card>
      <View style={s.row}><Text style={s.name}>{pt?'Organizações eliminadas':'Deleted organizations'}</Text><Button label={showDeleted?(pt?'Ocultar':'Hide'):(pt?'Ver':'View')} variant="secondary" onPress={toggleDeletedSection}/></View>
      {showDeleted?<View style={s.space}>
        {deletedLoading?<LoadingState/>:deletedItems.length===0?<Text style={s.help}>{pt?'Nenhuma organização eliminada.':'No deleted organizations.'}</Text>:deletedItems.map(d=>
          <View key={d.id} style={s.memberRow}>
            <View style={{flex:1}}>
              <Text style={s.memberName}>{d.name}</Text>
              <Text style={s.memberMeta}>{pt?'Eliminada em':'Deleted on'} {new Date(d.deleted_at).toLocaleString()}{d.deleted_by_email?` · ${d.deleted_by_email}`:''} · {pt?`${d.gym_count} ginásios`:`${d.gym_count} gyms`}</Text>
            </View>
            <Button label={restoreBusyId===d.id?'…':pt?'Recuperar':'Restore'} disabled={restoreBusyId===d.id} onPress={()=>restoreOrganization(d)}/>
          </View>)}
      </View>:null}
    </Card>
  </Page>
}
const s=StyleSheet.create({row:{flexDirection:'row',gap:spacing.md,alignItems:'center'},rowButtons:{flexDirection:'row',gap:spacing.sm,marginTop:spacing.md,flexWrap:'wrap'},name:{fontSize:18,fontWeight:'900',color:colors.ink},meta:{color:colors.muted,marginTop:3},statsRow:{flexDirection:'row',gap:spacing.md,flexWrap:'wrap',marginTop:spacing.md},stat:{color:colors.inkSoft,fontWeight:'700'},label:{fontWeight:'800',color:colors.inkSoft,marginTop:spacing.lg,marginBottom:6},tierRow:{flexDirection:'row',gap:spacing.sm,flexWrap:'wrap'},error:{color:colors.danger},input:{borderWidth:1,borderColor:colors.line,borderRadius:radii.sm,padding:13,backgroundColor:'#fff'},space:{marginTop:spacing.lg},help:{color:colors.muted,marginTop:spacing.sm},memberRow:{flexDirection:'row',gap:spacing.md,alignItems:'center',paddingVertical:spacing.sm,borderBottomWidth:1,borderBottomColor:colors.line},memberName:{fontWeight:'800',color:colors.ink},memberMeta:{color:colors.muted,marginTop:2,fontSize:12},dangerTitle:{fontSize:16,fontWeight:'900',color:colors.danger}});
