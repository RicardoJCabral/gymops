import{useEffect,useState}from'react';import{StyleSheet,Text,View}from'react-native';import{Badge,Card,Header,LoadingState,Page}from '@/components/ui';import{getGymComparison,type GymComparisonRow}from '@/services/kpi-service';import{errorMessage}from '@/lib/error-message';import{useLanguage}from '@/hooks/use-language';import{colors,spacing}from '@/theme/tokens';
export default function GymComparison(){const{language}=useLanguage(),pt=language==='pt-PT';const[rows,setRows]=useState<GymComparisonRow[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState('');
useEffect(()=>{getGymComparison().then(setRows).catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false))},[]);
if(loading)return <Page><Header title={pt?'Comparação de ginásios':'Gym comparison'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/><LoadingState/></Page>;
return <Page><Header eyebrow="GYMOPS" title={pt?'Comparação de ginásios':'Gym comparison'} subtitle={pt?'Desempenho dos últimos 30 dias por ginásio.':'Last 30 days of performance, per gym.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>
{error?<Text style={s.error}>{error}</Text>:null}
{rows.length===0?<Text style={s.empty}>{pt?'Nenhum ginásio acessível.':'No accessible gyms.'}</Text>:rows.map(r=><Card key={r.gym_id}><Text style={s.heading}>{r.gym_name}</Text>
<View style={s.row}><Text>{pt?'Ordens ativas':'Active work orders'}</Text><Text style={s.value}>{r.active_work_orders}</Text></View>
<View style={s.row}><Text>{pt?'Ordens atrasadas':'Overdue work orders'}</Text><Badge text={String(r.overdue_work_orders)} tone={r.overdue_work_orders>0?'warning':'neutral'}/></View>
<View style={s.row}><Text>{pt?'Custo de manutenção':'Maintenance cost'}</Text><Text style={s.value}>€{r.maintenance_cost_total.toFixed(2)}</Text></View>
<View style={s.row}><Text>{pt?'Conformidade preventiva':'Preventive compliance'}</Text><Badge text={r.preventive_compliance_pct==null?'—':`${r.preventive_compliance_pct}%`} tone={r.preventive_compliance_pct!=null&&r.preventive_compliance_pct<80?'warning':'positive'}/></View>
</Card>)}
</Page>}
const s=StyleSheet.create({heading:{fontSize:18,fontWeight:'900',color:colors.ink,marginBottom:spacing.sm},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:spacing.xs},value:{fontWeight:'800',color:colors.brandDark},error:{color:colors.danger,fontWeight:'700',marginBottom:spacing.sm},empty:{color:colors.muted}});
