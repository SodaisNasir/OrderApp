import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Modal,
  FlatList,
  ActivityIndicator,
  ScrollView,
  Alert,
  Image,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  DeviceEventEmitter,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSelector } from 'react-redux';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ThermalPrinter from 'react-native-thermal-printer';
import { Pusher } from '@pusher/pusher-websocket-react-native';
import { Colors } from '../../../important/Colors';
import { useLanguage } from '../../Localization/LanguageContext';
import LogoutModal from '../../Components/Modal/LogoutModal';
import TapToPayModal from '../../Components/Modal/TapToPayModal';
import TipModal from '../../Components/Modal/TipModal';

const CART_STORAGE_KEY = '@pos_cart_items';
const POS_TOKEN = 'as23rlkjadsnlkcj23qkjnfsDKJcnzdfb3353ads54vd3favaeveavgbqaerbVEWDSC';
const LOCATION_IQ_KEY = 'ff37d0c290fddc';
const DEFAULT_BRANCH_ID = '224';
const DEFAULT_BASE_URL = 'https://foodola.foodola.shop';

const getDynamicImageUrl = (imgPath, storeBaseUrl) => {
  if (!imgPath || typeof imgPath !== 'string') return null;
  const trimmed = imgPath.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const root = (storeBaseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const clean = trimmed.replace(/^\/+/, '');
  if (clean.toLowerCase().startsWith('admin_panel/uploads/')) {
    return `${root}/${clean}`;
  }
  if (clean.toLowerCase().startsWith('uploads/')) {
    return `${root}/admin_panel/${clean}`;
  }
  return `${root}/admin_panel/Uploads/${clean}`;
};

const SIDE_ICONS = [
  'format-list-bulleted',
  'chair-rolling',
  'home-outline',
  'cash-register',
];

const NUM_ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['0', ',', '×'],
];

const RIGHT_ACTIONS = [
  { type: 'plu' },
  { type: 'euro' },
  { type: 'confirm' },
  { type: 'preise' },
];

const parseDateString = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') {
    return null;
  }
  const trimmed = dateStr.trim();
  const parts = trimmed.split(/[\sT]+/);
  if (parts.length >= 2) {
    const [y, m, d] = parts[0].split('-').map(Number);
    const timeParts = parts[1].split(':').map(Number);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      return new Date(y, m - 1, d, timeParts[0] || 0, timeParts[1] || 0, timeParts[2] || 0);
    }
  }
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
};

