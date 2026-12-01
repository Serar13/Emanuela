// Cerere de ofertă Candy Bar pentru evenimente (nuntă, botez, corporate...).
// Prețurile pe persoană sunt cele publicate pe laboratoremanuela.ro/candy-bar
// (pachetele Basic, Premium, Deluxe). Suma afișată e o ESTIMARE: oferta finală
// o confirmă echipa de evenimente, după degustare. Cererea ajunge în webadmin la
// „Cereri de ofertă” (colecția offerRequests).
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createOfferRequest } from '../services/firestore';

export const CANDY_BAR_PACKAGES = [
  { id: 'basic', name: 'Basic', prices: { 100: 16, 150: 24, 200: 32 } },
  { id: 'premium', name: 'Premium', prices: { 100: 18, 150: 27, 200: 36 } },
  { id: 'deluxe', name: 'Deluxe', prices: { 100: 24, 150: 36, 200: 48 } },
];
const EVENTS = ['Nuntă', 'Botez', 'Aniversare', 'Corporate'];
const GRAMS = [100, 150, 200];

export function CandyBarCard({ onPress, colors }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.card, { backgroundColor: colors?.cardBg || '#fff' }]}>
      <Text style={styles.cardEmoji}>🍰</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.eyebrow}>EVENIMENTE</Text>
        <Text style={[styles.cardTitle, { color: colors?.text || '#241A1C' }]}>Candy Bar pentru evenimentul tău</Text>
        <Text style={[styles.cardText, { color: colors?.textMuted || '#7c6060' }]}>Pachete Basic, Premium, Deluxe · degustare gratuită</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#E92D79" />
    </TouchableOpacity>
  );
}

