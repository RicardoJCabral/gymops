import{useCallback,useState}from'react';import{router,useFocusEffect}from'expo-router';import{Pressable,StyleSheet,Text,View}from'react-native';import{Badge,Card,EmptyState,Header,LoadingState,Page}from '@/components/ui';import{listNotifications,markNotificationRead,type Notice}from '@/services/v014-service';import{useLanguage}from '@/hooks/use-language';import{errorMessage}from '@/lib/error-message';import{colors,spacing}from '@/theme/tokens';

export default function NotificationsInbox(){
  const{language}=useLanguage(),pt=language==='pt-PT';
  const[rows,setRows]=useState<Notice[]>([]);
  const[error,setError]=useState('');
  const[loading,setLoading]=useState(true);
  const load=useCallback(()=>{listNotifications().then(setRows).catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false))},[]);
  useFocusEffect(useCallback(()=>{load()},[load]));
  function entityHref(n:Notice):string|null{
    if(!n.entity_id)return null;
    if(n.entity_type==='work_order')return `/(app)/work-orders/${n.entity_id}`;
    if(n.entity_type==='asset')return `/(app)/equipment/${n.entity_id}`;
    if(n.entity_type==='preventive_maintenance_plan')return `/(app)/preventive/${n.entity_id}`;
    return null;
  }
  async function open(n:Notice){
    try{
      if(!n.read_at)await markNotificationRead(n.id);
      const href=entityHref(n);
      if(href)router.push(href as never);
      else await load();
    }catch(e){setError(errorMessage(e))}
  }
  return <Page>
    <Header eyebrow="GYMOPS" title={pt?'As minhas notificações':'My notifications'} subtitle={pt?'Alertas de atribuição de ordens de trabalho e regras ativas.':'Work order assignment alerts from active notification rules.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
    {error?<Text style={s.error}>{error}</Text>:null}
    {loading?<LoadingState/>:rows.length===0?<EmptyState title={pt?'Sem notificações':'No notifications'} body={pt?'As notificações de atribuição de ordens de trabalho aparecem aqui.':'Work order assignment notifications appear here.'}/>:rows.map(n=>
      <Pressable key={n.id} onPress={()=>open(n)}>
        <Card>
          <View style={s.row}>
            <Text style={s.title}>{n.title}</Text>
            {!n.read_at?<Badge text={pt?'Novo':'New'} tone="info"/>:null}
          </View>
          <Text>{n.body}</Text>
          <Text style={s.date}>{new Date(n.created_at).toLocaleString(pt?'pt-PT':'en-GB')}</Text>
        </Card>
      </Pressable>
    )}
  </Page>
}

const s=StyleSheet.create({row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},title:{fontWeight:'900',fontSize:16},date:{color:colors.muted,marginTop:spacing.sm},error:{color:colors.danger,fontWeight:'800',marginBottom:spacing.md}});
