// src/features/legal/TermsOfServiceScreen.tsx

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

const COLORS = {
  bg: '#0D0D1A',
  textPrimary: '#FFFFFF',
  textSecondary: '#B0B0C0',
};

export const TermsOfServiceScreen = ({ navigation }: any) => {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Terms of Service</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.heading}>Munolink Terms of Service</Text>
        <Text style={styles.updated}>
          Last updated: {new Date().toLocaleDateString()}
        </Text>

        <Text style={styles.subheading}>1. Acceptance of Terms</Text>
        <Text style={styles.body}>
          By using Munolink, you agree to these Terms of Service. If you do not
          agree, do not use the app.
        </Text>

        <Text style={styles.subheading}>2. Using Munolink</Text>
        <Text style={styles.body}>
          Munolink is a marketplace that connects buyers, sellers, service
          providers, and delivery riders. You must be at least 18 years old to
          make or receive payments, and old enough to form a binding contract
          in your country. You agree to provide accurate information, keep your
          account secure, and use Munolink only for lawful purposes.
        </Text>

        <Text style={styles.subheading}>3. Listings and Prohibited Items</Text>
        <Text style={styles.body}>
          Sellers are responsible for the accuracy of their listings, prices,
          availability, and legal right to sell. You may not list illegal,
          stolen, counterfeit, unsafe, or regulated items, or services that
          require a licence you do not hold. Munolink may remove listings,
          restrict accounts, or report unlawful activity.
        </Text>

        <Text style={styles.subheading}>4. Your Content</Text>
        <Text style={styles.body}>
          You are responsible for any content you upload, including photos,
          videos, descriptions, and messages. You must not post anything
          illegal, misleading, harmful, or that violates someone else's
          rights. We may remove content that violates these terms.
        </Text>

        <Text style={styles.subheading}>5. Payments and Flutterwave</Text>
        <Text style={styles.body}>
          Checkout may be processed by Flutterwave, our third-party payment
          provider. When you pay through Flutterwave, you are redirected to
          Flutterwave's secure checkout and your payment is split at the time
          of settlement: the seller receives the item price less the Munolink
          commission, the rider receives the delivery fee, and Munolink
          receives its commission. Munolink does not hold buyer funds in
          custody and does not store full card details.
          {'\n\n'}
          Flutterwave, card networks, mobile-money providers, and banks may
          charge their own fees and apply their own terms. Payments are subject
          to fraud checks and may be delayed, declined, reversed, or refunded
          under the provider's rules. You authorise Munolink and Flutterwave to
          share the information needed to process, verify, and settle your
          payment.
        </Text>

        <Text style={styles.subheading}>6. Commission and Fees</Text>
        <Text style={styles.body}>
          Munolink charges a commission on completed marketplace sales. The
          applicable commission is shown or disclosed at checkout or in the
          seller's account settings and may change with notice. Sellers are
          responsible for their own taxes, licences, and payout account
          details. Payouts to sellers and riders depend on valid Flutterwave
          subaccounts and may be delayed while those accounts are verified.
        </Text>

        <Text style={styles.subheading}>7. Delivery and Rider Payouts</Text>
        <Text style={styles.body}>
          Where delivery is offered, the delivery fee is paid to the rider
          through the same Flutterwave split. Delivery times are estimates.
          Buyers and sellers must provide accurate addresses and contact
          details. Risk in delivered items passes as agreed between buyer and
          seller, subject to applicable law.
        </Text>

        <Text style={styles.subheading}>8. Refunds, Disputes, and Chargebacks</Text>
        <Text style={styles.body}>
          Contact the seller first if an item is missing, damaged, or not as
          described. Munolink may help mediate disputes but is not a party to
          the sale and does not guarantee a refund. Refunds and chargebacks are
          processed through Flutterwave and the relevant payment provider.
          Munolink may recover amounts owed, including commission, from future
          payouts where a transaction is reversed or charged back.
        </Text>

        <Text style={styles.subheading}>9. Verification</Text>
        <Text style={styles.body}>
          Verification is optional unless required for a particular feature.
          Verified badges are based on documents reviewed by Munolink and do
          not guarantee a user's identity, honesty, quality, or solvency. You
          must not submit false or altered documents.
        </Text>

        <Text style={styles.subheading}>10. Account Termination</Text>
        <Text style={styles.body}>
          We may suspend or terminate your account, remove listings, or hold
          payouts while we investigate fraud, abuse, or violations of these
          terms. You can delete your account at any time from within the app;
          records required for tax, fraud prevention, or legal compliance may
          be retained.
        </Text>

        <Text style={styles.subheading}>11. Limitation of Liability</Text>
        <Text style={styles.body}>
          Munolink is provided "as is" without warranties of any kind. To the
          extent permitted by law, we are not liable for indirect, incidental,
          or consequential damages, or for the acts of buyers, sellers, riders,
          or payment providers. Nothing in these terms excludes liability that
          cannot lawfully be excluded.
        </Text>

        <Text style={styles.subheading}>12. Changes to Terms</Text>
        <Text style={styles.body}>
          We may update these terms from time to time. Continued use of the app
          after changes means you accept the updated terms.
        </Text>

        <Text style={styles.subheading}>13. Contact Us</Text>
        <Text style={styles.body}>
          For questions about these terms, contact us at support@munolink.com.
        </Text>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
  content: { padding: 24 },
  heading: {
    color: COLORS.textPrimary,
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  updated: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginBottom: 24,
  },
  subheading: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 20,
    marginBottom: 8,
  },
  body: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 22,
  },
});