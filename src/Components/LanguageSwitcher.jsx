import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {scale, verticalScale} from 'react-native-size-matters';
import {Colors} from '../../important/Colors';
import {PoppinsFont} from '../Constants/fonts';
import {useLanguage} from '../Localization/LanguageContext';

const LanguageSwitcher = ({variant = 'pill', style}) => {
  const {language, setLanguage, t} = useLanguage();

  if (variant === 'card') {
    return (
      <View style={[styles.cardContainer, style]}>
        <Text style={styles.cardLabel}>{t('language')}</Text>
        <View style={styles.cardButtons}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setLanguage('en')}
            style={[
              styles.cardBtn,
              language === 'en' && styles.cardBtnActive,
            ]}>
            <Text
              style={[
                styles.cardBtnText,
                language === 'en' && styles.cardBtnTextActive,
              ]}>
              English
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setLanguage('de')}
            style={[
              styles.cardBtn,
              language === 'de' && styles.cardBtnActive,
            ]}>
            <Text
              style={[
                styles.cardBtnText,
                language === 'de' && styles.cardBtnTextActive,
              ]}>
              Deutsch
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.pillContainer, style]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setLanguage('en')}
        style={[styles.pillBtn, language === 'en' && styles.pillBtnActive]}>
        <Text
          style={[
            styles.pillText,
            language === 'en' && styles.pillTextActive,
          ]}>
          EN
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setLanguage('de')}
        style={[styles.pillBtn, language === 'de' && styles.pillBtnActive]}>
        <Text
          style={[
            styles.pillText,
            language === 'de' && styles.pillTextActive,
          ]}>
          DE
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  pillContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: scale(14),
    padding: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  pillBtn: {
    paddingHorizontal: scale(8),
    paddingVertical: verticalScale(2),
    borderRadius: scale(12),
  },
  pillBtnActive: {
    backgroundColor: Colors.white,
  },
  pillText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(10),
    color: Colors.white,
  },
  pillTextActive: {
    color: Colors.primary,
  },
  cardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  cardLabel: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(13),
    color: Colors.black,
  },
  cardButtons: {
    flexDirection: 'row',
    gap: scale(6),
  },
  cardBtn: {
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(5),
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.white,
  },
  cardBtnActive: {
    backgroundColor: Colors.primary,
  },
  cardBtnText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(11),
    color: Colors.primary,
  },
  cardBtnTextActive: {
    color: Colors.white,
  },
});

export default LanguageSwitcher;
