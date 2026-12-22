import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../store/auth.store';
import { normaliserTelephoneMalagasy } from '../utils/telephone';
import { useColorScheme } from '@/components/useColorScheme';
import { couleurs, espace, ombres, rayon, typo } from '../theme';

type LoginMode = 'pin' | 'password';

export default function LoginScreen() {
  const [mode, setMode] = useState<LoginMode>('pin');
  const [telephone, setTelephone] = useState('');
  const [codePin, setCodePin] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [champActif, setChampActif] = useState<string | null>(null);

  const { login, loginWithPin, isLoading, error, clearError } = useAuthStore();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const handleLogin = async () => {
    Keyboard.dismiss();
    setLocalError(null);
    clearError();

    if (mode === 'pin') {
      const telephoneNormalise = normaliserTelephoneMalagasy(telephone);
      if (!telephoneNormalise.valide) {
        setLocalError(
          telephoneNormalise.message ?? 'Numéro de téléphone invalide.',
        );
        return;
      }
      if (!codePin.trim()) {
        setLocalError('Veuillez saisir votre code PIN.');
        return;
      }

      const pin = codePin.trim();
      if (!/^\d+$/.test(pin) || (pin.length !== 4 && pin.length !== 6)) {
        setLocalError(
          'Le code PIN doit contenir 4 chiffres (agent terrain) ou 6 chiffres (revendeur).',
        );
        return;
      }

      try {
        const nextRoute = await loginWithPin(
          telephoneNormalise.valeur,
          pin,
        );
        router.replace(nextRoute as any);
      } catch (err: any) {
        setLocalError(err.message || 'Échec de connexion.');
      }
      return;
    }

    if (!identifier.trim()) {
      setLocalError("Veuillez saisir votre email ou votre nom d'utilisateur.");
      return;
    }
    if (!password) {
      setLocalError('Veuillez saisir votre mot de passe.');
      return;
    }

    try {
      const nextRoute = await login(identifier.trim(), password);
      router.replace(nextRoute as any);
    } catch (err: any) {
      setLocalError(err.message || 'Échec de connexion.');
    }
  };

  const displayedError = localError || error;

  const switchMode = (nextMode: LoginMode) => {
    setMode(nextMode);
    setLocalError(null);
    clearError();
  };

  const palette = isDark ? PALETTE_SOMBRE : PALETTE_CLAIRE;

  const champ = (
    cle: string,
    libelle: string,
    props: React.ComponentProps<typeof TextInput>,
  ) => (
    <View style={styles.champ}>
      <Text style={[styles.label, { color: palette.label }]}>{libelle}</Text>
      <TextInput
        accessibilityLabel={libelle}
        placeholderTextColor={palette.placeholder}
        onFocus={() => setChampActif(cle)}
        onBlur={() => setChampActif((actuel) => (actuel === cle ? null : actuel))}
        style={[
          styles.input,
          { backgroundColor: palette.input, borderColor: palette.bordure, color: palette.texte },
          champActif === cle && styles.inputFocus,
          displayedError ? styles.inputErreur : null,
        ]}
        {...props}
      />
    </View>
  );

  const effacerErreur = () => {
    if (displayedError) {
      setLocalError(null);
      clearError();
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: palette.fond }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.container}>
          <View style={[styles.lueur, { backgroundColor: palette.lueur }]} pointerEvents="none" />
          <View style={styles.content}>
            <View style={styles.header}>
              <View style={styles.logo}>
                <Text style={styles.logoTexte}>P</Text>
              </View>
              <Text style={styles.badgeText}>PHAOS TRACE</Text>
              <Text accessibilityRole="header" style={[styles.title, { color: palette.texte }]}>
                COOK<Text style={styles.accentText}>TRACE</Text>
              </Text>
              <Text style={[styles.subtitle, { color: palette.discret }]}>
                Opérations et traçabilité sur le terrain
              </Text>
            </View>

            <View style={[styles.carte, { backgroundColor: palette.carte, borderColor: palette.bordureCarte }]}>
              <View
                accessibilityRole="tablist"
                style={[styles.modeTabs, { backgroundColor: palette.onglets }]}
              >
                {([
                  ['pin', 'Téléphone + PIN'],
                  ['password', 'Email / Mot de passe'],
                ] as const).map(([valeur, libelle]) => {
                  const actif = mode === valeur;
                  return (
                    <TouchableOpacity
                      key={valeur}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: actif }}
                      style={[styles.modeTab, actif && styles.modeTabActive]}
                      onPress={() => switchMode(valeur)}
                      activeOpacity={0.85}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.modeTabText, { color: palette.discret }, actif && styles.modeTabTextActive]}
                      >
                        {libelle}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {displayedError ? (
                <View accessibilityRole="alert" style={styles.errorBox}>
                  <View style={styles.errorIcon}>
                    <Text style={styles.errorIconText}>!</Text>
                  </View>
                  <Text style={styles.errorText}>{displayedError}</Text>
                </View>
              ) : null}

              <View style={styles.form}>
                {mode === 'pin' ? (
                  <>
                    {champ('telephone', 'Numéro de téléphone', {
                      placeholder: 'ex : 034 12 345 67',
                      keyboardType: 'phone-pad',
                      textContentType: 'telephoneNumber',
                      autoComplete: 'tel',
                      value: telephone,
                      onChangeText: (text) => {
                        setTelephone(text);
                        effacerErreur();
                      },
                      autoCapitalize: 'none',
                      autoCorrect: false,
                      returnKeyType: 'next',
                    })}
                    {champ('pin', 'Code PIN', {
                      placeholder: '••••',
                      keyboardType: 'number-pad',
                      maxLength: 8,
                      value: codePin,
                      onChangeText: (text) => {
                        setCodePin(text);
                        effacerErreur();
                      },
                      secureTextEntry: true,
                      autoCapitalize: 'none',
                      returnKeyType: 'done',
                      onSubmitEditing: () => void handleLogin(),
                    })}
                    <Text style={[styles.aide, { color: palette.discret }]}>
                      4 chiffres pour un agent terrain, 6 pour un revendeur.
                    </Text>
                  </>
                ) : (
                  <>
                    {champ('identifiant', "Email ou nom d'utilisateur", {
                      placeholder: 'ex : responsable@phaos.mg',
                      value: identifier,
                      onChangeText: (text) => {
                        setIdentifier(text);
                        effacerErreur();
                      },
                      autoCapitalize: 'none',
                      autoCorrect: false,
                      keyboardType: 'email-address',
                      textContentType: 'username',
                      autoComplete: 'username',
                      returnKeyType: 'next',
                    })}
                    {champ('motDePasse', 'Mot de passe', {
                      placeholder: '••••••••',
                      value: password,
                      onChangeText: (text) => {
                        setPassword(text);
                        effacerErreur();
                      },
                      secureTextEntry: true,
                      autoCapitalize: 'none',
                      textContentType: 'password',
                      autoComplete: 'password',
                      returnKeyType: 'done',
                      onSubmitEditing: () => void handleLogin(),
                    })}
                  </>
                )}

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isLoading, busy: isLoading }}
                  style={[styles.button, isLoading && styles.buttonDisabled]}
                  onPress={handleLogin}
                  disabled={isLoading}
                  activeOpacity={0.85}
                >
                  {isLoading ? (
                    <ActivityIndicator color={couleurs.texteInverse} />
                  ) : (
                    <Text style={styles.buttonText}>Se connecter</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.pied, { color: palette.discret }]}>
              Connexion sécurisée · PHAOS TRACE
            </Text>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

