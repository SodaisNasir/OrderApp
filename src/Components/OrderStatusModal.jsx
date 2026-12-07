import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {scale, verticalScale} from 'react-native-size-matters';
import {Colors} from '../../important/Colors';
import {PoppinsFont} from '../Constants/fonts';
import {useLanguage} from '../Localization/LanguageContext';

const STATUS_OPTIONS = [
  {
    key: 'pending',
    labelKey: 'accept',
    icon: 'check-circle-outline',
    color: '#16A34A',
    bg: '#DCFCE7',
    showFor: ['neworder'],
  },
  {
    key: 'delivered',
    labelKey: 'delivered',
    icon: 'truck-check-outline',
    color: Colors.primary,
    bg: '#DBEAFE',
    showFor: ['neworder', 'pending', 'shipped'],
  },
  {
    key: 'canceled',
    labelKey: 'canceled',
    icon: 'close-circle-outline',
    color: '#DC2626',
    bg: '#FEE2E2',
    showFor: ['neworder', 'pending', 'shipped'],
  },
];

const OrderStatusModal = ({
  visible,
  order,
  loading,
  onSelectStatus,
  onClose,
}) => {
  const {t} = useLanguage();
  const currentStatus = String(order?.status || '').toLowerCase();
  const options = STATUS_OPTIONS.filter(
    opt => !currentStatus || opt.showFor.includes(currentStatus),
  );

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={() => !loading && onClose()}>
      <TouchableWithoutFeedback onPress={() => !loading && onClose()}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.header}>
                <View>
                  <Text style={styles.title}>{t('orderStatus')}</Text>
                  <Text style={styles.subtitle}>
                    {t('orderNumber', {id: order?.id})}
                    {currentStatus ? ` (${currentStatus})` : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  disabled={loading}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                  <MaterialCommunityIcons
                    name="close"
                    size={scale(20)}
                    color="#666"
                  />
                </TouchableOpacity>
              </View>

              {loading ? (
                <View style={styles.loaderBox}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                  <Text style={styles.loaderText}>{t('updatingStatus')}</Text>
                </View>
              ) : (
                <View style={styles.optionsList}>
                  {options.map(opt => (
                    <TouchableOpacity
                      key={opt.key}
                      activeOpacity={0.8}
                      onPress={() => onSelectStatus(opt.key)}
                      style={[styles.optionBtn, {backgroundColor: opt.bg}]}>
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={scale(20)}
                        color={opt.color}
                      />
                      <Text style={[styles.optionText, {color: opt.color}]}>
                        {t(opt.labelKey)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: scale(24),
  },
  card: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: scale(14),
    padding: scale(16),
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: verticalScale(12),
    paddingBottom: verticalScale(8),
    borderBottomWidth: 1,
    borderBottomColor: '#EFEFEF',
  },
  title: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(15),
    color: Colors.black,
  },
  subtitle: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(11),
    color: '#666',
  },
  optionsList: {
    gap: verticalScale(10),
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(10),
    paddingVertical: verticalScale(11),
    paddingHorizontal: scale(14),
    borderRadius: scale(10),
  },
  optionText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(13),
  },
  loaderBox: {
    paddingVertical: verticalScale(20),
    alignItems: 'center',
    gap: verticalScale(8),
  },
  loaderText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(12),
    color: '#555',
  },
});

export default OrderStatusModal;
