import React, {useCallback, useRef, useState} from 'react';
import {
  StyleSheet,
  View,
  PermissionsAndroid,
  Platform,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import {Camera} from 'react-native-camera-kit';
import {Colors} from '../../../important/Colors';
import {moderateScale, scale, verticalScale} from 'react-native-size-matters';
import {useDispatch, useSelector} from 'react-redux';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useFocusEffect} from '@react-navigation/native';
import Body from '../../Components/body/Body';
import TextHeader from '../../Components/headers/TextHeader';
import {PoppinsFont} from '../../Constants/fonts';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Toast from 'react-native-simple-toast';
import {getRiderOrders} from '../../Redux/Reducers/Actions';
import RiderAnalytics from './RiderAnalytics';

// ─── Tab constants ────────────────────────────────────────────────────────────
const TABS = [
  {key: 'analytics', label: 'Analytics', icon: 'chart-bar'},
  {key: 'scanner', label: 'Scanner', icon: 'qrcode-scan'},
];

const RiderDashBoard = ({navigation}) => {
  const dispatch = useDispatch();
  const user = useSelector(state => state.auth?.userDetails);

  // Default tab is Analytics
  const [activeTab, setActiveTab] = useState('analytics');
  const [scanEnabled, setScanEnabled] = useState(false);
  const [data, setData] = useState(false);
  const [scannedOrders, setScannedOrders] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const scanCooldownRef = useRef(null);

  const requestCameraPermission = async () => {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
        {
          title: 'Camera Permission',
          message: 'App needs camera access to scan QR codes.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  };

  useFocusEffect(
    useCallback(() => {
      navigation.getParent()?.setOptions({
        tabBarStyle: {display: 'flex', backgroundColor: Colors.primary},
        swipeEnabled: true,
      });

      if (activeTab === 'scanner') {
        setScanEnabled(true);
      }

      return () => {
        setScanEnabled(false);
        if (scanCooldownRef.current) {
          clearTimeout(scanCooldownRef.current);
        }
      };
    }, [activeTab, navigation]),
  );

  // Enable camera only when scanner tab is active
  const handleTabPress = async tab => {
    setActiveTab(tab);
    if (tab === 'scanner') {
      const hasPermission = await requestCameraPermission();
      if (hasPermission) {
        setData(true);
        setScanEnabled(true);
      } else {
        alert('Camera permission denied');
      }
    } else {
      setScanEnabled(false);
      setData(false);
    }
  };

  const handleScanCode = event => {
    if (!scanEnabled || submitting) {
      return;
    }
    // Extract codeStringValue BEFORE any async/state work
    const rawCode = event?.nativeEvent?.codeStringValue;
    const scannedCode = rawCode ? String(rawCode).trim() : '';
    if (!scannedCode) {
      return;
    }

    setScanEnabled(false);
    const parsedId = /^\d+$/.test(scannedCode)
      ? Number(scannedCode)
      : scannedCode;

    setScannedOrders(prev => {
      if (prev.includes(parsedId)) {
        Toast.show(`Order #${parsedId} already scanned`, Toast.SHORT);
        return prev;
      }
      Toast.show(
        `Order #${parsedId} added (${prev.length + 1})`,
        Toast.SHORT,
      );
      return [...prev, parsedId];
    });

    if (scanCooldownRef.current) {
      clearTimeout(scanCooldownRef.current);
    }
    scanCooldownRef.current = setTimeout(() => {
      setScanEnabled(true);
    }, 1200);
  };

  const removeScannedOrder = orderId => {
    setScannedOrders(prev => prev.filter(id => id !== orderId));
  };

  const submitScannedOrders = async () => {
    if (scannedOrders.length === 0 || submitting) {
      return;
    }

    setSubmitting(true);
    setScanEnabled(false);
    try {
      const myHeaders = new Headers();
      myHeaders.append(
        'Authorization',
        'Bearer 9H$7sT#kP&5A@N*3L6X8Y2Z1W!V0UQJRB',
      );

      const formdata = new FormData();
      formdata.append('order_ids', JSON.stringify(scannedOrders));

      const requestOptions = {
        method: 'POST',
        headers: myHeaders,
        body: formdata,
        redirect: 'follow',
      };

      const baseUrl = await AsyncStorage.getItem('baseUrl');
      const url = `${baseUrl}store-rider-order/${user.id}`;
      console.log('Submitting rider orders:', url, JSON.stringify(scannedOrders));

      const response = await fetch(url, requestOptions);
      const responseData = await response.json();

      if (responseData?.error || !response.ok) {
        const errObj = responseData?.error;
        const failedOrders = Array.isArray(errObj?.failed_orders)
          ? errObj.failed_orders
          : [];
        const failedReasons = failedOrders
          .map(
            f =>
              f?.reason ||
              (f?.order_id
                ? `Order #${f.order_id} could not be added (${f?.status || 'invalid status'})`
                : null),
          )
          .filter(Boolean);

        const errMsg =
          failedReasons.length > 0
            ? failedReasons.join('\n\n')
            : typeof errObj === 'string'
              ? errObj
              : errObj?.message ||
                responseData?.message ||
                'Failed to assign orders';

        if (failedOrders.length > 0) {
          const failedIds = new Set(
            failedOrders.map(f => String(f.order_id)),
          );
          setScannedOrders(prev =>
            prev.filter(id => !failedIds.has(String(id))),
          );
        }

        Alert.alert('Order Could Not Be Added', errMsg);
        console.log('store-rider-order error:', responseData);
      } else {
        const successMsg =
          responseData?.success?.message ||
          'Rider assigned and order status updated to Shipped successfully';
        Toast.show(successMsg, Toast.LONG);
        setScannedOrders([]);
        dispatch(getRiderOrders('shipped', user?.id, () => {}));
        navigation.navigate('All RiderDeliver');
      }
    } catch (error) {
      alert(error?.message || String(error));
    } finally {
      setSubmitting(false);
      if (activeTab === 'scanner') {
        setScanEnabled(true);
      }
    }
  };

  return (
    <Body>
      <TextHeader title={'Dashboard'} />

      {/* ── Top Tab Bar ── */}
      <View style={styles.tabBar}>
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab.key}
            activeOpacity={0.8}
            onPress={() => handleTabPress(tab.key)}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}>
            <MaterialCommunityIcons
              name={tab.icon}
              size={scale(18)}
              color={activeTab === tab.key ? Colors.primary : '#888'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === tab.key && styles.tabTextActive,
              ]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
        {/* Active indicator bar */}
        <View
          style={[
            styles.indicator,
            {left: activeTab === 'analytics' ? '0%' : '50%'},
          ]}
        />
      </View>

      {/* ── Tab Content ── */}
      {activeTab === 'analytics' ? (
        <RiderAnalytics />
      ) : (
        <View style={styles.scannerContainer}>
          <View style={styles.scannerBox}>
            {scanEnabled && (
              <Camera
                scanBarcode={true}
                allowCaptureRetake={false}
                onReadCode={handleScanCode}
                showFrame={true}
                frameColor={Colors.primaryOrg}
                laserColor="#2FB071"
                style={styles.camera}
              />
            )}
          </View>
          <Text style={styles.scanHint}>
            Point camera at QR codes to scan multiple orders
          </Text>

          {/* ── Scanned Orders List & Submit ── */}
          <View style={styles.scannedSection}>
            <View style={styles.scannedHeader}>
              <Text style={styles.scannedTitle}>
                Scanned Orders ({scannedOrders.length})
              </Text>
              {scannedOrders.length > 0 && (
                <TouchableOpacity
                  onPress={() => setScannedOrders([])}
                  disabled={submitting}>
                  <Text style={styles.clearText}>Clear All</Text>
                </TouchableOpacity>
              )}
            </View>

            {scannedOrders.length > 0 ? (
              <ScrollView
                style={styles.chipsScroll}
                contentContainerStyle={styles.chipsContainer}
                showsVerticalScrollIndicator={false}>
                {scannedOrders.map(id => (
                  <View key={String(id)} style={styles.orderChip}>
                    <MaterialCommunityIcons
                      name="package-variant-closed"
                      size={scale(14)}
                      color={Colors.primary}
                    />
                    <Text style={styles.orderChipText}>Order #{id}</Text>
                    <TouchableOpacity
                      onPress={() => removeScannedOrder(id)}
                      disabled={submitting}
                      hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                      <MaterialCommunityIcons
                        name="close-circle"
                        size={scale(16)}
                        color="#D32F2F"
                      />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.emptyScannedText}>
                No orders scanned yet. Scan one or more orders to collect them.
              </Text>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={submitScannedOrders}
              disabled={scannedOrders.length === 0 || submitting}
              style={[
                styles.submitBtn,
                (scannedOrders.length === 0 || submitting) &&
                  styles.submitBtnDisabled,
              ]}>
              {submitting ? (
                <ActivityIndicator color={Colors.white} size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="motorbike"
                    size={scale(18)}
                    color={Colors.white}
                  />
                  <Text style={styles.submitBtnText}>
                    Start Delivery ({scannedOrders.length})
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── API Loading Overlay ── */}
      <Modal transparent visible={submitting} animationType="fade">
        <View style={styles.loaderOverlay}>
          <View style={styles.loaderCard}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loaderText}>Updating order status...</Text>
          </View>
        </View>
      </Modal>
    </Body>
  );
};

const styles = StyleSheet.create({
  // ── Tab bar ───────────────────────────────────────────────────────────────
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#EDEDED',
    position: 'relative',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(6),
    paddingVertical: verticalScale(10),
  },
  tabActive: {},
  tabText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#888',
  },
  tabTextActive: {
    color: Colors.primary,
    fontFamily: PoppinsFont.Poppins600,
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    width: '50%',
    height: 2.5,
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },

  // ── Scanner ───────────────────────────────────────────────────────────────
  scannerContainer: {
    flex: 1,
    backgroundColor: '#F4F6FB',
    alignItems: 'center',
    paddingTop: verticalScale(18),
    paddingHorizontal: scale(16),
    paddingBottom: verticalScale(14),
  },
  scannerBox: {
    width: scale(200),
    height: scale(200),
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderRadius: scale(16),
    backgroundColor: '#000',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 8,
  },
  camera: {
    width: scale(200),
    height: scale(200),
  },
  scanHint: {
    marginTop: verticalScale(12),
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(11),
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: scale(20),
  },
  scannedSection: {
    flex: 1,
    width: '100%',
    marginTop: verticalScale(14),
    backgroundColor: Colors.white,
    borderRadius: scale(14),
    padding: scale(12),
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  scannedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: verticalScale(8),
  },
  scannedTitle: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(13),
    color: '#222',
  },
  clearText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#D32F2F',
  },
  chipsScroll: {
    flex: 1,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(8),
    paddingBottom: verticalScale(8),
  },
  orderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    backgroundColor: '#F0F7FF',
    borderWidth: 1,
    borderColor: '#CBE2FF',
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(6),
    borderRadius: scale(20),
  },
  orderChipText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(12),
    color: '#1A1A1A',
  },
  emptyScannedText: {
    flex: 1,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(11),
    color: '#999',
    marginTop: verticalScale(16),
  },
  submitBtn: {
    marginTop: verticalScale(10),
    backgroundColor: Colors.primary,
    borderRadius: scale(10),
    paddingVertical: verticalScale(12),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: scale(8),
  },
  submitBtnDisabled: {
    backgroundColor: '#BDBDBD',
  },
  submitBtnText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(13),
    color: Colors.white,
  },
  loaderOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loaderCard: {
    backgroundColor: Colors.white,
    paddingHorizontal: scale(24),
    paddingVertical: verticalScale(20),
    borderRadius: scale(14),
    alignItems: 'center',
    gap: verticalScale(10),
    elevation: 6,
  },
  loaderText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(13),
    color: '#222',
  },
});

export default RiderDashBoard;
