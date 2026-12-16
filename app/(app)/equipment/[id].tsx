import QRCode from 'react-native-qrcode-svg';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, Button, Card, EmptyState, Header, LoadingState, Page } from '@/components/ui';
import { LocalizedBadge } from '@/components/localized-badge';
import { getAsset, setAssetServiceProvider, type AssetRecord } from '@/services/asset-service';
import { clearEquipmentFlag } from '@/services/automation-service';
import { getAssetHistory, getAssetAuditTimeline, type AssetHistory, type AssetAuditEvent } from '@/services/asset-history-service';
import { getAssetChecklistTemplates, setAssetChecklistTemplates, type AssetChecklistTemplate } from '@/services/checklist-service';
import { listTemplates, type Template } from '@/services/v015-service';
import { getPermanentQrState } from '@/services/permanent-qr-service';
import { printQrLabel } from '@/services/qr-print-service';
import { removeAsset } from '@/services/stabilization-service';
import { reactivateAsset } from '@/services/asset-reactivation-service';
import { errorMessage } from '@/lib/error-message';
import { getPublicReportUrl } from '@/lib/public-url';
import { useLanguage } from '@/hooks/use-language';
import { useMembership } from '@/hooks/use-membership';
import { domainLabel } from '@/i18n/domain-labels';
import { colors, radii, spacing } from '@/theme/tokens';

