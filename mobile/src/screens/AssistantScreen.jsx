import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { ProposalCard } from '../components/ProposalCard';
import { transcribeAudio } from '../api';

const QUICK_PROMPTS = [
  {
    label: 'Veg lunch ≤ ₹200 + directions',
    text: 'Find me the cheapest vegetarian lunch for no more than 200 rupees. Prepare an order and then show me how to get there.',
  },
  {
    label: 'Directions for last order',
    text: 'Open directions for my last order.',
  },
  {
    label: 'Find me a cheap lunch',
    text: 'Find me a cheap lunch',
  },
  {
    label: 'Order this on Swiggy',
    text: 'Order this on Swiggy',
  },
];

export const AssistantScreen = ({
  backendUrl,
  messages,
  sending,
  proposal,
  confirming,
  cancelling,
  staleMessage,
  statusBanner,
  onSendMessage,
  onConfirmProposal,
  onCancelProposal,
}) => {
  const [inputText, setInputText] = useState('');
  const [micDenied, setMicDenied] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState(null);
  const [transcribing, setTranscribing] = useState(false);
  const scrollRef = useRef(null);
  const recordStartRef = useRef(0);
  const isRecordingRef = useRef(false);
  const startingRef = useRef(false);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages, proposal, statusBanner]);

  const stopAndTranscribe = async () => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    const elapsedMs = Date.now() - recordStartRef.current;
    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown error';
      setVoiceNotice(`Recording stop failed (${msg}). Please try again.`);
      return;
    }

    if (elapsedMs < 450) {
      setVoiceNotice('Recording was too short. Hold the mic button while speaking, or type below.');
      return;
    }

    const uri = audioRecorder.uri;
    if (!uri) {
      setVoiceNotice('No audio file captured. Please try again or type below.');
      return;
    }

    setTranscribing(true);
    try {
      const res = await transcribeAudio(backendUrl, uri);
      if (!res.transcript.trim()) {
        setVoiceNotice('Empty transcript returned. Please try speaking again or type below.');
      } else {
        setInputText(res.transcript.trim());
        setVoiceNotice('Transcript ready below — review or edit, then tap Send.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transcription failed.';
      setVoiceNotice(msg);
    } finally {
      setTranscribing(false);
    }
  };

  const handlePressIn = async () => {
    if (startingRef.current || isRecordingRef.current) return;
    startingRef.current = true;
    setVoiceNotice(null);
    try {
      const currentPerm = await AudioModule.getRecordingPermissionsAsync();
      if (!currentPerm.granted) {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setMicDenied(true);
          setVoiceNotice('Microphone permission denied. You can still type your request below.');
        } else {
          setMicDenied(false);
          setVoiceNotice('Microphone enabled! Hold the mic button again to speak.');
        }
        return;
      }
      setMicDenied(false);
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      recordStartRef.current = Date.now();
      isRecordingRef.current = true;
      audioRecorder.record();
    } catch (err) {
      isRecordingRef.current = false;
      const msg = err instanceof Error ? err.message : 'unknown error';
      setVoiceNotice(`Could not start recording (${msg}). Please use text input.`);
    } finally {
      startingRef.current = false;
    }
  };

  const handlePressOut = async () => {
    if (startingRef.current) {
      // Wait briefly if prepareToRecordAsync is still finishing
      setTimeout(() => {
        if (isRecordingRef.current) {
          stopAndTranscribe();
        }
      }, 250);
      return;
    }
    if (isRecordingRef.current) {
      await stopAndTranscribe();
    }
  };

  const handleSubmit = () => {
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;
    setInputText('');
    setVoiceNotice(null);
    onSendMessage(trimmed);
  };

  const durationSec = Math.floor((recorderState.durationMillis || 0) / 1000);

  return (
    <View style={styles.container}>
      {micDenied ? (
        <View style={styles.permBanner}>
          <Text style={styles.permText}>
            Microphone access disabled. Text input still works, or enable mic in Settings.
          </Text>
          <TouchableOpacity onPress={() => Linking.openSettings()}>
            <Text style={styles.permLink}>Settings</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.chipsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsContainer}
        >
          {QUICK_PROMPTS.map((item, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.chip}
              onPress={() => setInputText(item.text)}
            >
              <Text style={styles.chipText}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.chatScroll}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.bubble,
              msg.role === 'user'
                ? styles.userBubble
                : msg.role === 'error'
                ? styles.errorBubble
                : styles.assistantBubble,
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                msg.role === 'user' && styles.userBubbleText,
                msg.role === 'error' && styles.errorBubbleText,
              ]}
            >
              {msg.text}
            </Text>
            {msg.role === 'error' && msg.retryText ? (
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => onSendMessage(msg.retryText)}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))}

        {sending ? (
          <View style={styles.thinkingRow}>
            <ActivityIndicator size="small" color="#0f766e" />
            <Text style={styles.thinkingText}>Checking live catalogue...</Text>
          </View>
        ) : null}

        {proposal ? (
          <View style={styles.proposalWrap}>
            <ProposalCard
              proposal={proposal}
              confirming={confirming}
              cancelling={cancelling}
              staleMessage={staleMessage}
              onConfirm={onConfirmProposal}
              onCancel={onCancelProposal}
            />
          </View>
        ) : null}

        {statusBanner ? (
          <View
            style={[
              styles.statusBanner,
              statusBanner.kind === 'error'
                ? styles.statusError
                : statusBanner.kind === 'info'
                ? styles.statusInfo
                : styles.statusSuccess,
            ]}
          >
            <Text style={styles.statusTitle}>{statusBanner.title}</Text>
            {statusBanner.detail ? (
              <Text style={styles.statusDetail}>{statusBanner.detail}</Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {recorderState.isRecording ? (
        <View style={styles.recordingBar}>
          <View style={styles.redDot} />
          <Text style={styles.recordingText}>
            Recording 0:{durationSec.toString().padStart(2, '0')} — Release to transcribe
          </Text>
        </View>
      ) : null}

      {transcribing ? (
        <View style={styles.transcribingBar}>
          <ActivityIndicator size="small" color="#0f766e" />
          <Text style={styles.transcribingText}>Transcribing voice...</Text>
        </View>
      ) : null}

      {voiceNotice ? (
        <View style={styles.voiceNoticeBar}>
          <Text style={styles.voiceNoticeText}>{voiceNotice}</Text>
          <TouchableOpacity onPress={() => setVoiceNotice(null)} hitSlop={8}>
            <Text style={styles.voiceDismiss}>✕</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.inputDock}>
        <TouchableOpacity
          style={[styles.pttBtn, recorderState.isRecording && styles.pttBtnActive]}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={transcribing || sending}
        >
          <Ionicons
            name={recorderState.isRecording ? 'mic' : 'mic-outline'}
            size={22}
            color="#ffffff"
          />
        </TouchableOpacity>

        <TextInput
          style={styles.textInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder="Hold mic or type a meal request..."
          placeholderTextColor="#94a3b8"
          multiline
          maxLength={400}
          editable={!sending}
        />

        <TouchableOpacity
          style={[
            styles.sendBtn,
            (!inputText.trim() || sending) && styles.sendBtnDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!inputText.trim() || sending}
        >
          <Ionicons name="send" size={18} color="#ffffff" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  permBanner: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  permText: {
    flex: 1,
    fontSize: 12,
    color: '#92400e',
  },
  permLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f766e',
  },
  chipsWrap: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  chipsContainer: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    overflow: 'hidden',
    flexShrink: 1,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#0f766e',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderBottomLeftRadius: 4,
  },
  errorBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#0f172a',
  },
  userBubbleText: {
    color: '#ffffff',
  },
  errorBubbleText: {
    color: '#991b1b',
  },
  retryBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  thinkingText: {
    fontSize: 13,
    color: '#475569',
    fontStyle: 'italic',
  },
  proposalWrap: {
    width: '100%',
    marginTop: 2,
  },
  statusBanner: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  statusSuccess: {
    backgroundColor: '#ecfdf5',
    borderColor: '#6ee7b7',
  },
  statusInfo: {
    backgroundColor: '#eff6ff',
    borderColor: '#93c5fd',
  },
  statusError: {
    backgroundColor: '#fef2f2',
    borderColor: '#fca5a5',
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  statusDetail: {
    fontSize: 12,
    color: '#334155',
    marginTop: 3,
    lineHeight: 17,
  },
  recordingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fee2e2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#dc2626',
  },
  recordingText: {
    color: '#991b1b',
    fontWeight: '700',
    fontSize: 13,
  },
  transcribingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdfa',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  transcribingText: {
    color: '#0f766e',
    fontWeight: '600',
    fontSize: 13,
  },
  voiceNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffbeb',
    borderTopWidth: 1,
    borderTopColor: '#fde68a',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  voiceNoticeText: {
    flex: 1,
    fontSize: 12,
    color: '#92400e',
    lineHeight: 17,
  },
  voiceDismiss: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400e',
    paddingHorizontal: 4,
  },
  inputDock: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  pttBtn: {
    width: 48,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pttBtnActive: {
    backgroundColor: '#dc2626',
  },
  pttText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  textInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  sendBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#0f766e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#94a3b8',
  },
  sendBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
});
