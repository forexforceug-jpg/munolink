// src/features/upload/UploadEditorScreen.tsx

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Dimensions,
  StatusBar,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { backendData } from '../../lib/backendData';
import { useAuth } from '../../context/AuthContext';
import { StyledAlert } from '../feed/components/StyledAlert';
import { SkeletonPulse } from '../../components/LoadingSkeleton';
import {
  compressImage,
  replaceFileExtension,
} from '../../lib/imageCompression';

const { height } = Dimensions.get('window');

type PostType = 'fixed' | 'negotiable' | 'free' | 'showcase';

type EditResult = {
  uri: string;
  type: 'image' | 'video';
  trimStart: number;
  trimEnd: number;
  videoThumbnail: string | null;
  fileSize: number | null;
  extraImages?: string[];
  filter?: string;
};

// ============================================================
// UPLOAD HELPERS
// ============================================================
async function uriToBlob(uri: string): Promise<Blob> {
  if (Platform.OS === 'web') {
    const r = await fetch(uri);
    return await r.blob();
  }
  return new Promise<Blob>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(xhr.response as Blob);
    xhr.onerror = () => reject(new Error(`Failed to read URI: ${uri}`));
    xhr.responseType = 'blob';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

async function uploadLocalFile(
  uri: string,
  destinationPath: string,
  contentType: string
): Promise<{ publicUrl: string | null; error: string | null }> {
  try {
    let uploadUri = uri;
    let uploadPath = destinationPath;
    let uploadType = contentType;

    if (contentType.startsWith('image/')) {
      const compressed = await compressImage(uri);
      uploadUri = compressed.uri;
      uploadPath = replaceFileExtension(destinationPath, compressed.extension);
      uploadType = compressed.contentType;
    }

    const blob = await uriToBlob(uploadUri);
    if (!blob || blob.size === 0) {
      return { publicUrl: null, error: 'File is empty' };
    }
    const { error } = await backendData.storage
      .from('catalog-images')
      .upload(uploadPath, blob, {
        upsert: false,
        contentType: uploadType,
      });
    if (error) return { publicUrl: null, error: error.message };
    const {
      data: { publicUrl },
    } = backendData.storage.from('catalog-images').getPublicUrl(uploadPath);
    return { publicUrl, error: null };
  } catch (err: any) {
    return { publicUrl: null, error: err?.message || 'Upload failed' };
  }
}

// ============================================================
// MAIN SCREEN
// ============================================================
export const UploadEditorScreen = ({ navigation, route }: any) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const editResult: EditResult | undefined = route?.params?.editResult;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
    const [price, setPrice] = useState('');
  const [postType, setPostType] = useState<PostType>('fixed');
  const [saving, setSaving] = useState(false);

  // Parse hashtags from description for the UI or logic if needed
  const hashtags = useMemo(() => {
    const found = description.match(/#[a-z0-9_]+/gi);
    if (!found) return [];
    return Array.from(new Set(found.map((tag) => tag.slice(1).toLowerCase())));
  }, [description]);


  const uploadedImagesRef = useRef<string[] | null>(null);
  const uploadedCoverRef = useRef<string | null>(null);

  const [styledAlertConfig, setStyledAlertConfig] = useState<{
    visible: boolean;
    title: string;
    message: string;
    icon?: string;
    iconColor?: string;
    buttons: {
      text: string;
      onPress: () => void;
      style?: 'default' | 'cancel' | 'destructive' | 'primary';
    }[];
  }>({
    visible: false,
    title: '',
    message: '',
    buttons: [],
  });

  const showStyledAlert = useCallback(
    (config: {
      title: string;
      message: string;
      icon?: string;
      iconColor?: string;
      buttons: {
        text: string;
        onPress: () => void;
        style?: 'default' | 'cancel' | 'destructive' | 'primary';
      }[];
    }) => {
      setStyledAlertConfig({ visible: true, ...config });
    },
    []
  );

  const hideStyledAlert = useCallback(() => {
    setStyledAlertConfig((prev) => ({ ...prev, visible: false }));
  }, []);

  const isFree = postType === 'free';
  const isShowcase = postType === 'showcase';

  // ============================================================
  // PUBLISH
  // ============================================================
  const handlePost = useCallback(async () => {
    if (!user?.id) {
      showStyledAlert({
        title: 'Sign in required',
        message: 'Please sign in to post.',
        icon: 'lock-closed-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }
    if (!editResult) {
      showStyledAlert({
        title: 'Error',
        message: 'Missing media.',
        icon: 'alert-circle-outline',
        iconColor: '#E74C3C',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }
    if (!title.trim()) {
      showStyledAlert({
        title: 'Title required',
        message: 'Please add a title.',
        icon: 'alert-circle-outline',
        iconColor: '#4A7DFF',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
      return;
    }
    if (postType === 'fixed' || postType === 'negotiable') {
      const num = parseFloat(price);
      if (!num || num <= 0) {
        showStyledAlert({
          title: 'Price required',
          message:
            postType === 'negotiable'
              ? 'Please enter a starting price.'
              : 'Please enter a valid price.',
          icon: 'alert-circle-outline',
          iconColor: '#4A7DFF',
          buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
        });
        return;
      }
    }

    setSaving(true);
    try {
      // ==========================================================
      // 1. Cover (video) — reuse if already uploaded
      // ==========================================================
      let thumbnailUrl: string | null = uploadedCoverRef.current;

      if (
        editResult.type === 'video' &&
        editResult.videoThumbnail &&
        !thumbnailUrl
      ) {
        const tName = `videos/${user.id}/${Date.now()}-thumb-${Math.random()
          .toString(36)
          .slice(2, 8)}.jpg`;
        const tRes = await uploadLocalFile(
          editResult.videoThumbnail,
          tName,
          'image/jpeg'
        );
        if (tRes.publicUrl) {
          thumbnailUrl = tRes.publicUrl;
        }
      }

      // ==========================================================
      // 2. Images — reuse if already uploaded
      // ==========================================================
      let uploadedImages: string[] = uploadedImagesRef.current || [];

      if (editResult.type === 'image' && uploadedImages.length === 0) {
        const allImages = [editResult.uri, ...(editResult.extraImages || [])];
        for (const uri of allImages) {
          try {
            const ext = uri.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
            const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';
            const fileName = `posts/${user.id}/${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 10)}.${ext}`;
            const r = await uploadLocalFile(uri, fileName, contentType);
            if (r.publicUrl) uploadedImages.push(r.publicUrl);
          } catch (e) {
            console.warn('Image upload failed:', e);
          }
        }
        uploadedImagesRef.current = uploadedImages;
      }

      // ==========================================================
      // 3. Video file
      // ==========================================================
      let videoUrl: string | null = null;
      if (editResult.type === 'video') {
        let ext = 'mp4';
        let mime = 'video/mp4';
        const l = editResult.uri.toLowerCase();
        if (l.endsWith('.mov')) {
          ext = 'mov';
          mime = 'video/quicktime';
        } else if (l.endsWith('.webm')) {
          ext = 'webm';
          mime = 'video/webm';
        } else if (l.endsWith('.mkv')) {
          ext = 'mkv';
          mime = 'video/x-matroska';
        }

        const vName = `videos/${user.id}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 10)}.${ext}`;
        const vRes = await uploadLocalFile(editResult.uri, vName, mime);
        if (!vRes.publicUrl) {
          throw new Error(vRes.error || 'Video upload failed');
        }
        videoUrl = vRes.publicUrl;
      }

      // ==========================================================
      // 4. Specifications
      // ==========================================================
      const finalPrice =
        postType === 'free' || postType === 'showcase'
          ? 0
          : parseFloat(price) || 0;

      const specifications: Record<string, any> = {};

      specifications.price_type = postType;
      if (postType === 'fixed' || postType === 'negotiable') {
        specifications.price = finalPrice;
      }

      if (
        editResult.type === 'video' &&
        editResult.trimEnd > 0 &&
        editResult.trimEnd > editResult.trimStart
      ) {
        specifications.trim_start = editResult.trimStart;
        specifications.trim_end = editResult.trimEnd;
      }

      // NOTE: text_overlays and filter are NOT saved anymore.
      // The text, stickers, and filter tint are permanently baked
      // into the flattened images at edit time.

      // ==========================================================
      // 5. Insert payload
      // ==========================================================
            const insertData: any = {
        name: title.trim(),
        description: description.trim() || null,
        category: 'Uncategorized',
        images: uploadedImages.length > 0 ? uploadedImages : null,
        price: finalPrice,
        price_type: postType,
        specifications,
        is_active: true,
        user_id: user.id,
        tags: hashtags.length > 0 ? hashtags : null,
      };


      if (editResult.type === 'video' && videoUrl) {
        insertData.video = videoUrl;
        insertData.video_thumbnail = thumbnailUrl || null;

        const trimmedDuration = Math.max(
          0,
          editResult.trimEnd - editResult.trimStart
        );
        if (trimmedDuration > 0) {
          insertData.video_duration = Math.round(trimmedDuration);
        }

        if (editResult.fileSize) {
          insertData.video_size = editResult.fileSize;
        }
      } else if (uploadedImages.length > 0) {
        insertData.video_thumbnail = uploadedImages[0];
      }

      const { error } = await backendData.from('catalog').insert(insertData);
      if (error) throw error;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      navigation.popToTop();
    } catch (err: any) {
      console.error('Publish failed:', err);
      showStyledAlert({
        title: 'Upload failed',
        message: err?.message || 'Please try again.',
        icon: 'alert-circle-outline',
        iconColor: '#E74C3C',
        buttons: [{ text: 'OK', style: 'primary', onPress: hideStyledAlert }],
      });
    } finally {
      setSaving(false);
    }
  }, [
    user?.id,
    editResult,
    title,
    description,
    price,
    postType,
    navigation,
    showStyledAlert,
    hideStyledAlert,
  ]);

  const canPost = useMemo(
    () => !!title.trim() && !!editResult && !saving,
    [title, editResult, saving]
  );

  if (!editResult) {
    return (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={48} color="#8A8AAE" />
        <Text style={styles.missingText}>
          Missing media. Go back and try again.
        </Text>
        <TouchableOpacity
          style={styles.missingButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.missingButtonText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.topButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topTitle}>New Post</Text>

        <TouchableOpacity
          onPress={handlePost}
          style={[styles.postButton, !canPost && styles.postButtonDisabled]}
          disabled={!canPost}
        >
          {saving ? (
            <SkeletonPulse size={16} color="rgba(255,255,255,0.7)" />
          ) : (
            <Text style={styles.postButtonText}>Post</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Title</Text>
          <TextInput
            style={styles.input}
            placeholder="Give your post a title"
            placeholderTextColor="#8A8AAE"
            value={title}
            onChangeText={setTitle}
            maxLength={80}
            returnKeyType="next"
          />
        </View>

                <View style={styles.section}>
          <Text style={styles.sectionLabel}>Description</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Add a description with #hashtags (e.g. #sale #new)"
            placeholderTextColor="#8A8AAE"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            maxLength={500}
          />
          <View style={styles.descriptionFooter}>
            <View style={styles.tagPreview}>
              {hashtags.map((tag) => (
                <View key={tag} style={styles.tagChip}>
                  <Text style={styles.tagChipText}>#{tag}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.helperText}>{description.length} / 500</Text>
          </View>
        </View>


        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Post Type</Text>
          <View style={styles.priceChipRow}>
            {(
              [
                { key: 'fixed', label: 'Fixed', icon: 'pricetag-outline' },
                {
                  key: 'negotiable',
                  label: 'Negotiable',
                  icon: 'swap-horizontal-outline',
                },
                { key: 'free', label: 'Free', icon: 'gift-outline' },
                {
                  key: 'showcase',
                  label: 'Showcase',
                  icon: 'sparkles-outline',
                },
              ] as const
            ).map((opt) => {
              const selected = postType === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.priceChip,
                    selected && styles.priceChipActive,
                  ]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setPostType(opt.key);
                    if (opt.key === 'free' || opt.key === 'showcase') {
                      setPrice('');
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={opt.icon as any}
                    size={14}
                    color={selected ? '#4A7DFF' : '#8A8AAE'}
                  />
                  <Text
                    style={[
                      styles.priceChipText,
                      selected && styles.priceChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {isShowcase && (
            <View style={styles.hintRow}>
              <Ionicons
                name="information-circle-outline"
                size={14}
                color="#6A7A9E"
              />
              <Text style={styles.hintText}>
                Perfect for sharing ideas, inspiration, or things that aren't
                for sale.
              </Text>
            </View>
          )}
          {isFree && (
            <View style={styles.hintRow}>
              <Ionicons
                name="information-circle-outline"
                size={14}
                color="#6A7A9E"
              />
              <Text style={styles.hintText}>
                Give it away for free. No price will be shown.
              </Text>
            </View>
          )}
        </View>

        {(postType === 'fixed' || postType === 'negotiable') && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {postType === 'negotiable'
                ? 'Starting Price (UGX)'
                : 'Price (UGX)'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={
                postType === 'negotiable'
                  ? 'Enter a starting price'
                  : 'Enter your price'
              }
              placeholderTextColor="#8A8AAE"
              keyboardType="numeric"
              value={price}
              onChangeText={(text) => {
                const digits = text.replace(/[^0-9]/g, '');
                setPrice(digits);
              }}
            />
          </View>
        )}
      </ScrollView>

      <StyledAlert
        visible={styledAlertConfig.visible}
        title={styledAlertConfig.title}
        message={styledAlertConfig.message}
        icon={styledAlertConfig.icon}
        iconColor={styledAlertConfig.iconColor}
        buttons={styledAlertConfig.buttons}
        onClose={hideStyledAlert}
      />
    </KeyboardAvoidingView>
  );
};

// ============================================================
// STYLES
// ============================================================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D1A' },
  centered: {
    flex: 1,
    backgroundColor: '#0D0D1A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  missingText: {
    color: '#8A8AAE',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  missingButton: {
    marginTop: 12,
    backgroundColor: '#4A7DFF',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  missingButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  topButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  postButton: {
    backgroundColor: '#4A7DFF',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 18,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postButtonDisabled: { backgroundColor: 'rgba(74,125,255,0.4)' },
  postButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  scrollContent: { padding: 16, paddingTop: 20 },
  section: { marginBottom: 18 },
  sectionLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 15,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
    helperText: {
    color: '#6A7A9E',
    fontSize: 11,
    alignSelf: 'flex-end',
  },
  descriptionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  tagPreview: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginRight: 8,
  },
  tagChip: {
    backgroundColor: 'rgba(74, 125, 255, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(74, 125, 255, 0.2)',
  },
  tagChipText: {
    color: '#4A7DFF',
    fontSize: 10,
    fontWeight: '600',
  },
  priceChipRow: { flexDirection: 'row', gap: 6 },

  priceChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  priceChipActive: {
    backgroundColor: 'rgba(74,125,255,0.15)',
    borderColor: '#4A7DFF',
  },
  priceChipText: {
    color: '#8A8AAE',
    fontSize: 11,
    fontWeight: '500',
  },
  priceChipTextActive: {
    color: '#4A7DFF',
    fontWeight: '600',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 4,
  },
  hintText: {
    color: '#6A7A9E',
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
  },
});