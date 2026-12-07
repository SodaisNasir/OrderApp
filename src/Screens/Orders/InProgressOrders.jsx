import React, {useCallback, useState} from 'react';
import {StyleSheet, View, Text, FlatList, RefreshControl} from 'react-native';
import {Colors} from '../../../important/Colors';
import {moderateScale, scale, verticalScale} from 'react-native-size-matters';
import {ListComponent} from '../../Components/ListComponent';
import OrderStatusModal from '../../Components/OrderStatusModal';
import {useFocusEffect} from '@react-navigation/native';
import {useDispatch, useSelector} from 'react-redux';
import {changeOrderStatus, getOrders} from '../../Redux/Reducers/Actions';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useLanguage} from '../../Localization/LanguageContext';

const InProgressOrdersScreen = ({navigation}) => {
  const {t} = useLanguage();
  const dispatch = useDispatch();

  const user = useSelector(state => state.auth?.userDetails);
  const inprogressOrders = useSelector(state => state.auth?.inProgressOrders);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const type = user?.role_id == '1' ? 'kitchen' : null;

  useFocusEffect(
    useCallback(() => {
      navigation.getParent()?.setOptions({
        tabBarStyle: {display: 'flex', backgroundColor: Colors.primary},
        swipeEnabled: true,
      });

      handleRefresh()
    }, []),
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await dispatch(getOrders('pending'));
    setIsRefreshing(false);
  };

  // console.log('inprogressOrders', inprogressOrders)
  

  return (
    <View style={styles.container}>
      <FlatList
        style={{flex: 1, marginTop: verticalScale(10)}}
        data={inprogressOrders}
        keyExtractor={(item, index) => index.toString()}
        renderItem={({item}) => (
          <ListComponent
            item={item}
            onActionPress={() => setStatusModalOrder(item)}
            onPress={() =>
              navigation.navigate('Order Details', {order: item, type})
            }
          />
        )}
        refreshControl={
          <RefreshControl
          refreshing={isRefreshing}
          onRefresh={()=> handleRefresh()}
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
              {t('noPendingOrder')}
            </Text>
          </View>
        }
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
    justifyContent: 'center',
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
});

export default InProgressOrdersScreen;