const formatTimeAgo = (occupiedAt) => {
  if (!occupiedAt) {
    return null;
  }
  const occDate = parseDateString(occupiedAt);
  if (!occDate) {
    return null;
  }
  const now = new Date();
  const diffSec = Math.max(0, Math.floor((now.getTime() - occDate.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return `${hours}h ${minutes}m ${seconds}s`;
};

const TableCardItem = React.memo(({
  table,
  isSelected,
  onSelect,
  orderSummary,
  baseUrl,
}) => {
  const { t } = useLanguage();
  const isOccupied = table.status?.toLowerCase() === 'occupied';
  const [elapsed, setElapsed] = useState(() => (isOccupied ? formatTimeAgo(table.occupied_at) : null));
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    if (!isOccupied || !table.occupied_at) {
      setElapsed(null);
      return;
    }
    setElapsed(formatTimeAgo(table.occupied_at));
    const timer = setInterval(() => {
      setElapsed(formatTimeAgo(table.occupied_at));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOccupied, table.occupied_at]);

  const hasReservations = Array.isArray(table.today_reservations) && table.today_reservations.length > 0;
  const hasOrderItems =
    orderSummary &&
    (orderSummary.count > 0 || (orderSummary.priceFormatted && orderSummary.priceFormatted !== '0,00 €'));

  const imageUri = getDynamicImageUrl(table.table_image, baseUrl);

  return (
    <TouchableOpacity
      style={[
        styles.tableCard,
        isSelected && styles.tableCardSelected,
        isOccupied ? styles.tableCardOccupiedBorder : styles.tableCardAvailableBorder,
      ]}
      activeOpacity={0.8}
      onPress={() => onSelect(table)}>

      {/* Top-Left: Reservations Count Badge (website feature) */}
      {hasReservations && (
        <View style={styles.tableReservationBadge}>
          <Text style={styles.tableReservationBadgeText}>{table.today_reservations.length}</Text>
        </View>
      )}

      {/* Top-Right: Order Summary Badge (website feature: total | count items) */}
      {hasOrderItems && (
        <View style={styles.tableCardBadge}>
          <Text style={styles.tableCardBadgeText}>
            {orderSummary.count > 0
              ? `${orderSummary.priceFormatted} | ${orderSummary.count} items`
              : orderSummary.priceFormatted}
          </Text>
        </View>
      )}

      {/* Table Image from /admin_panel/Uploads/ (website feature) */}
      <View style={styles.tableImageContainer}>
        {imageUri && !imageError ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.tableImage}
            resizeMode="contain"
            onError={() => setImageError(true)}
          />
        ) : (
          <View style={styles.tableImageFallback}>
            <MaterialCommunityIcons
              name="table-chair"
              size={44}
              color={isSelected ? '#e53935' : '#777'}
            />
          </View>
        )}
      </View>

      {/* Table Name and Status Pill (website feature) */}
      <View style={styles.tableNameRow}>
        <Text
          style={[styles.tableNameText, isSelected && styles.tableNameTextSelected]}
          numberOfLines={1}>
          {table.table_name}
        </Text>
        <View
          style={[
            styles.statusPill,
            isOccupied ? styles.statusPillOccupied : styles.statusPillAvailable,
          ]}>
          <Text style={styles.statusPillText}>{isOccupied ? t('occupied') : t('available')}</Text>
        </View>
      </View>

      {/* Seats Capacity */}
      {table.seats ? (
        <Text style={[styles.tableSeatsText, isSelected && styles.tableSeatsTextSelected]}>
          {table.seats} {t('seatsLabel')}{table.min && table.maximum ? ` (${table.min}-${table.maximum})` : ''}
        </Text>
      ) : null}

      {/* Live Occupied Timer Badge: updates every second (website feature) */}
      {isOccupied && elapsed ? (
        <View style={styles.occupiedTimePill}>
          <MaterialCommunityIcons name="clock-outline" size={12} color="#fff" style={{ marginRight: 4 }} />
          <Text style={styles.occupiedTimePillText} numberOfLines={1}>
            {t('occupiedAgo', { time: elapsed })}
          </Text>
        </View>
      ) : (
        <View style={styles.availableSpacer} />
      )}
    </TouchableOpacity>
  );
});

const NumpadScreen = ({ navigation }) => {
  const { t } = useLanguage();
  const pusherSocketIdRef = useRef('914467.3149093');
  const isLocalSyncRef = useRef(false);
  const selectedTableIdRef = useRef(null);
  const [inputVal, setInputVal] = useState('');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [deals, setDeals] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loading, setLoading] = useState(true);

  const reduxAccount = useSelector(state => state.auth?.GetAccount);
  const currentUser = useSelector(state => state.auth?.userDetails);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const initialBaseUrl = reduxAccount?.base_url
    ? reduxAccount.base_url.replace(/\/+$/, '')
    : DEFAULT_BASE_URL;

  const [baseUrl, setBaseUrl] = useState(initialBaseUrl);
  const [branchId, setBranchId] = useState(DEFAULT_BRANCH_ID);

  // Delivery / Pickup (Order Details) state
  const [orderDetailsVisible, setOrderDetailsVisible] = useState(false);
  const [orderType, setOrderType] = useState('delivery'); // 'pickup' | 'delivery'
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [areas, setAreas] = useState([]);
  const [selectedArea, setSelectedArea] = useState(null);
  const [streetQuery, setStreetQuery] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [streetSuggestions, setStreetSuggestions] = useState([]);
  const [isSearchingStreet, setIsSearchingStreet] = useState(false);
  const [userPickerVisible, setUserPickerVisible] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [areaPickerVisible, setAreaPickerVisible] = useState(false);
  const [areaSearchQuery, setAreaSearchQuery] = useState('');
  const streetSearchTimeoutRef = useRef(null);

  const handleResetCustomer = () => {
    setSelectedUser(null);
    setSelectedArea(null);
    setStreetQuery('');
    setHouseNo('');
    setStreetSuggestions([]);
    setUserSearchQuery('');
    setAreaSearchQuery('');
  };

  // Tables state
  const [tablesModalVisible, setTablesModalVisible] = useState(false);
  const [tables, setTables] = useState([]);
  const [tableOrders, setTableOrders] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [loadingTables, setLoadingTables] = useState(false);

  const [cartItems, setCartItems] = useState([]);
  const [expandedCartItems, setExpandedCartItems] = useState({});
  const [checkedTableItems, setCheckedTableItems] = useState({});
  const toggleTableItemCheck = itemId => {
    setCheckedTableItems(prev => ({ ...prev, [itemId]: !prev[itemId] }));
  };
  const toggleCartItemExpand = itemId => {
    setExpandedCartItems(prev => ({ ...prev, [itemId]: !prev[itemId] }));
  };
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productAddonQtys, setProductAddonQtys] = useState({});
  const [productSelectedDressings, setProductSelectedDressings] = useState([]);
  const [productSelectedType, setProductSelectedType] = useState(null);

  // Cart summary, tax & shipping states (matching foodola-pos)
  const [additionalDiscount, setAdditionalDiscount] = useState('');
  const [isShippingEnabled, setIsShippingEnabled] = useState(false);
  const [shippingCost, setShippingCost] = useState('0.00');
  const [paymentType, setPaymentType] = useState('cash'); // 'cash' | 'online'
  const [tipAmount, setTipAmount] = useState(0);
  const [splitTipAmount, setSplitTipAmount] = useState(0);
  const [tipModalState, setTipModalState] = useState({
    visible: false,
    mode: 'order', // 'order' | 'split'
  });
  const [tapToPayState, setTapToPayState] = useState({
    visible: false,
    mode: null, // 'order' | 'split'
    amount: '0.00',
    branchId: '',
  });
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);


  // deal modal state: { [item_id]: { prod, addons, type, dressing } }
  const [dealModalVisible, setDealModalVisible] = useState(false);
  const [selectedDeal, setSelectedDeal] = useState(null);

  // Edit Price dialog (matching foodola-pos)
  const [priceDialog, setPriceDialog] = useState({
    visible: false,
    item: null,
    price: '',
  });

  // Split Order states (matching foodola-pos)
  const [splitModalVisible, setSplitModalVisible] = useState(false);
  const [selectedSplitItems, setSelectedSplitItems] = useState([]);
  const [splitPaymentType, setSplitPaymentType] = useState('cash'); // 'cash' | 'online'
  const [isPlacingSplitOrder, setIsPlacingSplitOrder] = useState(false);
  const [isSendingKitchenSlip, setIsSendingKitchenSlip] = useState(false);
  const [dealSelections, setDealSelections] = useState({});

  useEffect(() => {
    loadSavedCart();
    fetchInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSavedCart = async () => {
    try {
      const saved = await AsyncStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setCartItems(parsed);
        }
      }
    } catch (e) {
      console.log('Error reading cart storage:', e);
    }
  };

  const persistCart = async (items) => {
    try {
      await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.log('Error saving cart storage:', e);
    }
  };

  const syncTableOrder = async (tblId, items) => {
    if (!tblId) {return;}
    try {
      const payloadDetails = items.map(it => {
        if (it.product?.isDeal || it.isDeal) {
          return {
            is_deal: 'yes',
            deal_id: String(it.product?.id || it.deal_id || ''),
            deal_name: it.product?.name || it.deal_name || '',
            deal_price: String(it.customPrice != null ? it.customPrice : (it.unitPrice || it.product?.price || '0')),
            custom_price: it.customPrice != null ? String(it.customPrice) : null,
            deal_qty: it.quantity,
            deal_items: it.deal_items || [],
            total: String(it.totalPrice || it.unitPrice || '0'),
            quantity: it.quantity,
            priceWithAddons: parseFloat(it.unitPrice) || 0,
          };
        }
        if (it.rawTableItem) {
          return {
            ...it.rawTableItem,
            price: String(it.customPrice != null ? it.customPrice : (it.unitPrice || it.rawTableItem.price || '0')),
            custom_price: it.customPrice != null ? String(it.customPrice) : (it.rawTableItem.custom_price || null),
            quantity: it.quantity,
            priceWithAddons: parseFloat(it.unitPrice) || 0,
          };
        }
        return {
          id: String(it.product?.id || ''),
          addon_id: '0',
          type_id: it.type?.ts_id ? String(it.type.ts_id) : '-1',
          dressing_id: it.dressing?.ds_id ? String(it.dressing.ds_id) : '-1',
          sub_category_id: it.product?.sub_category_id || '',
          time_id: null,
          name: it.product?.name || '',
          sku_id: String(it.product?.sku_id || ''),
          description: it.product?.description || '',
          cost: it.product?.cost || '0',
          price: String(it.customPrice != null ? it.customPrice : (it.unitPrice || it.product?.price || '0')),
          custom_price: it.customPrice != null ? String(it.customPrice) : null,
          discount: '0',
          qty: '100000',
          tax: '7',
          for_deal_only: '0',
          img: it.product?.img || '',
          features: 'Yes',
          status: 'Active',
          addons: it.addons || [],
          types: it.type ? [it.type] : [],
          dressings: it.dressing ? [it.dressing] : [],
          category_id: it.product?.category_id || '',
          quantity: it.quantity,
          priceWithAddons: parseFloat(it.unitPrice) || 0,
        };
      });

      const { bUrl: resolvedUrl, bId: resolvedBranch } = await resolveBaseUrlAndBranch();
      const bUrl = resolvedUrl || baseUrl || DEFAULT_BASE_URL;
      const bId =
        selectedTable?.branch_id
          ? String(selectedTable.branch_id)
          : branchId || resolvedBranch || DEFAULT_BRANCH_ID;
      isLocalSyncRef.current = true;
      const formBody = [
        `token=${encodeURIComponent(POS_TOKEN)}`,
        `tbl_id=${encodeURIComponent(tblId)}`,
        `branch_id=${encodeURIComponent(bId)}`,
        `order_details=${encodeURIComponent(JSON.stringify(payloadDetails))}`,
        `device_id=${encodeURIComponent('orderapp-mobile-pos')}`,
        `socket_id=${encodeURIComponent(pusherSocketIdRef.current || '914467.3149093')}`,
      ].join('&');

      await fetch(`${bUrl}/API/POS/add_table_order.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: formBody,
      });

      await fetchTablesData(bUrl, bId, true);
    } catch (e) {
      console.log('Error syncing table order:', e);
    } finally {
      setTimeout(() => {
        isLocalSyncRef.current = false;
      }, 600);
    }
  };

  const changeTableStatus = async (tableId, status) => {
    try {
      const now = new Date();
      const formattedTime =
        now.getFullYear() + '-' +
        String(now.getMonth() + 1).padStart(2, '0') + '-' +
        String(now.getDate()).padStart(2, '0') + ' ' +
        String(now.getHours()).padStart(2, '0') + ':' +
        String(now.getMinutes()).padStart(2, '0') + ':' +
        String(now.getSeconds()).padStart(2, '0');

      const bUrl = baseUrl || DEFAULT_BASE_URL;
      const body = [
        `token=${encodeURIComponent(POS_TOKEN)}`,
        `table_id=${encodeURIComponent(tableId)}`,
        `time=${encodeURIComponent(formattedTime)}`,
        `status=${encodeURIComponent(status)}`,
      ].join('&');

      await fetch(`${bUrl}/API/POS/change_table_status.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body,
      });

      setTables(prev =>
        prev.map(t =>
          String(t.id) === String(tableId)
            ? { ...t, status, occupied_at: status === 'occupied' ? formattedTime : null }
            : t,
        ),
      );
      if (selectedTable && String(selectedTable.id) === String(tableId)) {
        setSelectedTable(prev =>
          prev ? { ...prev, status, occupied_at: status === 'occupied' ? formattedTime : null } : null,
        );
      }
    } catch (e) {
      console.log('Error changing table status:', e);
    }
  };

  const clearTableOrder = async (tableId) => {
    try {
      isLocalSyncRef.current = true;
      const { bUrl: resolvedUrl, bId: resolvedBranch } = await resolveBaseUrlAndBranch();
      const bUrl = resolvedUrl || baseUrl || DEFAULT_BASE_URL;
      const bId =
        selectedTable?.branch_id
          ? String(selectedTable.branch_id)
          : branchId || resolvedBranch || DEFAULT_BRANCH_ID;
      const body = [
        `token=${encodeURIComponent(POS_TOKEN)}`,
        `tbl_id=${encodeURIComponent(tableId)}`,
        `table_id=${encodeURIComponent(tableId)}`,
        `branch_id=${encodeURIComponent(bId)}`,
        `device_id=${encodeURIComponent('orderapp-mobile-pos')}`,
        `socket_id=${encodeURIComponent(pusherSocketIdRef.current || '914467.3149093')}`,
      ].join('&');
      const res = await fetch(`${bUrl}/API/POS/clear_order.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body,
      });
      const raw = await res.text();
      console.log('clear_order.php response:', res.status, raw);
      await changeTableStatus(tableId, 'available');
      await fetchTablesData(bUrl, bId, true);
    } catch (e) {
      console.log('Error clearing table order:', e);
    } finally {
      setTimeout(() => {
        isLocalSyncRef.current = false;
      }, 600);
    }
  };

  const printPosOrderReceipt = async ({
    orderId,
    items,
    table,
    typeOfOrder,
    payType,
    customer,
    street,
    houseNumber,
    area,
    subtotalAmt,
    discountAmt,
    deliveryAmt,
    tax7Amt,
    tax19Amt,
    totalAmt,
  }) => {
    try {
      const printerMac = await AsyncStorage.getItem('selectedPrinterMac');
      if (!printerMac) {
        console.log('Auto-print skipped: no selectedPrinterMac');
        return false;
      }

      const authDetailsStr = await AsyncStorage.getItem('AuthDetails');
      const authData = authDetailsStr ? JSON.parse(authDetailsStr) : {};

      const shopName = authData?.name || authData?.url || 'Foodola';
      const shopAddress = authData?.address || '';
      const shopPhone = authData?.phone || '';

      const now = new Date();
      const dateStr = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const customerName = customer?.name || '';
      const customerPhone = customer?.phone || '';
      const streetLine = [street || customer?.street || '', houseNumber || customer?.house_no || '']
        .filter(Boolean)
        .join(' ');
      const cityLine = [area?.postal_code || customer?.postal_code || '', area?.city || customer?.city || '']
        .filter(Boolean)
        .join(' - ');
      const formattedAddress = [streetLine, cityLine].filter(Boolean).join(', ');

      const orderTypeLabel = table
        ? `Table: ${table.table_name || table.id}`
        : typeOfOrder === 'pickup'
          ? 'Pickup'
          : 'Delivery';
      const payKey = String(payType).toLowerCase();
      const paymentLabel = payKey === 'cash' ? 'Cash' : 'Online (NFC)';

      let receiptText = '';
      receiptText += `[C]<b><font size='tall'>${shopName}</font></b>\n`;
      if (shopAddress) {
        receiptText += `[C]${shopAddress}\n`;
      }
      if (shopPhone) {
        receiptText += `[C]Tel: ${shopPhone}\n`;
      }
      if (orderId) {
        receiptText += `[C]<b>Order#: ${orderId}</b>\n`;
      }
      receiptText += '------------------------------------------------\n';
      receiptText += `[C]${dateStr}\n`;
      if (customerPhone) {
        receiptText += `[C]<b>${customerPhone}</b>\n`;
      }
      if (customerName) {
        receiptText += `[C]<b>${customerName}</b>\n`;
      }
      if (!table && typeOfOrder === 'delivery' && formattedAddress) {
        receiptText += `[C]Address: ${formattedAddress}\n`;
      }
      receiptText += `[C]Order type: ${orderTypeLabel}\n`;
      receiptText += `[C]Payment method: ${paymentLabel}\n`;
      receiptText += '------------------------------------------------\n';

      receiptText += `[C]<b><font size='normal'>Order details</font></b>\n`;
      receiptText += '------------------------------------------------\n';
      receiptText += '<b>CROWD  ARTICLE                                 PRICE</b>\n';
      receiptText += '------------------------------------------------\n';

      (items || []).forEach(item => {
        const qty = Number(item.quantity) || 1;
        const details = calculateItemDetails(item);
        const unitOrCustom = item.customPrice != null
          ? parseFloat(item.customPrice)
          : parseFloat(item.unitPrice || details.itemTotal || item.product?.price || 0);
        const linePrice = (Number.isFinite(unitOrCustom) ? unitOrCustom : 0) * qty;
        const name = item.product?.name || item.deal_name || item.name || 'Artikel';
        const maxChars = 30;
        const firstLine = name.substring(0, maxChars);
        const secondLine = name.substring(maxChars);

        receiptText += `[L]<b>x${qty}    ${firstLine}[R]€${linePrice.toFixed(2)}</b>\n`;
        if (secondLine.length > 0) {
          receiptText += `[L]        ${secondLine}\n`;
        }
        receiptText += '[L]\n';

        const isDealItem = item.product?.isDeal || item.isDeal || item.is_deal === 'yes';
        if (isDealItem && Array.isArray(item.deal_items)) {
          item.deal_items.forEach(di => {
            (di.items_products || []).forEach(prod => {
              receiptText += `[L]<b>  ${prod.prod_name || ''}</b>\n`;
              (prod.addons || []).forEach(a => {
                receiptText += `[L]        <b>+ x${a.quantity || 1} ${a.as_name}</b>\n`;
              });
              (prod.types || []).forEach(tp => {
                if (tp.ts_name) {
                  receiptText += `[L]        <b>+ ${tp.ts_name}</b>\n`;
                }
              });
              (prod.dressing || []).forEach(dr => {
                if (dr.dressing_name) {
                  receiptText += `[L]        <b>+ ${dr.dressing_name}</b>\n`;
                }
              });
            });
          });
        } else {
          (item.addons || []).forEach(a => {
            receiptText += `[L]        <b>+ x${a.quantity || 1} ${a.as_name}</b>\n`;
          });
          const itemTypes = item.types || (item.type ? [item.type] : []);
          itemTypes.forEach(tp => {
            if (tp?.ts_name) {
              receiptText += `[L]        <b>+ ${tp.ts_name}</b>\n`;
            }
          });
          const itemDressings = item.dressings || (item.dressing ? [item.dressing] : []);
          itemDressings.forEach(dr => {
            if (dr?.dressing_name) {
              receiptText += `[L]        <b>+ ${dr.dressing_name}</b>\n`;
            }
          });
        }

        receiptText += '------------------------------------------------\n';
      });

      const actualVal = parseFloat(subtotalAmt) || 0;
      const discVal = parseFloat(discountAmt) || 0;
      const delivVal = parseFloat(deliveryAmt) || 0;
      const t7Val = parseFloat(tax7Amt) || 0;
      const t19Val = parseFloat(tax19Amt) || 0;
      const totVal = parseFloat(totalAmt) || 0;

      receiptText += `[L]<b>Actual price:</b>[R]<b>€${actualVal.toFixed(2)}</b>\n`;
      receiptText += `[L]<b>Discount:</b>[R]<b>${discVal > 0 ? `-${discVal.toFixed(2)} €` : '€0.00'}</b>\n`;
      receiptText += `[L]<b>Delivery:</b>[R]<b>€${delivVal.toFixed(2)}</b>\n`;
      receiptText += `[L]<b>VAT (7%):</b>[R]<b>€${t7Val.toFixed(2)}</b>\n`;
      receiptText += `[L]<b>VAT (19%):</b>[R]<b>€${t19Val.toFixed(2)}</b>\n`;
      receiptText += '------------------------------------------------\n';
      receiptText += `[L]<b><font size='tall'>In total:</font></b>[R]<b><font size='tall'>€${totVal.toFixed(2)}</font></b>\n`;
      receiptText += '================================================\n\n';
      receiptText += `[C]<b><font size='normal'>Thank you for your purchase!</font></b>\n\n`;
      if (orderId) {
        receiptText += `[C]<qrcode size='70'>${orderId}</qrcode>\n\n\n`;
      } else {
        receiptText += '\n\n';
      }

      await ThermalPrinter.printBluetooth({
        payload: receiptText,
        macAddress: printerMac,
        printerWidthMM: 80,
        printerNbrCharactersPerLine: 48,
        autoCut: true,
      });
      return true;
    } catch (printErr) {
      console.log('Auto-print failed:', printErr);
      return false;
    }
  };

  const validateOrderBeforeSubmit = () => {
    if (cartItems.length === 0) {
      Alert.alert(t('notice'), t('cartIsEmpty'));
      return false;
    }

    const discNum = parseFloat(additionalDiscount) || 0;
    if (discNum > rawCartTotal) {
      Alert.alert(
        t('invalidDiscountTitle'),
        `${t('discount')}: Max. €${rawCartTotal.toFixed(2)}`,
      );
      return false;
    }
    if (discNum < 0) {
      Alert.alert(t('invalidDiscountTitle'), t('invalidDiscountMsg'));
      return false;
    }

    if (!selectedTable) {
      if (orderType === 'pickup') {
        if (!selectedUser) {
          Alert.alert(t('customerMissingTitle'), t('pickupCustomerMissingMsg'));
          setOrderDetailsVisible(true);
          return false;
        }
      } else if (orderType === 'delivery') {
        if (!selectedUser) {
          Alert.alert(t('customerMissingTitle'), t('deliveryCustomerMissingMsg'));
          setOrderDetailsVisible(true);
          return false;
        }
        if (!selectedArea) {
          Alert.alert(t('areaMissingTitle'), t('areaMissingMsg'));
          setOrderDetailsVisible(true);
          return false;
        }
        if (!streetQuery && !selectedUser?.street) {
          Alert.alert(t('streetMissingTitle'), t('streetMissingMsg'));
          setOrderDetailsVisible(true);
          return false;
        }
        if (!houseNo && !selectedUser?.house_no) {
          Alert.alert(t('houseNoMissingTitle'), t('houseNoMissingMsg'));
          setOrderDetailsVisible(true);
          return false;
        }
      }
    }

    return true;
  };

  const handlePlaceOrder = async () => {
    if (!validateOrderBeforeSubmit()) {
      return;
    }

    if (paymentType === 'online') {
      const { bId } = await resolveBaseUrlAndBranch();
      const effectiveBranchId = selectedTable?.branch_id
        ? String(selectedTable.branch_id)
        : selectedArea?.branch_id
          ? String(selectedArea.branch_id)
          : String(bId);
      setTapToPayState({
        visible: true,
        mode: 'order',
        amount: String(grandTotal),
        branchId: effectiveBranchId,
      });
      return;
    }

    await submitPlaceOrder(null);
  };

  const submitPlaceOrder = async (stripePaymentIntentId = null) => {
    const discNum = parseFloat(additionalDiscount) || 0;
    setIsPlacingOrder(true);
    const { bUrl, bId } = await resolveBaseUrlAndBranch();

    try {
      const orderDetailsPayload = cartItems.map(item => {
        if (item.product?.isDeal || item.isDeal) {
          return {
            is_deal: 'yes',
            deal_id: String(item.product?.id || item.deal_id || ''),
            deal_name: item.product?.name || item.deal_name || '',
            deal_price: String(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || '0')),
            custom_price: item.customPrice != null ? String(item.customPrice) : null,
            deal_qty: item.quantity,
            deal_items: item.deal_items || [],
            total: String(item.totalPrice || item.unitPrice || '0'),
          };
        }
        const prod = item.product || {};
        return {
          ...prod,
          ...item,
          id: prod.id || item.id,
          name: prod.name || item.name || '',
          price: item.customPrice != null ? String(item.customPrice) : (item.unitPrice || prod.price),
          custom_price: item.customPrice != null ? String(item.customPrice) : null,
          qty: item.quantity,
          is_deal: 'no',
          dressings: [],
          dressing: item.dressing ? [item.dressing] : [],
          addons: item.addons || [],
        };
      });

      // Item discounts total (foodola-pos calculateTotalDiscount formula)
      const itemDiscountsTotal = cartItems.reduce((acc, item) => {
        if (item.product?.isDeal || item.isDeal) {return acc;}
        const disc = Number(item.discount || item.product?.discount || 0);
        if (disc > 0) {
          const p = Number(item.unitPrice || item.product?.price || 0);
          const discAmount = p * (disc / 100);
          return acc + discAmount * (Number(item.quantity) || 1);
        }
        return acc;
      }, 0);
      const totalCombinedDiscount = (itemDiscountsTotal + discNum).toFixed(2);

      const effectiveBranchId = selectedTable?.branch_id
        ? String(selectedTable.branch_id)
        : selectedArea?.branch_id
          ? String(selectedArea.branch_id)
          : String(bId);
      const params = {
        token: POS_TOKEN,
        platform: 'pos',
        branch_id: effectiveBranchId,
        user_id: selectedUser ? String(selectedUser.id) : effectiveBranchId,
        payment_type: paymentType,
        payment_status: 'paid',
        order_status: 'pending',
        payment_method:
          paymentType === 'cash'
            ? 'Cash on delivery'
            : stripePaymentIntentId
              ? 'Stripe Tap to Pay (NFC)'
              : 'online',
        ...(stripePaymentIntentId ? { stripe_payment_intent_id: stripePaymentIntentId } : {}),
        total_amount: String(grandTotal),
        tip: (paymentType === 'online' ? tipAmount : 0).toFixed(2),
        total_netto_tax: String(nettoTotal),
        total_metto_tax: String(mettoTotal),
        additional_pos_discount: discNum.toFixed(2),
        total_discount: String(totalCombinedDiscount),
        order_details: JSON.stringify(orderDetailsPayload),
      };

      if (selectedTable) {
        params.table_id = String(selectedTable.id);
      } else {
        params.order_type = orderType;
        params.shipping_cost = isShippingEnabled ? String(shippingCost) : '0';
        params.shipping = isShippingEnabled ? '1' : '0';
        if (orderType === 'delivery') {
          params.street = streetQuery || (selectedUser?.street || '');
          params.house_no = houseNo || (selectedUser?.house_no || '');
          params.postal_code = selectedArea?.postal_code || (selectedUser?.postal_code || '');
          params.city = selectedArea?.city || (selectedUser?.city || '');
        }
      }

      const formData = new FormData();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          formData.append(k, String(v));
        }
      });

      const res = await fetch(`${bUrl}/API/POS/place_order.php`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
        },
        body: formData,
      });

      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        console.log('Non-JSON response from place_order.php:', res.status, rawText);
        const cleanErr = String(rawText || '')
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 220);
        Alert.alert(
          'Fehler beim Bestellen',
          `Server-Antwort ungültig (Status ${res.status}, table=${params.table_id || 'none'}, branch=${params.branch_id}, tblBranch=${selectedTable?.branch_id || '?'}, url=${bUrl}).${cleanErr ? `\n${cleanErr}` : ''}`,
        );
        return;
      }
      if (data && (data.status === true || data.status === 'true' || data.statusCode === 200 || data.order_id)) {
        const placedOrderId = data.order_id || data.id || data.data?.order_id || data.data?.id || '';
        await printPosOrderReceipt({
          orderId: placedOrderId,
          items: cartItems,
          table: selectedTable,
          typeOfOrder: orderType,
          payType: paymentType,
          customer: selectedUser,
          street: streetQuery,
          houseNumber: houseNo,
          area: selectedArea,
          subtotalAmt: rawCartTotal,
          discountAmt: totalCombinedDiscount,
          deliveryAmt: !selectedTable && isShippingEnabled ? shippingCost : 0,
          tax7Amt: nettoTotal,
          tax19Amt: mettoTotal,
          totalAmt: grandTotal,
        });

        Alert.alert(
          'Erfolg',
          selectedTable
            ? `Bestellung für Tisch "${selectedTable.table_name}" erfolgreich aufgegeben!`
            : 'Bestellung erfolgreich aufgegeben!',
        );

        if (selectedTable) {
          await clearTableOrder(selectedTable.id);
          setSelectedTable(null);
        } else {
          await AsyncStorage.removeItem(CART_STORAGE_KEY);
        }
        setCartItems([]);
        setAdditionalDiscount('');
        setTipAmount(0);
        setPaymentType('cash');
        setIsShippingEnabled(false);
        setShippingCost('0.00');
        setOrderDetailsVisible(false);
        handleResetCustomer();
        fetchTablesData();
      } else {
        const errMsg = data?.message || data?.msg || data?.error || 'Bestellung konnte nicht aufgegeben werden.';
        Alert.alert('Fehler beim Bestellen', errMsg);
      }
    } catch (err) {
      console.log('Error placing order:', err);
      Alert.alert('Netzwerkfehler', 'Verbindung zum Server fehlgeschlagen. Bitte prüfen Sie Ihre Verbindung.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const saveCart = (items) => {
    if (selectedTable) {
      const existingIds = new Set(cartItems.map(it => it.id));
      const newlyAddedIds = items.filter(it => !existingIds.has(it.id)).map(it => it.id);
      if (newlyAddedIds.length > 0) {
        setCheckedTableItems(prev => {
          const next = { ...prev };
          newlyAddedIds.forEach(id => {
            next[id] = true;
          });
          return next;
        });
      }
    }
    setCartItems(items);
    if (selectedTable) {
      if (items.length > 0 && selectedTable.status?.toLowerCase() !== 'occupied') {
        changeTableStatus(selectedTable.id, 'occupied');
      }
      syncTableOrder(selectedTable.id, items);
    } else {
      persistCart(items);
    }
  };

  const resolveBaseUrlAndBranch = async () => {
    let bUrl = reduxAccount?.base_url
      ? reduxAccount.base_url.replace(/\/+$/, '')
      : DEFAULT_BASE_URL;
    let bId = DEFAULT_BRANCH_ID;
    try {
      const pdfBase = await AsyncStorage.getItem('PdfBaseUrl');
      if (pdfBase) {
        bUrl = pdfBase.replace(/\/+$/, '');
      } else {
        const storedBase = await AsyncStorage.getItem('baseUrl');
        if (storedBase) {
          bUrl = storedBase.replace(/\/Laravel\/api\/?$/i, '').replace(/\/+$/, '');
        }
      }
      const storedUser = await AsyncStorage.getItem('user');
      if (storedUser) {
        const u = JSON.parse(storedUser);
        if (u.branch_id) {
          bId = String(u.branch_id);
        } else if (u.id && String(u.id).length > 2) {
          bId = String(u.id);
        }
      }
      const auth = await AsyncStorage.getItem('AuthDetails');
      if (auth) {
        const parsed = JSON.parse(auth);
        if (parsed.base_url && !pdfBase) {
          bUrl = parsed.base_url.replace(/\/+$/, '');
        }
        if (parsed.branch_id) {
          bId = String(parsed.branch_id);
        }
      }
    } catch (e) {
      console.log('Error reading base url/branch:', e);
    }
    setBaseUrl(bUrl);
    setBranchId(bId);
    return { bUrl, bId };
  };

  const fetchTablesData = async (customBUrl, customBId, silent = false) => {
    let bUrl = customBUrl || baseUrl || DEFAULT_BASE_URL;
    let bId = customBId || branchId || DEFAULT_BRANCH_ID;
    if (!silent) {
      setLoadingTables(true);
    }
    try {
      const fetchTablesFor = async (targetUrl, targetBranch) => {
        try {
          const body = `token=${encodeURIComponent(POS_TOKEN)}&branch_id=${encodeURIComponent(targetBranch)}`;
          const res = await fetch(`${targetUrl}/API/POS/get_tables.php`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'Accept': 'application/json',
            },
            body,
          });
          const json = await res.json();
          if (Array.isArray(json) && json.length > 0) {
            return json;
          }
          if (Array.isArray(json?.data) && json.data.length > 0) {
            return json.data;
          }
          return null;
        } catch (e) {
          return null;
        }
      };

      // 1. Try with currently configured URL and branch
      let tblRes = await fetchTablesFor(bUrl, bId);

      // 2. If no tables returned, fallback to DEFAULT_BRANCH_ID ('224')
      if (!tblRes && bId !== DEFAULT_BRANCH_ID) {
        tblRes = await fetchTablesFor(bUrl, DEFAULT_BRANCH_ID);
        if (tblRes) {
          bId = DEFAULT_BRANCH_ID;
          setBranchId(DEFAULT_BRANCH_ID);
        }
      }

      // 3. If still no tables, fallback to DEFAULT_BASE_URL (foodola.foodola.shop) & branch 224 for tables only
      if (!tblRes && bUrl !== DEFAULT_BASE_URL) {
        const demoTables = await fetchTablesFor(DEFAULT_BASE_URL, DEFAULT_BRANCH_ID);
        if (demoTables) {
          tblRes = demoTables;
        }
      }

      // Fetch table orders
      let ordRes = [];
      try {
        const ordResponse = await fetch(`${bUrl}/API/POS/get_tables_orders.php`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json',
          },
          body: `token=${encodeURIComponent(POS_TOKEN)}`,
        });
        ordRes = await ordResponse.json();
      } catch (e) {
        ordRes = [];
      }

      if (Array.isArray(tblRes) && tblRes.length > 0) {
        setTables(tblRes);
        if (selectedTable) {
          const fresh = tblRes.find(t => String(t.id) === String(selectedTable.id));
          if (fresh) {
            setSelectedTable(prev => ({ ...prev, ...fresh }));
          }
        }
      } else {
        setTables([]);
      }
      if (Array.isArray(ordRes)) {
        setTableOrders(ordRes);
      }
    } catch (e) {
      console.log('Error fetching tables:', e);
    } finally {
      setLoadingTables(false);
    }
  };

  const fetchInitialData = async () => {
    const { bUrl, bId } = await resolveBaseUrlAndBranch();
    fetchTablesData(bUrl, bId);

    const commonFormBody = `token=${encodeURIComponent(POS_TOKEN)}&branch_id=${encodeURIComponent(bId)}`;

    Promise.all([
      fetch(`${bUrl}/API/POS/get_all_products.php`)
        .then(res => res.json())
        .catch(() => []),
      fetch(`${bUrl}/API/POS/get_categories.php`)
        .then(res => res.json())
        .catch(() => []),
      fetch(`${bUrl}/API/getAll_subcategories.php`)
        .then(res => res.json())
        .catch(() => []),
      fetch(`${bUrl}/API/POS/get_deals.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: `token=${encodeURIComponent(POS_TOKEN)}`,
      })
        .then(res => res.json())
        .catch(() => []),
      fetch(`${bUrl}/API/POS/getareas.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: commonFormBody,
      })
        .then(res => res.json())
        .catch(() => []),
      fetch(`${bUrl}/API/POS/get_users.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: commonFormBody,
      })
        .then(res => res.json())
        .catch(() => []),
    ])
      .then(([prods, cats, subcats, dealsData, areasData, usersData]) => {
        if (Array.isArray(prods)) {setProducts(prods);}
        if (Array.isArray(cats)) {setCategories(cats);}
        if (Array.isArray(subcats)) {setSubcategories(subcats);}
        if (dealsData && Array.isArray(dealsData.deals_data)) {
          const normalized = dealsData.deals_data.map(d => ({
            id: String(d.deal_id),
            name: d.deal_name || 'Deal',
            price: d.deal_price || '0.00',
            img: d.deal_image || '',
            isDeal: true,
            deal_items: d.deal_items || [],
          }));
          setDeals(normalized);
        }
        if (Array.isArray(areasData)) {
          setAreas(areasData);
        }
        if (Array.isArray(usersData)) {
          setUsers(usersData);
        }
      })
      .catch(err => {
        console.log('Data fetch error:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const handleKeyPress = useCallback((val) => {
    setInputVal(prev => prev + val);
  }, []);

  const handleBackspace = useCallback(() => {
    setInputVal(prev => prev.slice(0, -1));
  }, []);

  const handleConfirmSKU = () => {
    if (!inputVal) {return;}
    const query = inputVal.trim();
    const matches = products.filter(p => String(p.sku_id).trim() === query);

    if (matches.length === 0) {
      Alert.alert(t('notFoundTitle'), t('skuNotFoundMsg', { sku: inputVal }));
      return;
    }

    const matchedProduct =
      matches.find(
        p =>
          (p.addons && p.addons.length > 0) ||
          (p.types && p.types.length > 0) ||
          (p.dressings && p.dressings.length > 0),
      ) || matches[0];

    handleProductSelection(matchedProduct);
  };

  const getNormalizedDealGroups = (arr, dataKey, idKey) => {
    if (!Array.isArray(arr) || arr.length === 0) {
      return [];
    }
    // Already grouped: [{ ao_id, ao_title, ao_data: [...] }] or [{ type_id, type_data: [...] }]
    if (arr.some(g => Array.isArray(g?.[dataKey]))) {
      return arr;
    }
    // Flat array: [{ as_id, as_name, ... }]
    return [
      {
        [idKey]: 'default',
        ao_title: arr[0]?.ao_title || 'Addons',
        type_title: arr[0]?.type_title || 'Types',
        dressing_title: arr[0]?.dressing_title || 'Dressing',
        [dataKey]: arr,
      },
    ];
  };

  const computeDealAddonFreeMap = (addonsMap, addonOrder = [], freeLimit = 0) => {
    const freeMap = {};
    if (!freeLimit || freeLimit <= 0) {
      return freeMap;
    }
    let remaining = freeLimit;
    for (const asId of addonOrder) {
      if (remaining <= 0) {
        break;
      }
      const curFree = freeMap[asId] || 0;
      const maxQty = addonsMap[asId]?.quantity || 0;
      if (curFree < maxQty) {
        freeMap[asId] = curFree + 1;
        remaining -= 1;
      }
    }
    // Fallback if order array missed any selected addons
    if (remaining > 0) {
      Object.keys(addonsMap).forEach(asId => {
        if (remaining <= 0) {
          return;
        }
        const maxQty = addonsMap[asId]?.quantity || 0;
        const curFree = freeMap[asId] || 0;
        const canGive = Math.min(remaining, maxQty - curFree);
        if (canGive > 0) {
          freeMap[asId] = curFree + canGive;
          remaining -= canGive;
        }
      });
    }
    return freeMap;
  };

  const calculateDealTotal = useMemo(() => {
    if (!selectedDeal) {return '0.00';}
    let total = parseFloat(selectedDeal.price) || 0;

    (selectedDeal.deal_items || []).forEach(item => {
      const sel = dealSelections[item.item_id] || {};
      if (sel.type) {
        total += parseFloat(sel.type.price) || 0;
      }
      const dressingsList = Array.isArray(sel.dressings)
        ? sel.dressings
        : sel.dressing
          ? [sel.dressing]
          : [];
      dressingsList.forEach(d => {
        total += parseFloat(d?.price) || 0;
      });

      const addonsMap = sel.addons || {};
      const freeLimit = parseInt(item.num_of_free_items, 10) || 0;
      const freeMap = computeDealAddonFreeMap(addonsMap, sel.addonOrder || [], freeLimit);
      Object.values(addonsMap).forEach(a => {
        const qty = a.quantity || 0;
        const freeQty = freeMap[a.as_id] || 0;
        const paidQty = Math.max(0, qty - freeQty);
        const price = parseFloat(a.as_price) || 0;
        total += paidQty * price;
      });
    });

    return total.toFixed(2);
  }, [selectedDeal, dealSelections]);

  const addDealToCart = (deal, selections, calculatedUnitPrice) => {
    const sel = selections || {};
    const unitPrice = calculatedUnitPrice || calculateDealTotal || deal.price;

    const existingIndex = cartItems.findIndex(
      item =>
        item.product?.isDeal &&
        String(item.product?.id) === String(deal.id) &&
        JSON.stringify(item.dealSelections || {}) === JSON.stringify(sel),
    );

    if (existingIndex > -1) {
      const nextCart = [...cartItems];
      const existing = nextCart[existingIndex];
      const newQty = (existing.quantity || 1) + 1;
      nextCart[existingIndex] = {
        ...existing,
        quantity: newQty,
        totalPrice: (parseFloat(existing.unitPrice) * newQty).toFixed(2),
      };
      saveCart(nextCart);
      if (selectedTable) {
        setCheckedTableItems(prev => ({ ...prev, [existing.id]: true }));
      }
      return;
    }

    const formattedDealItems = (deal.deal_items || []).map(dItem => {
      const itemSel = sel[dItem.item_id] || {};
      const selProd = itemSel.prod || dItem.items_products?.[0];
      const addonsMap = itemSel.addons || {};
      const freeLimit = parseInt(dItem.num_of_free_items, 10) || 0;
      const freeMap = computeDealAddonFreeMap(addonsMap, itemSel.addonOrder || [], freeLimit);

      const formattedAddons = [];
      Object.values(addonsMap).forEach(addon => {
        const quantity = addon.quantity || 0;
        if (quantity <= 0) {
          return;
        }
        const freeQTY = freeMap[addon.as_id] || 0;
        const isPriceZero = Number(addon.as_price || 0) === 0;

        if (freeQTY >= quantity || isPriceZero) {
          formattedAddons.push({
            ...addon,
            freeQTY,
            is_free: 1,
            isFreeInDeal: '1',
          });
        } else if (freeQTY > 0 && freeQTY < quantity) {
          formattedAddons.push({
            ...addon,
            quantity: freeQTY,
            freeQTY,
            is_free: 1,
            isFreeInDeal: '1',
          });
          formattedAddons.push({
            ...addon,
            quantity: quantity - freeQTY,
            freeQTY: 0,
            is_free: 0,
            isFreeInDeal: '0',
          });
        } else {
          formattedAddons.push({
            ...addon,
            freeQTY: 0,
            is_free: 0,
            isFreeInDeal: '0',
          });
        }
      });

      const dressingsArray = Array.isArray(itemSel.dressings)
        ? itemSel.dressings
        : itemSel.dressing
          ? [itemSel.dressing]
          : [];

      return {
        item_id: dItem.item_id,
        item_title: dItem.item_title,
        num_of_free_items: dItem.num_of_free_items,
        items_products: selProd
          ? [
              {
                prod_id: selProd.prod_id,
                prod_name: selProd.prod_name,
                addons: formattedAddons,
                types: itemSel.type ? [itemSel.type] : [],
                dressing: dressingsArray,
                num_of_free_items: dItem.num_of_free_items,
              },
            ]
          : [],
      };
    });

    const newItem = {
      id: `${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      product: {
        id: deal.id,
        name: deal.name,
        price: deal.price,
        img: deal.img,
        isDeal: true,
      },
      deal_items: formattedDealItems,
      dealSelections: sel,
      quantity: 1,
      unitPrice: String(unitPrice),
      totalPrice: String(unitPrice),
      isDeal: true,
    };

    const nextCart = [...cartItems, newItem];
    saveCart(nextCart);
  };

  const getDefaultTypeForDealProd = prod => {
    if (!prod?.types || prod.types.length === 0) {
      return null;
    }
    const groups = getNormalizedDealGroups(prod.types, 'type_data', 'type_id');
    return groups[0]?.type_data?.[0] || null;
  };

  const handleProductSelection = (product) => {
    if (product.isDeal) {
      if (product.deal_items && product.deal_items.length > 0) {
        const initSelections = {};
        product.deal_items.forEach(item => {
          const firstProd = item.items_products?.[0] || null;
          initSelections[item.item_id] = {
            prod: firstProd,
            addons: {},
            addonOrder: [],
            type: getDefaultTypeForDealProd(firstProd),
            dressings: [],
          };
        });
        setSelectedDeal(product);
        setDealSelections(initSelections);
        setDealModalVisible(true);
      } else {
        addDealToCart(product, {}, product.price);
      }
      return;
    }

    const hasExtras =
      (product.addons && product.addons.length > 0) ||
      (product.types && product.types.length > 0) ||
      (product.dressings && product.dressings.length > 0) ||
      (product.dressing && product.dressing.length > 0);

    if (hasExtras) {
      setSelectedProduct(product);
      setProductAddonQtys({});
      setProductSelectedDressings([]);
      setProductSelectedType(null);
      setModalVisible(true);
    } else {
      addToCart(product, [], null, []);
      setInputVal('');
    }
  };

  const updateProductAddonQty = (addon, delta) => {
    setProductAddonQtys(prev => {
      const cur = prev[addon.as_id] || 0;
      const next = Math.max(0, cur + delta);
      const updated = { ...prev };
      if (next > 0) {
        updated[addon.as_id] = next;
      } else {
        delete updated[addon.as_id];
      }
      return updated;
    });
  };

  const toggleProductDressing = (dressing) => {
    setProductSelectedDressings(prev => {
      const exists = prev.some(d => d.ds_id === dressing.ds_id);
      if (exists) {
        return prev.filter(d => d.ds_id !== dressing.ds_id);
      }
      return [...prev, dressing];
    });
  };

  const setDealItemProd = (itemId, prod) => {
    setDealSelections(prev => ({
      ...prev,
      [itemId]: {
        prod,
        addons: {},
        addonOrder: [],
        type: getDefaultTypeForDealProd(prod),
        dressings: [],
      },
    }));
  };

  const setDealItemType = (itemId, type) => {
    setDealSelections(prev => {
      const cur = prev[itemId] || {};
      return {
        ...prev,
        [itemId]: { ...cur, type: cur.type?.ts_id === type.ts_id ? null : type },
      };
    });
  };

  const setDealItemDressing = (itemId, dressing) => {
    setDealSelections(prev => {
      const cur = prev[itemId] || {};
      const currentDressings = Array.isArray(cur.dressings) ? cur.dressings : [];
      const exists = currentDressings.some(d => d.ds_id === dressing.ds_id);
      const nextDressings = exists
        ? currentDressings.filter(d => d.ds_id !== dressing.ds_id)
        : [...currentDressings, dressing];
      return {
        ...prev,
        [itemId]: {
          ...cur,
          dressings: nextDressings,
        },
      };
    });
  };

  const updateDealItemAddonQty = (itemId, addon, delta) => {
    setDealSelections(prev => {
      const cur = prev[itemId] || {};
      const currentAddons = cur.addons || {};
      const curQty = (currentAddons[addon.as_id]?.quantity) || 0;
      const nextQty = Math.max(0, curQty + delta);
      const updated = { ...currentAddons };
      if (nextQty > 0) {
        updated[addon.as_id] = { ...addon, quantity: nextQty };
      } else {
        delete updated[addon.as_id];
      }
      const nextOrder = [...(cur.addonOrder || [])];
      if (delta > 0) {
        nextOrder.push(addon.as_id);
      } else if (delta < 0 && curQty > 0) {
        const lastIdx = nextOrder.lastIndexOf(addon.as_id);
        if (lastIdx !== -1) {
          nextOrder.splice(lastIdx, 1);
        }
      }
      return {
        ...prev,
        [itemId]: {
          ...cur,
          addons: updated,
          addonOrder: nextOrder,
        },
      };
    });
  };

  const getMissingDealTypeItem = useCallback(() => {
    if (!selectedDeal || !selectedDeal.deal_items) {return null;}
    for (const item of selectedDeal.deal_items) {
      const sel = dealSelections[item.item_id] || {};
      const selProd = sel.prod || item.items_products?.[0];
      if (!selProd) {continue;}

      const hasTypes = (selProd.types || []).some(
        tg => (tg.type_data && tg.type_data.length > 0) || tg.ts_id,
      );

      if (hasTypes && !sel.type) {
        return {
          itemTitle: item.item_title || selProd.prod_name,
          prodName: selProd.prod_name,
        };
      }
    }
    return null;
  }, [selectedDeal, dealSelections]);

  const confirmDealToCart = () => {
    if (!selectedDeal) {return;}
    const missingType = getMissingDealTypeItem();
    if (missingType) {
      Alert.alert(
        'Typ erforderlich',
        `Bitte wählen Sie einen Typ für "${missingType.itemTitle}" aus, bevor Sie das Deal in den Warenkorb legen.`,
      );
      return;
    }
    addDealToCart(selectedDeal, dealSelections, calculateDealTotal);
    setDealModalVisible(false);
    setSelectedDeal(null);
    setDealSelections({});
  };

  const confirmProductToCart = () => {
    if (!selectedProduct) {return;}
    if (selectedProduct.types && selectedProduct.types.length > 0 && !productSelectedType) {
      Alert.alert(
        'Typ erforderlich',
        'Bitte wählen Sie einen Typ aus, bevor Sie das Produkt in den Warenkorb legen.',
      );
      return;
    }
    const addonsArray = (selectedProduct.addons || [])
      .filter(a => (productAddonQtys[a.as_id] || 0) > 0)
      .map(a => ({
        ...a,
        quantity: productAddonQtys[a.as_id],
      }));

    addToCart(
      selectedProduct,
      addonsArray,
      productSelectedType,
      productSelectedDressings,
      modalTotal,
    );
  };

  const addToCart = (product, addons = [], type = null, dressings = [], customUnitPrice = null) => {
    const unitPrice = customUnitPrice || (parseFloat(product.price) || 0).toFixed(2);
    const existingIndex = cartItems.findIndex(
      item =>
        !item.product?.isDeal &&
        String(item.product?.id) === String(product.id) &&
        item.type?.ts_id === type?.ts_id &&
        JSON.stringify(item.dressings || item.dressing || []) === JSON.stringify(dressings || []) &&
        JSON.stringify(item.addons || []) === JSON.stringify(addons || []),
    );

    if (existingIndex > -1) {
      const nextCart = [...cartItems];
      const existing = nextCart[existingIndex];
      const newQty = (existing.quantity || 1) + 1;
      nextCart[existingIndex] = {
        ...existing,
        quantity: newQty,
        totalPrice: (parseFloat(existing.unitPrice) * newQty).toFixed(2),
      };
      saveCart(nextCart);
      if (selectedTable) {
        setCheckedTableItems(prev => ({ ...prev, [existing.id]: true }));
      }
    } else {
      const newItem = {
        id: `${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        product,
        addons: addons || [],
        type,
        dressings: dressings || [],
        dressing: dressings?.[0] || null,
        quantity: 1,
        unitPrice: String(unitPrice),
        totalPrice: String(unitPrice),
      };

      const nextCart = [...cartItems, newItem];
      saveCart(nextCart);
    }

    setInputVal('');
    setModalVisible(false);
    setSelectedProduct(null);
  };

  const updateQuantity = (id, delta) => {
    const nextCart = cartItems
      .map(item => {
        if (item.id !== id) {return item;}
        const newQty = (item.quantity || 1) + delta;
        if (newQty < 1) {return null;}
        const total = (parseFloat(item.unitPrice) * newQty).toFixed(2);
        return { ...item, quantity: newQty, totalPrice: total };
      })
      .filter(Boolean);
    saveCart(nextCart);
  };

  const deleteCartItem = (id) => {
    const nextCart = cartItems.filter(item => item.id !== id);
    saveCart(nextCart);
  };

  const openEditPriceDialog = (item) => {
    const currentPrice = (
      parseFloat(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || '0')) || 0
    ).toFixed(2);
    setPriceDialog({
      visible: true,
      item,
      price: currentPrice,
    });
  };

  const handlePriceUpdate = () => {
    if (!priceDialog.item) {
      Keyboard.dismiss();
      setPriceDialog({ visible: false, item: null, price: '' });
      return;
    }
    const sanitized = String(priceDialog.price).replace(',', '.').trim();
    const parsed = parseFloat(sanitized);
    if (isNaN(parsed) || parsed < 0) {
      Alert.alert(t('invalidPriceTitle'), t('invalidPriceMsg'));
      return;
    }

    const newCustomPrice = Number(parsed.toFixed(2));
    const nextCart = cartItems.map(it => {
      if (it.id !== priceDialog.item.id) {
        return it;
      }
      const qty = Number(it.quantity) || 1;
      const unitStr = newCustomPrice.toFixed(2);
      const totalStr = (newCustomPrice * qty).toFixed(2);
      return {
        ...it,
        customPrice: newCustomPrice,
        unitPrice: unitStr,
        totalPrice: totalStr,
        ...(it.rawTableItem
          ? {
              rawTableItem: {
                ...it.rawTableItem,
                price: unitStr,
                custom_price: unitStr,
                priceWithAddons: newCustomPrice,
              },
            }
          : {}),
      };
    });

    Keyboard.dismiss();
    saveCart(nextCart);
    setPriceDialog({ visible: false, item: null, price: '' });
  };

  const clearCart = () => {
    if (cartItems.length === 0) {return;}
    Alert.alert(
      selectedTable ? t('clearTableTitle', { table: selectedTable.table_name }) : t('clearCartTitle'),
      selectedTable ? t('clearTableMsg') : t('clearCartMsg'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('clear'),
          style: 'destructive',
          onPress: async () => {
            if (selectedTable) {
              await clearTableOrder(selectedTable.id);
              setCartItems([]);
              setSelectedTable(prev => (prev ? { ...prev, status: 'available', occupied_at: null } : null));
              setTables(prev =>
                prev.map(t =>
                  String(t.id) === String(selectedTable.id)
                    ? { ...t, status: 'available', occupied_at: null }
                    : t,
                ),
              );
            } else {
              saveCart([]);
            }
          },
        },
      ],
    );
  };

  const getTableOrderSummary = (tableId) => {
    if (selectedTable && String(selectedTable.id) === String(tableId) && cartItems.length > 0) {
      const count = cartItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
      const total = cartItems.reduce((sum, it) => {
        const p = parseFloat(it.totalPrice || it.unitPrice || it.product?.price) || 0;
        return sum + p;
      }, 0);
      return {
        priceFormatted: `${total.toFixed(2).replace('.', ',')} €`,
        count,
        items: cartItems,
      };
    }

    const order = tableOrders.find(o => String(o.tbl_id) === String(tableId));
    if (!order || !order.order_details) {
      return { priceFormatted: '0,00 €', count: 0, items: [] };
    }
    try {
      const items = typeof order.order_details === 'string' ? JSON.parse(order.order_details) : order.order_details;
      if (!Array.isArray(items) || items.length === 0) {
        return { priceFormatted: '0,00 €', count: 0, items: [] };
      }
      const count = items.reduce((sum, it) => sum + (Number(it.quantity || it.qty || it.deal_qty) || 1), 0);
      const total = items.reduce((sum, it) => {
        const p = parseFloat(it.priceWithAddons || it.custom_price || it.customPrice || it.deal_price || it.price || it.cost) || 0;
        const q = Number(it.quantity || it.qty || it.deal_qty) || 1;
        return sum + p * q;
      }, 0);
      return {
        priceFormatted: `${total.toFixed(2).replace('.', ',')} €`,
        count,
        items,
      };
    } catch (e) {
      return { priceFormatted: '0,00 €', count: 0, items: [] };
    }
  };

  const convertTableOrderItems = useCallback((items) => {
    if (!Array.isArray(items) || items.length === 0) {
      return [];
    }
    return items.map((it, idx) => {
      const resolvedPrice =
        it.custom_price != null && it.custom_price !== '' && it.custom_price !== 'null'
          ? parseFloat(it.custom_price)
          : it.customPrice != null && it.customPrice !== ''
            ? parseFloat(it.customPrice)
            : it.unitPrice != null && it.unitPrice !== ''
              ? parseFloat(it.unitPrice)
              : it.priceWithAddons != null && it.priceWithAddons !== ''
                ? parseFloat(it.priceWithAddons)
                : parseFloat(it.deal_price || it.price || 0);
      const unitNum = isNaN(resolvedPrice) ? 0 : resolvedPrice;
      const qtyNum = Number(it.quantity || it.qty || it.deal_qty) || 1;
      const isDealItem = it.for_deal_only === '1' || it.isDeal || it.is_deal === 'yes';

      return {
        id: it._cartId || `tbl_${idx}_${it.id || it.deal_id || it.sku_id || 'item'}`,
        product: {
          id: it.id || it.deal_id,
          name: it.name || it.deal_name || 'Item',
          price: String(it.price || it.cost || it.deal_price || '0.00'),
          img: it.img || it.deal_image || '',
          sku_id: it.sku_id,
          category_id: it.category_id,
          sub_category_id: it.sub_category_id,
          isDeal: isDealItem,
        },
        isDeal: isDealItem,
        deal_items: it.deal_items || [],
        addons: it.addons || [],
        type: it.types?.[0] || it.type || null,
        dressing: it.dressings?.[0] || it.dressing || null,
        quantity: qtyNum,
        customPrice:
          it.custom_price != null && it.custom_price !== '' && it.custom_price !== 'null'
            ? parseFloat(it.custom_price)
            : it.customPrice != null
              ? parseFloat(it.customPrice)
              : null,
        unitPrice: unitNum.toFixed(2),
        totalPrice: (unitNum * qtyNum).toFixed(2),
        rawTableItem: it,
      };
    });
  }, []);

  useEffect(() => {
    selectedTableIdRef.current = selectedTable?.id ?? null;
  }, [selectedTable]);

  // Sync currently open table cart whenever tableOrders updates remotely
  useEffect(() => {
    if (!selectedTable?.id || isLocalSyncRef.current) {
      return;
    }
    const order = tableOrders.find(o => String(o.tbl_id) === String(selectedTable.id));
    let items = [];
    if (order && order.order_details) {
      try {
        items = typeof order.order_details === 'string' ? JSON.parse(order.order_details) : order.order_details;
      } catch (e) {
        items = [];
      }
    }
    const converted = convertTableOrderItems(items);
    setCartItems(converted);
    setCheckedTableItems(prev => {
      const next = { ...prev };
      converted.forEach(it => {
        if (next[it.id] === undefined) {
          next[it.id] = true;
        }
      });
      return next;
    });

    const updatedTable = tables.find(t => String(t.id) === String(selectedTable.id));
    if (updatedTable && updatedTable.status !== selectedTable.status) {
      setSelectedTable(updatedTable);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableOrders, tables]);

  // Listen to Pusher events forwarded from NewOrdersScreen via DeviceEventEmitter
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('POS_TABLE_SOCKET_EVENT', event => {
      try {
        const rawData = event?.data;
        const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
        const evTableId = parsed?.table_id ?? parsed?.tbl_id;
        if (evTableId !== undefined && evTableId !== null) {
          console.log('Numpad received table socket event:', evTableId, parsed?.device_id);
          // Ignore echo from our own device
          if (parsed?.device_id === 'orderapp-mobile-pos') {
            return;
          }
          isLocalSyncRef.current = false;
          if (
            selectedTableIdRef.current &&
            String(evTableId) === String(selectedTableIdRef.current) &&
            parsed?.cart_items !== undefined
          ) {
            let incomingItems = [];
            try {
              incomingItems =
                typeof parsed.cart_items === 'string'
                  ? JSON.parse(parsed.cart_items)
                  : parsed.cart_items;
            } catch (_e) {
              incomingItems = [];
            }
            setCartItems(convertTableOrderItems(Array.isArray(incomingItems) ? incomingItems : []));
          }
          fetchTablesData();
        }
      } catch (e) {
        console.log('Numpad socket parse error:', e);
      }
    });

    return () => {
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let mounted = true;

    const setupTablePusher = async () => {
      try {
        const authStr = await AsyncStorage.getItem('AuthDetails');
        if (!authStr || !mounted) {
          return;
        }
        const authData = JSON.parse(authStr);
        const channelsToJoin = [authData?.channel_1, authData?.channel_2].filter(
          (ch, idx, arr) => Boolean(ch) && arr.indexOf(ch) === idx,
        );
        if (channelsToJoin.length === 0) {
          return;
        }

        const pusher = Pusher.getInstance();
        const connState = pusher.connectionState;
        if (!connState || connState === 'DISCONNECTED' || connState === 'DISCONNECTING') {
          try {
            await pusher.init({
              apiKey: 'a1964c3ac950c1a0cdf5',
              cluster: 'mt1',
              onConnectionStateChange: async (currentState) => {
                if (currentState === 'CONNECTED') {
                  try {
                    const sid = await pusher.getSocketId();
                    if (sid) {
                      pusherSocketIdRef.current = sid;
                    }
                  } catch (_e) {}
                }
              },
            });
          } catch (_initErr) {
            // Already initialized by NewOrdersScreen
          }
        }

        for (const channelName of channelsToJoin) {
          try {
            await pusher.subscribe({
              channelName,
              onEvent: event => {
                if (!mounted) {
                  return;
                }
                const evName = String(event?.eventName || '').toLowerCase();
                const evDataStr = String(event?.data || '');
                const isTableEvent =
                  evName.includes('table') ||
                  evName.includes('clear') ||
                  evName.includes('pos') ||
                  evDataStr.includes('tbl_id') ||
                  evDataStr.includes('table_id') ||
                  evDataStr.includes('order_details');

                if (isTableEvent) {
                  console.log('Numpad Pusher table event:', event?.eventName, event?.data);
                  try {
                    const parsed = typeof event?.data === 'string' ? JSON.parse(event.data) : event?.data;
                    if (parsed?.device_id === 'orderapp-mobile-pos') {
                      return;
                    }
                    const evTableId = parsed?.table_id ?? parsed?.tbl_id;
                    if (
                      evTableId !== undefined &&
                      evTableId !== null &&
                      selectedTableIdRef.current &&
                      String(evTableId) === String(selectedTableIdRef.current) &&
                      parsed?.cart_items !== undefined
                    ) {
                      const incomingItems =
                        typeof parsed.cart_items === 'string'
                          ? JSON.parse(parsed.cart_items)
                          : parsed.cart_items;
                      setCartItems(convertTableOrderItems(Array.isArray(incomingItems) ? incomingItems : []));
                    }
                  } catch (_parseErr) {}
                  isLocalSyncRef.current = false;
                  fetchTablesData(undefined, undefined, true);
                }
              },
            });
          } catch (_subErr) {
            // Already subscribed
          }
        }

        if (!pusher.connectionState || pusher.connectionState === 'DISCONNECTED') {
          await pusher.connect().catch(() => {});
        }
        try {
          const sid = await pusher.getSocketId();
          if (sid) {
            pusherSocketIdRef.current = sid;
          }
        } catch (_e) {}
      } catch (e) {
        console.log('Numpad Pusher setup error:', e);
      }
    };

    setupTablePusher();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic silent sync only when a table is actively selected and no modal/edit is open
  useEffect(() => {
    if (!selectedTable?.id || tablesModalVisible || priceDialog.visible || splitModalVisible) {
      return;
    }
    const interval = setInterval(() => {
      if (!isLocalSyncRef.current) {
        fetchTablesData(undefined, undefined, true);
      }
    }, 4000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTable?.id, tablesModalVisible, priceDialog.visible, splitModalVisible]);

  const handleSelectTable = (table) => {
    if (selectedTable?.id === table.id) {
      handleClearSelectedTable();
      setTablesModalVisible(false);
      return;
    }

    setSelectedTable(table);
    setTablesModalVisible(false);

    const order = tableOrders.find(o => String(o.tbl_id) === String(table.id));
    let items = [];
    if (order && order.order_details) {
      try {
        items = typeof order.order_details === 'string' ? JSON.parse(order.order_details) : order.order_details;
      } catch (e) {
        items = [];
      }
    }

    const converted = convertTableOrderItems(items);
    const initialChecked = {};
    converted.forEach(it => {
      initialChecked[it.id] = true;
    });
    setCheckedTableItems(initialChecked);
    setCartItems(converted);
  };

  const handleClearSelectedTable = () => {
    if (!selectedTable) {return;}
    const isOccupied = selectedTable.status?.toLowerCase() === 'occupied' || cartItems.length > 0;
    if (isOccupied) {
      Alert.alert(
        `Tisch "${selectedTable.table_name}"`,
        'Was möchten Sie tun?',
        [
          { text: 'Abbrechen', style: 'cancel' },
          {
            text: 'Nur abwählen',
            onPress: () => {
              setSelectedTable(null);
              setCheckedTableItems({});
              setCartItems([]);
              loadSavedCart();
            },
          },
          {
            text: 'Tisch freigeben (Reset)',
            style: 'destructive',
            onPress: async () => {
              try {
                await clearTableOrder(selectedTable.id);
                setSelectedTable(null);
                setCartItems([]);
                loadSavedCart();
                Alert.alert('Erfolg', `Tisch "${selectedTable.table_name}" wurde freigegeben.`);
              } catch (e) {
                Alert.alert('Fehler', 'Tisch konnte nicht freigegeben werden.');
              }
            },
          },
        ],
      );
    } else {
      setSelectedTable(null);
      setCartItems([]);
      loadSavedCart();
    }
  };

  const openTablesModal = () => {
    fetchTablesData();
    setTablesModalVisible(true);
  };

  const handleStreetSearch = (text) => {
    setStreetQuery(text);
    if (!text || text.trim().length < 2) {
      setStreetSuggestions([]);
      return;
    }
    if (streetSearchTimeoutRef.current) {
      clearTimeout(streetSearchTimeoutRef.current);
    }
    streetSearchTimeoutRef.current = setTimeout(async () => {
      try {
        setIsSearchingStreet(true);
        const postalCode = selectedArea?.postal_code || '';
        const query = postalCode ? `${text.trim()} - ${postalCode}` : text.trim();
        const res = await fetch(
          `https://eu1.locationiq.com/v1/autocomplete?key=${LOCATION_IQ_KEY}&q=${encodeURIComponent(query)}&format=json&limit=5&countrycodes=de`,
        );
        const data = await res.json();
        if (Array.isArray(data)) {
          // Filter and map — same as foodola-pos
          const filtered = data
            .filter(e => !!e.address?.road || !!e.address?.name)
            .map(place => {
              const road = place.address?.road ?? place.address?.name ?? '';
              const houseNo = place.address?.house_number ?? '';
              return { ...place, _road: road, _houseNo: houseNo };
            });
          setStreetSuggestions(filtered);
        } else {
          setStreetSuggestions([]);
        }
      } catch (err) {
        setStreetSuggestions([]);
      } finally {
        setIsSearchingStreet(false);
      }
    }, 500);
  };

  const handleSelectStreet = (suggestion) => {
    const streetName = suggestion._road || suggestion.address?.road || suggestion.address?.name || suggestion.display_name?.split(',')?.[0] || suggestion.display_name;
    setStreetQuery(streetName);
    if (suggestion._houseNo) {
      setHouseNo(suggestion._houseNo);
    }
    setStreetSuggestions([]);
  };

  const modalTotal = useMemo(() => {
    if (!selectedProduct) {return '0.00';}
    let sum = parseFloat(selectedProduct.price) || 0;
    (selectedProduct.addons || []).forEach(a => {
      const q = productAddonQtys[a.as_id] || 0;
      sum += (parseFloat(a.as_price) || 0) * q;
    });
    if (productSelectedType) {
      sum += parseFloat(productSelectedType.price) || 0;
    }
    (productSelectedDressings || []).forEach(d => {
      sum += parseFloat(d.price) || 0;
    });
    return sum.toFixed(2);
  }, [selectedProduct, productAddonQtys, productSelectedType, productSelectedDressings]);

  const calculateDeliveryCostFn = useCallback((area, amount) => {
    const minOrderPrice = Number(area?.min_order_price) || 0;
    const discountedDeliveryAmount = Number(area?.discounted_delivery_amount) || 0;
    const minimumOrderShortfall = Math.max(minOrderPrice - Number(amount), 0);
    return (minimumOrderShortfall + discountedDeliveryAmount).toFixed(2);
  }, []);

  const calculateItemDetails = useCallback((item, discount = 0, orderTotal = 0) => {
    const isDeal = item.is_deal === 'yes' || item.isDeal || item.product?.isDeal;

    if (item.customPrice != null) {
      const customVal = parseFloat(item.customPrice) || 0;
      const rawTax = item.tax ?? item.product?.tax;
      const tax = (isDeal && (rawTax === null || rawTax === '' || rawTax === undefined))
        ? 7
        : Number(rawTax || 0);
      let taxAmt = 0;
      if (tax > 0) {
        if (discount > 0 && orderTotal > 0) {
          const discountedPerItem = customVal - (customVal / orderTotal) * discount;
          taxAmt = Number((discountedPerItem - discountedPerItem / (1 + tax / 100)).toFixed(5));
        } else {
          taxAmt = Number((customVal - customVal / (1 + tax / 100)).toFixed(5));
        }
      }
      const qty = Number(item.quantity || 1);
      return {
        itemTotal: customVal,
        addonTotal: 0,
        dressingsTotal: 0,
        typesTotal: 0,
        subtotal: customVal * qty,
        taxAmt,
        tax,
        quantity: qty,
        isDeal,
      };
    }

    if (isDeal) {
      let total = parseFloat(item.unitPrice || item.product?.price || item.deal_price || 0);
      let addonTotal = 0;
      let dressingsTotal = 0;
      let typesTotal = 0;

      const dealItemsList = item.deal_items || [];
      dealItemsList.forEach(dItem => {
        const productsList = dItem.items_products || [];
        productsList.forEach(prod => {
          (prod.types || []).forEach(t => {
            typesTotal += parseFloat(t?.price || 0);
          });
          (prod.dressing || []).forEach(d => {
            dressingsTotal += parseFloat(d?.price || 0);
          });
          const addons = prod.addons || [];
          let remainingFree = parseInt(dItem.num_of_free_items, 10) || 0;
          addons.forEach(a => {
            const qty = Number(a.quantity || 0);
            const price = parseFloat(a.as_price || 0);
            const isFree = String(a.isFreeInDeal) === '1' || a.isFreeInDeal === 1;
            if (isFree && remainingFree > 0) {
              if (qty <= remainingFree) {
                remainingFree -= qty;
              } else {
                const paidQty = qty - remainingFree;
                addonTotal += paidQty * price;
                remainingFree = 0;
              }
            } else {
              addonTotal += qty * price;
            }
          });
        });
      });

      const rawDealTax = item.tax ?? item.product?.tax;
      const tax = (rawDealTax === null || rawDealTax === '' || rawDealTax === undefined)
        ? 7
        : Number(rawDealTax);
      let taxAmt = 0;
      if (tax > 0) {
        taxAmt = Number((total - total / (1 + tax / 100)).toFixed(5));
      }

      const qty = Number(item.quantity || 1);
      return {
        itemTotal: total,
        addonTotal,
        dressingsTotal,
        typesTotal,
        subtotal: total * qty,
        taxAmt,
        tax,
        quantity: qty,
        isDeal: true,
      };
    }

    const basePrice = parseFloat(item.product?.price || item.price || 0);
    let total = basePrice;
    let addonTotal = 0;
    (item.addons || []).forEach(a => {
      addonTotal += parseFloat(a.as_price || 0) * (Number(a.quantity) || 1);
    });
    let dressingsTotal = 0;
    (item.dressings || (item.dressing ? [item.dressing] : [])).forEach(d => {
      dressingsTotal += parseFloat(d.price || 0);
    });
    let typesTotal = 0;
    (item.types || (item.type ? [item.type] : [])).forEach(t => {
      typesTotal += parseFloat(t.price || 0);
    });

    total = total + addonTotal + dressingsTotal + typesTotal;

    const tax = Number(item.tax || item.product?.tax || 0);
    let taxAmt = 0;
    if (tax > 0) {
      if (discount > 0 && orderTotal > 0) {
        const discountedPerItem = total - (total / orderTotal) * discount;
        taxAmt = Number((discountedPerItem - discountedPerItem / (1 + tax / 100)).toFixed(5));
      } else {
        taxAmt = Number((total - total / (1 + tax / 100)).toFixed(5));
      }
    }

    const qty = Number(item.quantity || 1);
    return {
      itemTotal: total,
      addonTotal,
      dressingsTotal,
      typesTotal,
      subtotal: total * qty,
      taxAmt,
      tax,
      quantity: qty,
      isDeal: false,
    };
  }, []);

  const rawCartTotal = useMemo(() => {
    return cartItems.reduce((acc, item) => {
      const details = calculateItemDetails(item);
      return acc + details.subtotal;
    }, 0);
  }, [cartItems, calculateItemDetails]);

  const toggleShipping = () => {
    if (!isShippingEnabled) {
      if (!selectedArea) {
        Alert.alert(
          'Postleitzahl fehlt',
          'Bitte wählen Sie zuerst eine Postleitzahl / ein Liefergebiet aus.',
        );
        return;
      }
      setIsShippingEnabled(true);
      const cost = calculateDeliveryCostFn(selectedArea, rawCartTotal);
      setShippingCost(cost);
    } else {
      setIsShippingEnabled(false);
      setShippingCost('0.00');
    }
  };

  useEffect(() => {
    if (isShippingEnabled && selectedArea) {
      setShippingCost(calculateDeliveryCostFn(selectedArea, rawCartTotal));
    }
  }, [isShippingEnabled, selectedArea, rawCartTotal, calculateDeliveryCostFn]);

  const { nettoTotal, mettoTotal } = useMemo(() => {
    const additionalDisc = parseFloat(additionalDiscount) || 0;
    const orderTotal = rawCartTotal;

    const netto = Number(
      cartItems
        .filter(item => {
          const isDealItem = item.is_deal === 'yes' || item.isDeal || item.product?.isDeal;
          const rawTax = item.tax ?? item.product?.tax;
          const effectiveTax = isDealItem && (rawTax === null || rawTax === '' || rawTax === undefined)
            ? 7
            : Number(rawTax || 0);
          return effectiveTax === 7;
        })
        .reduce((total, item) => {
          const calc = calculateItemDetails(item, additionalDisc, orderTotal);
          return additionalDisc <= orderTotal ? total + calc.taxAmt * calc.quantity : 0;
        }, 0)
        .toFixed(2),
    );

    let metto = Number(
      cartItems
        .filter(item => Number(item.tax || item.product?.tax) === 19)
        .reduce((total, item) => {
          const calc = calculateItemDetails(item, additionalDisc, orderTotal);
          return additionalDisc <= orderTotal ? total + calc.taxAmt * calc.quantity : 0;
        }, 0)
        .toFixed(2),
    );

    if (isShippingEnabled && parseFloat(shippingCost) > 0) {
      const ship = parseFloat(shippingCost);
      const shipTax = ship - ship / 1.19;
      metto = Number((metto + shipTax).toFixed(2));
    }

    return { nettoTotal: netto.toFixed(2), mettoTotal: metto.toFixed(2) };
  }, [cartItems, additionalDiscount, rawCartTotal, isShippingEnabled, shippingCost, calculateItemDetails]);

  const baseGrandTotal = useMemo(() => {
    const ship = isShippingEnabled ? (parseFloat(shippingCost) || 0) : 0;
    const disc = parseFloat(additionalDiscount) || 0;
    const finalAmt = Math.max(0, rawCartTotal + ship - (disc <= rawCartTotal ? disc : 0));
    return finalAmt.toFixed(2);
  }, [rawCartTotal, isShippingEnabled, shippingCost, additionalDiscount]);

  const grandTotal = useMemo(() => {
    const base = parseFloat(baseGrandTotal) || 0;
    const tip = paymentType === 'online' ? (parseFloat(tipAmount) || 0) : 0;
    return (base + tip).toFixed(2);
  }, [baseGrandTotal, paymentType, tipAmount]);

  const isInvalidDiscount = useMemo(() => {
    const disc = parseFloat(additionalDiscount) || 0;
    return disc > rawCartTotal && rawCartTotal > 0;
  }, [additionalDiscount, rawCartTotal]);

  const filteredUsers = useMemo(() => {
    if (!userSearchQuery.trim()) {return users;}
    const q = userSearchQuery.toLowerCase().trim();
    return users.filter(u =>
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.phone && u.phone.toLowerCase().includes(q))
    );
  }, [users, userSearchQuery]);

  const filteredAreas = useMemo(() => {
    if (!areaSearchQuery.trim()) {return areas;}
    const q = areaSearchQuery.toLowerCase().trim();
    return areas.filter(a =>
      (a.postal_code && String(a.postal_code).toLowerCase().includes(q)) ||
      (a.city && String(a.city).toLowerCase().includes(q))
    );
  }, [areas, areaSearchQuery]);

  // Split Order calculations & handlers (matching foodola-pos)
  const splitTotal = useMemo(() => {
    return selectedSplitItems.reduce((total, item) => {
      const unit = parseFloat(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || 0)) || 0;
      return total + unit * (Number(item.quantity) || 1);
    }, 0);
  }, [selectedSplitItems]);

  const splitPayableTotal = useMemo(() => {
    const tip = splitPaymentType === 'online' ? (parseFloat(splitTipAmount) || 0) : 0;
    return splitTotal + tip;
  }, [splitTotal, splitPaymentType, splitTipAmount]);

  const { splitNettoTotal, splitMettoTotal } = useMemo(() => {
    let netto = 0;
    let metto = 0;
    selectedSplitItems.forEach(item => {
      const details = calculateItemDetails(item);
      const isDealItem = item.is_deal === 'yes' || item.isDeal || item.product?.isDeal;
      const rawTax = item.tax ?? item.product?.tax;
      const effectiveTax = isDealItem && (rawTax === null || rawTax === '' || rawTax === undefined)
        ? 7
        : Number(rawTax || 0);

      if (effectiveTax === 7) {
        netto += details.taxAmt * (Number(item.quantity) || 1);
      } else if (effectiveTax === 19) {
        metto += details.taxAmt * (Number(item.quantity) || 1);
      }
    });
    return {
      splitNettoTotal: netto.toFixed(2),
      splitMettoTotal: metto.toFixed(2),
    };
  }, [selectedSplitItems, calculateItemDetails]);

  const openSplitOrderModal = () => {
    if (!validateOrderBeforeSubmit()) {
      return;
    }
    setSelectedSplitItems([]);
    setSplitPaymentType('cash');
    setSplitTipAmount(0);
    setSplitModalVisible(true);
  };

  const buildKitchenSlipReceipt = (itemsToPrint = cartItems) => {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const dateStr = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
    let receipt = '';
    receipt += "[C]<b><font size='tall'>KÜCHENBON</font></b>\n";
    receipt += `[C]<b>Tisch: ${selectedTable?.table_name || selectedTable?.id}</b>\n`;
    receipt += `[C]${dateStr} ${timeStr}\n`;
    receipt += '------------------------------------------------\n';
    itemsToPrint.forEach(item => {
      const qty = item.quantity || 1;
      const name = item.product?.name || item.deal_name || 'Artikel';
      receipt += `[L]<b>${qty}x ${name}</b>\n`;
      const isDealItem = item.product?.isDeal || item.isDeal;
      if (isDealItem && Array.isArray(item.deal_items)) {
        item.deal_items.forEach(di => {
          const p = di.items_products?.[0];
          if (!p) {return;}
          receipt += `[L]  • ${p.prod_name}\n`;
          (p.types || []).forEach(t => {
            receipt += `[L]    + ${t.ts_name}\n`;
          });
          (p.dressing || []).forEach(d => {
            receipt += `[L]    + ${d.dressing_name}\n`;
          });
          (p.addons || []).forEach(a => {
            receipt += `[L]    + ${a.as_name} x${a.quantity || 1}\n`;
          });
        });
      } else {
        if (item.type) {
          receipt += `[L]  • ${item.type.type_title || 'Typ'}: ${item.type.ts_name}\n`;
        }
        const dressings = item.dressings || (item.dressing ? [item.dressing] : []);
        dressings.forEach(d => {
          receipt += `[L]  • Dressing: ${d.dressing_name}\n`;
        });
        (item.addons || []).forEach(a => {
          receipt += `[L]  + ${a.as_name} x${a.quantity || 1}\n`;
        });
      }
      receipt += '[L]\n';
    });
    receipt += '================================================\n\n\n';
    return receipt;
  };

  const handlePrintKitchenSlip = async () => {
    if (!selectedTable) {return;}
    if (!cartItems || cartItems.length === 0) {
      Alert.alert(t('notice'), t('cartIsEmpty'));
      return;
    }

    const selectedForSlip = cartItems.filter(item => Boolean(checkedTableItems[item.id]));
    if (selectedForSlip.length === 0) {
      Alert.alert(t('notice'), t('selectKitchenSlipItemMsg'));
      return;
    }

    setIsSendingKitchenSlip(true);
    let pushSuccess = false;
    let pushMessage = '';
    let localPrinted = false;

    try {
      const bUrl = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
      const body = `table_id=${encodeURIComponent(selectedTable.id)}&token=${encodeURIComponent(POS_TOKEN)}`;
      const res = await fetch(`${bUrl}/API/POS/send_kitchen_push.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body,
      });
      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (_err) {
        data = null;
      }
      if (data?.status) {
        pushSuccess = true;
      } else {
        pushMessage = data?.message || 'Fehler beim Senden an die Küche.';
      }
    } catch (e) {
      console.log('Error sending kitchen push:', e);
      pushMessage = 'Netzwerkfehler beim Senden an die Küche.';
    }

    try {
      const printerMac = await AsyncStorage.getItem('selectedPrinterMac');
      if (printerMac) {
        await ThermalPrinter.printBluetooth({
          payload: buildKitchenSlipReceipt(selectedForSlip),
          macAddress: printerMac,
          printerWidthMM: 80,
          printerNbrCharactersPerLine: 48,
          autoCut: true,
        });
        localPrinted = true;
      }
    } catch (printErr) {
      console.log('Local thermal kitchen print skipped/failed:', printErr);
    }

    setIsSendingKitchenSlip(false);

    if (pushSuccess || localPrinted) {
      setCheckedTableItems(prev => {
        const next = { ...prev };
        selectedForSlip.forEach(it => {
          next[it.id] = false;
        });
        return next;
      });
    }

    if (pushSuccess && localPrinted) {
      Alert.alert(t('kitchenSlip'), t('kitchenSlipBothMsg'));
    } else if (pushSuccess) {
      Alert.alert(t('kitchenSlip'), t('kitchenSlipSentMsg'));
    } else if (localPrinted) {
      Alert.alert(t('kitchenSlip'), t('kitchenSlipPrintedMsg'));
    } else {
      Alert.alert(t('errorTitle'), pushMessage || t('kitchenSlipErrorMsg'));
    }
  };

  const handleAddSplitItem = (cartItem) => {
    setSelectedSplitItems(prev => {
      const existing = prev.find(s => s.id === cartItem.id);
      if (existing) {
        if (existing.quantity < cartItem.quantity) {
          return prev.map(s => (s.id === cartItem.id ? { ...s, quantity: s.quantity + 1 } : s));
        }
        return prev;
      }
      return [...prev, { ...cartItem, quantity: 1 }];
    });
  };

  const handleRemoveSplitItem = (cartItem) => {
    setSelectedSplitItems(prev => {
      const existing = prev.find(s => s.id === cartItem.id);
      if (existing) {
        if (existing.quantity > 1) {
          return prev.map(s => (s.id === cartItem.id ? { ...s, quantity: s.quantity - 1 } : s));
        }
        return prev.filter(s => s.id !== cartItem.id);
      }
      return prev;
    });
  };

  const handlePlaceSplitOrder = async () => {
    if (selectedSplitItems.length === 0) {
      Alert.alert(t('notice'), t('selectSplitItemMsg'));
      return;
    }

    if (splitPaymentType === 'online') {
      const { bId } = await resolveBaseUrlAndBranch();
      const effectiveSplitBranchId = selectedTable?.branch_id
        ? String(selectedTable.branch_id)
        : selectedArea?.branch_id
          ? String(selectedArea.branch_id)
          : String(bId);
      setTapToPayState({
        visible: true,
        mode: 'split',
        amount: splitPayableTotal.toFixed(2),
        branchId: effectiveSplitBranchId,
      });
      return;
    }

    await submitPlaceSplitOrder(null);
  };

  const submitPlaceSplitOrder = async (stripePaymentIntentId = null) => {
    setIsPlacingSplitOrder(true);
    try {
      const { bUrl, bId } = await resolveBaseUrlAndBranch();

      const orderDetailsPayload = selectedSplitItems.map(item => {
        if (item.product?.isDeal || item.isDeal) {
          return {
            is_deal: 'yes',
            deal_id: String(item.product?.id || item.deal_id || ''),
            deal_name: item.product?.name || item.deal_name || '',
            deal_price: String(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || '0')),
            custom_price: item.customPrice != null ? String(item.customPrice) : null,
            deal_qty: item.quantity,
            deal_items: item.deal_items || [],
            total: (
              (parseFloat(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || 0)) || 0) *
              (Number(item.quantity) || 1)
            ).toFixed(2),
          };
        }
        const prod = item.product || {};
        return {
          ...prod,
          ...item,
          id: prod.id || item.id,
          name: prod.name || item.name || '',
          price: item.customPrice != null ? String(item.customPrice) : (item.unitPrice || prod.price),
          custom_price: item.customPrice != null ? String(item.customPrice) : null,
          qty: item.quantity,
          is_deal: 'no',
          dressings: [],
          dressing: item.dressing ? [item.dressing] : [],
          addons: item.addons || [],
        };
      });

      const effectiveSplitBranchId = selectedTable?.branch_id
        ? String(selectedTable.branch_id)
        : selectedArea?.branch_id
          ? String(selectedArea.branch_id)
          : String(bId);
      const params = {
        token: POS_TOKEN,
        platform: 'pos',
        branch_id: effectiveSplitBranchId,
        user_id: selectedUser ? String(selectedUser.id) : String(bId),
        payment_type: splitPaymentType,
        payment_status: 'paid',
        order_status: 'pending',
        payment_method:
          splitPaymentType === 'cash'
            ? 'Cash on delivery'
            : stripePaymentIntentId
              ? 'Stripe Tap to Pay (NFC)'
              : 'online',
        ...(stripePaymentIntentId ? { stripe_payment_intent_id: stripePaymentIntentId } : {}),
        total_amount: splitPayableTotal.toFixed(2),
        tip: (splitPaymentType === 'online' ? splitTipAmount : 0).toFixed(2),
        total_netto_tax: splitNettoTotal,
        total_metto_tax: splitMettoTotal,
        additional_pos_discount: '0.00',
        total_discount: '0.00',
        order_details: JSON.stringify(orderDetailsPayload),
      };

      if (selectedTable) {
        params.table_id = String(selectedTable.id);
      } else {
        params.order_type = orderType;
        params.shipping_cost = '0.00';
        params.shipping = '0';
      }

      const formData = new FormData();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          formData.append(k, String(v));
        }
      });

      const res = await fetch(`${bUrl}/API/POS/place_order.php`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
        },
        body: formData,
      });

      const rawText = await res.text();
      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        Alert.alert('Fehler beim Bestellen', `Server-Antwort ungültig (Status ${res.status}).`);
        return;
      }

      if (data && (data.status === true || data.status === 'true' || data.statusCode === 200 || data.order_id)) {
        const placedSplitOrderId = data.order_id || data.id || data.data?.order_id || data.data?.id || '';
        await printPosOrderReceipt({
          orderId: placedSplitOrderId,
          items: selectedSplitItems,
          table: selectedTable,
          typeOfOrder: orderType,
          payType: splitPaymentType,
          customer: selectedUser,
          street: streetQuery,
          houseNumber: houseNo,
          area: selectedArea,
          subtotalAmt: splitTotal,
          discountAmt: 0,
          deliveryAmt: 0,
          tax7Amt: splitNettoTotal,
          tax19Amt: splitMettoTotal,
          totalAmt: splitPayableTotal.toFixed(2),
        });
        setSplitTipAmount(0);
        setSplitPaymentType('cash');

        // Calculate remaining items
        const remainingItems = cartItems
          .map(cartItem => {
            const splitItem = selectedSplitItems.find(s => s.id === cartItem.id);
            if (!splitItem) {return cartItem;}
            const newQty = (cartItem.quantity || 1) - (splitItem.quantity || 0);
            if (newQty <= 0) {return null;}
            const unit = parseFloat(cartItem.unitPrice || cartItem.product?.price || 0) || 0;
            return {
              ...cartItem,
              quantity: newQty,
              totalPrice: (unit * newQty).toFixed(2),
            };
          })
          .filter(Boolean);

        setSplitModalVisible(false);
        setSelectedSplitItems([]);

        if (remainingItems.length === 0) {
          if (selectedTable) {
            await clearTableOrder(selectedTable.id);
            setSelectedTable(null);
          } else {
            await AsyncStorage.removeItem(CART_STORAGE_KEY);
          }
          saveCart([]);
          fetchTablesData();
          Alert.alert(
            'Erfolg',
            selectedTable
              ? `Bestellung vollständig bezahlt! Tisch "${selectedTable.table_name}" wurde freigegeben.`
              : 'Bestellung vollständig bezahlt!',
          );
        } else {
          saveCart(remainingItems);
          fetchTablesData();
          Alert.alert(
            'Teilzahlung erfolgreich',
            selectedTable
              ? `Teilbetrag (€${splitTotal.toFixed(2)}) bezahlt. Verbleibende Artikel auf Tisch "${selectedTable.table_name}" aktualisiert.`
              : `Teilbetrag (€${splitTotal.toFixed(2)}) bezahlt. Verbleibende Artikel im Warenkorb aktualisiert.`,
          );
        }
      } else {
        const errMsg = data?.message || data?.msg || data?.error || 'Teilbestellung konnte nicht aufgegeben werden.';
        Alert.alert('Fehler beim Bestellen', errMsg);
      }
    } catch (err) {
      console.log('Error placing split order:', err);
      Alert.alert('Netzwerkfehler', 'Verbindung zum Server fehlgeschlagen. Bitte prüfen Sie Ihre Verbindung.');
    } finally {
      setIsPlacingSplitOrder(false);
    }
  };

  const categoryTabs = useMemo(() => {
    const base = subcategories.length > 0 ? subcategories : categories;
    return [{ id: 'deals_tab', name: 'Deals', isDealsTab: true }, ...base];
  }, [subcategories, categories]);

  const displayedItems = useMemo(() => {
    if (activeCategory?.isDealsTab) {
      return deals;
    }
    if (!activeCategory) {return products;}
    return products.filter(
      p =>
        String(p.category_id) === String(activeCategory.id) ||
        String(p.sub_category_id) === String(activeCategory.id),
    );
  }, [activeCategory, deals, products]);

  const row1Products = useMemo(
    () => displayedItems.filter((_, idx) => idx % 2 === 0),
    [displayedItems],
  );
  const row2Products = useMemo(
    () => displayedItems.filter((_, idx) => idx % 2 !== 0),
    [displayedItems],
  );

  const renderTableCard = (table) => {
    return (
      <TableCardItem
        key={table.id}
        table={table}
        isSelected={selectedTable?.id === table.id}
        onSelect={handleSelectTable}
        orderSummary={getTableOrderSummary(table.id)}
        baseUrl={baseUrl}
      />
    );
  };

  const renderProductCard = (product) => {
    const formattedPrice = (parseFloat(product.price) || 0).toFixed(2);

    return (
      <TouchableOpacity
        key={product.id}
        style={styles.productCard}
        activeOpacity={0.7}
        onPress={() => handleProductSelection(product)}>
        {product.isDeal && (
          <View style={styles.dealBadge}>
            <Text style={styles.dealBadgeText}>DEAL</Text>
          </View>
        )}
        <View style={styles.productDetails}>
          <Text style={styles.productTitle} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={styles.productCost}>€{formattedPrice}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderRightAction = (action, idx) => {
    if (action.type === 'plu') {
      return (
        <TouchableOpacity key={idx} style={[styles.cell, styles.specialCell]}>
          <Text style={styles.plusSign}>+</Text>
          <Text style={styles.actionLabel}>PLU</Text>
        </TouchableOpacity>
      );
    }
    if (action.type === 'euro') {
      return (
        <TouchableOpacity key={idx} style={[styles.cell, styles.specialCell]}>
          <Text style={styles.bigNum}>€</Text>
        </TouchableOpacity>
      );
    }
    if (action.type === 'confirm') {
      return (
        <TouchableOpacity
          key={idx}
          style={[styles.cell, styles.confirmSkuCell]}
          onPress={handleConfirmSKU}>
          <MaterialCommunityIcons name="check" size={24} color="#16a34a" />
          <Text style={styles.confirmSkuLabel}>OK</Text>
        </TouchableOpacity>
      );
    }
    if (action.type === 'preise') {
      return (
        <TouchableOpacity key={idx} style={[styles.cell, styles.specialCell]}>
          <MaterialCommunityIcons name="cash" size={18} color="#444" />
          <Text style={styles.actionLabel}>Preise</Text>
        </TouchableOpacity>
      );
    }
    return <View key={idx} style={[styles.cell, styles.specialCell]} />;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.posHeader}>
        <TouchableOpacity
          style={[styles.headerItem, selectedTable && styles.headerItemTableActive]}
          onPress={openTablesModal}>
          <MaterialCommunityIcons
            name="table-chair"
            size={19}
            color={selectedTable ? '#e53935' : '#333'}
          />
          <Text
            style={[
              styles.headerItemText,
              selectedTable && styles.headerItemTextTableActive,
            ]}>
            {selectedTable ? selectedTable.table_name : t('selectTable')}
          </Text>
          {selectedTable && (
            <TouchableOpacity
              onPress={handleClearSelectedTable}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.tableClearBtn}>
              <MaterialCommunityIcons name="close-circle" size={16} color="#e53935" />
            </TouchableOpacity>
          )}
        </TouchableOpacity>

        {!selectedTable && (
          <TouchableOpacity
            style={styles.headerItemOrderType}
            onPress={() => setOrderDetailsVisible(true)}>
            <MaterialCommunityIcons
              name={orderType === 'delivery' ? 'truck-delivery' : 'walk'}
              size={18}
              color="#d32f2f"
            />
            <Text style={styles.headerItemOrderTypeText} numberOfLines={1}>
              {orderType === 'delivery'
                ? (selectedUser ? `${t('delivery')} (${selectedUser.name})` : t('delivery'))
                : (selectedUser ? `${t('pickup')} (${selectedUser.name})` : t('pickup'))}
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.headerRightWrap}>
          <View style={styles.headerItem}>
            <Text style={styles.euroPrefix}>€</Text>
            <Text style={styles.headerItemText}>{grandTotal}</Text>
          </View>
          {currentUser?.role_id == 4 && (
            <TouchableOpacity
              style={styles.headerLogoutBtn}
              onPress={() => setLogoutModalVisible(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialCommunityIcons name="logout" size={20} color="#d32f2f" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Customer Info Header Banner (one line for knowledge) */}
      {!selectedTable && (selectedUser || streetQuery || (orderType === 'delivery' && selectedArea)) && (
        <TouchableOpacity
          style={styles.customerTopBanner}
          activeOpacity={0.8}
          onPress={() => setOrderDetailsVisible(true)}>
          <MaterialCommunityIcons name="account-circle" size={17} color="#1d4ed8" />
          <Text style={styles.customerTopBannerText} numberOfLines={1}>
            <Text style={styles.customerTopBannerBold}>
              {selectedUser?.name || t('customerFallback')}
            </Text>
            {selectedUser?.phone ? ` • 📞 ${selectedUser.phone}` : ''}
            {streetQuery || selectedUser?.street
              ? ` • 📍 ${streetQuery || selectedUser?.street}${houseNo || selectedUser?.house_no ? ` ${houseNo || selectedUser?.house_no}` : ''}`
              : ''}
            {selectedArea?.postal_code || selectedUser?.postal_code
              ? `, ${selectedArea?.postal_code || selectedUser?.postal_code}${selectedArea?.city || selectedUser?.city ? ` ${selectedArea?.city || selectedUser?.city}` : ''}`
              : ''}
          </Text>
          <TouchableOpacity
            onPress={handleResetCustomer}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.customerBannerClearBtn}>
            <MaterialCommunityIcons name="close-circle" size={16} color="#64748b" />
          </TouchableOpacity>
        </TouchableOpacity>
      )}

      <View style={styles.cartContainer}>
        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.primary || '#888'} />
          </View>
        ) : (
          <>
            {/* Foodola-style Cart Header */}
            <View style={styles.cartHeaderBar}>
              <View style={styles.cartHeaderLeft}>
                <MaterialCommunityIcons name="cart-outline" size={19} color="#0f172a" />
                <Text style={styles.cartHeaderTitle}>{t('cart')}</Text>
                {cartItems.length > 0 && (
                  <View style={styles.cartCountBadge}>
                    <Text style={styles.cartCountBadgeText}>{cartItems.length}</Text>
                  </View>
                )}
              </View>
            </View>

            <FlatList
              data={cartItems}
              keyExtractor={item => item.id}
              contentContainerStyle={styles.cartListContent}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const imgUri = getDynamicImageUrl(item.product?.img, baseUrl);
                const imgSource = imgUri ? { uri: imgUri } : null;

                const isDealItem = item.product?.isDeal || item.isDeal;
                const hasDealCustoms = isDealItem && item.deal_items && item.deal_items.length > 0;
                const hasProdCustoms =
                  !isDealItem &&
                  Boolean(
                    item.type ||
                    (item.dressings && item.dressings.length > 0) ||
                    item.dressing ||
                    (item.addons && item.addons.length > 0)
                  );
                const hasCustoms = hasDealCustoms || hasProdCustoms;
                const isExpanded = Boolean(expandedCartItems[item.id]);
                const customsCount = isDealItem
                  ? (item.deal_items?.length || 0)
                  : (item.type ? 1 : 0) +
                    (item.dressings?.length || (item.dressing ? 1 : 0)) +
                    (item.addons?.length || 0);

                return (
                  <View style={styles.cartCard}>
                    {/* Top Row: Table Checkbox (if table selected) + Thumbnail + Title & Unit Price + Subtotal */}
                    <View style={styles.cartCardTop}>
                      {selectedTable && (
                        <TouchableOpacity
                          onPress={() => toggleTableItemCheck(item.id)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          style={[
                            styles.tableItemCheckbox,
                            checkedTableItems[item.id] && styles.tableItemCheckboxActive,
                          ]}>
                          {checkedTableItems[item.id] && (
                            <MaterialCommunityIcons name="check" size={13} color="#ffffff" />
                          )}
                        </TouchableOpacity>
                      )}
                      {imgSource ? (
                        <Image source={imgSource} style={styles.cartItemThumb} />
                      ) : (
                        <View style={styles.cartItemThumbFallback}>
                          <MaterialCommunityIcons
                            name={isDealItem ? 'tag-multiple-outline' : 'food-outline'}
                            size={15}
                            color="#64748b"
                          />
                        </View>
                      )}

                      <View style={styles.cartCardHeadInfo}>
                        <Text style={styles.cartItemName} numberOfLines={1}>
                          {item.product?.name || item.deal_name}
                        </Text>
                        <View style={styles.cartItemUnitPriceRow}>
                          <Text style={styles.cartItemUnitPrice}>
                            €{(parseFloat(item.unitPrice || item.product?.price) || 0).toFixed(2)}
                          </Text>
                          <TouchableOpacity
                            onPress={() => openEditPriceDialog(item)}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={styles.cartItemEditPriceBtn}>
                            <MaterialCommunityIcons name="pencil-outline" size={12} color="#2563eb" />
                          </TouchableOpacity>
                          <Text style={styles.cartItemUnitPrice}>
                            × {item.quantity || 1}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.cartCardPriceWrap}>
                        <Text style={styles.cartItemSubtotal}>
                          €{(parseFloat(item.totalPrice || item.unitPrice) || 0).toFixed(2)}
                        </Text>
                      </View>
                    </View>

                    {/* Expandable Customizations Dropdown */}
                    {hasCustoms && isExpanded && (
                      <View style={styles.cartCustomizationsBox}>
                        {isDealItem ? (
                          <View style={styles.dealSubDetails}>
                            {(item.deal_items || []).map((di, diIdx) => {
                              const p = di.items_products?.[0];
                              if (!p) {return null;}
                              return (
                                <View key={diIdx} style={styles.dealSubProdBlock}>
                                  <Text style={styles.dealProdTitle}>• {p.prod_name}</Text>
                                  {p.types?.map(t => (
                                    <Text key={t.ts_id} style={styles.cartItemSub}>
                                      + {t.ts_name} {parseFloat(t.price) > 0 ? `(+€${parseFloat(t.price).toFixed(2)})` : ''}
                                    </Text>
                                  ))}
                                  {p.dressing?.map(d => (
                                    <Text key={d.ds_id} style={styles.cartItemSub}>
                                      + {d.dressing_name} {parseFloat(d.price) > 0 ? `(+€${parseFloat(d.price).toFixed(2)})` : ''}
                                    </Text>
                                  ))}
                                  {(p.addons || []).map((a, aIdx) => (
                                    <Text key={a.as_id || aIdx} style={styles.cartItemSub}>
                                      + {a.as_name} - €{parseFloat(a.as_price || 0).toFixed(2)} × {a.quantity || 1}
                                    </Text>
                                  ))}
                                </View>
                              );
                            })}
                          </View>
                        ) : (
                          <View style={styles.dealSubDetails}>
                            {item.type && (
                              <Text style={styles.cartItemSub}>
                                • {item.type.type_title || 'Typ'}: {item.type.ts_name}{' '}
                                {parseFloat(item.type.price) > 0 ? `(+€${parseFloat(item.type.price).toFixed(2)})` : ''}
                              </Text>
                            )}
                            {(item.dressings || (item.dressing ? [item.dressing] : [])).map(d => (
                              <Text key={d.ds_id} style={styles.cartItemSub}>
                                • Dressing: {d.dressing_name} {parseFloat(d.price) > 0 ? `(+€${parseFloat(d.price).toFixed(2)})` : ''}
                              </Text>
                            ))}
                            {(item.addons || []).map(a => (
                              <Text key={a.as_id} style={styles.cartItemSub}>
                                + {a.as_name} - €{parseFloat(a.as_price || 0).toFixed(2)} × {a.quantity || 1}
                              </Text>
                            ))}
                          </View>
                        )}
                      </View>
                    )}

                    {/* Bottom Action Row: Stepper [- QTY +] on left, Dropdown toggle (if addons), Trash on right */}
                    <View style={styles.cartCardBottom}>
                      <View style={styles.cartStepperWrap}>
                        <TouchableOpacity
                          style={styles.cartStepperBtnMinus}
                          onPress={() => updateQuantity(item.id, -1)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                          <MaterialCommunityIcons name="minus" size={13} color="#334155" />
                        </TouchableOpacity>
                        <Text style={styles.cartStepperQty}>{item.quantity || 1}</Text>
                        <TouchableOpacity
                          style={styles.cartStepperBtnPlus}
                          onPress={() => updateQuantity(item.id, 1)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                          <MaterialCommunityIcons name="plus" size={13} color="#fff" />
                        </TouchableOpacity>
                      </View>

                      {hasCustoms && (
                        <TouchableOpacity
                          style={styles.cartCustomsToggleBtn}
                          onPress={() => toggleCartItemExpand(item.id)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                          <Text style={styles.cartCustomsToggleText}>
                            {t('extras')} ({customsCount})
                          </Text>
                          <MaterialCommunityIcons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={14}
                            color="#2563eb"
                          />
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        onPress={() => deleteCartItem(item.id)}
                        style={styles.cartRemoveBtn}
                        activeOpacity={0.7}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <MaterialCommunityIcons name="trash-can-outline" size={14} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.cartEmptyWrap}>
                  <View style={styles.cartEmptyIconCircle}>
                    <MaterialCommunityIcons name="cart-outline" size={32} color="#94a3b8" />
                  </View>
                  <Text style={styles.cartEmptyTitle}>{t('cartEmpty')}</Text>
                  <Text style={styles.cartEmptySubtitle}>{t('selectItemOrNumpad')}</Text>
                </View>
              }
            />

            {/* Cart Summary Footer */}
            {cartItems.length > 0 && (
              <View style={styles.cartSummaryFooter}>
                {/* Row 1: Taxes side-by-side (inline single line) */}
                <View style={styles.summaryDualRow}>
                  <View style={styles.summaryInlineCol}>
                    <Text style={styles.summaryRowLabel}>{t('vat7')}</Text>
                    <Text style={styles.summaryRowVal}>€{nettoTotal}</Text>
                  </View>
                  <View style={styles.summaryInlineCol}>
                    <Text style={styles.summaryRowLabel}>{t('vat19')}</Text>
                    <Text style={styles.summaryRowVal}>€{mettoTotal}</Text>
                  </View>
                </View>

                {/* Row 2: Discount & Shipping side-by-side (hide Delivery when table is selected) */}
                <View style={styles.summaryDualRow}>
                  <View style={styles.summaryDualCol}>
                    <View style={styles.discountRow}>
                      <Text style={styles.summaryRowLabel}>{t('discount')}:</Text>
                      <View style={[styles.discountInputWrap, isInvalidDiscount && styles.inputErrorBorder]}>
                        <TextInput
                          style={styles.discountInput}
                          placeholder="0.00"
                          placeholderTextColor="#999"
                          keyboardType="decimal-pad"
                          returnKeyType="done"
                          selectTextOnFocus
                          value={additionalDiscount}
                          onChangeText={setAdditionalDiscount}
                          onSubmitEditing={Keyboard.dismiss}
                        />
                        <Text style={styles.euroUnit}>€</Text>
                      </View>
                    </View>
                    {isInvalidDiscount && (
                      <Text style={styles.discountErrorText}>
                        Max. €{rawCartTotal.toFixed(2)}
                      </Text>
                    )}
                  </View>
                  {!selectedTable && (
                    <View style={styles.summaryInlineCol}>
                      <TouchableOpacity
                        style={styles.shippingCheckboxRow}
                        onPress={toggleShipping}
                        activeOpacity={0.7}>
                        <View style={[styles.checkSquare, isShippingEnabled && styles.checkSquareActive]}>
                          {isShippingEnabled && (
                            <MaterialCommunityIcons name="check" size={11} color="#fff" />
                          )}
                        </View>
                        <Text style={styles.shippingCheckboxLabel}>{t('delivery')}:</Text>
                      </TouchableOpacity>
                      {isShippingEnabled ? (
                        <View style={styles.shippingInputWrap}>
                          <TextInput
                            style={styles.shippingInput}
                            placeholder="0.00"
                            placeholderTextColor="#999"
                            keyboardType="decimal-pad"
                            returnKeyType="done"
                            selectTextOnFocus
                            value={shippingCost}
                            onChangeText={setShippingCost}
                            onSubmitEditing={Keyboard.dismiss}
                          />
                          <Text style={styles.euroUnit}>€</Text>
                        </View>
                      ) : (
                        <Text style={styles.summaryRowVal}>€0.00</Text>
                      )}
                    </View>
                  )}
                </View>

                {/* Row 3: Payment Buttons & Grand Total */}
                <View style={styles.summaryBottomRow}>
                  <View style={styles.paymentTypeRow}>
                    <TouchableOpacity
                      style={[styles.paymentTypeBtn, paymentType === 'cash' && styles.paymentTypeBtnActive]}
                      onPress={() => {
                        setPaymentType('cash');
                        setTipAmount(0);
                      }}>
                      <MaterialCommunityIcons
                        name="cash"
                        size={14}
                        color={paymentType === 'cash' ? '#fff' : '#444'}
                      />
                      <Text style={[styles.paymentTypeBtnText, paymentType === 'cash' && styles.paymentTypeBtnTextActive]}>
                        {t('cash')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.paymentTypeBtn, paymentType === 'online' && styles.paymentTypeBtnActive]}
                      onPress={() => {
                        setPaymentType('online');
                        setTipModalState({ visible: true, mode: 'order' });
                      }}>
                      <MaterialCommunityIcons
                        name="credit-card-outline"
                        size={14}
                        color={paymentType === 'online' ? '#fff' : '#444'}
                      />
                      <Text style={[styles.paymentTypeBtnText, paymentType === 'online' && styles.paymentTypeBtnTextActive]}>
                        {t('online')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.grandTotalWrap}>
                    {paymentType === 'online' && tipAmount > 0 && (
                      <Text style={styles.tipBadgeText}>
                        +{t('tipLabel')} €{tipAmount.toFixed(2)}{' '}
                      </Text>
                    )}
                    <Text style={styles.grandTotalLabel}>{t('total')}: </Text>
                    <Text style={styles.grandTotalVal}>€{grandTotal}</Text>
                  </View>
                </View>
              </View>
            )}
          </>
        )}
      </View>

      {isFlipped ? (
          <View style={styles.catalogWrap}>
          <View style={styles.categoryNav}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryScroll}>
              <TouchableOpacity
                style={[styles.categoryTab, activeCategory === null && styles.categoryTabActive]}
                onPress={() => setActiveCategory(null)}>
                <Text
                  style={[
                    styles.categoryTabText,
                    activeCategory === null && styles.categoryTabTextActive,
                  ]}>
                  {t('all')}
                </Text>
              </TouchableOpacity>
              {categoryTabs.map(cat => {
                const isSelected = activeCategory?.id === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryTab, isSelected && styles.categoryTabActive]}
                    onPress={() => setActiveCategory(cat)}>
                    <Text
                      style={[
                        styles.categoryTabText,
                        isSelected && styles.categoryTabTextActive,
                      ]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.productGrid}>
            {displayedItems.length === 0 ? (
              <View style={styles.emptyProducts}>
                <Text style={styles.emptyProductsText}>{t('noProductsFound')}</Text>
              </View>
            ) : (
              <View style={styles.productRowsContainer}>
                <FlatList
                  horizontal
                  data={row1Products}
                  keyExtractor={item => String(item.id)}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.productRowScroll}
                  renderItem={({ item }) => renderProductCard(item)}
                />
                {row2Products.length > 0 && (
                  <FlatList
                    horizontal
                    data={row2Products}
                    keyExtractor={item => String(item.id)}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.productRowScroll}
                    renderItem={({ item }) => renderProductCard(item)}
                  />
                )}
              </View>
            )}
          </View>
        </View>
      ) : (
        <>
          <View style={styles.inputBar}>
            <TouchableOpacity
              onPress={handleBackspace}
              activeOpacity={0.7}
              style={styles.inputPrefix}>
              <MaterialCommunityIcons name="undo" size={20} color="#444" />
              <Text style={styles.prefixNumber}>0</Text>
            </TouchableOpacity>
            <View style={styles.inputField}>
              <Text style={styles.inputText}>{inputVal}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setInputVal('')}
              activeOpacity={0.7}
              style={styles.backspaceBtn}>
              <MaterialCommunityIcons name="close" size={25} color="red" />
            </TouchableOpacity>
          </View>

          <View style={styles.numpad}>
            {NUM_ROWS.map((row, rIdx) => (
              <View key={rIdx} style={styles.padRow}>
                <View style={styles.sideCell}>
                  <MaterialCommunityIcons name={SIDE_ICONS[rIdx]} size={21} color="#444" />
                </View>
                {row.map(k => (
                  <TouchableOpacity
                    key={k}
                    style={styles.cell}
                    onPress={() => handleKeyPress(k)}>
                    <Text style={styles.bigNum}>{k}</Text>
                  </TouchableOpacity>
                ))}
                {renderRightAction(RIGHT_ACTIONS[rIdx], rIdx)}
              </View>
            ))}
          </View>
        </>
      )}

      {/* Persistent Bottom Action Bar (Kitchen Slip, Clear, Flip, Split Order, Place Order) */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[
            styles.bottomBtn,
            styles.kitchenBottomBtn,
            (!selectedTable || isSendingKitchenSlip || cartItems.length === 0) && styles.btnDisabled,
          ]}
          onPress={handlePrintKitchenSlip}
          disabled={!selectedTable || isSendingKitchenSlip || cartItems.length === 0}
          activeOpacity={0.75}>
          {isSendingKitchenSlip ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <MaterialCommunityIcons name="printer-outline" size={20} color="#fff" />
              <Text style={styles.bottomBtnWhiteLabel} numberOfLines={1}>
                {t('kitchenSlip')}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomBtn, cartItems.length === 0 && styles.btnDisabled]}
          onPress={clearCart}
          disabled={cartItems.length === 0}
          activeOpacity={0.75}>
          <MaterialCommunityIcons name="trash-can-outline" size={20} color="#dc2626" />
          <Text style={[styles.bottomBtnLabel, { color: '#dc2626' }]} numberOfLines={1}>
            {t('clear')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomBtn, isFlipped && styles.flipBottomBtnActive]}
          onPress={() => setIsFlipped(prev => !prev)}
          activeOpacity={0.75}>
          <MaterialCommunityIcons name="swap-horizontal" size={21} color="#1565c0" />
          <Text style={[styles.bottomBtnLabel, { color: '#1565c0' }]} numberOfLines={1}>
            {isFlipped ? t('numpad') : t('flip')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomBtn, cartItems.length === 0 && styles.btnDisabled]}
          onPress={openSplitOrderModal}
          disabled={cartItems.length === 0}
          activeOpacity={0.75}>
          <MaterialCommunityIcons name="call-split" size={20} color="#1d4ed8" />
          <Text style={[styles.bottomBtnLabel, { color: '#1d4ed8' }]} numberOfLines={1}>
            {t('splitOrder')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.bottomBtn,
            styles.greenBtn,
            (isPlacingOrder || isInvalidDiscount || cartItems.length === 0) && styles.btnDisabled,
          ]}
          onPress={handlePlaceOrder}
          disabled={isPlacingOrder || isInvalidDiscount || cartItems.length === 0}
          activeOpacity={0.75}>
          {isPlacingOrder ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <MaterialCommunityIcons name="check-circle-outline" size={20} color="#fff" />
              <Text style={styles.bottomBtnWhiteLabel} numberOfLines={1}>
                {t('placeOrder')}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeadline} numberOfLines={1}>
                {selectedProduct?.name}
              </Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <MaterialCommunityIcons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalContent}
              contentContainerStyle={styles.modalContentInner}
              showsVerticalScrollIndicator={true}>
              {selectedProduct?.types?.length > 0 && (
                <View style={styles.optionSection}>
                  <Text style={styles.optionSectionTitle}>
                    {selectedProduct.types[0]?.type_title_user || selectedProduct.types[0]?.type_title || 'Types'}
                    <Text style={styles.requiredStar}> * (Pflicht)</Text>
                  </Text>
                  {selectedProduct.types.map(t => (
                    <TouchableOpacity
                      key={t.ts_id}
                      style={styles.optionItem}
                      activeOpacity={0.7}
                      onPress={() => setProductSelectedType(t)}>
                      <View style={styles.radioBorder}>
                        {productSelectedType?.ts_id === t.ts_id && (
                          <View style={styles.radioDot} />
                        )}
                      </View>
                      <Text style={styles.optionLabel}>{t.ts_name}</Text>
                      {parseFloat(t.price) > 0 && (
                        <Text style={styles.optionCharge}>
                          +€{parseFloat(t.price).toFixed(2)}
                        </Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {selectedProduct?.dressings?.length > 0 && (
                <View style={styles.optionSection}>
                  <Text style={styles.optionSectionTitle}>
                    {selectedProduct.dressings[0]?.dressing_title_user || selectedProduct.dressings[0]?.dressing_title || 'Dressings'}
                  </Text>
                  {selectedProduct.dressings.map(d => {
                    const isChecked = productSelectedDressings.some(x => x.ds_id === d.ds_id);
                    return (
                      <TouchableOpacity
                        key={d.ds_id}
                        style={styles.optionItem}
                        activeOpacity={0.7}
                        onPress={() => toggleProductDressing(d)}>
                        <View style={[styles.checkSquare, isChecked && styles.checkSquareActive]}>
                          {isChecked && (
                            <MaterialCommunityIcons name="check" size={14} color="#fff" />
                          )}
                        </View>
                        <Text style={styles.optionLabel}>{d.dressing_name}</Text>
                        {parseFloat(d.price) > 0 && (
                          <Text style={styles.optionCharge}>
                            +€{parseFloat(d.price).toFixed(2)}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {selectedProduct?.addons?.length > 0 && (
                <View style={styles.optionSection}>
                  <Text style={styles.optionSectionTitle}>
                    {selectedProduct.addons[0]?.ao_title || 'Addons'}
                  </Text>
                  {selectedProduct.addons.map(a => {
                    const curQty = productAddonQtys[a.as_id] || 0;
                    return (
                      <View key={a.as_id} style={styles.dealAddonRow}>
                        <View style={styles.dealAddonLabelWrap}>
                          <Text style={styles.optionLabel}>{a.as_name}</Text>
                          <Text style={styles.optionCharge}>
                            +€{parseFloat(a.as_price || 0).toFixed(2)}
                          </Text>
                        </View>
                        <View style={styles.addonStepper}>
                          <TouchableOpacity
                            style={styles.stepperBtn}
                            onPress={() => updateProductAddonQty(a, -1)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                            <Text style={styles.stepperBtnText}>−</Text>
                          </TouchableOpacity>
                          <Text style={styles.stepperQty}>{curQty}</Text>
                          <TouchableOpacity
                            style={styles.stepperBtn}
                            onPress={() => updateProductAddonQty(a, 1)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                            <Text style={styles.stepperBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalBottom}>
              <View>
                <Text style={styles.summaryLabel}>{t('totalPriceLabel')}</Text>
                <Text style={styles.summaryPrice}>€{modalTotal}</Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  selectedProduct?.types?.length > 0 && !productSelectedType && styles.submitBtnDisabled,
                ]}
                activeOpacity={0.8}
                onPress={confirmProductToCart}>
                <Text style={styles.submitBtnText}>{t('addToCart')} - €{modalTotal}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={dealModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setDealModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeadline} numberOfLines={1}>
                {selectedDeal?.name}
              </Text>
              <TouchableOpacity
                onPress={() => setDealModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <MaterialCommunityIcons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalContent}
              contentContainerStyle={styles.modalContentInner}
              showsVerticalScrollIndicator={true}>
              {(selectedDeal?.deal_items || []).map(item => {
                const sel = dealSelections[item.item_id] || {};
                const selProd = sel.prod || item.items_products?.[0] || null;
                const dealTypeGroups = getNormalizedDealGroups(
                  selProd?.types,
                  'type_data',
                  'type_id',
                );
                const dealDressingGroups = getNormalizedDealGroups(
                  selProd?.dressing || selProd?.dressings,
                  'dressing_data',
                  'dressing_id',
                );
                const dealAddonGroups = getNormalizedDealGroups(
                  selProd?.addons,
                  'ao_data',
                  'ao_id',
                );
                const freeLimit = parseInt(item.num_of_free_items, 10) || 0;
                const freeMap = computeDealAddonFreeMap(
                  sel.addons || {},
                  sel.addonOrder || [],
                  freeLimit,
                );
                return (
                  <View key={item.item_id} style={styles.dealSectionBlock}>
                    <Text style={styles.dealSectionTitle}>{item.item_title}</Text>

                    {(item.items_products || []).length > 1 && (item.items_products || []).map(p => (
                      <TouchableOpacity
                        key={p.prod_id}
                        style={styles.optionItem}
                        activeOpacity={0.7}
                        onPress={() => setDealItemProd(item.item_id, p)}>
                        <View style={styles.radioBorder}>
                          {selProd?.prod_id === p.prod_id && (
                            <View style={styles.radioDot} />
                          )}
                        </View>
                        <Text style={styles.optionLabel}>{p.prod_name}</Text>
                      </TouchableOpacity>
                    ))}

                    {(item.items_products || []).length === 1 && (
                      <Text style={styles.dealSingleProd}>
                        • {item.items_products[0].prod_name}
                      </Text>
                    )}

                    {dealTypeGroups.map(typeGroup => (
                      typeGroup.type_data?.length > 0 && (
                        <View key={typeGroup.type_id} style={styles.dealSubSection}>
                          <Text style={styles.dealSubSectionTitle}>
                            {typeGroup.type_title || 'Types'}
                            <Text style={styles.requiredStar}> * (Pflicht)</Text>
                          </Text>
                          {typeGroup.type_data.map(tp => (
                            <TouchableOpacity
                              key={tp.ts_id}
                              style={styles.optionItem}
                              activeOpacity={0.7}
                              onPress={() => setDealItemType(item.item_id, tp)}>
                              <View style={styles.radioBorder}>
                                {sel.type?.ts_id === tp.ts_id && (
                                  <View style={styles.radioDot} />
                                )}
                              </View>
                              <Text style={styles.optionLabel}>{tp.ts_name}</Text>
                              {parseFloat(tp.price) > 0 && (
                                <Text style={styles.optionCharge}>
                                  +€{parseFloat(tp.price).toFixed(2)}
                                </Text>
                              )}
                            </TouchableOpacity>
                          ))}
                        </View>
                      )
                    ))}

                    {dealDressingGroups.map(dressingGroup => (
                      dressingGroup.dressing_data?.length > 0 && (
                        <View key={dressingGroup.dressing_id} style={styles.dealSubSection}>
                          <Text style={styles.dealSubSectionTitle}>
                            {dressingGroup.dressing_title || 'Dressing'}
                          </Text>
                          {dressingGroup.dressing_data.map(d => {
                            const isDressingSelected = (sel.dressings || []).some(
                              dItem => dItem.ds_id === d.ds_id,
                            );
                            return (
                              <TouchableOpacity
                                key={d.ds_id}
                                style={styles.optionItem}
                                activeOpacity={0.7}
                                onPress={() => setDealItemDressing(item.item_id, d)}>
                                <View style={styles.radioBorder}>
                                  {isDressingSelected && (
                                    <View style={styles.radioDot} />
                                  )}
                                </View>
                                <Text style={styles.optionLabel}>{d.dressing_name}</Text>
                                {parseFloat(d.price) > 0 && (
                                  <Text style={styles.optionCharge}>
                                    +€{parseFloat(d.price).toFixed(2)}
                                  </Text>
                                )}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )
                    ))}

                    {dealAddonGroups.map(addonGroup => (
                      addonGroup.ao_data?.length > 0 && (
                        <View key={addonGroup.ao_id} style={styles.dealSubSection}>
                          <View style={styles.dealAddonHeaderRow}>
                            <Text style={styles.dealSubSectionTitle}>
                              {addonGroup.ao_title || 'Addons'}
                            </Text>
                            {freeLimit > 0 && (
                              <View style={styles.freeItemsBadge}>
                                <Text style={styles.freeItemsBadgeText}>
                                  {freeLimit} FREE
                                </Text>
                              </View>
                            )}
                          </View>
                          {addonGroup.ao_data.map(a => {
                            const curQty = (sel.addons && sel.addons[a.as_id]?.quantity) || 0;
                            const freeQtyForThis = freeMap[a.as_id] || 0;
                            const isFree =
                              freeQtyForThis > 0 ||
                              String(a.isFreeInDeal) === '1' ||
                              a.isFreeInDeal === 1;
                            const freeLabel =
                              freeQtyForThis > 0 && freeQtyForThis < curQty
                                ? `${freeQtyForThis} FREE`
                                : 'FREE';
                            return (
                              <View key={a.as_id} style={styles.dealAddonRow}>
                                <View style={styles.dealAddonLabelWrap}>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                    <Text style={styles.optionLabel}>{a.as_name}</Text>
                                    {isFree && (
                                      <View style={styles.freeBadgePill}>
                                        <Text style={styles.freeBadgePillText}>{freeLabel}</Text>
                                      </View>
                                    )}
                                  </View>
                                  <Text style={styles.optionCharge}>
                                    +€{parseFloat(a.as_price || 0).toFixed(2)}
                                  </Text>
                                </View>
                                <View style={styles.addonStepper}>
                                  <TouchableOpacity
                                    style={styles.stepperBtn}
                                    onPress={() => updateDealItemAddonQty(item.item_id, a, -1)}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                                    <Text style={styles.stepperBtnText}>−</Text>
                                  </TouchableOpacity>
                                  <Text style={styles.stepperQty}>{curQty}</Text>
                                  <TouchableOpacity
                                    style={styles.stepperBtn}
                                    onPress={() => updateDealItemAddonQty(item.item_id, a, 1)}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                                    <Text style={styles.stepperBtnText}>+</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )
                    ))}
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.modalBottom}>
              <View>
                <Text style={styles.summaryLabel}>{t('totalPriceLabel')}</Text>
                <Text style={styles.summaryPrice}>€{calculateDealTotal}</Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  Boolean(getMissingDealTypeItem()) && styles.submitBtnDisabled,
                ]}
                activeOpacity={0.8}
                onPress={confirmDealToCart}>
                <Text style={styles.submitBtnText}>{t('addToCart')} - €{calculateDealTotal}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Order Details Modal (Pickup / Delivery) */}
      <Modal
        visible={orderDetailsVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setOrderDetailsVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.orderDetailsBackdrop}>
          <View style={styles.orderDetailsSheet}>
            <View style={styles.orderDetailsHeader}>
              <Text style={styles.orderDetailsTitle}>{t('orderDetails')}</Text>
              <TouchableOpacity
                style={styles.orderDetailsCloseBtn}
                onPress={() => setOrderDetailsVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <MaterialCommunityIcons name="close" size={20} color="#555" />
              </TouchableOpacity>
            </View>

            <View style={styles.orderTypeSwitcher}>
              <TouchableOpacity
                style={[
                  styles.orderTypeTab,
                  orderType === 'pickup' && styles.orderTypeTabActive,
                ]}
                onPress={() => setOrderType('pickup')}>
                <MaterialCommunityIcons
                  name="walk"
                  size={18}
                  color={orderType === 'pickup' ? '#222' : '#666'}
                />
                <Text
                  style={[
                    styles.orderTypeTabText,
                    orderType === 'pickup' && styles.orderTypeTabTextActive,
                  ]}>
                  Pickup
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.orderTypeTab,
                  orderType === 'delivery' && styles.orderTypeTabActive,
                ]}
                onPress={() => setOrderType('delivery')}>
                <MaterialCommunityIcons
                  name="truck-delivery"
                  size={18}
                  color={orderType === 'delivery' ? '#222' : '#666'}
                />
                <Text
                  style={[
                    styles.orderTypeTabText,
                    orderType === 'delivery' && styles.orderTypeTabTextActive,
                  ]}>
                  Delivery
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.formDropdown}
              onPress={() => {
                setUserPickerVisible(!userPickerVisible);
                if (userPickerVisible) {setUserSearchQuery('');}
              }}>
              <Text
                style={[
                  styles.formDropdownText,
                  !selectedUser && styles.formDropdownPlaceholder,
                ]}
                numberOfLines={1}>
                {selectedUser
                  ? `${selectedUser.name}${selectedUser.phone ? ` (${selectedUser.phone})` : ''}`
                  : 'Select user...'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={22} color="#666" />
            </TouchableOpacity>

            {userPickerVisible && (
              <View style={styles.dropdownPickerList}>
                <View style={styles.userSearchWrap}>
                  <MaterialCommunityIcons name="magnify" size={18} color="#94a3b8" />
                  <TextInput
                    style={styles.userSearchInput}
                    placeholder={t('searchNameOrPhone')}
                    placeholderTextColor="#94a3b8"
                    value={userSearchQuery}
                    onChangeText={setUserSearchQuery}
                    autoCapitalize="none"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                  />
                </View>
                <ScrollView nestedScrollEnabled style={styles.dropdownPickerScroll}>
                  {selectedUser && (
                    <TouchableOpacity
                      style={[styles.dropdownPickerItem, { backgroundColor: '#fef2f2' }]}
                      onPress={() => {
                        handleResetCustomer();
                        setUserPickerVisible(false);
                        setUserSearchQuery('');
                      }}>
                      <Text style={[styles.dropdownPickerItemText, { color: '#ef4444', fontWeight: '600' }]}>
                        ✕ Gast / Kunde abwählen
                      </Text>
                    </TouchableOpacity>
                  )}
                  {filteredUsers.map(u => (
                    <TouchableOpacity
                      key={u.id}
                      style={styles.dropdownPickerItem}
                      onPress={() => {
                        setSelectedUser(u);
                        setUserPickerVisible(false);
                        setUserSearchQuery('');
                        if (u.street && !streetQuery) {
                          setStreetQuery(u.street);
                        }
                        if (u.postal_code) {
                          const found = areas.find(a => String(a.postal_code) === String(u.postal_code));
                          if (found) {
                            setSelectedArea(found);
                          }
                        }
                        if (u.house_no && !houseNo) {
                          setHouseNo(u.house_no);
                        }
                      }}>
                      <Text style={styles.dropdownPickerItemText}>
                        {u.name} {u.phone ? `• ${u.phone}` : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {filteredUsers.length === 0 && (
                    <Text style={styles.dropdownPickerEmpty}>
                      {userSearchQuery.trim() ? t('noMatchFound') : t('noUsersFound')}
                    </Text>
                  )}
                </ScrollView>
              </View>
            )}

            {orderType === 'delivery' && (
              <>
                <TouchableOpacity
                  style={styles.formDropdown}
                  onPress={() => {
                    setAreaPickerVisible(!areaPickerVisible);
                    if (areaPickerVisible) {setAreaSearchQuery('');}
                  }}>
                  <Text style={styles.formDropdownText} numberOfLines={1}>
                    {selectedArea ? selectedArea.postal_code : t('searchPostalOrCity')}
                  </Text>
                  <MaterialCommunityIcons name="unfold-more-horizontal" size={20} color="#666" />
                </TouchableOpacity>

                {areaPickerVisible && (
                  <View style={styles.dropdownPickerList}>
                    <View style={styles.userSearchWrap}>
                      <MaterialCommunityIcons name="magnify" size={18} color="#94a3b8" />
                      <TextInput
                        style={styles.userSearchInput}
                        placeholder={t('searchPostalOrCity')}
                        placeholderTextColor="#94a3b8"
                        value={areaSearchQuery}
                        onChangeText={setAreaSearchQuery}
                        autoCapitalize="none"
                        autoCorrect={false}
                        clearButtonMode="while-editing"
                      />
                    </View>
                    <ScrollView nestedScrollEnabled style={styles.dropdownPickerScroll}>
                      {filteredAreas.map(a => (
                        <TouchableOpacity
                          key={a.id}
                          style={styles.dropdownPickerItem}
                          onPress={() => {
                            setSelectedArea(a);
                            setAreaPickerVisible(false);
                            setAreaSearchQuery('');
                          }}>
                          <Text style={styles.dropdownPickerItemText}>
                            {a.postal_code}{a.city ? ` • ${a.city}` : ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                      {filteredAreas.length === 0 && (
                        <Text style={styles.dropdownPickerEmpty}>
                          {areaSearchQuery.trim() ? t('noMatchFound') : t('noAreasFound')}
                        </Text>
                      )}
                    </ScrollView>
                  </View>
                )}

                <View style={styles.streetInputWrap}>
                  <TextInput
                    style={styles.formInput}
                    placeholder={t('searchStreets')}
                    placeholderTextColor="#999"
                    value={streetQuery}
                    onChangeText={handleStreetSearch}
                  />
                  {isSearchingStreet && (
                    <ActivityIndicator size="small" color="#666" style={styles.streetSearchLoader} />
                  )}
                </View>

                {streetSuggestions.length > 0 && (
                  <View style={styles.streetSuggestionsList}>
                    {streetSuggestions.map(s => (
                      <TouchableOpacity
                        key={s.place_id || s.osm_id}
                        style={styles.streetSuggestionItem}
                        onPress={() => handleSelectStreet(s)}>
                        <MaterialCommunityIcons name="map-marker-outline" size={16} color="#d32f2f" />
                        <Text style={styles.streetSuggestionText} numberOfLines={1}>
                          {s._road || s.address?.road || s.address?.name || s.display_name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                <TextInput
                  style={styles.formInput}
                  placeholder={t('houseNo')}
                  placeholderTextColor="#999"
                  value={houseNo}
                  onChangeText={setHouseNo}
                />
              </>
            )}

            <View style={{ marginTop: 16 }}>
              <TouchableOpacity
                style={[styles.orderDetailsSaveBtn, { backgroundColor: '#16a34a', marginTop: 0 }]}
                onPress={() => setOrderDetailsVisible(false)}>
                <Text style={styles.orderDetailsSaveBtnText}>{t('done')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Tables Modal */}
      <Modal
        visible={tablesModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setTablesModalVisible(false)}>
        <View style={styles.tablesModalBackdrop}>
          <View style={styles.tablesModalSheet}>
            <View style={styles.tablesModalHeader}>
              <Text style={styles.tablesModalTitle}>{t('tables')}</Text>
              <View style={styles.tablesHeaderActions}>
                <TouchableOpacity
                  style={styles.tablesRefreshBtn}
                  onPress={() => fetchTablesData()}>
                  <MaterialCommunityIcons name="refresh" size={20} color="#333" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.tablesCloseBtn}
                  onPress={() => setTablesModalVisible(false)}>
                  <MaterialCommunityIcons name="close" size={24} color="#333" />
                </TouchableOpacity>
              </View>
            </View>

            {loadingTables ? (
              <View style={styles.tablesLoaderWrap}>
                <ActivityIndicator size="large" color="#4caf50" />
              </View>
            ) : (
              <ScrollView
                style={styles.tablesScroll}
                contentContainerStyle={styles.tablesGrid}>
                {tables.map(tbl => renderTableCard(tbl))}
                {tables.length === 0 && (
                  <View style={styles.tablesEmptyWrap}>
                    <Text style={styles.tablesEmptyText}>{t('noTablesFound')}</Text>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Edit Price Modal (matching foodola-pos) */}
      <Modal
        visible={priceDialog.visible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setPriceDialog({ visible: false, item: null, price: '' })}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.priceModalBackdrop}>
          <View style={styles.priceModalBox}>
            <View style={styles.priceModalHeader}>
              <View style={styles.priceModalTitleWrap}>
                <Text style={styles.priceModalTitle}>{t('editPrice')}</Text>
                <Text style={styles.priceModalSubtitle} numberOfLines={1}>
                  {priceDialog.item?.product?.name || priceDialog.item?.deal_name || t('articleFallback')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setPriceDialog({ visible: false, item: null, price: '' });
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <MaterialCommunityIcons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.priceModalInputWrap}>
              <Text style={styles.priceModalEuro}>€</Text>
              <TextInput
                style={styles.priceModalInput}
                keyboardType="decimal-pad"
                selectTextOnFocus
                value={priceDialog.price}
                onChangeText={text => setPriceDialog(prev => ({ ...prev, price: text }))}
                onSubmitEditing={handlePriceUpdate}
                returnKeyType="done"
              />
            </View>

            <View style={styles.priceModalActions}>
              <TouchableOpacity
                style={styles.priceModalCancelBtn}
                onPress={() => {
                  Keyboard.dismiss();
                  setPriceDialog({ visible: false, item: null, price: '' });
                }}>
                <Text style={styles.priceModalCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.priceModalSaveBtn}
                onPress={handlePriceUpdate}>
                <Text style={styles.priceModalSaveText}>{t('save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Split Order Modal (matching foodola-pos) */}
      <Modal
        visible={splitModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setSplitModalVisible(false)}>
        <View style={styles.splitModalBackdrop}>
          <View style={styles.splitModalSheet}>
            <View style={styles.splitModalHeader}>
              <View style={styles.splitModalTitleWrap}>
                <View style={styles.splitTitleRow}>
                  <MaterialCommunityIcons name="call-split" size={20} color="#1d4ed8" />
                  <Text style={styles.splitModalTitle}>{t('splitOrder')}</Text>
                </View>
                <Text style={styles.splitModalSubtitle}>
                  {selectedTable ? `${t('tablePrefix')}: ${selectedTable.table_name}` : t('splitCartTitle')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSplitModalVisible(false)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <MaterialCommunityIcons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.splitModalScroll}
              contentContainerStyle={styles.splitModalScrollInner}
              showsVerticalScrollIndicator={true}>
              {cartItems.map((item) => {
                const foundSplit = selectedSplitItems.find(s => s.id === item.id);
                const splitQty = foundSplit?.quantity || 0;
                const remainingQty = (item.quantity || 1) - splitQty;
                const unitPrice = parseFloat(item.customPrice != null ? item.customPrice : (item.unitPrice || item.product?.price || 0)) || 0;
                const splitSubtotal = (unitPrice * splitQty).toFixed(2);

                const isDealItem = item.product?.isDeal || item.isDeal;
                const hasDealCustoms = isDealItem && item.deal_items && item.deal_items.length > 0;
                const hasProdCustoms =
                  !isDealItem &&
                  Boolean(
                    item.type ||
                    (item.dressings && item.dressings.length > 0) ||
                    item.dressing ||
                    (item.addons && item.addons.length > 0)
                  );

                return (
                  <View key={item.id} style={styles.splitItemCard}>
                    <View style={styles.splitItemTop}>
                      <View style={styles.splitItemInfo}>
                        <Text style={styles.splitItemTitle} numberOfLines={2}>
                          {item.product?.name || item.deal_name}
                        </Text>
                        <Text style={styles.splitItemPrice}>
                          €{unitPrice.toFixed(2)} × {item.quantity || 1}
                        </Text>
                      </View>
                      <View style={styles.splitItemSubtotalWrap}>
                        <Text style={styles.splitItemSubtotalLabel}>{t('splitAmount')}</Text>
                        <Text style={styles.splitItemSubtotalVal}>€{splitSubtotal}</Text>
                      </View>
                    </View>

                    {(hasDealCustoms || hasProdCustoms) && (
                      <View style={styles.splitItemCustoms}>
                        {isDealItem ? (
                          (item.deal_items || []).map((di, diIdx) => {
                            const p = di.items_products?.[0];
                            if (!p) {
                              return null;
                            }
                            return (
                              <Text key={diIdx} style={styles.splitCustomText}>
                                • {p.prod_name}
                              </Text>
                            );
                          })
                        ) : (
                          <>
                            {item.type && (
                              <Text style={styles.splitCustomText}>
                                • {item.type.type_title || 'Typ'}: {item.type.ts_name}
                              </Text>
                            )}
                            {(item.dressings || (item.dressing ? [item.dressing] : [])).map(d => (
                              <Text key={d.ds_id} style={styles.splitCustomText}>
                                • Dressing: {d.dressing_name}
                              </Text>
                            ))}
                            {(item.addons || []).map(a => (
                              <Text key={a.as_id} style={styles.splitCustomText}>
                                + {a.as_name}
                              </Text>
                            ))}
                          </>
                        )}
                      </View>
                    )}

                    <View style={styles.splitItemBottom}>
                      <Text style={styles.splitRemainingText}>
                        Verbleibend: <Text style={styles.splitRemainingBold}>{remainingQty}</Text>
                      </Text>
                      <View style={styles.splitStepper}>
                        <TouchableOpacity
                          style={[styles.splitStepperBtn, splitQty === 0 && styles.splitStepperBtnDisabled]}
                          onPress={() => handleRemoveSplitItem(item)}
                          disabled={splitQty === 0}>
                          <MaterialCommunityIcons name="minus" size={16} color={splitQty === 0 ? '#cbd5e1' : '#334155'} />
                        </TouchableOpacity>
                        <View style={styles.splitStepperQtyBox}>
                          <Text style={styles.splitStepperQtyText}>{splitQty}</Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.splitStepperBtn, remainingQty === 0 && styles.splitStepperBtnDisabled]}
                          onPress={() => handleAddSplitItem(item)}
                          disabled={remainingQty === 0}>
                          <MaterialCommunityIcons name="plus" size={16} color={remainingQty === 0 ? '#cbd5e1' : '#1d4ed8'} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <View style={styles.splitModalFooter}>
              {/* Payment Type Selection */}
              <View style={styles.splitPaymentRow}>
                <Text style={styles.splitPaymentLabel}>{t('paymentMethod')}</Text>
                <View style={styles.splitPaymentBtns}>
                  <TouchableOpacity
                    style={[styles.splitPaymentBtn, splitPaymentType === 'cash' && styles.splitPaymentBtnActive]}
                    onPress={() => {
                      setSplitPaymentType('cash');
                      setSplitTipAmount(0);
        setSplitPaymentType('cash');
                    }}>
                    <MaterialCommunityIcons
                      name="cash"
                      size={14}
                      color={splitPaymentType === 'cash' ? '#fff' : '#444'}
                    />
                    <Text style={[styles.splitPaymentBtnText, splitPaymentType === 'cash' && styles.splitPaymentBtnTextActive]}>
                      Cash
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.splitPaymentBtn, splitPaymentType === 'online' && styles.splitPaymentBtnActive]}
                    onPress={() => {
                      setSplitPaymentType('online');
                      setTipModalState({ visible: true, mode: 'split' });
                    }}>
                    <MaterialCommunityIcons
                      name="credit-card-outline"
                      size={14}
                      color={splitPaymentType === 'online' ? '#fff' : '#444'}
                    />
                    <Text style={[styles.splitPaymentBtnText, splitPaymentType === 'online' && styles.splitPaymentBtnTextActive]}>
                      Online
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Tax & Total */}
              <View style={styles.splitSummaryRow}>
                <View style={styles.splitTaxCol}>
                  <Text style={styles.splitTaxText}>{t('vat7')} €{splitNettoTotal}</Text>
                  <Text style={styles.splitTaxText}>{t('vat19')} €{splitMettoTotal}</Text>
                </View>
                <View style={styles.splitTotalCol}>
                  {splitPaymentType === 'online' && splitTipAmount > 0 && (
                    <Text style={styles.tipBadgeText}>
                      +{t('tipLabel')} €{splitTipAmount.toFixed(2)}
                    </Text>
                  )}
                  <Text style={styles.splitTotalLabel}>{t('splitTotal')}</Text>
                  <Text style={styles.splitTotalVal}>€{splitPayableTotal.toFixed(2)}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.splitSubmitBtn,
                  (selectedSplitItems.length === 0 || isPlacingSplitOrder) && styles.splitSubmitBtnDisabled,
                ]}
                onPress={handlePlaceSplitOrder}
                disabled={selectedSplitItems.length === 0 || isPlacingSplitOrder}
                activeOpacity={0.8}>
                {isPlacingSplitOrder ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="check-circle-outline" size={18} color="#fff" />
                    <Text style={styles.splitSubmitBtnText}>
                      {t('placeSplitOrder')} • €{splitPayableTotal.toFixed(2)}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <LogoutModal
        modalVisible={logoutModalVisible}
        setModalVisible={() => setLogoutModalVisible(false)}
      />
      <TipModal
        visible={tipModalState.visible}
        baseAmount={
          tipModalState.mode === 'split'
            ? splitTotal.toFixed(2)
            : baseGrandTotal
        }
        initialTip={tipModalState.mode === 'split' ? splitTipAmount : tipAmount}
        onConfirmTip={amt => {
          if (tipModalState.mode === 'split') {
            setSplitTipAmount(amt);
          } else {
            setTipAmount(amt);
          }
          setTipModalState(prev => ({ ...prev, visible: false }));
        }}
        onSkip={() => {
          if (tipModalState.mode === 'split') {
            setSplitTipAmount(0);
        setSplitPaymentType('cash');
          } else {
            setTipAmount(0);
          }
          setTipModalState(prev => ({ ...prev, visible: false }));
        }}
        onClose={() => setTipModalState(prev => ({ ...prev, visible: false }))}
      />
      <TapToPayModal
        visible={tapToPayState.visible}
        amount={tapToPayState.amount}
        branchId={tapToPayState.branchId}
        description={
          selectedTable
            ? `Table ${selectedTable.table_name || selectedTable.id}`
            : `POS ${orderType}`
        }
        onCancel={() => setTapToPayState(prev => ({ ...prev, visible: false }))}
        onSuccess={paymentIntentId => {
          const mode = tapToPayState.mode;
          setTapToPayState(prev => ({ ...prev, visible: false }));
          if (mode === 'split') {
            submitPlaceSplitOrder(paymentIntentId);
          } else {
            submitPlaceOrder(paymentIntentId);
          }
        }}
      />
    </SafeAreaView>
  );
};

export default NumpadScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f0f0f0',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#c8c8d0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: '#aaa',
  },
  onlineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#4caf50',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 3,
  },
  badgeText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  posHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#d0d0d0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: '#bbb',
  },
  headerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerRightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLogoutBtn: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: '#fee2e2',
  },
  headerItemText: {
    fontSize: 14,
    color: '#222',
    fontWeight: '500',
  },
  euroPrefix: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#222',
    marginRight: 3,
  },
  cartContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  loaderWrap: {
    marginTop: 35,
    alignItems: 'center',
  },
  cartHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  cartHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  cartCountBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  cartCountBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  cartClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2',
  },
  cartClearBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#dc2626',
  },
  cartListContent: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  cartCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 5,
    borderWidth: 1,
    borderColor: '#e8edf2',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  cartCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tableItemCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.8,
    borderColor: '#94a3b8',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableItemCheckboxActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  cartItemThumb: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  cartItemThumbFallback: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCardHeadInfo: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0f172a',
    lineHeight: 16,
  },
  cartItemUnitPrice: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
    fontWeight: '500',
  },
  cartCardPriceWrap: {
    alignItems: 'flex-end',
    paddingLeft: 4,
  },
  cartItemSubtotal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#16a34a',
  },
  cartCustomizationsBox: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  dealSubDetails: {
    gap: 2,
  },
  dealSubProdBlock: {
    marginTop: 3,
  },
  dealProdTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1e293b',
  },
  cartItemSub: {
    fontSize: 11,
    color: '#64748b',
    marginLeft: 8,
    lineHeight: 15,
  },
  cartCardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#f8fafc',
  },
  cartCustomsToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  cartCustomsToggleText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#2563eb',
  },
  cartStepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  cartStepperBtnMinus: {
    width: 24,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  cartStepperQty: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0f172a',
  },
  cartStepperBtnPlus: {
    width: 24,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16a34a',
  },
  cartRemoveBtn: {
    width: 24,
    height: 22,
    borderRadius: 5,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartEmptyWrap: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartEmptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  cartEmptyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  cartEmptySubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 3,
  },
  cartSummaryFooter: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 3,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  summaryDualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryDualCol: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 1,
  },
  summaryInlineCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  discountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  discountErrorText: {
    fontSize: 9,
    color: '#ef4444',
    marginTop: 1,
    marginLeft: 2,
  },
  summaryRowLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748b',
  },
  summaryRowVal: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1e293b',
  },
  discountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 64,
    height: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 5,
    backgroundColor: '#fff',
    paddingHorizontal: 5,
  },
  discountInput: {
    flex: 1,
    fontSize: 11,
    color: '#1e293b',
    paddingVertical: 0,
    textAlign: 'right',
  },
  shippingCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shippingCheckboxLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748b',
  },
  shippingInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 64,
    height: 22,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 5,
    backgroundColor: '#fff',
    paddingHorizontal: 5,
  },
  shippingInput: {
    flex: 1,
    fontSize: 11,
    color: '#1e293b',
    paddingVertical: 0,
    textAlign: 'right',
  },
  euroUnit: {
    fontSize: 10,
    color: '#94a3b8',
    marginLeft: 2,
  },
  summaryBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: '#f1f5f9',
    paddingTop: 4,
    marginTop: 1,
  },
  paymentTypeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  paymentTypeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
  },
  paymentTypeBtnActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  paymentTypeBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  paymentTypeBtnTextActive: {
    color: '#fff',
  },
  grandTotalWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  grandTotalLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginRight: 4,
  },
  tipBadgeText: {
    fontSize: 11,
    color: '#16a34a',
    fontWeight: '700',
  },
  grandTotalVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#16a34a',
  },
  freeBadgePill: {
    backgroundColor: '#dcfce7',
    borderColor: '#86efac',
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  freeBadgePillText: {
    color: '#15803d',
    fontSize: 9,
    fontWeight: '700',
  },
  inputErrorBorder: {
    borderColor: '#ef4444',
    borderWidth: 1.5,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0e0e0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderTopWidth: 1,
    borderColor: '#ccc',
  },
  inputPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
  },
  prefixNumber: {
    fontSize: 14,
    color: '#333',
  },
  inputField: {
    flex: 1,
    minHeight: 32,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#aaa',
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  inputText: {
    fontSize: 16,
    color: '#000',
  },
  backspaceBtn: {
    paddingHorizontal: 10,
  },
  numpad: {
    backgroundColor: '#e0e0e0',
  },
  padRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: '#ccc',
  },
  sideCell: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d5d5d5',
    borderRightWidth: 1,
    borderColor: '#ccc',
    paddingVertical: 8,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderLeftWidth: 1,
    borderColor: '#ccc',
  },
  specialCell: {
    backgroundColor: '#d8d8d8',
  },
  bigNum: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111',
  },
  plusSign: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#111',
  },
  actionLabel: {
    fontSize: 10,
    color: '#444',
    marginTop: 1,
  },
  confirmSkuCell: {
    backgroundColor: '#dcfce7',
  },
  confirmSkuLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#16a34a',
    marginTop: 1,
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderTopWidth: 1,
    borderColor: '#cbd5e1',
  },
  bottomBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRightWidth: 1,
    borderColor: '#cbd5e1',
    gap: 2,
  },
  kitchenBottomBtn: {
    backgroundColor: '#0f766e',
  },
  flipBottomBtnActive: {
    backgroundColor: '#dbeafe',
  },
  bottomBtnLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  bottomBtnWhiteLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
  },
  greenBtn: {
    backgroundColor: '#16a34a',
    borderRightWidth: 0,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  catalogWrap: {
    backgroundColor: '#f2f2f2',
    borderTopWidth: 1,
    borderColor: '#ccc',
  },
  categoryNav: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e5e5e5',
    borderBottomWidth: 1,
    borderColor: '#d0d0d0',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  categoryScroll: {
    paddingRight: 10,
    alignItems: 'center',
    gap: 6,
  },
  categoryTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d0d0d0',
  },
  categoryTabActive: {
    backgroundColor: '#1565c0',
    borderColor: '#1565c0',
  },
  categoryTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#444',
  },
  categoryTabTextActive: {
    color: '#ffffff',
  },
  productGrid: {
    height: 156,
    paddingVertical: 4,
  },
  productRowsContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  productRowScroll: {
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  productCard: {
    width: 125,
    height: 68,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#dcdcdc',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    marginRight: 8,
  },
  productDetails: {
    flex: 1,
    padding: 8,
    justifyContent: 'space-between',
  },
  productTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111',
    lineHeight: 16,
  },
  productCost: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2e7d32',
    alignSelf: 'flex-end',
  },
  catalogFooter: {
    backgroundColor: '#e8ecf2',
    borderTopWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  catalogFooterTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catalogActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flipPlaceOrderBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    elevation: 4,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  flipPlaceOrderBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  flipSplitOrderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#1d4ed8',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  flipSplitOrderBtnText: {
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '700',
  },
  backToNumpadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1565c0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    gap: 6,
  },
  backToNumpadText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  catalogTotalWrap: {
    alignItems: 'center',
  },
  catalogCount: {
    fontSize: 11,
    color: '#666',
  },
  catalogTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111',
  },
  catalogDeleteBtn: {
    padding: 8,
    backgroundColor: '#fff',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  emptyProducts: {
    width: 250,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyProductsText: {
    color: '#888',
    fontSize: 13,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    height: '80%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#eee',
    backgroundColor: '#fafafa',
  },
  modalHeadline: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111',
    flex: 1,
    marginRight: 10,
  },
  modalContent: {
    flex: 1,
    backgroundColor: '#fff',
  },
  modalContentInner: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  optionSection: {
    marginTop: 14,
  },
  optionSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#555',
    textTransform: 'uppercase',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderColor: '#eee',
  },
  optionLabel: {
    flex: 1,
    fontSize: 15,
    color: '#222',
    marginLeft: 12,
  },
  optionCharge: {
    fontSize: 14,
    color: '#2e7d32',
    fontWeight: '600',
    marginLeft: 8,
  },
  radioBorder: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#5cb85c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#5cb85c',
  },
  checkSquare: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#5cb85c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSquareActive: {
    backgroundColor: '#5cb85c',
  },
  modalBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: '#eee',
    backgroundColor: '#fafafa',
  },
  summaryLabel: {
    fontSize: 11,
    color: '#777',
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  summaryPrice: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  submitBtn: {
    backgroundColor: '#5cb85c',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 6,
  },
  submitBtnDisabled: {
    backgroundColor: '#94a3b8',
    opacity: 0.75,
  },
  submitBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  requiredStar: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '700',
  },
  dealItemIcon: {
    marginTop: 2,
  },
  dealItemContent: {
    flex: 1,
    marginLeft: 8,
  },
  dealItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  dealItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#222',
    marginBottom: 3,
  },
  dealItemProd: {
    fontSize: 12,
    color: '#555',
    marginTop: 1,
  },
  dealSectionBlock: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#e0e0e0',
  },
  dealSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#e53935',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dealSingleProd: {
    fontSize: 14,
    color: '#333',
    paddingVertical: 6,
    paddingLeft: 4,
  },
  dealSubSection: {
    marginTop: 8,
    paddingLeft: 8,
    borderLeftWidth: 2,
    borderColor: '#e0e0e0',
  },
  dealSubSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#666',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  dealBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#e53935',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    zIndex: 10,
  },
  dealBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  // Header Table & Order Type
  headerItemTableActive: {
    backgroundColor: '#ffebee',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerItemTextTableActive: {
    color: '#e53935',
    fontWeight: '700',
  },
  tableClearBtn: {
    marginLeft: 4,
  },
  headerItemOrderType: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  headerItemOrderTypeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#333',
  },

  // Order Details Modal (Image 1)
  orderDetailsBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  orderDetailsSheet: {
    width: '90%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  orderDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  orderDetailsTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#e53935',
  },
  orderDetailsCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  orderTypeSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#f0f2f5',
    borderRadius: 8,
    padding: 3,
    marginBottom: 14,
  },
  orderTypeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 6,
  },
  orderTypeTabActive: {
    backgroundColor: '#fff',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  orderTypeTabText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#666',
  },
  orderTypeTabTextActive: {
    color: '#111',
    fontWeight: '700',
  },
  formDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#d0d5dd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 12,
    backgroundColor: '#fff',
  },
  formDropdownText: {
    fontSize: 15,
    color: '#222',
    flex: 1,
  },
  formDropdownPlaceholder: {
    color: '#999',
  },
  dropdownPickerList: {
    maxHeight: 240,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    marginBottom: 12,
    backgroundColor: '#fafafa',
  },
  userSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    backgroundColor: '#fff',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  userSearchInput: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    fontSize: 14,
    color: '#222',
  },
  dropdownPickerScroll: {
    paddingVertical: 4,
  },
  dropdownPickerItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderColor: '#eee',
  },
  dropdownPickerItemText: {
    fontSize: 14,
    color: '#333',
  },
  dropdownPickerEmpty: {
    padding: 12,
    fontSize: 13,
    color: '#888',
    textAlign: 'center',
  },
  streetInputWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  formInput: {
    borderWidth: 1,
    borderColor: '#d0d5dd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: '#222',
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  streetSearchLoader: {
    position: 'absolute',
    right: 12,
    top: 14,
  },
  streetSuggestionsList: {
    maxHeight: 160,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    marginTop: -8,
    marginBottom: 12,
    backgroundColor: '#fff',
    elevation: 3,
  },
  streetSuggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderColor: '#f0f0f0',
  },
  streetSuggestionText: {
    fontSize: 13,
    color: '#333',
    flex: 1,
  },
  orderDetailsSaveBtn: {
    backgroundColor: '#e53935',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  orderDetailsSaveBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },

  // Tables Modal (Image 2 & 4)
  tablesModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  tablesModalSheet: {
    width: '100%',
    height: '85%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 16,
    paddingHorizontal: 14,
  },
  tablesModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: '#eee',
    marginBottom: 10,
  },
  tablesModalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#222',
  },
  tablesHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tablesRefreshBtn: {
    padding: 4,
  },
  tablesCloseBtn: {
    padding: 4,
  },
  tablesLoaderWrap: {
    paddingVertical: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tablesScroll: {
    flex: 1,
  },
  tablesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingBottom: 30,
    gap: 12,
  },
  tablesEmptyWrap: {
    width: '100%',
    paddingVertical: 40,
    alignItems: 'center',
  },
  tablesEmptyText: {
    color: '#888',
    fontSize: 15,
  },

  // Table Card (Matches foodola.foodola.shop/pos)
  tableCard: {
    width: '48%',
    minHeight: 185,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: '#fff',
    padding: 10,
    position: 'relative',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  tableCardSelected: {
    backgroundColor: '#fff8f6',
    borderColor: '#e53935',
  },
  tableCardOccupiedBorder: {
    borderColor: '#f44336',
  },
  tableCardAvailableBorder: {
    borderColor: '#4caf50',
  },
  tableReservationBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: '#1976d2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderTopLeftRadius: 10,
    borderBottomRightRadius: 8,
    zIndex: 6,
  },
  tableReservationBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  tableCardBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#e53935',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 8,
    zIndex: 5,
  },
  tableCardBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  tableImageContainer: {
    width: '100%',
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 4,
  },
  tableImage: {
    width: '90%',
    height: 68,
  },
  tableImageFallback: {
    width: 68,
    height: 68,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  tableNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#222',
    textAlign: 'center',
  },
  tableNameTextSelected: {
    color: '#e53935',
  },
  tableSeatsText: {
    fontSize: 11,
    color: '#666',
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
  },
  tableSeatsTextSelected: {
    color: '#e53935',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusPillOccupied: {
    backgroundColor: '#f44336',
  },
  statusPillAvailable: {
    backgroundColor: '#4caf50',
  },
  statusPillText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'lowercase',
  },
  occupiedTimePill: {
    flexDirection: 'row',
    backgroundColor: '#e53935',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 6,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  occupiedTimePillText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  availableSpacer: {
    height: 12,
  },

  // Deal Modal Addons & Free items (Matches foodola-pos)
  dealAddonHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  freeItemsBadge: {
    backgroundColor: '#1976d2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  freeItemsBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  dealAddonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: '#eee',
  },
  dealAddonLabelWrap: {
    flex: 1,
    paddingRight: 10,
  },
  addonStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#eee',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
  },
  stepperQty: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#222',
  },
  cartItemUnitPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  cartItemEditPriceBtn: {
    padding: 3,
    backgroundColor: '#eff6ff',
    borderRadius: 4,
    borderWidth: 0.5,
    borderColor: '#bfdbfe',
  },
  priceModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  priceModalBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    width: '100%',
    maxWidth: 340,
    padding: 20,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  priceModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  priceModalTitleWrap: {
    flex: 1,
    marginRight: 10,
  },
  priceModalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  priceModalSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  priceModalInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#2563eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 20,
    backgroundColor: '#f8fafc',
  },
  priceModalEuro: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 6,
  },
  priceModalInput: {
    flex: 1,
    height: 48,
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  priceModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  priceModalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  priceModalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  priceModalSaveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  priceModalSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  customerTopBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderBottomWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  customerTopBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#1e3a8a',
  },
  customerTopBannerBold: {
    fontWeight: '700',
    color: '#1d4ed8',
  },
  customerBannerClearBtn: {
    padding: 2,
  },
  cartHeaderRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartSplitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  cartSplitBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1d4ed8',
  },
  tableActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  tableActionHalfBtn: {
    flex: 1,
    marginBottom: 0,
  },
  kitchenSlipActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#f0fdfa',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#99f6e4',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  kitchenSlipActionBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0f766e',
  },
  tablePlaceOrderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#16a34a',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  tablePlaceOrderBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  splitOrderActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingVertical: 6,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  splitOrderActionBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  splitModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  splitModalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    height: '80%',
    flexDirection: 'column',
  },
  splitModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#e2e8f0',
    flexShrink: 0,
  },
  splitModalTitleWrap: {
    flex: 1,
  },
  splitTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  splitModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  splitModalSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  splitModalScroll: {
    flex: 1,
    paddingHorizontal: 16,
    minHeight: 0,
  },
  splitModalScrollInner: {
    paddingVertical: 12,
    paddingBottom: 16,
  },
  splitItemCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    marginBottom: 10,
  },
  splitItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  splitItemInfo: {
    flex: 1,
    marginRight: 8,
  },
  splitItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  splitItemPrice: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  splitItemSubtotalWrap: {
    alignItems: 'flex-end',
  },
  splitItemSubtotalLabel: {
    fontSize: 11,
    color: '#64748b',
  },
  splitItemSubtotalVal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  splitItemCustoms: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  splitCustomText: {
    fontSize: 11,
    color: '#64748b',
  },
  splitItemBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderColor: '#e2e8f0',
  },
  splitRemainingText: {
    fontSize: 12,
    color: '#64748b',
  },
  splitRemainingBold: {
    fontWeight: '700',
    color: '#0f172a',
  },
  splitStepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  splitStepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitStepperBtnDisabled: {
    backgroundColor: '#f1f5f9',
    borderColor: '#e2e8f0',
  },
  splitStepperQtyBox: {
    minWidth: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitStepperQtyText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  splitModalFooter: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    flexShrink: 0,
  },
  splitPaymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  splitPaymentLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  splitPaymentBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  splitPaymentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
  },
  splitPaymentBtnActive: {
    backgroundColor: '#1d4ed8',
  },
  splitPaymentBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  splitPaymentBtnTextActive: {
    color: '#ffffff',
  },
  splitSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  splitTaxCol: {
    gap: 2,
  },
  splitTaxText: {
    fontSize: 11,
    color: '#64748b',
  },
  splitTotalCol: {
    alignItems: 'flex-end',
  },
  splitTotalLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  splitTotalVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  splitSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1d4ed8',
    paddingVertical: 12,
    borderRadius: 10,
  },
  splitSubmitBtnDisabled: {
    backgroundColor: '#94a3b8',
  },
  splitSubmitBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