export default function AssetDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { language } = useLanguage();
  const pt = language === 'pt-PT';
  const { membership } = useMembership();
  const canManage = !!membership && ['organization_admin', 'maintenance_manager', 'gym_manager'].includes(membership.role);
  const [asset, setAsset] = useState<AssetRecord | null>(null);
  const [history, setHistory] = useState<AssetHistory[]>([]);
  const [timeline, setTimeline] = useState<AssetAuditEvent[]>([]);
  const [qrUrl, setQrUrl] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [allTemplates, setAllTemplates] = useState<Template[]>([]);
  const [assetTemplates, setAssetTemplates] = useState<string[]>([]);
  const [checklistBusy, setChecklistBusy] = useState(false);
  const [checklistMessage, setChecklistMessage] = useState('');
  const [serviceProvider, setServiceProvider] = useState<'internal' | 'external'>('internal');
  const [vendorEmail, setVendorEmail] = useState('');
  const [spBusy, setSpBusy] = useState(false);
  const [spMessage, setSpMessage] = useState('');
  const qrRef = useRef<any>(null);

  async function load() {
    const a = await getAsset(id);
    setAsset(a);
    setServiceProvider(a.service_provider ?? 'internal');
    setVendorEmail(a.external_vendor_email ?? '');
    setHistory(await getAssetHistory(id));
    setTimeline(await getAssetAuditTimeline(id));
    setQrUrl('');
    if (!a.archived_at) {
      const q = await getPermanentQrState(id);
      if (q.public_token && Platform.OS === 'web') {
        setQrUrl(getPublicReportUrl(q.public_token));
      }
    }
    const assigned = await getAssetChecklistTemplates(id);
    setAssetTemplates(assigned.map((t) => t.id));
  }

  useEffect(() => {
    void load().catch((e) => setError(errorMessage(e)));
  }, [id]);

  useEffect(() => {
    if (canManage) void listTemplates().then(setAllTemplates).catch(() => undefined);
  }, [canManage]);

  function toggleTemplate(templateId: string) {
    setAssetTemplates((prev) => (prev.includes(templateId) ? prev.filter((t) => t !== templateId) : [...prev, templateId]));
  }

  async function saveChecklists() {
    try {
      setChecklistBusy(true);
      setChecklistMessage('');
      setError('');
      await setAssetChecklistTemplates(id, assetTemplates);
      setChecklistMessage(pt ? 'Checklists predefinidas guardadas.' : 'Default checklists saved.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setChecklistBusy(false);
    }
  }

  if (!asset) return <Page><Header title={pt ? 'Equipamento' : 'Equipment'} back={{ label: pt ? 'Equipamentos' : 'Equipment', href: '/(app)/equipment' }}/>{error ? <Text style={{ color: colors.danger }}>{error}</Text> : <LoadingState/>}</Page>;

  async function reactivate() {
    try {
      setBusy(true);
      setError('');
      await reactivateAsset(id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function clearFlag() {
    try {
      setBusy(true);
      setError('');
      await clearEquipmentFlag(id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveServiceProvider() {
    try {
      setSpBusy(true);
      setSpMessage('');
      setError('');
      await setAssetServiceProvider(id, serviceProvider, serviceProvider === 'external' ? vendorEmail.trim() : null);
      setSpMessage(pt ? 'Tipo de assistência guardado.' : 'Service type saved.');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSpBusy(false);
    }
  }

  async function remove() {
    try {
      setBusy(true);
      setError('');
      await removeAsset(id);
      router.replace('/(app)/equipment' as never);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function print() {
    if (Platform.OS !== 'web') return;
    const current = asset;
    if (!current) return;
    qrRef.current?.toDataURL?.((data: string) =>
      printQrLabel(`<img alt="QR" src="data:image/png;base64,${data}" style="width:48mm;height:48mm"/>`, qrUrl, current.name, current.asset_code),
    );
  }

  function timelineLabel(ev: AssetAuditEvent) {
    if (ev.action === 'asset.archived') return pt ? 'Equipamento arquivado' : 'Equipment archived';
    if (ev.action === 'asset.reactivated') return pt ? 'Equipamento reativado' : 'Equipment reactivated';
    if (ev.action === 'asset.status_changed') {
      const from = ev.changes.from_status ? domainLabel(ev.changes.from_status, language) : '—';
      const to = ev.changes.to_status ? domainLabel(ev.changes.to_status, language) : '—';
      return `${pt ? 'Estado alterado' : 'Status changed'}: ${from} → ${to}`;
    }
    return ev.action;
  }

  return (
    <Page>
      <Header eyebrow={asset.asset_code} title={asset.name} subtitle={asset.category} back={{ label: pt ? 'Equipamentos' : 'Equipment', href: '/(app)/equipment' }} />
      {asset.archived_at ? (
        <Card>
          <Text style={s.archived}>{pt ? 'Equipamento arquivado' : 'Archived equipment'}</Text>
          <Text>{pt ? 'O histórico permanece disponível. Pode reativar este equipamento sem perder o histórico.' : 'History remains available. You can reactivate this equipment without losing history.'}</Text>
          <Button label={busy ? '…' : pt ? 'Reativar equipamento' : 'Reactivate equipment'} disabled={busy} onPress={reactivate} />
          {error ? <Text selectable style={s.error}>{error}</Text> : null}
        </Card>
      ) : null}
      <Card>
        <Text>{pt ? 'Estado' : 'Status'}</Text>
        <LocalizedBadge value={asset.operational_status} tone="info" />
      </Card>
      {!asset.archived_at && qrUrl ? (
        <Card>
          <Text style={s.heading}>{pt ? 'QR permanente do equipamento' : 'Permanent equipment QR'}</Text>
          <View style={s.qr}>
            <QRCode getRef={(ref) => { qrRef.current = ref; }} value={qrUrl} size={210} />
            <Text selectable>{qrUrl}</Text>
          </View>
          <Button label={pt ? 'Imprimir QR' : 'Print QR'} onPress={print} />
        </Card>
      ) : null}
      {asset.flagged_for_review ? (
        <Card>
          <Text style={s.archived}>{pt ? 'Equipamento assinalado para revisão' : 'Equipment flagged for review'}</Text>
          <Text>{asset.flagged_reason}</Text>
          {asset.flagged_at ? <Text>{new Date(asset.flagged_at).toLocaleString(pt ? 'pt-PT' : 'en-US')}</Text> : null}
          {canManage ? <Button label={busy ? '…' : pt ? 'Limpar sinalização' : 'Clear flag'} disabled={busy} onPress={clearFlag} /> : null}
        </Card>
      ) : null}
      {!asset.archived_at && canManage ? (
        <Card>
          <View style={s.checklistHeader}>
            <Text style={s.heading}>{pt ? 'Checklists predefinidas' : 'Default checklists'}</Text>
            {assetTemplates.length > 0 ? <Badge text={pt ? `${assetTemplates.length} selecionada(s)` : `${assetTemplates.length} selected`} tone="info" /> : null}
          </View>
          <Text style={s.checklistHint}>{pt ? 'Selecione as checklists que devem ser sempre incluídas em todas as ordens de trabalho abertas para este equipamento.' : 'Select the checklists that should always be included on every work order raised for this equipment.'}</Text>
          {allTemplates.length === 0 ? (
            <Text>{pt ? 'Ainda não existem checklists na organização.' : 'No checklists exist in this organization yet.'}</Text>
          ) : (
            <View style={s.chipWrap}>
              {allTemplates.map((t) => {
                const checked = assetTemplates.includes(t.id);
                return (
                  <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: checked }} onPress={() => toggleTemplate(t.id)} style={[s.chip, checked && s.chipOn]}>
                    <View style={[s.checkbox, checked && s.checkboxOn]}>{checked ? <Text style={s.checkmark}>✓</Text> : null}</View>
                    <Text style={[s.chipText, checked && s.chipTextOn]}>{t.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {allTemplates.length > 0 ? <Button label={checklistBusy ? '…' : pt ? 'Guardar checklists' : 'Save checklists'} disabled={checklistBusy} onPress={saveChecklists} /> : null}
          {checklistMessage ? <Text style={s.checklistSaved}>{checklistMessage}</Text> : null}
        </Card>
      ) : null}
      {!asset.archived_at && canManage ? (
        <Card>
          <Text style={s.heading}>{pt ? 'Tipo de assistência' : 'Service type'}</Text>
          <Text style={s.checklistHint}>{pt ? 'Defina se este equipamento é assistido por um técnico interno ou por um fornecedor externo. Para equipamento externo, o pedido de suporte de cada nova ordem de trabalho é enviado por e-mail ao fornecedor.' : 'Set whether this equipment is serviced by an internal technician or an external vendor. For external equipment, the support request on every new work order is e-mailed to the vendor instead.'}</Text>
          <View style={s.spRow}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: serviceProvider === 'internal' }} onPress={() => setServiceProvider('internal')} style={[s.chip, serviceProvider === 'internal' && s.chipOn]}><Text style={[s.chipText, serviceProvider === 'internal' && s.chipTextOn]}>{pt ? 'Técnico interno' : 'Internal technician'}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: serviceProvider === 'external' }} onPress={() => setServiceProvider('external')} style={[s.chip, serviceProvider === 'external' && s.chipOn]}><Text style={[s.chipText, serviceProvider === 'external' && s.chipTextOn]}>{pt ? 'Fornecedor externo' : 'External vendor'}</Text></Pressable>
          </View>
          {serviceProvider === 'external' ? (
            <TextInput value={vendorEmail} onChangeText={setVendorEmail} keyboardType="email-address" autoCapitalize="none" placeholder={pt ? 'e-mail do fornecedor' : 'vendor e-mail'} style={s.vendorInput} />
          ) : null}
          <Button label={spBusy ? '…' : pt ? 'Guardar tipo de assistência' : 'Save service type'} disabled={spBusy || (serviceProvider === 'external' && !/^\S+@\S+\.\S+$/.test(vendorEmail.trim()))} onPress={saveServiceProvider} />
          {spMessage ? <Text style={s.checklistSaved}>{spMessage}</Text> : null}
        </Card>
      ) : null}
      <Text style={s.heading}>{pt ? 'Histórico de manutenção' : 'Maintenance history'}</Text>
      {history.length === 0 ? <EmptyState title={pt ? 'Sem histórico' : 'No history'} body="" /> : history.map((h) => (
        <Pressable key={h.work_order_id} onPress={() => router.push((`/(app)/work-orders/${h.work_order_id}`) as never)}>
          <Card>
            <View style={s.row}><Text style={s.wo}>{h.work_order_number}</Text><LocalizedBadge value={h.status} tone="info" /></View>
            <Text style={s.name}>{h.title}</Text>
            <Text>{pt ? 'Prioridade' : 'Priority'}: {domainLabel(h.priority, language)}</Text>
          </Card>
        </Pressable>
      ))}
      <Text style={s.heading}>{pt ? 'Linha do tempo do equipamento' : 'Equipment timeline'}</Text>
      {timeline.length === 0 ? <EmptyState title={pt ? 'Sem eventos registados' : 'No recorded events'} body="" /> : timeline.map((ev) => (
        <Card key={ev.id}>
          <Text style={s.name}>{timelineLabel(ev)}</Text>
          <Text>{new Date(ev.created_at).toLocaleString(pt ? 'pt-PT' : 'en-US')}</Text>
        </Card>
      ))}
      {!asset.archived_at ? (
        <Card>
          <Text style={s.heading}>{pt ? 'Zona de eliminação' : 'Removal'}</Text>
          {confirm ? (
            <View style={s.actions}>
              <Button label={busy ? '…' : pt ? 'Confirmar' : 'Confirm'} variant="danger" disabled={busy} onPress={remove} />
              <Button label={pt ? 'Cancelar' : 'Cancel'} variant="secondary" onPress={() => setConfirm(false)} />
            </View>
          ) : <Button label={pt ? 'Eliminar / arquivar equipamento' : 'Delete / archive equipment'} variant="danger" onPress={() => setConfirm(true)} />}
          {error ? <Text selectable style={s.error}>{error}</Text> : null}
        </Card>
      ) : null}
    </Page>
  );
}

const s = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '900', color: colors.ink },
  archived: { fontSize: 18, fontWeight: '900', color: colors.warning },
  qr: { alignItems: 'center', padding: spacing.lg, gap: 8 },
  name: { fontWeight: '900' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  wo: { fontWeight: '900', color: colors.brandDark },
  actions: { gap: 8, marginTop: spacing.md },
  error: { color: colors.danger, fontWeight: '800', marginTop: spacing.md },
  checklistOn: { fontWeight: '900', color: colors.brandDark },
  checklistOff: { color: colors.ink },
  checklistHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  checklistHint: { color: colors.muted, marginTop: 4, marginBottom: spacing.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: radii.pill, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  checkbox: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { borderColor: colors.brand, backgroundColor: colors.brand },
  checkmark: { color: '#fff', fontSize: 12, fontWeight: '900' },
  chipText: { color: colors.ink, fontWeight: '700' },
  chipTextOn: { color: colors.brandDark, fontWeight: '900' },
  checklistSaved: { color: colors.brandDark, fontWeight: '800', marginTop: spacing.sm },
  spRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  vendorInput: { borderWidth: 1, borderColor: colors.line, borderRadius: radii.sm, padding: 13, marginBottom: spacing.sm },
});
