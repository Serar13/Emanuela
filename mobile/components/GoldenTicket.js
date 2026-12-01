// Golden Ticket de Crăciun.
// - Clientul vede ce este, premiile și CANALELE OFICIALE de revendicare din
//   regulament (postare cu hashtag, WhatsApp, e-mail sau direct în locație).
// - Staff-ul înregistrează în portal revendicarea făcută în locație (canal
//   oficial, art. 4.1 b); adminul o validează după procesul-verbal.
// Aplicația nu cere CNP sau adresa: acestea se completează pe procesul-verbal
// de predare-primire, nu în telefon.
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from '../services/collections';
import { formatLongDate, isCampaignActive } from '../services/seasonalCampaign';

const GOLD = '#C9962B';
const PINE = '#1F5C4A';

export const isGoldenTicketOn = (campaign) => isCampaignActive(campaign) && Boolean(campaign.goldenTicket?.enabled);

// ------------------------------------------------------------------ client
export function GoldenTicketCard({ campaign, colors }) {
  if (!isGoldenTicketOn(campaign)) return null;
  const gt = campaign.goldenTicket;
  const channels = [
    gt.hashtag ? `postare publică cu tichetul și ${gt.hashtag}, cu tag @laboratoremanuela` : null,
    gt.whatsapp ? `WhatsApp: ${gt.whatsapp}` : null,
    gt.email ? `e-mail: ${gt.email}` : null,
    'direct în oricare locație Laborator Emanuela',
  ].filter(Boolean);

  const howToClaim = () => Alert.alert(
    'Ai găsit un Golden Ticket? 🎉',
    `Nu îl arunca și nu îl deteriora. Anunță-ne, cu seria și codul de pe tichet:\n\n• ${channels.join('\n• ')}\n\n`
      + `Termen: ${formatLongDate(gt.claimUntil)}. Premiul se acordă după validare și predarea tichetului original într-o locație.`,
    [{ text: 'Am înțeles' }]
  );

  return (
    <View style={[styles.card, { backgroundColor: colors?.cardBg || '#fff' }]}>
      <View style={styles.cardHead}>
        <View style={styles.ticketIcon}><Ionicons name="ticket" size={24} color="#fff" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardEyebrow}>CRĂCIUN · GOLDEN TICKET</Text>
          <Text style={[styles.cardTitle, { color: colors?.text || '#241A1C' }]}>Cutia ta poate ascunde un voucher</Text>
        </View>
      </View>
      <Text style={[styles.cardText, { color: colors?.textMuted || '#7c6060' }]}>
        Trei tichete în cutiile asortate Premium și Deluxe comandate {gt.appOrdersEligible ? 'în aplicație, pe site sau în locații' : 'pe laboratoremanuela.ro sau în locații'}, cu ridicare 22–24 decembrie. Premii: vouchere de {gt.prizes || '5.000 · 2.500 · 1.000 lei'} pentru evenimentul tău.
      </Text>
      <View style={styles.row}>
        <TouchableOpacity style={styles.primary} onPress={howToClaim}>
          <Ionicons name="sparkles" size={15} color="#fff" />
          <Text style={styles.primaryText}>Am găsit un tichet</Text>
        </TouchableOpacity>
        {gt.rulesUrl ? (
          <TouchableOpacity style={styles.secondary} onPress={() => Linking.openURL(gt.rulesUrl)}>
            <Text style={styles.secondaryText}>Regulamentul</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------- staff
const STATUS = {
  new: { label: 'De verificat de admin', color: '#B45309', bg: '#FEF3C7' },
  validated: { label: 'Validată (conform PV)', color: '#15803D', bg: '#DCFCE7' },
  rejected: { label: 'Respinsă', color: '#B91C1C', bg: '#FEE2E2' },
};

export function GoldenTicketStaffPanel({ campaign, colors, user, isAdmin }) {
  const [claims, setClaims] = useState([]);
  const [series, setSeries] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => onSnapshot(
    query(collection(db, COLLECTIONS.GOLDEN_TICKET_CLAIMS), orderBy('createdAt', 'desc')),
    (snap) => setClaims(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => console.warn('Golden Ticket claims listener failed:', err)
  ), []);

  const record = async () => {
    if (!series.trim() || !code.trim() || !phone.trim()) {
      Alert.alert('Lipsesc date', 'Completează seria, codul și telefonul clientului.');
      return;
    }
    setSaving(true);
    try {
      await addDoc(collection(db, COLLECTIONS.GOLDEN_TICKET_CLAIMS), {
        campaignId: campaign?.id || null,
        series: series.trim().toUpperCase(),
        code: code.trim().toUpperCase(),
        customerName: name.trim(),
        phone: phone.trim(),
        channel: 'location',
        status: 'new',
        recordedBy: user?.uid || null,
        recordedByName: user?.name || '',
        createdAt: serverTimestamp(),
      });
      setSeries(''); setCode(''); setName(''); setPhone('');
      Alert.alert(
        'Revendicare înregistrată',
        'Clientul păstrează tichetul original. Administratorul verifică seria și codul în procesul-verbal și îl contactează în cel mult 5 zile lucrătoare.\n\nCNP-ul și adresa NU se trec în aplicație: se completează pe procesul-verbal de predare-primire.'
      );
    } catch (e) {
      Alert.alert('Eroare', 'Revendicarea nu a putut fi salvată.');
    } finally {
      setSaving(false);
    }
  };

  const decide = (claim, status) => {
    const validating = status === 'validated';
    Alert.alert(
      validating ? 'Validezi tichetul?' : 'Respingi revendicarea?',
      validating
        ? `Ai verificat în procesul-verbal că seria ${claim.series} și codul ${claim.code} corespund comenzii câștigătoare?`
        : 'Seria sau codul nu corespund procesului-verbal ori tichetul e deteriorat/copiat.',
      [
        { text: 'Înapoi', style: 'cancel' },
        {
          text: validating ? 'Da, validez' : 'Da, resping',
          style: validating ? 'default' : 'destructive',
          onPress: () => updateDoc(doc(db, COLLECTIONS.GOLDEN_TICKET_CLAIMS, claim.id), {
            status,
            decidedBy: user?.uid || null,
            decidedByName: user?.name || '',
            decidedAt: serverTimestamp(),
          }),
        },
      ]
    );
  };

  const text = colors?.text || '#241A1C';
  const muted = colors?.textMuted || '#7c6060';
  const input = [styles.input, { color: text, borderColor: colors?.border || '#f0e0e8', backgroundColor: colors?.inputBg || '#fff' }];

  return (
    <View style={styles.panel}>
      <View style={[styles.card, { backgroundColor: colors?.cardBg || '#fff' }]}>
        <Text style={styles.cardEyebrow}>CLIENT CU TICHET LA VITRINĂ</Text>
        <Text style={[styles.cardTitle, { color: text }]}>Înregistrează revendicarea</Text>
        <Text style={[styles.cardText, { color: muted }]}>Copiază seria și codul de pe tichet. Nu lua tichetul: se predă după validare.</Text>
        <TextInput style={input} placeholder="Serie (ex. GT-A)" placeholderTextColor={muted} value={series} onChangeText={setSeries} autoCapitalize="characters" />
        <TextInput style={input} placeholder="Cod de pe tichet" placeholderTextColor={muted} value={code} onChangeText={setCode} autoCapitalize="characters" />
        <TextInput style={input} placeholder="Numele clientului" placeholderTextColor={muted} value={name} onChangeText={setName} />
        <TextInput style={input} placeholder="Telefon client" placeholderTextColor={muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TouchableOpacity style={[styles.primary, saving && { opacity: 0.6 }]} onPress={record} disabled={saving}>
          <Ionicons name="ticket-outline" size={16} color="#fff" />
          <Text style={styles.primaryText}>Înregistrează revendicarea</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.listTitle, { color: muted }]}>REVENDICĂRI ({claims.length})</Text>
      {claims.length === 0 ? (
        <Text style={[styles.cardText, { color: muted }]}>Nicio revendicare încă.</Text>
      ) : claims.map((c) => {
        const st = STATUS[c.status] || STATUS.new;
        return (
          <View key={c.id} style={[styles.claim, { backgroundColor: colors?.cardBg || '#fff', borderColor: colors?.border || '#f0e0e8' }]}>
            <View style={styles.claimHead}>
              <Text style={[styles.claimCode, { color: text }]}>{c.series} · {c.code}</Text>
              <View style={[styles.pill, { backgroundColor: st.bg }]}><Text style={[styles.pillText, { color: st.color }]}>{st.label}</Text></View>
            </View>
            <Text style={[styles.cardText, { color: muted }]}>{c.customerName || 'Client'} · {c.phone}</Text>
            {isAdmin && c.status === 'new' ? (
              <View style={styles.row}>
                <TouchableOpacity style={[styles.primary, { backgroundColor: PINE }]} onPress={() => decide(c, 'validated')}>
                  <Text style={styles.primaryText}>Validează</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondary} onPress={() => decide(c, 'rejected')}>
                  <Text style={styles.secondaryText}>Respinge</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 16, gap: 10 },
  card: { marginHorizontal: 0, marginBottom: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: GOLD, gap: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ticketIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: GOLD },
  cardEyebrow: { color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  cardText: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  primary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#E92D79', paddingVertical: 11, paddingHorizontal: 16, borderRadius: 999,
  },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  secondary: {
    paddingVertical: 11, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: GOLD,
  },
  secondaryText: { color: '#8A5D00', fontWeight: '700', fontSize: 14 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  listTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: 8 },
  claim: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 6 },
  claimHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  claimCode: { fontSize: 15, fontWeight: '800' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '800' },
});