const PALETTE_CLAIRE = {
  fond: couleurs.fond,
  carte: couleurs.surface,
  bordureCarte: couleurs.bordure,
  onglets: couleurs.surfaceDouce,
  input: couleurs.surface,
  bordure: couleurs.bordureForte,
  texte: couleurs.encre,
  label: couleurs.texteSecondaire,
  discret: couleurs.texteDiscret,
  placeholder: couleurs.texteDesactive,
  lueur: 'rgba(234, 88, 12, 0.10)',
};

const PALETTE_SOMBRE = {
  fond: '#111317',
  carte: '#181A1F',
  bordureCarte: '#2D3139',
  onglets: '#111317',
  input: '#1E232B',
  bordure: '#2D3139',
  texte: '#F8FAFC',
  label: '#CBD5E1',
  discret: '#94A3B8',
  placeholder: '#64748B',
  lueur: 'rgba(249, 115, 22, 0.14)',
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', padding: espace.xxl, overflow: 'hidden' },
  lueur: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    top: -200,
    right: -160,
  },
  content: { maxWidth: 420, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'center', marginBottom: espace.xxl, gap: 4 },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: couleurs.encre,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: espace.md,
    borderWidth: 2,
    borderColor: couleurs.orange,
    ...ombres.elevee,
  },
  logoTexte: { color: couleurs.orangeVif, fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  badgeText: { ...typo.surtitre, color: couleurs.orangeVif, letterSpacing: 2.4 },
  title: { fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  accentText: { color: couleurs.orangeVif },
  subtitle: { fontSize: 14, marginTop: 2 },
  carte: {
    borderRadius: rayon.xl,
    borderWidth: 1,
    padding: espace.xl,
    ...ombres.elevee,
  },
  modeTabs: {
    flexDirection: 'row',
    borderRadius: rayon.md,
    padding: 4,
    marginBottom: espace.xl,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: rayon.sm + 1,
    paddingHorizontal: 6,
  },
  modeTabActive: { backgroundColor: couleurs.orange, ...ombres.orange },
  modeTabText: { fontSize: 13, fontWeight: '600' },
  modeTabTextActive: { color: couleurs.texteInverse, fontWeight: '700' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.30)',
    borderRadius: rayon.md,
    padding: espace.md,
    marginBottom: espace.lg,
  },
  errorIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: couleurs.dangerVif,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  errorIconText: { color: couleurs.texteInverse, fontSize: 12, fontWeight: '900' },
  errorText: { flex: 1, color: '#EF4444', fontSize: 13, lineHeight: 19, fontWeight: '500' },
  form: { width: '100%', gap: espace.lg },
  champ: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    height: 52,
    borderRadius: rayon.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  inputFocus: { borderColor: couleurs.orangeVif, borderWidth: 1.5 },
  inputErreur: { borderColor: 'rgba(220, 38, 38, 0.55)' },
  aide: { fontSize: 12, lineHeight: 17, marginTop: -6 },
  button: {
    height: 54,
    backgroundColor: couleurs.orange,
    borderRadius: rayon.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: espace.xs,
    ...ombres.orange,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: couleurs.texteInverse, fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  pied: { textAlign: 'center', fontSize: 12, marginTop: espace.xl, letterSpacing: 0.3 },
});
