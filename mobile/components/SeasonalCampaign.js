// Elementele vizuale ale campaniei de sezon (Crăciun): bannerul din catalog,
// eticheta Golden Ticket de pe produs și alegerea zilei de ridicare la checkout.
// Logica (ce e activ, ce produse participă) e în services/seasonalCampaign.js.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { describeCampaign, isCampaignActive, getCampaignPickupOptions, campaignTheme } from '../services/seasonalCampaign';

const GOLD = '#C9962B';
const PINE = '#1F5C4A';
const RASPBERRY = '#E92D79';

export function ChristmasBanner({ campaign, onPress, compact = false, inList = false }) {
  if (!isCampaignActive(campaign)) return null;
  const gt = campaign.goldenTicket;
  const theme = campaignTheme(campaign);
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.banner, compact && styles.bannerCompact, inList && styles.bannerInList, { backgroundColor: theme.bannerBg, borderColor: theme.bannerBorder }]}
    >
      <View style={styles.bannerIcon}>
        <Text style={styles.bannerEmoji}>{theme.emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.bannerTitle}>{campaign.title || `Oferta de ${theme.label}`}</Text>
        <Text style={styles.bannerText}>{describeCampaign(campaign)}</Text>
        {gt?.enabled && gt.appOrdersEligible ? (
          <Text style={styles.bannerTicket}>✨ Cutiile asortate Premium și Deluxe pot ascunde un Golden Ticket</Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color="#fff" />
    </TouchableOpacity>
  );
}

export function GoldenTicketBadge() {
  return (
    <View style={styles.ticketBadge}>
      <Text style={styles.ticketBadgeText}>✨ Golden Ticket</Text>
    </View>
  );
}

/** Zilele de ridicare pentru o comandă de campanie (înlocuiesc intervalele obișnuite). */
export function CampaignPickupPicker({ campaign, value, onChange, colors, delivery = false }) {
  const options = getCampaignPickupOptions(campaign);
  const label = campaignTheme(campaign)?.label || 'sezon'; // „Crăciun”, „Paște”: cu majusculă
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={[styles.pickerLabel, { color: colors?.text || '#241A1C' }]}>
        {delivery ? `Ziua livrării (comandă de ${label}):` : `Ziua ridicării (comandă de ${label}):`}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickerRow}>
        {options.map((o) => {
          const active = value === o.key;
          return (
            <TouchableOpacity
              key={o.key}
              onPress={() => onChange(o.key)}
              style={[styles.dateChip, active && styles.dateChipActive]}
            >
              <Text style={[styles.dateChipText, active && styles.dateChipTextActive]}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={styles.notice}>
        <Ionicons name="snow-outline" size={16} color={PINE} />
        <Text style={styles.noticeText}>
          {delivery
            ? `Produsele de ${label} se pregătesc pentru zilele campaniei. Livrarea se face în ziua aleasă, doar în Târgu Mureș.`
            : `Produsele de ${label} se pregătesc pentru zilele de ridicare ale campaniei. Te așteptăm în ziua aleasă, în programul locației.`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: 16, marginTop: 12, marginBottom: 4, padding: 14, borderRadius: 18,
    backgroundColor: PINE, borderWidth: 1, borderColor: GOLD,
  },
  bannerCompact: { marginTop: 8 },
  bannerInList: { marginHorizontal: 0, marginTop: 0, marginBottom: 14 },
  bannerIcon: {
    width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  bannerEmoji: { fontSize: 24 },
  bannerTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  bannerText: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5, marginTop: 2 },
  bannerTicket: { color: '#F7D58B', fontSize: 12, fontWeight: '700', marginTop: 5 },
  ticketBadge: {
    alignSelf: 'flex-start', marginTop: 4, marginBottom: 2, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 999, backgroundColor: '#FFF4D6', borderWidth: 1, borderColor: GOLD,
  },
  ticketBadgeText: { color: '#8A5D00', fontSize: 11, fontWeight: '800' },
  pickerLabel: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  pickerRow: { gap: 8, paddingRight: 8 },
  dateChip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999,
    borderWidth: 1, borderColor: '#E4D3B0', backgroundColor: '#FFFBF2',
  },
  dateChipActive: { backgroundColor: PINE, borderColor: PINE },
  dateChipText: { color: '#5D4B2A', fontSize: 13, fontWeight: '700' },
  dateChipTextActive: { color: '#fff' },
  notice: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 10, padding: 10, borderRadius: 12,
    backgroundColor: '#EAF4EF',
  },
  noticeText: { flex: 1, color: PINE, fontSize: 12.5, lineHeight: 17 },
});

export const CAMPAIGN_COLORS = { GOLD, PINE, RASPBERRY };
