// src/features/account/VerificationScreen.tsx

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { backendData } from '../../lib/backendData';
import { uploadService } from '../../services/upload.service';
import {
  ListSkeleton,
  SkeletonLine,
  SkeletonPulse,
} from '../../components/LoadingSkeleton';

type TierKey = 'tier1' | 'tier2' | 'tier3';

type DocumentKey =
  | 'national_id'
  | 'selfie'
  | 'business_registration'
  | 'tin_certificate'
  | 'professional_credential';

type PickedDocument = {
  uri: string;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
};

const TIERS: Array<{
  key: TierKey;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    key: 'tier1',
    title: 'Tier 1 - Identity',
    description: 'Government ID and a selfie for the blue tick.',
    icon: 'person-circle-outline',
  },
  {
    key: 'tier2',
    title: 'Tier 2 - Business',
    description: 'URSB certificate or TIN for a registered business.',
    icon: 'business-outline',
  },
  {
    key: 'tier3',
    title: 'Tier 3 - Professional',
    description: 'Professional licence or credential for your trade.',
    icon: 'ribbon-outline',
  },
];

const DOCUMENT_LABELS: Record<DocumentKey, string> = {
  national_id: 'National ID or passport',
  selfie: 'Selfie holding your ID',
  business_registration: 'URSB certificate',
  tin_certificate: 'TIN certificate',
  professional_credential: 'Professional licence or credential',
};

function requiredDocuments(tier: TierKey): DocumentKey[] {
  if (tier === 'tier2') {
    return ['national_id', 'selfie', 'business_registration'];
  }
  if (tier === 'tier3') {
    return ['national_id', 'selfie', 'professional_credential'];
  }
  return ['national_id', 'selfie'];
}

function formatDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const VerificationScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [tier, setTier] = useState<TierKey>('tier1');
  const [documents, setDocuments] = useState<Partial<Record<DocumentKey, PickedDocument>>>({});
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [profession, setProfession] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [latest, setLatest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const required = useMemo(() => requiredDocuments(tier), [tier]);

  const loadLatest = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await backendData
        .from('verification_requests')
        .select('*')
        .eq('requested_by', user.id)
        .order('submitted_at', { ascending: false })
        .limit(5);
      setLatest(Array.isArray(data) ? data[0] || null : null);
    } catch {
      setLatest(null);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const metadata = user?.user_metadata || {};
    const metaName =
      typeof metadata.full_name === 'string' ? metadata.full_name : '';
    setFullName(metaName);
    setPhone(user?.phone || '');
    loadLatest();
  }, [user?.phone, user?.user_metadata, loadLatest]);

  const pickDocument = async (key: DocumentKey) => {
    const asset = await uploadService.pickImage({ quality: 0.85 });
    if (!asset) return;
    setDocuments((current) => ({
      ...current,
      [key]: {
        uri: asset.uri,
        fileName: asset.fileName,
        fileSize: asset.fileSize,
        mimeType: asset.mimeType,
      },
    }));
  };

  const submit = async () => {
    if (!user?.id || submitting) return;
    if (!fullName.trim() || !phone.trim() || !idNumber.trim()) {
      Alert.alert('Missing details', 'Enter your full name, phone number, and ID number.');
      return;
    }
    const missing = required.filter((key) => !documents[key]);
    if (missing.length > 0) {
      Alert.alert(
        'Documents required',
        `Please attach: ${missing.map((key) => DOCUMENT_LABELS[key]).join(', ')}.`,
      );
      return;
    }
    if (tier === 'tier2' && !businessName.trim()) {
      Alert.alert('Business name required', 'Enter the registered business name.');
      return;
    }
    if (tier === 'tier3' && !profession.trim()) {
      Alert.alert('Profession required', 'Enter your profession or trade.');
      return;
    }

    setSubmitting(true);
    try {
      const uploaded: Array<{
        key: DocumentKey;
        url: string;
        fileName: string;
        fileSize?: number | null;
        mimeType?: string | null;
      }> = [];

      for (const key of required) {
        const file = documents[key]!;
        const result = await uploadService.uploadVerificationDocument(
          user.id,
          key,
          file as any,
        );
        if (!result) {
          throw new Error(`Could not upload ${DOCUMENT_LABELS[key]}.`);
        }
        uploaded.push({
          key,
          url: result.url,
          fileName: file.fileName || `${key}.jpg`,
          fileSize: file.fileSize,
          mimeType: file.mimeType,
        });
      }

      for (const document of uploaded) {
        const { error } = await backendData.from('business_documents').insert({
          business_id: user.id,
          document_type: document.key,
          file_name: document.fileName,
          file_url: document.url,
          file_size: document.fileSize,
          mime_type: document.mimeType,
        });
        if (error) throw new Error(error.message);
      }

      const notes = [
        `Full name: ${fullName.trim()}`,
        `Phone: ${phone.trim()}`,
        `ID number: ${idNumber.trim()}`,
        tier === 'tier2' ? `Business: ${businessName.trim()}` : null,
        tier === 'tier2' && registrationNumber.trim()
          ? `URSB/TIN: ${registrationNumber.trim()}`
          : null,
        tier === 'tier3' ? `Profession: ${profession.trim()}` : null,
        tier === 'tier3' && licenceNumber.trim()
          ? `Licence: ${licenceNumber.trim()}`
          : null,
      ]
        .filter(Boolean)
        .join('\n');

      const { error } = await backendData.from('verification_requests').insert({
        business_id: user.id,
        requested_by: user.id,
        verification_type: `individual_provider_${tier}_${
          tier === 'tier2' ? 'business' : tier === 'tier3' ? 'professional' : 'identity'
        }`,
        notes,
      });
      if (error) throw new Error(error.message);

      setDocuments({});
      await loadLatest();
      Alert.alert(
        'Verification submitted',
        'Our team will review your documents manually. You will receive the blue tick if approved.',
      );
    } catch (error) {
      Alert.alert(
        'Could not submit verification',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pending = latest?.status === 'pending';
  const approved = latest?.status === 'approved';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0D1A" />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Verification</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="shield-checkmark" size={24} color="#4A7DFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Get verified</Text>
            <Text style={styles.heroText}>
              Optional. Verified accounts receive a blue tick after a manual
              review by the Munolink team.
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ListSkeleton count={1} lines={2} />
          </View>
        ) : latest ? (
          <View
            style={[
              styles.statusCard,
              approved
                ? styles.statusApproved
                : latest.status === 'rejected'
                  ? styles.statusRejected
                  : styles.statusPending,
            ]}
          >
            <Ionicons
              name={
                approved
                  ? 'checkmark-circle'
                  : latest.status === 'rejected'
                    ? 'close-circle'
                    : 'time'
              }
              size={22}
              color={approved ? '#2ECC71' : latest.status === 'rejected' ? '#E74C3C' : '#F5A623'}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>
                {approved
                  ? 'Verified'
                  : latest.status === 'rejected'
                    ? 'Verification rejected'
                    : 'Review in progress'}
              </Text>
              <Text style={styles.statusText}>
                {approved
                  ? 'Your account has the blue tick.'
                  : latest.status === 'rejected'
                    ? latest.notes || 'You can submit new documents below.'
                    : `Submitted ${formatDate(latest.submitted_at)}. Manual review is usually completed within a few days.`}
              </Text>
            </View>
          </View>
        ) : null}

        {!approved && !pending && (
          <>
            <Text style={styles.sectionTitle}>Choose a tier</Text>
            <View style={styles.tierList}>
              {TIERS.map((item) => {
                const selected = tier === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.tierCard, selected && styles.tierCardSelected]}
                    onPress={() => setTier(item.key)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={item.icon}
                      size={22}
                      color={selected ? '#4A7DFF' : '#8A8AAE'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tierTitle}>{item.title}</Text>
                      <Text style={styles.tierText}>{item.description}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? '#4A7DFF' : '#55556A'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>Your details</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full legal name"
              placeholderTextColor="#6B6B80"
            />
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="Phone number"
              placeholderTextColor="#6B6B80"
              keyboardType="phone-pad"
            />
            <TextInput
              style={styles.input}
              value={idNumber}
              onChangeText={setIdNumber}
              placeholder="National ID / passport number"
              placeholderTextColor="#6B6B80"
              autoCapitalize="characters"
            />

            {tier === 'tier2' && (
              <>
                <TextInput
                  style={styles.input}
                  value={businessName}
                  onChangeText={setBusinessName}
                  placeholder="Registered business name"
                  placeholderTextColor="#6B6B80"
                />
                <TextInput
                  style={styles.input}
                  value={registrationNumber}
                  onChangeText={setRegistrationNumber}
                  placeholder="URSB / TIN number (optional)"
                  placeholderTextColor="#6B6B80"
                />
              </>
            )}

            {tier === 'tier3' && (
              <>
                <TextInput
                  style={styles.input}
                  value={profession}
                  onChangeText={setProfession}
                  placeholder="Profession or trade"
                  placeholderTextColor="#6B6B80"
                />
                <TextInput
                  style={styles.input}
                  value={licenceNumber}
                  onChangeText={setLicenceNumber}
                  placeholder="Licence number (optional)"
                  placeholderTextColor="#6B6B80"
                />
              </>
            )}

            <Text style={styles.sectionTitle}>Documents</Text>
            {required.map((key) => {
              const attached = documents[key];
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.documentRow, attached && styles.documentRowReady]}
                  onPress={() => pickDocument(key)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={attached ? 'checkmark-circle' : 'cloud-upload-outline'}
                    size={22}
                    color={attached ? '#2ECC71' : '#4A7DFF'}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.documentTitle}>{DOCUMENT_LABELS[key]}</Text>
                    <Text style={styles.documentText} numberOfLines={1}>
                      {attached ? attached.fileName || 'Attached' : 'Tap to attach a photo'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#55556A" />
                </TouchableOpacity>
              );
            })}

            <Text style={styles.privacyNote}>
              Your documents are used only to review your verification request.
              Do not upload someone else's documents.
            </Text>

            <TouchableOpacity
              style={[styles.submitButton, submitting && styles.submitDisabled]}
              onPress={submit}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <SkeletonPulse size={18} />
              ) : (
                <Ionicons name="shield-checkmark-outline" size={19} color="#FFFFFF" />
              )}
              <Text style={styles.submitText}>
                {submitting ? 'Submitting...' : 'Submit for review'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D1A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  content: { padding: 20 },
  hero: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#12151C',
    borderWidth: 1,
    borderColor: 'rgba(74,125,255,0.2)',
    marginBottom: 18,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(74,125,255,0.12)',
  },
  heroTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  heroText: { color: '#8A8AAE', fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  loadingBox: { paddingVertical: 30, alignItems: 'center' },
  statusCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 18,
  },
  statusApproved: {
    backgroundColor: 'rgba(46,204,113,0.08)',
    borderColor: 'rgba(46,204,113,0.25)',
  },
  statusRejected: {
    backgroundColor: 'rgba(231,76,60,0.08)',
    borderColor: 'rgba(231,76,60,0.25)',
  },
  statusPending: {
    backgroundColor: 'rgba(245,166,35,0.08)',
    borderColor: 'rgba(245,166,35,0.25)',
  },
  statusTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  statusText: { color: '#8A8AAE', fontSize: 12, lineHeight: 17, marginTop: 2 },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 4,
  },
  tierList: { gap: 8, marginBottom: 18 },
  tierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#12151C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  tierCardSelected: {
    borderColor: 'rgba(74,125,255,0.55)',
    backgroundColor: 'rgba(74,125,255,0.07)',
  },
  tierTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  tierText: { color: '#8A8AAE', fontSize: 11.5, lineHeight: 16, marginTop: 2 },
  input: {
    backgroundColor: '#12151C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    color: '#FFFFFF',
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 10,
  },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#12151C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 9,
  },
  documentRowReady: { borderColor: 'rgba(46,204,113,0.35)' },
  documentTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  documentText: { color: '#8A8AAE', fontSize: 11.5, marginTop: 2 },
  privacyNote: {
    color: '#6B6B80',
    fontSize: 11.5,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 18,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4A7DFF',
    borderRadius: 14,
    paddingVertical: 15,
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
