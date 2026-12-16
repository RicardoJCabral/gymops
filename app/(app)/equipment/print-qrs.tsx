import QRCode from 'react-native-qrcode-svg';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Header, LoadingState, Page } from '@/components/ui';
import { getWorkspace } from '@/services/asset-service';
import { getGymPermanentQrs, type GymQr } from '@/services/bulk-qr-service';
import { getPublicReportUrl } from '@/lib/public-url';
import { useLanguage } from '@/hooks/use-language';
import { colors, spacing } from '@/theme/tokens';

export default function PrintQrs() {
  const { language } = useLanguage();
  const pt = language === 'pt-PT';
  const [rows, setRows] = useState<GymQr[]>([]);
  const [gym, setGym] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getWorkspace().then(async (workspace) => {
      const activeGym = workspace.gyms[0];
      if (!activeGym) throw new Error('No active gym found.');
      setGym(activeGym.name ?? 'GymOps');
      setRows(await getGymPermanentQrs(activeGym.id));
    }).finally(() => setLoading(false));
  }, []);

  return (
    <Page>
      <Header eyebrow="ONBOARDING" title={pt ? 'Imprimir todos os QR' : 'Print all QR codes'} subtitle={`${gym} · ${rows.length} QR`} back={{label:pt?'Equipamentos':'Equipment',href:'/(app)/equipment'}} />
      {Platform.OS === 'web' ? <Button label={pt ? 'Imprimir etiquetas' : 'Print labels'} onPress={() => window.print()} /> : null}
      {loading ? <LoadingState/> : (
      <View style={s.grid}>
        {rows.map((x) => x.public_token ? (
          <Card key={x.asset_id}>
            <View style={s.label}>
              <QRCode value={getPublicReportUrl(x.public_token)} size={165} />
              <Text style={s.name}>{x.asset_name}</Text>
              <Text style={s.code}>{x.asset_code}</Text>
            </View>
          </Card>
        ) : null)}
      </View>
      )}
    </Page>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  label: { alignItems: 'center', padding: spacing.md },
  name: { fontWeight: '900', fontSize: 16, marginTop: spacing.sm, color: colors.ink },
  code: { color: colors.muted, marginTop: 3 },
});