export function CandyBarRequestModal({ visible, onClose, user, colors }) {
  const [eventType, setEventType] = useState('Nuntă');
  const [pkg, setPkg] = useState('premium');
  const [grams, setGrams] = useState(150);
  const [guests, setGuests] = useState(80);
  const [eventDate, setEventDate] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [sending, setSending] = useState(false);

  const chosen = CANDY_BAR_PACKAGES.find((p) => p.id === pkg) || CANDY_BAR_PACKAGES[0];
  const perPerson = chosen.prices[grams];
  const estimate = useMemo(() => perPerson * guests, [perPerson, guests]);

  const text = colors?.text || '#241A1C';
  const muted = colors?.textMuted || '#7c6060';
  const field = { color: text, backgroundColor: colors?.inputBg || colors?.cardBg || '#fff', borderColor: colors?.border || '#F0D5DF' };

  const send = async () => {
    if (!phone.trim()) {
      Alert.alert('Telefon lipsă', 'Lasă un număr de telefon ca echipa de evenimente să te poată suna.');
      return;
    }
    setSending(true);
    try {
      await createOfferRequest({
        source: 'mobile_candy_bar',
        eventType,
        productName: `Candy Bar ${chosen.name} · ${grams} g/persoană`,
        package: chosen.id,
        gramsPerPerson: grams,
        guests,
        eventDate: eventDate.trim(),
        estimatedTotal: estimate,
        customerName: name.trim(),
        phone: phone.trim(),
        email: user?.email || '',
        message: `${eventType}, ${guests} invitați${eventDate.trim() ? `, ${eventDate.trim()}` : ''}. Estimare din aplicație: ${estimate} lei (${perPerson} lei/persoană).`,
        status: 'new',
      });
      onClose?.();
      Alert.alert(
        'Cererea a ajuns la echipa de evenimente 🎉',
        'Te sunăm pentru degustarea gratuită și oferta finală. Suma din aplicație e doar orientativă.'
      );
    } catch (e) {
      Alert.alert('Eroare', 'Cererea nu a putut fi trimisă. Ne poți suna la 0755.047.191.');
    } finally {
      setSending(false);
    }
  };

  const Chip = ({ active, label, onPress }) => (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, { backgroundColor: colors?.cardBg || '#fff', borderColor: colors?.border || '#F0D5DF' }, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, { color: colors?.text || '#5d4b50' }, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors?.bg || '#FFF8F2' }]}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: text }]}>Cerere Candy Bar</Text>
            <TouchableOpacity onPress={onClose}><Ionicons name="close" size={24} color={muted} /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
            <Text style={[styles.label, { color: text }]}>Evenimentul</Text>
            <View style={styles.wrap}>{EVENTS.map((e) => <Chip key={e} label={e} active={eventType === e} onPress={() => setEventType(e)} />)}</View>

            <Text style={[styles.label, { color: text }]}>Pachetul</Text>
            <View style={styles.wrap}>{CANDY_BAR_PACKAGES.map((p) => <Chip key={p.id} label={p.name} active={pkg === p.id} onPress={() => setPkg(p.id)} />)}</View>

            <Text style={[styles.label, { color: text }]}>Prăjituri pe persoană</Text>
            <View style={styles.wrap}>{GRAMS.map((g) => <Chip key={g} label={g === 150 ? '150 g (recomandat)' : `${g} g`} active={grams === g} onPress={() => setGrams(g)} />)}</View>

            <Text style={[styles.label, { color: text }]}>Invitați</Text>
            <View style={styles.stepper}>
              <TouchableOpacity accessibilityLabel="Mai puțini invitați" style={styles.stepBtn} onPress={() => setGuests((g) => Math.max(10, g - 10))}><Text style={styles.stepText}>−10</Text></TouchableOpacity>
              <Text style={[styles.guests, { color: text }]}>{guests} invitați</Text>
              <TouchableOpacity accessibilityLabel="Mai mulți invitați" style={styles.stepBtn} onPress={() => setGuests((g) => Math.min(600, g + 10))}><Text style={styles.stepText}>+10</Text></TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: text }]}>Data evenimentului</Text>
            <TextInput style={[styles.input, field]} placeholder="Ex: 14 iunie 2027" placeholderTextColor={muted} value={eventDate} onChangeText={setEventDate} />
            <Text style={[styles.label, { color: text }]}>Nume și telefon</Text>
            <TextInput style={[styles.input, field]} placeholder="Numele tău" placeholderTextColor={muted} value={name} onChangeText={setName} />
            <TextInput style={[styles.input, field, { marginTop: 8 }]} placeholder="Telefon pentru degustare" placeholderTextColor={muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

            <View style={styles.estimate}>
              <Text style={styles.estimateLabel}>ESTIMARE ORIENTATIVĂ</Text>
              <Text style={styles.estimateValue}>{String(estimate).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} lei</Text>
              <Text style={styles.estimateNote}>{perPerson} lei/persoană × {guests}. Oferta finală o confirmă echipa Emanuela, după degustare. Fruit-bar la cerere.</Text>
            </View>

            <TouchableOpacity style={[styles.send, sending && { opacity: 0.6 }]} onPress={send} disabled={sending}>
              <Ionicons name="paper-plane-outline" size={18} color="#fff" />
              <Text style={styles.sendText}>Trimite cererea</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14,
    padding: 16, borderRadius: 18, borderWidth: 1, borderColor: '#F3C9DA',
  },
  cardEmoji: { fontSize: 30 },
  eyebrow: { color: '#E92D79', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  cardTitle: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  cardText: { fontSize: 12.5, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,10,14,0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 16 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  sheetTitle: { fontSize: 20, fontWeight: '800' },
  label: { fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: '#F0D5DF', backgroundColor: '#fff' },
  chipActive: { backgroundColor: '#E92D79', borderColor: '#E92D79' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#5d4b50' },
  chipTextActive: { color: '#fff' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F9E4E7' },
  stepText: { color: '#E92D79', fontWeight: '800', fontSize: 15 },
  guests: { fontSize: 16, fontWeight: '800' },
  input: { borderWidth: 1, borderColor: '#F0D5DF', backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  estimate: { marginTop: 18, padding: 14, borderRadius: 16, backgroundColor: '#FFF4D6', borderWidth: 1, borderColor: '#E9C77A' },
  estimateLabel: { color: '#8A5D00', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  estimateValue: { color: '#241A1C', fontSize: 24, fontWeight: '900', marginTop: 2 },
  estimateNote: { color: '#6b5a3a', fontSize: 12.5, marginTop: 4, lineHeight: 17 },
  send: {
    marginTop: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#E92D79', paddingVertical: 14, borderRadius: 999,
  },
  sendText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
