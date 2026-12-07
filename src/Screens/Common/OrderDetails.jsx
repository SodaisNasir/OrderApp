import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ScrollView,
  Alert,
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Linking,
} from 'react-native';
import { Colors } from '../../../important/Colors';
import { moderateScale, scale, verticalScale } from 'react-native-size-matters';
import CustomButton from '../../Components/CustomButton';
import TimeModal from '../../Components/TimeModal';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import DefaultImg from '../../assets/tab/deal.jpg';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNPrint from 'react-native-print';
import { QRCodeUrl, apiUrl, imageUrl } from '../../../important/Urls';
import { changeOrderStatus, getPDFData, orderDelivrdAPI, updateOrderStatus } from '../../Redux/Reducers/Actions';
import OrderStatusModal from '../../Components/OrderStatusModal';
import { useDispatch } from 'react-redux';
import ThermalPrinter from 'react-native-thermal-printer';
// import { BluetoothStateManager } from "react-native-bluetooth-state-manager";
import { PoppinsFont } from '../../Constants/fonts';
import Toast from 'react-native-simple-toast';
import RNBluetoothClassic from 'react-native-bluetooth-classic';
import BluetoothModal from '../../Components/Modal/BluetoothModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MapWebViewModal, { buildGoogleMapsDestination } from '../../Components/MapWebViewModal';
import { useLanguage } from '../../Localization/LanguageContext';

