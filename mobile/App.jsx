import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  cancelProposal,
  checkHealth,
  confirmProposal,
  fetchOrders,
  fetchProposals,
  fetchRuns,
  sendAssistantTurn,
} from './src/api';
import { AssistantScreen } from './src/screens/AssistantScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { ReviewScreen } from './src/screens/ReviewScreen';
import { openRestaurantDirections } from './src/utils/maps';

const DEFAULT_BACKEND_URL = 'https://mobile-pxu6.onrender.com';

const STORAGE_KEYS = {
  BACKEND_URL: 'po_backend_url',
  PENDING_PROPOSAL: 'po_pending_proposal',
  IDEMPOTENCY_KEY: 'po_idempotency_key',
  DIRECTIONS_PENDING: 'po_directions_pending',
  SESSION_ID: 'po_session_id',
  CHAT_MESSAGES: 'po_chat_messages',
  CACHED_ORDERS: 'po_cached_orders',
  CACHED_PROPOSALS: 'po_cached_proposals',
  CACHED_RUNS: 'po_cached_runs',
};

function mergeById(serverList = [], localList = []) {
  const map = new Map();
  for (const item of localList) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of serverList) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
}

const WELCOME_MSG = {
  id: 'welcome',
  role: 'assistant',
  text: 'Hi! Hold the mic or type a meal request (e.g., "Find me the cheapest vegetarian lunch for no more than 200 rupees. Prepare an order and then show me how to get there.").',
  timestamp: new Date().toISOString(),
};

