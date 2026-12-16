import { router } from 'expo-router';
import { useEffect,useState } from 'react';
import { StyleSheet,Switch,Text,TextInput,View } from 'react-native';
import { Badge,Button,Card,Header,LoadingState,Page } from '@/components/ui';
import { useAuth } from '@/hooks/use-auth';
import { useLanguage } from '@/hooks/use-language';
import { useMembership } from '@/hooks/use-membership';
import { profileCopy } from '@/i18n/profile-copy';
import { changeMyPassword,getMyProfile,updateMyProfile,type MyProfile } from '@/services/profile-service';
import { getDashboardPreferences,saveDashboardPreferences } from '@/services/dashboard-preferences-service';
import { ownerExitSupportSession } from '@/services/owner-service';
import { DASHBOARD_TILE_LABELS,planAllowsTile,type DashboardTileId,type PlanTier } from '@/domain/dashboard-tiles';
import type { Language } from '@/i18n/catalog';
import { colors,radii,spacing } from '@/theme/tokens';

export default function Profile(){
  const {language,changeLanguage}=useLanguage();
  const copy=profileCopy(language);
  const {signOut}=useAuth();
  const {membership}=useMembership();
  const [profile,setProfile]=useState<MyProfile>();
  const [name,setName]=useState('');
  const [country,setCountry]=useState('+351');
  const [phone,setPhone]=useState('');
  const [fiscalNumber,setFiscalNumber]=useState('');
  const [hourlyRate,setHourlyRate]=useState('');
  const [selected,setSelected]=useState<Language>(language);
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [busyProfile,setBusyProfile]=useState(false);
  const [busyPassword,setBusyPassword]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [hiddenTiles,setHiddenTiles]=useState<string[]>([]);
  const [tileOrder,setTileOrder]=useState<string[]>([]);
  const [exitingSupport,setExitingSupport]=useState(false);

  useEffect(()=>{
    getMyProfile().then(value=>{
      setProfile(value);
      setName(value.full_name??'');
      setCountry(value.phone_country_code||'+351');
      const raw=value.phone||'';
      setPhone(value.phone_country_code&&raw.startsWith(value.phone_country_code)?raw.slice(value.phone_country_code.length):raw.replace(/^\+\d{1,3}/,''));
      setFiscalNumber(value.fiscal_number??'');
      setHourlyRate(value.hourly_rate!=null?String(value.hourly_rate):'');
    }).catch(e=>setError(e instanceof Error?e.message:String(e)));
  },[]);
  useEffect(()=>setSelected(language),[language]);
  useEffect(()=>{
    getDashboardPreferences().then(prefs=>{setHiddenTiles(prefs.hiddenTiles);setTileOrder(prefs.tileOrder)}).catch(()=>undefined);
  },[]);

  function toggleTile(id:DashboardTileId){
    const next=hiddenTiles.includes(id)?hiddenTiles.filter(t=>t!==id):[...hiddenTiles,id];
    setHiddenTiles(next);
    void saveDashboardPreferences({tileOrder,hiddenTiles:next});
  }

  const managerRoles=['organization_admin','maintenance_manager','gym_manager'];
  const orgAdminRoles=['organization_admin','maintenance_manager'];
  const roleGated:Partial<Record<DashboardTileId,string[]>>={l_gym_comparison:orgAdminRoles,l_maintenance_risk:managerRoles,l_automation:managerRoles};
  const orgPlan:PlanTier=(profile?.org_plan_tier as PlanTier)||'free';
  const visibleTileIds=(Object.keys(DASHBOARD_TILE_LABELS) as DashboardTileId[]).filter(id=>{
    const allowed=roleGated[id];
    if(allowed&&!(membership&&allowed.includes(membership.role)))return false;
    return planAllowsTile(orgPlan,id);
  });

  const isTechnician=membership?.role==='technician';
  const isOrgAdmin=membership?.role==='organization_admin';
  const planLabel={free:copy.planFree,premium:copy.planPremium,gold:copy.planGold}[orgPlan];

  async function saveProfile(){
    try{
      setBusyProfile(true);setError('');setMessage('');
      await updateMyProfile({fullName:name,countryCode:country,phone,fiscalNumber,hourlyRate:hourlyRate.trim()?Number(hourlyRate):null});
      if(selected!==language)await changeLanguage(selected);
      setProfile(await getMyProfile());
      setMessage(profileCopy(selected).saved);
    }catch(e){
      const m=e instanceof Error?e.message:'';
      setError(m==='INVALID_PHONE'?profileCopy(selected).invalidPhone:m||'Unable to save profile');
    }finally{setBusyProfile(false)}
  }

  async function savePassword(){
    try{
      setBusyPassword(true);setError('');setMessage('');
      if(password!==confirm)throw new Error('MISMATCH');
      await changeMyPassword(password);
      setPassword('');setConfirm('');setMessage(copy.passwordChanged);
    }catch(e){
      const m=e instanceof Error?e.message:'';
      setError(m==='MISMATCH'?copy.passwordMismatch:m==='PASSWORD_TOO_SHORT'?copy.securityHelp:m||'Unable to change password');
    }finally{setBusyPassword(false)}
  }

  async function exitSupportSession(){
    try{
      setExitingSupport(true);setError('');
      await ownerExitSupportSession();
      router.replace('/(app)/owner' as never);
    }catch(e){setError(e instanceof Error?e.message:'Unable to exit support session')}finally{setExitingSupport(false)}
  }

  return <Page>
    <Header eyebrow="GYMOPS" title={language==='pt-PT'?'O meu perfil':'My profile'} subtitle={language==='pt-PT'?'Dados e preferências da sua conta.':'Your account details and preferences.'} back={{label:language==='pt-PT'?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
    {profile?.is_owner_support_session?<Card>
      <Text style={s.section}>{language==='pt-PT'?'Modo suporte ativo':'Support mode active'}</Text>
      <Text style={s.help}>{language==='pt-PT'?`Está a atuar como administrador de "${profile.organization_name}" para dar suporte. Os dados que editar pertencem a este cliente.`:`You are acting as an administrator of "${profile.organization_name}" to give support. Any data you edit belongs to this client.`}</Text>
      <Button label={exitingSupport?'…':language==='pt-PT'?'Sair do modo suporte':'Exit support mode'} variant="danger" disabled={exitingSupport} onPress={exitSupportSession}/>
    </Card>:null}
    {profile?<Card>
      <Text style={s.section}>{copy.personal}</Text>
      <Text style={s.label}>{copy.fullName}</Text><TextInput value={name} onChangeText={setName} style={s.input}/>
      <Text style={s.label}>{copy.email}</Text><Text style={s.readonly}>{profile.email}</Text>
      <Text style={s.label}>{copy.contact}</Text><View style={s.phoneRow}><TextInput value={country} onChangeText={setCountry} keyboardType="phone-pad" style={[s.input,s.country]}/><TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="912345678" style={[s.input,s.phone]}/></View>
      <Text style={s.label}>{copy.fiscalNumber}</Text><TextInput value={fiscalNumber} onChangeText={setFiscalNumber} placeholder={copy.fiscalNumberPlaceholder} style={s.input}/>
      <Text style={s.help}>{copy.fiscalNumberHelp}</Text>
      {isTechnician?<><Text style={s.label}>{copy.hourlyRate}</Text><TextInput value={hourlyRate} onChangeText={setHourlyRate} keyboardType="decimal-pad" placeholder={copy.hourlyRatePlaceholder} style={s.input}/>
      <Text style={s.help}>{copy.hourlyRateHelp}</Text></>:null}
      <Text style={s.label}>{copy.language}</Text><View style={s.row}><Text accessibilityRole="button" accessibilityState={{selected:selected==='pt-PT'}} onPress={()=>setSelected('pt-PT')} style={[s.option,selected==='pt-PT'&&s.active]}>Português</Text><Text accessibilityRole="button" accessibilityState={{selected:selected==='en'}} onPress={()=>setSelected('en')} style={[s.option,selected==='en'&&s.active]}>English</Text></View>
      <Text style={s.label}>{copy.organization}</Text><Text style={s.readonly}>{profile.organization_name??'-'}</Text>
      <Text style={s.label}>{copy.role}</Text><View style={s.row}><Badge text={profile.role??'-'} tone="info"/><Badge text={profile.status??'-'} tone={profile.status==='active'?'positive':'danger'}/></View>
      {isOrgAdmin?<><Text style={s.label}>{copy.subscription}</Text><Text style={s.readonly}>{planLabel}</Text>
      <Text style={s.help}>{copy.subscriptionHelp}</Text></>:null}
      <View style={s.space}><Button label={busyProfile?'…':copy.save} disabled={busyProfile||name.trim().length<2} onPress={saveProfile}/></View>
    </Card>:<LoadingState/>}
    <Card>
      <Text style={s.section}>{copy.security}</Text>
      <Text style={s.help}>{copy.securityHelp}</Text>
      <TextInput placeholder={copy.newPassword} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" style={s.input}/>
      <TextInput placeholder={copy.confirmPassword} value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" style={[s.input,s.passwordGap]}/>
      <View style={s.securityButton}><Button label={busyPassword?'…':copy.changePassword} disabled={busyPassword||password.length<12||!confirm} onPress={savePassword}/></View>
    </Card>
    {isTechnician?null:<Card>
      <Text style={s.section}>{language==='pt-PT'?'Painel':'Dashboard'}</Text>
      <Text style={s.help}>{language==='pt-PT'?'Escolha o que quer ver no painel principal. Pode reordenar os blocos a partir do botão Personalizar no painel.':'Choose what you want to see on the main dashboard. You can reorder tiles from the Customize button on the dashboard.'}</Text>
      {visibleTileIds.map(id=><View key={id} style={s.toggleRow}><Text style={s.toggleLabel}>{DASHBOARD_TILE_LABELS[id][language==='pt-PT'?'pt':'en']}</Text><Switch value={!hiddenTiles.includes(id)} onValueChange={()=>toggleTile(id)}/></View>)}
    </Card>}    {profile?.is_platform_owner?<Card>
      <Text style={s.section}>{language==='pt-PT'?'Área do dono':'Owner area'}</Text>
      <Text style={s.help}>{language==='pt-PT'?'Veja todas as organizações e altere o plano de subscrição para dar suporte.':'View every organization and change its subscription plan to give support.'}</Text>
      <Button label={language==='pt-PT'?'Ver organizações':'View organizations'} variant="secondary" onPress={()=>router.push('/(app)/owner' as never)}/>
    </Card>:null}    <Button label={copy.signOut} variant="danger" onPress={async()=>{await signOut();router.replace('/')}}/>
    {message?<Text style={s.success}>{message}</Text>:null}
    {error?<Text accessibilityRole="alert" selectable style={s.error}>{error}</Text>:null}
  </Page>
}

const s=StyleSheet.create({section:{fontSize:19,fontWeight:'900',color:colors.ink,marginBottom:spacing.md},label:{fontWeight:'800',color:colors.inkSoft,marginTop:spacing.md,marginBottom:6},help:{color:colors.muted,marginBottom:spacing.md},input:{borderWidth:1,borderColor:colors.line,borderRadius:radii.sm,padding:13,backgroundColor:'#fff'},readonly:{color:colors.muted,paddingVertical:8},row:{flexDirection:'row',gap:spacing.sm,flexWrap:'wrap',alignItems:'center'},phoneRow:{flexDirection:'row',gap:spacing.sm},country:{width:95},phone:{flex:1},option:{paddingVertical:10,paddingHorizontal:16,borderWidth:1,borderColor:colors.line,borderRadius:radii.pill,color:colors.muted,fontWeight:'700'},active:{backgroundColor:colors.brandSoft,borderColor:colors.brand,color:colors.brandDark},space:{marginTop:spacing.xl},passwordGap:{marginTop:spacing.md},securityButton:{marginTop:spacing.lg},success:{color:colors.brandDark,fontWeight:'800'},error:{color:colors.danger,fontWeight:'800'},toggleRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:8,borderBottomWidth:1,borderBottomColor:colors.line},toggleLabel:{color:colors.ink,fontWeight:'700',flexShrink:1,paddingRight:spacing.sm}});
