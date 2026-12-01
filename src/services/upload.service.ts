// src/services/upload.service.ts

import { backendData } from '../lib/backendData';
import * as ImagePicker from 'expo-image-picker';
import { Platform, Alert } from 'react-native';
import {
  compressImage,
  replaceFileExtension,
  type CompressionFormat,
} from '../lib/imageCompression';

interface UploadImageOptions {
  format?: CompressionFormat;
  maxDimension?: number;
  compress?: number;
}

export interface UploadResult {
  url: string;
  path: string;
  bucket: string;
}

class UploadService {
  private readonly BUCKETS = {
    AVATARS: 'avatars',
    SHOP_LOGOS: 'shop_logos',
    VERIFICATION_DOCUMENTS: 'verification-documents',
  };

  async requestPermissions(): Promise<boolean> {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow access to your photos.');
      return false;
    }
    return true;
  }

  async pickImage(options?: {
    allowsEditing?: boolean;
    quality?: number;
    aspect?: [number, number];
  }): Promise<ImagePicker.ImagePickerAsset | null> {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) return null;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: options?.allowsEditing ?? true,
      quality: options?.quality ?? 0.8,
      aspect: options?.aspect,
    });

    if (result.canceled || !result.assets[0]) {
      return null;
    }

    return result.assets[0];
  }

  async uploadImage(
    file: ImagePicker.ImagePickerAsset,
    bucket: string,
    path: string,
    options?: UploadImageOptions
  ): Promise<UploadResult | null> {
    try {
      const compressed = await compressImage(file.uri, options);
      const uploadPath = replaceFileExtension(path, compressed.extension);

      let fileData: Blob | Uint8Array;

      if (Platform.OS === 'web') {
        const response = await fetch(compressed.uri);
        fileData = await response.blob();
      } else {
        const response = await fetch(compressed.uri);
        const blob = await response.blob();
        const arrayBuffer = await blob.arrayBuffer();
        fileData = new Uint8Array(arrayBuffer);
      }

      const { data, error } = await backendData.storage
        .from(bucket)
        .upload(uploadPath, fileData, {
          contentType: compressed.contentType,
          cacheControl: '31536000',
          upsert: true,
        });

      if (error) {
        console.error('Upload error:', error);
        throw error;
      }

      const { data: { publicUrl } } = backendData.storage
        .from(bucket)
        .getPublicUrl(uploadPath);

      return {
        url: publicUrl,
        path: data?.path || uploadPath,
        bucket: bucket,
      };
    } catch (error) {
      console.error('Upload error:', error);
      return null;
    }
  }

  async uploadAvatar(
    userId: string,
    file: ImagePicker.ImagePickerAsset
  ): Promise<UploadResult | null> {
    const path = `${userId}/avatar_${Date.now()}.webp`;
    return this.uploadImage(file, this.BUCKETS.AVATARS, path, {
      maxDimension: 1024,
    });
  }

  async uploadShopLogo(
    shopId: string,
    file: ImagePicker.ImagePickerAsset
  ): Promise<UploadResult | null> {
    const path = `${shopId}/logo_${Date.now()}.webp`;
    return this.uploadImage(file, this.BUCKETS.SHOP_LOGOS, path, {
      maxDimension: 1024,
    });
  }

  async uploadVerificationDocument(
    userId: string,
    documentType: string,
    file: ImagePicker.ImagePickerAsset
  ): Promise<UploadResult | null> {
    const safeType = documentType.replace(/[^a-z0-9_-]/gi, '_');
    const path = `${userId}/${safeType}_${Date.now()}.png`;
    return this.uploadImage(
      file,
      this.BUCKETS.VERIFICATION_DOCUMENTS,
      path,
      { format: 'png', maxDimension: 2400 }
    );
  }

  async updateUserAvatar(userId: string, avatarUrl: string): Promise<boolean> {
    try {
      const { error } = await backendData
        .from('users')
        .update({ avatar_url: avatarUrl })
        .eq('id', userId);

      if (error) {
        console.error('Update avatar error:', error);
        return false;
      }
      return true;
    } catch (error) {
      console.error('Update avatar error:', error);
      return false;
    }
  }

  getAvatarUrl(userId: string, avatarUrl?: string | null): string {
    if (avatarUrl) {
      const separator = avatarUrl.includes('?') ? '&' : '?';
      return `${avatarUrl}${separator}v=${Date.now()}`;
    }
    return `https://ui-avatars.com/api/?name=User&background=4A7DFF&color=fff&size=200`;
  }

  getShopLogoUrl(shopId: string, logoUrl?: string | null): string {
    if (logoUrl) {
      const separator = logoUrl.includes('?') ? '&' : '?';
      return `${logoUrl}${separator}v=${Date.now()}`;
    }
    return `https://ui-avatars.com/api/?name=Shop&background=6B94FF&color=fff&size=200`;
  }
}

export const uploadService = new UploadService();