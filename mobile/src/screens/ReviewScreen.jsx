import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProposalCard } from '../components/ProposalCard';

export const ReviewScreen = ({
  proposal,
  confirming,
  cancelling,
  staleMessage,
  onConfirm,
  onCancel,
}) => {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Order Review</Text>
        <Text style={styles.subtitle}>
          Orders are saved only after explicit confirmation. Live price and availability are rechecked on the server before saving.
        </Text>
      </View>

      {proposal ? (
        <View style={styles.cardWrap}>
          <ProposalCard
            proposal={proposal}
            confirming={confirming}
            cancelling={cancelling}
            staleMessage={staleMessage}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
          <View style={styles.detailsBox}>
            <View style={styles.detailsHeader}>
              <Ionicons name="document-text-outline" size={15} color="#475569" />
              <Text style={styles.detailsHeading}>Proposal Details</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailKey}>Proposal ID</Text>
              <Text style={styles.detailVal} numberOfLines={1}>{proposal.id}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailKey}>Item ID</Text>
              <Text style={styles.detailVal}>{proposal.item_id}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailKey}>Fulfilment</Text>
              <Text style={styles.detailVal}>{proposal.fulfilment}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailKey}>Created</Text>
              <Text style={styles.detailVal} numberOfLines={1}>{proposal.created_at}</Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="clipboard-outline" size={32} color="#0d9488" />
          </View>
          <Text style={styles.emptyTitle}>No Pending Proposal</Text>
          <Text style={styles.emptyText}>
            Ask the Assistant for a meal (e.g., "Cheapest vegetarian lunch under 200 rupees") to prepare a sandbox pickup proposal for review.
          </Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  container: {
    padding: 16,
    paddingBottom: 36,
  },
  headerBlock: {
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  cardWrap: {
    gap: 14,
  },
  detailsBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  detailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  detailsHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  detailKey: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  detailVal: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    color: '#0f172a',
    fontFamily: 'monospace',
    fontWeight: '600',
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 28,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#f0fdfa',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
  },
});
