import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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
      <Text style={styles.title}>Order Review</Text>
      <Text style={styles.subtitle}>
        Orders are saved only after you tap Confirm on the exact proposal below. Prices and availability are rechecked at confirmation.
      </Text>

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
            <Text style={styles.detailsHeading}>Proposal Metadata</Text>
            <Text style={styles.detailRow}>Proposal ID: {proposal.id}</Text>
            <Text style={styles.detailRow}>Item ID: {proposal.item_id}</Text>
            <Text style={styles.detailRow}>Fulfilment: {proposal.fulfilment}</Text>
            <Text style={styles.detailRow}>Created: {proposal.created_at}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No Pending Proposal</Text>
          <Text style={styles.emptyText}>
            Ask the Assistant for a meal (e.g., "Cheapest vegetarian lunch under 200 rupees") to prepare a sandbox pickup proposal here.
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
    paddingBottom: 32,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 16,
    lineHeight: 19,
  },
  cardWrap: {
    gap: 12,
  },
  detailsBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  detailsHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
  },
  detailRow: {
    fontSize: 12,
    color: '#475569',
    fontFamily: 'monospace',
    flexShrink: 1,
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 19,
  },
});