const OrderDetailsScreen = ({ navigation, route }) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [loading2, setLoading2] = useState(false);
  const [time, setTime] = useState(30);
  const [devices, setDevices] = useState([]);
  const [selectedMac, setSelectedMac] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [mapModal, setMapModal] = useState({
    visible: false,
    url: '',
    address: '',
  });
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const order = route.params.order;
  const accountType = route.params.type;
  const [pdfData, setpdfData] = useState(null);
  const navigationRoute = useNavigation()

  // console.log('order', JSON.stringify(order));

  useEffect(() => {
    if (Platform.OS === 'android') {
      PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      ]);
    }
  }, [])


  useFocusEffect(
    useCallback(() => {
      console.log('ORDER DETAILS FULL ==>', JSON.stringify(order, null, 2));
      console.log('ORDER PRODUCTS ==>', JSON.stringify(order?.order_details?.product, null, 2));
      console.log('ORDER DEALS ==>', JSON.stringify(order?.order_details?.deals, null, 2));
      navigation
        .getParent()
        ?.setOptions({ tabBarStyle: { display: 'none' }, swipeEnabled: false });
      getPDFData(setpdfData, order?.id);

      fetchDevices();
    }, []),
  );

  const fetchDevices = async () => {
    try {
      const list = await ThermalPrinter.getBluetoothDeviceList();
      console.log('Devices:', list);
      setDevices(list);
      if (list.length > 0) {
        console.log('first');
        // setSelectedMac(list[0].macAddress);
      }
    } catch (err) {
      console.log('Error getting devices', err);
    }
  };
  const dispatch = useDispatch();

  const onConfirm = async (elmnt) => {
    if (elmnt == 'canceled') {
      navigation.goBack()
      return;
    }
    const status =
      order.status == 'neworder' && elmnt == 'canceled'
        ? 'canceled'
        : order.status == 'neworder'
          ? 'pending'
          : 'delivered';
    try {
      // const connectedPrinter = await BluetoothStateManager.getState();

      // if (connectedPrinter == 'PoweredOff') {
      //   Toast.show('Bluetooth is currently disabled', Toast.SHORT);
      //   await BluetoothStateManager.requestToEnable();
      //   return;
      // }

      // //   const deviceList = await ThermalPrinter.getBluetoothDeviceList();
      // // setDevices(deviceList); // optional: update state for UI

      // if (!devices || devices.length === 0) {
      //   Toast.show('No paired Bluetooth printer found. Please pair one.', Toast.SHORT);
      //   await BluetoothStateManager.openSettings();
      //   return;
      // }

      // if (devices.length > 1) {
      //   Toast.show('Multiple Bluetooth devices found. Please unpair others to avoid conflict.', Toast.LONG);
      //   await BluetoothStateManager.openSettings();
      //   return;
      // }
      const connectedPrinter = await RNBluetoothClassic.isBluetoothEnabled();

      if (!connectedPrinter) {
        Toast.show('Bluetooth is currently disabled', Toast.SHORT);
        await RNBluetoothClassic.requestBluetoothEnabled();
        return false;
      }

      const bondedDevices = await RNBluetoothClassic.getBondedDevices();

      if (!bondedDevices || bondedDevices?.length === 0) {
        Toast.show('No paired Bluetooth printer found. Please pair one.', Toast.SHORT);

        if (Platform.OS === 'android') {
          RNBluetoothClassic.openBluetoothSettings()
        } else {
          RNBluetoothClassic.openBluetoothSettings()
        }

        return false;
      }
      const SelectedPrinter = await AsyncStorage.getItem('selectedPrinterMac')
      console.log('SelectedPrinter', SelectedPrinter)
      if (!SelectedPrinter) {
        Toast.show(
          'Please Select Printer',
          Toast.LONG
        );
        setModalVisible(true)
        // if (Platform.OS === 'android') {
        //  RNBluetoothClassic.openBluetoothSettings()
        // } else {
        //    RNBluetoothClassic.openBluetoothSettings()
        // }

        return false;
      }


      const selectedPrinter = devices[0];

      // Optional: You may validate the printer name prefix
      // if (!selectedPrinter.deviceName?.toLowerCase().includes('mtp') && !selectedPrinter.deviceName?.toLowerCase().includes('printer')) {
      //   Toast.show('Paired device is not recognized as a printer.', Toast.SHORT);
      //   return;
      // }

      // Set selected MAC address and proceed with print
      // setSelectedMac(selectedPrinter.macAddress);

    } catch (error) {
      console.log('Bluetooth error:', error);
      Toast.show('Bluetooth error. Make sure a printer is paired and connected.', Toast.LONG);
      return;
    }
    if (elmnt === 'neworder') {
      dispatch(updateOrderStatus(status, order.id, printReceipt, setLoading));
    } else {
      dispatch(updateOrderStatus(status, order.id, printReceipt, setLoading2));
    }
    navigationRoute.goBack();
  };

  const incrtement = () => {
    setTime(prev => prev + 10);
  };
  const decrement = () => {
    if (time > 0) {
      setTime(prev => prev - 10);
    }
  };

  const handleRiderConfirm = (status) => {
    dispatch(orderDelivrdAPI(status, order.id, printReceipt, setLoading2, navigation));
  }

  const handleKitchenConfirm = (status) => {
    dispatch(orderDelivrdAPI(status, order.id, printReceipt, setLoading2, navigation));
  }



  //   const allExtraPrice = order.order_details?.product?.reduce((total, elem) => {
  //   const addons = JSON.parse(elem.addons || '[]');
  //   const types = JSON.parse(elem.types || '[]');
  //   const dressing = JSON.parse(elem.dressing || '[]');

  //   const addonTotal = addons.reduce((sum, a) => sum + parseFloat(a.as_price || 0), 0);
  //   const typeTotal = types.reduce((sum, t) => sum + parseFloat(t.price || 0), 0);
  //   const dressingTotal = dressing.reduce((sum, d) => sum + parseFloat(d.price || 0), 0);

  //   return total + addonTotal + typeTotal + dressingTotal;
  // }, 0);


  // console.log('allExtraPrice', allExtraPrice)

  const printReceipt = async (qr_codee) => {
    const items = order.order_details?.product?.map(product => ({
      qty: product.qty,
      name: product.product_details?.name || 'Unnamed',
      price: (() => {
        const basePrice = parseFloat(product.price);
        const addons = JSON.parse(product.addons || '[]');
        const types = JSON.parse(product.types || '[]');
        const dressing = JSON.parse(product.dressing || '[]');

        const addonTotal = addons.reduce((sum, a) => sum + parseFloat(a.as_price || 0), 0);
        const typeTotal = types.reduce((sum, t) => sum + parseFloat(t.price || 0), 0);
        const dressingTotal = dressing.reduce((sum, d) => sum + parseFloat(d.price || 0), 0);

        return basePrice + addonTotal + typeTotal + dressingTotal;
      })(),

    }));

    const sub_total = items.reduce((acc, item) => acc + item.price * parseInt(item.qty), 0);
    const dealTotal = order?.order_details?.deals?.reduce((sum, deal) => {
      return sum + parseFloat(deal.deal_details?.deal_price || 0);
    }, 0);

    const combinedSubtotal = sub_total + dealTotal;

    const addonData = order.order_details?.product?.map((elem, index) => {
      const basePrice = parseFloat(elem.price);
      const qty = parseInt(elem.qty);

      const addons = JSON.parse(elem.addons || '[]');
      const types = JSON.parse(elem.types || '[]');
      const dressing = JSON.parse(elem.dressing || '[]');


      return {
        addons: addons.map(a => ({
          title: a.ao_title,
          name: a.as_name,
          price: parseFloat(a.as_price),
          quantity: a.quantity
        })),
        types: types.map(t => ({
          name: t.ts_name,
          price: parseFloat(t.price),
        })),
        dressing: dressing.map(d => ({
          name: d.dressing_name,
          price: parseFloat(d.price || 0),
        })),
      };
    });

    const AuthDetails = await AsyncStorage.getItem('AuthDetails');
    const Data = AuthDetails ? JSON.parse(AuthDetails) : {};

    // Customer Info (Handling both Registered & Guest users)
    const customerName =
      order?.userDetails?.name ||
      order?.Shipping_address ||
      order?.customer_name ||
      order?.name ||
      order?.user_name ||
      'Guest';

    const customerPhone =
      order?.userDetails?.phone ||
      order?.phone ||
      order?.user_phone ||
      order?.contact ||
      order?.shipping_phone ||
      '';

    let addressParts = [];
    if (order?.Shipping_address_2) {
      addressParts.push(order.Shipping_address_2);
    }
    const cityPostal = [order?.Shipping_postal_code, order?.Shipping_city].filter(Boolean).join(' - ');
    if (cityPostal) {
      addressParts.push(cityPostal);
    }
    const formattedAddress = addressParts.join(' ') || order?.Shipping_address_2 || order?.Shipping_city || 'N/A';

    const ringerName = order?.Shipping_area || '';
    const orderType = order?.order_type === 'pickup' ? 'Pickup' : 'Delivery';
    const deliveryTime = order?.delivery_time || order?.order_time || order?.delivery_date || '';
    const orderTypeStr = deliveryTime ? `${orderType} @ ${deliveryTime}` : orderType;

    const paymentMethod =
      order?.payment_type?.toLowerCase() === 'cash'
        ? 'Cash'
        : order?.payment_type
          ? order.payment_type.charAt(0).toUpperCase() + order.payment_type.slice(1)
          : 'Cash';

    // Amounts & Breakdown
    const delivery = parseFloat(order?.Shipping_Cost || 0);
    const discount = parseFloat(order?.total_discount || 0);
    const total = parseFloat(order?.order_total_price || 0);
    const tax7 = parseFloat(order?.total_netto_tax || 0);
    const tax19 = parseFloat(order?.total_metto_tax || 0);
    const actualPrice = combinedSubtotal > 0 ? combinedSubtotal : Math.max(0, total - delivery + discount);

    const shopName = Data?.name || Data?.url || 'Foodola';
    const shopAddress = Data?.address || '';
    const shopPhone = Data?.phone || '';

    let receiptText = '';
    receiptText += `[C]<b><font size='tall'>${shopName}</font></b>\n`;
    if (shopAddress) {
      receiptText += `[C]${shopAddress}\n`;
    }
    if (shopPhone) {
      receiptText += `[C]Tel: ${shopPhone}\n`;
    }
    receiptText += `[C]<b>Order#: ${order?.id}</b>\n`;
    receiptText += '------------------------------------------------\n';
    if (order?.created_at) {
      receiptText += `[C]${order.created_at}\n`;
    }
    if (customerPhone) {
      receiptText += `[C]<b>${customerPhone}</b>\n`;
    }
    if (customerName) {
      receiptText += `[C]<b>${customerName}</b>\n`;
    }
    if (formattedAddress) {
      receiptText += `[C]Address: ${formattedAddress}\n`;
    }
    if (ringerName) {
      receiptText += `[C]Ringer name: ${ringerName}\n`;
    }
    receiptText += `[C]Order type: ${orderTypeStr}\n`;
    receiptText += `[C]Payment method: ${paymentMethod}\n`;
    receiptText += '------------------------------------------------\n';

    receiptText += `[C]<b><font size='normal'>Order details</font></b>\n`;
    receiptText += '------------------------------------------------\n';
    receiptText += `<b>CROWD  ARTICLE                                 PRICE</b>\n`;
    receiptText += '------------------------------------------------\n';

    items.forEach((item, idx) => {
      const maxChars = 30;
      let name = item.name;
      let firstLine = name.substring(0, maxChars);
      let secondLine = name.substring(maxChars);

      receiptText += `[L]<b>x${item.qty}    ${firstLine}[R]€${item.price.toFixed(2)}</b>\n`;
      if (secondLine.length > 0) {
        receiptText += `[L]        ${secondLine}\n`;
      }
      receiptText += '[L]\n';

      addonData[idx]?.addons?.forEach(addon => {
        receiptText += `[L]        <b>+ x${addon.quantity} ${addon.name}</b>\n`;
        receiptText += '[L]\n';
      });

      addonData[idx]?.types?.forEach(type => {
        if (type.name) receiptText += `[L]        <b>+ ${type.name}</b>\n`;
        receiptText += '[L]\n';
      });

      addonData[idx]?.dressing?.forEach(d => {
        if (d.name) receiptText += `[L]        <b>+ ${d.name}</b>\n`;
        receiptText += '[L]\n';
      });

      receiptText += '------------------------------------------------\n';
    });

    if (order?.order_details?.deals?.length) {
      order?.order_details?.deals.forEach((deal, dealIndex) => {
        const dealInfo = deal.deal_details;
        const dealProducts = deal.deal_product;

        receiptText += `[L]<b>${dealInfo.deal_name}[R]€${parseFloat(
          dealInfo.deal_price || 0,
        ).toFixed(2)}</b>\n`;
        receiptText += '[L]\n';

        dealProducts?.forEach((product, productIndex) => {
          receiptText += `[L]<b>  ${product.product_name}</b>\n`;
          receiptText += '[L]\n';

          if (product.addons?.length) {
            product.addons.forEach(addon => {
              receiptText += `[L]        <b>+ x${addon.quantity} ${addon.as_name}</b>\n`;
              receiptText += '[L]\n';
            });
          }

          const types = JSON.parse(product.types || '[]');
          if (types.length) {
            types.forEach(t => {
              receiptText += `[L]        <b>+ ${t.ts_name}</b>\n`;
              receiptText += '[L]\n';
            });
          }

          const dressing = JSON.parse(product.dressing || '[]');
          if (dressing.length) {
            dressing.forEach(d => {
              receiptText += `[L]        <b>+ ${d.dressing_name}</b>\n`;
              receiptText += '[L]\n';
            });
          }

          receiptText += '[L]\n';
        });

        receiptText += '------------------------------------------------\n';
      });
    }

    receiptText += `[L]<b>Actual price:</b>[R]<b>€${actualPrice.toFixed(2)}</b>\n`;
    receiptText += `[L]<b>Discount:</b>[R]<b>${discount > 0 ? `-${discount.toFixed(2)} €` : `€0.00`}</b>\n`;
    receiptText += `[L]<b>Delivery:</b>[R]<b>€${delivery.toFixed(2)}</b>\n`;
    receiptText += `[L]<b>VAT (7%):</b>[R]<b>€${tax7.toFixed(2)}</b>\n`;
    receiptText += `[L]<b>VAT (19%):</b>[R]<b>€${tax19.toFixed(2)}</b>\n`;
    receiptText += '------------------------------------------------\n';
    receiptText += `[L]<b><font size='tall'>In total:</font></b>[R]<b><font size='tall'>€${total.toFixed(2)}</font></b>\n`;
    receiptText += '================================================\n\n';
    receiptText += `[C]<b><font size='normal'>Thank you for your purchase!</font></b>\n\n`;
    receiptText += `[C]<qrcode size='70'>${order?.id}</qrcode>\n\n\n`;

    console.log('=== RECEIPT PREVIEW ===\n', receiptText);

    try {
      const printerMac =
        selectedMac?.address ||
        selectedMac ||
        (await AsyncStorage.getItem('selectedPrinterMac'));

      const result = await ThermalPrinter.printBluetooth({
        payload: receiptText,
        macAddress: printerMac,
        printerWidthMM: 80,
        printerNbrCharactersPerLine: 48,
        autoCut: true,
      });
      Toast.show('Your order has been printed successfully.', Toast.SHORT);
      setLoading(false);
      setLoading2(false);
    } catch (err) {
      setLoading(false);
      setLoading2(false);
      console.log('Failed to print:', err);
    }
  };

  const openInGoogleMaps = () => {
    const dest = buildGoogleMapsDestination(order);
    if (!dest) {
      return;
    }

    setMapModal({
      visible: true,
      url: dest.url,
      address: dest.fullAddress,
    });
  };


  const safeParseArray = val => {
    if (!val) return [];
    let current = val;
    for (let i = 0; i < 2; i++) {
      if (typeof current === 'string') {
        const trimmed = current.trim();
        if (!trimmed || trimmed === 'null' || trimmed === 'undefined') {
          return [];
        }
        try {
          current = JSON.parse(trimmed);
        } catch (e) {
          return [];
        }
      }
    }
    if (Array.isArray(current)) return current;
    if (current && typeof current === 'object') {
      const singleObjectKeys = [
        'deal_details',
        'deal_product',
        'deal_products',
        'deal_name',
        'product_details',
        'product_name',
        'as_name',
        'ts_name',
        'dressing_name',
        'id',
      ];
      if (singleObjectKeys.some(k => k in current)) {
        return [current];
      }
      const vals = Object.values(current);
      if (vals.length > 0 && typeof vals[0] === 'object') {
        return vals;
      }
      return [current];
    }
    return [];
  };

  const statusColor =
    order?.status === 'neworder'
      ? '#64748B'
      : order?.status === 'pending'
      ? Colors.primaryOrg
      : order?.status === 'shipped'
      ? '#255E8C'
      : Colors.lightprimary;

  const customerName =
    order?.userDetails?.name ||
    order?.user_name ||
    order?.Shipping_address ||
    order?.customer_name ||
    order?.name ||
    'Guest';

  const customerPhone =
    order?.userDetails?.phone ||
    order?.user_phone ||
    order?.phone ||
    order?.contact ||
    order?.shipping_phone ||
    '';

  const isPickup = order?.order_type?.toLowerCase() === 'pickup';
  const isPaid = order?.payment_status?.toLowerCase() === 'paid';
  const products = safeParseArray(order?.order_details?.product);
  const deals = safeParseArray(
    order?.order_details?.deals || order?.order_details?.deal,
  );

  const renderExtras = (addonsRaw, typesRaw, dressingRaw, compact = false) => {
    const addons = safeParseArray(addonsRaw);
    const types = safeParseArray(typesRaw);
    const dressings = safeParseArray(dressingRaw);

    if (!addons.length && !types.length && !dressings.length) return null;

    return (
      <View style={[styles.extrasBox, compact && { marginLeft: 0 }]}>
        {types.map((t, idx) => (
          <View key={`type-${idx}`} style={styles.extraRow}>
            <Text style={styles.extraTag}>Type</Text>
            <Text style={styles.extraName} numberOfLines={2}>
              {t?.ts_name || t?.type_name || t?.name || t?.title || ''}
            </Text>
            {Number(t?.price || 0) > 0 && (
              <Text style={styles.extraPrice}>
                +€{Number(t.price).toFixed(2)}
              </Text>
            )}
          </View>
        ))}

        {dressings.map((d, idx) => (
          <View key={`dress-${idx}`} style={styles.extraRow}>
            <Text style={styles.extraTag}>Dressing</Text>
            <Text style={styles.extraName} numberOfLines={2}>
              {d?.dressing_name || d?.name || d?.title || ''}
            </Text>
            {Number(d?.price || 0) > 0 && (
              <Text style={styles.extraPrice}>
                +€{Number(d.price).toFixed(2)}
              </Text>
            )}
          </View>
        ))}

        {addons.map((a, idx) => (
          <View key={`addon-${idx}`} style={styles.extraRow}>
            <Text style={styles.extraTag}>Addon</Text>
            <Text style={styles.extraName} numberOfLines={2}>
              {a?.quantity ? `x${a.quantity} ` : ''}
              {a?.as_name || a?.addon_name || a?.name || a?.title || ''}
            </Text>
            {Number(a?.as_price || a?.price || 0) > 0 && (
              <Text style={styles.extraPrice}>
                +€{Number(a.as_price || a.price).toFixed(2)}
              </Text>
            )}
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={styles.screenRoot}>
      {/* ── Top Header ── */}
      <View style={[styles.header, { backgroundColor: statusColor }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}>
          <Ionicons name="arrow-back-outline" size={24} color="white" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Order #{order?.id}</Text>
          {!!order?.created_at && (
            <Text style={styles.headerSub}>{order.created_at}</Text>
          )}
        </View>
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>
            {(order?.status || '').toUpperCase()}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* ── Badges Row: Order Type, Payment Type, Payment Status, Schedule ── */}
        <View style={styles.badgeGrid}>
          <View style={styles.infoBadge}>
            <MaterialCommunityIcons
              name={isPickup ? 'store-outline' : 'moped-outline'}
              size={scale(16)}
              color={Colors.primary}
            />
            <View style={{ marginLeft: scale(6), flex: 1 }}>
              <Text style={styles.badgeLabel}>Order Type</Text>
              <Text style={styles.badgeValue}>
                {(order?.order_type || 'delivery').toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.infoBadge}>
            <MaterialCommunityIcons
              name={
                order?.payment_type?.toLowerCase() === 'cash'
                  ? 'cash'
                  : 'credit-card-outline'
              }
              size={scale(16)}
              color="#255E8C"
            />
            <View style={{ marginLeft: scale(6), flex: 1 }}>
              <Text style={styles.badgeLabel}>Payment</Text>
              <Text style={styles.badgeValue}>
                {(order?.payment_type || 'cash').toUpperCase()}
              </Text>
            </View>
            <View
              style={[
                styles.paidBadge,
                { backgroundColor: isPaid ? '#DCFCE7' : '#FEE2E2' },
              ]}>
              <Text
                style={[
                  styles.paidBadgeText,
                  { color: isPaid ? '#15803D' : '#B91C1C' },
                ]}>
                {(order?.payment_status || 'unpaid').toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {(order?.ordersheduletype || order?.sheduletime || order?.platform) && (
          <View style={styles.metaStrip}>
            {!!order?.ordersheduletype && (
              <View style={styles.metaItem}>
                <Ionicons
                  name="time-outline"
                  size={scale(13)}
                  color={Colors.primary}
                />
                <Text style={styles.metaText}>
                  {order.ordersheduletype === 'orderlater'
                    ? `Scheduled: ${order?.sheduletime || ''}`
                    : 'Order Now'}
                </Text>
              </View>
            )}
            {!!order?.platform && (
              <View style={styles.metaItem}>
                <Ionicons
                  name="globe-outline"
                  size={scale(13)}
                  color={Colors.textBlue}
                />
                <Text style={styles.metaText}>
                  {order.platform.toUpperCase()}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ── Destination & Customer Card ── */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Ionicons
              name={isPickup ? 'person-outline' : 'location-outline'}
              size={scale(16)}
              color={Colors.primary}
            />
            <Text style={styles.sectionTitle}>
              {isPickup ? t('customerDetails') : t('deliveryDestination')}
            </Text>
            {!!customerPhone && (
              <TouchableOpacity
                onPress={() =>
                  Linking.openURL(
                    `tel:${String(customerPhone).trim().replace(/\s+/g, '')}`,
                  )
                }
                style={[styles.mapChip, { backgroundColor: '#16A34A', marginRight: !isPickup ? scale(6) : 0 }]}>
                <Ionicons name="call-outline" size={scale(12)} color="#fff" />
                <Text style={styles.mapChipText}>{t('call')}</Text>
              </TouchableOpacity>
            )}
            {!isPickup && (
              <TouchableOpacity
                onPress={openInGoogleMaps}
                style={styles.mapChip}>
                <Ionicons name="navigate-outline" size={scale(12)} color="#fff" />
                <Text style={styles.mapChipText}>{t('map')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailKey}>{t('customer')}</Text>
            <Text style={styles.detailVal}>{customerName}</Text>
          </View>

          {!!customerPhone && (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${customerPhone}`)}
              style={styles.detailRow}>
              <Text style={styles.detailKey}>{t('phone')}</Text>
              <Text style={[styles.detailVal, { color: Colors.textBlue }]}>
                {customerPhone}
              </Text>
            </TouchableOpacity>
          )}

          {!!order?.user_email && (
            <View style={styles.detailRow}>
              <Text style={styles.detailKey}>{t('email')}</Text>
              <Text style={styles.detailVal}>{order.user_email}</Text>
            </View>
          )}

          {!isPickup && (
            <>
              {!!order?.Shipping_address_2 && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>{t('street')}</Text>
                  <Text style={styles.detailVal}>
                    {order.Shipping_address_2}
                  </Text>
                </View>
              )}
              {!!order?.Shipping_city && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>{t('houseCity')}</Text>
                  <Text style={styles.detailVal}>{order.Shipping_city}</Text>
                </View>
              )}
              {!!order?.Shipping_postal_code && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>{t('postalArea')}</Text>
                  <Text style={styles.detailVal}>
                    {order.Shipping_postal_code}
                  </Text>
                </View>
              )}
              {!!order?.Shipping_area && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>{t('doorBell')}</Text>
                  <Text style={styles.detailVal}>{order.Shipping_area}</Text>
                </View>
              )}
              {!!order?.Shipping_state && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailKey}>{t('addressInfo')}</Text>
                  <Text style={styles.detailVal}>{order.Shipping_state}</Text>
                </View>
              )}
            </>
          )}

          {!!order?.addtional_notes && (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Order Note:</Text>
              <Text style={styles.notesText}>{order.addtional_notes}</Text>
            </View>
          )}
        </View>

        {/* ── Products Section ── */}
        {products.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="food-outline"
                size={scale(16)}
                color={Colors.primary}
              />
              <Text style={styles.sectionTitle}>
                Items ({products.length})
              </Text>
            </View>

            {products.map((item, idx) => {
              const addons = safeParseArray(item.addons);
              const types = safeParseArray(item.types);
              const dressings = safeParseArray(item.dressing);

              const addonTotal = addons.reduce(
                (sum, a) =>
                  sum +
                  parseFloat(a.as_price || a.price || 0) *
                    parseInt(a.quantity || 1, 10),
                0,
              );
              const typeTotal = types.reduce(
                (sum, t) => sum + parseFloat(t.price || 0),
                0,
              );
              const dressingTotal = dressings.reduce(
                (sum, d) => sum + parseFloat(d.price || 0),
                0,
              );
              const unitPrice =
                parseFloat(item.price || 0) +
                addonTotal +
                typeTotal +
                dressingTotal;
              const qty = parseInt(item.qty || 1, 10);
              const itemImg = item?.product_details?.img;
              const itemName =
                item?.product_details?.name || item?.product_name || 'Item';

              return (
                <View
                  key={`prod-${item.id || idx}`}
                  style={[
                    styles.itemCard,
                    idx === products.length - 1 && { borderBottomWidth: 0 },
                  ]}>
                  <View style={styles.itemTopRow}>
                    <Image
                      style={styles.itemImg}
                      source={
                        itemImg
                          ? { uri: `${imageUrl}${itemImg}` }
                          : DefaultImg
                      }
                    />
                    <View style={styles.itemInfo}>
                      <View style={styles.itemTitleRow}>
                        <Text style={styles.itemQtyBadge}>x{qty}</Text>
                        <Text style={styles.itemName} numberOfLines={2}>
                          {itemName}
                        </Text>
                      </View>
                      {!!item?.product_details?.department_name && (
                        <Text style={styles.deptTag}>
                          {item.product_details.department_name}
                        </Text>
                      )}
                      {item?.is_free === 1 && (
                        <Text style={styles.freeTag}>FREE ITEM</Text>
                      )}
                    </View>
                    <View style={styles.itemPriceCol}>
                      <Text style={styles.itemPrice}>
                        €{(unitPrice * qty).toFixed(2)}
                      </Text>
                      {qty > 1 && (
                        <Text style={styles.itemUnitPrice}>
                          €{unitPrice.toFixed(2)} ea
                        </Text>
                      )}
                    </View>
                  </View>

                  {renderExtras(
                    item.addons ?? item.addon,
                    item.types ?? item.type,
                    item.dressing ?? item.dressings,
                  )}

                  {!!item?.additional_notes && (
                    <Text style={styles.itemNote}>
                      Note: {item.additional_notes}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* ── Deals Section (renders ALL deals, not just deals[0]) ── */}
        {deals.length > 0 && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons
                name="tag-multiple-outline"
                size={scale(16)}
                color="#C92A2A"
              />
              <Text style={styles.sectionTitle}>Deals ({deals.length})</Text>
            </View>

            {deals.map((deal, dealIdx) => {
              const dealInfo = deal?.deal_details || deal || {};
              const rawDealProducts =
                deal?.deal_product?.details ||
                deal?.deal_product ||
                deal?.deal_products?.details ||
                deal?.deal_products ||
                deal?.products ||
                deal?.items;
              const dealProducts = safeParseArray(rawDealProducts);
              const dealQty = parseInt(
                deal?.no_of_deal || dealInfo?.no_of_deal || 1,
                10,
              );
              const dealPrice = parseFloat(dealInfo?.deal_price || 0);

              return (
                <View key={`deal-${dealIdx}`} style={styles.dealBox}>
                  <View style={styles.dealHeaderRow}>
                    <Image
                      style={styles.dealImg}
                      source={
                        dealInfo?.deal_image
                          ? { uri: `${imageUrl}${dealInfo.deal_image}` }
                          : DefaultImg
                      }
                    />
                    <View style={{ flex: 1, marginLeft: scale(10) }}>
                      <View style={styles.itemTitleRow}>
                        <Text style={styles.dealQtyBadge}>x{dealQty}</Text>
                        <Text style={styles.dealName} numberOfLines={2}>
                          {dealInfo?.deal_name || dealInfo?.name || 'Deal'}
                        </Text>
                      </View>
                      {!!dealInfo?.deal_description && (
                        <Text style={styles.dealDesc} numberOfLines={2}>
                          {dealInfo.deal_description}
                        </Text>
                      )}
                    </View>
                    <Text style={styles.dealPrice}>
                      €{(dealPrice * dealQty).toFixed(2)}
                    </Text>
                  </View>

                  {dealProducts.length > 0 && (
                    <View style={styles.dealItemsWrap}>
                      <Text style={styles.dealSubHeading}>
                        Included Items ({dealProducts.length}):
                      </Text>
                      {dealProducts.map((dp, dpIdx) => {
                        const dpName =
                          dp?.product_details?.name ||
                          dp?.products_items?.name ||
                          dp?.product_name ||
                          dp?.name ||
                          'Deal Item';
                        const dpImg =
                          dp?.product_details?.img ||
                          dp?.products_items?.img ||
                          dp?.img;
                        const dpQty = dp?.qty || 1;
                        const dpSlotTitle = dp?.deal_item_details?.di_title;
                        return (
                          <View
                            key={`dp-${dealIdx}-${dpIdx}`}
                            style={styles.dealItemCard}>
                            {!!dpSlotTitle && (
                              <Text style={styles.dealSlotTitle}>
                                {dpSlotTitle}
                              </Text>
                            )}
                            <View style={styles.dealItemRow}>
                              <Image
                                style={styles.dealItemImg}
                                source={
                                  dpImg
                                    ? { uri: `${imageUrl}${dpImg}` }
                                    : DefaultImg
                                }
                              />
                              <Text
                                style={styles.dealItemName}
                                numberOfLines={2}>
                                x{dpQty} {dpName}
                              </Text>
                            </View>
                            {renderExtras(
                              dp.addons ?? dp.addon,
                              dp.types ?? dp.type,
                              dp.dressing ?? dp.dressings,
                              true,
                            )}
                            {!!dp?.additional_notes && (
                              <Text style={[styles.itemNote, { marginLeft: 0 }]}>
                                Note: {dp.additional_notes}
                              </Text>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* ── Payment Summary Card ── */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <MaterialCommunityIcons
              name="receipt"
              size={scale(16)}
              color={Colors.primary}
            />
            <Text style={styles.sectionTitle}>Payment Summary</Text>
          </View>

          {Number(order?.Shipping_Cost || 0) > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Delivery Fee</Text>
              <Text style={styles.summaryVal}>
                €{Number(order.Shipping_Cost).toFixed(2)}
              </Text>
            </View>
          )}

          {Number(order?.total_discount || 0) > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Discount</Text>
              <Text style={[styles.summaryVal, { color: '#15803D' }]}>
                -€{Number(order.total_discount).toFixed(2)}
              </Text>
            </View>
          )}

          {Number(order?.paymentmethod_charges || 0) > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Payment Charges</Text>
              <Text style={styles.summaryVal}>
                €{Number(order.paymentmethod_charges).toFixed(2)}
              </Text>
            </View>
          )}

          <View style={styles.summaryRow}>
            <Text style={styles.summaryKey}>MwSt (7%)</Text>
            <Text style={styles.summaryVal}>
              €{Number(order?.total_netto_tax || 0).toFixed(2)}
            </Text>
          </View>

          {Number(order?.total_metto_tax || 0) > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>MwSt (19%)</Text>
              <Text style={styles.summaryVal}>
                €{Number(order.total_metto_tax).toFixed(2)}
              </Text>
            </View>
          )}

          <View style={styles.totalDivider} />
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalAmount}>
              €{Number(order?.order_total_price || 0).toFixed(2)}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* ── Kitchen Pending Actions ── */}
      {accountType == 'kitchen' && order.status == 'pending' && (
        <View style={styles.bottomActionBar}>
          <TouchableOpacity
            disabled={loading2}
            onPress={() => handleKitchenConfirm('delivered')}
            style={[styles.actionBtn, { backgroundColor: '#22C55E' }]}>
            {!loading2 ? (
              <Text style={styles.actionBtnText}>{t('confirm')}</Text>
            ) : (
              <ActivityIndicator size={'small'} color={Colors.white} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            disabled={loading2}
            onPress={() => printReceipt('delivered')}
            style={[styles.actionBtn, { backgroundColor: Colors.primary }]}>
            {!loading2 ? (
              <Text style={styles.actionBtnText}>{t('reprint')}</Text>
            ) : (
              <ActivityIndicator size={'small'} color={Colors.white} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            disabled={loading2}
            onPress={() => setStatusModalVisible(true)}
            style={[styles.actionBtn, { backgroundColor: '#F59E0B' }]}>
            <Text style={styles.actionBtnText}>{t('status')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Kitchen New Order Actions & Prep Time ── */}
      {accountType == 'kitchen' && order.status == 'neworder' && (
        <View style={styles.newOrderFooter}>
          <Text style={styles.prepLabel}>
            {t('timeToDeliverPrepare')}
          </Text>
          <View style={styles.prepStepper}>
            <TouchableOpacity style={styles.stepBtn} onPress={decrement}>
              <Text style={styles.stepBtnText}>-</Text>
            </TouchableOpacity>
            <View style={styles.stepValueBox}>
              <Text style={styles.stepValueText}>{time}</Text>
            </View>
            <TouchableOpacity style={styles.stepBtn} onPress={incrtement}>
              <Text style={styles.stepBtnText}>+</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.bottomActionBarInline}>
            <TouchableOpacity
              onPress={!loading ? () => onConfirm('neworder') : () => null}
              style={[styles.actionBtn, { backgroundColor: '#22C55E' }]}>
              {!loading ? (
                <Text style={styles.actionBtnText}>{t('confirm')}</Text>
              ) : (
                <ActivityIndicator size={'small'} color={Colors.white} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={!loading2 ? () => onConfirm('canceled') : () => null}
              style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}>
              {!loading2 ? (
                <Text style={styles.actionBtnText}>{t('cancel')}</Text>
              ) : (
                <ActivityIndicator size={'small'} color={Colors.white} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Rider Shipped Actions ── */}
      {order?.status == 'shipped' && (
        <View style={styles.bottomActionBar}>
          <TouchableOpacity
            onPress={openInGoogleMaps}
            style={[styles.actionBtn, { backgroundColor: Colors.primary }]}>
            <Text style={styles.actionBtnText}>{t('goToMap')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={loading2}
            onPress={() => handleRiderConfirm('delivered')}
            style={[styles.actionBtn, { backgroundColor: '#22C55E' }]}>
            {!loading2 ? (
              <Text style={styles.actionBtnText}>{t('confirm')}</Text>
            ) : (
              <ActivityIndicator size={'small'} color={Colors.white} />
            )}
          </TouchableOpacity>
        </View>
      )}

      <BluetoothModal
        setSelectedMac={setSelectedMac}
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
      />

      <MapWebViewModal
        visible={mapModal.visible}
        url={mapModal.url}
        address={mapModal.address}
        onClose={() => setMapModal({ visible: false, url: '', address: '' })}
      />

      <OrderStatusModal
        visible={statusModalVisible}
        order={order}
        loading={statusUpdating}
        onClose={() => setStatusModalVisible(false)}
        onSelectStatus={status => {
          if (!order?.id) {
            return;
          }
          dispatch(
            changeOrderStatus(status, order.id, setStatusUpdating, () => {
              setStatusModalVisible(false);
              navigation.goBack();
            }),
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F6FB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(14),
    paddingTop: Platform.OS === 'ios' ? verticalScale(44) : verticalScale(16),
    paddingBottom: verticalScale(14),
  },
  backBtn: {
    padding: scale(4),
  },
  headerCenter: {
    flex: 1,
    marginLeft: scale(10),
  },
  headerTitle: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(16),
    color: Colors.white,
  },
  headerSub: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(10),
    color: 'rgba(255,255,255,0.85)',
  },
  statusPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(4),
    borderRadius: scale(20),
  },
  statusPillText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(10),
    color: Colors.white,
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: scale(12),
    paddingBottom: verticalScale(24),
  },

  // ── Badges ──
  badgeGrid: {
    flexDirection: 'row',
    gap: scale(8),
    marginBottom: verticalScale(10),
  },
  infoBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: scale(10),
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(9),
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  badgeLabel: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#888',
  },
  badgeValue: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(11),
    color: '#1A1A2E',
  },
  paidBadge: {
    paddingHorizontal: scale(6),
    paddingVertical: verticalScale(2),
    borderRadius: scale(6),
  },
  paidBadgeText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(8),
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(10),
    backgroundColor: Colors.white,
    borderRadius: scale(10),
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(8),
    marginBottom: verticalScale(10),
    elevation: 1,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
  },
  metaText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(10),
    color: '#333',
  },

  // ── Section Card ──
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: scale(12),
    padding: scale(12),
    marginBottom: verticalScale(10),
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: verticalScale(8),
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F5',
    paddingBottom: verticalScale(6),
  },
  sectionTitle: {
    flex: 1,
    marginLeft: scale(6),
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(13),
    color: '#1A1A2E',
  },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingHorizontal: scale(8),
    paddingVertical: verticalScale(3),
    borderRadius: scale(14),
    gap: scale(3),
  },
  mapChipText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(9),
    color: Colors.white,
  },

  // ── Customer & Address ──
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: verticalScale(3),
  },
  detailKey: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#777',
    width: '34%',
  },
  detailVal: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#1A1A2E',
    flex: 1,
    textAlign: 'right',
  },
  notesBox: {
    marginTop: verticalScale(6),
    backgroundColor: '#FFFBEB',
    borderRadius: scale(8),
    padding: scale(8),
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  notesLabel: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(10),
    color: '#92400E',
  },
  notesText: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(10),
    color: '#78350F',
    marginTop: 2,
  },

  // ── Items ──
  itemCard: {
    paddingVertical: verticalScale(8),
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F5',
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemImg: {
    height: scale(46),
    width: scale(46),
    borderRadius: scale(8),
    backgroundColor: '#F0F0F5',
  },
  itemInfo: {
    flex: 1,
    marginHorizontal: scale(10),
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: scale(5),
  },
  itemQtyBadge: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(11),
    color: Colors.primary,
  },
  itemName: {
    flex: 1,
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(11),
    color: '#1A1A2E',
  },
  deptTag: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#64748B',
    marginTop: 2,
  },
  freeTag: {
    alignSelf: 'flex-start',
    marginTop: 2,
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(8),
    paddingHorizontal: scale(5),
    paddingVertical: 1,
    borderRadius: scale(4),
  },
  itemPriceCol: {
    alignItems: 'flex-end',
  },
  itemPrice: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(12),
    color: '#1A1A2E',
  },
  itemUnitPrice: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#888',
  },

  // ── Extras ──
  extrasBox: {
    marginTop: verticalScale(6),
    marginLeft: scale(56),
    backgroundColor: '#F8FAFC',
    borderRadius: scale(6),
    padding: scale(6),
    gap: verticalScale(2),
  },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  extraTag: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(8),
    color: Colors.primary,
    backgroundColor: '#FFF4E0',
    paddingHorizontal: scale(4),
    paddingVertical: 1,
    borderRadius: scale(4),
  },
  extraName: {
    flex: 1,
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#334155',
  },
  extraPrice: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(9),
    color: '#334155',
  },
  itemNote: {
    marginTop: verticalScale(4),
    marginLeft: scale(56),
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#92400E',
    fontStyle: 'italic',
  },

  // ── Deals ──
  dealBox: {
    backgroundColor: '#FFF9F5',
    borderRadius: scale(10),
    padding: scale(10),
    marginBottom: verticalScale(8),
    borderWidth: 1,
    borderColor: '#FFE4CC',
  },
  dealHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dealImg: {
    height: scale(46),
    width: scale(46),
    borderRadius: scale(8),
    backgroundColor: '#F0F0F5',
  },
  dealQtyBadge: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(11),
    color: '#C92A2A',
  },
  dealName: {
    flex: 1,
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(12),
    color: '#1A1A2E',
  },
  dealDesc: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(9),
    color: '#666',
    marginTop: 2,
  },
  dealPrice: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(12),
    color: '#C92A2A',
    marginLeft: scale(6),
  },
  dealItemsWrap: {
    marginTop: verticalScale(8),
    paddingTop: verticalScale(6),
    borderTopWidth: 1,
    borderTopColor: '#FFE4CC',
  },
  dealSubHeading: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(10),
    color: '#555',
    marginBottom: verticalScale(4),
  },
  dealItemCard: {
    backgroundColor: Colors.white,
    borderRadius: scale(8),
    padding: scale(7),
    marginBottom: verticalScale(5),
  },
  dealSlotTitle: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(9),
    color: Colors.primary,
    marginBottom: verticalScale(3),
  },
  dealItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dealItemImg: {
    height: scale(30),
    width: scale(30),
    borderRadius: scale(6),
    marginRight: scale(8),
    backgroundColor: '#F0F0F5',
  },
  dealItemName: {
    flex: 1,
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(10),
    color: '#1A1A2E',
  },

  // ── Summary ──
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: verticalScale(3),
  },
  summaryKey: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(11),
    color: '#666',
  },
  summaryVal: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: '#1A1A2E',
  },
  totalDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: verticalScale(6),
  },
  totalLabel: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(13),
    color: '#1A1A2E',
  },
  totalAmount: {
    fontFamily: PoppinsFont.Poppins700,
    fontSize: scale(15),
    color: Colors.primary,
  },

  // ── Bottom Actions ──
  bottomActionBar: {
    flexDirection: 'row',
    gap: scale(10),
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(10),
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  bottomActionBarInline: {
    flexDirection: 'row',
    gap: scale(10),
    width: '100%',
    marginTop: verticalScale(10),
  },
  actionBtn: {
    flex: 1,
    height: verticalScale(42),
    borderRadius: scale(10),
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(12),
    color: Colors.white,
  },
  newOrderFooter: {
    backgroundColor: Colors.white,
    paddingHorizontal: scale(14),
    paddingVertical: verticalScale(10),
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    alignItems: 'center',
  },
  prepLabel: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: Colors.grey,
    marginBottom: verticalScale(6),
  },
  prepStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
  },
  stepBtn: {
    borderWidth: 1,
    height: scale(36),
    width: scale(36),
    borderRadius: scale(8),
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: scale(18),
    color: '#1A1A2E',
  },
  stepValueBox: {
    borderWidth: 1,
    height: scale(36),
    width: scale(56),
    borderRadius: scale(8),
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValueText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(13),
    color: '#1A1A2E',
  },
});
export default OrderDetailsScreen;







// const printRecpit = async QRCODE => {
//   const results = await RNHTMLtoPDF.convert({
//     // html: pdfData,
//     html: `<!DOCTYPE html>
//     <html>
//     <head>
//     <style>
//       body {
//         font-family: Arial, sans-serif;
//       }
//       .receipt {
//         max-width: 300px;
//         margin: 0 auto;
//         padding: 20px;
//         border: 1px solid #ccc;
//         border-radius: 5px;
//         background-color: #fff;
//       }
//       .header {
//         text-align: center;
//         margin-bottom: 10px;
//       }
//       .restaurant-info {
//         margin-bottom: 10px;
//         text-align: center;
//       }
//       .restaurant-logo {
//         max-width: 100px;
//         height: auto;
//       }
//       .customer-info {
//         margin-top: 20px;
//       }
//       .info-label {
//         font-weight: bold;
//       }
//       .item {
//         display: flex;
//         justify-content: space-between;
//         margin-bottom: 5px;
//       }
//       .item-name {
//         flex: 1;
//       }
//       .item-quantity {
//         flex: .1;
//       }
//       .item-price {
//         flex-shrink: 0;
//       }
//       .total {
//         text-align: right;
//         margin-top: 10px;
//         font-weight: bold;
//       }
//     </style>
//     <script ></script>
//     </head>
//     <body>

//     <div class="print"
//     style="border:1px solid #a1a1a1; width: 82mm; background: white;padding: 10px; margin: 0 auto; text-align: center;">
//     <div class="top_header" style="display: flex;">
//         <!-- yahan image ka url dal dioo shahboo -->
//         <img src="https://xn--pizzablitzstringen-m3b.de/pizza_blitz/admin_panel/images/logo.png" style="width: 38%">
//         <h3 style="font-size: 17px;font-family: sans-serif;margin: 54px 0 0 -20px">pizzablitzöstringen.de</h3>
//     </div>
//     <div class="middle-header">
//         <h3 style="font-size: 15px;font-weight: 800;font-family: math;margin: 7px 0 0 0;">Kuhngasse 1, 76684
//             Östringen</h3>
//         <h3 style="    font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">Östringen,
//             Tell:0725326560-61</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">
//             Befehl no: ${order?.id}</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">${
//           order?.created_at
//         }</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">Phone: +4917682540212</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">Email:
//             Jonas.bender.1@web.de</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">Address:</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">Name: ${
//           order?.Shipping_address
//         }</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">${
//           order?.Shipping_address_2
//         } ${order?.Shipping_city}</h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">${
//           order?.Shipping_postal_code
//         } </h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">${
//           order?.Shipping_area
//         } </h3>
//         <h3 style="font-size: 14px;font-weight: 800;font-family: math;margin: 3px 0 0 0;">${
//           order?.addtional_notes
//         }
//         </h3>
//         <div>
//             <h1 style="font-size: 16px;font-weight: 700;font-family: sans-serif;    margin: 10px 0 0 0;">
//                 Befehl Einzelheiten*</h1>
//             <div class="Details">
//                 <table style="width: 100%">
//                     <thead>
//                         <tr>
//                             <th style="text-align: left; font-family: sans-serif;">Qty</th>
//                             <th style="width: 80%;text-align: left; font-family: sans-serif;">Menge</th>
//                             <th style="text-align: left; font-family: sans-serif;">Preis</th>
//                         </tr>
//                     </thead>
//                     <tbody style="font-size: 12px;">
//                         ${order.order_details?.product.map(product => {
//                           const qty = product.qty;
//                           const name = product.product_details.name;
//                           const discountedPrice =
//                             product.price * (product.discount_percent / 100);
//                           const dressing = JSON.parse(product.dressing);

//                           return `<tr>
//                             <td style="text-align: left;">${qty}</td>
//                             <td style="text-align: left; width: 80%; font-weight: 500;font-family: sans-serif;">
//                                 <b>${name}</b> - <br>

//                                 ${dressing.map(
//                                   item =>
//                                     ` <span>
//                                     ${item.dressing_title}
//                                     <br>
//                                 </span>`,
//                                 )}

//                             </td>
//                             <td style="text-align: left;"><b>€${discountedPrice}<b></td>
//                         </tr>`;
//                         })}
//                     </tbody>
//                 </table>
//             </div>
//         </div>

//         <div class="footer">
//             <ul style="display: flex;list-style: none;padding: 0; font-weight: 700;font-family: sans-serif;">
//                 <li style="width: 50%;text-align: left;">Zwischensumme:</li>
//                 <li style="width: 50%;text-align: right;">€${Number(
//                   order?.order_total_price - order?.Shipping_Cost,
//                 ).toFixed(2)}</li>
//             </ul>
//         </div>
//         <div class="footer">
//             <ul style="display: flex;list-style: none;padding: 0; font-weight: 700;font-family: sans-serif;">
//                 <li style="width: 50%;text-align: left;">Lieferladegeräte:</li>
//                 <li style="width: 50%;text-align: right;">€${Number(
//                   order?.Shipping_Cost,
//                 ).toFixed(2)}</li>
//             </ul>
//         </div>
//         <div class="footer">
//             <ul style="display: flex;list-style: none;padding: 0; font-weight: 700;font-family: sans-serif;">
//                 <li style="width: 50%;text-align: left;">Gesamt:</li>
//                 <li style="width: 50%;text-align: right;">€${Number(
//                   order?.order_total_price,
//                 ).toFixed(2)}</li>
//             </ul>
//         </div>

//         <div class="footer">
//             <ul style="display: flex;list-style: none;padding: 0; font-weight: 700;font-family: sans-serif;">
//                 <li style="width: 50%;text-align: left;">Bezahlverfahren:</li>
//                 <li style="width: 50%;text-align: right;">${
//                   order?.payment_type
//                 }</li>
//             </ul>
//         </div>
//         <div class="footer">
//             <p style="margin: 10px 0 10px 0; padding: 45px; font-weight: 700;font-family: sans-serif;">Danke für
//                 Ihren Einkauf*</p>
//         </div>

//         <div id="qrcode" style="display:flex; align-itmes:center; justify-content:center; height: 200px" margin-top:20px>
//         <Img
//         src="${QRCodeUrl}/${QRCODE}"
//         /></div>
//     </div>
// </div>
//     </body>
//     </html>`,

//     fileName: `Recipt_${Math.floor(Math.random() * 10000)}`,
//     base64: true,
//     // height:2000,
//     // width:100,
//   });

//   await RNPrint.print({filePath: results.filePath});
//   setLoading(false);
// };
