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

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function formatInputChips(inputObj) {
  if (!inputObj || typeof inputObj !== 'object') return [];
  return Object.entries(inputObj)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${String(v)}`);
}

const PROPOSAL_STATUS_STYLE = {
  confirmed: { bg: '#dcfce7', text: '#166534', label: 'CONFIRMED' },
  pending: { bg: '#fef3c7', text: '#92400e', label: 'PENDING' },
  cancelled: { bg: '#fee2e2', text: '#991b1b', label: 'CANCELLED' },
  stale: { bg: '#ffedd5', text: '#9a3412', label: 'STALE' },
  superseded: { bg: '#e2e8f0', text: '#475569', label: 'REPLACED' },
};

export const HistoryScreen = ({
  orders,
  proposals = [],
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
            style={[styles.segBtn, section === 'proposals' && styles.segBtnActive]}
            onPress={() => setSection('proposals')}
          >
            <Text
              style={[styles.segText, section === 'proposals' && styles.segTextActive]}
              numberOfLines={1}
            >
              Proposals ({proposals.length})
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
            <ActivityIndicator size="small" color="#0d9488" />
          ) : (
            <Ionicons name="refresh" size={18} color="#0d9488" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {section === 'orders' ? (
          orders.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="receipt-outline" size={30} color="#0d9488" />
              </View>
              <Text style={styles.emptyTitle}>No Saved Orders Yet</Text>
              <Text style={styles.emptyText}>
                Confirmed sandbox orders persist in the database and appear here even after closing and reopening the app.
              </Text>
            </View>
          ) : (
            orders.map((order) => (
              <View key={order.id} style={styles.card}>
                <View style={styles.orderHeader}>
                  <View style={styles.orderTitleCol}>
                    <Text style={styles.orderItem} numberOfLines={2}>
                      {order.item_name}
                    </Text>
                    <View style={styles.restRow}>
                      <Ionicons name="storefront-outline" size={13} color="#64748b" />
                      <Text style={styles.orderRestaurant} numberOfLines={1}>
                        {order.restaurant_name}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.priceBadge}>
                    <Text style={styles.orderPrice}>₹{order.total_inr}</Text>
                  </View>
                </View>

                <View style={styles.badgeRow}>
                  <View style={styles.statusPill}>
                    <Ionicons name="checkmark-circle" size={12} color="#166534" />
                    <Text style={styles.statusText}>CONFIRMED SANDBOX</Text>
                  </View>
                  <Text style={styles.qtyText}>Qty {order.quantity} · Pickup</Text>
                </View>

                <View style={styles.metaStrip}>
                  <Text style={styles.metaLine} numberOfLines={1}>
                    {order.id}
                  </Text>
                  <Text style={styles.metaTime}>{formatDateTime(order.created_at)}</Text>
                </View>

                <TouchableOpacity
                  style={styles.dirBtn}
                  activeOpacity={0.85}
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
                  <Ionicons name="navigate" size={16} color="#ffffff" />
                  <Text style={styles.dirBtnText}>Open Directions</Text>
                </TouchableOpacity>
              </View>
            ))
          )
        ) : section === 'proposals' ? (
          proposals.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="layers-outline" size={30} color="#0d9488" />
              </View>
              <Text style={styles.emptyTitle}>No Proposals Yet</Text>
              <Text style={styles.emptyText}>
                Every meal proposal—confirmed, cancelled, stale, or replaced—will be recorded here.
              </Text>
            </View>
          ) : (
            proposals.map((prop) => {
              const st = PROPOSAL_STATUS_STYLE[prop.status] || PROPOSAL_STATUS_STYLE.pending;
              return (
                <View key={prop.id} style={styles.card}>
                  <View style={styles.orderHeader}>
                    <View style={styles.orderTitleCol}>
                      <Text style={styles.orderItem} numberOfLines={2}>
                        {prop.item_name}
                      </Text>
                      <Text style={styles.orderRestaurant} numberOfLines={1}>
                        {prop.restaurant_name}
                      </Text>
                    </View>
                    <View style={[styles.propBadge, { backgroundColor: st.bg }]}>
                      <Text style={[styles.propBadgeText, { color: st.text }]}>
                        {st.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaStrip}>
                    <Text style={styles.metaLine}>
                      ₹{prop.quoted_price} · {prop.vegetarian ? 'Veg' : 'Non-Veg'} · {prop.id}
                    </Text>
                    <Text style={styles.metaTime}>{formatDateTime(prop.created_at)}</Text>
                  </View>
                </View>
              );
            })
          )
        ) : runs.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="pulse-outline" size={30} color="#0d9488" />
            </View>
            <Text style={styles.emptyTitle}>No Activity Traces Yet</Text>
            <Text style={styles.emptyText}>
              Every assistant turn, tool selection, validated input, and outcome will appear here.
            </Text>
          </View>
        ) : (
          runs.map((run) => {
            const isOk = run.status === 'completed';
            return (
              <View key={run.id} style={styles.card}>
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
                    {run.latency_ms}ms · {formatDateTime(run.created_at)}
                  </Text>
                </View>

                <Text style={styles.runPromptLabel}>USER REQUEST</Text>
                <Text style={styles.runUserText}>"{run.user_text}"</Text>

                <Text style={styles.runPromptLabel}>OUTCOME</Text>
                <Text style={styles.runSummary}>{run.summary}</Text>

                <View style={styles.runMetaRow}>
                  <Text style={styles.runMetaChip}>
                    {run.provider} · {run.model}
                  </Text>
                  <Text style={styles.runMetaId}>{run.id}</Text>
                </View>

                {run.steps.length > 0 ? (
                  <View style={styles.stepsBox}>
                    <Text style={styles.stepsHeading}>TOOL EXECUTION STEPS</Text>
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  segTextActive: {
    color: '#0f172a',
    fontWeight: '800',
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#99f6e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    padding: 16,
    paddingBottom: 36,
    gap: 12,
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
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#f0fdfa',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    gap: 8,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  orderTitleCol: {
    flex: 1,
    gap: 3,
  },
  orderItem: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  orderRestaurant: {
    flex: 1,
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  priceBadge: {
    backgroundColor: '#f0fdfa',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#99f6e4',
  },
  orderPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0d9488',
  },
  propBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  propBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  statusText: {
    color: '#166534',
    fontSize: 10,
    fontWeight: '800',
  },
  qtyText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  metaLine: {
    fontSize: 11,
    color: '#64748b',
    fontFamily: 'monospace',
    flexShrink: 1,
  },
  metaTime: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
  },
  dirBtn: {
    marginTop: 4,
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    borderRadius: 12,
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
  runHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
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
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  runUserText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    lineHeight: 20,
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
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  stepsHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  stepRow: {
    borderLeftWidth: 2,
    borderLeftColor: '#0d9488',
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
  },
});
