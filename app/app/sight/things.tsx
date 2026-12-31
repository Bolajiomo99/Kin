import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useListen } from '@/lib/listen';
import { buzz, leaving, useTell } from '@/lib/sight';
import { isProductCode } from '@/lib/officePure';
import { useThings } from '@/state/things';
import { KinOverlay } from '../../modules/kin-overlay';
import { Button, Header, KinSays, Label, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// My things: point at the code on a pack, or touch the phone to a sticker, and Kin says what it is.
// Name it once and Kin knows it from then on, with no internet.

/** The name of a shop product, from the free Open Food Facts list. Only the number is sent. */
async function productName(code: string): Promise<string | null> {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=product_name,brands,quantity`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const p = ((await r.json()) as { product?: { product_name?: string; brands?: string; quantity?: string } }).product;
  if (!p?.product_name) return null;
  const brand = p.brands?.split(',')[0]?.trim() ?? '';
  return [brand && !p.product_name.toLowerCase().includes(brand.toLowerCase()) ? brand : '', p.product_name, p.quantity ?? ''].filter(Boolean).join(' ').slice(0, 120);
}

export default function Things() {
  const t = useT();
  const { things, save, remove } = useThings();
  const [perm, ask] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);
  const [note, tell] = useTell();
  const last = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const now = useRef<string | null>(null);
  const tags = !!KinOverlay?.canReadTags?.();

  const found = async (c: string) => {
    // The camera sees the same code many times a second.
    if (last.current.code === c && Date.now() - last.current.at < 6000) return;
    last.current = { code: c, at: Date.now() };
    now.current = c;
    setCode(c);
    buzz('ok');
    const known = useThings.getState().find(c);
    if (known) return tell(`${known.name}.`);
    if (isProductCode(c)) {
      tell(t('One moment.'));
      const name = await productName(c).catch(() => null);
      if (now.current !== c) return;
      if (name) return tell(`${name}. ${t('To call it something else, tap the button at the bottom and say the name.')}`);
    }
    tell(t('I do not know this one yet. Tap the button at the bottom and say what it is, and I will remember.'));
  };
  const foundRef = useRef(found);
  foundRef.current = found;

  const listen = useListen((said) => {
    const c = now.current;
    const name = said.replace(/^(?:this is|it is|it's|call it|that is|that's)\s+(?:a |an |the |my )?/i, '').replace(/[.!]+$/, '').trim();
    if (!c) return tell(t('Show me the thing first. Point the camera at the lines or the square on the pack.'));
    if (!name) return;
    save(c, name);
    buzz('ok');
    tell(`${t('Saved:')} ${name}. ${t('Show it to me any time and I will say so.')}`);
  });

  useEffect(() => {
    tell(`${t('My things. Point the camera at the pack and turn it slowly until I buzz.')}${tags ? ` ${t('Or touch the back of the phone to a sticker.')}` : ''}`);
    let sub: { remove: () => void } | undefined;
    if (tags) {
      KinOverlay?.watchTags?.(true);
      sub = KinOverlay?.addListener('onEvent', (e) => {
        if (e.type === 'tag' && e.text) foundRef.current(`tag:${e.text}`);
      });
    }
    return () => {
      now.current = null;
      sub?.remove();
      if (tags) KinOverlay?.watchTags?.(false);
      leaving();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) ask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perm?.granted]);

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and name it')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('See and read')} title={t('My things')} />
      {perm?.granted ? (
        <View accessible accessibilityLabel={t('Camera, looking for a code')} style={{ height: 320, borderRadius: 28, overflow: 'hidden' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr', 'code128', 'datamatrix'] }}
            onBarcodeScanned={listen.listening ? undefined : ({ data }) => void (data && found(data))}
          />
        </View>
      ) : (
        <Button icon="camera" label={t('Allow camera')} onPress={() => (perm?.canAskAgain === false ? Linking.openSettings() : ask())} />
      )}
      {note ? <KinSays text={note} mood={listen.listening ? 'listening' : 'happy'} /> : null}
      {code && things.some((x) => x.code === code) ? <Button v="ghost" icon="trash" label={t('Forget this one')} onPress={() => (remove(code), tell(t('Forgotten.')))} /> : null}
      <Text v="bodyS" color="muted">{t('Shop product names come from Open Food Facts. Check medicine with “Read a medicine label”.')}</Text>
      {things.length ? <Label>{t('Things I know')}</Label> : null}
      {things.slice(0, 40).map((x) => (
        <Row key={x.code} icon="tag" iconColor="gold" title={x.name} sub={new Date(x.at).toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })} />
      ))}
    </Screen>
  );
}