export default function App() {
  const [tab, setTab] = useState('assistant');
  const [backendUrl, setBackendUrl] = useState(DEFAULT_BACKEND_URL);
  const [urlDraft, setUrlDraft] = useState(DEFAULT_BACKEND_URL);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('unknown');

  const [sessionId, setSessionId] = useState('mobile_default');
  const [messages, setMessages] = useState([WELCOME_MSG]);

  const [sending, setSending] = useState(false);
  const [proposal, setProposal] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => Crypto.randomUUID());
  const [directionsPending, setDirectionsPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [staleMessage, setStaleMessage] = useState(null);
  const [statusBanner, setStatusBanner] = useState(null);

  const [orders, setOrders] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const appStateRef = useRef(AppState.currentState);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const TAB_ORDER = ['assistant', 'review', 'history'];

  const refreshBackendData = useCallback(async (url) => {
    setLoadingHistory(true);
    try {
      await checkHealth(url);
      setBackendStatus('online');
      const [ordList, propList, runList] = await Promise.all([
        fetchOrders(url),
        fetchProposals(url).catch(() => []),
        fetchRuns(url),
      ]);
      setOrders((prev) => {
        const merged = mergeById(ordList, prev);
        AsyncStorage.setItem(STORAGE_KEYS.CACHED_ORDERS, JSON.stringify(merged)).catch(() => {});
        return merged;
      });
      setProposals((prev) => {
        const merged = mergeById(propList, prev);
        AsyncStorage.setItem(STORAGE_KEYS.CACHED_PROPOSALS, JSON.stringify(merged)).catch(() => {});
        return merged;
      });
      setRuns((prev) => {
        const merged = mergeById(runList, prev);
        AsyncStorage.setItem(STORAGE_KEYS.CACHED_RUNS, JSON.stringify(merged)).catch(() => {});
        return merged;
      });
    } catch {
      setBackendStatus('offline');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gs) =>
          Math.abs(gs.dx) > 28 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.6,
        onPanResponderRelease: (_evt, gs) => {
          const idx = TAB_ORDER.indexOf(tabRef.current);
          if (gs.dx < -55 && idx < TAB_ORDER.length - 1) {
            const nextTab = TAB_ORDER[idx + 1];
            setTab(nextTab);
            if (nextTab === 'history') {
              refreshBackendData(backendUrl);
            }
          } else if (gs.dx > 55 && idx > 0) {
            const prevTab = TAB_ORDER[idx - 1];
            setTab(prevTab);
            if (prevTab === 'history') {
              refreshBackendData(backendUrl);
            }
          }
        },
      }),
    [backendUrl, refreshBackendData]
  );

  useEffect(() => {
    (async () => {
      try {
        const [
          savedUrl,
          savedProp,
          savedKey,
          savedDir,
          savedSid,
          savedMsgs,
          savedOrders,
          savedProposals,
          savedRuns,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.BACKEND_URL),
          AsyncStorage.getItem(STORAGE_KEYS.PENDING_PROPOSAL),
          AsyncStorage.getItem(STORAGE_KEYS.IDEMPOTENCY_KEY),
          AsyncStorage.getItem(STORAGE_KEYS.DIRECTIONS_PENDING),
          AsyncStorage.getItem(STORAGE_KEYS.SESSION_ID),
          AsyncStorage.getItem(STORAGE_KEYS.CHAT_MESSAGES),
          AsyncStorage.getItem(STORAGE_KEYS.CACHED_ORDERS),
          AsyncStorage.getItem(STORAGE_KEYS.CACHED_PROPOSALS),
          AsyncStorage.getItem(STORAGE_KEYS.CACHED_RUNS),
        ]);
        const activeUrl = savedUrl || DEFAULT_BACKEND_URL;
        setBackendUrl(activeUrl);
        setUrlDraft(activeUrl);
        if (savedProp) {
          setProposal(JSON.parse(savedProp));
        }
        if (savedKey) {
          setIdempotencyKey(savedKey);
        }
        if (savedDir === 'true') {
          setDirectionsPending(true);
        }
        if (savedMsgs) {
          const parsed = JSON.parse(savedMsgs);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
          }
        }
        if (savedOrders) {
          setOrders(JSON.parse(savedOrders));
        }
        if (savedProposals) {
          setProposals(JSON.parse(savedProposals));
        }
        if (savedRuns) {
          setRuns(JSON.parse(savedRuns));
        }
        if (savedSid) {
          setSessionId(savedSid);
        } else {
          const newSid = `mob_${Crypto.randomUUID().slice(0, 8)}`;
          setSessionId(newSid);
          await AsyncStorage.setItem(STORAGE_KEYS.SESSION_ID, newSid);
        }
        await refreshBackendData(activeUrl);
      } catch {
        await refreshBackendData(DEFAULT_BACKEND_URL);
      }
    })();
  }, [refreshBackendData]);

  // Persist chat messages across app restarts
  useEffect(() => {
    AsyncStorage.setItem(
      STORAGE_KEYS.CHAT_MESSAGES,
      JSON.stringify(messages.slice(-40))
    ).catch(() => {});
  }, [messages]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (appStateRef.current.match(/inactive|background/) && nextState === 'active') {
        refreshBackendData(backendUrl);
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, [backendUrl, refreshBackendData]);

  const persistPendingProposal = async (nextProp, nextKey, nextDirPending) => {
    if (nextProp) {
      await AsyncStorage.setItem(STORAGE_KEYS.PENDING_PROPOSAL, JSON.stringify(nextProp));
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.PENDING_PROPOSAL);
    }
    if (nextKey) {
      await AsyncStorage.setItem(STORAGE_KEYS.IDEMPOTENCY_KEY, nextKey);
    }
    if (typeof nextDirPending === 'boolean') {
      await AsyncStorage.setItem(
        STORAGE_KEYS.DIRECTIONS_PENDING,
        nextDirPending ? 'true' : 'false'
      );
    }
  };

  const handleOpenDirections = async (action, prefix) => {
    const res = await openRestaurantDirections(action);
    const title = prefix ? `${prefix} · ${res.outcome}` : res.outcome;
    setStatusBanner({
      kind: res.outcome === 'Could not open directions' ? 'error' : 'info',
      title,
      detail: res.detail,
    });
  };

  const handleSendMessage = async (text) => {
    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    setStatusBanner(null);
    setStaleMessage(null);

    try {
      const res = await sendAssistantTurn(backendUrl, sessionId, text);
      setBackendStatus('online');
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${res.run_id}`,
          role: 'assistant',
          text: res.reply,
          timestamp: new Date().toISOString(),
        },
      ]);

      if (res.proposal) {
        const freshKey = Crypto.randomUUID();
        setProposal(res.proposal);
        setIdempotencyKey(freshKey);
        setDirectionsPending(res.directions_pending_confirmation);
        await persistPendingProposal(res.proposal, freshKey, res.directions_pending_confirmation);
      }

      if (res.directions_action) {
        await handleOpenDirections(res.directions_action);
      }

      refreshBackendData(backendUrl);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network error reaching backend. Check your Backend URL and retry.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'error',
          text: msg,
          timestamp: new Date().toISOString(),
          retryText: text,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmProposal = async (target) => {
    if (confirming) return;
    setConfirming(true);
    setStaleMessage(null);
    try {
      const res = await confirmProposal(backendUrl, target.id, idempotencyKey);
      if (!res.ok && res.stale) {
        const replacement = res.data.replacement_proposal || null;
        const nextKey = Crypto.randomUUID();
        setProposal(replacement);
        setIdempotencyKey(nextKey);
        setStaleMessage(res.data.message);
        await persistPendingProposal(replacement, nextKey, directionsPending);
        setMessages((prev) => [
          ...prev,
          {
            id: `stale_${Date.now()}`,
            role: 'assistant',
            text: res.data.message,
            timestamp: new Date().toISOString(),
          },
        ]);
        refreshBackendData(backendUrl);
        return;
      }

      if (res.ok) {
        const savedOrder = res.data.order;
        const shouldOpenMaps = directionsPending;
        setProposal(null);
        setDirectionsPending(false);
        setOrders((prev) => {
          const merged = mergeById([savedOrder], prev);
          AsyncStorage.setItem(STORAGE_KEYS.CACHED_ORDERS, JSON.stringify(merged)).catch(() => {});
          return merged;
        });
        await persistPendingProposal(null, undefined, false);
        await refreshBackendData(backendUrl);

        setStatusBanner({
          kind: 'success',
          title: 'Sandbox order saved',
          detail: `${savedOrder.item_name} at ${savedOrder.restaurant_name} (₹${savedOrder.total_inr})`,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `conf_${savedOrder.id}`,
            role: 'assistant',
            text: `Sandbox order saved (${savedOrder.id}): ${savedOrder.item_name} for ₹${savedOrder.total_inr}.`,
            timestamp: new Date().toISOString(),
          },
        ]);

        if (shouldOpenMaps) {
          await handleOpenDirections(
            {
              order_id: savedOrder.id,
              restaurant_id: savedOrder.restaurant_id,
              restaurant_name: savedOrder.restaurant_name,
              latitude: savedOrder.latitude,
              longitude: savedOrder.longitude,
            },
            'Sandbox order saved'
          );
        } else {
          setTab('history');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to confirm order. Please retry.';
      setStatusBanner({
        kind: 'error',
        title: 'Confirmation failed',
        detail: msg,
      });
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelProposal = async (target) => {
    if (cancelling) return;
    setCancelling(true);
    try {
      await cancelProposal(backendUrl, target.id);
      setProposal(null);
      setDirectionsPending(false);
      setStaleMessage(null);
      await persistPendingProposal(null, undefined, false);
      await refreshBackendData(backendUrl);
      setStatusBanner({
        kind: 'info',
        title: 'Proposal cancelled',
        detail: 'No order was created.',
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `canc_${Date.now()}`,
          role: 'assistant',
          text: 'Proposal cancelled. No order was saved.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not cancel proposal.';
      setStatusBanner({ kind: 'error', title: 'Cancel failed', detail: msg });
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveBackendUrl = async () => {
    const cleaned = urlDraft.trim().replace(/\/+$/, '');
    if (!cleaned) return;
    setBackendUrl(cleaned);
    await AsyncStorage.setItem(STORAGE_KEYS.BACKEND_URL, cleaned);
    setSettingsOpen(false);
    await refreshBackendData(cleaned);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Ionicons name="restaurant" size={18} color="#ffffff" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Pocket Operator</Text>
                <Text style={styles.headerSub}>Voice Food Assistant · INR</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[
                styles.connPill,
                backendStatus === 'online'
                  ? styles.connOnline
                  : backendStatus === 'offline'
                  ? styles.connOffline
                  : styles.connUnknown,
              ]}
              onPress={() => {
                setUrlDraft(backendUrl);
                setSettingsOpen(true);
              }}
            >
              <View
                style={[
                  styles.connDot,
                  backendStatus === 'online'
                    ? styles.dotOnline
                    : backendStatus === 'offline'
                    ? styles.dotOffline
                    : styles.dotUnknown,
                ]}
              />
              <Text style={styles.connText}>
                {backendStatus === 'online'
                  ? 'Online'
                  : backendStatus === 'offline'
                  ? 'Offline · IP'
                  : 'Checking'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.tabBarWrap}>
            <View style={styles.tabBar}>
              <TouchableOpacity
                style={[styles.tabBtn, tab === 'assistant' && styles.tabBtnActive]}
                onPress={() => setTab('assistant')}
              >
                <Ionicons
                  name={tab === 'assistant' ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
                  size={16}
                  color={tab === 'assistant' ? '#0d9488' : '#64748b'}
                />
                <Text style={[styles.tabText, tab === 'assistant' && styles.tabTextActive]}>
                  Assistant
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, tab === 'review' && styles.tabBtnActive]}
                onPress={() => setTab('review')}
              >
                <Ionicons
                  name={tab === 'review' ? 'clipboard' : 'clipboard-outline'}
                  size={16}
                  color={tab === 'review' ? '#0d9488' : '#64748b'}
                />
                <Text style={[styles.tabText, tab === 'review' && styles.tabTextActive]}>
                  Review
                </Text>
                {proposal?.status === 'pending' ? (
                  <View style={styles.pendingDot} />
                ) : null}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, tab === 'history' && styles.tabBtnActive]}
                onPress={() => {
                  setTab('history');
                  refreshBackendData(backendUrl);
                }}
              >
                <Ionicons
                  name={tab === 'history' ? 'receipt' : 'receipt-outline'}
                  size={16}
                  color={tab === 'history' ? '#0d9488' : '#64748b'}
                />
                <Text style={[styles.tabText, tab === 'history' && styles.tabTextActive]}>
                  History ({orders.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.flex} {...panResponder.panHandlers}>
            {tab === 'assistant' && (
              <AssistantScreen
                backendUrl={backendUrl}
                messages={messages}
                sending={sending}
                proposal={proposal}
                confirming={confirming}
                cancelling={cancelling}
                staleMessage={staleMessage}
                statusBanner={statusBanner}
                onSendMessage={handleSendMessage}
                onConfirmProposal={handleConfirmProposal}
                onCancelProposal={handleCancelProposal}
              />
            )}

            {tab === 'review' && (
              <ReviewScreen
                proposal={proposal}
                confirming={confirming}
                cancelling={cancelling}
                staleMessage={staleMessage}
                onConfirm={handleConfirmProposal}
                onCancel={handleCancelProposal}
              />
            )}

            {tab === 'history' && (
              <HistoryScreen
                orders={orders}
                proposals={proposals}
                runs={runs}
                loading={loadingHistory}
                onRefresh={() => refreshBackendData(backendUrl)}
                onOpenDirections={(action) => handleOpenDirections(action)}
              />
            )}
          </View>
        </KeyboardAvoidingView>

        <Modal visible={settingsOpen} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Backend API URL</Text>
              <Text style={styles.modalHint}>
                Use https://mobile-pxu6.onrender.com for the live server, or your PC LAN IP for local testing.
              </Text>
              <TextInput
                style={styles.modalInput}
                value={urlDraft}
                onChangeText={setUrlDraft}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://mobile-pxu6.onrender.com"
              />
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => setSettingsOpen(false)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSave} onPress={handleSaveBackendUrl}>
                  <Text style={styles.modalSaveText}>Save & Test</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#0d9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  connPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  connOnline: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  connOffline: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  connUnknown: {
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
  },
  connDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotOnline: {
    backgroundColor: '#10b981',
  },
  dotOffline: {
    backgroundColor: '#ef4444',
  },
  dotUnknown: {
    backgroundColor: '#94a3b8',
  },
  connText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
  },
  tabBarWrap: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#0f172a',
    fontWeight: '800',
  },
  pendingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0d9488',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalHint: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  modalCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalCancelText: {
    color: '#475569',
    fontWeight: '600',
  },
  modalSave: {
    backgroundColor: '#0d9488',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  modalSaveText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
