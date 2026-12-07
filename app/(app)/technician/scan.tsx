import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, Header, Page } from '@/components/ui';
import { lookupAssetByQrToken } from '@/services/qr-lookup-service';
import { useLanguage } from '@/hooks/use-language';
import { colors, spacing } from '@/theme/tokens';

export default function ScanEquipment() {
  const { language } = useLanguage(), pt = language === 'pt-PT';
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [error, setError] = useState('');

  async function handleScan(result: { data: string }) {
    if (scanned) return;
    setScanned(true);
    setError('');
    try {
      const asset = await lookupAssetByQrToken(result.data);
      if (!asset) {
        setError(pt ? 'Código QR não reconhecido ou fora do seu acesso.' : 'QR code not recognized or outside your access.');
        setScanned(false);
        return;
      }
      router.replace(`/(app)/equipment/${asset.asset_id}` as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : pt ? 'Não foi possível consultar o código.' : 'Unable to look up the code.');
      setScanned(false);
    }
  }

  if (!permission) return <Page><Header title={pt ? 'Ler QR' : 'Scan QR'} back={{ label: pt ? 'Início' : 'Home', href: '/(app)/technician' }} /></Page>;
  if (!permission.granted) return (
    <Page>
      <Header title={pt ? 'Ler QR' : 'Scan QR'} subtitle={pt ? 'É necessário acesso à câmara para ler os códigos QR do equipamento.' : 'Camera access is required to scan equipment QR codes.'} back={{ label: pt ? 'Início' : 'Home', href: '/(app)/technician' }} />
      <Button label={pt ? 'Permitir câmara' : 'Allow camera'} onPress={() => { void requestPermission(); }} />
    </Page>
  );

  return (
    <Page>
      <Header title={pt ? 'Ler QR do equipamento' : 'Scan equipment QR'} subtitle={pt ? 'Aponte a câmara para o código QR afixado no equipamento.' : 'Point the camera at the QR code on the equipment.'} back={{ label: pt ? 'Início' : 'Home', href: '/(app)/technician' }} />
      <View style={s.frame}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={scanned ? undefined : handleScan}
        />
      </View>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      {scanned && !error ? <Text style={s.hint}>{pt ? 'A consultar…' : 'Looking up…'}</Text> : null}
    </Page>
  );
}
const s = StyleSheet.create({
  frame: { height: 360, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.ink, marginTop: spacing.md },
  error: { color: colors.danger, fontWeight: '700', marginTop: spacing.md },
  hint: { color: colors.muted, marginTop: spacing.md },
});
