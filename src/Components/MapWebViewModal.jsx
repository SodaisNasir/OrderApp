import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {scale, verticalScale} from 'react-native-size-matters';
import {Colors} from '../../important/Colors';
import {PoppinsFont} from '../Constants/fonts';

const MapWebViewModal = ({visible, url, address, onClose}) => {
  const handleShouldStartLoad = request => {
    const reqUrl = request?.url || '';
    if (reqUrl.startsWith('http://') || reqUrl.startsWith('https://')) {
      return true;
    }
    // Handle intent:// or comgooglemaps:// schemes gracefully without breaking WebView
    if (reqUrl.startsWith('comgooglemaps://') || reqUrl.startsWith('geo:')) {
      Linking.openURL(reqUrl).catch(() => {});
    }
    return false;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen">
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
            <Ionicons name="close" size={scale(22)} color={Colors.black} />
          </TouchableOpacity>

          <View style={styles.titleContainer}>
            <Text style={styles.title}>Delivery Destination</Text>
            {!!address && (
              <Text style={styles.subtitle} numberOfLines={1}>
                {address}
              </Text>
            )}
          </View>

          {!!url && (
            <TouchableOpacity
              onPress={() => Linking.openURL(url).catch(() => {})}
              style={styles.externalBtn}
              activeOpacity={0.8}>
              <Ionicons
                name="open-outline"
                size={scale(15)}
                color={Colors.white}
              />
              <Text style={styles.externalBtnText}>Maps</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.webViewContainer}>
          {!!url && (
            <WebView
              source={{uri: url}}
              style={styles.webView}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              geolocationEnabled={true}
              startInLoadingState={true}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              renderLoading={() => (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                  <Text style={styles.loadingText}>Loading Map...</Text>
                </View>
              )}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(10),
    paddingTop: Platform.OS === 'android' ? verticalScale(12) : verticalScale(8),
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: scale(10),
  },
  closeBtn: {
    padding: scale(4),
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(14),
    color: Colors.black,
  },
  subtitle: {
    fontFamily: PoppinsFont.Poppins400,
    fontSize: scale(11),
    color: '#666',
  },
  externalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: scale(10),
    paddingVertical: verticalScale(6),
    borderRadius: scale(8),
  },
  externalBtnText: {
    fontFamily: PoppinsFont.Poppins600,
    fontSize: scale(11),
    color: Colors.white,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: '#F4F6FB',
  },
  webView: {
    flex: 1,
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.white,
    gap: verticalScale(8),
  },
  loadingText: {
    fontFamily: PoppinsFont.Poppins500,
    fontSize: scale(12),
    color: '#555',
  },
});

export default MapWebViewModal;
