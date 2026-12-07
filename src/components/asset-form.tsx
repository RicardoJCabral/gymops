import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AreaOption, AssetRecord, GymOption } from '@/services/asset-service';
import type { AssetInput } from '@/domain/asset';

type Values = AssetInput & { serialNumber?: string; description?: string };
type Props = { gyms: GymOption[]; areas: AreaOption[]; initial?: AssetRecord; busy?: boolean; submitLabel: string; onSubmit: (values: Values) => Promise<void> };
const statuses: Values['operationalStatus'][] = ['operational','faulty','under_maintenance','out_of_service','retired'];
export function AssetForm({ gyms, areas, initial, busy, submitLabel, onSubmit }: Props) {
  const [gymId,setGymId]=useState(initial?.gym_id ?? gyms[0]?.id ?? '');
  const [areaId,setAreaId]=useState(initial?.area_id ?? '');
  const [name,setName]=useState(initial?.name ?? ''); const [category,setCategory]=useState(initial?.category ?? '');
  const [manufacturer,setManufacturer]=useState(initial?.manufacturer ?? ''); const [model,setModel]=useState(initial?.model ?? '');
  const [serialNumber,setSerialNumber]=useState(initial?.serial_number ?? ''); const [description,setDescription]=useState(initial?.description ?? '');
  const [status,setStatus]=useState<Values['operationalStatus']>(initial?.operational_status ?? 'operational'); const [error,setError]=useState('');
  const [replacementValue,setReplacementValue]=useState(initial?.replacement_value!=null?String(initial.replacement_value):'');
  const filteredAreas=useMemo(()=>areas.filter(a=>a.gym_id===gymId),[areas,gymId]);
  async function submit(){try{setError('');await onSubmit({gymId,areaId:areaId||null,name,category,manufacturer,model,serialNumber,description,operationalStatus:status,replacementValue:replacementValue.trim()?Number(replacementValue):null});}catch(e){setError(e instanceof Error?e.message:'Unable to save equipment.');}}
  return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <Text style={s.label}>Gym *</Text><View style={s.choices}>{gyms.map(g=><Pressable key={g.id} onPress={()=>{setGymId(g.id);setAreaId('')}} style={[s.choice,gymId===g.id&&s.selected]}><Text>{g.name}</Text></Pressable>)}</View>
    <Text style={s.label}>Area</Text><View style={s.choices}><Pressable onPress={()=>setAreaId('')} style={[s.choice,!areaId&&s.selected]}><Text>None</Text></Pressable>{filteredAreas.map(a=><Pressable key={a.id} onPress={()=>setAreaId(a.id)} style={[s.choice,areaId===a.id&&s.selected]}><Text>{a.name}</Text></Pressable>)}</View>
    <Field label="Equipment name *" value={name} onChangeText={setName}/><Field label="Category *" value={category} onChangeText={setCategory}/><Field label="Manufacturer" value={manufacturer} onChangeText={setManufacturer}/><Field label="Model" value={model} onChangeText={setModel}/><Field label="Serial number" value={serialNumber} onChangeText={setSerialNumber}/><Field label="Description" value={description} onChangeText={setDescription} multiline/>
    <Text style={s.label}>Replacement value (€)</Text><TextInput value={replacementValue} onChangeText={setReplacementValue} keyboardType="numeric" placeholder="e.g. 2500" style={s.input}/>
    <Text style={s.label}>Status</Text><View style={s.choices}>{statuses.map(x=><Pressable key={x} onPress={()=>setStatus(x)} style={[s.choice,status===x&&s.selected]}><Text>{x.replaceAll('_',' ')}</Text></Pressable>)}</View>
    {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}<Pressable disabled={busy||!gyms.length} onPress={submit} style={s.button}><Text style={s.buttonText}>{busy?'Saving…':submitLabel}</Text></Pressable>
  </ScrollView>
}
function Field(props:{label:string;value:string;onChangeText:(v:string)=>void;multiline?:boolean}){return <View><Text style={s.label}>{props.label}</Text><TextInput {...props} style={[s.input,props.multiline&&s.multi]}/></View>}
const s=StyleSheet.create({page:{padding:20,gap:12,backgroundColor:'#F5F7FA'},label:{fontWeight:'700',color:'#344054',marginBottom:5},input:{backgroundColor:'#fff',borderWidth:1,borderColor:'#D0D5DD',borderRadius:10,padding:13},multi:{minHeight:88,textAlignVertical:'top'},choices:{flexDirection:'row',flexWrap:'wrap',gap:8},choice:{backgroundColor:'#fff',borderWidth:1,borderColor:'#D0D5DD',borderRadius:999,paddingVertical:9,paddingHorizontal:13},selected:{backgroundColor:'#D1FADF',borderColor:'#16A36D'},button:{backgroundColor:'#16A36D',padding:15,borderRadius:10,marginTop:8},buttonText:{color:'#fff',fontWeight:'800',textAlign:'center'},error:{color:'#B42318'}});
