import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DeviceEventEmitter,
  FlatList,
  PermissionsAndroid,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { moderateScale, scale, verticalScale } from 'react-native-size-matters';
import { useDispatch, useSelector } from 'react-redux';
import CustomButton from '../../Components/CustomButton';
import { Colors } from '../../../important/Colors';
import {
  changeOrderStatus,
  getOrders,
  getRiderDeliveries,
  updateOrderStatus,
} from '../../Redux/Reducers/Actions';
import { ListComponent } from '../../Components/ListComponent';
import OrderStatusModal from '../../Components/OrderStatusModal';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Toast from 'react-native-simple-toast';
import RNBluetoothClassic from 'react-native-bluetooth-classic';
import ThermalPrinter from 'react-native-thermal-printer';
import { Pusher } from '@pusher/pusher-websocket-react-native';
import BluetoothModal from '../../Components/Modal/BluetoothModal';
import Feather from 'react-native-vector-icons/Feather';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Sound from 'react-native-sound';
import { PoppinsFont } from '../../Constants/fonts';
import { BluetoothEscposPrinter } from 'react-native-thermal-receipt-printer';
import { useLanguage } from '../../Localization/LanguageContext';

// await BluetoothEscposPrinter.printText(receiptText, {
//   encoding: 'GBK',
//   codepage: 0,
//   widthtimes: 0,
//   heigthtimes: 0,
//   fonttype: 1,
// });

