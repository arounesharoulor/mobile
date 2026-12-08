import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const ProposalCard = ({
  proposal,
  confirming,
  cancelling,
  onConfirm,
  onCancel,
  staleMessage,
}) => {
  const isPending = proposal.status === 'pending';

  return (
    <View style={styles.card}>
      <View style={styles.topAccent} />
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <View style={styles.sandboxBadge}>
            <Ionicons name="shield-checkmark-outline" size={12} color="#92400e" />
            <Text style={styles.sandboxBadgeText} numberOfLines={1}>
              SANDBOX PICKUP · NO CHARGE
            </Text>
          </View>
          <View
            style={[
              styles.dietBadge,
              proposal.vegetarian ? styles.vegBadge : styles.nonVegBadge,
            ]}
          >
            <View
              style={[
                styles.dietDot,
                proposal.vegetarian ? styles.vegDot : styles.nonVegDot,
              ]}
            />
            <Text
              style={[
                styles.dietBadgeText,
                proposal.vegetarian ? styles.vegText : styles.nonVegText,
              ]}
            >
              {proposal.vegetarian ? 'VEG' : 'NON-VEG'}
            </Text>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <View style={styles.restaurantRow}>
            <Ionicons name="storefront-outline" size={14} color="#64748b" />
            <Text style={styles.restaurant} numberOfLines={1}>
              {proposal.restaurant_name}
            </Text>
          </View>
          <Text style={styles.mealName} numberOfLines={2}>
            {proposal.item_name}
          </Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>QUANTITY</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {proposal.quantity}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>TOTAL</Text>
            <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
              ₹{proposal.quoted_price}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>STATUS</Text>
            <Text style={styles.statusValue} numberOfLines={1} adjustsFontSizeToFit>
              {proposal.status.toUpperCase()}
            </Text>
          </View>
        </View>

        {staleMessage ? (
          <View style={styles.staleBanner}>
            <Ionicons name="warning-outline" size={16} color="#9a3412" />
            <Text style={styles.staleBannerText}>{staleMessage}</Text>
          </View>
        ) : null}

        {isPending ? (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.cancelBtn, (confirming || cancelling) && styles.disabledBtn]}
              disabled={confirming || cancelling}
              onPress={() => onCancel(proposal)}
              activeOpacity={0.8}
            >
              {cancelling ? (
                <ActivityIndicator size="small" color="#b91c1c" />
              ) : (
                <View style={styles.btnInner}>
                  <Ionicons name="close-circle-outline" size={18} color="#b91c1c" />
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.confirmBtn, (confirming || cancelling) && styles.disabledBtn]}
              disabled={confirming || cancelling}
              onPress={() => onConfirm(proposal)}
              activeOpacity={0.85}
            >
              {confirming ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <View style={styles.btnInner}>
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.confirmBtnText}>Confirm Order</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.inactiveBox}>
            <Ionicons name="information-circle-outline" size={15} color="#64748b" />
            <Text style={styles.inactiveNote}>
              Approval applies only to a pending proposal. Send a new request to order again.
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  topAccent: {
    height: 4,
    backgroundColor: '#0d9488',
  },
  body: {
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  sandboxBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    flexShrink: 1,
  },
  sandboxBadgeText: {
    color: '#92400e',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  dietBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  vegBadge: {
    backgroundColor: '#dcfce7',
  },
  nonVegBadge: {
    backgroundColor: '#fee2e2',
  },
  dietDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  vegDot: {
    backgroundColor: '#16a34a',
  },
  nonVegDot: {
    backgroundColor: '#dc2626',
  },
  dietBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  vegText: {
    color: '#166534',
  },
  nonVegText: {
    color: '#991b1b',
  },
  titleBlock: {
    marginBottom: 14,
  },
  restaurantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  restaurant: {
    flex: 1,
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  mealName: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 4,
    letterSpacing: -0.3,
  },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  metaItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: '#cbd5e1',
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  metaValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0d9488',
  },
  statusValue: {
    fontSize: 11,
    fontWeight: '800',
    color: '#d97706',
  },
  staleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fff7ed',
    borderColor: '#fdba74',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  staleBannerText: {
    flex: 1,
    color: '#9a3412',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: '#b91c1c',
    fontWeight: '700',
    fontSize: 14,
  },
  confirmBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#0d9488',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0d9488',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  confirmBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 15,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  inactiveBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 10,
  },
  inactiveNote: {
    flex: 1,
    fontSize: 12,
    color: '#64748b',
  },
});
