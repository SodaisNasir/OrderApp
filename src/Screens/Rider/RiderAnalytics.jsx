import React, {useCallback, useEffect, useState} from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useSelector} from 'react-redux';
import {useFocusEffect} from '@react-navigation/native';
import {Colors} from '../../../important/Colors';
import {scale, verticalScale} from 'react-native-size-matters';
import {PoppinsFont} from '../../Constants/fonts';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useLanguage} from '../../Localization/LanguageContext';

const PERIODS = [
  {labelKey: 'today', key: 'today'},
  {labelKey: 'sevenDays', key: '7_days'},
  {labelKey: 'thirtyDays', key: '30_days'},
];

const StatCard = ({icon, iconColor, bgColor, label, value}) => (
  <View style={[styles.card, {borderLeftColor: iconColor}]}>
    <View style={[styles.iconWrap, {backgroundColor: bgColor}]}>
      <MaterialCommunityIcons name={icon} size={26} color={iconColor} />
    </View>
    <View style={styles.cardText}>
      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardLabel}>{label}</Text>
    </View>
  </View>
);

const RiderAnalytics = () => {
  const {t} = useLanguage();
  const user = useSelector(state => state.auth?.userDetails);
  const [activePeriod, setActivePeriod] = useState('today');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    number_of_orders: 0,
    total_orders_delivered: 0,
    total_amount_collected: 0,
    current_pending_orders: 0,
  });

  const fetchAnalytics = useCallback(
    async (period = activePeriod, isRefresh = false) => {
      if (!user?.id) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const baseUrl = await AsyncStorage.getItem('baseUrl');
        const url = `${baseUrl}analytics?rider_id=${user.id}&date=${period}`;
        console.log('ANALYTICS URL ==>', url);

        const response = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: 'Bearer 9H$7sT#kP&5A@N*3L6X8Y2Z1W!V0UQJRB',
          },
        });
        const result = await response.json();
        console.log('ANALYTICS RESPONSE ==>', JSON.stringify(result));

        if (result?.status && result?.data) {
          setStats({
            number_of_orders: Number(result.data.number_of_orders || 0),
            total_orders_delivered: Number(
              result.data.total_orders_delivered || 0,
            ),
            total_amount_collected: Number(
              result.data.total_amount_collected || 0,
            ),
            current_pending_orders: Number(
              result.data.current_pending_orders || 0,
            ),
          });
        }
      } catch (error) {
        console.log('Analytics fetch error:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id, activePeriod],
  );

  useEffect(() => {
    fetchAnalytics(activePeriod);
  }, [activePeriod, user?.id]);

  useFocusEffect(
    useCallback(() => {
      fetchAnalytics(activePeriod);
    }, [activePeriod, user?.id]),
  );

  const totalOrders = stats.number_of_orders;
  const deliveredOrders = stats.total_orders_delivered;
  const remainingOrders = Math.max(0, totalOrders - deliveredOrders);
  const completionPct =
    totalOrders > 0 ? Math.round((deliveredOrders / totalOrders) * 100) : 0;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchAnalytics(activePeriod, true)}
          colors={[Colors.primary]}
          tintColor={Colors.primary}
        />
      }>
      {/* ── Period selector ── */}
      <View style={styles.pillRow}>
        {PERIODS.map(p => (
          <TouchableOpacity
            key={p.key}
            activeOpacity={0.8}
            onPress={() => setActivePeriod(p.key)}
            style={[styles.pill, activePeriod === p.key && styles.pillActive]}>
            <Text
              style={[
                styles.pillText,
                activePeriod === p.key && styles.pillTextActive,
              ]}>
              {t(p.labelKey)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── Summary banner ── */}
      <View style={styles.banner}>
        <MaterialCommunityIcons
          name="chart-line"
          size={30}
          color={Colors.white}
          style={{marginBottom: 4}}
        />
        <Text style={styles.bannerTitle}>
          {t(PERIODS.find(p => p.key === activePeriod)?.labelKey || 'today')} {t('overview')}
        </Text>
        <Text style={styles.bannerSub}>{t('riderPerformanceSummary')}</Text>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <>
          {/* ── Stat cards ── */}
          <StatCard
            icon="package-variant"
            iconColor="#F7A000"
            bgColor="#FFF4E0"
            label={t('numberOfOrders')}
            value={totalOrders.toLocaleString()}
          />
          <StatCard
            icon="check-decagram"
            iconColor="#2FB071"
            bgColor="#E6F9EF"
            label={t('totalOrdersDelivered')}
            value={deliveredOrders.toLocaleString()}
          />
          <StatCard
            icon="cash-multiple"
            iconColor="#255E8C"
            bgColor="#E3EEF7"
            label={t('totalAmountCollectedCash')}
            value={`€${stats.total_amount_collected.toFixed(2)}`}
          />
          <StatCard
            icon="truck-delivery-outline"
            iconColor="#C92A2A"
            bgColor="#FDEAEA"
            label={t('currentPendingOrders')}
            value={stats.current_pending_orders.toLocaleString()}
          />

          {/* ── Completion rate bar ── */}
          <View style={styles.rateCard}>
            <View style={styles.rateHeader}>
              <Text style={styles.rateTitle}>{t('completionRate')}</Text>
              <Text style={styles.ratePct}>{completionPct}%</Text>
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, {width: `${completionPct}%`}]} />
            </View>
            <View style={styles.rateFooter}>
              <Text style={styles.rateFooterText}>
                {deliveredOrders} {t('deliveredLower')}
              </Text>
              <Text style={styles.rateFooterText}>
                {remainingOrders} {t('remainingLower')}
              </Text>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
};

