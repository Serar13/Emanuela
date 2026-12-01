import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { auth } from '../firebase';
import { validateNewPassword } from '../services/passwordReset';

function getResetError(error) {
  if (error?.code === 'auth/expired-action-code') return 'Linkul a expirat. Solicită un email nou de resetare.';
  if (error?.code === 'auth/invalid-action-code') return 'Linkul este invalid sau a fost deja folosit.';
  if (error?.code === 'auth/weak-password') return 'Alege o parolă mai sigură.';
  return 'Nu am putut valida linkul. Verifică internetul și încearcă din nou.';
}

export default function ResetPasswordScreen({ request, onClose }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setStatus('checking');
    setError('');
    verifyPasswordResetCode(auth, request.oobCode)
      .then((verifiedEmail) => {
        if (!active) return;
        setEmail(verifiedEmail);
        setStatus('ready');
      })
      .catch((verificationError) => {
        if (!active) return;
        setError(getResetError(verificationError));
        setStatus('error');
      });
    return () => { active = false; };
  }, [request.oobCode]);

  const handleConfirm = async () => {
    const passwordError = validateNewPassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmation) {
      setError('Parolele introduse nu coincid.');
      return;
    }

    setStatus('saving');
    setError('');
    try {
      await confirmPasswordReset(auth, request.oobCode, password);
      setPassword('');
      setConfirmation('');
      setStatus('success');
    } catch (resetError) {
      setError(getResetError(resetError));
      setStatus('ready');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Image source={require('../assets/logo-emanuela.webp')} style={styles.logo} resizeMode="contain" />
          <View style={styles.securityPill}>
            <Ionicons name="shield-checkmark" size={14} color="#237a52" />
            <Text style={styles.securityPillText}>Conexiune securizată Firebase</Text>
          </View>
          <Text style={styles.title}>{status === 'success' ? 'Parola a fost schimbată' : 'Alege o parolă nouă'}</Text>

          {status === 'checking' && (
            <View style={styles.stateBlock}>
              <ActivityIndicator color="#E92D79" />
              <Text style={styles.helper}>Verificăm linkul primit prin email…</Text>
            </View>
          )}

          {status === 'error' && (
            <View style={styles.stateBlock}>
              <Ionicons name="alert-circle-outline" size={42} color="#b42318" />
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity style={styles.secondaryButton} onPress={onClose}>
                <Text style={styles.secondaryButtonText}>Înapoi la autentificare</Text>
              </TouchableOpacity>
            </View>
          )}

          {status === 'success' && (
            <View style={styles.stateBlock}>
              <Ionicons name="checkmark-circle" size={52} color="#237a52" />
              <Text style={styles.helper}>Te poți autentifica acum cu noua parolă.</Text>
              <TouchableOpacity style={styles.primaryButton} onPress={onClose}>
                <Text style={styles.primaryButtonText}>Mergi la autentificare</Text>
              </TouchableOpacity>
            </View>
          )}

          {(status === 'ready' || status === 'saving') && (
            <>
              <Text style={styles.email}>{email}</Text>
              <Text style={styles.label}>Parolă nouă</Text>
              <View style={styles.passwordField}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  editable={status !== 'saving'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="newPassword"
                  placeholder="Minimum 10 caractere"
                  placeholderTextColor="#a38b92"
                  style={styles.input}
                />
                <TouchableOpacity onPress={() => setShowPassword((value) => !value)} style={styles.eyeButton}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color="#765c64" />
                </TouchableOpacity>
              </View>
              <Text style={styles.requirement}>Minimum 10 caractere, literă mare, literă mică și cifră.</Text>

              <Text style={styles.label}>Confirmă parola</Text>
              <TextInput
                value={confirmation}
                onChangeText={setConfirmation}
                secureTextEntry={!showPassword}
                editable={status !== 'saving'}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                placeholder="Repetă parola nouă"
                placeholderTextColor="#a38b92"
                style={[styles.input, styles.confirmInput]}
              />

              {!!error && <Text style={styles.errorText}>{error}</Text>}
              <TouchableOpacity style={[styles.primaryButton, status === 'saving' && styles.disabled]} onPress={handleConfirm} disabled={status === 'saving'}>
                {status === 'saving' ? <ActivityIndicator color="#fff" /> : <>
                  <Ionicons name="lock-closed" size={17} color="#fff" />
                  <Text style={styles.primaryButtonText}>Salvează parola nouă</Text>
                </>}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF8F2' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  card: { backgroundColor: '#fff', borderRadius: 28, padding: 22, borderWidth: 1, borderColor: '#f0dce4', shadowColor: '#5d263d', shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 5 },
  logo: { width: 132, height: 68, alignSelf: 'center' },
  securityPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: '#eaf7f0', marginTop: 6 },
  securityPillText: { color: '#237a52', fontSize: 10, fontWeight: '800' },
  title: { color: '#28191D', fontSize: 25, fontWeight: '900', textAlign: 'center', marginTop: 16, marginBottom: 18 },
  stateBlock: { alignItems: 'center', gap: 13, paddingVertical: 8 },
  helper: { color: '#765c64', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  email: { color: '#765c64', fontSize: 12, textAlign: 'center', marginBottom: 18 },
  label: { color: '#3e2930', fontSize: 12, fontWeight: '800', marginBottom: 7 },
  passwordField: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e5cfd7', borderRadius: 14, backgroundColor: '#fffafc' },
  input: { flex: 1, color: '#28191D', fontSize: 14, paddingHorizontal: 14, paddingVertical: 13 },
  eyeButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  confirmInput: { flex: 0, borderWidth: 1, borderColor: '#e5cfd7', borderRadius: 14, backgroundColor: '#fffafc', marginBottom: 5 },
  requirement: { color: '#8a727a', fontSize: 10, lineHeight: 15, marginTop: 6, marginBottom: 15 },
  errorText: { color: '#b42318', fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  primaryButton: { minHeight: 50, borderRadius: 15, backgroundColor: '#E92D79', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 16 },
  primaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '900' },
  secondaryButton: { minHeight: 46, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e5cfd7', marginTop: 5 },
  secondaryButtonText: { color: '#5d3d48', fontSize: 12, fontWeight: '800' },
  disabled: { opacity: 0.55 },
});
