import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/button';
import { Input } from '../components/input';
import { sendCode, verifyCode } from '../data/auth';
import { T, useMargin } from '../ui/base';

export default function SignIn() {
  const { top } = useSafeAreaInsets();
  const margin = useMargin();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const address = email.trim();

  const run = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };
  // On success the auth state changes and the router leaves this screen by itself.
  const send = run(async () => {
    await sendCode(address);
    setSent(true);
  });
  const verify = run(() => verifyCode(address, code.trim()));
  const restart = () => {
    setSent(false);
    setCode('');
    setError(undefined);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background" style={{ paddingTop: top + 48, paddingHorizontal: margin }}>
      <T v="display" accessibilityRole="header">Sign in</T>
      <T className="mt-2 text-muted">
        {sent ? `We sent a code to ${address}. Enter it here, or open the link in the email on this phone.` : "We'll email you a sign-in code. No password needed."}
      </T>
      <View className="mt-8 gap-4">
        {sent ? (
          <Input key="code" label="Code" value={code} onChangeText={setCode} onSubmitEditing={verify} error={error} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} autoFocus />
        ) : (
          <Input key="email" label="Email" value={email} onChangeText={setEmail} onSubmitEditing={send} error={error} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} autoFocus />
        )}
        <Button size="lg" disabled={busy || !(sent ? code.trim() : address)} onPress={sent ? verify : send}>
          {sent ? 'Sign in' : 'Email me a code'}
        </Button>
        {sent ? <Button variant="ghost" disabled={busy} onPress={restart}>Use a different email</Button> : null}
      </View>
    </KeyboardAvoidingView>
  );
}