export default RiderAnalytics;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F6FB',
  },
  scroll: {
    paddingHorizontal: scale(16),
    paddingBottom: verticalScale(30),
    paddingTop: verticalScale(14),
  },
  loaderWrap: {
    paddingVertical: verticalScale(40),
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Period pills ──────────────────────────────────────────────────────────
  pillRow: {
    flexDirection: 'row',
    backgroundColor: '#E8EAF0',
    borderRadius: scale(30),
    padding: scale(4),
    marginBottom: verticalScale(16),
  },
  pill: {
    flex: 1,
    paddingVertical: verticalScale(7),
    borderRadius: scale(26),
    alignItems: 'center',
  },
  pillActive: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  pillText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#888',
  },
  pillTextActive: {
    color: Colors.white,
    fontFamily: PoppinsFont.Poppins600,
  },

  // ── Banner ────────────────────────────────────────────────────────────────
  banner: {
    backgroundColor: Colors.primary,
    borderRadius: scale(16),
    paddingVertical: verticalScale(18),
    paddingHorizontal: scale(20),
    alignItems: 'center',
    marginBottom: verticalScale(18),
    shadowColor: Colors.primary,
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  bannerTitle: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(16),
    color: Colors.white,
  },
  bannerSub: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(10),
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },

  // ── Stat card ─────────────────────────────────────────────────────────────
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: scale(14),
    paddingVertical: verticalScale(14),
    paddingHorizontal: scale(14),
    marginBottom: verticalScale(12),
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  iconWrap: {
    width: scale(46),
    height: scale(46),
    borderRadius: scale(12),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: scale(14),
  },
  cardText: {
    flex: 1,
  },
  cardValue: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(18),
    color: '#1A1A2E',
  },
  cardLabel: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(10),
    color: '#888',
    marginTop: 1,
  },

  // ── Completion bar ────────────────────────────────────────────────────────
  rateCard: {
    backgroundColor: Colors.white,
    borderRadius: scale(14),
    padding: scale(16),
    marginTop: verticalScale(4),
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  rateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: verticalScale(10),
  },
  rateTitle: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(12),
    color: '#1A1A2E',
  },
  ratePct: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(14),
    color: Colors.primary,
  },
  barBg: {
    height: verticalScale(8),
    backgroundColor: '#E8EAF0',
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 99,
  },
  rateFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: verticalScale(6),
  },
  rateFooterText: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#888',
  },
});
