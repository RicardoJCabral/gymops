import{useEffect,useState}from'react';import{StyleSheet,Text,View}from'react-native';import{router}from'expo-router';import{Pressable}from'react-native';import{Badge,Card,Header,LoadingState,Page}from '@/components/ui';import{getEquipmentRiskAssessment,type EquipmentRisk}from '@/services/maintenance-risk-service';import{errorMessage}from '@/lib/error-message';import{useLanguage}from '@/hooks/use-language';import{colors,spacing}from '@/theme/tokens';
export default function MaintenanceRisk(){const{language}=useLanguage(),pt=language==='pt-PT';const[rows,setRows]=useState<EquipmentRisk[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState('');
useEffect(()=>{getEquipmentRiskAssessment(30).then(setRows).catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false))},[]);
if(loading)return <Page><Header title={pt?'Risco de equipamento':'Equipment risk'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/><LoadingState/></Page>;
return <Page><Header eyebrow="GYMOPS" title={pt?'Equipamento a vigiar esta semana':'Equipment to watch this week'} subtitle={pt?'Pontuação de risco calculada a partir de ordens corretivas, manutenção preventiva atrasada e tendência de custo dos últimos 30 dias. Cada motivo cita os registos subjacentes.':'Risk score computed from corrective work orders, overdue preventive maintenance and cost trend over the last 30 days. Every reason cites the underlying records.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
{error?<Text style={s.error}>{error}</Text>:null}
{rows.length===0?<Text style={s.empty}>{pt?'Sem equipamento assinalado. Boas notícias.':'No equipment flagged. Good news.'}</Text>:rows.map(r=><Pressable key={r.asset_id} onPress={()=>router.push(`/(app)/equipment/${r.asset_id}` as never)}><Card>
<View style={s.row}><Text style={s.heading}>{r.asset_name}</Text><Badge text={String(r.risk_score)} tone={r.risk_score>=50?'danger':r.risk_score>=25?'warning':'info'}/></View>
<Text style={s.meta}>{r.asset_code} · {r.gym_name}</Text>
{r.reasons.map((reason,i)=><Text key={i} style={s.reason}>• {reason}</Text>)}
</Card></Pressable>)}
</Page>}
const s=StyleSheet.create({heading:{fontSize:18,fontWeight:'900',color:colors.ink},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},meta:{color:colors.muted,marginTop:4,marginBottom:spacing.sm},reason:{color:colors.ink,marginTop:2},error:{color:colors.danger,fontWeight:'700',marginBottom:spacing.sm},empty:{color:colors.muted}});
