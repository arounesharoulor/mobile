import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatInputChips(inputObj) {
  if (!inputObj || typeof inputObj !== 'object') return [];
  return Object.entries(inputObj)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${String(v)}`);
}

export const HistoryScreen = ({
  orders,
  runs,
  loading,
  onRefresh,
  onOpenDirections,
}) => {
  const [section, setSection] = useState('orders');

  return (
    <View style={styles.wrapper}>
      <View style={styles.topBar}>
        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segBtn, section === 'orders' && styles.segBtnActive]}
            onPress={() => setSection('orders')}
          >
            <Text
              style={[styles.segText, section === 'orders' && styles.segTextActive]}
              numberOfLines={1}
            >
              Orders ({orders.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segBtn, section === 'activity' && styles.segBtnActive]}
            onPress={() => setSection('activity')}
          >
            <Text
              style={[styles.segText, section === 'activity' && styles.segTextActive]}
              numberOfLines={1}
            >
              Activity ({runs.length})
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh} disabled={loading}>
          {loading ? (
            <ActivityIndicator size="small" color="#0f766e" />
          ) : (
            <Ionicons name="refresh" size={18} color="#0f766e" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {section === 'orders' ? (
          orders.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No Saved Orders</Text>
              <Text style={styles.emptyText}>
                Confirmed sandbox orders persist in the backend database and appear here even after closing and reopening the app.
              </Text>
            </View>
          ) : (
            orders.map((order) => (
              <View key={order.id} style={styles.orderCard}>
                <View style={styles.orderHeader}>
                  <Text style={styles.orderItem} numberOfLines={2}>
                    {order.item_name}
                  </Text>
                  <Text style={styles.orderPrice}>₹{order.total_inr}</Text>
                </View>
                <Text style={styles.orderRestaurant} numberOfLines={2}>
                  {order.restaurant_name}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{order.status}</Text>
                  </View>
                  <Text style={styles.qtyText}>
                    Qty: {order.quantity} · {order.fulfilment}
                  </Text>
                </View>
                <Text style={styles.metaLine}>Order ID: {order.id}</Text>
                <Text style={styles.metaLine}>Saved: {formatTime(order.created_at)}</Text>

                <TouchableOpacity
                  style={styles.dirBtn}
                  onPress={() =>
                    onOpenDirections({
                      order_id: order.id,
                      restaurant_id: order.restaurant_id,
                      restaurant_name: order.restaurant_name,
                      latitude: order.latitude,
                      longitude: order.longitude,
                    })
                  }
                >
                  <Ionicons name="navigate-outline" size={16} color="#ffffff" />
                  <Text style={styles.dirBtnText}>Open Directions</Text>
                </TouchableOpacity>
              </View>
            ))
          )
        ) : runs.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Activity Traces Yet</Text>
            <Text style={styles.emptyText}>
              Run IDs, selected tools, validated inputs, and outcomes will appear here.
            </Text>
          </View>
        ) : (
          runs.map((run) => {
            const isOk = run.status === 'completed';
            return (
              <View key={run.id} style={styles.runCard}>
                <View style={styles.runHeader}>
                  <View
                    style={[
                      styles.runBadge,
                      isOk ? styles.runBadgeOk : styles.runBadgeFail,
                    ]}
                  >
                    <Ionicons
                      name={isOk ? 'checkmark-circle' : 'alert-circle'}
                      size={13}
                      color={isOk ? '#15803d' : '#b91c1c'}
                    />
                    <Text style={[styles.runBadgeText, isOk ? styles.runOk : styles.runFail]}>
                      {run.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.runLatency}>
                    {run.latency_ms}ms · {formatTime(run.created_at)}
                  </Text>
                </View>

                <Text style={styles.runPromptLabel}>User Request</Text>
                <Text style={styles.runUserText}>"{run.user_text}"</Text>

                <Text style={styles.runPromptLabel}>Outcome</Text>
                <Text style={styles.runSummary}>{run.summary}</Text>

                <View style={styles.runMetaRow}>
                  <Text style={styles.runMetaChip}>
                    {run.provider} · {run.model}
                  </Text>
                  <Text style={styles.runMetaId}>{run.id}</Text>
                </View>

                {run.steps.length > 0 ? (
                  <View style={styles.stepsBox}>
                    <Text style={styles.stepsHeading}>Tool Execution Steps</Text>
                    {run.steps.map((step) => {
                      const chips = formatInputChips(step.validated_input);
                      const stepOk = step.outcome_status === 'ok';
                      return (
                        <View key={`${run.id}_${step.step_index}`} style={styles.stepRow}>
                          <View style={styles.stepTopRow}>
                            <Text style={styles.stepTitle}>
                              {step.step_index}. {step.tool_name}
                            </Text>
                            <View
                              style={[
                                styles.stepStatusPill,
                                stepOk ? styles.stepStatusOk : styles.stepStatusErr,
                              ]}
                            >
                              <Text style={styles.stepStatusText}>
                                {step.outcome_status.toUpperCase()}
                              </Text>
                            </View>
                          </View>

                          {chips.length > 0 ? (
                            <View style={styles.inputChipsRow}>
                              {chips.map((c, idx) => (
                                <View key={idx} style={styles.inputChip}>
                                  <Text style={styles.inputChipText}>{c}</Text>
                                </View>
                              ))}
                            </View>
                          ) : null}

                          <Text style={styles.stepOutcome}>{step.outcome_summary}</Text>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.noSteps}>Direct reply (no tool calls needed).</Text>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 10,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: '#ffffff',
  },
  segText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  segTextActive: {
    color: '#0f172a',
    fontWeight: '700',
  },
  refreshBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#99f6e4',
  },
  scroll: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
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
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    gap: 6,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  orderItem: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  orderPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f766e',
  },
  orderRestaurant: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  statusPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    color: '#166534',
    fontSize: 11,
    fontWeight: '700',
  },
  qtyText: {
    fontSize: 12,
    color: '#475569',
    flexShrink: 1,
  },
  metaLine: {
    fontSize: 11,
    color: '#64748b',
    fontFamily: 'monospace',
    flexShrink: 1,
  },
  dirBtn: {
    marginTop: 6,
    backgroundColor: '#0284c7',
    paddingVertical: 11,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dirBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  runCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    gap: 6,
  },
  runHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  runBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  runBadgeOk: {
    backgroundColor: '#dcfce7',
  },
  runBadgeFail: {
    backgroundColor: '#fee2e2',
  },
  runBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  runOk: {
    color: '#15803d',
  },
  runFail: {
    color: '#b91c1c',
  },
  runLatency: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  runPromptLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  runUserText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    lineHeight: 19,
  },
  runSummary: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  runMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  runMetaChip: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
  },
  runMetaId: {
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: 'monospace',
  },
  stepsBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  stepsHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stepRow: {
    borderLeftWidth: 2,
    borderLeftColor: '#0f766e',
    paddingLeft: 10,
    gap: 5,
  },
  stepTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    flexShrink: 1,
  },
  stepStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stepStatusOk: {
    backgroundColor: '#dcfce7',
  },
  stepStatusErr: {
    backgroundColor: '#fee2e2',
  },
  stepStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0f172a',
  },
  inputChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  inputChip: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  inputChipText: {
    fontSize: 11,
    color: '#1e293b',
    fontWeight: '600',
  },
  stepOutcome: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
    flexShrink: 1,
  },
  noSteps: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 2,
  },
});
