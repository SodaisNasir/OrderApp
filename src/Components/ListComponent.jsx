import React from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Toast from 'react-native-simple-toast';
import { scale } from 'react-native-size-matters';
import { Colors } from '../../important/Colors';
import { imageUrl } from '../../important/Urls';
import DefaultImg from '../assets/tab/deal.jpg';
import Ionicons from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { PoppinsFont } from '../Constants/fonts';
import { useLanguage } from '../Localization/LanguageContext';

export const ListComponent = ({
  item,
  onPress,
  showStatus = false,
  onMapPress = null,
  onActionPress = null,
}) => {
  const { t } = useLanguage();
  const productImg = item?.order_details?.product?.[0]?.product_details?.img;
  const dealImg = item?.order_details?.deals?.[0]?.deal_details?.deal_image;

  const productName = item?.order_details?.product?.[0]?.product_name;
  const dealName = item?.order_details?.deals?.[0]?.deal_details?.deal_name;

  const custName = item?.userDetails?.name || item?.customer_name || '';
  const rawPhone =
    item?.userDetails?.phone ||
    item?.user_phone ||
    item?.phone ||
    item?.contact ||
    item?.shipping_phone ||
    item?.Shipping_phone ||
    '';
  let phone = rawPhone;

  if (phone) {
   phone = phone.replace(/^\+49/, '');
  }
  const dialNumber = rawPhone
    ? (String(rawPhone).trim().startsWith('+')
        ? String(rawPhone).trim().replace(/\s+/g, '')
        : `+49${String(rawPhone).trim().replace(/\s+/g, '')}`)
    : '';
  const handleCallPress = () => {
    if (!dialNumber) {
      Toast.show(t('phoneNotAvailable'), Toast.SHORT);
      return;
    }
    Linking.openURL(`tel:${dialNumber}`).catch(err =>
      console.error('Error opening dialer:', err),
    );
  };
  const image_Url = productImg || dealImg;
  const pro_names = productName || dealName;


  return (
    <TouchableOpacity onPress={onPress} style={styles.mainCon} activeOpacity={0.6}>
      <LinearGradient
        colors={
          // item.status == 'neworder'
          //   ?
          ['#fff', '#f5f5f5']
          // : item.status == 'pending'
          // ? ['#EE8000', '#FF9F00']
          // : ['#00D859', '#22C55E']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[
          styles.list,
          // {
          //   backgroundColor:
          //     item.status == 'neworder'
          //       ? Colors.white
          //       : item.status == 'pending'
          //       ? // : item.status == 'inprogress'
          //         Colors.primaryOrg
          //       : Colors.lightprimary,
          //
          // },
        ]}>
        {/* <View>
        <Text
          style={{
            fontSize: scale(12),
            color: item.status != "neworder"  ? Colors.backgroundColor : Colors.textBlue,
          }}>
          {item.id}
        </Text>
        <Text
          style={{
            fontSize: scale(8),
            color: item.status != "neworder" ? Colors.backgroundColor : Colors.textBlackColor,
          }}>
          {item.Shipping_postal_code} 
          {item?.Shipping_address}
        </Text>
      </View> */}
        <View
          style={[
            styles.payment_box,
            {
              backgroundColor:
                item.payment_status == 'unpaid' ? Colors.secondary : '#0E6147',
            },
          ]}>
          <Text style={styles.id_text}>{item?.payment_type}</Text>
        </View>
        <View style={styles.wrapper_img}>
          <View style={styles.pro_image}>
            <Image
              style={{ height: '100%', width: '100%' }}
              source={image_Url ? { uri: `${imageUrl}${image_Url}` } : DefaultImg}
            />
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingRight: scale(8) }}>

            <Text
              style={{
                color: Colors.black,
                fontSize: 14,
                fontFamily: PoppinsFont.Poppins400,
                // width: '85%'
              }}
              numberOfLines={1}
            >
              Cxt: {custName},  +49{phone}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons
                name="location-outline"
                size={scale(15)}
                color={Colors.textLighestGrey}
              />
              <Text
                style={[
                  styles.pro_text,
                  {
                    color: Colors.textLighestGrey,
                  },
                ]}
                numberOfLines={1}>
                {item?.Shipping_postal_code}
                {item?.Shipping_address_2 ? ` - ${item.Shipping_address_2}` : ''}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
              <Text
                style={{
                  fontSize: scale(14),
                  color: Colors.textBlue,
                }}>{`€${item.order_total_price}`}</Text>
              <Text
                style={{
                  marginLeft: 10,
                  fontSize: scale(14),
                  color: Colors.textBlue,
                }}>{`Order #: ${item.id}`}</Text>
            </View>

            {(showStatus || !!dialNumber || !!onMapPress || !!onActionPress) && (
              <View style={styles.actionsRow}>
                {showStatus && !!item?.status && (
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusBadgeText}>
                      {String(item.status).toUpperCase()}
                    </Text>
                  </View>
                )}
                <TouchableOpacity
                  onPress={handleCallPress}
                  activeOpacity={0.75}
                  style={[styles.callBtn, !dialNumber && styles.callBtnDisabled]}>
                  <Ionicons
                    name="call-outline"
                    size={scale(12)}
                    color={Colors.white}
                  />
                  <Text style={styles.callBtnText}>{t('call')}</Text>
                </TouchableOpacity>
                {!!onMapPress && (
                  <TouchableOpacity
                    onPress={onMapPress}
                    activeOpacity={0.75}
                    style={styles.mapBtn}>
                    <Ionicons
                      name="navigate-outline"
                      size={scale(12)}
                      color={Colors.white}
                    />
                    <Text style={styles.mapBtnText}>{t('map')}</Text>
                  </TouchableOpacity>
                )}
                {!!onActionPress && (
                  <TouchableOpacity
                    onPress={onActionPress}
                    activeOpacity={0.75}
                    style={styles.actionMoreBtn}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={scale(15)}
                      color={Colors.black}
                    />
                  </TouchableOpacity>
                )}
              </View>
            )}

          </View>
        </View>
        {/* <View>
          <Text
            style={{
              fontSize: scale(12),
              color:
                item.status != 'neworder'
                  ? Colors.backgroundColor
                  : Colors.textBlue,
            }}>{`€${item.order_total_price}`}</Text>
          <Text
            style={{
              fontSize: scale(8),
              color:
                item.status != 'neworder'
                  ? Colors.backgroundColor
                  : Colors.textBlackColor,
            }}>
            {item?.delivered_at}
          </Text>
        </View> */}
      </LinearGradient>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  mainCon: {
    backgroundColor: 'white',
    overflow: 'hidden',
    elevation: 2.5,
    marginVertical: scale(8),
    marginHorizontal: scale(20),
    borderRadius: 10,
  },
  list: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // marginVertical: scale(8),
    // marginHorizontal: scale(20),
    // borderRadius: scale(5),
    // paddingHorizontal: scale(10),
    // paddingVertical: scale(15),
    position: 'relative',
    overflow: 'hidden',
    // elevation: 2.5,
  },
  payment_box: {
    position: 'absolute',
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 99,
    justifyContent: 'center',
    alignItems: 'center',
    right: 0,
    top: 0,
    borderBottomLeftRadius: 5,
  },
  id_text: {
    fontSize: 13,
    color: Colors.white,
  },
  pro_image: {
    height: 80,
    width: 100,
  },
  wrapper_img: {
    flex: 1,
    gap: 5,
    flexDirection: 'row',
  },
  pro_text: {
    fontSize: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 4,
  },
  statusBadge: {
    backgroundColor: '#FFF3E0',
    borderWidth: 1,
    borderColor: '#FFB74D',
    paddingHorizontal: scale(6),
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: scale(9),
    fontFamily: PoppinsFont.Poppins600,
    color: '#E65100',
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primary,
    paddingHorizontal: scale(8),
    paddingVertical: 3,
    borderRadius: 6,
  },
  mapBtnText: {
    fontSize: scale(10),
    fontFamily: PoppinsFont.Poppins600,
    color: Colors.white,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#16A34A',
    paddingHorizontal: scale(8),
    paddingVertical: 3,
    borderRadius: 6,
  },
  callBtnDisabled: {
    backgroundColor: '#9CA3AF',
  },
  callBtnText: {
    fontSize: scale(10),
    fontFamily: PoppinsFont.Poppins600,
    color: Colors.white,
  },
  actionMoreBtn: {
    paddingHorizontal: scale(7),
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
