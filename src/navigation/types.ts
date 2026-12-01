// src/navigation/types.ts

import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';

export interface CheckoutRouteParams {
  sellerId: string;
  sellerName: string;
  title: string;
  unitPrice: number;
  currency: string;
  priceType: string;
}

export type MainTabParamList = {
  Discover: undefined;
  Explore: undefined;
  Pay:
    | {
        checkout?: CheckoutRouteParams;
        pendingPaymentId?: string;
        flutterwaveReference?: string;
        flutterwaveStatus?: string;
      }
    | undefined;
  Inbox: { userId?: string; userName?: string; shopId?: string } | undefined;
  Account: undefined;
  Search: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Join: undefined;
  SignIn: undefined;
  PrivacyPolicy: undefined;
  ForgotPassword: { email?: string } | undefined;
  TermsOfService: undefined;
  SearchResults: {
    results: any[];
    query: string;
    initialIndex?: number;
    initialViewMode?: 'grid' | 'fullscreen';
    intent?: any;
    hasResults?: boolean;
    totalResults?: number;
    recommendationsCount?: number;
  };
  Profile: undefined;
  HelpSupport: undefined;
  Verification: undefined;
  Inbox: {
    userId?: string;
    userName?: string;
    shopId?: string;
  };
  UserProfile: {
    userId: string;
    userName?: string;
  };
  PayScreen:
    | {
        checkout?: CheckoutRouteParams;
        flutterwaveReference?: string;
        flutterwaveStatus?: string;
      }
    | undefined;

  UploadCamera: undefined;
  UploadEditor: {
    editResult: {
      uri: string;
      type: 'image' | 'video';
      trimStart: number;
      trimEnd: number;
      videoThumbnail: string | null;
      fileSize: number | null;
      textOverlays?: Array<{
        id: string;
        text: string;
        x: number;
        y: number;
        color: string;
        fontSize: number;
      }>;
    };
  };
};

export type RootNavigationProp = NativeStackNavigationProp<RootStackParamList>;