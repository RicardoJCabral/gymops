import{useEffect,useState}from'react';import{Pressable,StyleSheet,Text,TextInput,View}from'react-native';
import{Badge,Button,Card,EmptyState,Header,LoadingState,Page}from '@/components/ui';
import{getWorkspace}from '@/services/asset-service';
import{automationRecipientRoles,automationTriggers,deleteAutomationRule,listAutomationExecutions,listAutomationRules,saveAutomationRule,type AutomationExecution,type AutomationRule,type AutomationTrigger}from '@/services/automation-service';
import{errorMessage}from '@/lib/error-message';
import{useLanguage}from '@/hooks/use-language';
import{colors,spacing}from '@/theme/tokens';

const triggerLabel:Record<AutomationTrigger,{en:string;pt:string}>={
  corrective_frequency:{en:'Repeated corrective work orders',pt:'Ordens corretivas repetidas'},
  pm_overdue:{en:'Preventive maintenance overdue',pt:'Manutenção preventiva atrasada'},
  cost_replacement_ratio:{en:'Cost vs. replacement value',pt:'Custo vs. valor de substituição'},
};

export default function AutomationScreen(){
  const{language}=useLanguage(),pt=language==='pt-PT';
  const[org,setOrg]=useState('');
  const[rules,setRules]=useState<AutomationRule[]>([]);
  const[executions,setExecutions]=useState<AutomationExecution[]>([]);
  const[loading,setLoading]=useState(true);
  const[editing,setEditing]=useState('');
  const[name,setName]=useState('');
  const[trigger,setTrigger]=useState<AutomationTrigger>(automationTriggers[0]);
  const[thresholdCount,setThresholdCount]=useState('3');
  const[windowDays,setWindowDays]=useState('30');
  const[thresholdDays,setThresholdDays]=useState('7');
  const[thresholdPercent,setThresholdPercent]=useState('80');
  const[recipientRole,setRecipientRole]=useState<string>(automationRecipientRoles[0]);
  const[flagEquipment,setFlagEquipment]=useState(true);
  const[isActive,setIsActive]=useState(true);
  const[busy,setBusy]=useState(false);
  const[message,setMessage]=useState('');
  const[error,setError]=useState('');
  const[confirmDelete,setConfirmDelete]=useState('');

  async function load(){try{setRules(await listAutomationRules());setExecutions(await listAutomationExecutions())}finally{setLoading(false)}}
  useEffect(()=>{getWorkspace().then(w=>setOrg(w.organizationId)).catch(e=>setError(errorMessage(e)));void load().catch(e=>setError(errorMessage(e)))},[]);

  function clearForm(){setEditing('');setName('');setTrigger(automationTriggers[0]);setThresholdCount('3');setWindowDays('30');setThresholdDays('7');setThresholdPercent('80');setRecipientRole(automationRecipientRoles[0]);setFlagEquipment(true);setIsActive(true);setMessage('');setError('')}

  function edit(r:AutomationRule){
    setEditing(r.id);setName(r.name);setTrigger(r.trigger_type);
    setThresholdCount(String(r.threshold_count??3));setWindowDays(String(r.window_days??30));
    setThresholdDays(String(r.threshold_days??7));setThresholdPercent(String(r.threshold_percent??80));
    setRecipientRole(r.recipient_role);setFlagEquipment(r.flag_equipment);setIsActive(r.is_active);
    setMessage('');setError('');
  }

  async function submit(){
    try{
      setBusy(true);setError('');setMessage('');
      await saveAutomationRule({
        id:editing||undefined,
        organizationId:org,
        name,
        triggerType:trigger,
        thresholdCount:trigger==='corrective_frequency'?Number(thresholdCount):null,
        windowDays:trigger==='corrective_frequency'||trigger==='cost_replacement_ratio'?Number(windowDays):null,
        thresholdDays:trigger==='pm_overdue'?Number(thresholdDays):null,
        thresholdPercent:trigger==='cost_replacement_ratio'?Number(thresholdPercent):null,
        recipientRole,
        flagEquipment,
        isActive,
      });
      setMessage(editing?(pt?'Regra atualizada.':'Rule updated.'):(pt?'Regra criada.':'Rule created.'));
      clearForm();
      await load();
    }catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }

  async function remove(id:string){
    try{setBusy(true);setError('');await deleteAutomationRule(id);setConfirmDelete('');await load()}
    catch(e){setError(errorMessage(e))}finally{setBusy(false)}
  }

  function ruleSummary(r:AutomationRule){
    if(r.trigger_type==='corrective_frequency')return pt?`${r.threshold_count} ordens corretivas em ${r.window_days} dias`:`${r.threshold_count} corrective work orders in ${r.window_days} days`;
    if(r.trigger_type==='pm_overdue')return pt?`Atraso superior a ${r.threshold_days} dias`:`Overdue by more than ${r.threshold_days} days`;
    return pt?`Custo ≥ ${r.threshold_percent}% do valor de substituição${r.window_days?` (${r.window_days}d)`:' (total)'}`:`Cost ≥ ${r.threshold_percent}% of replacement value${r.window_days?` (${r.window_days}d)`:' (lifetime)'}`;
  }

  if(loading)return <Page><Header eyebrow="GYMOPS" title={pt?'Motor de automação':'Automation engine'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/><LoadingState/></Page>;

  return (
    <Page>
      <Header eyebrow="GYMOPS" title={pt?'Motor de automação':'Automation engine'} subtitle={pt?'Regras acionadas automaticamente a partir de dados operacionais: notificar, escalar ou assinalar equipamento.':'Rules automatically triggered from operational data: notify, escalate, or flag equipment.'} back={{label:pt?'Painel':'Dashboard',href:'/(app)/dashboard'}}/>

      <Card>
        <Text style={s.heading}>{editing?(pt?'Editar regra':'Edit rule'):(pt?'Nova regra':'New rule')}</Text>
        <TextInput placeholder={pt?'Nome da regra':'Rule name'} value={name} onChangeText={setName} style={s.input}/>
        <Text style={s.label}>{pt?'Gatilho':'Trigger'}</Text>
        <View style={s.choices}>{automationTriggers.map(t=><Pressable key={t} onPress={()=>setTrigger(t)} style={[s.choice,trigger===t&&s.selected]}><Text>{pt?triggerLabel[t].pt:triggerLabel[t].en}</Text></Pressable>)}</View>

        {trigger==='corrective_frequency'?<>
          <Field label={pt?'Nº mínimo de ordens corretivas':'Minimum corrective work orders'} value={thresholdCount} onChangeText={setThresholdCount}/>
          <Field label={pt?'Janela (dias)':'Window (days)'} value={windowDays} onChangeText={setWindowDays}/>
        </>:null}
        {trigger==='pm_overdue'?<Field label={pt?'Dias de atraso':'Overdue days'} value={thresholdDays} onChangeText={setThresholdDays}/>:null}
        {trigger==='cost_replacement_ratio'?<>
          <Field label={pt?'% do valor de substituição':'% of replacement value'} value={thresholdPercent} onChangeText={setThresholdPercent}/>
          <Field label={pt?'Janela (dias, vazio = total)':'Window (days, blank = lifetime)'} value={windowDays} onChangeText={setWindowDays}/>
        </>:null}

        <Text style={s.label}>{pt?'Notificar':'Notify'}</Text>
        <View style={s.choices}>{automationRecipientRoles.map(r=><Pressable key={r} onPress={()=>setRecipientRole(r)} style={[s.choice,recipientRole===r&&s.selected]}><Text>{r.replaceAll('_',' ')}</Text></Pressable>)}</View>

        <View style={s.toggles}>
          <Pressable onPress={()=>setFlagEquipment(v=>!v)} style={[s.choice,flagEquipment&&s.selected]}><Text>{pt?'Assinalar equipamento para revisão':'Flag equipment for review'}</Text></Pressable>
          <Pressable onPress={()=>setIsActive(v=>!v)} style={[s.choice,isActive&&s.selected]}><Text>{pt?'Regra ativa':'Rule active'}</Text></Pressable>
        </View>

        {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
        {message?<Text style={s.success}>{message}</Text>:null}
        <View style={s.actions}>
          <Button label={busy?'…':editing?(pt?'Guardar':'Save'):(pt?'Criar regra':'Create rule')} disabled={busy||!name||!org} onPress={submit}/>
          {editing?<Button label={pt?'Cancelar':'Cancel'} variant="secondary" onPress={clearForm}/>:null}
        </View>
      </Card>

      <Text style={s.section}>{pt?'Regras existentes':'Existing rules'}</Text>
      {rules.length===0?<EmptyState title={pt?'Sem regras':'No rules'} body={pt?'Crie a primeira regra de automação acima.':'Create your first automation rule above.'}/>:rules.map(r=>(
        <Card key={r.id}>
          <View style={s.row}>
            <Text style={s.ruleName}>{r.name}</Text>
            <Badge text={r.is_active?(pt?'Ativa':'Active'):(pt?'Inativa':'Inactive')} tone={r.is_active?'positive':'neutral'}/>
          </View>
          <Text style={s.meta}>{pt?triggerLabel[r.trigger_type].pt:triggerLabel[r.trigger_type].en} · {ruleSummary(r)}</Text>
          <Text style={s.meta}>{pt?'Notifica':'Notifies'}: {r.recipient_role.replaceAll('_',' ')}{r.flag_equipment?(pt?' · assinala equipamento':' · flags equipment'):''}</Text>
          <View style={s.actions}>
            <Button label={pt?'Editar':'Edit'} variant="secondary" onPress={()=>edit(r)}/>
            {confirmDelete===r.id?<>
              <Button label={busy?'…':pt?'Confirmar':'Confirm'} variant="danger" disabled={busy} onPress={()=>remove(r.id)}/>
              <Button label={pt?'Cancelar':'Cancel'} variant="secondary" onPress={()=>setConfirmDelete('')}/>
            </>:<Button label={pt?'Eliminar':'Delete'} variant="danger" onPress={()=>setConfirmDelete(r.id)}/>}
          </View>
        </Card>
      ))}

      <Text style={s.section}>{pt?'Histórico de execuções':'Execution history'}</Text>
      {executions.length===0?<EmptyState title={pt?'Sem execuções':'No executions yet'} body={pt?'As regras ativas são avaliadas periodicamente em segundo plano.':'Active rules are evaluated periodically in the background.'}/>:executions.map(ex=>(
        <Card key={ex.id}>
          <View style={s.row}>
            <Text style={s.meta}>{ex.entity_type} · {new Date(ex.created_at).toLocaleString(pt?'pt-PT':'en-US')}</Text>
            <Badge text={ex.status} tone={ex.status==='success'?'positive':ex.status==='failed'?'danger':'warning'}/>
          </View>
          {ex.action_summary?<Text>{ex.action_summary}</Text>:null}
          {ex.error_message?<Text style={s.error}>{ex.error_message}</Text>:null}
        </Card>
      ))}
    </Page>
  );
}

function Field(props:{label:string;value:string;onChangeText:(v:string)=>void}){
  return <View><Text style={s.label}>{props.label}</Text><TextInput {...props} keyboardType="numeric" style={s.input}/></View>;
}

const s=StyleSheet.create({
  heading:{fontSize:18,fontWeight:'900',color:colors.ink,marginBottom:spacing.sm},
  section:{fontSize:20,fontWeight:'900',color:colors.ink,marginTop:spacing.sm},
  label:{fontWeight:'700',color:colors.inkSoft,marginTop:spacing.sm,marginBottom:4},
  input:{backgroundColor:'#fff',borderWidth:1,borderColor:colors.line,borderRadius:10,padding:12},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
  choice:{backgroundColor:'#fff',borderWidth:1,borderColor:colors.line,borderRadius:999,paddingVertical:9,paddingHorizontal:13},
  selected:{backgroundColor:colors.brandSoft,borderColor:colors.brand},
  toggles:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:spacing.sm},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:spacing.md},
  row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  ruleName:{fontSize:16,fontWeight:'900',color:colors.ink},
  meta:{color:colors.muted,marginTop:4},
  error:{color:colors.danger,fontWeight:'700',marginTop:spacing.sm},
  success:{color:colors.brandDark,fontWeight:'700',marginTop:spacing.sm},
});