const NewOrdersScreen = ({ navigation }) => {
  const { t } = useLanguage();
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [loading2, setLoading2] = useState(false);
  const [devices, setDevices] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedMac, setSelectedMac] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [isPrintingEnabled, setIsPrintingEnabled] = useState(false);
  const [allPairDevices, setAllPairDevices] = useState([]);
  const [time, setTime] = useState(30);
  const [selectedDepartments, setselectedDepartments] = useState([]);


  const [kitchenSlip, setkitchenSlip] = useState(false)
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);



  const user = useSelector(state => state.auth?.userDetails);
  const orders = useSelector(state => state.auth?.newOrders);
  const printedOrderIdsRef = useRef([]);
  const failedOrderIdsRef = useRef([]);

  const Playbell = () => {
    const bell = new Sound(require('../../assets/ding.mp3'), error => {
      if (error) {
        console.log('Failed to load sound', error);
        return;
      }
      bell.setNumberOfLoops(-1);
      bell.play();

      // Stop after 5 seconds
      setTimeout(() => {
        bell.stop(() => {
          bell.release(); // Free memory
        });
      }, 5000);
    });
  };

  const [pusherConnected, setPusherConnected] = useState(false);
  const isPusherInitializedRef = useRef(false);
  const reconnectTimeoutRef = useRef(null);
  const currentChannelRef = useRef(null);

  const attemptReconnect = useCallback(() => {
    if (!isPusherInitializedRef.current) {
      return;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    reconnectTimeoutRef.current = setTimeout(async () => {
      try {
        if (!isPusherInitializedRef.current) {
          return;
        }
        const pusher = Pusher.getInstance();
        console.log('[Pusher] Auto-reconnecting, state:', pusher.connectionState);
        if (pusher.connectionState !== 'CONNECTED') {
          await pusher.connect();
        }
      } catch (err) {
        console.log('[Pusher] Auto-reconnect failed:', err);
      }
    }, 2500);
  }, []);

  const connectToPussher = useCallback(async () => {
    try {
      const pusher = Pusher.getInstance();
      const AuthDetails = await AsyncStorage.getItem('AuthDetails');
      if (!AuthDetails) {
        console.log('No AuthDetails found in storage');
        return;
      }
      const Data = JSON.parse(AuthDetails);

      console.log('Pusher Data:', Data);
      if (!Data?.channel_1) {
        console.log('No channel_1 in AuthDetails');
        return;
      }

      currentChannelRef.current = Data.channel_1;

      await pusher.init({
        apiKey: 'a1964c3ac950c1a0cdf5',
        cluster: 'mt1',
        onConnectionStateChange: (currentState, previousState) => {
          console.log(`Pusher state: ${previousState} -> ${currentState}`);
          if (currentState === 'CONNECTED') {
            setPusherConnected(true);
          } else if (currentState === 'DISCONNECTED') {
            setPusherConnected(false);
            if (isPusherInitializedRef.current && previousState === 'CONNECTED') {
              attemptReconnect();
            }
          } else {
            setPusherConnected(false);
          }
        },
        onError: (message, code, e) => {
          console.log(`Pusher error [${code}]: ${message}`, e);
          setPusherConnected(false);
        },
      });

      isPusherInitializedRef.current = true;

      await pusher.subscribe({
        channelName: Data.channel_1,
        onEvent: event => {
          console.log('Ye Chal Raha ha');
          console.log(`Got channel event: ${event.data}`);
          DeviceEventEmitter.emit('POS_TABLE_SOCKET_EVENT', event);
          if (event.eventName === 'new_order') {
            dispatch(getOrders('neworder'));
            Playbell();
          }
        },
      });

      await pusher.connect();
    } catch (error) {
      console.log('connectToPussher error:', error);
      setPusherConnected(false);
    }
  }, [dispatch, attemptReconnect]);

  const handlePusherPress = async () => {
    const pusher = Pusher.getInstance();
    if (pusherConnected) {
      Toast.show('Pusher is connected', Toast.SHORT);
      return;
    }

    Toast.show('Connecting to server...', Toast.SHORT);
    try {
      if (isPusherInitializedRef.current) {
        await pusher.connect();
      } else {
        await connectToPussher();
      }
    } catch (e) {
      console.log('Direct connect failed:', e);
      try {
        await connectToPussher();
      } catch (err2) {
        Toast.show('Connection failed. Retrying...', Toast.SHORT);
      }
    }
  };

  useEffect(() => {
    connectToPussher();

    const watchdog = setInterval(() => {
      try {
        if (!isPusherInitializedRef.current) {
          return;
        }
        const p = Pusher.getInstance();
        if (p.connectionState === 'CONNECTED') {
          setPusherConnected(true);
        } else if (p.connectionState === 'DISCONNECTED') {
          setPusherConnected(false);
          attemptReconnect();
        }
      } catch (e) {
        // ignore
      }
    }, 25000);

    return () => {
      clearInterval(watchdog);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (isPusherInitializedRef.current) {
        try {
          const pusher = Pusher.getInstance();
          if (currentChannelRef.current) {
            pusher.unsubscribe({ channelName: currentChannelRef.current }).catch(() => {});
          }
          pusher.disconnect().catch(() => {});
        } catch (e) {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const incrtement = () => {
    setTime(prev => prev + 10);
  };
  const decrement = () => {
    if (time > 0) {
      setTime(prev => prev - 10);
    }
  };

  const handlePrinterCheck = async () => {
    const bondedDevices = await RNBluetoothClassic.getBondedDevices();
    setAllPairDevices(bondedDevices);
  };

  const type = user?.role_id == '1' ? 'kitchen' : null;

  useFocusEffect(

    useCallback(() => {

      navigation.getParent()?.setOptions({
        tabBarStyle: { display: 'flex', backgroundColor: Colors.primary },
        swipeEnabled: true,
      });
      setIsRefreshing(true);
      if (user?.role_id == 2) {
        dispatch(getRiderDeliveries(user.id));
      } else {
        getinitialData()
        dispatch(getOrders('neworder'));
      }
      setIsRefreshing(false);
      fetchDevices();

      try {
        if (isPusherInitializedRef.current) {
          const pusher = Pusher.getInstance();
          if (pusher.connectionState === 'CONNECTED') {
            setPusherConnected(true);
          }
        }
      } catch (e) {
        // ignore
      }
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

  const handleRefresh = async () => {
    setIsRefreshing(true);

    if (user?.role_id == 2) {
      dispatch(getRiderDeliveries(user.id));
    } else {
      dispatch(getOrders('neworder'));
    }

    setIsRefreshing(false);
  };

  async function requestBluetoothPermissions() {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ]);

      const allGranted = Object.values(granted).every(
        p => p === PermissionsAndroid.RESULTS.GRANTED,
      );
      console.log('allGranted', allGranted);
      return allGranted;
    }

    return true;
  }

  useEffect(() => {
    requestBluetoothPermissions();
  }, []);

  // useEffect(() => {
  //   const loadSavedPrinter = async () => {
  //     try {
  //       const savedMac = await AsyncStorage.getItem('selectedPrinterMac');
  //       console.log('saveMac', savedMac)
  //       if (savedMac) {
  //         setSelectedMac(savedMac);
  //       }
  //     } catch (e) {
  //       console.log('Failed to load selected printer:', e);
  //     }
  //   };
  //   loadSavedPrinter();
  // }, []);

  const handleTogglePrint = async () => {
    if (!selectedMac) {
            Toast.show('You will need to select the printer!', Toast.SHORT);
            return;
        
    }
    setIsPrintingEnabled(prev => {
      const nextValue = !prev;

      if (nextValue) {
        (async () => {
          
          const unprintedOrders = orders?.filter(
            o =>
              !printedOrderIdsRef.current.includes(o.id) &&
              !failedOrderIdsRef.current.includes(o.id),
          );

          if (unprintedOrders?.length > 0) {
            const firstOrder = unprintedOrders[unprintedOrders?.length - 1];
            console.log('Immediately printing first order:', firstOrder.id);
            autoPrintOrder(firstOrder);
          }
        })();
      }

      return nextValue;
    });
  };

  const OpenModalForPrinter = async () => {
    const connectedPrinter =
     await RNBluetoothClassic.isBluetoothEnabled();
        if (!connectedPrinter) {
          Toast.show('Bluetooth is currently disabled', Toast.SHORT);
          await RNBluetoothClassic.requestBluetoothEnabled();
          setModalVisible(true);
          return;
        }else{
          setModalVisible(true)
        }

  }

  const getinitialData = async () => {
    const departmentsData = await AsyncStorage.getItem('Departments');
    const parsedDepartments = departmentsData
      ? JSON.parse(departmentsData)
      : [];
    setselectedDepartments(parsedDepartments)
    const kitchenSlip = await AsyncStorage.getItem('kitchenSlip');
    setkitchenSlip(kitchenSlip === 'true' ? true : false);
  }


  useEffect(() => {

    if (!isPrintingEnabled) return;

    const interval = setInterval(() => {
      console.log('interval testing')
      if (!orders || orders.length === 0) return;

      // Print new orders not yet printed or failed
      const unprintedOrders = orders.filter(
        o =>
          !printedOrderIdsRef.current.includes(o.id) &&
          !failedOrderIdsRef.current.includes(o.id),
      );

      if (unprintedOrders.length > 0) {
        const orderToPrint = unprintedOrders[0];
        console.log('Auto-printing order:', orderToPrint.id);
        autoPrintOrder(orderToPrint);
        return;
      }

      // Retry failed orders
      if (failedOrderIdsRef.current.length > 0) {
        const retryId = failedOrderIdsRef.current[0];
        const retryOrder = orders.find(o => o.id === retryId);

        if (retryOrder) {
          console.log('Retrying failed order:', retryOrder.id);
          autoPrintOrder(retryOrder);
        }
      }
    }, 15000); // every 15 seconds

    console.log('ye chal raha ha ');
    return () => clearInterval(interval);
  }, [orders, isPrintingEnabled]);

  const autoPrintOrder = async order => {
    try {

      console.log("order data for each order===================", order)

      const connectedPrinter = await RNBluetoothClassic.isBluetoothEnabled();

      if (!connectedPrinter) {
        Toast.show('Bluetooth is currently disabled', Toast.SHORT);
        await RNBluetoothClassic.requestBluetoothEnabled();
        return false;
      }

      const bondedDevices = await RNBluetoothClassic.getBondedDevices();

      if (!bondedDevices || bondedDevices?.length === 0) {
        Toast.show(
          'No paired Bluetooth printer found. Please pair one.',
          Toast.SHORT,
        );

        if (Platform.OS === 'android') {
          RNBluetoothClassic.openBluetoothSettings();
        } else {
          RNBluetoothClassic.openBluetoothSettings();
        }

        return false;
      }

      // if (bondedDevices?.length > 1) {
      //   Toast.show(
      //     'Multiple Bluetooth devices found. Please unpair others to avoid conflict.',
      //     Toast.LONG,
      //   );

      //   if (Platform.OS === 'android') {
      //     RNBluetoothClassic.openBluetoothSettings();
      //   } else {
      //     RNBluetoothClassic.openBluetoothSettings();
      //   }

      //   return false;
      // }

      const selectedPrinter = devices[0];

      // Optional: You may validate the printer name prefix
      // if (!selectedPrinter.deviceName?.toLowerCase().includes('mtp') && !selectedPrinter.deviceName?.toLowerCase().includes('printer')) {
      //   Toast.show('Paired device is not recognized as a printer.', Toast.SHORT);
      //   return;
      // }

      // Set selected MAC address and proceed with print

      // setSelectedMac(selectedPrinter.macAddress);

      const status = order.status === 'neworder' ? 'pending' : order.status;



      dispatch(
        updateOrderStatus(
          status,
          order.id,
          printReceipt,
          async () => {

            const result = await printReceipt(order);
            if (result?.success) {


              if (kitchenSlip) {
                for (const item of order.departments) {
                  console.log('[AutoPrint] Status updated, starting print...', item);
                  if (selectedDepartments.includes(item.department_id)) {
                    await printKitchenReceipt(order, item);
                  }
                }
              }


              console.log('[AutoPrint] Print successful');
              printedOrderIdsRef.current.push(order.id);
              Toast.show('Order printed successfully.', Toast.SHORT);
            } else {
              // console.warn('[AutoPrint] Print failed');
              // Toast.show('Failed to print order.', Toast.SHORT);
              if (!failedOrderIdsRef.current.includes(order.id)) {
                failedOrderIdsRef.current.push(order.id);
              }
            }
          },
          setLoading,
          order,
        ),
      );
    } catch (error) {
      console.log('[AutoPrint] Error during printing:', error?.message);

      if (!failedOrderIdsRef.current.includes(order.id)) {
        failedOrderIdsRef.current.push(order.id);
      }

      if (error?.message === 'User did not enable Bluetooth') {
        setModalVisible(true);
      } else {
        Toast.show(`Print error: ${error.message}`, Toast.SHORT);
      }
    }
  };

  
  const printKitchenReceipt = async (order, depatment) => {

    const items = order.order_details?.product?.map(product => ({
      qty: product.qty,
      name: product.product_details?.name || 'Unnamed',
      department_id: product.product_details?.department_id,
      department_name: product.product_details?.department_name,
      price: (() => {
        const basePrice = parseFloat(product.price);
        const addons = JSON.parse(product.addons || '[]');
        const types = JSON.parse(product.types || '[]');
        const dressing = JSON.parse(product.dressing || '[]');

        const addonTotal = addons.reduce(
          (sum, a) => sum + parseFloat(a.as_price || 0),
          0,
        );
        const typeTotal = types.reduce(
          (sum, t) => sum + parseFloat(t.price || 0),
          0,
        );
        const dressingTotal = dressing.reduce(
          (sum, d) => sum + parseFloat(d.price || 0),
          0,
        );

        return basePrice + addonTotal + typeTotal + dressingTotal;
      })(),
    }));

    const sub_total = items.reduce(
      (acc, item) => acc + item.price * parseInt(item.qty),
      0,
    );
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
          quantity: a.quantity,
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

    const AuthDetails = await AsyncStorage.getItem('AuthDetails')
    const Data = JSON.parse(AuthDetails);


    const orderData = {
      orderNo: order?.id,
      date: order?.created_at,
      phone: order?.userDetails?.phone,
      email: order?.userDetails?.email,
      name: order?.userDetails?.name,
      shipping: order?.Shipping_address_2,
      city: order?.Shipping_city,
      postal: order?.Shipping_postal_code,
      shipping_address: order?.Shipping_address,
      shipping_area: order?.Shipping_area,
      add_notes: order?.addtional_notes,
      items,
      paymentMethod: order?.payment_type,
      subtotal: Number(combinedSubtotal).toFixed(2),
      discount: Number(order?.total_discount).toFixed(2),
      delivery: Number(order?.Shipping_Cost).toFixed(2),
      tax7: Number(order?.total_netto_tax).toFixed(2),
      tax19: Number(order?.total_metto_tax).toFixed(2),
      total: Number(order?.order_total_price) + Number(order?.Shipping_Cost),
      qrCode: order?.qr_code,
    };

    let receiptText = '';
    receiptText += `[C]<b><font size='tall'>${depatment.department_name}</font></b>\n`;
    receiptText += '[L]\n';
    receiptText += `[C]Bestellung Nr: ${orderData.orderNo}\n`;
    receiptText += '------------------------------------------------\n';
    receiptText += `[L]<b><font size='tall'>Produkt</font></b>`;
    receiptText += `[R]<b><font size='tall'>Menge</font></b> \n`;
    receiptText += '------------------------------------------------\n';

    orderData.items.forEach((item, idx) => {
      if (item.department_id === depatment.department_id) {
        receiptText += `[L]<b>${item.name}     [R]x${item.qty}</b>\n`;
        // receiptText += '[L]\n';

        addonData[idx]?.addons?.forEach(addon => {
          receiptText += `[L]<b>x${addon.quantity} ${addon.name}</b>\n`;
          // receiptText += '[L]\n';
        });

        addonData[idx]?.types?.forEach(type => {
          if (type.name) receiptText += `[L]        <b>${type.name}</b>\n`;
          // receiptText += '[L]\n';
        });

        addonData[idx]?.dressing?.forEach(d => {
          if (d.name) receiptText += `[L]           <b>${d.name}</b>\n`;
          // receiptText += '[L]\n';
        });

        receiptText += '------------------------------------------------\n';
      }
    });

    if (order?.order_details?.deals?.length) {
      order?.order_details?.deals.forEach((deal, dealIndex) => {
        const dealInfo = deal.deal_details;
        const dealProducts = deal.deal_product;

        receiptText += `[L]<b>${dealInfo.deal_name} [R]${parseFloat(
          dealInfo.deal_price,
        ).toFixed(2)}</b>\n`;
        // receiptText += '[L]\n';

        dealProducts.forEach((product, productIndex) => {
          receiptText += `[L]<b>${product.product_name}</b>\n`;
          // receiptText += '[L]\n';

          // Addons
          if (product.addons?.length) {
            product.addons.forEach(addon => {
              // const price = addon.as_price === "0" || addon.isFreeInDeal === "1" ? "Free" : `${parseFloat(addon.as_price).toFixed(2)}`;
              receiptText += `[L]        <b>x${addon.quantity} ${addon.as_name}</b>\n`;
              // receiptText += '[L]\n';
            });
          }

          // Types
          const types = JSON.parse(product.types || '[]');
          if (types.length) {
            types.forEach(t => {
              receiptText += `[L]        <b>${t.ts_name}\n</b>`;
              receiptText += '[L]\n';
            });
          }

          // Dressing
          const dressing = JSON.parse(product.dressing || '[]');
          if (dressing.length) {
            dressing.forEach(d => {
              receiptText += `[L]        <b>${d.dressing_name}</b>\n`;
              // receiptText += '[L]\n';
            });
          }

          // receiptText += '[L]\n';
        });

        receiptText += '------------------------------------------------\n';
      });
    }


    try {

      const result = await ThermalPrinter.printBluetooth({
        payload: receiptText,
        macAddress: selectedMac?.address, // make sure it's trimmed
        printerWidthMM: 80,
        printerNbrCharactersPerLine: 48,
        autoCut: true,
      });
      Toast.show('Your Order has been printed successfully.', Toast.SHORT,);

      console.log('Printed successfully!', result);
    } catch (err) {
      console.log('Failed to print:', JSON.stringify(err, null, 2));
    } finally {
      setLoading(false);
      setLoading2(false);
    }
  };

  const printReceipt = async order => {
    const items = order.order_details?.product?.map(product => ({
      qty: product.qty,
      name: product.product_details?.name || 'Unnamed',
      price: (() => {
        const basePrice = parseFloat(product.price);
        const addons = JSON.parse(product.addons || '[]');
        const types = JSON.parse(product.types || '[]');
        const dressing = JSON.parse(product.dressing || '[]');

        const addonTotal = addons.reduce(
          (sum, a) => sum + parseFloat(a.as_price || 0),
          0,
        );
        const typeTotal = types.reduce(
          (sum, t) => sum + parseFloat(t.price || 0),
          0,
        );
        const dressingTotal = dressing.reduce(
          (sum, d) => sum + parseFloat(d.price || 0),
          0,
        );

        return basePrice + addonTotal + typeTotal + dressingTotal;
      })(),
    }));

    const sub_total = items.reduce(
      (acc, item) => acc + item.price * parseInt(item.qty),
      0,
    );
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
          quantity: a.quantity,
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

    console.log('The order inside print', JSON.stringify(order));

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

        dealProducts.forEach((product, productIndex) => {
          receiptText += `[L]<b>  ${product.product_name}</b>\n`;
          receiptText += '[L]\n';

          // Addons
          if (product.addons?.length) {
            product.addons.forEach(addon => {
              receiptText += `[L]        <b>+ x${addon.quantity} ${addon.as_name}</b>\n`;
              receiptText += '[L]\n';
            });
          }

          // Types
          const types = JSON.parse(product.types || '[]');
          if (types.length) {
            types.forEach(t => {
              receiptText += `[L]        <b>+ ${t.ts_name}</b>\n`;
              receiptText += '[L]\n';
            });
          }

          // Dressing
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
        (typeof selectedMac === 'string' ? selectedMac : null) ||
        (await AsyncStorage.getItem('selectedPrinterMac'));

      const result = await ThermalPrinter.printBluetooth({
        payload: receiptText,
        macAddress: printerMac,
        printerWidthMM: 80,
        printerNbrCharactersPerLine: 48,
        autoCut: true,
      });
      Toast.show('Your Order has been printed successfully.', Toast.SHORT);
      console.log('Printed successfully!', result);
      return { success: true, result };
    } catch (err) {
      console.log('Failed to print:', JSON.stringify(err, null, 2));
      return { success: false, error: err };
    } finally {
      setLoading(false);
      setLoading2(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* <CustomButton title="Click" onPress={printReceipt} /> */}

      <View style={styles.headerBar}>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>New Orders</Text>
          {orders?.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{orders.length}</Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={handlePusherPress}
          style={[
            styles.pusherStatusBtn,
            pusherConnected ? styles.pusherBtnConnected : styles.pusherBtnDisconnected,
          ]}>
          <MaterialIcons
            name="cable"
            size={18}
            color="#fff"
          />
          <Text style={styles.pusherStatusText}>
            {pusherConnected ? t('connected') : t('disconnected')}
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        style={{ flex: 1, marginTop: verticalScale(10) }}
        contentContainerStyle={styles.ordersListContent}
        data={orders}
        keyExtractor={(item, index) => index.toString()}
        renderItem={({ item }) => (
          <ListComponent
            item={item}
            onActionPress={() => setStatusModalOrder(item)}
            onPress={() =>
              navigation.navigate('Order Details', { order: item, type })
            }
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => handleRefresh()}
          />
        }
        ListEmptyComponent={
          <View
            style={{
              flex: 1,
              marginTop: '80%',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="file-search-outline"
              color={Colors.primary}
              size={80}
            />
            <Text
              style={{
                alignSelf: 'center',
                marginTop: 15,
                fontSize: 18,
              }}>
              {t('noOrderFound')}
            </Text>
          </View>
        }
      />

      <View style={styles.bottomControlPanel}>
        <View style={styles.printerButtonsRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleTogglePrint}
            style={styles.printerActionBtn}>
            <Text
              numberOfLines={1}
              style={[
                styles.printerBtnText,
                { color: isPrintingEnabled ? Colors.lightprimary : Colors.white },
              ]}>
              {!selectedMac
                ? t('noPrinterSelected')
                : isPrintingEnabled
                  ? t('autoPrintEnabled')
                  : t('autoPrintDisabled')}
            </Text>
            <Feather
              name="printer"
              size={16}
              color={isPrintingEnabled ? Colors.lightprimary : Colors.white}
            />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => OpenModalForPrinter()}
            style={styles.printerActionBtn}>
            <Text numberOfLines={1} style={styles.printerBtnText}>
              {selectedMac ? selectedMac?.name : t('selectPrinter')}
            </Text>
            <Feather name="printer" size={16} color={Colors.white} />
          </TouchableOpacity>
        </View>

        <View style={styles.timeRow}>
          <Text style={styles.timeLabel}>
            {t('timeToDeliverPrepare')}
          </Text>
          <View style={styles.counterRow}>
            <TouchableOpacity style={styles.counterBtn} onPress={decrement}>
              <Text style={styles.counterBtnText}>-</Text>
            </TouchableOpacity>
            <View style={styles.counterValueBox}>
              <Text style={styles.counterValueText}>{time}</Text>
            </View>
            <TouchableOpacity style={styles.counterBtn} onPress={incrtement}>
              <Text style={styles.counterBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <BluetoothModal
        setSelectedMac={setSelectedMac}
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
      />
      <OrderStatusModal
        visible={!!statusModalOrder}
        order={statusModalOrder}
        loading={statusUpdating}
        onClose={() => setStatusModalOrder(null)}
        onSelectStatus={status => {
          if (!statusModalOrder?.id) {
            return;
          }
          dispatch(
            changeOrderStatus(
              status,
              statusModalOrder.id,
              setStatusUpdating,
              () => setStatusModalOrder(null),
            ),
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundColor,
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: scale(16),
    paddingTop: Platform.OS === 'ios' ? verticalScale(10) : verticalScale(10),
    paddingBottom: verticalScale(10),
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
  },
  headerTitle: {
    fontSize: scale(18),
    fontFamily: PoppinsFont.Poppins600,
    color: '#1a1a1a',
    fontWeight: '700',
  },
  badge: {
    backgroundColor: Colors.primary,
    paddingHorizontal: scale(8),
    paddingVertical: verticalScale(2),
    borderRadius: scale(12),
  },
  badgeText: {
    color: Colors.white,
    fontSize: scale(11),
    fontWeight: '700',
  },
  pusherStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(7),
    borderRadius: scale(20),
    gap: scale(6),
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },
  pusherBtnConnected: {
    backgroundColor: '#2e7d32',
  },
  pusherBtnDisconnected: {
    backgroundColor: '#c62828',
  },
  pusherStatusText: {
    color: '#fff',
    fontSize: scale(12),
    fontFamily: PoppinsFont.Poppins500,
    fontWeight: '600',
  },
  titleText: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: moderateScale(20),
  },
  inputStyles: {
    marginVertical: scale(20),
  },
  card: {
    marginHorizontal: 20,
    backgroundColor: Colors.textLighestGrey,
    paddingHorizontal: moderateScale(15),
    paddingVertical: moderateScale(20),
    borderRadius: scale(10),
    shadowOffset: {
      height: scale(10),
      width: scale(5),
    },
    shadowColor: Colors.iconBackground,
    shadowOpacity: 1,
  },
  title: {
    color: Colors.iconBackground,
  },

  ordersListContent: {
    paddingBottom: verticalScale(12),
  },
  bottomControlPanel: {
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: scale(14),
    paddingTop: verticalScale(8),
    paddingBottom: verticalScale(10),
    gap: verticalScale(8),
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  printerButtonsRow: {
    flexDirection: 'row',
    gap: scale(10),
  },
  printerActionBtn: {
    flex: 1,
    paddingVertical: verticalScale(9),
    paddingHorizontal: scale(8),
    backgroundColor: 'rgb(255, 174, 26)',
    borderRadius: scale(8),
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: scale(6),
  },
  printerBtnText: {
    color: Colors.white,
    fontSize: scale(11),
    fontFamily: PoppinsFont.Poppins500,
    fontWeight: '600',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: scale(8),
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(6),
  },
  timeLabel: {
    fontSize: scale(11),
    fontFamily: PoppinsFont.Poppins500,
    color: '#4B5563',
    fontWeight: '600',
    flex: 1,
    marginRight: scale(6),
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
  },
  counterBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: Colors.white,
    height: scale(32),
    width: scale(32),
    borderRadius: scale(6),
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnText: {
    fontSize: scale(18),
    color: '#111827',
    fontWeight: '700',
    lineHeight: scale(20),
  },
  counterValueBox: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: Colors.white,
    height: scale(32),
    minWidth: scale(45),
    borderRadius: scale(6),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scale(6),
  },
  counterValueText: {
    fontSize: scale(13),
    color: '#111827',
    fontWeight: '700',
  },
});

export default NewOrdersScreen;
