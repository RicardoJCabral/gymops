import{router}from'expo-router';import{useEffect,useState}from'react';import{StyleSheet,Text,TextInput,View}from'react-native';import{Button,Card,Header,Page}from '@/components/ui';import{createPart}from '@/services/parts-service';import{getMyMembership}from '@/services/membership-service';import{errorMessage}from '@/lib/error-message';import{useLanguage}from '@/hooks/use-language';import{colors,radii,spacing}from '@/theme/tokens';
export default function NewPart(){const{language}=useLanguage(),pt=language==='pt-PT';const[organizationId,setOrganizationId]=useState('');const[name,setName]=useState(''),[sku,setSku]=useState(''),[supplier,setSupplier]=useState(''),[unitCost,setUnitCost]=useState(''),[minimumStock,setMinimumStock]=useState('0'),[initialStock,setInitialStock]=useState('0'),[busy,setBusy]=useState(false),[error,setError]=useState('');
useEffect(()=>{getMyMembership().then(m=>setOrganizationId(m?.organization_id||'')).catch(e=>setError(errorMessage(e)))},[]);
const valid=Boolean(organizationId&&name.trim().length>=2);
async function save(){try{setBusy(true);setError('');await createPart({organizationId,name:name.trim(),sku:sku.trim()||undefined,supplier:supplier.trim()||undefined,unitCost:Number(unitCost)||0,minimumStock:Number(minimumStock)||0,initialStock:Number(initialStock)||0});router.replace('/(app)/parts' as never)}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
return <Page><Header eyebrow="GYMOPS" title={pt?'Nova peça':'New part'} subtitle={pt?'Adicione uma peça sobresselente ao inventário.':'Add a spare part to the inventory.'} back={{label:pt?'Peças':'Parts',href:'/(app)/parts'}}/>
<Card><Text style={s.label}>{pt?'Nome':'Name'}</Text><TextInput value={name} onChangeText={setName} style={s.in}/>
<Text style={s.label}>SKU</Text><TextInput value={sku} onChangeText={setSku} style={s.in}/>
<Text style={s.label}>{pt?'Fornecedor':'Supplier'}</Text><TextInput value={supplier} onChangeText={setSupplier} style={s.in}/>
<Text style={s.label}>{pt?'Custo unitário (€)':'Unit cost (€)'}</Text><TextInput value={unitCost} onChangeText={setUnitCost} keyboardType="decimal-pad" style={s.in}/>
<Text style={s.label}>{pt?'Stock mínimo':'Minimum stock'}</Text><TextInput value={minimumStock} onChangeText={setMinimumStock} keyboardType="decimal-pad" style={s.in}/>
<Text style={s.label}>{pt?'Stock inicial':'Initial stock'}</Text><TextInput value={initialStock} onChangeText={setInitialStock} keyboardType="decimal-pad" style={s.in}/>
{error?<Text style={s.error}>{error}</Text>:null}
<View style={s.submit}><Button label={pt?'Guardar':'Save'} disabled={!valid||busy} onPress={save}/></View></Card></Page>}
const s=StyleSheet.create({label:{fontWeight:'800',color:colors.inkSoft,marginTop:spacing.sm},in:{borderWidth:1,borderColor:colors.line,borderRadius:radii.sm,padding:12,marginTop:4},submit:{marginTop:spacing.lg},error:{color:colors.danger,marginTop:spacing.sm,fontWeight:'700'}});
