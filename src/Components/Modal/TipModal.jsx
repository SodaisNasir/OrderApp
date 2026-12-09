import React, { useEffect, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Colors } from '../../../important/Colors';
import { useLanguage } from '../../Localization/LanguageContext';

const QUICK_TIPS = [1, 2, 5, 10];

const TipModal = ({
  visible,
  baseAmount,
  initialTip = 0,
  onConfirmTip,
  onSkip,
  onClose,
}) => {
  const { t } = useLanguage();
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    if (visible) {
      setInputValue(initialTip > 0 ? Number(initialTip).toFixed(2) : '');
    }
  }, [visible, initialTip]);

  const parsedTip = Math.max(
    0,
    parseFloat(String(inputValue).replace(',', '.')) || 0,
  );
  const baseNum = parseFloat(baseAmount) || 0;
  const totalWithTip = (baseNum + parsedTip).toFixed(2);

  const handleTipPress = () => {
    Keyboard.dismiss();
    if (parsedTip <= 0) {
      Alert.alert(t('notice'), t('enterValidTipMsg'));
      return;
    }
    onConfirmTip?.(Number(parsedTip.toFixed(2)));
  };

  const handleSkipPress = () => {
    Keyboard.dismiss();
    onSkip?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose || handleSkipPress}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <MaterialCommunityIcons
                name="hand-coin-outline"
                size={22}
                color={Colors.primary || '#16a34a'}
              />
              <Text style={styles.title}>{t('addTipTitle')}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose || handleSkipPress}
              style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={22} color="#555" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>{t('tipOptionalMsg')}</Text>

          <View style={styles.quickRow}>
            {QUICK_TIPS.map(amt => {
              const isSelected = Math.abs(parsedTip - amt) < 0.001;
              return (
                <TouchableOpacity
                  key={amt}
                  style={[
                    styles.quickChip,
                    isSelected && styles.quickChipActive,
                  ]}
                  onPress={() => setInputValue(amt.toFixed(2))}>
                  <Text
                    style={[
                      styles.quickChipText,
                      isSelected && styles.quickChipTextActive,
                    ]}>
                    +€{amt}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.inputWrap}>
            <Text style={styles.currencyPrefix}>€</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor="#9ca3af"
              keyboardType="decimal-pad"
              returnKeyType="done"
              value={inputValue}
              onChangeText={setInputValue}
              onSubmitEditing={Keyboard.dismiss}
            />
          </View>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('total')}:</Text>
            <Text style={styles.totalVal}>€{totalWithTip}</Text>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.skipBtn}
              onPress={handleSkipPress}>
              <Text style={styles.skipText}>{t('skipTip')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.tipBtn}
              onPress={handleTipPress}>
              <Text style={styles.tipBtnText}>{t('tipButton')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 14,
  },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  quickChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#f9fafb',
    alignItems: 'center',
  },
  quickChipActive: {
    backgroundColor: Colors.primary || '#16a34a',
    borderColor: Colors.primary || '#16a34a',
  },
  quickChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  quickChipTextActive: {
    color: '#fff',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 14,
    backgroundColor: '#fff',
  },
  currencyPrefix: {
    fontSize: 20,
    fontWeight: '700',
    color: '#374151',
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    paddingVertical: 0,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  },
  totalVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  skipBtn: {
    flex: 1,
    backgroundColor: '#e5e7eb',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  skipText: {
    color: '#1f2937',
    fontWeight: '700',
    fontSize: 15,
  },
  tipBtn: {
    flex: 1,
    backgroundColor: Colors.primary || '#16a34a',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  tipBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
});

export default TipModal;
