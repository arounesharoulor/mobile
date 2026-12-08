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
      <View style={styles.headerRow}>
        <View style={styles.sandboxBadge}>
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
          <Text
            style={[
              styles.dietBadgeText,
              proposal.vegetarian ? styles.vegText : styles.nonVegText,
            ]}
          >
            {proposal.vegetarian ? '● VEG' : '● NON-VEG'}
          </Text>
        </View>
      </View>

      <Text style={styles.restaurant} numberOfLines={2}>
        {proposal.restaurant_name}
      </Text>
      <Text style={styles.mealName} numberOfLines={2}>
        {proposal.item_name}
      </Text>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Qty</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {proposal.quantity}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Total (INR)</Text>
          <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
            ₹{proposal.quoted_price}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Status</Text>
          <Text style={styles.statusValue} numberOfLines={1} adjustsFontSizeToFit>
            {proposal.status.toUpperCase()}
          </Text>
        </View>
      </View>

      {staleMessage ? (
        <View style={styles.staleBanner}>
          <Text style={styles.staleBannerText}>{staleMessage}</Text>
        </View>
      ) : null}

      {isPending ? (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.cancelBtn, (confirming || cancelling) && styles.disabledBtn]}
            disabled={confirming || cancelling}
            onPress={() => onCancel(proposal)}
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
          >
            {confirming ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <View style={styles.btnInner}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
                <Text style={styles.confirmBtnText}>Confirm Order</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={styles.inactiveNote}>
          Approval is only valid for a pending proposal. Submit a new request to order again.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 6,
  },
  sandboxBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexShrink: 1,
  },
  sandboxBadgeText: {
    color: '#92400e',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  dietBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  vegBadge: {
    backgroundColor: '#dcfce7',
  },
  nonVegBadge: {
    backgroundColor: '#fee2e2',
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
  restaurant: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  mealName: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
    marginBottom: 12,
  },
  metaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#f1f5f9',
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
    backgroundColor: '#e2e8f0',
  },
  metaLabel: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f766e',
  },
  statusValue: {
    fontSize: 11,
    fontWeight: '800',
    color: '#b45309',
  },
  staleBanner: {
    backgroundColor: '#fff7ed',
    borderColor: '#fdba74',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  staleBannerText: {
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
    paddingVertical: 12,
    borderRadius: 12,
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
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#0f766e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  inactiveNote: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
  },
});
